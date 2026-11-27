import { randomInt, randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  ERROR_CODES, GAME_LIMITS, type GameKey, type MatchEndReason, type MatchSummary, type MatchViewMessage, type PlayerResult,
} from '@tablesync/contracts';
import { GAMES, menuToQuizContent, seededRandom } from '@tablesync/games';
import { AppError, conflict, forbidden, notFound, unprocessable } from '../../common/errors/app-error';
import { PublicMenuService } from '../catalog/public-menu.service';
import { GamesRepository } from './games.repository';
import {
  EMPTY_MATCH_MS, SEAT_HOLD_MS, end, engineDeadline, isActive, playerOf, present, rememberMove, removePlayer, settle, summaryOf, type Match,
} from './match';
import { MatchStore } from './match.store';

/** Published after a match is saved, so every phone at the table can be told. */
export const MATCH_CHANGED_TOPIC = 'games.match_changed';

export interface MatchChange {
  match: Match;
}

export interface Guest {
  guestId: string;
  sessionId: string;
}

const SAVE_ATTEMPTS = 6;
const matchNotFound = () => new AppError(404, ERROR_CODES.MATCH_NOT_FOUND, 'This game has ended');

@Injectable()
export class GamesService {
  private readonly logger = new Logger(GamesService.name);

  constructor(
    private readonly store: MatchStore,
    private readonly repo: GamesRepository,
    private readonly menu: PublicMenuService,
    private readonly events: EventEmitter2,
  ) {}

  async lobby(sessionId: string): Promise<MatchSummary[]> {
    return (await this.store.active(sessionId)).map(summaryOf);
  }

  /** What one guest may see of a match at their table. */
  viewFor(match: Match, guestId: string): MatchViewMessage {
    return {
      matchId: match.id,
      version: match.version,
      serverTime: Date.now(),
      deadline: engineDeadline(match),
      match: summaryOf(match),
      view: match.state === null ? null : GAMES[match.gameKey].view(match.state, playerOf(match, guestId) ? guestId : null),
    };
  }

  /** The final or current scores of a match that has started. */
  resultsOf(match: Match): PlayerResult[] {
    return match.state === null ? [] : GAMES[match.gameKey].standings(match.state);
  }

  async create(guest: Guest, gameKey: GameKey): Promise<MatchViewMessage> {
    const place = await this.repo.locate(guest.sessionId);
    if (!place?.gamesEnabled) throw new AppError(403, ERROR_CODES.GAMES_DISABLED, 'Games are switched off at this restaurant');
    await this.assertFree(guest);
    const now = Date.now();
    const match: Match = {
      id: randomUUID(), sessionId: guest.sessionId, gameKey, status: 'LOBBY', hostId: guest.guestId,
      players: [await this.seat(guest.guestId)], version: 0, state: null, recentMoves: {}, createdAt: now, startedAt: null, emptySince: null, reason: null,
    };
    if ((await this.store.save(match, GAME_LIMITS.activeMatchesPerTable)) !== 'saved') {
      throw conflict(ERROR_CODES.MATCH_LIMIT, 'This table already has the most games it can run at once');
    }
    await this.publish(match);
    return this.viewFor(match, guest.guestId);
  }

  async join(guest: Guest, matchId: string): Promise<MatchViewMessage> {
    const current = await this.own(guest.sessionId, matchId);
    if (playerOf(current, guest.guestId)) return this.viewFor(current, guest.guestId);
    await this.assertFree(guest);
    const seat = await this.seat(guest.guestId);
    const match = await this.change(guest.sessionId, matchId, (m, now) => {
      if (!isActive(m)) throw matchNotFound();
      if (playerOf(m, guest.guestId)) return false;
      if (present(m).length >= GAMES[m.gameKey].players.max) throw conflict(ERROR_CODES.MATCH_FULL, 'This game is full');
      if (m.status === 'PLAYING') {
        const joined = GAMES[m.gameKey].playerJoined?.(m.state, guest.guestId, { now, random: Math.random });
        if (!joined?.ok) throw unprocessable(ERROR_CODES.MOVE_REFUSED, joined?.reason ?? 'This game has already started');
        m.state = joined.state;
      }
      m.players = [...m.players.filter((p) => p.id !== guest.guestId), { ...seat }];
      return true;
    });
    return this.viewFor(match, guest.guestId);
  }

  async leave(guest: Guest, matchId: string): Promise<void> {
    await this.change(guest.sessionId, matchId, (m, now) => {
      if (!isActive(m) || !playerOf(m, guest.guestId)) return false;
      removePlayer(m, guest.guestId, now);
      // Everyone chose to go, so there is no reason to hold the match open.
      if (present(m).length === 0) end(m, 'ABANDONED');
      return true;
    });
  }

  async start(guest: Guest, matchId: string): Promise<MatchViewMessage> {
    await this.own(guest.sessionId, matchId);
    const place = await this.repo.locate(guest.sessionId);
    if (!place) throw notFound('Session');
    // The questions come from the menu exactly as guests see it.
    const content = menuToQuizContent(await this.menu.getMenu(place.restaurantId, place.branchId));
    const match = await this.change(guest.sessionId, matchId, (m, now) => {
      if (m.status !== 'LOBBY') return false;
      if (m.hostId !== guest.guestId) throw forbidden('Only the host can start the game');
      const game = GAMES[m.gameKey];
      const players = present(m).map((p) => p.id);
      if (players.length < game.players.min) throw unprocessable(ERROR_CODES.MOVE_REFUSED, 'More players are needed');
      m.state = game.setup({ players, content, now, random: seededRandom(randomInt(2 ** 31)) });
      m.status = 'PLAYING';
      m.startedAt = now;
      return true;
    });
    return this.viewFor(match, guest.guestId);
  }

  async move(guest: Guest, matchId: string, moveId: string, move: unknown): Promise<MatchViewMessage> {
    const match = await this.change(guest.sessionId, matchId, (m, now) => {
      if (!playerOf(m, guest.guestId)) throw forbidden('You are not in this game');
      // A retry of a move that already arrived succeeds without being applied again.
      if (m.recentMoves[guest.guestId]?.includes(moveId)) return false;
      if (m.status !== 'PLAYING') throw unprocessable(ERROR_CODES.MOVE_REFUSED, 'This game is not being played');
      const game = GAMES[m.gameKey];
      const parsed = game.moveSchema.safeParse(move);
      if (!parsed.success) throw new AppError(400, ERROR_CODES.VALIDATION_FAILED, 'That move is not valid');
      const outcome = game.apply(m.state, guest.guestId, parsed.data, { now, random: Math.random });
      if (!outcome.ok) throw unprocessable(ERROR_CODES.MOVE_REFUSED, outcome.reason);
      m.state = outcome.state;
      rememberMove(m, guest.guestId, moveId);
      return true;
    });
    return this.viewFor(match, guest.guestId);
  }

  async sync(guest: Guest, matchId: string): Promise<MatchViewMessage> {
    return this.viewFor(await this.own(guest.sessionId, matchId), guest.guestId);
  }

  /** Records that a guest's phone connected, or that their last connection dropped. */
  async presence(guest: Guest, connected: boolean): Promise<void> {
    for (const { id } of await this.store.active(guest.sessionId)) {
      await this.change(guest.sessionId, id, (m, now) => {
        const player = playerOf(m, guest.guestId);
        if (!isActive(m) || !player || (player.disconnectedAt === null) === connected) return false;
        player.disconnectedAt = connected ? null : now;
        return true;
      });
    }
  }

  /** Called when a match's deadline passes: the game moves on, absent players lose their seat, empty matches end. */
  async tick(matchId: string): Promise<void> {
    const found = await this.store.get(matchId);
    if (!found || !isActive(found)) return this.store.forget(matchId);
    // Saved even if nothing moved, which also schedules the next deadline.
    await this.change(found.sessionId, matchId, (m, now) => {
      if (!isActive(m)) return false;
      for (const p of present(m)) if (p.disconnectedAt !== null && now - p.disconnectedAt >= SEAT_HOLD_MS) removePlayer(m, p.id, now);
      if (m.status === 'PLAYING') m.state = GAMES[m.gameKey].onDeadline(m.state, { now, random: Math.random });
      const nobodyLeft = present(m).length === 0 && m.status === 'PLAYING';
      if (nobodyLeft || (m.emptySince !== null && now - m.emptySince >= EMPTY_MATCH_MS)) end(m, 'ABANDONED');
      return true;
    });
  }

  /** Ends whatever a closed table was still playing. */
  async endSession(sessionId: string): Promise<void> {
    for (const { id } of await this.store.active(sessionId)) {
      await this.change(sessionId, id, (m) => {
        if (!isActive(m)) return false;
        end(m, 'TABLE_CLOSED');
        return true;
      });
    }
  }

  /** A match of this table. Another table's match looks exactly like one that does not exist. */
  private async own(sessionId: string, matchId: string): Promise<Match> {
    const match = await this.store.get(matchId);
    if (!match || match.sessionId !== sessionId) throw matchNotFound();
    return match;
  }

  /**
   * Reads, changes and saves a match, starting again if somebody else saved it in between. `apply` returns false when there
   * is nothing to save, and throws to refuse.
   */
  private async change(sessionId: string, matchId: string, apply: (match: Match, now: number) => boolean): Promise<Match> {
    for (let attempt = 0; attempt < SAVE_ATTEMPTS; attempt++) {
      const match = await this.own(sessionId, matchId);
      const wasActive = isActive(match);
      const now = Date.now();
      if (!apply(match, now)) return match;
      if (isActive(match)) {
        settle(match, now);
        if (match.status === 'PLAYING' && GAMES[match.gameKey].result(match.state)) end(match, 'COMPLETED');
      }
      const saved = await this.store.save(match);
      if (saved === 'gone') throw matchNotFound();
      if (saved !== 'saved') continue;
      // Only the save that ended the match records its result.
      if (wasActive && !isActive(match)) {
        await this.repo.saveResult(match, this.resultsOf(match), new Date(now)).catch((err: Error) => this.logger.error(`Could not save the result of match ${match.id}: ${err.message}`));
      }
      await this.publish(match);
      return match;
    }
    throw conflict(ERROR_CODES.VERSION_CONFLICT, 'The game changed at the same moment; try again');
  }

  /** A guest plays in one match at a time. */
  private async assertFree(guest: Guest): Promise<void> {
    if ((await this.store.active(guest.sessionId)).some((m) => playerOf(m, guest.guestId))) {
      throw conflict(ERROR_CODES.MATCH_LIMIT, 'Leave your current game first');
    }
  }

  private async seat(guestId: string) {
    const guest = await this.repo.player(guestId);
    if (!guest) throw notFound('Guest');
    return { id: guest.id, name: guest.displayName, seatNo: guest.seatNo ?? 0, disconnectedAt: null, left: false };
  }

  /** Waits until the table has been told, so that what follows (such as closing its sockets) cannot overtake the news. */
  private async publish(match: Match): Promise<void> {
    await this.events.emitAsync(MATCH_CHANGED_TOPIC, { match } satisfies MatchChange);
  }

  /** Reason a match ended, for the message to the table. */
  reasonOf(match: Match): MatchEndReason {
    return match.reason ?? 'ABANDONED';
  }
}

import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { OnGatewayConnection, OnGatewayInit, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import {
  createMatchBody, emptyBody, ERROR_CODES, GAME_EVENTS, GAMES_NAMESPACE, GAMES_OUTDATED, GAMES_PROTOCOL, matchMoveBody, matchRefBody,
  type ApiResponse, type MatchEndedMessage,
} from '@tablesync/contracts';
import type { Namespace, Socket } from 'socket.io';
import type { z } from 'zod';
import { PrincipalLoader } from '../../common/auth/principal-loader.service';
import { TokenService } from '../../common/auth/token.service';
import { AppError } from '../../common/errors/app-error';
import { SESSION_CLOSED_TOPIC } from '../../common/events/domain-events.service';
import { RedisService } from '../../common/redis/redis.service';
import { GamesService, MATCH_CHANGED_TOPIC, type Guest, type MatchChange } from './games.service';
import { isActive, present } from './match';

const sessionRoom = (sessionId: string) => `session:${sessionId}`;
const guestRoom = (guestId: string) => `guest:${guestId}`;

/** Per guest. Every message counts towards `any`; moves and new matches have tighter limits of their own. */
const LIMITS = {
  any: { windowMs: 10_000, limit: 60 },
  move: { windowMs: 10_000, limit: 20 },
  create: { windowMs: 60_000, limit: 5 },
} as const;

type Ack = (response: ApiResponse) => void;

/**
 * Table games. The REST guards do not protect socket messages, so this gateway authenticates the handshake itself and
 * registers its own listeners: every message is checked for an open session, a rate limit and a valid payload before it
 * reaches the service, which checks that the match belongs to the sender's table. Each player is sent only their own view.
 */
@WebSocketGateway({ namespace: GAMES_NAMESPACE })
export class GamesGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(GamesGateway.name);
  @WebSocketServer() private readonly server!: Namespace;

  constructor(
    private readonly tokens: TokenService,
    private readonly principals: PrincipalLoader,
    private readonly redis: RedisService,
    private readonly games: GamesService,
  ) {}

  afterInit(server: Namespace): void {
    // Runs before the connection is accepted, so an unauthenticated socket never exists.
    server.use((socket, next) => {
      void this.authenticate(socket).then(
        (error) => next(error ? new Error(error) : undefined),
        (err: Error) => {
          this.logger.warn(`Games handshake failed: ${err.message}`);
          next(new Error(ERROR_CODES.SERVICE_UNAVAILABLE));
        },
      );
    });
  }

  handleConnection(client: Socket): void {
    const guest = client.data.guest as Guest;
    // Listeners go on first: a message sent the instant the connection opens must not be lost.
    this.on(client, GAME_EVENTS.LOBBY_LIST, emptyBody, () => this.games.lobby(guest.sessionId));
    this.on(client, GAME_EVENTS.CREATE, createMatchBody, (body) => this.games.create(guest, body.gameKey), 'create');
    this.on(client, GAME_EVENTS.JOIN, matchRefBody, (body) => this.games.join(guest, body.matchId));
    this.on(client, GAME_EVENTS.LEAVE, matchRefBody, (body) => this.games.leave(guest, body.matchId));
    this.on(client, GAME_EVENTS.START, matchRefBody, (body) => this.games.start(guest, body.matchId));
    this.on(client, GAME_EVENTS.MOVE, matchMoveBody, (body) => this.games.move(guest, body.matchId, body.moveId, body.move), 'move');
    this.on(client, GAME_EVENTS.SYNC, matchRefBody, (body) => this.games.sync(guest, body.matchId));
    client.on('disconnect', () => void this.disconnected(guest));
    void client.join([sessionRoom(guest.sessionId), guestRoom(guest.guestId)]);
    void this.games.presence(guest, true).catch((err: Error) => this.logger.warn(`Could not mark a player present: ${err.message}`));
  }

  @OnEvent(MATCH_CHANGED_TOPIC)
  async announce({ match }: MatchChange): Promise<void> {
    try {
      const table = this.server.to(sessionRoom(match.sessionId));
      table.emit(GAME_EVENTS.LOBBY_UPDATED, await this.games.lobby(match.sessionId));
      for (const player of present(match)) {
        this.server.to(guestRoom(player.id)).emit(GAME_EVENTS.VIEW, this.games.viewFor(match, player.id));
      }
      if (!isActive(match)) {
        const ended: MatchEndedMessage = { matchId: match.id, reason: this.games.reasonOf(match), results: this.games.resultsOf(match) };
        this.server.to(sessionRoom(match.sessionId)).emit(GAME_EVENTS.ENDED, ended);
      }
    } catch (err) {
      this.logger.warn(`Could not announce match ${match.id}: ${(err as Error).message}`);
    }
  }

  @OnEvent(SESSION_CLOSED_TOPIC)
  async closeTable({ sessionId }: { sessionId: string }): Promise<void> {
    try {
      await this.games.endSession(sessionId);
    } catch (err) {
      this.logger.warn(`Could not end the games of a closed table: ${(err as Error).message}`);
    }
    this.server.in(sessionRoom(sessionId)).disconnectSockets(true);
  }

  private async authenticate(socket: Socket): Promise<string | null> {
    const auth = socket.handshake.auth as { token?: unknown; protocol?: unknown };
    if (auth.protocol !== GAMES_PROTOCOL) return GAMES_OUTDATED;
    const claims = typeof auth.token === 'string' ? await this.tokens.verifyGuest(auth.token) : null;
    if (!claims || !(await this.isSeated(claims))) return ERROR_CODES.UNAUTHENTICATED;
    socket.data.guest = { guestId: claims.guestId, sessionId: claims.sessionId } satisfies Guest;
    return null;
  }

  private async isSeated(guest: Guest): Promise<boolean> {
    return (await this.principals.guest(guest.guestId, guest.sessionId))?.sessionOpen === true;
  }

  private on<T>(client: Socket, event: string, schema: z.ZodType<T>, run: (body: T) => Promise<unknown>, bucket: keyof typeof LIMITS = 'any'): void {
    client.on(event, (...args: unknown[]) => {
      const ack = args.at(-1);
      if (typeof ack !== 'function') return;
      const payload = args.length > 1 ? args[0] : {};
      void this.answer(client.data.guest as Guest, schema, payload, run, bucket).then(ack as Ack);
    });
  }

  private async answer<T>(guest: Guest, schema: z.ZodType<T>, payload: unknown, run: (body: T) => Promise<unknown>, bucket: keyof typeof LIMITS): Promise<ApiResponse> {
    try {
      await this.throttle(guest, 'any');
      if (bucket !== 'any') await this.throttle(guest, bucket);
      if (!(await this.isSeated(guest))) throw new AppError(409, ERROR_CODES.SESSION_CLOSED, 'This table has been closed');
      const body = schema.safeParse(payload);
      if (!body.success) throw new AppError(400, ERROR_CODES.VALIDATION_FAILED, 'That request is not valid');
      return { status: 200, success: true, message: 'OK', data: (await run(body.data)) ?? [] };
    } catch (err) {
      if (err instanceof AppError) return { status: err.status, success: false, message: err.message, data: { code: err.code } };
      this.logger.error(`Games message failed: ${(err as Error).message}`);
      return { status: 503, success: false, message: 'Games are temporarily unavailable', data: { code: ERROR_CODES.SERVICE_UNAVAILABLE } };
    }
  }

  private async throttle(guest: Guest, bucket: keyof typeof LIMITS): Promise<void> {
    const { windowMs, limit } = LIMITS[bucket];
    const [allowed] = await this.redis.client.slidingWindow(`ratelimit:games:${bucket}:${guest.guestId}`, windowMs, limit, randomUUID());
    if (!allowed) throw new AppError(429, ERROR_CODES.RATE_LIMITED, 'Slow down a little and try again');
  }

  /** A guest with two tabs open is still here while either of them is. */
  private async disconnected(guest: Guest): Promise<void> {
    try {
      if ((await this.server.in(guestRoom(guest.guestId)).fetchSockets()).length === 0) await this.games.presence(guest, false);
    } catch (err) {
      this.logger.warn(`Could not mark a player absent: ${(err as Error).message}`);
    }
  }
}

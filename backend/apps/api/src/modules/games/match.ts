/**
 * The rules about a match that hold for every game: who is in it, who hosts it, and when the server must act by itself.
 * Pure functions over the stored record; the engine of the game owns `state`.
 */
import type { GameKey, MatchEndReason, MatchStatus, MatchSummary } from '@tablesync/contracts';
import { GAMES } from '@tablesync/games';

/** A phone that locks or loses signal keeps its seat this long. */
export const SEAT_HOLD_MS = 60_000;
/** A match that nobody is connected to is given up after this long. */
export const EMPTY_MATCH_MS = 5 * 60_000;
const REMEMBERED_MOVES = 20;

export interface StoredPlayer {
  id: string;
  name: string;
  seatNo: number;
  /** When the player's last connection dropped, or null while connected. */
  disconnectedAt: number | null;
  /** Left the match; kept so their score still counts. */
  left: boolean;
}

export interface Match {
  id: string;
  sessionId: string;
  gameKey: GameKey;
  status: MatchStatus;
  hostId: string;
  players: StoredPlayer[];
  /** Goes up by one with every saved change; phones ignore anything older than they have. */
  version: number;
  /** The engine's state, once the match has started. */
  state: unknown;
  /** Recent `moveId`s per player, so a retried move is applied once. */
  recentMoves: Record<string, string[]>;
  createdAt: number;
  startedAt: number | null;
  emptySince: number | null;
  reason: MatchEndReason | null;
}

export const isActive = (match: Match): boolean => match.status === 'LOBBY' || match.status === 'PLAYING';
export const present = (match: Match): StoredPlayer[] => match.players.filter((p) => !p.left);
export const playerOf = (match: Match, guestId: string): StoredPlayer | undefined => present(match).find((p) => p.id === guestId);

export const summaryOf = (match: Match): MatchSummary => ({
  id: match.id,
  gameKey: match.gameKey,
  status: match.status,
  hostId: match.hostId,
  players: present(match).map((p) => ({ id: p.id, name: p.name, seatNo: p.seatNo, connected: p.disconnectedAt === null })),
});

export const engineDeadline = (match: Match): number | null =>
  match.status === 'PLAYING' ? GAMES[match.gameKey].deadline(match.state) : null;

/** Keeps the host and the empty-match clock right after any change to the players. */
export function settle(match: Match, now: number): Match {
  const here = present(match);
  const connected = here.filter((p) => p.disconnectedAt === null);
  // If the host has left, the longest-seated connected player takes over.
  if (!here.some((p) => p.id === match.hostId)) {
    const next = [...(connected.length > 0 ? connected : here)].sort((a, b) => a.seatNo - b.seatNo)[0];
    if (next) match.hostId = next.id;
  }
  match.emptySince = connected.length > 0 ? null : (match.emptySince ?? now);
  return match;
}

export function removePlayer(match: Match, guestId: string, now: number): void {
  const player = playerOf(match, guestId);
  if (!player) return;
  // Before the start there is no score to keep.
  if (match.status === 'LOBBY') match.players = match.players.filter((p) => p.id !== guestId);
  else {
    player.left = true;
    match.state = GAMES[match.gameKey].playerLeft(match.state, guestId, { now, random: Math.random });
  }
}

export function end(match: Match, reason: MatchEndReason): void {
  match.status = reason === 'COMPLETED' ? 'FINISHED' : 'ABANDONED';
  match.reason = reason;
}

/** The next moment the server has to act on this match by itself, or null if it never has to. */
export function nextWake(match: Match): number | null {
  if (!isActive(match)) return null;
  const times = [
    engineDeadline(match),
    ...present(match).map((p) => (p.disconnectedAt === null ? null : p.disconnectedAt + SEAT_HOLD_MS)),
    match.emptySince === null ? null : match.emptySince + EMPTY_MATCH_MS,
  ].filter((t): t is number => t !== null);
  return times.length > 0 ? Math.min(...times) : null;
}

export function rememberMove(match: Match, guestId: string, moveId: string): void {
  match.recentMoves[guestId] = [...(match.recentMoves[guestId] ?? []), moveId].slice(-REMEMBERED_MOVES);
}

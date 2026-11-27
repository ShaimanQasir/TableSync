/**
 * Table games over Socket.IO. Phones send intentions with an acknowledgement; the server validates them and answers every
 * player with their own view. Every acknowledgement has the project's response shape `{ status, success, message, data }`.
 */
import { z } from 'zod';
import { uuid } from './common';

export const GAMES_NAMESPACE = '/games';
/** Sent in the handshake; a phone running an older app is asked to refresh. */
export const GAMES_PROTOCOL = 1;
export const GAMES_OUTDATED = 'OUTDATED_CLIENT';

export const GAME_KEYS = ['menu-quiz'] as const;
export type GameKey = (typeof GAME_KEYS)[number];

export const GAME_LIMITS = { maxPlayers: 20, activeMatchesPerTable: 3 } as const;

export const GAME_EVENTS = {
  // phone to server
  LOBBY_LIST: 'lobby.list',
  CREATE: 'match.create',
  JOIN: 'match.join',
  LEAVE: 'match.leave',
  START: 'match.start',
  MOVE: 'match.move',
  SYNC: 'match.sync',
  // server to phone
  LOBBY_UPDATED: 'lobby.updated',
  VIEW: 'match.view',
  ENDED: 'match.ended',
} as const;

export const emptyBody = z.strictObject({});
export const createMatchBody = z.strictObject({ gameKey: z.enum(GAME_KEYS) });
export const matchRefBody = z.strictObject({ matchId: uuid });
/** `moveId` is made once per action, so a retried send is never applied twice. The game checks `move` itself. */
export const matchMoveBody = z.strictObject({ matchId: uuid, moveId: uuid, move: z.unknown() });

export type MatchStatus = 'LOBBY' | 'PLAYING' | 'FINISHED' | 'ABANDONED';
export type MatchEndReason = 'COMPLETED' | 'ABANDONED' | 'TABLE_CLOSED';

export interface MatchPlayer {
  id: string;
  name: string;
  seatNo: number;
  connected: boolean;
}

export interface MatchSummary {
  id: string;
  gameKey: GameKey;
  status: MatchStatus;
  hostId: string;
  players: MatchPlayer[];
}

export interface PlayerResult {
  playerId: string;
  score: number;
  placement: number;
}

export type QuizQuestionType = 'photo' | 'spiciest' | 'cheapest' | 'ingredient' | 'trivia';

/** What one player may see of a Menu Quiz. The right answer is present only after a round has closed. */
export interface QuizView {
  phase: 'question' | 'reveal' | 'finished';
  round: number;
  total: number;
  endsAt: number | null;
  question: { type: QuizQuestionType; prompt: string; imagePath: string | null; options: string[] } | null;
  yourChoice: number | null;
  correct: number | null;
  /** Points this round gave you; known after it closes. */
  gained: number | null;
  answered: number;
  /** False for onlookers and for a late arrival who plays from the next question. */
  playing: boolean;
  standings: PlayerResult[];
}

export interface MatchViewMessage {
  matchId: string;
  version: number;
  serverTime: number;
  deadline: number | null;
  match: MatchSummary;
  view: QuizView | null;
}

export interface MatchEndedMessage {
  matchId: string;
  reason: MatchEndReason;
  results: PlayerResult[];
}

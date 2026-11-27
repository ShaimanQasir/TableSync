/**
 * The contract every game follows. Engines are pure: no framework, no clock and no `Math.random` of their own, so the same
 * engine runs on the server for table games and on a phone for solo play, and every game can be replayed in tests.
 */
import type { GameKey, PlayerResult } from '@tablesync/contracts';
import type { z } from 'zod';

export interface Ctx {
  /** Milliseconds since 1970. */
  now: number;
  /** A number from 0 up to, not including, 1. */
  random: () => number;
}

export interface SetupInput<Content> extends Ctx {
  players: string[];
  content: Content;
}

export type Outcome<State> = { ok: true; state: State } | { ok: false; reason: string };

export interface GameDefinition<State, Move, View, Content> {
  key: GameKey;
  players: { min: number; max: number };
  moveSchema: z.ZodType<Move>;
  setup(input: SetupInput<Content>): State;
  apply(state: State, playerId: string, move: Move, ctx: Ctx): Outcome<State>;
  /** When the game must move on by itself, or null when it is over. */
  deadline(state: State): number | null;
  onDeadline(state: State, ctx: Ctx): State;
  playerLeft(state: State, playerId: string, ctx: Ctx): State;
  /** Omitted by games nobody can join once they have started. */
  playerJoined?(state: State, playerId: string, ctx: Ctx): Outcome<State>;
  /** What this player may see; `null` is an onlooker. Secrets never leave through here. */
  view(state: State, playerId: string | null): View;
  /** Scores so far, used when a match ends early. */
  standings(state: State): PlayerResult[];
  /** The final result, or null while the game is still being played. */
  result(state: State): PlayerResult[] | null;
}

/** A small seeded random generator (mulberry32). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A shuffled copy (Fisher-Yates). */
export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

/** Highest score first; equal scores share a place. */
export function rank(scores: { playerId: string; score: number }[]): PlayerResult[] {
  const sorted = [...scores].sort((a, b) => b.score - a.score || a.playerId.localeCompare(b.playerId));
  return sorted.map((s) => ({ ...s, placement: 1 + sorted.filter((o) => o.score > s.score).length }));
}

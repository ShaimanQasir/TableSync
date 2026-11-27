import type { GameKey, PlayerResult } from '@tablesync/contracts';
import type { GameDefinition } from './engine';
import { menuQuiz } from './quiz/engine';

export * from './engine';
export * from './quiz/engine';
export * from './quiz/questions';

/** The server treats every game alike, so state, moves, views and content are opaque here. */
export type AnyGame = GameDefinition<any, any, any, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Adding a game means adding one engine here and one screen in the app. */
export const GAMES: Record<GameKey, AnyGame> = { 'menu-quiz': menuQuiz };

export type { PlayerResult };

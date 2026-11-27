/** Menu Quiz: everyone answers at once, in timed rounds. Right answers score, with a small bonus for speed. */
import { GAME_LIMITS, type QuizView } from '@tablesync/contracts';
import { z } from 'zod';
import { rank, type Ctx, type GameDefinition, type Outcome } from '../engine';
import { generateQuestions, type Question, type QuizDish } from './questions';

export const ROUNDS = 8;
export const QUESTION_MS = 15_000;
export const REVEAL_MS = 5_000;
const RIGHT_POINTS = 100;
const SPEED_BONUS = 50;

export interface QuizState {
  phase: 'question' | 'reveal' | 'finished';
  index: number;
  questions: Question[];
  endsAt: number | null;
  /** `from` is the first round the player may answer: later than 0 for a late arrival. */
  players: Record<string, { score: number; active: boolean; from: number }>;
  /** Answers and points of the current round only. */
  answers: Record<string, { choice: number; at: number }>;
  gained: Record<string, number>;
}

const moveSchema = z.strictObject({ type: z.literal('answer'), question: z.int().min(0).max(100), choice: z.int().min(0).max(3) });
export type QuizMove = z.infer<typeof moveSchema>;

const refuse = (reason: string): Outcome<QuizState> => ({ ok: false, reason });
const eligible = (state: QuizState) => Object.entries(state.players).filter(([, p]) => p.active && p.from <= state.index).map(([id]) => id);

/** Scores the open round and shows the answer. */
function reveal(state: QuizState, now: number): QuizState {
  const question = state.questions[state.index]!;
  const players = { ...state.players };
  const gained: Record<string, number> = {};
  for (const [id, answer] of Object.entries(state.answers)) {
    const player = players[id]!;
    const left = Math.max(0, (state.endsAt ?? answer.at) - answer.at);
    const points = answer.choice === question.correct ? RIGHT_POINTS + Math.round((SPEED_BONUS * left) / QUESTION_MS) : 0;
    gained[id] = points;
    players[id] = { ...player, score: player.score + points };
  }
  return { ...state, phase: 'reveal', players, gained, endsAt: now + REVEAL_MS };
}

/** Closes the round early once nobody who is still here has an answer outstanding. */
function revealIfAllAnswered(state: QuizState, now: number): QuizState {
  if (state.phase !== 'question') return state;
  const waiting = eligible(state);
  return waiting.length > 0 && waiting.every((id) => state.answers[id]) ? reveal(state, now) : state;
}

const standings = (state: QuizState) => rank(Object.entries(state.players).map(([playerId, p]) => ({ playerId, score: p.score })));

export const menuQuiz: GameDefinition<QuizState, QuizMove, QuizView, QuizDish[]> = {
  key: 'menu-quiz',
  players: { min: 1, max: GAME_LIMITS.maxPlayers },
  moveSchema,

  setup({ players, content, now, random }) {
    return {
      phase: 'question',
      index: 0,
      questions: generateQuestions(content, random, ROUNDS),
      endsAt: now + QUESTION_MS,
      players: Object.fromEntries(players.map((id) => [id, { score: 0, active: true, from: 0 }])),
      answers: {},
      gained: {},
    };
  },

  apply(state, playerId, move, ctx: Ctx) {
    const player = state.players[playerId];
    if (!player?.active) return refuse('You are not in this game');
    if (state.phase !== 'question') return refuse('Answers are closed');
    if (move.question !== state.index) return refuse('That question is over');
    if (player.from > state.index) return refuse('You join from the next question');
    if (ctx.now > state.endsAt!) return refuse('Time is up');
    if (state.answers[playerId]) return refuse('You have already answered');
    const next: QuizState = { ...state, answers: { ...state.answers, [playerId]: { choice: move.choice, at: ctx.now } } };
    return { ok: true, state: revealIfAllAnswered(next, ctx.now) };
  },

  deadline: (state) => (state.phase === 'finished' ? null : state.endsAt),

  onDeadline(state, ctx) {
    if (state.phase === 'finished' || ctx.now < state.endsAt!) return state;
    if (state.phase === 'question') return reveal(state, ctx.now);
    if (state.index + 1 >= state.questions.length) return { ...state, phase: 'finished', endsAt: null };
    return { ...state, phase: 'question', index: state.index + 1, answers: {}, gained: {}, endsAt: ctx.now + QUESTION_MS };
  },

  playerLeft(state, playerId, ctx) {
    const player = state.players[playerId];
    if (!player?.active) return state;
    return revealIfAllAnswered({ ...state, players: { ...state.players, [playerId]: { ...player, active: false } } }, ctx.now);
  },

  playerJoined(state, playerId) {
    const known = state.players[playerId];
    if (state.phase === 'finished') return refuse('This game is over');
    if (known) return { ok: true, state: { ...state, players: { ...state.players, [playerId]: { ...known, active: true } } } };
    if (state.index + 1 >= state.questions.length) return refuse('This game is nearly over');
    return { ok: true, state: { ...state, players: { ...state.players, [playerId]: { score: 0, active: true, from: state.index + 1 } } } };
  },

  view(state, playerId) {
    const question = state.questions[state.index]!;
    const player = playerId === null ? undefined : state.players[playerId];
    const over = state.phase === 'finished';
    const shown = state.phase === 'reveal';
    return {
      phase: state.phase,
      round: state.index + 1,
      total: state.questions.length,
      endsAt: state.endsAt,
      question: over ? null : { type: question.type, prompt: question.prompt, imagePath: question.imagePath, options: question.options },
      yourChoice: over || playerId === null ? null : (state.answers[playerId]?.choice ?? null),
      correct: shown ? question.correct : null,
      gained: shown && playerId !== null ? (state.gained[playerId] ?? 0) : null,
      answered: Object.keys(state.answers).length,
      playing: !!player?.active && player.from <= state.index,
      standings: standings(state),
    };
  },

  standings,
  result: (state) => (state.phase === 'finished' ? standings(state) : null),
};

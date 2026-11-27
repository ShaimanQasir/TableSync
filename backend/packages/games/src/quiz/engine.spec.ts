import fc from 'fast-check';
import { seededRandom, type Ctx } from '../engine';
import { menuQuiz, QUESTION_MS, REVEAL_MS, type QuizState } from './engine';
import { generateQuestions, type QuizDish } from './questions';

const dish = (n: number, over: Partial<QuizDish> = {}): QuizDish => ({
  id: `d${n}`, name: `Dish ${n}`, priceMinor: 100 * n, spiceLevel: n % 6, imagePath: `/photo/${n}`,
  ingredients: [{ name: `Herb ${n}`, allergens: [] }, { name: 'Salt', allergens: [] }, { name: 'Peanuts', allergens: ['PEANUT'] }].slice(0, n % 2 ? 3 : 2),
  ...over,
});
const MENU = Array.from({ length: 10 }, (_, i) => dish(i + 1));

const at = (now: number): Ctx => ({ now, random: seededRandom(1) });
const start = (players = ['a', 'b']): QuizState => menuQuiz.setup({ players, content: MENU, now: 0, random: seededRandom(7) });
const answer = (state: QuizState, player: string, choice: number, now: number) => menuQuiz.apply(state, player, { type: 'answer', question: state.index, choice }, at(now));
const ok = (outcome: ReturnType<typeof answer>): QuizState => {
  if (!outcome.ok) throw new Error(outcome.reason);
  return outcome.state;
};
const right = (state: QuizState) => state.questions[state.index]!.correct;

describe('question generator', () => {
  it('makes eight questions with four different options and one right answer', () => {
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        const questions = generateQuestions(MENU, seededRandom(seed));
        expect(questions).toHaveLength(8);
        for (const q of questions) {
          expect(new Set(q.options).size).toBe(4);
          expect(q.correct).toBeGreaterThanOrEqual(0);
          expect(q.correct).toBeLessThan(4);
        }
      }),
    );
  });

  it('has exactly one right answer to every menu question, and never asks about an allergen', () => {
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        for (const q of generateQuestions(MENU, seededRandom(seed))) {
          if (q.type === 'trivia') continue;
          const options = q.options.map((name) => MENU.find((d) => d.name === name)!);
          const chosen = options[q.correct]!;
          const others = options.filter((d) => d !== chosen);
          if (q.type === 'spiciest') expect(others.every((d) => d.spiceLevel < chosen.spiceLevel)).toBe(true);
          if (q.type === 'cheapest') expect(others.every((d) => d.priceMinor > chosen.priceMinor)).toBe(true);
          if (q.type === 'photo') expect(q.imagePath).toBe(chosen.imagePath);
          if (q.type === 'ingredient') {
            expect(q.prompt.toLowerCase()).not.toContain('peanut');
            const subject = q.prompt.replace('Which dish is cooked with ', '').replace('?', '');
            const contains = (d: QuizDish) => d.ingredients.some((i) => i.name.toLowerCase() === subject);
            expect(contains(chosen)).toBe(true);
            expect(others.some(contains)).toBe(false);
          }
        }
      }),
    );
  });

  it('falls back to trivia when the menu is too small to ask fairly', () => {
    const questions = generateQuestions([dish(1), dish(2)], seededRandom(3));
    expect(questions).toHaveLength(8);
    expect(questions.every((q) => q.type === 'trivia')).toBe(true);
  });

  it('asks no photo question with fewer than four photographed dishes', () => {
    const menu = MENU.map((d, i) => ({ ...d, imagePath: i < 3 ? d.imagePath : null }));
    expect(generateQuestions(menu, seededRandom(5)).some((q) => q.type === 'photo')).toBe(false);
  });

  it('asks no spiciness question when every dish is equally spicy', () => {
    const menu = MENU.map((d) => ({ ...d, spiceLevel: 2 }));
    expect(generateQuestions(menu, seededRandom(5)).some((q) => q.type === 'spiciest')).toBe(false);
  });
});

describe('menu quiz', () => {
  it('never shows the right answer or another choice while a question is open', () => {
    const state = ok(answer(start(), 'a', 2, 1000));
    for (const player of ['a', 'b', null]) {
      const view = menuQuiz.view(state, player);
      expect(view.correct).toBeNull();
      expect(view.gained).toBeNull();
      expect(JSON.stringify(view)).not.toContain('"correct":' + right(state));
    }
    expect(menuQuiz.view(state, 'b').yourChoice).toBeNull();
    expect(menuQuiz.view(state, 'b').answered).toBe(1);
  });

  it('closes the round as soon as everyone has answered, scoring speed', () => {
    let state = start();
    const correct = right(state);
    state = ok(answer(state, 'a', correct, 0));
    state = ok(answer(state, 'b', correct, QUESTION_MS));
    expect(state.phase).toBe('reveal');
    expect(menuQuiz.view(state, 'a')).toMatchObject({ correct, gained: 150 });
    expect(menuQuiz.view(state, 'b')).toMatchObject({ correct, gained: 100 });
  });

  it('gives nothing for a wrong answer', () => {
    let state = start(['a']);
    state = ok(answer(state, 'a', (right(state) + 1) % 4, 10));
    expect(menuQuiz.view(state, 'a').gained).toBe(0);
  });

  it('refuses a late, repeated, outdated or stranger answer', () => {
    const state = start();
    expect(answer(state, 'a', 0, QUESTION_MS + 1).ok).toBe(false);
    expect(answer(state, 'stranger', 0, 1).ok).toBe(false);
    expect(answer(ok(answer(state, 'a', 0, 1)), 'a', 1, 2).ok).toBe(false);
    expect(menuQuiz.apply(state, 'a', { type: 'answer', question: 3, choice: 0 }, at(1)).ok).toBe(false);
  });

  it('moves on by itself when time runs out', () => {
    let state = start();
    expect(menuQuiz.onDeadline(state, at(1))).toBe(state);
    state = menuQuiz.onDeadline(state, at(QUESTION_MS));
    expect(state.phase).toBe('reveal');
    state = menuQuiz.onDeadline(state, at(QUESTION_MS + REVEAL_MS));
    expect(state).toMatchObject({ phase: 'question', index: 1 });
  });

  it('does not wait for a player who left', () => {
    let state = ok(answer(start(), 'a', 0, 1));
    state = menuQuiz.playerLeft(state, 'b', at(2));
    expect(state.phase).toBe('reveal');
  });

  it('lets a late arrival play from the next question', () => {
    const joined = menuQuiz.playerJoined!(start(['a']), 'late', at(1));
    let state = ok(joined);
    expect(menuQuiz.view(state, 'late').playing).toBe(false);
    expect(answer(state, 'late', 0, 2).ok).toBe(false);
    // The late arrival is not waited for.
    state = ok(answer(state, 'a', 0, 3));
    expect(state.phase).toBe('reveal');
    state = menuQuiz.onDeadline(state, at(3 + REVEAL_MS));
    expect(menuQuiz.view(state, 'late').playing).toBe(true);
  });

  it('always ends, whatever the players do, with a place for everyone', () => {
    const step = fc.record({ player: fc.constantFrom('a', 'b', 'c'), action: fc.constantFrom('answer', 'leave', 'join', 'wait'), choice: fc.integer({ min: 0, max: 3 }), after: fc.integer({ min: 0, max: 20_000 }) });
    fc.assert(
      fc.property(fc.array(step, { maxLength: 60 }), (steps) => {
        let state = start(['a', 'b', 'c']);
        let now = 0;
        for (const s of steps) {
          now += s.after;
          if (s.action === 'answer') {
            const outcome = answer(state, s.player, s.choice, now);
            if (outcome.ok) state = outcome.state;
          } else if (s.action === 'leave') state = menuQuiz.playerLeft(state, s.player, at(now));
          else if (s.action === 'join') {
            const outcome = menuQuiz.playerJoined!(state, s.player, at(now));
            if (outcome.ok) state = outcome.state;
          } else state = menuQuiz.onDeadline(state, at(now));
          expect(state.index).toBeLessThan(state.questions.length);
          if (state.phase === 'question') expect(menuQuiz.view(state, s.player).correct).toBeNull();
        }
        for (let guard = 0; state.phase !== 'finished' && guard < 100; guard++) state = menuQuiz.onDeadline(state, at(menuQuiz.deadline(state)!));
        expect(state.phase).toBe('finished');
        expect(menuQuiz.deadline(state)).toBeNull();
        const results = menuQuiz.result(state)!;
        expect(results).toHaveLength(3);
        for (const r of results) expect(r.placement).toBeGreaterThanOrEqual(1);
      }),
      { numRuns: 200 },
    );
  });
});

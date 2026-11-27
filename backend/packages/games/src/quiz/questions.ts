/**
 * Builds Menu Quiz questions from what a guest can already see on the menu. Recipe amounts and cooking steps are never used,
 * and nothing is ever asked about allergens: a generated answer must never be read as safety advice. Every question has
 * exactly one right answer; a question type is skipped when the menu has too little to ask fairly.
 */
import type { QuizQuestionType } from '@tablesync/contracts';
import { shuffle } from '../engine';
import { TRIVIA } from './trivia';

export interface QuizDish {
  id: string;
  name: string;
  priceMinor: number;
  spiceLevel: number;
  imagePath: string | null;
  ingredients: { name: string; allergens: string[] }[];
}

export interface Question {
  type: QuizQuestionType;
  prompt: string;
  imagePath: string | null;
  options: string[];
  correct: number;
}

/** The part of the public menu the quiz reads. */
export interface MenuLike {
  categories: { dishes: QuizDish[] }[];
}

export const menuToQuizContent = (menu: MenuLike): QuizDish[] =>
  menu.categories.flatMap((c) =>
    c.dishes.map((d) => ({
      id: d.id, name: d.name, priceMinor: d.priceMinor, spiceLevel: d.spiceLevel, imagePath: d.imagePath,
      ingredients: d.ingredients.map((i) => ({ name: i.name, allergens: [...i.allergens] })),
    })),
  );

const OPTIONS = 4;
/** At least this many trivia questions are mixed in, so a quiz is not only about the menu. */
const MIN_TRIVIA = 2;

type Maker = (dishes: QuizDish[], random: () => number) => Question | null;

const pick = <T>(items: readonly T[], random: () => number): T | undefined => items[Math.floor(random() * items.length)];

/** Puts the right answer among three wrong ones in a random order. */
function ask(type: QuizQuestionType, prompt: string, imagePath: string | null, right: string, wrong: readonly string[], random: () => number): Question {
  const options = shuffle([right, ...shuffle(wrong, random).slice(0, OPTIONS - 1)], random);
  return { type, prompt, imagePath, options, correct: options.indexOf(right) };
}

/** A dish that beats at least three others on a measure; those it beats are the wrong answers, so ties never appear. */
function extreme(type: QuizQuestionType, prompt: string, dishes: QuizDish[], beats: (a: QuizDish, b: QuizDish) => boolean, random: () => number): Question | null {
  const candidates = dishes.filter((d) => dishes.filter((other) => beats(d, other)).length >= OPTIONS - 1);
  const right = pick(candidates, random);
  if (!right) return null;
  return ask(type, prompt, null, right.name, dishes.filter((other) => beats(right, other)).map((d) => d.name), random);
}

const photo: Maker = (dishes, random) => {
  // A photo shared by two dishes would make two answers right.
  const withPhoto = dishes.filter((d) => d.imagePath && dishes.filter((o) => o.imagePath === d.imagePath).length === 1);
  const right = withPhoto.length >= OPTIONS ? pick(withPhoto, random) : undefined;
  if (!right) return null;
  return ask('photo', 'Which dish is in this photo?', right.imagePath, right.name, withPhoto.filter((d) => d.id !== right.id).map((d) => d.name), random);
};

const spiciest: Maker = (dishes, random) => extreme('spiciest', 'Which of these is the spiciest?', dishes, (a, b) => a.spiceLevel > b.spiceLevel, random);

const cheapest: Maker = (dishes, random) => extreme('cheapest', 'Which of these costs the least?', dishes, (a, b) => a.priceMinor < b.priceMinor, random);

const ingredient: Maker = (dishes, random) => {
  const all = dishes.flatMap((d) => d.ingredients);
  const unsafe = new Set(all.filter((i) => i.allergens.length > 0).map((i) => i.name));
  const subjects = [...new Set(all.map((i) => i.name))].filter((name) => name && !unsafe.has(name));
  for (const subject of shuffle(subjects, random)) {
    const has = (d: QuizDish) => d.ingredients.some((i) => i.name === subject);
    const firstWord = subject.toLowerCase().split(/\s+/)[0]!;
    const named = (d: QuizDish) => d.name.toLowerCase().includes(firstWord);
    // A dish whose name gives the answer away, or hints at it while not containing it, is left out.
    const right = pick(dishes.filter((d) => has(d) && !named(d)), random);
    const wrong = dishes.filter((d) => !has(d) && !named(d));
    if (right && wrong.length >= OPTIONS - 1) {
      return ask('ingredient', `Which dish is cooked with ${subject.toLowerCase()}?`, null, right.name, wrong.map((d) => d.name), random);
    }
  }
  return null;
};

const trivia = (count: number, random: () => number): Question[] =>
  shuffle(TRIVIA, random)
    .slice(0, count)
    .map((t) => ask('trivia', t.prompt, null, t.options[0], t.options.slice(1), random));

export function generateQuestions(menu: QuizDish[], random: () => number, count = 8): Question[] {
  // Answers are shown as names, so each name may stand for one dish only.
  const dishes = [...new Map(menu.filter((d) => d.name).map((d) => [d.name, d])).values()];
  const wanted = Math.max(0, count - MIN_TRIVIA);
  const made: Question[] = [];
  const seen = new Set<string>();
  let makers = shuffle([photo, spiciest, cheapest, ingredient], random);

  // Take the question types in turn; one that cannot produce anything new after a few tries is dropped.
  for (let turn = 0; made.length < wanted && makers.length > 0; turn++) {
    const maker = makers[turn % makers.length]!;
    let added = false;
    for (let attempt = 0; attempt < 6 && !added; attempt++) {
      const question = maker(dishes, random);
      if (!question) break;
      const key = `${question.prompt}|${question.options[question.correct]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      made.push(question);
      added = true;
    }
    if (!added) makers = makers.filter((m) => m !== maker);
  }
  return shuffle([...made, ...trivia(count - made.length, random)], random);
}

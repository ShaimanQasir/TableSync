import type { Mood } from '@tablesync/contracts';
import { evaluateDish, type DishFacts, type GuestProfile } from './safety';

export interface RecommendableDish {
  facts: DishFacts;
  priceMinor: number;
  spiceLevel: number;
  serves: number;
  caloriesKcal: number | null;
  prepMinutes: number;
}
export interface RecommendRequest {
  profile: GuestProfile;
  mood?: Mood | undefined;
  budgetMinor?: number | undefined;
  spiceMax?: number | undefined;
  partySize: number;
  limit: number;
}
export interface Recommendation {
  dishId: string;
  score: number;
  reasons: string[];
}
export interface RecommendResult {
  recommendations: Recommendation[];
  excluded: { unsafe: number; overBudget: number; tooSpicy: number };
}

type Rule = (dish: RecommendableDish, ctx: { priceP75: number }) => { points: number; reason: string } | null;

/** Mood rules use only facts we already store about a dish: spice, calories, prep time, price, portion. */
const MOOD_RULES: Record<Mood, Rule[]> = {
  COSY: [
    (d) => (d.spiceLevel <= 2 ? { points: 2, reason: 'Mild and comforting' } : null),
    (d) => ((d.caloriesKcal ?? 0) >= 450 ? { points: 2, reason: 'Hearty portion' } : null),
  ],
  LIGHT: [
    (d) => (d.caloriesKcal !== null && d.caloriesKcal <= 450 ? { points: 3, reason: 'Light on calories' } : null),
    (d) => (d.spiceLevel <= 3 ? { points: 1, reason: 'Gentle on the palate' } : null),
  ],
  TREAT: [
    (d, c) => (d.priceMinor >= c.priceP75 ? { points: 3, reason: 'A premium treat' } : null),
    (d) => (d.serves >= 2 ? { points: 1, reason: 'Made to share' } : null),
  ],
  QUICK: [(d) => (d.prepMinutes <= 10 ? { points: 3, reason: `Ready in ${d.prepMinutes} minutes` } : null)],
  ADVENTUROUS: [(d) => (d.spiceLevel >= 4 ? { points: 3, reason: 'Bold and spicy' } : null)],
};

const percentile75 = (values: number[]): number => {
  if (values.length === 0) return Number.POSITIVE_INFINITY;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.75))] ?? 0;
};

/** Safety and budget are hard filters; mood and party size only rank what is already allowed. */
export function recommend(dishes: RecommendableDish[], request: RecommendRequest): RecommendResult {
  const excluded = { unsafe: 0, overBudget: 0, tooSpicy: 0 };
  const candidates = dishes.filter((d) => {
    if (!evaluateDish(d.facts, request.profile).safe) return void excluded.unsafe++;
    if (request.budgetMinor !== undefined && d.priceMinor > request.budgetMinor) return void excluded.overBudget++;
    if (request.spiceMax !== undefined && d.spiceLevel > request.spiceMax) return void excluded.tooSpicy++;
    return true;
  });

  const ctx = { priceP75: percentile75(candidates.map((d) => d.priceMinor)) };
  const scored = candidates.map((dish) => {
    const parts = [
      ...(request.mood ? MOOD_RULES[request.mood] : []).map((rule) => rule(dish, ctx)),
      request.partySize > 1 && dish.serves >= 2 ? { points: 1, reason: 'Good for sharing' } : null,
      request.budgetMinor !== undefined ? { points: 1, reason: 'Within your budget' } : null,
    ].filter((p): p is { points: number; reason: string } => p !== null);
    return {
      dish,
      score: parts.reduce((sum, p) => sum + p.points, 0),
      reasons: parts.length > 0 ? parts.map((p) => p.reason) : ['Safe for you'],
    };
  });

  scored.sort((a, b) => b.score - a.score || a.dish.priceMinor - b.dish.priceMinor || a.dish.facts.id.localeCompare(b.dish.facts.id));
  return {
    recommendations: scored.slice(0, request.limit).map((s) => ({ dishId: s.dish.facts.id, score: s.score, reasons: s.reasons })),
    excluded,
  };
}

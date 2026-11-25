import { dishAllergens, dishDietConflicts, type DishFacts } from '@tablesync/domain';
import type { DishGraph } from './dish-graph';

/** The part of a dish that safety rules read; both the full graph and the lean ordering graph satisfy it. */
interface FactSource {
  id: string;
  ingredients: { isRemovable: boolean; ingredient: { id: string; allergens: { allergenCode: string }[]; dietConflicts: { dietCode: string }[] } }[];
}

/** Picks the requested language, then the restaurant default, then anything: a missing translation never hides a dish. */
export function pickTranslation<T extends { localeCode: string }>(rows: T[], locale: string, fallback: string): T | undefined {
  return rows.find((r) => r.localeCode === locale) ?? rows.find((r) => r.localeCode === fallback) ?? rows[0];
}

export interface LocaleContext {
  locale: string;
  defaultLocale: string;
}

/** The facts the safety rules need, taken from the ingredient list (never typed by hand). */
export const toFacts = (dish: FactSource): DishFacts => ({
  id: dish.id,
  ingredients: dish.ingredients.map((i) => ({
    ingredientId: i.ingredient.id,
    isRemovable: i.isRemovable,
    allergens: i.ingredient.allergens.map((a) => a.allergenCode),
    dietConflicts: i.ingredient.dietConflicts.map((d) => d.dietCode),
  })),
});

/**
 * CUSTOMER VIEW of a dish: names, ingredients, allergens, diet suitability, spice, portion, calories.
 * It deliberately contains no quantities and no recipe steps (those belong to the cook view).
 */
export function toCustomerDish(dish: DishGraph, ctx: LocaleContext, available: boolean, allDiets: string[]) {
  const text = pickTranslation(dish.translations, ctx.locale, ctx.defaultLocale);
  const facts = toFacts(dish);
  const conflicts = dishDietConflicts(facts);
  return {
    id: dish.id,
    name: text?.name ?? '',
    description: text?.description ?? null,
    priceMinor: dish.priceMinor,
    spiceLevel: dish.spiceLevel,
    serves: dish.serves,
    caloriesKcal: dish.caloriesKcal,
    prepMinutes: dish.prepMinutes,
    imagePath: dish.imagePath,
    available,
    allergens: dishAllergens(facts),
    dietConflicts: conflicts,
    suitableDiets: allDiets.filter((d) => !conflicts.some((c) => c.code === d)),
    ingredients: dish.ingredients.map((i) => ({
      id: i.ingredient.id,
      name: pickTranslation(i.ingredient.translations, ctx.locale, ctx.defaultLocale)?.name ?? '',
      isRemovable: i.isRemovable,
      allergens: i.ingredient.allergens.map((a) => a.allergenCode),
      dietConflicts: i.ingredient.dietConflicts.map((d) => d.dietCode),
    })),
  };
}

export interface CookDish extends DishGraph {
  steps: { stepNo: number; instruction: string; durationSeconds: number | null }[];
  station: { id: string; name: string };
}

const round3 = (n: number): number => Math.round(n * 1000) / 1000;

/**
 * COOK VIEW of the same dish: exact quantities scaled to the number of portions ordered,
 * the numbered method with timers, the station, and the allergens to guard against cross-contact.
 */
export function toCookView(dish: CookDish, portions: number, ctx: LocaleContext) {
  return {
    dishId: dish.id,
    name: pickTranslation(dish.translations, ctx.locale, ctx.defaultLocale)?.name ?? '',
    station: dish.station,
    prepMinutes: dish.prepMinutes,
    portions,
    ingredients: dish.ingredients.map((i) => ({
      ingredientId: i.ingredient.id,
      name: pickTranslation(i.ingredient.translations, ctx.locale, ctx.defaultLocale)?.name ?? '',
      quantity: round3(Number(i.quantity) * portions),
      unit: i.unitCode,
      isRemovable: i.isRemovable,
    })),
    steps: dish.steps.map((s) => ({ stepNo: s.stepNo, instruction: s.instruction, durationSeconds: s.durationSeconds })),
    allergenChecklist: dishAllergens(toFacts(dish)).map((a) => a.code),
  };
}

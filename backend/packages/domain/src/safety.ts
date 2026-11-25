export interface IngredientFacts {
  ingredientId: string;
  isRemovable: boolean;
  allergens: string[];
  dietConflicts: string[];
}
export interface DishFacts {
  id: string;
  ingredients: IngredientFacts[];
}
export interface GuestProfile {
  allergens: string[];
  diets: string[];
}
export interface Flag {
  code: string;
  /** True when every ingredient that causes the flag can be removed on request. */
  avoidable: boolean;
}
export interface SafetyVerdict {
  safe: boolean;
  blockedBy: { allergens: string[]; diets: string[] };
}

function collect(ingredients: IngredientFacts[], pick: (i: IngredientFacts) => string[]): Flag[] {
  const byCode = new Map<string, boolean>();
  for (const ingredient of ingredients) {
    for (const code of pick(ingredient)) {
      byCode.set(code, (byCode.get(code) ?? true) && ingredient.isRemovable);
    }
  }
  return [...byCode].map(([code, avoidable]) => ({ code, avoidable })).sort((a, b) => a.code.localeCompare(b.code));
}

/** Allergens are derived from ingredients only; nobody types them by hand. */
export const dishAllergens = (dish: DishFacts): Flag[] => collect(dish.ingredients, (i) => i.allergens);
export const dishDietConflicts = (dish: DishFacts): Flag[] => collect(dish.ingredients, (i) => i.dietConflicts);

/** A dish is unsafe if any remaining (not omitted) ingredient carries a guest allergen or breaks a guest diet. */
export function evaluateDish(dish: DishFacts, profile: GuestProfile, omittedIngredientIds: string[] = []): SafetyVerdict {
  const omitted = new Set(omittedIngredientIds);
  const remaining = dish.ingredients.filter((i) => !omitted.has(i.ingredientId));
  const allergens = collect(remaining, (i) => i.allergens).map((f) => f.code).filter((c) => profile.allergens.includes(c));
  const diets = collect(remaining, (i) => i.dietConflicts).map((f) => f.code).filter((c) => profile.diets.includes(c));
  return { safe: allergens.length === 0 && diets.length === 0, blockedBy: { allergens, diets } };
}

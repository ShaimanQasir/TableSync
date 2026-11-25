import type { MenuDish } from '@/api';

export interface DishSafety {
  /** safe: nothing relevant. adjustable: only avoidable ingredients conflict, so removing them makes it safe. unsafe: cannot be made safe. */
  level: 'safe' | 'adjustable' | 'unsafe';
  /** The guest's allergens this dish contains. */
  allergens: string[];
  /** Ingredient ids to leave out so the dish becomes safe (only for `adjustable`). */
  omissions: string[];
  /** Diets the guest follows that this dish does not meet. A warning only: the guest decides. */
  dietWarnings: string[];
}

/** Matches the server's allergen rules for display, so a guest sees the problem before ordering. The server checks again on every order. */
export function assessDish(dish: MenuDish, guestAllergens: string[], guestDiets: string[]): DishSafety {
  const conflicts = dish.allergens.filter((a) => guestAllergens.includes(a.code));
  const dietWarnings = dish.dietConflicts.filter((d) => guestDiets.includes(d.code)).map((d) => d.code);
  if (conflicts.length === 0) return { level: 'safe', allergens: [], omissions: [], dietWarnings };

  const allergens = conflicts.map((c) => c.code);
  if (conflicts.some((c) => !c.avoidable)) return { level: 'unsafe', allergens, omissions: [], dietWarnings };

  const omissions = dish.ingredients.filter((i) => i.isRemovable && i.allergens.some((a) => guestAllergens.includes(a))).map((i) => i.id);
  return { level: 'adjustable', allergens, omissions, dietWarnings };
}

export interface Translation {
  locale: string;
  name: string;
}

export interface Station {
  id: string;
  name: string;
  sortOrder: number;
}

export interface Category {
  id: string;
  sortOrder: number;
  translations: { localeCode: string; name: string }[];
}

export interface Ingredient {
  id: string;
  translations: { localeCode: string; name: string }[];
  allergens: { allergenCode: string }[];
  dietConflicts: { dietCode: string }[];
}

export interface DishText extends Translation {
  description: string | null;
}

export interface DishLine {
  ingredientId: string;
  quantity: number;
  unitCode: string;
  isRemovable: boolean;
}

export interface RecipeStep {
  instruction: string;
  durationSeconds: number | null;
}

/** A dish as managers edit it: every language, exact quantities, the recipe and the allergens worked out from the ingredients. */
export interface AdminDish {
  id: string;
  categoryId: string;
  stationId: string;
  priceMinor: number;
  spiceLevel: number;
  serves: number;
  caloriesKcal: number | null;
  prepMinutes: number;
  imagePath: string | null;
  sortOrder: number;
  /** Changes on every save; sent back so two managers cannot silently overwrite each other. */
  version: number;
  archived: boolean;
  translations: DishText[];
  ingredients: DishLine[];
  allergens: { code: string; avoidable: boolean }[];
  /** Only filled when one dish is loaded, not in the list. */
  steps: RecipeStep[];
}

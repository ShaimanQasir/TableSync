import { createDishBody, recipeBody } from '@tablesync/contracts';
import { parsePrice, priceText } from '@/lib/format';
import type { AdminDish, DishInput, RecipeStep } from '@/api';

interface LocaleText {
  name: string;
  description: string;
}

export interface LineDraft {
  ingredientId: string;
  quantity: string;
  unitCode: string;
  isRemovable: boolean;
}

export interface StepDraft {
  /** Only identifies the row on screen. */
  key: string;
  instruction: string;
  minutes: string;
}

/** What the dish editor holds while someone types: text for every number, so half-typed values are not lost. */
export interface DishDraft {
  categoryId: string;
  stationId: string;
  price: string;
  prepMinutes: string;
  serves: string;
  calories: string;
  spiceLevel: number;
  texts: Record<string, LocaleText>;
  ingredients: LineDraft[];
  steps: StepDraft[];
}

export type DraftErrors = Partial<Record<'name' | 'description' | 'categoryId' | 'stationId' | 'price' | 'prepMinutes' | 'serves' | 'calories' | 'ingredients' | 'steps', string>>;

export const newStep = (instruction = '', minutes = ''): StepDraft => ({ key: crypto.randomUUID(), instruction, minutes });

export function draftFrom(dish: AdminDish | null, locales: string[], start: { categoryId: string; stationId: string }): DishDraft {
  return {
    categoryId: dish?.categoryId ?? start.categoryId,
    stationId: dish?.stationId ?? start.stationId,
    price: dish ? priceText(dish.priceMinor) : '',
    prepMinutes: String(dish?.prepMinutes ?? 15),
    serves: String(dish?.serves ?? 1),
    calories: dish?.caloriesKcal == null ? '' : String(dish.caloriesKcal),
    spiceLevel: dish?.spiceLevel ?? 0,
    texts: Object.fromEntries(
      locales.map((locale) => {
        const saved = dish?.translations.find((t) => t.locale === locale);
        return [locale, { name: saved?.name ?? '', description: saved?.description ?? '' }];
      }),
    ),
    ingredients: dish?.ingredients.map((i) => ({ ...i, quantity: String(i.quantity) })) ?? [],
    // Whole seconds are kept exactly: 90 seconds shows as 1.5 minutes.
    steps: dish?.steps.map((s) => newStep(s.instruction, s.durationSeconds === null ? '' : String(Number((s.durationSeconds / 60).toFixed(4))))) ?? [],
  };
}

const number = (text: string): number => (text.trim() === '' ? Number.NaN : Number(text));

const FIELD_MESSAGES: DraftErrors = {
  categoryId: 'Choose a category',
  stationId: 'Choose a kitchen station',
  prepMinutes: 'A whole number of minutes from 1 to 240',
  serves: 'A whole number from 1 to 20',
  calories: 'A whole number up to 5000, or leave it empty',
};

type Parsed = { ok: true; dish: Omit<DishInput, 'sortOrder' | 'imagePath'>; steps: RecipeStep[] } | { ok: false; errors: DraftErrors };

/**
 * Turns what was typed into the two API payloads (the dish and its recipe), checked with the same rules the server uses.
 * The default language is required; another language is sent only when it has a name.
 */
export function parseDraft(draft: DishDraft, defaultLocale: string): Parsed {
  const errors: DraftErrors = {};
  const priceMinor = parsePrice(draft.price);
  if (priceMinor === null) errors.price = 'Enter a price such as 1450 or 1450.50';

  if (!draft.texts[defaultLocale]?.name.trim()) errors.name = 'Give the dish a name';
  const translations = Object.entries(draft.texts)
    .filter(([locale, text]) => locale === defaultLocale || text.name.trim())
    .map(([locale, text]) => ({ locale, name: text.name, description: text.description.trim() || null }));
  if (Object.entries(draft.texts).some(([locale, t]) => locale !== defaultLocale && !t.name.trim() && t.description.trim())) {
    errors.name = 'A description in another language also needs a name in that language';
  }

  if (draft.ingredients.length === 0) errors.ingredients = 'Add at least one ingredient, so allergies can be checked';
  else if (draft.ingredients.some((line) => !(number(line.quantity) > 0))) errors.ingredients = 'Every ingredient needs an amount above zero';

  const body = {
    categoryId: draft.categoryId,
    stationId: draft.stationId,
    priceMinor: priceMinor ?? 0,
    spiceLevel: draft.spiceLevel,
    serves: number(draft.serves),
    caloriesKcal: draft.calories.trim() ? number(draft.calories) : null,
    prepMinutes: number(draft.prepMinutes),
    translations,
    ingredients: draft.ingredients.map((line) => ({ ...line, quantity: number(line.quantity) })),
  };
  const checked = createDishBody.safeParse(body);
  for (const issue of checked.error?.issues ?? []) {
    const [field, , inner] = issue.path;
    if (field === 'translations') errors[inner === 'description' ? 'description' : 'name'] ??= inner === 'description' ? 'A description is at most 500 characters' : 'A name is at most 120 characters';
    else if (field === 'ingredients') errors.ingredients ??= 'Check the ingredient amounts';
    else if (field === 'priceMinor') errors.price ??= 'That price is too high';
    else if (field === 'caloriesKcal') errors.calories ??= FIELD_MESSAGES.calories;
    else errors[field as keyof DraftErrors] ??= FIELD_MESSAGES[field as keyof DraftErrors];
  }

  const steps = draft.steps
    .filter((s) => s.instruction.trim() || s.minutes.trim())
    .map((s) => ({ instruction: s.instruction, durationSeconds: s.minutes.trim() ? Math.round(number(s.minutes) * 60) : null }));
  const recipe = recipeBody.safeParse({ steps });
  if (!recipe.success) errors.steps = 'Each step needs 3 to 500 characters; times are minutes above zero';

  if (!checked.success || !recipe.success || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, dish: body, steps: recipe.data.steps };
}

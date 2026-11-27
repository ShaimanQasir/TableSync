import { z } from 'zod';
import {
  atLeastOneField, code, localeCode, minorUnits, shortText, slug, sortOrder, translatedNames, hasUniqueKeys, uuid,
} from './common';

const nonEmpty = { message: 'at least one field is required' };

export const createStationBody = z.strictObject({ name: shortText, sortOrder: sortOrder.default(0) });
export const updateStationBody = z.strictObject({ name: shortText, sortOrder }).partial().refine(atLeastOneField, nonEmpty);

export const createCategoryBody = z.strictObject({ sortOrder: sortOrder.default(0), translations: translatedNames });
export const updateCategoryBody = z
  .strictObject({ sortOrder, translations: translatedNames })
  .partial()
  .refine(atLeastOneField, nonEmpty);

const codeSet = z
  .array(code)
  .max(15)
  .refine((items) => new Set(items).size === items.length, { message: 'values must be unique' });

export const createIngredientBody = z.strictObject({
  translations: translatedNames,
  allergens: codeSet.default([]),
  dietConflicts: codeSet.default([]),
});
export const updateIngredientBody = z
  .strictObject({ translations: translatedNames, allergens: codeSet, dietConflicts: codeSet })
  .partial()
  .refine(atLeastOneField, nonEmpty);

const dishTranslation = z.strictObject({
  locale: localeCode,
  name: shortText,
  description: z.string().trim().min(1).max(500).nullable().default(null),
});
const dishIngredient = z.strictObject({
  ingredientId: uuid,
  quantity: z.number().positive().max(100000),
  unitCode: z.string().regex(/^[a-z]{1,10}$/),
  isRemovable: z.boolean().default(false),
});

const dishShape = {
  categoryId: uuid,
  stationId: uuid,
  priceMinor: minorUnits,
  spiceLevel: z.int().min(0).max(5),
  serves: z.int().min(1).max(20),
  caloriesKcal: z.int().min(0).max(5000).nullable(),
  prepMinutes: z.int().min(1).max(240),
  imagePath: z.string().max(500).nullable(),
  sortOrder,
  translations: z.array(dishTranslation).min(1).max(5).refine((items) => hasUniqueKeys(items, (t) => t.locale), { message: 'locales must be unique' }),
  ingredients: z.array(dishIngredient).min(1).max(40).refine((items) => hasUniqueKeys(items, (i) => i.ingredientId), { message: 'ingredients must be unique' }),
};

export const createDishBody = z.strictObject({
  ...dishShape,
  caloriesKcal: dishShape.caloriesKcal.default(null),
  imagePath: dishShape.imagePath.default(null),
  sortOrder: dishShape.sortOrder.default(0),
});
export const updateDishBody = z.strictObject(dishShape).partial().refine(atLeastOneField, nonEmpty);

export const recipeBody = z.strictObject({
  steps: z
    .array(
      z.strictObject({
        instruction: z.string().trim().min(3).max(500),
        durationSeconds: z.int().min(1).max(86400).nullable().default(null),
      }),
    )
    .max(30),
});

/** The new order of a list: every id exactly once, first comes first. */
export const reorderBody = z.strictObject({
  ids: z.array(uuid).min(1).max(500).refine((ids) => new Set(ids).size === ids.length, { message: 'each id may appear once' }),
});

/** A dish photo is sent as a data URL; clients shrink pictures first so they fit the request limit. */
export const MAX_PHOTO_DATA_URL_LENGTH = 240_000;
export const dishPhotoBody = z.strictObject({
  image: z
    .string()
    .max(MAX_PHOTO_DATA_URL_LENGTH, 'the picture is too large')
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, 'a JPEG, PNG or WebP picture'),
});

/** Optimistic concurrency: a client may send If-Match with the dish version it last read. */
export const ifMatchHeaders = z.looseObject({ 'if-match': z.string().regex(/^"?\d{1,9}"?$/).optional() });

export const publicMenuParams = z.strictObject({ restaurantSlug: slug });
export const publicMenuQuery = z.strictObject({ branchId: uuid, locale: localeCode.optional() });
export const dishPreviewQuery = z.strictObject({
  view: z.enum(['cook', 'customer']),
  locale: localeCode.optional(),
  quantity: z.coerce.number().int().min(1).max(50).default(1),
});

import { z } from 'zod';

export const uuid = z.uuid();
export const localeCode = z.string().regex(/^[a-z]{2}$/, 'two-letter lowercase locale code');
export const code = z.string().regex(/^[A-Z][A-Z0-9_]{1,30}$/, 'UPPER_SNAKE_CASE code');
export const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(60);
export const minorUnits = z.int().min(0).max(1_000_000_000);
export const shortText = z.string().trim().min(1).max(120);
export const noteText = z.string().trim().min(1).max(300);
export const sortOrder = z.int().min(0).max(32000);

/** Builds a strict params schema such as `{ branchId: uuid }`. */
export const idParams = <K extends string>(...keys: K[]) =>
  z.strictObject(Object.fromEntries(keys.map((k) => [k, uuid])) as Record<K, typeof uuid>);

/** Shared cursor-pagination query shape. */
export const pageShape = {
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().min(1).max(200).optional(),
};
export const pageQuery = z.strictObject(pageShape);

export const hasUniqueKeys = <T>(items: T[], pick: (item: T) => string): boolean =>
  new Set(items.map(pick)).size === items.length;

export const atLeastOneField = (value: Record<string, unknown>) => Object.keys(value).length > 0;

export const translatedName = z.strictObject({ locale: localeCode, name: shortText });
export const translatedNames = z
  .array(translatedName)
  .min(1)
  .max(5)
  .refine((items) => hasUniqueKeys(items, (t) => t.locale), { message: 'locales must be unique' });

export type PageQuery = z.infer<typeof pageQuery>;

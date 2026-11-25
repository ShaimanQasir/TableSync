import { z } from 'zod';
import { minorUnits, pageShape } from './common';
import { MOODS } from './enums';

export const recommendationBody = z.strictObject({
  mood: z.enum(MOODS).optional(),
  budgetMinor: minorUnits.min(1).optional(),
  spiceMax: z.int().min(0).max(5).optional(),
  partySize: z.int().min(1).max(20).default(1),
  limit: z.int().min(1).max(10).default(5),
});

export const reviewBody = z.strictObject({
  rating: z.int().min(1).max(5),
  comment: z.string().trim().min(1).max(1000).optional(),
});

const day = z.iso.date();
const MAX_RANGE_DAYS = 366;
const rangeOk = (r: { from: string; to: string }) => {
  const span = (Date.parse(r.to) - Date.parse(r.from)) / 86_400_000;
  return span >= 0 && span <= MAX_RANGE_DAYS;
};
const rangeMessage = { message: `from must not be after to, and the range is at most ${MAX_RANGE_DAYS} days` };

export const reportRangeQuery = z.strictObject({ from: day, to: day }).refine(rangeOk, rangeMessage);
export const bestSellersQuery = z
  .strictObject({ from: day, to: day, limit: z.coerce.number().int().min(1).max(50).default(10) })
  .refine(rangeOk, rangeMessage);

export const auditQuery = z.strictObject({ ...pageShape, entityType: z.string().regex(/^[a-z_]{2,40}$/).optional() });

export type RecommendationBody = z.infer<typeof recommendationBody>;

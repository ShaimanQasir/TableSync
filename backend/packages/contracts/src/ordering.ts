import { z } from 'zod';
import { hasUniqueKeys, noteText, pageShape, uuid } from './common';

export const orderItemInput = z.strictObject({
  dishId: uuid,
  quantity: z.int().min(1).max(50),
  note: noteText.optional(),
  omissions: z.array(uuid).max(10).default([]),
});

const itemsInput = z
  .array(orderItemInput)
  .min(1)
  .max(40)
  .refine((items) => hasUniqueKeys(items, (i) => `${i.dishId}:${[...i.omissions].sort().join(',')}:${i.note ?? ''}`), {
    message: 'duplicate lines must be merged into one quantity',
  });

export const submitOrderBody = z.strictObject({
  clientUuid: uuid,
  note: noteText.optional(),
  items: itemsInput,
});

export const rejectOrderBody = z.strictObject({ reason: z.string().trim().min(3).max(300) });
export const voidItemBody = z.strictObject({ reason: z.string().trim().min(3).max(300) });

export const guestOrdersQuery = z.strictObject({ ...pageShape, scope: z.enum(['mine', 'table']).default('mine') });
export const branchOrdersQuery = z.strictObject({ ...pageShape, state: z.enum(['pending', 'all']).default('pending') });
export const kdsQuery = z.strictObject({ stationId: uuid.optional() });

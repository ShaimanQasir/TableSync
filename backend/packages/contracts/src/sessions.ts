import { z } from 'zod';
import { code, uuid } from './common';

export const qrToken = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);

const codeList = z
  .array(code)
  .max(15)
  .refine((items) => new Set(items).size === items.length, { message: 'values must be unique' });

const displayName = z.string().trim().min(1).max(40);

export const joinSessionBody = z.strictObject({
  qrToken,
  /** Only needed where the branch asks for the waiter's code. */
  joinCode: z.string().regex(/^[A-Z0-9]{6}$/).optional(),
  deviceUuid: uuid,
  /** Omit to be named after the seat ("Guest 2"), or to keep the name already saved. */
  displayName: displayName.optional(),
  /** Omit to keep what the guest already saved; a returning device must never silently lose its allergies. */
  allergens: codeList.optional(),
  diets: codeList.optional(),
});

export const walkInGuestBody = z.strictObject({
  displayName,
  allergens: codeList.default([]),
  diets: codeList.default([]),
});
export const preferencesBody = z.strictObject({ displayName: displayName.optional(), allergens: codeList, diets: codeList });
export const moveSessionBody = z.strictObject({ tableId: uuid });
export const qrParams = z.strictObject({ qrToken });

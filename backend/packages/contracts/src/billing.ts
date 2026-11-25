import { z } from 'zod';
import { hasUniqueKeys, minorUnits, uuid } from './common';
import { emailField } from './auth';
import { PAYMENT_METHODS } from './enums';

export const claimSharesBody = z.strictObject({
  claims: z
    .array(z.strictObject({ orderItemId: uuid, weight: z.int().min(1).max(10) }))
    .max(200)
    .refine((items) => hasUniqueKeys(items, (c) => c.orderItemId), { message: 'each item may be claimed once' }),
});

export const createPaymentBody = z
  .strictObject({
    billId: uuid,
    method: z.enum(PAYMENT_METHODS),
    amountMinor: minorUnits.min(1).optional(),
    tipMinor: minorUnits.default(0),
    cardToken: z.string().regex(/^tok_[a-z_]{3,30}$/).optional(),
    reference: z.string().trim().min(3).max(100).optional(),
  })
  .refine((b) => (b.method === 'CARD' || b.method === 'WALLET') === (b.cardToken !== undefined), {
    message: 'cardToken is required for CARD and WALLET and not allowed otherwise',
    path: ['cardToken'],
  })
  .refine((b) => b.method !== 'BANK_TRANSFER' || b.reference !== undefined, {
    message: 'reference is required for BANK_TRANSFER',
    path: ['reference'],
  });

export const idempotencyHeaders = z.looseObject({ 'idempotency-key': uuid });
export const failPaymentBody = z.strictObject({ reason: z.string().trim().min(3).max(200) });
export const receiptBody = z.strictObject({ billId: uuid, email: emailField });

import { z } from 'zod';
import { minorUnits, noteText, pageShape } from './common';
import { CALL_KINDS } from './enums';

export const SERVICE_REQUEST_KINDS = ['WATER', 'CUTLERY', 'OTHER'] as const;
export const isServiceRequest = (kind: string): boolean => (SERVICE_REQUEST_KINDS as readonly string[]).includes(kind);
export const SERVICE_ITEM_KEYS = ['mineral-water', 'mineral-water-large', 'sparkling-water', 'tissues', 'spoon', 'fork', 'knife', 'glass', 'plate'] as const;
export const createCallBody = z.strictObject({ kind: z.enum(CALL_KINDS).optional(), itemKey: z.enum(SERVICE_ITEM_KEYS).optional(), expectedUnitPriceMinor: minorUnits.optional(), note: noteText.optional(), quantity: z.int().min(1).max(100).default(1) })
  .refine((body) => !!body.kind || !!body.itemKey, { message: 'Choose an item or request type', path: ['itemKey'] })
  .refine((body) => !body.itemKey || body.expectedUnitPriceMinor !== undefined, { message: 'Confirm the displayed price', path: ['expectedUnitPriceMinor'] })
  .refine((body) => body.kind !== 'OTHER' || !!body.note || !!body.itemKey, { message: 'Describe what you need', path: ['note'] })
  .refine((body) => !!body.itemKey || (body.kind && isServiceRequest(body.kind)) || body.quantity === 1, { message: 'Only items can have a quantity', path: ['quantity'] });
export const resolveCallBody = z.strictObject({ unitPriceMinor: minorUnits.optional() });
export const branchCallsQuery = z.strictObject({ ...pageShape, state: z.enum(['open', 'all']).default('open') });

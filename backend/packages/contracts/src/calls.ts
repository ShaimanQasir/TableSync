import { z } from 'zod';
import { noteText, pageShape } from './common';
import { CALL_KINDS } from './enums';

export const createCallBody = z.strictObject({ kind: z.enum(CALL_KINDS), note: noteText.optional() });
export const branchCallsQuery = z.strictObject({ ...pageShape, state: z.enum(['open', 'all']).default('open') });

import { zodResolver } from '@hookform/resolvers/zod';
import type { FieldValues, Resolver } from 'react-hook-form';
import type { z } from 'zod';

/** The parts of a Zod issue this mapper reads (kept structural because the schemas come from the shared contracts package). */
interface IssueLike {
  code: string;
  origin?: string;
  minimum?: unknown;
  maximum?: unknown;
  format?: string;
  input?: unknown;
}

/** Plain-language messages for the common rules. Returning nothing keeps the contracts' own message (custom rules already read well). */
export function friendlyIssue(issue: IssueLike): string | undefined {
  if (issue.code === 'invalid_type' && issue.input === undefined) return 'This field is required';
  if (issue.code === 'invalid_format' && issue.format === 'email') return 'Enter a valid email address';
  if (issue.code === 'too_small' && issue.origin === 'string') return issue.minimum === 1 ? 'This field is required' : `At least ${String(issue.minimum)} characters`;
  if (issue.code === 'too_big' && issue.origin === 'string') return `At most ${String(issue.maximum)} characters`;
  if (issue.code === 'invalid_format') return 'This is not in the expected format';
  return undefined;
}

/** A react-hook-form resolver that validates with a contracts schema and shows friendly messages. */
export function contractResolver<S extends z.ZodType<unknown, FieldValues>>(schema: S): Resolver<z.input<S>> {
  // zodResolver returns a resolver typed for its own input; the cast restores the form's field types.
  return zodResolver(schema, { error: friendlyIssue }) as unknown as Resolver<z.input<S>>;
}

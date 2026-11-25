import { z } from 'zod';

export const emailField = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const loginBody = z.strictObject({
  email: emailField,
  password: z.string().min(8).max(128),
});

/** The refresh token travels in the body (mobile) or an httpOnly cookie (web); the body field is optional. */
export const refreshBody = z.strictObject({
  refreshToken: z.string().min(20).max(200).optional(),
});

/** Web keeps the refresh token in an httpOnly cookie; mobile receives it in the response body. */
export const clientHeaders = z.looseObject({ 'x-client-platform': z.enum(['web', 'mobile']).default('mobile') });

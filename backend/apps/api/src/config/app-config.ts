import { z } from 'zod';

const list = (value: string) => value.split(',').map((v) => v.trim()).filter(Boolean);
/** Docker Compose passes unset variables as empty strings; treat those as not set. */
const blankAsUnset = <T extends z.ZodType>(inner: T) => z.preprocess((v) => (v === '' ? undefined : v), inner);

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
    /** The refresh cookie's Secure flag. Defaults to on in production; browsers drop Secure cookies over plain http, so a deployment without TLS must set false. */
    COOKIE_SECURE: z.stringbool().optional(),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().min(1),
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_GUEST_SECRET: z.string().min(32),
    REFRESH_TOKEN_PEPPER: z.string().min(32),
    CORS_ORIGINS: z.string().default('').transform(list),
    PUBLIC_WEB_URL: z.url().default('http://localhost:3000'),
    MAIL_TRANSPORT: z.enum(['log', 'smtp']).default('log'),
    SMTP_URL: z.string().optional(),
    MAIL_FROM: z.string().default('TableSync <receipts@tablesync.local>'),
    DB_LOG_QUERIES: z.stringbool().default(false),
    /** Where table QR images are uploaded: cloudinary://<api key>:<api secret>@<cloud name>. Without it they are kept in the database. */
    CLOUDINARY_URL: blankAsUnset(z.string().regex(/^cloudinary:\/\/[^:@\/]+:[^:@\/]+@[\w-]+$/, 'must look like cloudinary://<api key>:<api secret>@<cloud name>').optional()),
    CLOUDINARY_FOLDER: blankAsUnset(z.string().regex(/^[\w\-\/]{1,100}$/).default('tablesync/table-qr')),
    /** Only for a regional Cloudinary API host (or a test double). The SDK requires https. */
    CLOUDINARY_API_BASE: blankAsUnset(z.url({ protocol: /^https$/ }).optional()),
  })
  .refine((c) => c.MAIL_TRANSPORT !== 'smtp' || !!c.SMTP_URL, { message: 'SMTP_URL is required when MAIL_TRANSPORT=smtp', path: ['SMTP_URL'] })
  // A leaked or reused secret must not be able to forge another kind of token.
  .refine((c) => new Set([c.JWT_ACCESS_SECRET, c.JWT_GUEST_SECRET, c.REFRESH_TOKEN_PEPPER]).size === 3, {
    message: 'JWT_ACCESS_SECRET, JWT_GUEST_SECRET and REFRESH_TOKEN_PEPPER must all be different', path: ['JWT_ACCESS_SECRET'],
  })
  .refine((c) => c.NODE_ENV !== 'production' || ![c.JWT_ACCESS_SECRET, c.JWT_GUEST_SECRET, c.REFRESH_TOKEN_PEPPER].some((s) => s.includes('change-me')), {
    message: 'production must not use the development placeholder secrets', path: ['JWT_ACCESS_SECRET'],
  })
  .refine((c) => c.NODE_ENV !== 'production' || c.CORS_ORIGINS.length > 0, {
    message: 'production needs at least one allowed browser origin', path: ['CORS_ORIGINS'],
  });

export type AppConfig = z.infer<typeof schema>;
export const APP_CONFIG = Symbol('APP_CONFIG');

/** Validates the environment once at boot; the process exits with a readable message when it is wrong. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = schema.safeParse(env);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.') || 'env'}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return result.data;
}

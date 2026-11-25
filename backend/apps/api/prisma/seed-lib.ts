import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../src/database/generated/client';
import { ALLERGENS, CURRENCIES, DIETS, LOCALES, UNITS } from './seed-data';

if (existsSync('.env')) process.loadEnvFile('.env');

/** A client or an interactive transaction: the helpers below work with either. */
export type Db = Prisma.TransactionClient;

export const connect = (): PrismaClient => new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

/** Deterministic UUID (version 5 style) so seeding is idempotent and tests can rely on stable ids. */
export function seedId(...parts: string[]): string {
  const h = createHash('sha1').update(`tablesync:${parts.join(':')}`).digest();
  h[6] = (h[6]! & 0x0f) | 0x50;
  h[8] = (h[8]! & 0x3f) | 0x80;
  const hex = h.subarray(0, 16).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/** Allergens, diets, units, languages and currencies. Every environment needs them, so this is safe to run anywhere, any number of times. */
export async function seedReference(db: Db): Promise<void> {
  for (const c of CURRENCIES) await db.currency.upsert({ where: { code: c.code }, update: c, create: c });
  for (const l of LOCALES) await db.locale.upsert({ where: { code: l.code }, update: l, create: l });
  for (const [i, code] of ALLERGENS.entries()) {
    await db.allergen.upsert({ where: { code }, update: { sortOrder: i }, create: { code, sortOrder: i } });
  }
  for (const [i, code] of DIETS.entries()) {
    await db.diet.upsert({ where: { code }, update: { sortOrder: i }, create: { code, sortOrder: i } });
  }
  for (const u of UNITS) await db.unit.upsert({ where: { code: u.code }, update: { kind: u.kind }, create: { ...u } });
}

export async function seedUser(db: Db, email: string, fullName: string, passwordHash: string, deactivated = false): Promise<string> {
  const id = seedId('user', email);
  const data = { email, fullName, passwordHash, deactivatedAt: deactivated ? new Date() : null };
  await db.user.upsert({ where: { id }, update: data, create: { id, ...data } });
  return id;
}

export async function seedRestaurant(db: Db, slug: string, name: string, currencyCode = 'PKR'): Promise<string> {
  const id = seedId('restaurant', slug);
  await db.restaurant.upsert({
    where: { id }, update: { name },
    create: { id, slug, name, currencyCode, defaultLocaleCode: 'en' },
  });
  await db.restaurantLocale.createMany({ data: LOCALES.map((l) => ({ restaurantId: id, localeCode: l.code })), skipDuplicates: true });
  return id;
}

export async function seedBranch(db: Db, restaurantId: string, key: string, name: string, extra: Record<string, unknown> = {}): Promise<string> {
  const id = seedId('branch', key);
  const data = { restaurantId, name, ...extra };
  await db.branch.upsert({ where: { id }, update: data, create: { id, ...data } });
  return id;
}

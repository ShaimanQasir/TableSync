/**
 * First-run setup for a real deployment (the demo seed refuses to run in production). Safe to run on every start:
 *   1. loads the reference data every environment needs (allergens, diets, units, languages, currencies);
 *   2. when BOOTSTRAP_OWNER_EMAIL and BOOTSTRAP_OWNER_PASSWORD are set and the restaurant does not exist yet, creates the owner account,
 *      the restaurant, one branch and (optionally) a few tables with random QR tokens.
 * Once the restaurant exists nothing is touched again, so a password the owner has changed is never reset.
 */
import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { DEFAULT_TABLE_SEATS } from '@tablesync/contracts';
import { z } from 'zod';
import { connect, seedBranch, seedId, seedReference, seedRestaurant, seedUser, type Db } from './seed-lib';
import { CURRENCIES } from './seed-data';

const slugify = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

/** An unset variable and an empty one (what Docker Compose passes for `VAR=`) both mean "not given". */
const given = (env: NodeJS.ProcessEnv): Record<string, string> => Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => !!e[1]?.trim()));

const options = z
  .object({
    BOOTSTRAP_OWNER_EMAIL: z.email().max(254).optional(),
    BOOTSTRAP_OWNER_PASSWORD: z.string().min(10).max(128).optional(),
    BOOTSTRAP_OWNER_NAME: z.string().min(1).max(80).default('Owner'),
    BOOTSTRAP_RESTAURANT_NAME: z.string().min(1).max(80).default('My Restaurant'),
    BOOTSTRAP_RESTAURANT_SLUG: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(60).optional(),
    BOOTSTRAP_BRANCH_NAME: z.string().min(1).max(80).default('Main'),
    BOOTSTRAP_CURRENCY: z.enum(CURRENCIES.map((c) => c.code) as [string, ...string[]]).default('PKR'),
    BOOTSTRAP_TAX_BP: z.coerce.number().int().min(0).max(10000).default(0),
    BOOTSTRAP_SERVICE_BP: z.coerce.number().int().min(0).max(10000).default(0),
    BOOTSTRAP_TABLES: z.coerce.number().int().min(0).max(200).default(6),
  })
  .refine((o) => (o.BOOTSTRAP_OWNER_EMAIL === undefined) === (o.BOOTSTRAP_OWNER_PASSWORD === undefined), {
    message: 'BOOTSTRAP_OWNER_EMAIL and BOOTSTRAP_OWNER_PASSWORD must be set together', path: ['BOOTSTRAP_OWNER_PASSWORD'],
  });

async function createFirstRestaurant(db: Db, o: z.infer<typeof options>, slug: string): Promise<void> {
  const passwordHash = await argon2.hash(o.BOOTSTRAP_OWNER_PASSWORD!, { type: argon2.argon2id });
  const email = o.BOOTSTRAP_OWNER_EMAIL!.toLowerCase();
  // An existing account (the same person already works elsewhere) keeps its own password.
  const existing = await db.user.findUnique({ where: { email } });
  const userId = existing?.id ?? (await seedUser(db, email, o.BOOTSTRAP_OWNER_NAME, passwordHash));

  const restaurantId = await seedRestaurant(db, slug, o.BOOTSTRAP_RESTAURANT_NAME, o.BOOTSTRAP_CURRENCY);
  await db.restaurantMember.create({ data: { restaurantId, userId, role: 'OWNER' } });
  const branchId = await seedBranch(db, restaurantId, `bootstrap-${slug}`, o.BOOTSTRAP_BRANCH_NAME, {
    taxRateBp: o.BOOTSTRAP_TAX_BP, serviceChargeBp: o.BOOTSTRAP_SERVICE_BP,
  });

  if (o.BOOTSTRAP_TABLES > 0) {
    const areaId = seedId('area', 'bootstrap', slug);
    await db.floorArea.create({ data: { id: areaId, branchId, name: 'Main' } });
    for (let i = 0; i < o.BOOTSTRAP_TABLES; i++) {
      await db.diningTable.create({
        data: { floorAreaId: areaId, label: `T${i + 1}`, seats: DEFAULT_TABLE_SEATS, posX: (i % 4) * 90, posY: Math.floor(i / 4) * 90, qrToken: randomBytes(12).toString('base64url') },
      });
    }
  }
}

async function main(): Promise<void> {
  const parsed = options.safeParse(given(process.env));
  if (!parsed.success) {
    throw new Error(`Invalid bootstrap settings:\n${parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n')}`);
  }
  const o = parsed.data;
  const prisma = connect();
  try {
    await seedReference(prisma);
    console.log('Reference data is in place.');
    if (!o.BOOTSTRAP_OWNER_EMAIL) return console.log('No BOOTSTRAP_OWNER_EMAIL given: not creating an owner or restaurant.');

    const slug = o.BOOTSTRAP_RESTAURANT_SLUG ?? slugify(o.BOOTSTRAP_RESTAURANT_NAME);
    if (!slug) throw new Error('BOOTSTRAP_RESTAURANT_NAME has no letters or digits to build a URL name from; set BOOTSTRAP_RESTAURANT_SLUG.');
    if (await prisma.restaurant.findUnique({ where: { slug } })) return console.log(`Restaurant "${slug}" already exists: nothing to bootstrap.`);

    await prisma.$transaction((tx) => createFirstRestaurant(tx, o, slug), { timeout: 30_000 });
    console.log(`Created restaurant "${slug}" with owner ${o.BOOTSTRAP_OWNER_EMAIL.toLowerCase()} and ${o.BOOTSTRAP_TABLES} table(s). Sign in and change the password.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

import argon2 from 'argon2';
import { DEFAULT_TABLE_SEATS } from '@tablesync/contracts';
import { connect, seedBranch, seedId, seedReference, seedRestaurant, seedUser } from './seed-lib';
import { CATEGORIES, DISHES, INGREDIENTS, PASSWORD, STATIONS } from './seed-data';

const prisma = connect();

async function seedFloor(branchId: string, key: string, areas: Record<string, string[]>) {
  for (const [areaName, labels] of Object.entries(areas)) {
    const areaId = seedId('area', key, areaName);
    await prisma.floorArea.upsert({ where: { id: areaId }, update: { name: areaName }, create: { id: areaId, branchId, name: areaName } });
    for (const [i, label] of labels.entries()) {
      const id = seedId('table', key, label);
      const data = { floorAreaId: areaId, label, seats: DEFAULT_TABLE_SEATS, posX: (i % 4) * 90, posY: Math.floor(i / 4) * 90 };
      // Fixed readable QR tokens are for demo data only; production tokens are random (see FloorService).
      await prisma.diningTable.upsert({ where: { id }, update: data, create: { id, qrToken: `DEMO-${key}-${label}`.toUpperCase(), ...data } });
    }
  }
}

async function seedMenu(restaurantId: string, tag: string) {
  const stationIds = new Map<string, string>();
  for (const [key, name] of Object.entries(STATIONS)) {
    const id = seedId('station', tag, key);
    await prisma.station.upsert({ where: { id }, update: { name }, create: { id, restaurantId, name } });
    stationIds.set(key, id);
  }
  const categoryIds = new Map<string, string>();
  for (const [i, [key, [en, ur]]] of Object.entries(CATEGORIES).entries()) {
    const id = seedId('category', tag, key);
    await prisma.menuCategory.upsert({ where: { id }, update: { sortOrder: i }, create: { id, restaurantId, sortOrder: i } });
    await prisma.menuCategoryTranslation.deleteMany({ where: { categoryId: id } });
    await prisma.menuCategoryTranslation.createMany({ data: [{ categoryId: id, localeCode: 'en', name: en }, { categoryId: id, localeCode: 'ur', name: ur }] });
    categoryIds.set(key, id);
  }
  const ingredientIds = new Map<string, string>();
  for (const [key, [en, ur, allergens, diets]] of Object.entries(INGREDIENTS)) {
    const id = seedId('ingredient', tag, key);
    await prisma.ingredient.upsert({ where: { id }, update: {}, create: { id, restaurantId } });
    await prisma.ingredientTranslation.deleteMany({ where: { ingredientId: id } });
    await prisma.ingredientTranslation.createMany({ data: [{ ingredientId: id, localeCode: 'en', name: en }, { ingredientId: id, localeCode: 'ur', name: ur }] });
    await prisma.ingredientAllergen.deleteMany({ where: { ingredientId: id } });
    await prisma.ingredientAllergen.createMany({ data: allergens.map((allergenCode) => ({ ingredientId: id, allergenCode })) });
    await prisma.ingredientDietConflict.deleteMany({ where: { ingredientId: id } });
    await prisma.ingredientDietConflict.createMany({ data: diets.map((dietCode) => ({ ingredientId: id, dietCode })) });
    ingredientIds.set(key, id);
  }
  for (const [key, d] of Object.entries(DISHES)) {
    const id = seedId('dish', tag, key);
    const data = {
      categoryId: categoryIds.get(d.category)!, stationId: stationIds.get(d.station)!, priceMinor: d.price,
      spiceLevel: d.spice, serves: d.serves, caloriesKcal: d.kcal, prepMinutes: d.prep,
    };
    await prisma.dish.upsert({ where: { id }, update: data, create: { id, ...data } });
    await prisma.dishTranslation.deleteMany({ where: { dishId: id } });
    await prisma.dishTranslation.createMany({
      data: [{ dishId: id, localeCode: 'en', name: d.name[0], description: d.description[0] },
        { dishId: id, localeCode: 'ur', name: d.name[1], description: d.description[1] }],
    });
    await prisma.dishIngredient.deleteMany({ where: { dishId: id } });
    await prisma.dishIngredient.createMany({
      data: d.lines.map(([ing, quantity, unitCode, removable]) => ({
        dishId: id, ingredientId: ingredientIds.get(ing)!, quantity, unitCode, isRemovable: removable ?? false,
      })),
    });
    await prisma.recipeStep.deleteMany({ where: { dishId: id } });
    await prisma.recipeStep.createMany({
      data: (d.steps ?? []).map(([instruction, durationSeconds], i) => ({ dishId: id, stepNo: i + 1, instruction, durationSeconds })),
    });
  }
}

async function main() {
  // Demo accounts share a published password and tables have guessable QR tokens: never load them into production.
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed demo data when NODE_ENV=production');
  const hash = await argon2.hash(PASSWORD, { type: argon2.argon2id });
  await seedReference(prisma);

  const demo = await seedRestaurant(prisma, 'demo-cafe', 'Demo Cafe');
  const clifton = await seedBranch(prisma, demo, 'clifton', 'Clifton', {
    taxRateBp: 1600, serviceChargeBp: 500, wifiSsid: 'DemoCafe-Guest', wifiPassword: 'welcome2026',
  });
  const express = await seedBranch(prisma, demo, 'express', 'Express Counter', { taxRateBp: 1600, autoApproveOrders: true, selfOpenSessions: true });
  await seedFloor(clifton, 'CLIFTON', { Indoor: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6'], Terrace: ['T7', 'T8'] });
  await seedFloor(express, 'EXPRESS', { Counter: ['C1', 'C2'] });
  await seedMenu(demo, 'demo');

  const other = await seedRestaurant(prisma, 'other-bistro', 'Other Bistro');
  const main = await seedBranch(prisma, other, 'other-main', 'Main');
  await seedFloor(main, 'OTHER', { Hall: ['T1'] });
  await seedMenu(other, 'other');

  const team: [string, string, 'OWNER' | 'MANAGER' | 'WAITER' | 'KITCHEN', string][] = [
    ['owner@democafe.test', 'Demo Owner', 'OWNER', demo], ['manager@democafe.test', 'Demo Manager', 'MANAGER', demo],
    ['waiter@democafe.test', 'Demo Waiter', 'WAITER', demo], ['kitchen@democafe.test', 'Demo Cook', 'KITCHEN', demo],
    // Fixture account used only by the login test suite, so its repeated logins never exhaust a real demo user's rate limit.
    ['qa@democafe.test', 'QA Fixture', 'WAITER', demo],
    ['owner@otherbistro.test', 'Other Owner', 'OWNER', other],
  ];
  for (const [email, name, role, restaurantId] of team) {
    const userId = await seedUser(prisma, email, name, hash);
    await prisma.restaurantMember.upsert({
      where: { restaurantId_userId: { restaurantId, userId } }, update: { role }, create: { restaurantId, userId, role },
    });
  }
  const former = await seedUser(prisma, 'former@democafe.test', 'Former Waiter', hash, true);
  await prisma.restaurantMember.upsert({
    where: { restaurantId_userId: { restaurantId: demo, userId: former } }, update: { role: 'WAITER' }, create: { restaurantId: demo, userId: former, role: 'WAITER' },
  });

  const counts = { users: await prisma.user.count(), dishes: await prisma.dish.count(), tables: await prisma.diningTable.count() };
  console.log(`Seed complete: ${JSON.stringify(counts)}. Staff password for every demo user: ${PASSWORD}`);
}

main().finally(() => prisma.$disconnect());

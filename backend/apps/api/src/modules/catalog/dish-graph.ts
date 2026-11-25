import type { Prisma } from '../../database/generated/client';

/** Everything needed to describe a dish to customers and to check it for allergens, loaded in a fixed number of queries. */
export const DISH_GRAPH = {
  id: true, categoryId: true, stationId: true, priceMinor: true, spiceLevel: true, serves: true, caloriesKcal: true,
  prepMinutes: true, imagePath: true, sortOrder: true, rowVersion: true, archivedAt: true,
  translations: { select: { localeCode: true, name: true, description: true } },
  ingredients: {
    orderBy: { ingredient: { id: 'asc' } },
    select: {
      quantity: true, unitCode: true, isRemovable: true,
      ingredient: {
        select: {
          id: true,
          translations: { select: { localeCode: true, name: true } },
          allergens: { select: { allergenCode: true } },
          dietConflicts: { select: { dietCode: true } },
        },
      },
    },
  },
} satisfies Prisma.DishSelect;

/** What order validation and safety checks need: price, availability and ingredient facts. No translations. */
export const ORDERING_GRAPH = {
  id: true, priceMinor: true, archivedAt: true,
  category: { select: { restaurantId: true, archivedAt: true } },
  ingredients: {
    select: {
      isRemovable: true,
      ingredient: { select: { id: true, allergens: { select: { allergenCode: true } }, dietConflicts: { select: { dietCode: true } } } },
    },
  },
} satisfies Prisma.DishSelect;

export type DishGraph = Prisma.DishGetPayload<{ select: typeof DISH_GRAPH }>;

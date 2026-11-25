import { Injectable } from '@nestjs/common';
import type { DishFacts } from '@tablesync/domain';
import { PrismaService } from '../../database/prisma.service';
import { DISH_GRAPH, ORDERING_GRAPH } from './dish-graph';
import { toFacts } from './dish-views';

export interface OrderableDish {
  id: string;
  priceMinor: number;
  /** True when the dish exists in this restaurant, is not archived and is not sold out at the branch. */
  available: boolean;
  facts: DishFacts;
}

/** Read models over the menu, shared by the public menu, recommendations and order validation. */
@Injectable()
export class MenuReader {
  constructor(private readonly prisma: PrismaService) {}

  async defaultLocale(restaurantId: string): Promise<string | undefined> {
    return (await this.prisma.db.restaurant.findUnique({ where: { id: restaurantId }, select: { defaultLocaleCode: true } }))?.defaultLocaleCode;
  }

  async restaurantIdBySlug(slug: string): Promise<string | undefined> {
    return (await this.prisma.db.restaurant.findUnique({ where: { slug }, select: { id: true } }))?.id;
  }

  /**
   * The whole menu of a branch in four parallel statements plus Prisma's batched relation loads;
   * the number of queries does not depend on how many dishes the menu holds (no N+1).
   */
  async loadMenu(restaurantId: string, branchId: string) {
    const db = this.prisma.db;
    const [restaurant, branch, categories, stockouts] = await Promise.all([
      db.restaurant.findUnique({
        where: { id: restaurantId },
        select: { id: true, slug: true, name: true, currencyCode: true, defaultLocaleCode: true, locales: { select: { localeCode: true } } },
      }),
      db.branch.findFirst({ where: { id: branchId, restaurantId, archivedAt: null }, select: { id: true, name: true } }),
      db.menuCategory.findMany({
        where: { restaurantId, archivedAt: null },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          translations: { select: { localeCode: true, name: true } },
          dishes: { where: { archivedAt: null }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: DISH_GRAPH },
        },
      }),
      db.branchDishStockout.findMany({ where: { branchId }, select: { dishId: true } }),
    ]);
    return { restaurant, branch, categories, soldOut: new Set(stockouts.map((s) => s.dishId)) };
  }

  /** Price, availability and safety facts for the dishes of an order, keyed by id (a fixed number of statements for any size). */
  async loadForOrdering(dishIds: string[], restaurantId: string, branchId: string): Promise<Map<string, OrderableDish>> {
    const db = this.prisma.db;
    const [dishes, stockouts] = await Promise.all([
      db.dish.findMany({ where: { id: { in: dishIds } }, select: ORDERING_GRAPH }),
      db.branchDishStockout.findMany({ where: { branchId, dishId: { in: dishIds } }, select: { dishId: true } }),
    ]);
    const soldOut = new Set(stockouts.map((s) => s.dishId));
    return new Map(
      dishes.map((d) => [
        d.id,
        {
          id: d.id,
          priceMinor: d.priceMinor,
          available: d.category.restaurantId === restaurantId && !d.archivedAt && !d.category.archivedAt && !soldOut.has(d.id),
          facts: toFacts(d),
        },
      ]),
    );
  }
}

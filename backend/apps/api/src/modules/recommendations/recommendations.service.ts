import { Injectable } from '@nestjs/common';
import type { RecommendationBody } from '@tablesync/contracts';
import { recommend, type RecommendableDish } from '@tablesync/domain';
import { notFound } from '../../common/errors/app-error';
import { PrismaService } from '../../database/prisma.service';
import { PublicMenuService } from '../catalog/public-menu.service';

/**
 * Suggests dishes for a guest. It reads the same cached menu guests see and applies the domain rules:
 * the guest's allergies and diets, sold-out items and budget are hard filters; mood and party size only rank.
 */
@Injectable()
export class RecommendationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menu: PublicMenuService,
  ) {}

  async recommend(guestId: string, request: RecommendationBody) {
    const guest = await this.prisma.db.guest.findUnique({
      where: { id: guestId },
      select: {
        allergens: { select: { allergenCode: true } },
        diets: { select: { dietCode: true } },
        session: { select: { diningTable: { select: { floorArea: { select: { branch: { select: { id: true, restaurantId: true } } } } } } } },
      },
    });
    if (!guest) throw notFound('Guest');
    const branch = guest.session.diningTable.floorArea.branch;
    const profile = { allergens: guest.allergens.map((a) => a.allergenCode), diets: guest.diets.map((d) => d.dietCode) };

    const menu = await this.menu.getMenu(branch.restaurantId, branch.id);
    const dishes = menu.categories.flatMap((c) => c.dishes).filter((d) => d.available);
    const candidates: RecommendableDish[] = dishes.map((d) => ({
      facts: { id: d.id, ingredients: d.ingredients.map((i) => ({ ingredientId: i.id, isRemovable: i.isRemovable, allergens: i.allergens, dietConflicts: i.dietConflicts })) },
      priceMinor: d.priceMinor, spiceLevel: d.spiceLevel, serves: d.serves, caloriesKcal: d.caloriesKcal, prepMinutes: d.prepMinutes,
    }));

    const result = recommend(candidates, { profile, ...request });
    const byId = new Map(dishes.map((d) => [d.id, d]));
    return {
      profile,
      excluded: result.excluded,
      recommendations: result.recommendations.map((r) => {
        const d = byId.get(r.dishId)!;
        return { dishId: d.id, name: d.name, priceMinor: d.priceMinor, spiceLevel: d.spiceLevel, serves: d.serves, caloriesKcal: d.caloriesKcal, prepMinutes: d.prepMinutes, score: r.score, reasons: r.reasons };
      }),
    };
  }
}

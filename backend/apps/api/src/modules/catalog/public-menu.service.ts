import { Injectable } from '@nestjs/common';
import { CacheService } from '../../common/cache/cache.service';
import { notFound } from '../../common/errors/app-error';
import { ReferenceService } from '../reference/reference.service';
import { pickTranslation, toCustomerDish } from './dish-views';
import { menuNamespace } from './menu-change.publisher';
import { MenuReader } from './menu.reader';

const MENU_TTL_SEC = 300;
const SLUG_TTL_SEC = 300;

/**
 * The guest-facing menu. It is built once per (restaurant, branch, locale) and served from Redis;
 * any menu write bumps the restaurant's cache namespace so the next request rebuilds it.
 */
@Injectable()
export class PublicMenuService {
  constructor(
    private readonly reader: MenuReader,
    private readonly cache: CacheService,
    private readonly reference: ReferenceService,
  ) {}

  async getBySlug(slug: string, branchId: string, locale?: string) {
    const restaurantId = await this.cache.wrap('slug', [slug], SLUG_TTL_SEC, async () => {
      const id = await this.reader.restaurantIdBySlug(slug);
      if (!id) throw notFound('Restaurant');
      return id;
    });
    return this.getMenu(restaurantId, branchId, locale);
  }

  getMenu(restaurantId: string, branchId: string, locale?: string) {
    return this.cache.wrap(menuNamespace(restaurantId), [branchId, locale ?? '-'], MENU_TTL_SEC, () => this.build(restaurantId, branchId, locale));
  }

  private async build(restaurantId: string, branchId: string, requested?: string) {
    const [{ restaurant, branch, categories, soldOut }, reference] = await Promise.all([this.reader.loadMenu(restaurantId, branchId), this.reference.getAll()]);
    if (!restaurant || !branch) throw notFound('Menu');

    const localeCodes = restaurant.locales.map((l) => l.localeCode);
    const defaultLocale = restaurant.defaultLocaleCode;
    const locale = requested && localeCodes.includes(requested) ? requested : defaultLocale;
    const ctx = { locale, defaultLocale };
    const diets = reference.diets.map((d) => d.code);

    return {
      restaurant: {
        id: restaurant.id, slug: restaurant.slug, name: restaurant.name, currencyCode: restaurant.currencyCode,
        minorUnit: reference.currencies.find((c) => c.code === restaurant.currencyCode)?.minorUnit ?? 2,
        defaultLocale, locales: localeCodes,
      },
      branch,
      locale,
      categories: categories
        .filter((c) => c.dishes.length > 0)
        .map((c) => ({
          id: c.id,
          name: pickTranslation(c.translations, locale, defaultLocale)?.name ?? '',
          dishes: c.dishes.map((d) => toCustomerDish(d, ctx, !soldOut.has(d.id), diets)),
        })),
    };
  }
}

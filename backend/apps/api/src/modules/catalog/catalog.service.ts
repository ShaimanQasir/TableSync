import { Injectable } from '@nestjs/common';
import { ERROR_CODES, SOCKET_EVENTS } from '@tablesync/contracts';
import { dishAllergens } from '@tablesync/domain';
import { conflict, notFound, unprocessable } from '../../common/errors/app-error';
import { isKnownError, isUniqueViolation } from '../../database/db-errors';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ReferenceService } from '../reference/reference.service';
import type {
  CreateCategoryDto, CreateDishDto, CreateIngredientDto, CreateStationDto, DishPreviewQueryDto, RecipeDto,
  UpdateCategoryDto, UpdateDishDto, UpdateIngredientDto, UpdateStationDto,
} from './catalog.dto';
import { CatalogRepository } from './catalog.repository';
import { toCookView, toCustomerDish, toFacts } from './dish-views';
import type { DishGraph } from './dish-graph';
import { MenuChangePublisher } from './menu-change.publisher';
import { MenuReader } from './menu.reader';

export type Ctx = { restaurantId: string; actorId: string };

@Injectable()
export class CatalogService {
  constructor(
    private readonly repo: CatalogRepository,
    private readonly prisma: PrismaService,
    private readonly reference: ReferenceService,
    private readonly audit: AuditService,
    private readonly publisher: MenuChangePublisher,
    private readonly reader: MenuReader,
  ) {}

  // ───────── stations ─────────
  listStations(restaurantId: string) {
    return this.repo.listStations(restaurantId);
  }
  createStation(ctx: Ctx, dto: CreateStationDto) {
    return uniqueStation(this.write(ctx, 'station.create', 'station', () => this.repo.createStation(ctx.restaurantId, dto)));
  }
  updateStation(ctx: Ctx, id: string, dto: UpdateStationDto) {
    return uniqueStation(this.write(ctx, 'station.update', 'station', () => this.repo.updateStation(id, dto), id));
  }
  async archiveStation(ctx: Ctx, id: string): Promise<void> {
    await this.archive(ctx, 'station', id, () => this.repo.countDishesAtStation(id), () => this.repo.archiveStation(id));
  }

  // ───────── categories ─────────
  listCategories(restaurantId: string) {
    return this.repo.listCategories(restaurantId);
  }
  async createCategory(ctx: Ctx, dto: CreateCategoryDto) {
    await this.assertTranslations(ctx.restaurantId, dto.translations.map((t) => t.locale));
    return this.write(ctx, 'category.create', 'category', () => this.repo.createCategory(ctx.restaurantId, dto));
  }
  async updateCategory(ctx: Ctx, id: string, dto: UpdateCategoryDto) {
    if (dto.translations) await this.assertTranslations(ctx.restaurantId, dto.translations.map((t) => t.locale));
    return this.write(ctx, 'category.update', 'category', () => this.repo.updateCategory(id, dto), id);
  }
  async archiveCategory(ctx: Ctx, id: string): Promise<void> {
    await this.archive(ctx, 'category', id, () => this.repo.countDishesInCategory(id), () => this.repo.archiveCategory(id));
  }

  // ───────── ingredients ─────────
  listIngredients(restaurantId: string) {
    return this.repo.listIngredients(restaurantId);
  }
  async createIngredient(ctx: Ctx, dto: CreateIngredientDto) {
    await this.assertIngredientInput(ctx.restaurantId, dto);
    return this.write(ctx, 'ingredient.create', 'ingredient', () => this.repo.createIngredient(ctx.restaurantId, dto));
  }
  async updateIngredient(ctx: Ctx, id: string, dto: UpdateIngredientDto) {
    await this.assertIngredientInput(ctx.restaurantId, dto);
    return this.write(ctx, 'ingredient.update', 'ingredient', () => this.repo.updateIngredient(id, dto), id);
  }
  async archiveIngredient(ctx: Ctx, id: string): Promise<void> {
    await this.archive(ctx, 'ingredient', id, () => this.repo.countDishesUsingIngredient(id), () => this.repo.archiveIngredient(id));
  }

  // ───────── dishes ─────────
  async listDishes(restaurantId: string) {
    return (await this.repo.listDishes(restaurantId)).map((d) => this.adminView(d));
  }

  async getDish(id: string) {
    const dish = await this.repo.dishDetail(id);
    if (!dish) throw notFound('Dish');
    return this.adminView(dish);
  }

  async createDish(ctx: Ctx, dto: CreateDishDto) {
    await this.assertDishInput(ctx.restaurantId, dto);
    return this.prisma.transaction(async () => {
      const { id } = await this.repo.createDish(dto);
      await this.audit.record({ restaurantId: ctx.restaurantId, actorUserId: ctx.actorId, action: 'dish.create', entityType: 'dish', entityId: id, payload: { priceMinor: dto.priceMinor } });
      this.publisher.publish(ctx.restaurantId);
      return this.getDish(id);
    });
  }

  async updateDish(ctx: Ctx, id: string, dto: UpdateDishDto, ifMatch: string | undefined) {
    await this.assertDishInput(ctx.restaurantId, dto);
    const expected = ifMatch === undefined ? undefined : Number(ifMatch.replaceAll('"', ''));
    try {
      return await this.prisma.transaction(async () => {
        const before = dto.priceMinor === undefined ? undefined : await this.repo.priceOf(id);
        await this.repo.updateDish(id, dto, expected);
        await this.audit.record({
          restaurantId: ctx.restaurantId, actorUserId: ctx.actorId, action: 'dish.update', entityType: 'dish', entityId: id,
          payload: { fields: Object.keys(dto), ...(before !== undefined ? { priceFrom: before, priceTo: dto.priceMinor } : {}) },
        });
        this.publisher.publish(ctx.restaurantId);
        return this.getDish(id);
      });
    } catch (err) {
      if (expected !== undefined && isKnownError(err, 'P2025')) {
        throw conflict(ERROR_CODES.VERSION_CONFLICT, 'The dish was changed by someone else; reload it and try again');
      }
      throw err;
    }
  }

  /** The recipe is cook-only data, so saving it does not touch the guest menu cache. */
  async setRecipe(ctx: Ctx, id: string, dto: RecipeDto) {
    return this.prisma.transaction(async () => {
      await this.repo.replaceRecipe(id, dto);
      await this.audit.record({ restaurantId: ctx.restaurantId, actorUserId: ctx.actorId, action: 'dish.recipe', entityType: 'dish', entityId: id, payload: { steps: dto.steps.length } });
      return this.getDish(id);
    });
  }

  async archiveDish(ctx: Ctx, id: string): Promise<void> {
    await this.prisma.transaction(async () => {
      await this.repo.archiveDish(id);
      await this.audit.record({ restaurantId: ctx.restaurantId, actorUserId: ctx.actorId, action: 'dish.archive', entityType: 'dish', entityId: id });
      this.publisher.publish(ctx.restaurantId);
    });
  }

  /** One dish, two views: `cook` shows scaled quantities and steps; `customer` shows what a guest sees. */
  async preview(id: string, query: DishPreviewQueryDto) {
    const dish = await this.repo.dishDetail(id);
    if (!dish) throw notFound('Dish');
    const defaultLocale = dish.category.restaurant.defaultLocaleCode;
    const ctx = { locale: query.locale ?? defaultLocale, defaultLocale };
    if (query.view === 'cook') return toCookView(dish, query.quantity, ctx);
    return toCustomerDish(dish, ctx, true, (await this.reference.getAll()).diets.map((d) => d.code));
  }

  // ───────── ordering ─────────
  orderCategories(ctx: Ctx, ids: string[]): Promise<void> {
    return this.reorder(ctx, 'category', ids, () => this.repo.categoryIds(ctx.restaurantId), () => this.repo.orderCategories(ids));
  }
  orderDishes(ctx: Ctx, categoryId: string, ids: string[]): Promise<void> {
    return this.reorder(ctx, 'dish', ids, () => this.repo.dishIdsOfCategory(categoryId), () => this.repo.orderDishes(ids));
  }

  // ───────── stockouts ─────────
  listStockouts(branchId: string) {
    return this.repo.listStockouts(branchId);
  }

  async setStockout(ctx: Ctx, branchId: string, dishId: string, soldOut: boolean): Promise<void> {
    if ((await this.repo.dishBelongsTo(ctx.restaurantId, dishId)) === 0) throw notFound('Dish');
    await this.prisma.transaction(async () => {
      if (soldOut) await this.repo.setStockout(branchId, dishId, ctx.actorId);
      else await this.repo.clearStockout(branchId, dishId);
      await this.audit.record({ restaurantId: ctx.restaurantId, actorUserId: ctx.actorId, action: soldOut ? 'dish.sold_out' : 'dish.restocked', entityType: 'dish', entityId: dishId, payload: { branchId } });
      this.publisher.publish(ctx.restaurantId, SOCKET_EVENTS.STOCKOUT_CHANGED, { branchId, dishId, soldOut });
    });
  }

  // ───────── helpers ─────────
  /** Runs a write, records it in the audit log and announces the menu change, all in one transaction. */
  private write<T>(ctx: Ctx, action: string, entityType: string, run: () => Promise<T & { id: string }>, entityId?: string): Promise<T & { id: string }> {
    return this.prisma.transaction(async () => {
      const result = await run();
      await this.audit.record({ restaurantId: ctx.restaurantId, actorUserId: ctx.actorId, action, entityType, entityId: entityId ?? result.id });
      this.publisher.publish(ctx.restaurantId);
      return result;
    });
  }

  /** The new order must name exactly the items that exist now, so a stale screen cannot silently drop or duplicate one. */
  private async reorder(ctx: Ctx, entityType: string, ids: string[], current: () => Promise<string[]>, apply: () => Promise<void>): Promise<void> {
    await this.prisma.transaction(async () => {
      const existing = new Set(await current());
      if (existing.size !== ids.length || !ids.every((id) => existing.has(id))) {
        throw unprocessable(ERROR_CODES.UNKNOWN_REFERENCE, 'The list has changed; reload and try again');
      }
      await apply();
      await this.audit.record({ restaurantId: ctx.restaurantId, actorUserId: ctx.actorId, action: `${entityType}.reorder`, entityType, entityId: ids[0]! });
      this.publisher.publish(ctx.restaurantId);
    });
  }

  /** Items still referenced by active dishes cannot be archived; the manager must move or archive those dishes first. */
  private async archive(ctx: Ctx, entityType: string, id: string, countUsers: () => Promise<number>, archive: () => Promise<void>): Promise<void> {
    await this.prisma.transaction(async () => {
      if ((await countUsers()) > 0) throw conflict(ERROR_CODES.CONFLICT, `This ${entityType} is still used by active dishes`);
      await archive();
      await this.audit.record({ restaurantId: ctx.restaurantId, actorUserId: ctx.actorId, action: `${entityType}.archive`, entityType, entityId: id });
      this.publisher.publish(ctx.restaurantId);
    });
  }

  /** Every translated entity must exist in the restaurant's default language (rule T7), and only known locales are allowed. */
  private async assertTranslations(restaurantId: string, locales: string[]): Promise<void> {
    await this.reference.assertKnown('locales', locales);
    const defaultLocale = await this.reader.defaultLocale(restaurantId);
    if (!defaultLocale || !locales.includes(defaultLocale)) {
      throw unprocessable(ERROR_CODES.VALIDATION_FAILED, `A translation in the default language (${defaultLocale}) is required`);
    }
  }

  private async assertIngredientInput(restaurantId: string, dto: { translations?: { locale: string }[]; allergens?: string[]; dietConflicts?: string[] }): Promise<void> {
    if (dto.translations) await this.assertTranslations(restaurantId, dto.translations.map((t) => t.locale));
    await this.reference.assertKnown('allergens', dto.allergens ?? []);
    await this.reference.assertKnown('diets', dto.dietConflicts ?? []);
  }

  private async assertDishInput(restaurantId: string, dto: Partial<CreateDishDto>): Promise<void> {
    const unknown = (what: string) => unprocessable(ERROR_CODES.UNKNOWN_REFERENCE, `The ${what} does not belong to this restaurant`);
    if (dto.categoryId && (await this.repo.categoryExists(restaurantId, dto.categoryId)) === 0) throw unknown('category');
    if (dto.stationId && (await this.repo.stationExists(restaurantId, dto.stationId)) === 0) throw unknown('station');
    if (dto.ingredients) {
      if ((await this.repo.countIngredients(restaurantId, dto.ingredients.map((i) => i.ingredientId))) !== dto.ingredients.length) throw unknown('ingredient list');
      await this.reference.assertKnown('units', [...new Set(dto.ingredients.map((i) => i.unitCode))]);
    }
    if (dto.translations) await this.assertTranslations(restaurantId, dto.translations.map((t) => t.locale));
  }

  /** Back-office projection of a dish: every translation, exact quantities, the recipe and the derived allergens. */
  private adminView(dish: DishGraph & { steps?: { stepNo: number; instruction: string; durationSeconds: number | null }[] }) {
    return {
      id: dish.id, categoryId: dish.categoryId, stationId: dish.stationId, priceMinor: dish.priceMinor, spiceLevel: dish.spiceLevel,
      serves: dish.serves, caloriesKcal: dish.caloriesKcal, prepMinutes: dish.prepMinutes, imagePath: dish.imagePath, sortOrder: dish.sortOrder,
      version: dish.rowVersion,
      archived: dish.archivedAt !== null,
      translations: dish.translations.map((t) => ({ locale: t.localeCode, name: t.name, description: t.description })),
      ingredients: dish.ingredients.map((i) => ({ ingredientId: i.ingredient.id, quantity: Number(i.quantity), unitCode: i.unitCode, isRemovable: i.isRemovable })),
      allergens: dishAllergens(toFacts(dish)),
      steps: dish.steps ?? [],
    };
  }
}

/** Turns a duplicate station name into a message a manager understands. */
async function uniqueStation<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict(ERROR_CODES.CONFLICT, 'A station with this name already exists');
    throw err;
  }
}

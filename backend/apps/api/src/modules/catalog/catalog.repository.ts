import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../database/generated/client';
import { PrismaService } from '../../database/prisma.service';
import { DISH_GRAPH } from './dish-graph';
import type { CreateCategoryDto, CreateDishDto, CreateIngredientDto, CreateStationDto, RecipeDto, UpdateCategoryDto, UpdateDishDto, UpdateIngredientDto, UpdateStationDto } from './catalog.dto';

const STATION_SELECT = { id: true, name: true, sortOrder: true } satisfies Prisma.StationSelect;
const CATEGORY_SELECT = { id: true, sortOrder: true, translations: { select: { localeCode: true, name: true } } } satisfies Prisma.MenuCategorySelect;
const INGREDIENT_SELECT = {
  id: true,
  translations: { select: { localeCode: true, name: true } },
  allergens: { select: { allergenCode: true } },
  dietConflicts: { select: { dietCode: true } },
} satisfies Prisma.IngredientSelect;
const DISH_DETAIL = {
  ...DISH_GRAPH,
  station: { select: { id: true, name: true } },
  steps: { orderBy: { stepNo: 'asc' }, select: { stepNo: true, instruction: true, durationSeconds: true } },
  category: { select: { restaurantId: true, restaurant: { select: { defaultLocaleCode: true } } } },
} satisfies Prisma.DishSelect;

const nameRows = (rows: { locale: string; name: string }[]) => rows.map((t) => ({ localeCode: t.locale, name: t.name }));
const dishTexts = (rows: CreateDishDto['translations']) => rows.map((t) => ({ localeCode: t.locale, name: t.name, description: t.description }));
const dishLines = (rows: CreateDishDto['ingredients']) => rows.map((i) => ({ ingredientId: i.ingredientId, quantity: i.quantity, unitCode: i.unitCode, isRemovable: i.isRemovable }));

@Injectable()
export class CatalogRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.db;
  }

  async branchIds(restaurantId: string): Promise<string[]> {
    return (await this.db.branch.findMany({ where: { restaurantId }, select: { id: true } })).map((b) => b.id);
  }

  // ── stations ──
  listStations(restaurantId: string) {
    return this.db.station.findMany({ where: { restaurantId, archivedAt: null }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: STATION_SELECT });
  }
  createStation(restaurantId: string, dto: CreateStationDto) {
    return this.db.station.create({ data: { ...dto, restaurantId }, select: STATION_SELECT });
  }
  updateStation(id: string, dto: UpdateStationDto) {
    return this.db.station.update({ where: { id }, data: dto, select: STATION_SELECT });
  }
  countDishesAtStation(stationId: string) {
    return this.db.dish.count({ where: { stationId, archivedAt: null } });
  }
  async archiveStation(id: string): Promise<void> {
    await this.db.station.update({ where: { id }, data: { archivedAt: new Date() } });
  }
  stationExists(restaurantId: string, id: string) {
    return this.db.station.count({ where: { id, restaurantId, archivedAt: null } });
  }

  // ── categories ──
  listCategories(restaurantId: string) {
    return this.db.menuCategory.findMany({ where: { restaurantId, archivedAt: null }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: CATEGORY_SELECT });
  }
  createCategory(restaurantId: string, dto: CreateCategoryDto) {
    return this.db.menuCategory.create({
      data: { restaurantId, sortOrder: dto.sortOrder, translations: { create: nameRows(dto.translations) } },
      select: CATEGORY_SELECT,
    });
  }
  updateCategory(id: string, dto: UpdateCategoryDto) {
    return this.db.menuCategory.update({
      where: { id },
      data: {
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.translations ? { translations: { deleteMany: {}, create: nameRows(dto.translations) } } : {}),
      },
      select: CATEGORY_SELECT,
    });
  }
  countDishesInCategory(categoryId: string) {
    return this.db.dish.count({ where: { categoryId, archivedAt: null } });
  }
  async archiveCategory(id: string): Promise<void> {
    await this.db.menuCategory.update({ where: { id }, data: { archivedAt: new Date() } });
  }
  categoryExists(restaurantId: string, id: string) {
    return this.db.menuCategory.count({ where: { id, restaurantId, archivedAt: null } });
  }

  // ── ingredients ──
  listIngredients(restaurantId: string) {
    return this.db.ingredient.findMany({ where: { restaurantId, archivedAt: null }, orderBy: { id: 'asc' }, select: INGREDIENT_SELECT });
  }
  createIngredient(restaurantId: string, dto: CreateIngredientDto) {
    return this.db.ingredient.create({
      data: {
        restaurantId,
        translations: { create: nameRows(dto.translations) },
        allergens: { create: dto.allergens.map((allergenCode) => ({ allergenCode })) },
        dietConflicts: { create: dto.dietConflicts.map((dietCode) => ({ dietCode })) },
      },
      select: INGREDIENT_SELECT,
    });
  }
  updateIngredient(id: string, dto: UpdateIngredientDto) {
    return this.db.ingredient.update({
      where: { id },
      data: {
        ...(dto.translations ? { translations: { deleteMany: {}, create: nameRows(dto.translations) } } : {}),
        ...(dto.allergens ? { allergens: { deleteMany: {}, create: dto.allergens.map((allergenCode) => ({ allergenCode })) } } : {}),
        ...(dto.dietConflicts ? { dietConflicts: { deleteMany: {}, create: dto.dietConflicts.map((dietCode) => ({ dietCode })) } } : {}),
      },
      select: INGREDIENT_SELECT,
    });
  }
  countDishesUsingIngredient(ingredientId: string) {
    return this.db.dishIngredient.count({ where: { ingredientId, dish: { archivedAt: null } } });
  }
  async archiveIngredient(id: string): Promise<void> {
    await this.db.ingredient.update({ where: { id }, data: { archivedAt: new Date() } });
  }
  countIngredients(restaurantId: string, ids: string[]) {
    return this.db.ingredient.count({ where: { id: { in: ids }, restaurantId, archivedAt: null } });
  }

  // ── dishes ──
  listDishes(restaurantId: string) {
    return this.db.dish.findMany({
      where: { archivedAt: null, category: { restaurantId } },
      orderBy: [{ categoryId: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
      select: DISH_GRAPH,
    });
  }
  dishDetail(id: string) {
    return this.db.dish.findUnique({ where: { id }, select: DISH_DETAIL });
  }
  createDish(dto: CreateDishDto) {
    const { translations, ingredients, ...scalars } = dto;
    return this.db.dish.create({
      data: { ...scalars, translations: { create: dishTexts(translations) }, ingredients: { create: dishLines(ingredients) } },
      select: { id: true },
    });
  }
  /** When `expectedVersion` is given the update only applies to that exact version (optimistic concurrency). */
  async updateDish(id: string, dto: UpdateDishDto, expectedVersion: number | undefined): Promise<void> {
    const { translations, ingredients, ...scalars } = dto;
    await this.db.dish.update({
      where: { id, ...(expectedVersion !== undefined ? { rowVersion: expectedVersion } : {}) },
      data: {
        ...scalars,
        rowVersion: { increment: 1 },
        ...(translations ? { translations: { deleteMany: {}, create: dishTexts(translations) } } : {}),
        ...(ingredients ? { ingredients: { deleteMany: {}, create: dishLines(ingredients) } } : {}),
      },
    });
  }
  async replaceRecipe(id: string, dto: RecipeDto): Promise<void> {
    await this.db.dish.update({
      where: { id },
      data: {
        rowVersion: { increment: 1 },
        steps: { deleteMany: {}, create: dto.steps.map((s, i) => ({ stepNo: i + 1, instruction: s.instruction, durationSeconds: s.durationSeconds })) },
      },
    });
  }
  async priceOf(id: string): Promise<number | undefined> {
    return (await this.db.dish.findUnique({ where: { id }, select: { priceMinor: true } }))?.priceMinor;
  }
  dishBelongsTo(restaurantId: string, id: string) {
    return this.db.dish.count({ where: { id, archivedAt: null, category: { restaurantId } } });
  }
  async archiveDish(id: string): Promise<void> {
    await this.db.dish.update({ where: { id }, data: { archivedAt: new Date(), rowVersion: { increment: 1 } } });
  }

  // ── ordering (one statement however long the list) ──
  async categoryIds(restaurantId: string): Promise<string[]> {
    return (await this.db.menuCategory.findMany({ where: { restaurantId, archivedAt: null }, select: { id: true } })).map((c) => c.id);
  }
  async dishIdsOfCategory(categoryId: string): Promise<string[]> {
    return (await this.db.dish.findMany({ where: { categoryId, archivedAt: null }, select: { id: true } })).map((d) => d.id);
  }
  async orderCategories(ids: string[]): Promise<void> {
    await this.db.$executeRaw`UPDATE menu_categories c SET sort_order = (o.position - 1)::smallint
      FROM unnest(${ids}::uuid[]) WITH ORDINALITY AS o(id, position) WHERE c.id = o.id`;
  }
  async orderDishes(ids: string[]): Promise<void> {
    await this.db.$executeRaw`UPDATE dishes d SET sort_order = (o.position - 1)::smallint
      FROM unnest(${ids}::uuid[]) WITH ORDINALITY AS o(id, position) WHERE d.id = o.id`;
  }

  // ── photos ──
  photoContent(id: string) {
    return this.db.dishPhoto.findUnique({ where: { id }, select: { mimeType: true, content: true } });
  }
  async createPhoto(dishId: string, photo: Omit<Prisma.DishPhotoUncheckedCreateInput, 'dishId' | 'content'> & { content: Buffer | null }): Promise<void> {
    const { content, ...fields } = photo;
    await this.db.dishPhoto.create({ data: { ...fields, dishId, ...(content ? { content: new Uint8Array(content) } : {}) } });
  }
  /** Deletes the dish's photo row and says which Cloudinary asset it pointed to. */
  async deletePhoto(dishId: string): Promise<string | null> {
    const photo = await this.db.dishPhoto.findUnique({ where: { dishId }, select: { publicId: true } });
    if (photo) await this.db.dishPhoto.delete({ where: { dishId } });
    return photo?.publicId ?? null;
  }
  async setImagePath(id: string, imagePath: string | null): Promise<void> {
    await this.db.dish.update({ where: { id }, data: { imagePath, rowVersion: { increment: 1 } } });
  }

  // ── stockouts (a row means the dish is sold out at that branch) ──
  listStockouts(branchId: string) {
    return this.db.branchDishStockout.findMany({ where: { branchId }, select: { dishId: true, markedAt: true } });
  }
  async setStockout(branchId: string, dishId: string, userId: string): Promise<void> {
    await this.db.branchDishStockout.upsert({
      where: { branchId_dishId: { branchId, dishId } }, update: {}, create: { branchId, dishId, markedByUserId: userId },
    });
  }
  async clearStockout(branchId: string, dishId: string): Promise<void> {
    await this.db.branchDishStockout.deleteMany({ where: { branchId, dishId } });
  }
}

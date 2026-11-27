import { Message } from '../../common/http/response-envelope';
import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { CurrentScope, CurrentUser, Scoped, Staff } from '../../common/auth/auth.decorators';
import type { Scope, StaffPrincipal } from '../../common/auth/principal';
import { ALL_STAFF, MANAGEMENT } from '../../common/auth/roles';
import { RequestHeaders } from '../../common/http/request-headers.decorator';
import { BranchDishParams, BranchParams, CategoryParams, DishParams, IngredientParams, RestaurantParams, StationParams } from '../../common/http/params.dto';
import {
  CreateCategoryDto, CreateDishDto, CreateIngredientDto, CreateStationDto, DishPreviewQueryDto, IfMatchDto, RecipeDto,
  ReorderDto, UpdateCategoryDto, UpdateDishDto, UpdateIngredientDto, UpdateStationDto,
} from './catalog.dto';
import { CatalogService } from './catalog.service';

const ctx = (scope: Scope, user: StaffPrincipal) => ({ restaurantId: scope.restaurantId, actorId: user.userId });

/** Back-office menu management. Every route is tenant-scoped; writes are limited to owners and managers. */
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  // stations
  @Get('restaurants/:restaurantId/stations')
  @Message('Stations loaded')
  @Staff(...ALL_STAFF)
  @Scoped('restaurant', 'restaurantId')
  listStations(@Param() p: RestaurantParams) {
    return this.catalog.listStations(p.restaurantId);
  }
  @Post('restaurants/:restaurantId/stations')
  @Message('Station created')
  @Staff(...MANAGEMENT)
  @Scoped('restaurant', 'restaurantId')
  createStation(@Body() body: CreateStationDto, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.createStation(ctx(s, u), body);
  }
  @Patch('stations/:stationId')
  @Message('Station updated')
  @Staff(...MANAGEMENT)
  @Scoped('station', 'stationId')
  updateStation(@Param() p: StationParams, @Body() body: UpdateStationDto, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.updateStation(ctx(s, u), p.stationId, body);
  }
  @Delete('stations/:stationId')
  @Message('Station archived')
  @Staff(...MANAGEMENT)
  @Scoped('station', 'stationId')
  archiveStation(@Param() p: StationParams, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.archiveStation(ctx(s, u), p.stationId);
  }

  // categories
  @Get('restaurants/:restaurantId/categories')
  @Message('Categories loaded')
  @Staff(...MANAGEMENT)
  @Scoped('restaurant', 'restaurantId')
  listCategories(@Param() p: RestaurantParams) {
    return this.catalog.listCategories(p.restaurantId);
  }
  @Post('restaurants/:restaurantId/categories')
  @Message('Category created')
  @Staff(...MANAGEMENT)
  @Scoped('restaurant', 'restaurantId')
  createCategory(@Body() body: CreateCategoryDto, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.createCategory(ctx(s, u), body);
  }
  @Put('restaurants/:restaurantId/categories/order')
  @Message('Categories reordered')
  @Staff(...MANAGEMENT)
  @Scoped('restaurant', 'restaurantId')
  orderCategories(@Body() body: ReorderDto, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.orderCategories(ctx(s, u), body.ids);
  }
  @Put('categories/:categoryId/dishes/order')
  @Message('Dishes reordered')
  @Staff(...MANAGEMENT)
  @Scoped('category', 'categoryId')
  orderDishes(@Param() p: CategoryParams, @Body() body: ReorderDto, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.orderDishes(ctx(s, u), p.categoryId, body.ids);
  }
  @Patch('categories/:categoryId')
  @Message('Category updated')
  @Staff(...MANAGEMENT)
  @Scoped('category', 'categoryId')
  updateCategory(@Param() p: CategoryParams, @Body() body: UpdateCategoryDto, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.updateCategory(ctx(s, u), p.categoryId, body);
  }
  @Delete('categories/:categoryId')
  @Message('Category archived')
  @Staff(...MANAGEMENT)
  @Scoped('category', 'categoryId')
  archiveCategory(@Param() p: CategoryParams, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.archiveCategory(ctx(s, u), p.categoryId);
  }

  // ingredients
  @Get('restaurants/:restaurantId/ingredients')
  @Message('Ingredients loaded')
  @Staff(...MANAGEMENT)
  @Scoped('restaurant', 'restaurantId')
  listIngredients(@Param() p: RestaurantParams) {
    return this.catalog.listIngredients(p.restaurantId);
  }
  @Post('restaurants/:restaurantId/ingredients')
  @Message('Ingredient created')
  @Staff(...MANAGEMENT)
  @Scoped('restaurant', 'restaurantId')
  createIngredient(@Body() body: CreateIngredientDto, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.createIngredient(ctx(s, u), body);
  }
  @Patch('ingredients/:ingredientId')
  @Message('Ingredient updated')
  @Staff(...MANAGEMENT)
  @Scoped('ingredient', 'ingredientId')
  updateIngredient(@Param() p: IngredientParams, @Body() body: UpdateIngredientDto, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.updateIngredient(ctx(s, u), p.ingredientId, body);
  }
  @Delete('ingredients/:ingredientId')
  @Message('Ingredient archived')
  @Staff(...MANAGEMENT)
  @Scoped('ingredient', 'ingredientId')
  archiveIngredient(@Param() p: IngredientParams, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.archiveIngredient(ctx(s, u), p.ingredientId);
  }

  // dishes
  @Get('restaurants/:restaurantId/dishes')
  @Message('Dishes loaded')
  @Staff(...MANAGEMENT)
  @Scoped('restaurant', 'restaurantId')
  listDishes(@Param() p: RestaurantParams) {
    return this.catalog.listDishes(p.restaurantId);
  }
  @Post('restaurants/:restaurantId/dishes')
  @Message('Dish created')
  @Staff(...MANAGEMENT)
  @Scoped('restaurant', 'restaurantId')
  createDish(@Body() body: CreateDishDto, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.createDish(ctx(s, u), body);
  }
  @Get('dishes/:dishId')
  @Message('Dish loaded')
  @Staff(...MANAGEMENT)
  @Scoped('dish', 'dishId')
  getDish(@Param() p: DishParams) {
    return this.catalog.getDish(p.dishId);
  }
  @Patch('dishes/:dishId')
  @Message('Dish updated')
  @Staff(...MANAGEMENT)
  @Scoped('dish', 'dishId')
  updateDish(@Param() p: DishParams, @Body() body: UpdateDishDto, @RequestHeaders() h: IfMatchDto, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.updateDish(ctx(s, u), p.dishId, body, h['if-match']);
  }
  @Delete('dishes/:dishId')
  @Message('Dish archived')
  @Staff(...MANAGEMENT)
  @Scoped('dish', 'dishId')
  archiveDish(@Param() p: DishParams, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.archiveDish(ctx(s, u), p.dishId);
  }
  @Put('dishes/:dishId/recipe')
  @Message('Recipe saved')
  @Staff(...MANAGEMENT)
  @Scoped('dish', 'dishId')
  setRecipe(@Param() p: DishParams, @Body() body: RecipeDto, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.setRecipe(ctx(s, u), p.dishId, body);
  }
  /** The cook view is read by the kitchen display, so every staff role may preview. */
  @Get('dishes/:dishId/preview')
  @Message('Dish preview loaded')
  @Staff(...ALL_STAFF)
  @Scoped('dish', 'dishId')
  preview(@Param() p: DishParams, @Query() q: DishPreviewQueryDto) {
    return this.catalog.preview(p.dishId, q);
  }

  // stockouts
  @Get('branches/:branchId/stockouts')
  @Message('Sold-out dishes loaded')
  @Staff(...ALL_STAFF)
  @Scoped('branch', 'branchId')
  listStockouts(@Param() p: BranchParams) {
    return this.catalog.listStockouts(p.branchId);
  }
  @Put('branches/:branchId/stockouts/:dishId')
  @Message('Dish marked sold out')
  @Staff(...ALL_STAFF)
  @Scoped('branch', 'branchId')
  soldOut(@Param() p: BranchDishParams, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.setStockout(ctx(s, u), p.branchId, p.dishId, true);
  }
  @Delete('branches/:branchId/stockouts/:dishId')
  @Message('Dish is back on the menu')
  @Staff(...ALL_STAFF)
  @Scoped('branch', 'branchId')
  restock(@Param() p: BranchDishParams, @CurrentScope() s: Scope, @CurrentUser() u: StaffPrincipal) {
    return this.catalog.setStockout(ctx(s, u), p.branchId, p.dishId, false);
  }
}

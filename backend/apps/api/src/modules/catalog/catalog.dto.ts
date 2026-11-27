import {
  createCategoryBody, createDishBody, createIngredientBody, createStationBody, dishPhotoBody, dishPreviewQuery, ifMatchHeaders, reorderBody,
  publicMenuParams, publicMenuQuery, recipeBody, updateCategoryBody, updateDishBody, updateIngredientBody, updateStationBody,
} from '@tablesync/contracts';
import { createDto } from '../../common/http/create-dto';

export class CreateStationDto extends createDto(createStationBody) {}
export class UpdateStationDto extends createDto(updateStationBody) {}
export class CreateCategoryDto extends createDto(createCategoryBody) {}
export class UpdateCategoryDto extends createDto(updateCategoryBody) {}
export class CreateIngredientDto extends createDto(createIngredientBody) {}
export class UpdateIngredientDto extends createDto(updateIngredientBody) {}
export class CreateDishDto extends createDto(createDishBody) {}
export class UpdateDishDto extends createDto(updateDishBody) {}
export class RecipeDto extends createDto(recipeBody) {}
export class ReorderDto extends createDto(reorderBody) {}
export class DishPhotoDto extends createDto(dishPhotoBody) {}
export class IfMatchDto extends createDto(ifMatchHeaders) {}
export class DishPreviewQueryDto extends createDto(dishPreviewQuery) {}
export class PublicMenuParamsDto extends createDto(publicMenuParams) {}
export class PublicMenuQueryDto extends createDto(publicMenuQuery) {}

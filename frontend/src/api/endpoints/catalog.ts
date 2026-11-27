import type { AdminDish, Category, Ingredient, RecipeStep, Station } from '../types/catalog';
import type { CategoryInput, DishInput, DishPatch, IngredientInput } from './inputs';
import { http } from '../core/http';

const staff = { auth: 'staff' } as const;

/** Menu management: categories, dishes (with photo and recipe), ingredients and kitchen stations. */
export const catalogApi = {
  categories: (restaurantId: string) => http.get<Category[]>(`/restaurants/${restaurantId}/categories`, { ...staff }),
  createCategory: (restaurantId: string, body: CategoryInput) => http.post<Category>(`/restaurants/${restaurantId}/categories`, { ...staff, body }),
  updateCategory: (categoryId: string, body: Partial<CategoryInput>) => http.patch<Category>(`/categories/${categoryId}`, { ...staff, body }),
  removeCategory: (categoryId: string) => http.delete<never[]>(`/categories/${categoryId}`, { ...staff }),
  orderCategories: (restaurantId: string, ids: string[]) => http.put<never[]>(`/restaurants/${restaurantId}/categories/order`, { ...staff, body: { ids } }),

  dishes: (restaurantId: string) => http.get<AdminDish[]>(`/restaurants/${restaurantId}/dishes`, { ...staff }),
  dish: (dishId: string) => http.get<AdminDish>(`/dishes/${dishId}`, { ...staff }),
  createDish: (restaurantId: string, body: DishInput) => http.post<AdminDish>(`/restaurants/${restaurantId}/dishes`, { ...staff, body }),
  /** With `version`, the save is refused (409) if someone else changed the dish since it was read. */
  updateDish: (dishId: string, body: DishPatch, version?: number) =>
    http.patch<AdminDish>(`/dishes/${dishId}`, { ...staff, body, headers: version === undefined ? undefined : { 'If-Match': String(version) } }),
  removeDish: (dishId: string) => http.delete<never[]>(`/dishes/${dishId}`, { ...staff }),
  orderDishes: (categoryId: string, ids: string[]) => http.put<never[]>(`/categories/${categoryId}/dishes/order`, { ...staff, body: { ids } }),
  saveRecipe: (dishId: string, steps: RecipeStep[]) => http.put<AdminDish>(`/dishes/${dishId}/recipe`, { ...staff, body: { steps } }),
  /** `image` is a data URL, already shrunk to fit the request limit. */
  savePhoto: (dishId: string, image: string) => http.put<AdminDish>(`/dishes/${dishId}/photo`, { ...staff, body: { image } }),
  removePhoto: (dishId: string) => http.delete<AdminDish>(`/dishes/${dishId}/photo`, { ...staff }),

  ingredients: (restaurantId: string) => http.get<Ingredient[]>(`/restaurants/${restaurantId}/ingredients`, { ...staff }),
  createIngredient: (restaurantId: string, body: IngredientInput) => http.post<Ingredient>(`/restaurants/${restaurantId}/ingredients`, { ...staff, body }),
  updateIngredient: (ingredientId: string, body: IngredientInput) => http.patch<Ingredient>(`/ingredients/${ingredientId}`, { ...staff, body }),
  removeIngredient: (ingredientId: string) => http.delete<never[]>(`/ingredients/${ingredientId}`, { ...staff }),

  stations: (restaurantId: string) => http.get<Station[]>(`/restaurants/${restaurantId}/stations`, { ...staff }),
  createStation: (restaurantId: string, name: string) => http.post<Station>(`/restaurants/${restaurantId}/stations`, { ...staff, body: { name } }),
  renameStation: (stationId: string, name: string) => http.patch<Station>(`/stations/${stationId}`, { ...staff, body: { name } }),
  removeStation: (stationId: string) => http.delete<never[]>(`/stations/${stationId}`, { ...staff }),
};

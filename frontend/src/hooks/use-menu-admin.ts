'use client';

import { useQuery, type QueryKey } from '@tanstack/react-query';
import { catalogApi, type AdminDish, type Category, type CategoryInput, type DishInput, type Ingredient, type IngredientInput, type RecipeStep, type RestaurantDetail, type Station } from '@/api';
import { keys } from '@/hooks/query-keys';
import { useAction } from '@/hooks/use-action';
import { useReference } from '@/hooks/use-guest-data';

export interface MenuData {
  categories: Category[];
  dishes: AdminDish[];
  ingredients: Ingredient[];
  stations: Station[];
}

/** Everything the editor needs, shaped like one query so a single loading and error state covers it. */
export function useMenuData(restaurantId: string) {
  const categories = useQuery({ queryKey: keys.categories(restaurantId), queryFn: () => catalogApi.categories(restaurantId) });
  const dishes = useQuery({ queryKey: keys.dishes(restaurantId), queryFn: () => catalogApi.dishes(restaurantId) });
  const ingredients = useQuery({ queryKey: keys.ingredients(restaurantId), queryFn: () => catalogApi.ingredients(restaurantId) });
  const stations = useQuery({ queryKey: keys.stations(restaurantId), queryFn: () => catalogApi.stations(restaurantId) });
  const all = [categories, dishes, ingredients, stations];
  const data: MenuData | undefined =
    categories.data && dishes.data && ingredients.data && stations.data
      ? { categories: categories.data, dishes: dishes.data, ingredients: ingredients.data, stations: stations.data }
      : undefined;
  return { data, isLoading: all.some((q) => q.isLoading), error: all.find((q) => q.error)?.error ?? null, refetch: () => Promise.all(all.map((q) => q.refetch())) };
}

/** The restaurant's menu languages, main language first. */
export function useMenuLanguages(restaurant: RestaurantDetail) {
  const reference = useReference();
  const codes = [restaurant.defaultLocaleCode, ...restaurant.localeCodes.filter((c) => c !== restaurant.defaultLocaleCode)];
  return codes.map((code) => {
    const known = reference.data?.locales.find((l) => l.code === code);
    return { code, label: known?.nativeName ?? code, rtl: known?.isRtl ?? false };
  });
}

/** One dish with its recipe, always read fresh so the editor starts from the saved version. */
export const useDish = (dishId: string | null) =>
  useQuery({ queryKey: keys.dish(dishId ?? ''), queryFn: () => catalogApi.dish(dishId as string), enabled: dishId !== null, staleTime: 0, gcTime: 0 });

/** What every menu change refreshes: the editor's lists and the menu guests see. */
const menuKeys = (restaurantId: string): QueryKey[] => [keys.categories(restaurantId), keys.dishes(restaurantId), ['menu']];

export function useCategoryActions(restaurantId: string) {
  const refresh = menuKeys(restaurantId);
  return {
    create: useAction((body: CategoryInput) => catalogApi.createCategory(restaurantId, body), refresh),
    update: useAction((v: { categoryId: string; body: Partial<CategoryInput> }) => catalogApi.updateCategory(v.categoryId, v.body), refresh),
    remove: useAction(catalogApi.removeCategory, refresh),
    order: useAction((ids: string[]) => catalogApi.orderCategories(restaurantId, ids), refresh),
  };
}

export function useDishActions(restaurantId: string) {
  const refresh = menuKeys(restaurantId);
  return {
    setPrice: useAction((v: { dishId: string; priceMinor: number; version: number }) => catalogApi.updateDish(v.dishId, { priceMinor: v.priceMinor }, v.version), refresh),
    remove: useAction(catalogApi.removeDish, refresh),
    order: useAction((v: { categoryId: string; ids: string[] }) => catalogApi.orderDishes(v.categoryId, v.ids), refresh),
  };
}

interface DishSave {
  /** The dish being edited; null creates a new one. */
  target: { id: string; version: number } | null;
  dish: DishInput | Partial<DishInput>;
  /** Only sent when the recipe changed. */
  steps?: RecipeStep[];
  /** A new picture, null to remove the saved one, undefined to leave it. */
  photo?: string | null;
  /** Reports the dish as soon as it exists, so a retry after a later step fails updates it instead of creating a second one. */
  onStored: (dish: AdminDish) => void;
}

/** Saves the dish, then its recipe and its picture. */
export function useSaveDish(restaurantId: string) {
  return useAction(async ({ target, dish, steps, photo, onStored }: DishSave) => {
    const stored = target ? await catalogApi.updateDish(target.id, dish, target.version) : await catalogApi.createDish(restaurantId, dish as DishInput);
    onStored(stored);
    let latest = stored;
    if (steps) latest = await catalogApi.saveRecipe(stored.id, steps);
    if (photo) latest = await catalogApi.savePhoto(stored.id, photo);
    else if (photo === null) latest = await catalogApi.removePhoto(stored.id);
    return latest;
  }, menuKeys(restaurantId));
}

export function useIngredientActions(restaurantId: string) {
  // A changed ingredient changes the allergens of every dish that uses it.
  const refresh = [keys.ingredients(restaurantId), ...menuKeys(restaurantId)];
  return {
    create: useAction((body: IngredientInput) => catalogApi.createIngredient(restaurantId, body), refresh),
    update: useAction((v: { ingredientId: string; body: IngredientInput }) => catalogApi.updateIngredient(v.ingredientId, v.body), refresh),
    remove: useAction(catalogApi.removeIngredient, refresh),
  };
}

export function useStationActions(restaurantId: string) {
  const refresh = [keys.stations(restaurantId)];
  return {
    create: useAction((name: string) => catalogApi.createStation(restaurantId, name), refresh),
    rename: useAction((v: { stationId: string; name: string }) => catalogApi.renameStation(v.stationId, v.name), refresh),
    remove: useAction(catalogApi.removeStation, refresh),
  };
}

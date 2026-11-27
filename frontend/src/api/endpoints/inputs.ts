/** Request bodies come straight from the contracts package, so forms validate with the exact rules the server enforces. */
import type { z } from 'zod';
import type {
  claimSharesBody, createAreaBody, createCallBody, createCategoryBody, createDishBody, createIngredientBody, createPaymentBody, createTableBody, joinSessionBody, preferencesBody, recommendationBody, reviewBody,
  submitOrderBody, updateDishBody, updateTableBody,
} from '@tablesync/contracts';

export type JoinSessionInput = z.input<typeof joinSessionBody>;
export type PreferencesInput = z.input<typeof preferencesBody>;
export type SubmitOrderInput = z.input<typeof submitOrderBody>;
export type CreateCallInput = z.input<typeof createCallBody>;
export type ClaimSharesInput = z.input<typeof claimSharesBody>;
export type CreatePaymentInput = z.input<typeof createPaymentBody>;
export type RecommendationInput = z.input<typeof recommendationBody>;
export type ReviewInput = z.input<typeof reviewBody>;
export type AreaInput = z.input<typeof createAreaBody>;
export type CreateTableInput = z.input<typeof createTableBody>;
export type UpdateTableInput = z.input<typeof updateTableBody>;
export type CategoryInput = z.input<typeof createCategoryBody>;
export type DishInput = z.input<typeof createDishBody>;
export type DishPatch = z.input<typeof updateDishBody>;
export type IngredientInput = z.input<typeof createIngredientBody>;

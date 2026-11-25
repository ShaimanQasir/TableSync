import { deriveItemState, deriveOrderState } from '@tablesync/domain';
import { pickTranslation } from '../catalog/dish-views';
import type { OrderRow } from './ordering.repository';

export interface AllergenWarning {
  dishId: string;
  allergens: string[];
  diets: string[];
}

/** Public shape of an order. State is derived from timestamps; names use the restaurant's default language. */
export function toOrderView(order: OrderRow, defaultLocale: string, warnings: AllergenWarning[] = []) {
  const items = order.items.map((i) => ({
    id: i.id,
    dishId: i.dishId,
    dishName: pickTranslation(i.dish.translations, defaultLocale, defaultLocale)?.name ?? '',
    quantity: i.quantity,
    unitPriceMinor: i.unitPriceMinor,
    lineMinor: i.quantity * i.unitPriceMinor,
    note: i.note,
    state: deriveItemState(i),
    voidReason: i.voidReason,
    omissions: i.omissions.map((o) => o.ingredientId),
  }));
  return {
    id: order.id,
    guestId: order.guestId,
    state: deriveOrderState(order),
    note: order.note,
    submittedAt: order.submittedAt,
    decidedAt: order.decidedAt,
    rejectionReason: order.rejectionReason,
    cancelledAt: order.cancelledAt,
    items,
    totalMinor: items.filter((i) => i.state !== 'VOIDED').reduce((sum, i) => sum + i.lineMinor, 0),
    allergenWarnings: warnings,
  };
}

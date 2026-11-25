import type { ItemState, OrderState, PaymentState } from '@tablesync/contracts';

export interface ItemTimes {
  startedAt: Date | null;
  readyAt: Date | null;
  servedAt: Date | null;
  voidedAt: Date | null;
}
export interface OrderFacts {
  decision: 'APPROVED' | 'REJECTED' | null;
  cancelledAt: Date | null;
}

/** State is derived from timestamps, so it can never disagree with them. */
export function deriveItemState(t: ItemTimes): ItemState {
  if (t.voidedAt) return 'VOIDED';
  if (t.servedAt) return 'SERVED';
  if (t.readyAt) return 'READY';
  if (t.startedAt) return 'COOKING';
  return 'QUEUED';
}

export function deriveOrderState(o: OrderFacts): OrderState {
  if (o.cancelledAt) return 'CANCELLED';
  if (o.decision === 'REJECTED') return 'REJECTED';
  return o.decision === 'APPROVED' ? 'APPROVED' : 'PENDING_APPROVAL';
}

export type ItemAction = 'start' | 'ready' | 'served' | 'void';

const ALLOWED_FROM: Record<ItemAction, ItemState[]> = {
  start: ['QUEUED'],
  ready: ['COOKING'],
  served: ['READY'],
  void: ['QUEUED', 'COOKING', 'READY', 'SERVED'],
};

export const canApplyAction = (state: ItemState, action: ItemAction): boolean => ALLOWED_FROM[action].includes(state);

export function derivePaymentState(p: { confirmedAt: Date | null; failedAt: Date | null }): PaymentState {
  if (p.confirmedAt) return 'CONFIRMED';
  return p.failedAt ? 'FAILED' : 'PENDING';
}

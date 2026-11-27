import { allocateBill, computeBillTotals, derivePaymentState, settleBill } from '@tablesync/domain';
import { pickTranslation } from '../catalog/dish-views';
import type { BillRow } from './billing.repository';

export interface SessionGuest {
  id: string;
  displayName: string;
  seatNo: number | null;
}

/**
 * Turns a bill and its session's guests into the money picture both staff and guests see:
 * lines, totals, each guest's fair share, and what has been paid. Every number comes from the pure domain functions.
 *
 * Who owes what: each line is shared by its claimants; unclaimed lines are split equally among the PARTICIPANTS,
 * meaning the guests who ordered something on this bill, claimed something, or already paid. A guest who merely
 * joined the table owes nothing, and the split cannot shift after the bill is locked.
 */
export function toBillView(bill: BillRow, guests: SessionGuest[], defaultLocale: string) {
  const lines = bill.items.map((i) => ({
    orderItemId: i.orderItemId,
    dishId: i.orderItem.dishId,
    dishName: pickTranslation(i.orderItem.dish.translations, defaultLocale, defaultLocale)?.name ?? '',
    quantity: i.orderItem.quantity,
    unitPriceMinor: i.orderItem.unitPriceMinor,
    lineMinor: i.orderItem.quantity * i.orderItem.unitPriceMinor,
    orderedBy: i.orderItem.order.guestId,
    claims: i.shares.map((s) => ({ guestId: s.guestId, weight: s.weight })),
  }));
  const payments = bill.payments.map((p) => ({
    id: p.id, guestId: p.guestId, method: p.method, amountMinor: p.amountMinor, tipMinor: p.tipMinor,
    state: derivePaymentState(p), failureReason: p.failureReason, createdAt: p.createdAt,
  }));
  const serviceRequests = bill.serviceRequests.map((r) => ({
    id: r.id, guestId: r.guestId, kind: r.kind,
    name: r.itemName ?? (r.kind === 'OTHER' ? r.note ?? 'Other item' : r.kind === 'WATER' ? 'Water' : 'Extra utensils'),
    note: r.note, quantity: r.quantity, unitPriceMinor: r.unitPriceMinor ?? 0,
    lineMinor: r.quantity * (r.unitPriceMinor ?? 0),
  }));

  const participants = new Set([...lines.map((l) => l.orderedBy), ...serviceRequests.map((r) => r.guestId), ...lines.flatMap((l) => l.claims.map((c) => c.guestId)), ...payments.flatMap((p) => (p.guestId ? [p.guestId] : []))]);
  const moneyLines = [...lines.map((l) => ({ orderItemId: l.orderItemId, lineMinor: l.lineMinor })), ...serviceRequests.map((r) => ({ orderItemId: r.id, lineMinor: r.lineMinor }))];
  // Extras belong to the requesting guest; food can still be shared independently.
  const foodParticipants = [...new Set([...lines.map((l) => l.orderedBy), ...lines.flatMap((l) => l.claims.map((c) => c.guestId))])];
  const claims = [
    ...lines.flatMap((l) => (l.claims.length ? l.claims : foodParticipants.map((guestId) => ({ guestId, weight: 1 }))).map((c) => ({ orderItemId: l.orderItemId, ...c }))),
    ...serviceRequests.map((r) => ({ orderItemId: r.id, guestId: r.guestId, weight: 1 })),
  ];
  const { totals, perGuest } = participants.size > 0
    ? allocateBill({ lines: moneyLines, claims, guestIds: [...participants], serviceBp: bill.serviceChargeBp, taxBp: bill.taxRateBp })
    : { totals: computeBillTotals(moneyLines, bill.serviceChargeBp, bill.taxRateBp), perGuest: [] };
  const settlement = settleBill(totals.totalMinor, perGuest.map((g) => ({ guestId: g.guestId, totalMinor: g.totalMinor })), payments);
  const nameOf = new Map(guests.map((g) => [g.id, g]));

  return {
    id: bill.id,
    sessionId: bill.sessionId,
    status: settlement.paid && payments.length > 0 ? ('PAID' as const) : bill.lockedAt ? ('LOCKED' as const) : ('OPEN' as const),
    taxRateBp: bill.taxRateBp,
    serviceChargeBp: bill.serviceChargeBp,
    createdAt: bill.createdAt,
    lockedAt: bill.lockedAt,
    lines,
    serviceRequests,
    totals,
    guests: perGuest.map((g) => {
      const s = settlement.guests.find((x) => x.guestId === g.guestId);
      return {
        guestId: g.guestId, displayName: nameOf.get(g.guestId)?.displayName ?? '', seatNo: nameOf.get(g.guestId)?.seatNo ?? null,
        subtotalMinor: g.subtotalMinor, serviceMinor: g.serviceMinor, taxMinor: g.taxMinor,
        dueMinor: s?.dueMinor ?? 0, paidMinor: s?.paidMinor ?? 0, pendingMinor: s?.pendingMinor ?? 0, outstandingMinor: s?.outstandingMinor ?? 0,
      };
    }),
    payments,
    paidMinor: settlement.paidMinor,
    pendingMinor: settlement.pendingMinor,
    outstandingMinor: settlement.outstandingMinor,
    tipsMinor: payments.filter((p) => p.state === 'CONFIRMED').reduce((sum, p) => sum + p.tipMinor, 0),
  };
}

export type BillView = ReturnType<typeof toBillView>;

export function toPaymentView(p: { id: string; billId: string; guestId: string | null; method: string; amountMinor: number; tipMinor: number; providerReference: string | null; createdAt: Date; confirmedAt: Date | null; failedAt: Date | null; failureReason: string | null }) {
  return {
    id: p.id, billId: p.billId, guestId: p.guestId, method: p.method, amountMinor: p.amountMinor, tipMinor: p.tipMinor,
    state: derivePaymentState(p), providerReference: p.providerReference, failureReason: p.failureReason, createdAt: p.createdAt,
  };
}

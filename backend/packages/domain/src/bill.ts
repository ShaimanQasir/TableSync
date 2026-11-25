import { allocateProportional, basisPoints } from './money';

export interface BillLine {
  orderItemId: string;
  lineMinor: number;
}
export interface ShareClaim {
  orderItemId: string;
  guestId: string;
  weight: number;
}
export interface BillTotals {
  subtotalMinor: number;
  serviceMinor: number;
  taxMinor: number;
  totalMinor: number;
}
export interface GuestShare extends BillTotals {
  guestId: string;
}

/** Service charge applies to the subtotal; tax applies to subtotal plus service. Both round half up. */
export function computeBillTotals(lines: BillLine[], serviceBp: number, taxBp: number): BillTotals {
  const subtotalMinor = lines.reduce((sum, l) => sum + l.lineMinor, 0);
  const serviceMinor = basisPoints(subtotalMinor, serviceBp);
  const taxMinor = basisPoints(subtotalMinor + serviceMinor, taxBp);
  return { subtotalMinor, serviceMinor, taxMinor, totalMinor: subtotalMinor + serviceMinor + taxMinor };
}

export interface AllocateBillInput {
  lines: BillLine[];
  claims: ShareClaim[];
  /** Every guest of the session; items nobody claimed are split equally between them. */
  guestIds: string[];
  serviceBp: number;
  taxBp: number;
}

/**
 * Splits a bill between guests. Each line is shared by claim weight, unclaimed lines equally,
 * then service and tax are spread proportionally. Guest totals always add up to the bill total.
 */
export function allocateBill(input: AllocateBillInput): { totals: BillTotals; perGuest: GuestShare[] } {
  const guestIds = [...new Set(input.guestIds)].sort();
  if (guestIds.length === 0) throw new RangeError('a bill needs at least one guest');
  const totals = computeBillTotals(input.lines, input.serviceBp, input.taxBp);

  const claimsByItem = new Map<string, ShareClaim[]>();
  for (const claim of input.claims) {
    claimsByItem.set(claim.orderItemId, [...(claimsByItem.get(claim.orderItemId) ?? []), claim]);
  }

  const subtotal = new Map(guestIds.map((id) => [id, 0]));
  for (const line of input.lines) {
    const claimants = claimsByItem.get(line.orderItemId) ?? guestIds.map((guestId) => ({ guestId, weight: 1 }));
    const parts = allocateProportional(line.lineMinor, claimants.map((c) => c.weight));
    claimants.forEach((c, i) => subtotal.set(c.guestId, (subtotal.get(c.guestId) ?? 0) + (parts[i] ?? 0)));
  }

  const subtotals = guestIds.map((id) => subtotal.get(id) ?? 0);
  const service = allocateProportional(totals.serviceMinor, subtotals);
  const tax = allocateProportional(totals.taxMinor, subtotals.map((s, i) => s + (service[i] ?? 0)));

  const perGuest = guestIds.map((guestId, i) => {
    const subtotalMinor = subtotals[i] ?? 0;
    const serviceMinor = service[i] ?? 0;
    const taxMinor = tax[i] ?? 0;
    return { guestId, subtotalMinor, serviceMinor, taxMinor, totalMinor: subtotalMinor + serviceMinor + taxMinor };
  });
  return { totals, perGuest };
}

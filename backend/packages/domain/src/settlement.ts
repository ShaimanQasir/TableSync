import type { PaymentState } from '@tablesync/contracts';

export interface PaymentFact {
  guestId: string | null;
  amountMinor: number;
  state: PaymentState;
}
export interface GuestSettlement {
  guestId: string;
  dueMinor: number;
  paidMinor: number;
  pendingMinor: number;
  /** What this guest can still pay: due minus confirmed minus awaiting confirmation (cash or transfer not yet verified). */
  outstandingMinor: number;
}
export interface Settlement {
  guests: GuestSettlement[];
  paidMinor: number;
  pendingMinor: number;
  outstandingMinor: number;
  /** True once confirmed payments cover the whole bill. */
  paid: boolean;
}

const sum = (facts: PaymentFact[], state: PaymentState, guestId?: string): number =>
  facts.filter((p) => p.state === state && (guestId === undefined || p.guestId === guestId)).reduce((total, p) => total + p.amountMinor, 0);

/** Relates what each guest owes to what they paid. Failed payments never count. Tips are not part of the bill. */
export function settleBill(totalMinor: number, dues: { guestId: string; totalMinor: number }[], payments: PaymentFact[]): Settlement {
  const paidMinor = sum(payments, 'CONFIRMED');
  const pendingMinor = sum(payments, 'PENDING');
  return {
    guests: dues.map((d) => {
      const paid = sum(payments, 'CONFIRMED', d.guestId);
      const pending = sum(payments, 'PENDING', d.guestId);
      return { guestId: d.guestId, dueMinor: d.totalMinor, paidMinor: paid, pendingMinor: pending, outstandingMinor: Math.max(0, d.totalMinor - paid - pending) };
    }),
    paidMinor,
    pendingMinor,
    outstandingMinor: Math.max(0, totalMinor - paidMinor - pendingMinor),
    paid: paidMinor >= totalMinor,
  };
}

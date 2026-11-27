import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface CartLine {
  /** Same dish with different omissions or notes are different lines. */
  key: string;
  dishId: string;
  name: string;
  /** The price the guest was shown. Sent with the order so the server can refuse it if the price has changed since. */
  priceMinor: number;
  quantity: number;
  note?: string;
  omissions: { id: string; name: string }[];
  /** Set when the restaurant refused the line: it must be removed (sold out) or looked at again (new price) before sending. */
  issue?: { kind: 'unavailable' } | { kind: 'repriced'; previousPriceMinor: number };
}

type NewLine = Omit<CartLine, 'key' | 'quantity' | 'issue'> & { quantity?: number };

/**
 * An order that has left the cart but is not confirmed by the server yet: waiting for a connection, being sent, or being retried.
 * Its `clientUuid` never changes, so however many times it is sent (a flaky connection, a reload, two open tabs) the server
 * creates it once and answers every repeat with the same order.
 */
export interface PendingOrder {
  clientUuid: string;
  /** The visit it belongs to: it is never sent to a later visit. */
  sessionId: string;
  note?: string;
  lines: CartLine[];
  queuedAt: string;
  /**
   * True once a send was started. After that the order may have arrived even if no answer came back, so it can no longer
   * be withdrawn from the phone: it is sent again until the server gives a definite answer.
   */
  attempted: boolean;
}

/** Why the last order came back to the cart, shown above it until the guest acts. */
export interface CartNotice {
  message: string;
}

interface CartState {
  lines: CartLine[];
  /** Orders waiting to be confirmed, oldest first; they are delivered in this order. */
  outbox: PendingOrder[];
  notice: CartNotice | null;
  add: (line: NewLine) => void;
  changeQuantity: (key: string, delta: number) => void;
  remove: (key: string) => void;
  /** Moves the cart into the outbox as one order. Returns its id, or null when the cart cannot be sent as it is. */
  queue: (sessionId: string, note?: string) => string | null;
  markAttempted: (clientUuid: string) => void;
  /** The server accepted the order. */
  confirm: (clientUuid: string) => void;
  /** Takes an order that never left the phone back into the cart. */
  withdraw: (clientUuid: string) => void;
  /** The server refused the order for good: its dishes go back to the cart, marked with what needs attention. */
  refuse: (clientUuid: string, message: string, changes?: { unavailable?: string[]; prices?: { dishId: string; unitPriceMinor: number }[] }) => void;
  /** Drops orders that can no longer be delivered (the visit ended). */
  discard: (clientUuids: string[], message: string) => void;
  dismissNotice: () => void;
  /** Empties everything: leaving the table or starting another visit. */
  reset: () => void;
}

const lineKey = (line: Pick<CartLine, 'dishId' | 'note' | 'omissions'>): string =>
  [line.dishId, line.omissions.map((o) => o.id).sort().join(','), line.note ?? ''].join('|');

export const MAX_LINE_QUANTITY = 50;

/** Adds lines to a cart, merging a line into an existing one with the same dish, omissions and note. */
function mergeLines(into: CartLine[], extra: CartLine[]): CartLine[] {
  const merged = [...into];
  for (const line of extra) {
    const index = merged.findIndex((l) => l.key === line.key);
    if (index < 0) merged.push(line);
    else merged[index] = { ...merged[index], ...line, quantity: Math.min(MAX_LINE_QUANTITY, merged[index].quantity + line.quantity) };
  }
  return merged;
}

/** A guest may edit a refused line; any change means they have seen it, so the mark goes. */
const seen = (line: CartLine): CartLine => (line.issue?.kind === 'repriced' ? { ...line, issue: undefined } : line);

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      outbox: [],
      notice: null,
      add: (input) => set(({ lines }) => ({ lines: mergeLines(lines, [{ ...input, key: lineKey(input), quantity: Math.min(MAX_LINE_QUANTITY, input.quantity ?? 1) }]) })),
      changeQuantity: (key, delta) =>
        set(({ lines }) => ({
          lines: lines.flatMap((l) => {
            if (l.key !== key) return [l];
            const quantity = Math.min(MAX_LINE_QUANTITY, l.quantity + delta);
            return quantity > 0 ? [seen({ ...l, quantity })] : [];
          }),
        })),
      remove: (key) => set(({ lines }) => ({ lines: lines.filter((l) => l.key !== key) })),
      queue: (sessionId, note) => {
        const { lines, outbox } = get();
        if (lines.length === 0 || lines.some((l) => l.issue?.kind === 'unavailable')) return null;
        const order: PendingOrder = {
          clientUuid: crypto.randomUUID(),
          sessionId,
          note,
          lines: lines.map((l) => ({ ...l, issue: undefined })),
          queuedAt: new Date().toISOString(),
          attempted: false,
        };
        set({ lines: [], notice: null, outbox: [...outbox, order] });
        return order.clientUuid;
      },
      markAttempted: (clientUuid) => set(({ outbox }) => ({ outbox: outbox.map((o) => (o.clientUuid === clientUuid ? { ...o, attempted: true } : o)) })),
      confirm: (clientUuid) => set(({ outbox }) => ({ outbox: outbox.filter((o) => o.clientUuid !== clientUuid) })),
      withdraw: (clientUuid) =>
        set(({ outbox, lines }) => {
          const order = outbox.find((o) => o.clientUuid === clientUuid);
          if (!order || order.attempted) return {};
          return { outbox: outbox.filter((o) => o !== order), lines: mergeLines(lines, order.lines) };
        }),
      refuse: (clientUuid, message, changes = {}) =>
        set(({ outbox, lines }) => {
          const order = outbox.find((o) => o.clientUuid === clientUuid);
          if (!order) return {};
          const unavailable = new Set(changes.unavailable ?? []);
          const prices = new Map((changes.prices ?? []).map((p) => [p.dishId, p.unitPriceMinor]));
          const returned = order.lines.map((line): CartLine => {
            if (unavailable.has(line.dishId)) return { ...line, issue: { kind: 'unavailable' } };
            const price = prices.get(line.dishId);
            return price === undefined ? line : { ...line, priceMinor: price, issue: { kind: 'repriced', previousPriceMinor: line.priceMinor } };
          });
          return { outbox: outbox.filter((o) => o !== order), lines: mergeLines(lines, returned), notice: { message } };
        }),
      discard: (clientUuids, message) =>
        set(({ outbox }) => ({ outbox: outbox.filter((o) => !clientUuids.includes(o.clientUuid)), notice: clientUuids.length ? { message } : null })),
      dismissNotice: () => set({ notice: null }),
      reset: () => set({ lines: [], outbox: [], notice: null }),
    }),
    {
      name: 'tablesync-cart',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      // Version 1 kept a single `outbox` object and no notice; its cart lines are still valid.
      migrate: (saved, version) => {
        const state = (saved ?? {}) as Partial<CartState>;
        return version < 2 ? { lines: state.lines ?? [], outbox: [], notice: null } : state;
      },
    },
  ),
);

export const selectCartCount = (s: CartState): number => s.lines.reduce((sum, l) => sum + l.quantity, 0);
export const selectCartTotal = (s: CartState): number => s.lines.reduce((sum, l) => sum + l.quantity * l.priceMinor, 0);
export const orderTotal = (order: PendingOrder): number => order.lines.reduce((sum, l) => sum + l.quantity * l.priceMinor, 0);

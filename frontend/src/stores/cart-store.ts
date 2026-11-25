import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface CartLine {
  /** Same dish with different omissions or notes are different lines. */
  key: string;
  dishId: string;
  name: string;
  priceMinor: number;
  quantity: number;
  note?: string;
  omissions: { id: string; name: string }[];
}

type NewLine = Omit<CartLine, 'key' | 'quantity'> & { quantity?: number };

interface CartState {
  lines: CartLine[];
  /**
   * The order being sent. Its `clientUuid` is created once and reused on every retry, so the server can recognise a
   * repeated submit (a flaky connection, a double tap) and return the first order instead of creating a duplicate.
   * Editing the cart starts a new order identity, because the body is no longer the same order.
   */
  outbox: { clientUuid: string } | null;
  add: (line: NewLine) => void;
  changeQuantity: (key: string, delta: number) => void;
  remove: (key: string) => void;
  beginSubmit: () => string;
  finishSubmit: () => void;
}

const lineKey = (line: Pick<CartLine, 'dishId' | 'note' | 'omissions'>): string =>
  [line.dishId, line.omissions.map((o) => o.id).sort().join(','), line.note ?? ''].join('|');

export const MAX_LINE_QUANTITY = 50;

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      outbox: null,
      add: (input) =>
        set(({ lines }) => {
          const key = lineKey(input);
          const quantity = input.quantity ?? 1;
          const found = lines.find((l) => l.key === key);
          if (found) return { outbox: null, lines: lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(MAX_LINE_QUANTITY, l.quantity + quantity) } : l)) };
          return { outbox: null, lines: [...lines, { ...input, key, quantity }] };
        }),
      changeQuantity: (key, delta) =>
        set(({ lines }) => ({
          outbox: null,
          lines: lines.flatMap((l) => {
            if (l.key !== key) return [l];
            const quantity = Math.min(MAX_LINE_QUANTITY, l.quantity + delta);
            return quantity > 0 ? [{ ...l, quantity }] : [];
          }),
        })),
      remove: (key) => set(({ lines }) => ({ outbox: null, lines: lines.filter((l) => l.key !== key) })),
      beginSubmit: () => {
        const existing = get().outbox;
        if (existing) return existing.clientUuid;
        const clientUuid = crypto.randomUUID();
        set({ outbox: { clientUuid } });
        return clientUuid;
      },
      finishSubmit: () => set({ lines: [], outbox: null }),
    }),
    { name: 'tablesync-cart', storage: createJSONStorage(() => localStorage) },
  ),
);

export const selectCartCount = (s: CartState): number => s.lines.reduce((sum, l) => sum + l.quantity, 0);
export const selectCartTotal = (s: CartState): number => s.lines.reduce((sum, l) => sum + l.quantity * l.priceMinor, 0);

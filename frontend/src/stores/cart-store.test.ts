import { beforeEach, describe, expect, it } from 'vitest';
import { selectCartCount, selectCartTotal, useCartStore } from './cart-store';

const karahi = { dishId: 'd1', name: 'Karahi', priceMinor: 145000, omissions: [] as { id: string; name: string }[] };

beforeEach(() => useCartStore.setState({ lines: [], outbox: null }));

describe('cart store', () => {
  it('merges the same dish into one line and totals it', () => {
    useCartStore.getState().add(karahi);
    useCartStore.getState().add({ ...karahi, quantity: 2 });
    const state = useCartStore.getState();
    expect(state.lines).toHaveLength(1);
    expect(selectCartCount(state)).toBe(3);
    expect(selectCartTotal(state)).toBe(435000);
  });

  it('keeps the same dish with different omissions or notes as separate lines', () => {
    const { add } = useCartStore.getState();
    add(karahi);
    add({ ...karahi, omissions: [{ id: 'i1', name: 'Green chili' }] });
    add({ ...karahi, note: 'extra spicy' });
    expect(useCartStore.getState().lines).toHaveLength(3);
  });

  it('removes a line when its quantity reaches zero and caps the maximum', () => {
    useCartStore.getState().add(karahi);
    const key = useCartStore.getState().lines[0].key;
    useCartStore.getState().changeQuantity(key, 200);
    expect(useCartStore.getState().lines[0].quantity).toBe(50);
    useCartStore.getState().changeQuantity(key, -50);
    expect(useCartStore.getState().lines).toHaveLength(0);
  });

  it('keeps one order identity across retries and starts a new one after the cart changes', () => {
    useCartStore.getState().add(karahi);
    const first = useCartStore.getState().beginSubmit();
    expect(useCartStore.getState().beginSubmit()).toBe(first);
    useCartStore.getState().add(karahi);
    expect(useCartStore.getState().outbox).toBeNull();
    expect(useCartStore.getState().beginSubmit()).not.toBe(first);
  });

  it('empties the cart and the outbox once the order is confirmed', () => {
    useCartStore.getState().add(karahi);
    useCartStore.getState().beginSubmit();
    useCartStore.getState().finishSubmit();
    expect(useCartStore.getState()).toMatchObject({ lines: [], outbox: null });
  });
});

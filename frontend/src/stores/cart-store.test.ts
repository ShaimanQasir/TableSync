import { beforeEach, describe, expect, it } from 'vitest';
import { orderTotal, selectCartCount, selectCartTotal, useCartStore } from './cart-store';

const karahi = { dishId: 'd1', name: 'Karahi', priceMinor: 145000, omissions: [] as { id: string; name: string }[] };
const naan = { dishId: 'd2', name: 'Naan', priceMinor: 25000, omissions: [] as { id: string; name: string }[] };
const cart = () => useCartStore.getState();

beforeEach(() => cart().reset());

describe('cart store', () => {
  it('merges the same dish into one line and totals it', () => {
    cart().add(karahi);
    cart().add({ ...karahi, quantity: 2 });
    expect(cart().lines).toHaveLength(1);
    expect(selectCartCount(cart())).toBe(3);
    expect(selectCartTotal(cart())).toBe(435000);
  });

  it('keeps the same dish with different omissions or notes as separate lines', () => {
    cart().add(karahi);
    cart().add({ ...karahi, omissions: [{ id: 'i1', name: 'Green chili' }] });
    cart().add({ ...karahi, note: 'extra spicy' });
    expect(cart().lines).toHaveLength(3);
  });

  it('removes a line when its quantity reaches zero and caps the maximum', () => {
    cart().add(karahi);
    const key = cart().lines[0].key;
    cart().changeQuantity(key, 200);
    expect(cart().lines[0].quantity).toBe(50);
    cart().changeQuantity(key, -50);
    expect(cart().lines).toHaveLength(0);
  });
});

describe('order outbox', () => {
  it('moves the cart into the outbox as one order with a fixed identity, and leaves the cart free for the next order', () => {
    cart().add(karahi);
    const id = cart().queue('s1', 'no rush');
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(cart().lines).toEqual([]);
    expect(cart().outbox).toHaveLength(1);
    expect(cart().outbox[0]).toMatchObject({ clientUuid: id, sessionId: 's1', note: 'no rush', attempted: false });
    expect(orderTotal(cart().outbox[0])).toBe(145000);

    cart().add(naan);
    cart().queue('s1');
    expect(cart().outbox.map((o) => o.lines[0].name)).toEqual(['Karahi', 'Naan']);
    expect(cart().outbox[0].clientUuid).toBe(id);
  });

  it('sends nothing for an empty cart', () => {
    expect(cart().queue('s1')).toBeNull();
    expect(cart().outbox).toEqual([]);
  });

  it('lets an order that never left the phone come back to the cart, but not one that may have arrived', () => {
    cart().add(karahi);
    const first = cart().queue('s1')!;
    cart().withdraw(first);
    expect(cart().outbox).toEqual([]);
    expect(cart().lines).toHaveLength(1);

    const second = cart().queue('s1')!;
    cart().markAttempted(second);
    cart().withdraw(second);
    expect(cart().outbox).toHaveLength(1);
  });

  it('returns a refused order to the cart with sold-out dishes marked, and will not send it until they are removed', () => {
    cart().add(karahi);
    cart().add(naan);
    const id = cart().queue('s1')!;
    cart().add({ ...naan, quantity: 2 });
    cart().refuse(id, 'Naan is sold out', { unavailable: ['d2'] });

    expect(cart().outbox).toEqual([]);
    expect(cart().notice?.message).toBe('Naan is sold out');
    const returnedNaan = cart().lines.find((l) => l.dishId === 'd2')!;
    // Merged with the naan added meanwhile.
    expect(returnedNaan).toMatchObject({ quantity: 3, issue: { kind: 'unavailable' } });
    expect(cart().queue('s1')).toBeNull();

    cart().remove(returnedNaan.key);
    expect(cart().queue('s1')).not.toBeNull();
  });

  it('shows the new price of a refused order and clears the mark once the guest touches the line', () => {
    cart().add(karahi);
    const id = cart().queue('s1')!;
    cart().refuse(id, 'Prices changed', { prices: [{ dishId: 'd1', unitPriceMinor: 150000 }] });
    const line = cart().lines[0];
    expect(line).toMatchObject({ priceMinor: 150000, issue: { kind: 'repriced', previousPriceMinor: 145000 } });
    cart().changeQuantity(line.key, 1);
    expect(cart().lines[0].issue).toBeUndefined();

    cart().queue('s1');
    expect(cart().outbox[0].lines[0]).toMatchObject({ priceMinor: 150000, issue: undefined });
  });

  it('confirms and discards orders by identity', () => {
    cart().add(karahi);
    const a = cart().queue('s1')!;
    cart().add(naan);
    const b = cart().queue('s1')!;
    cart().confirm(a);
    expect(cart().outbox.map((o) => o.clientUuid)).toEqual([b]);
    cart().discard([b], 'Visit ended');
    expect(cart().outbox).toEqual([]);
    expect(cart().notice?.message).toBe('Visit ended');
  });
});

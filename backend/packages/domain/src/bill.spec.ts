import fc from 'fast-check';
import { allocateBill, computeBillTotals } from './bill';
import { allocateProportional, divideRoundHalfUp } from './money';

describe('money', () => {
  it('rounds half up', () => {
    expect(divideRoundHalfUp(5, 2)).toBe(3);
    expect(divideRoundHalfUp(4, 2)).toBe(2);
    expect(divideRoundHalfUp(7, 3)).toBe(2);
  });

  it('allocates remainders to the largest fractions and keeps the sum exact', () => {
    expect(allocateProportional(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocateProportional(10, [0, 5, 5])).toEqual([0, 5, 5]);
    expect(allocateProportional(0, [0, 0])).toEqual([0, 0]);
  });

  it('rejects impossible allocations', () => {
    expect(() => allocateProportional(5, [0, 0])).toThrow(RangeError);
    expect(() => allocateProportional(5, [-1, 2])).toThrow(RangeError);
  });

  it('property: parts always sum to the total and are never negative', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000_000 }),
        fc.array(fc.integer({ min: 0, max: 1_000_000_000 }), { minLength: 1, maxLength: 12 }).filter((w) => w.some((x) => x > 0)),
        (total, weights) => {
          const parts = allocateProportional(total, weights);
          expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
          expect(parts.every((p) => p >= 0)).toBe(true);
          weights.forEach((w, i) => w === 0 && expect(parts[i]).toBe(0));
        },
      ),
    );
  });
});

describe('computeBillTotals', () => {
  it('matches a hand-calculated Pakistani bill (5% service, 16% tax on subtotal plus service)', () => {
    const lines = [1450, 890, 400, 300].map((lineMinor, i) => ({ orderItemId: `i${i}`, lineMinor }));
    expect(computeBillTotals(lines, 500, 1600)).toEqual({
      subtotalMinor: 3040,
      serviceMinor: 152,
      taxMinor: 511,
      totalMinor: 3703,
    });
  });

  it('handles an empty bill', () => {
    expect(computeBillTotals([], 500, 1600).totalMinor).toBe(0);
  });
});

describe('allocateBill', () => {
  const lines = [
    { orderItemId: 'karahi', lineMinor: 1450 },
    { orderItemId: 'kabab', lineMinor: 890 },
    { orderItemId: 'lemonade', lineMinor: 300 },
  ];

  it('splits unclaimed lines equally and sums to the bill total', () => {
    const { totals, perGuest } = allocateBill({ lines, claims: [], guestIds: ['a', 'b', 'c'], serviceBp: 500, taxBp: 1600 });
    expect(perGuest.reduce((s, g) => s + g.totalMinor, 0)).toBe(totals.totalMinor);
    expect(Math.max(...perGuest.map((g) => g.totalMinor)) - Math.min(...perGuest.map((g) => g.totalMinor))).toBeLessThanOrEqual(2);
  });

  it('charges claimants by weight', () => {
    const { perGuest } = allocateBill({
      lines,
      claims: [
        { orderItemId: 'karahi', guestId: 'a', weight: 1 },
        { orderItemId: 'karahi', guestId: 'b', weight: 1 },
        { orderItemId: 'kabab', guestId: 'a', weight: 1 },
        { orderItemId: 'lemonade', guestId: 'c', weight: 1 },
      ],
      guestIds: ['a', 'b', 'c'],
      serviceBp: 0,
      taxBp: 0,
    });
    const byId = Object.fromEntries(perGuest.map((g) => [g.guestId, g.subtotalMinor]));
    expect(byId).toEqual({ a: 725 + 890, b: 725, c: 300 });
  });

  it('rejects a bill without guests', () => {
    expect(() => allocateBill({ lines, claims: [], guestIds: [], serviceBp: 0, taxBp: 0 })).toThrow(RangeError);
  });

  it('property: guest totals always equal the bill total', () => {
    const guests = ['g1', 'g2', 'g3', 'g4'];
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 5_000_000 }), { minLength: 1, maxLength: 15 }),
        fc.array(fc.record({ item: fc.nat(14), guest: fc.nat(3), weight: fc.integer({ min: 1, max: 10 }) }), { maxLength: 30 }),
        fc.integer({ min: 0, max: 3000 }),
        fc.integer({ min: 0, max: 3000 }),
        (prices, rawClaims, serviceBp, taxBp) => {
          const items = prices.map((lineMinor, i) => ({ orderItemId: `i${i}`, lineMinor }));
          const seen = new Set<string>();
          const claims = rawClaims
            .filter((c) => c.item < items.length && !seen.has(`${c.item}:${c.guest}`) && seen.add(`${c.item}:${c.guest}`))
            .map((c) => ({ orderItemId: `i${c.item}`, guestId: guests[c.guest] as string, weight: c.weight }));
          const { totals, perGuest } = allocateBill({ lines: items, claims, guestIds: guests, serviceBp, taxBp });
          expect(perGuest.reduce((s, g) => s + g.totalMinor, 0)).toBe(totals.totalMinor);
          expect(perGuest.every((g) => g.subtotalMinor >= 0 && g.serviceMinor >= 0 && g.taxMinor >= 0)).toBe(true);
        },
      ),
    );
  });
});

/** Integer money helpers. All amounts are minor units (paisa). BigInt avoids overflow in products. */

/** Round-half-up integer division for non-negative numerator and positive denominator. */
export function divideRoundHalfUp(numerator: number, denominator: number): number {
  if (denominator <= 0) throw new RangeError('denominator must be positive');
  return Number((BigInt(numerator) * 2n + BigInt(denominator)) / (BigInt(denominator) * 2n));
}

/** Basis points of an amount, rounded half up (1 bp = 0.01 percent). */
export function basisPoints(amountMinor: number, bp: number): number {
  return divideRoundHalfUp(amountMinor * bp, 10_000);
}

/**
 * Splits `total` across `weights` so the parts always sum to exactly `total`
 * (largest-remainder method; ties go to the earlier index).
 */
export function allocateProportional(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + BigInt(b), 0n);
  if (weights.some((w) => w < 0)) throw new RangeError('weights must not be negative');
  if (sum === 0n) {
    if (total === 0) return weights.map(() => 0);
    throw new RangeError('cannot allocate a non-zero total over zero weight');
  }
  const t = BigInt(total);
  const shares = weights.map((w, index) => ({
    index,
    base: (t * BigInt(w)) / sum,
    remainder: (t * BigInt(w)) % sum,
  }));
  let leftover = Number(t - shares.reduce((a, s) => a + s.base, 0n));
  const order = [...shares].sort((a, b) =>
    a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
  );
  const result = shares.map((s) => Number(s.base));
  for (const s of order) {
    if (leftover === 0) break;
    result[s.index] = (result[s.index] ?? 0) + 1;
    leftover -= 1;
  }
  return result;
}

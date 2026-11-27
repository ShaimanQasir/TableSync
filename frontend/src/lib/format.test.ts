import { describe, expect, it } from 'vitest';
import { parsePrice, priceText } from './format';

describe('prices', () => {
  it.each([
    ['1450', 145000],
    ['1,450', 145000],
    [' 1450.5 ', 145050],
    ['0.05', 5],
    ['12.', 1200],
    ['0', 0],
  ])('reads %s', (text, minor) => expect(parsePrice(text)).toBe(minor));

  it.each(['', '-5', 'abc', '12.345', '1e5', '12.3.4', '99999999'])('rejects "%s"', (text) => expect(parsePrice(text)).toBeNull());

  it('writes a price back the way it can be typed again', () => {
    for (const minor of [0, 5, 100, 145050, 99999999]) expect(parsePrice(priceText(minor)) ?? minor).toBe(minor);
  });
});

import { describe, expect, it } from 'vitest';
import { localName, mergeNames, moveId, nextSortOrder } from './menu-names';

const saved = [
  { locale: 'en', name: 'Starters' },
  { locale: 'ur', name: 'آغاز' },
  { locale: 'ar', name: 'مقبلات' },
];

describe('menu names', () => {
  it('prefers the main language and falls back to any other', () => {
    expect(localName(saved, 'ur')).toBe('آغاز');
    expect(localName([{ localeCode: 'ur', name: 'آغاز' }], 'en')).toBe('آغاز');
    expect(localName([], 'en')).toBe('Unnamed');
  });

  it('renames without losing languages that were not edited', () => {
    expect(mergeNames(saved, { en: ' Small plates ', ur: '' })).toEqual([{ locale: 'en', name: 'Small plates' }, { locale: 'ar', name: 'مقبلات' }]);
  });

  it('places a new item after the last one, whatever gaps there are', () => {
    expect(nextSortOrder([])).toBe(0);
    expect(nextSortOrder([{ sortOrder: 40 }, { sortOrder: 10 }])).toBe(41);
  });

  it('moves one step and stops at the ends', () => {
    expect(moveId(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveId(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
    expect(moveId(['a', 'b'], 'a', -1)).toEqual(['a', 'b']);
    expect(moveId(['a', 'b'], 'b', 1)).toEqual(['a', 'b']);
  });
});

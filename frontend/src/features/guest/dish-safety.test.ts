import { describe, expect, it } from 'vitest';
import type { MenuDish } from '@/api';
import { assessDish } from './dish-safety';

const dish = (over: Partial<MenuDish>): MenuDish => ({
  id: 'd', name: 'Dish', description: null, priceMinor: 1000, spiceLevel: 0, serves: 1, caloriesKcal: null, prepMinutes: null, imagePath: null,
  available: true, allergens: [], dietConflicts: [], suitableDiets: [], ingredients: [], ...over,
});

describe('assessDish', () => {
  it('is safe when nothing conflicts', () => {
    expect(assessDish(dish({ allergens: [{ code: 'MILK', avoidable: false }] }), ['PEANUT'], []).level).toBe('safe');
  });

  it('is unsafe when an allergen cannot be removed', () => {
    const result = assessDish(dish({ allergens: [{ code: 'PEANUT', avoidable: false }] }), ['PEANUT'], []);
    expect(result).toMatchObject({ level: 'unsafe', allergens: ['PEANUT'] });
  });

  it('is adjustable when only removable ingredients carry the allergen, and names them', () => {
    const result = assessDish(
      dish({
        allergens: [{ code: 'PEANUT', avoidable: true }],
        ingredients: [
          { id: 'i1', name: 'Peanuts', isRemovable: true, allergens: ['PEANUT'], dietConflicts: [] },
          { id: 'i2', name: 'Rice', isRemovable: true, allergens: [], dietConflicts: [] },
        ],
      }),
      ['PEANUT'],
      [],
    );
    expect(result).toMatchObject({ level: 'adjustable', omissions: ['i1'] });
  });

  it('is unsafe if any one conflicting allergen is unavoidable, even when another is avoidable', () => {
    const result = assessDish(dish({ allergens: [{ code: 'PEANUT', avoidable: true }, { code: 'MILK', avoidable: false }] }), ['PEANUT', 'MILK'], []);
    expect(result.level).toBe('unsafe');
  });

  it('only warns about diets', () => {
    const result = assessDish(dish({ dietConflicts: [{ code: 'VEGAN', avoidable: false }] }), [], ['VEGAN']);
    expect(result).toMatchObject({ level: 'safe', dietWarnings: ['VEGAN'] });
  });
});

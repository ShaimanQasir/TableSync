import { describe, expect, it } from 'vitest';
import { draftFrom, parseDraft, type DishDraft } from './dish-form';
import type { AdminDish } from '@/api';

const CATEGORY = '0191f000-0000-7000-8000-000000000001';
const STATION = '0191f000-0000-7000-8000-000000000002';
const RICE = '0191f000-0000-7000-8000-000000000003';

const saved: AdminDish = {
  id: '0191f000-0000-7000-8000-000000000004',
  categoryId: CATEGORY,
  stationId: STATION,
  priceMinor: 145050,
  spiceLevel: 2,
  serves: 2,
  caloriesKcal: null,
  prepMinutes: 25,
  imagePath: null,
  sortOrder: 3,
  version: 4,
  archived: false,
  translations: [{ locale: 'en', name: 'Pulao', description: 'Fragrant rice' }],
  ingredients: [{ ingredientId: RICE, quantity: 250.5, unitCode: 'g', isRemovable: false }],
  allergens: [],
  steps: [{ instruction: 'Steam the rice', durationSeconds: 90 }],
};

const open = (changes: Partial<DishDraft> = {}) => ({ ...draftFrom(saved, ['en', 'ur'], { categoryId: '', stationId: '' }), ...changes });

describe('dish editor', () => {
  it('turns a saved dish into a draft and back without changing anything', () => {
    const result = parseDraft(open(), 'en');
    expect(result).toEqual({
      ok: true,
      dish: {
        categoryId: CATEGORY, stationId: STATION, priceMinor: 145050, spiceLevel: 2, serves: 2, caloriesKcal: null, prepMinutes: 25,
        translations: [{ locale: 'en', name: 'Pulao', description: 'Fragrant rice' }],
        ingredients: saved.ingredients,
      },
      steps: saved.steps,
    });
  });

  it('sends a second language only when it has a name, and drops empty recipe rows', () => {
    const draft = open({ texts: { en: { name: 'Pulao', description: '' }, ur: { name: 'پلاؤ', description: '' } }, steps: [{ key: 'a', instruction: ' ', minutes: '' }] });
    const result = parseDraft(draft, 'en');
    expect(result.ok && result.dish.translations).toEqual([{ locale: 'en', name: 'Pulao', description: null }, { locale: 'ur', name: 'پلاؤ', description: null }]);
    expect(result.ok && result.steps).toEqual([]);
  });

  it('explains every problem at once', () => {
    const result = parseDraft(
      { ...draftFrom(null, ['en', 'ur'], { categoryId: '', stationId: '' }), price: 'free', prepMinutes: '', serves: '0', calories: '1.5', steps: [{ key: 'a', instruction: 'x', minutes: '' }] },
      'en',
    );
    expect(result.ok).toBe(false);
    expect(Object.keys(result.ok ? {} : result.errors).sort()).toEqual(['calories', 'categoryId', 'ingredients', 'name', 'prepMinutes', 'price', 'serves', 'stationId', 'steps']);
  });

  it('asks for a name when only a translation description was typed', () => {
    const result = parseDraft(open({ texts: { en: { name: 'Pulao', description: '' }, ur: { name: '', description: 'خوشبو دار' } } }), 'en');
    expect(!result.ok && result.errors.name).toContain('another language');
  });

  it('refuses an ingredient without an amount', () => {
    const result = parseDraft(open({ ingredients: [{ ingredientId: RICE, quantity: '0', unitCode: 'g', isRemovable: false }] }), 'en');
    expect(!result.ok && result.errors.ingredients).toContain('amount');
  });
});

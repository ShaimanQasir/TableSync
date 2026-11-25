import { recommend, type RecommendableDish } from './recommend';
import { canApplyAction, deriveItemState, deriveOrderState } from './state';

const dish = (id: string, over: Partial<RecommendableDish> = {}, allergens: string[] = []): RecommendableDish => ({
  facts: { id, ingredients: [{ ingredientId: `${id}-i`, isRemovable: false, allergens, dietConflicts: [] }] },
  priceMinor: 1000,
  spiceLevel: 2,
  serves: 1,
  caloriesKcal: 500,
  prepMinutes: 15,
  ...over,
});
const base = { profile: { allergens: [], diets: [] }, partySize: 1, limit: 5 };

describe('recommend', () => {
  it('never returns a dish containing a guest allergen', () => {
    const result = recommend([dish('a', {}, ['PEANUT']), dish('b')], { ...base, profile: { allergens: ['PEANUT'], diets: [] } });
    expect(result.recommendations.map((r) => r.dishId)).toEqual(['b']);
    expect(result.excluded.unsafe).toBe(1);
  });

  it('enforces budget and spice as hard limits', () => {
    const dishes = [dish('cheap', { priceMinor: 500 }), dish('dear', { priceMinor: 5000 }), dish('hot', { spiceLevel: 5, priceMinor: 400 })];
    const result = recommend(dishes, { ...base, budgetMinor: 1000, spiceMax: 3 });
    expect(result.recommendations.map((r) => r.dishId)).toEqual(['cheap']);
    expect(result.excluded).toEqual({ unsafe: 0, overBudget: 1, tooSpicy: 1 });
  });

  it('ranks by mood and explains why', () => {
    const dishes = [dish('soup', { caloriesKcal: 250 }), dish('stew', { caloriesKcal: 800 })];
    const light = recommend(dishes, { ...base, mood: 'LIGHT' }).recommendations;
    expect(light[0]?.dishId).toBe('soup');
    expect(light[0]?.reasons).toContain('Light on calories');
    const cosy = recommend(dishes, { ...base, mood: 'COSY' }).recommendations;
    expect(cosy[0]?.dishId).toBe('stew');
  });

  it('is deterministic and honours the limit', () => {
    const dishes = ['a', 'b', 'c', 'd'].map((id) => dish(id));
    const first = recommend(dishes, { ...base, limit: 2 });
    expect(first.recommendations).toHaveLength(2);
    expect(recommend([...dishes].reverse(), { ...base, limit: 2 })).toEqual(first);
  });

  it('returns nothing when everything is unsafe', () => {
    expect(recommend([dish('a', {}, ['EGG'])], { ...base, profile: { allergens: ['EGG'], diets: [] } }).recommendations).toEqual([]);
  });
});

describe('state derivation', () => {
  const none = { startedAt: null, readyAt: null, servedAt: null, voidedAt: null };
  const t = new Date();
  it('derives item state from timestamps', () => {
    expect(deriveItemState(none)).toBe('QUEUED');
    expect(deriveItemState({ ...none, startedAt: t })).toBe('COOKING');
    expect(deriveItemState({ ...none, startedAt: t, readyAt: t })).toBe('READY');
    expect(deriveItemState({ ...none, startedAt: t, readyAt: t, servedAt: t })).toBe('SERVED');
    expect(deriveItemState({ ...none, startedAt: t, voidedAt: t })).toBe('VOIDED');
  });

  it('derives order state', () => {
    expect(deriveOrderState({ decision: null, cancelledAt: null })).toBe('PENDING_APPROVAL');
    expect(deriveOrderState({ decision: 'APPROVED', cancelledAt: null })).toBe('APPROVED');
    expect(deriveOrderState({ decision: 'REJECTED', cancelledAt: null })).toBe('REJECTED');
    expect(deriveOrderState({ decision: 'APPROVED', cancelledAt: t })).toBe('CANCELLED');
  });

  it('only allows legal kitchen transitions', () => {
    expect(canApplyAction('QUEUED', 'start')).toBe(true);
    expect(canApplyAction('QUEUED', 'ready')).toBe(false);
    expect(canApplyAction('COOKING', 'ready')).toBe(true);
    expect(canApplyAction('READY', 'served')).toBe(true);
    expect(canApplyAction('VOIDED', 'void')).toBe(false);
  });
});

import fc from 'fast-check';
import { dishAllergens, dishDietConflicts, evaluateDish, type DishFacts } from './safety';

const karahi: DishFacts = {
  id: 'karahi',
  ingredients: [
    { ingredientId: 'chicken', isRemovable: false, allergens: [], dietConflicts: ['VEGETARIAN', 'VEGAN'] },
    { ingredientId: 'ghee', isRemovable: false, allergens: ['MILK'], dietConflicts: ['VEGAN'] },
    { ingredientId: 'peanut-garnish', isRemovable: true, allergens: ['PEANUT'], dietConflicts: [] },
  ],
};

describe('dish safety', () => {
  it('derives allergens and marks removable-only ones as avoidable', () => {
    expect(dishAllergens(karahi)).toEqual([
      { code: 'MILK', avoidable: false },
      { code: 'PEANUT', avoidable: true },
    ]);
    expect(dishDietConflicts(karahi).map((f) => f.code)).toEqual(['VEGAN', 'VEGETARIAN']);
  });

  it('blocks a dish carrying a guest allergen or breaking a diet', () => {
    expect(evaluateDish(karahi, { allergens: ['PEANUT'], diets: [] })).toEqual({
      safe: false,
      blockedBy: { allergens: ['PEANUT'], diets: [] },
    });
    expect(evaluateDish(karahi, { allergens: [], diets: ['VEGETARIAN'] }).safe).toBe(false);
  });

  it('allows the dish once the allergen-carrying ingredient is omitted', () => {
    expect(evaluateDish(karahi, { allergens: ['PEANUT'], diets: [] }, ['peanut-garnish']).safe).toBe(true);
    expect(evaluateDish(karahi, { allergens: ['MILK'], diets: [] }, ['peanut-garnish']).safe).toBe(false);
  });

  it('property: a safe verdict never contains a guest allergen in a remaining ingredient', () => {
    const code = fc.constantFrom('PEANUT', 'MILK', 'EGG', 'SOY', 'FISH');
    const ingredient = fc.record({
      ingredientId: fc.uuid(),
      isRemovable: fc.boolean(),
      allergens: fc.uniqueArray(code, { maxLength: 3 }),
      dietConflicts: fc.constant([] as string[]),
    });
    fc.assert(
      fc.property(
        fc.array(ingredient, { minLength: 1, maxLength: 8 }),
        fc.uniqueArray(code, { maxLength: 4 }),
        fc.nat(7),
        (ingredients, guestAllergens, omitCount) => {
          const dish = { id: 'd', ingredients };
          const omitted = ingredients.slice(0, omitCount).map((i) => i.ingredientId);
          const verdict = evaluateDish(dish, { allergens: guestAllergens, diets: [] }, omitted);
          const remaining = ingredients.filter((i) => !omitted.includes(i.ingredientId));
          const hit = remaining.some((i) => i.allergens.some((a) => guestAllergens.includes(a)));
          expect(verdict.safe).toBe(!hit);
        },
      ),
    );
  });
});

# Recommendations

Suggests dishes by the guest's allergies, diets, mood, budget, spice tolerance and party size. **Safety is never delegated to ranking:** allergen and diet
filtering is a pure function (`packages/domain/src/safety.ts`, property-tested) applied as a hard filter before anything is scored.

**Code** `modules/recommendations/` (reads the cached public menu, no tables of its own)

## Endpoint

| Method | Path | Auth | Rate |
|--------|------|------|------|
| POST | `/v1/guest/recommendations` | guest (works after close; read-only) | `recommend` 20/min |

Body (strict; every field optional):

| Field | Type | Rules |
|-------|------|-------|
| `mood` | `COSY | LIGHT | TREAT | QUICK | ADVENTUROUS` | unknown value is `400` |
| `budgetMinor` | integer >= 1 | maximum price per dish; **hard limit** |
| `spiceMax` | integer 0..5 | maximum spice level; **hard limit** |
| `partySize` | integer 1..20 | default 1 |
| `limit` | integer 1..10 | default 5 |

The guest's saved allergies and diets are **not** accepted in the body (`400`); they come from their profile, so a client cannot widen what is offered.

`200` response:

```json
{ "profile": { "allergens": ["PEANUT"], "diets": [] },
  "excluded": { "unsafe": 2, "overBudget": 4, "tooSpicy": 0 },
  "recommendations": [ { "dishId": "uuid", "name": "Daal Tadka", "priceMinor": 65000, "spiceLevel": 2, "serves": 1,
                         "caloriesKcal": 350, "prepMinutes": 10, "score": 5, "reasons": ["Mild and comforting", "Within your budget"] } ] }
```

## How it decides

1. **Hard filters** (a dish failing any is dropped and counted in `excluded`): any ingredient (after zero omissions) carries one of the guest's allergens or breaks one of their diets;
   price above `budgetMinor`; spice above `spiceMax`; sold out at the guest's branch.
2. **Scoring** of what is left, from facts we already store:

| Mood | Points |
|------|--------|
| `COSY` | spice <= 2 (+2, "Mild and comforting"), calories >= 450 (+2, "Hearty portion") |
| `LIGHT` | calories <= 450 (+3, "Light on calories"), spice <= 3 (+1) |
| `TREAT` | price in the top quarter of the candidates (+3, "A premium treat"), serves >= 2 (+1, "Made to share") |
| `QUICK` | prep <= 10 minutes (+3, "Ready in N minutes") |
| `ADVENTUROUS` | spice >= 4 (+3, "Bold and spicy") |
| any | party of 2 or more and serves >= 2 (+1, "Good for sharing"); a budget was given (+1, "Within your budget") |

3. **Order** score descending, then cheaper first, then id, so the result is deterministic. Every pick carries plain-language `reasons` (`"Safe for you"` when nothing else applies).

An impossible request (budget of 1 paisa) returns an empty list, not an error. The menu comes from the same Redis cache guests see, so a restock or a sold-out dish is reflected at once.

## Tested by
`07_recommendations_reports.sh` (50 checks incl. reports): no mood, party size or limit ever surfaces a peanut dish for a peanut-allergic guest; vegetarian and vegan+halal+allergy profiles; each mood; budget and spice limits;
sold-out dishes excluded and returned on restock; validation. Unit and property tests in `packages/domain/src/recommend.spec.ts` and `safety.spec.ts`.

# Catalog (menu, ingredients, recipes, public menu)

The menu is stored once and shown two ways: the **customer view** (names, ingredients, allergens, diets, spice, portion, calories) and the **cook view**
(exact scaled quantities, numbered method with timers, station). Allergens and diet suitability are **derived from ingredients**, never typed.

**Tables** `stations`, `menu_categories`(+translations), `ingredients`(+translations, allergens, diet conflicts), `dishes`(+translations), `dish_ingredients`,
`recipe_steps`, `branch_dish_stockouts`, `dish_photos` &nbsp;|&nbsp; **Code** `modules/catalog/` (admin: `CatalogController`, `DishPhotoController`; guests: `PublicMenuController`, `PublicDishPhotoController`)

## Public (guests, no token)

| Method | Path | Rate | Purpose |
|--------|------|------|---------|
| GET | `/v1/public/menu/:restaurantSlug?branchId=<uuid>&locale=<xx>` | `menu` | The guest menu |
| GET | `/v1/public/dish-photos/:photoId` | `media` | A dish photo kept in the database (the picture itself, not JSON) |
| GET | `/v1/reference` | `publicRead` | Allergen, diet, unit, locale and currency lists |

### GET /v1/public/menu/:restaurantSlug
Params `restaurantSlug` lowercase-and-dashes. Query: `branchId` (required uuid, must belong to the restaurant, else `404`), `locale` (optional two letters; an unsupported language **falls back**
to the restaurant default and the response says which was used; a malformed value is `400`).

```json
{ "restaurant": { "id", "slug", "name", "currencyCode": "PKR", "minorUnit": 2, "defaultLocale": "en", "locales": ["en","ur"] },
  "branch": { "id", "name" }, "locale": "en",
  "categories": [ { "id", "name": "Mains", "dishes": [ {
      "id", "name": "Chicken Karahi", "description", "priceMinor": 145000, "spiceLevel": 3, "serves": 2, "caloriesKcal": 720, "prepMinutes": 18,
      "imagePath": null, "available": true,
      "allergens": [ { "code": "MILK", "avoidable": false } ],
      "dietConflicts": [ { "code": "VEGAN", "avoidable": false }, { "code": "VEGETARIAN", "avoidable": false } ],
      "suitableDiets": [ "HALAL" ],
      "ingredients": [ { "id", "name", "isRemovable": false, "allergens": [], "dietConflicts": ["VEGAN","VEGETARIAN"] } ] } ] } ] }
```

* `avoidable: true` means every ingredient causing that flag is removable (guests can ask to omit it).
* Per-ingredient `allergens` and `dietConflicts` are included so a phone can run the safety filter **offline**, including omissions.
* Customer view contains no quantities and no recipe steps (tested).
* `available` is false when the dish is sold out at that branch.
* Empty categories are hidden. Missing translations fall back to the default language, so a dish is never hidden by a translation gap.
* **Caching:** built once per (restaurant, branch, locale), kept in Redis for 5 minutes, invalidated instantly by any menu write or stockout. Headers `ETag` and
  `Cache-Control: public, max-age=0`, so a phone checks on every read and gets `304` (via `If-None-Match`) when nothing changed; a new price or sold-out dish is never hidden by a stale copy. A cold build costs 14 SQL statements **regardless of dish count**; a warm hit costs 0.

### GET /v1/reference
`{ allergens: [{code}], diets: [{code}], units: [{code, kind}], locales: [{code, nativeName, isRtl}], currencies: [{code, minorUnit, symbol}] }`, cached for an hour, ETag supported.
Allergen and diet labels are translated by clients (keyed by `code`).

## Back office (staff)

All `restaurants/:restaurantId/...` routes are scoped to the restaurant; item routes are scoped through the item's restaurant. Writes: OWNER and MANAGER.

| Method | Path | Roles | Purpose |
|--------|------|-------|---------|
| GET | `/v1/restaurants/:restaurantId/stations` | any staff | List stations |
| POST | `/v1/restaurants/:restaurantId/stations` | OWNER, MANAGER | Create |
| PATCH | `/v1/stations/:stationId` | OWNER, MANAGER | Rename, reorder |
| DELETE | `/v1/stations/:stationId` | OWNER, MANAGER | Archive (`200`, `data: []`) |
| GET / POST | `/v1/restaurants/:restaurantId/categories` | OWNER, MANAGER | List / create |
| PATCH / DELETE | `/v1/categories/:categoryId` | OWNER, MANAGER | Update / archive |
| GET / POST | `/v1/restaurants/:restaurantId/ingredients` | OWNER, MANAGER | List / create |
| PATCH / DELETE | `/v1/ingredients/:ingredientId` | OWNER, MANAGER | Update / archive |
| GET / POST | `/v1/restaurants/:restaurantId/dishes` | OWNER, MANAGER | List / create |
| GET / PATCH / DELETE | `/v1/dishes/:dishId` | OWNER, MANAGER | Read / update (optional `If-Match`) / archive |
| PUT | `/v1/dishes/:dishId/recipe` | OWNER, MANAGER | Replace the recipe steps |
| PUT / DELETE | `/v1/dishes/:dishId/photo` | OWNER, MANAGER | Add or replace / remove the dish photo |
| PUT | `/v1/restaurants/:restaurantId/categories/order` | OWNER, MANAGER | Reorder the categories |
| PUT | `/v1/categories/:categoryId/dishes/order` | OWNER, MANAGER | Reorder the dishes of a category |
| GET | `/v1/dishes/:dishId/preview?view=cook|customer` | any staff | The dual view of one dish |
| GET | `/v1/branches/:branchId/stockouts` | any staff | Dishes sold out at a branch |
| PUT / DELETE | `/v1/branches/:branchId/stockouts/:dishId` | any staff | Mark sold out / restock (`200`, `data: []`, idempotent) |

### Bodies

**Station** `{ name: 1..120, sortOrder: 0..32000 (default 0) }` (unique name among the restaurant's stations that are not removed, `409`).

**Category** `{ sortOrder?, translations: [{ locale, name }] }`: 1 to 5 translations, unique locales, **must include the restaurant's default language** (`422`).

**Ingredient** `{ translations: [{locale,name}], allergens: [CODE], dietConflicts: [CODE] }`: codes are UPPER_SNAKE reference codes, unique, must exist (`422 UNKNOWN_REFERENCE`),
translations as above. `PATCH` accepts any subset and **replaces** that set. An ingredient with `dietConflicts: ["VEGETARIAN"]` makes every dish using it unsuitable for vegetarians.

**Dish create** (all required unless a default is shown):

| Field | Rules |
|-------|-------|
| `categoryId`, `stationId` | uuids that belong to this restaurant and are not archived (`422`) |
| `priceMinor` | integer 0..1,000,000,000 |
| `spiceLevel` | integer 0..5 |
| `serves` | integer 1..20 |
| `caloriesKcal` | integer 0..5000 or null (default null) |
| `prepMinutes` | integer 1..240 |
| `imagePath` | string up to 500 or null |
| `sortOrder` | default 0 |
| `translations` | `[{ locale, name, description? }]`, 1..5, unique locales, default language required |
| `ingredients` | `[{ ingredientId, quantity > 0, unitCode, isRemovable (default false) }]`, 1..40, unique ingredients, units must exist |

`PATCH` accepts any subset (at least one field). Sending `translations` or `ingredients` replaces that whole set. Every change increments `version`. Send `If-Match: "<version>"`
to protect against overwriting someone else's edit: a stale version is `409 VERSION_CONFLICT`; a malformed header is `400`.

**Dish response (admin):** `{ id, categoryId, stationId, priceMinor, spiceLevel, serves, caloriesKcal, prepMinutes, imagePath, sortOrder, version, archived, translations, ingredients: [{ingredientId, quantity, unitCode, isRemovable}], allergens: [{code, avoidable}], steps: [...] }`.

**Recipe** `PUT { steps: [{ instruction: 3..500 chars, durationSeconds?: 1..86400 }] }` up to 30 steps; step numbers are the array positions. Cook-only data, so it does not invalidate the guest-menu cache.

### Order
`PUT { ids: [uuid, ...] }`, first comes first. The list must name **exactly** the categories (or the category's dishes) that exist now; otherwise `422` ("The list has changed"), so a
screen that is out of date cannot drop or duplicate anything. One `UPDATE` statement, whatever the length.

### Dish photos
`PUT { image: "data:image/jpeg|png|webp;base64,..." }`, at most 240,000 characters: clients shrink pictures before sending. The first bytes must match the declared type (`422`).
The picture goes to Cloudinary when `CLOUDINARY_URL` is set; otherwise, or when the upload fails, it is kept in `dish_photos` and served from
`/v1/public/dish-photos/:photoId` (immutable, cached for a year: a new picture gets a new address). Either way `imagePath` on the dish is the address to show. The upload happens
outside the database transaction, and a replaced or removed Cloudinary asset is deleted. Both routes return the dish.

### GET /v1/dishes/:dishId/preview
Query `view` (required: `cook` or `customer`), `locale` (optional), `quantity` (cook view, integer 1..50, default 1).

* `view=customer`: the same object guests get in the public menu.
* `view=cook`: `{ dishId, name, station: {id,name}, prepMinutes, portions, ingredients: [{ ingredientId, name, quantity, unit, isRemovable }], steps: [{ stepNo, instruction, durationSeconds }], allergenChecklist: [CODE] }`,
  where `quantity` is the recipe quantity multiplied by `portions` (120 g x 3 = 360). The kitchen reads this for the recipe panel, hence every staff role may call it.

### Archiving rules
Stations, categories, ingredients and dishes are never deleted (orders reference them). Archiving a station, category or ingredient that **active dishes still use** is `409 CONFLICT`.
Archived dishes leave the guest menu immediately but remain in past orders and reports.

### Stockouts (86)
A row means the dish is sold out **at that branch only**. `PUT` is idempotent. The cached menu is invalidated and `menu.stockout_changed` is broadcast to guests and staff of the restaurant's branches.
Dishes of another restaurant: `404`.

## Cache and events
Every write above queues, after commit: Redis invalidation of `menu:{restaurantId}` and a `menu.updated` (or `menu.stockout_changed`) broadcast to all branch menu rooms.
Audit actions: `station.*`, `category.*`, `ingredient.*`, `dish.create|update|recipe|photo|photo_removed|reorder|archive|sold_out|restocked` (price changes record `priceFrom` and `priceTo`).

## Tested by
`04_catalog.sh` (143 checks): ordering, photos, derived allergens follow ingredient edits at once, Urdu and fallback, ETag/304, 0-query warm hits, query count independent of dish count, validation matrix,
cross-tenant references, `If-Match`, cook/customer views, archiving rules, stockouts per branch, RBAC.

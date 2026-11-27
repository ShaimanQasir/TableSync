# Database

PostgreSQL 17, accessed through Prisma 7.10 (driver adapter `@prisma/adapter-pg`). The schema is in
`apps/api/prisma/schema.prisma`; migrations are in `apps/api/prisma/migrations/`.

## Design rules

| Rule | How it is applied |
|------|-------------------|
| Third normal form (checked to BCNF) | No table stores a fact that another column or table already determines. `restaurant_id` lives only on **root** entities (branches, stations, categories, ingredients, members, audit); children reach the tenant through their parent. |
| No stored derived state | Order, item and payment states come from timestamps; table status comes from the view `v_table_status`; bill totals are computed by the pure domain functions. |
| Keys | UUIDv7 primary keys (`@default(uuid(7))`, time-ordered so inserts stay index friendly). Small lookup tables use natural text codes. Junction tables use composite primary keys. |
| Money | `integer` minor units only. |
| Time | `timestamptz`, UTC. |
| Text for customers | Lives in translation tables keyed by `(entity, locale)`; base tables have no name or description column. |
| Multi-valued facts | Junction tables (allergens, diets), never arrays or comma lists. |
| History | Rows referenced by orders are archived (`archived_at`), never deleted. Financial rows use `ON DELETE RESTRICT`. |
| Integrity in the database | CHECK constraints (including length limits on free text), partial unique indexes, constraint triggers and foreign keys; the API is never the only guard. |

### Deliberate non-derivable copies (not redundancy)

| Column | Why it is a fact, not a duplicate |
|--------|-----------------------------------|
| `order_items.unit_price_minor` | The price the guest accepted; the dish price can change tomorrow. |
| `bills.tax_rate_bp`, `bills.service_charge_bp` | Rates in force when the bill was opened; the branch may change them later. |
| `dishes.calories_kcal` | Owner-entered; cannot be summed from ingredients without density data. |
| `dishes.row_version` | Optimistic-concurrency counter (`If-Match`). |

## The 41 tables

**Reference (5)** `currencies`, `locales`, `allergens`, `diets`, `units`

**Identity and tenancy (6)** `users`, `auth_refresh_tokens`, `restaurants`, `restaurant_locales`, `restaurant_members`, `branches`

**Floor and sessions (7)** `floor_areas`, `dining_tables`, `table_qr_images`, `table_sessions`, `guests`, `guest_allergens`, `guest_diets`

**Menu (13)** `stations`, `menu_categories`, `menu_category_translations`, `ingredients`, `ingredient_translations`,
`ingredient_allergens`, `ingredient_diet_conflicts`, `dishes`, `dish_translations`, `dish_ingredients`, `recipe_steps`, `branch_dish_stockouts`, `dish_photos`

**Ordering and calls (4)** `orders`, `order_items`, `order_item_omissions`, `staff_calls`

**Billing, feedback, audit (7)** `bills`, `bill_items`, `bill_item_shares`, `payments`, `receipt_deliveries`, `reviews`, `audit_logs`

### Relationship spine

```
restaurant -> branch -> floor_area -> dining_table -> table_session -> guest -> order -> order_item -> bill_item -> bill
                \-> station, menu_category -> dish -> dish_ingredient -> ingredient -> allergen / diet conflict
```

### Table reference

| Table | Key columns and rules |
|-------|----------------------|
| `users` | `email` unique and lowercase (CHECK); `password_hash` Argon2id; `deactivated_at` |
| `auth_refresh_tokens` | `token_hash` unique (HMAC-SHA256 with a server pepper), `family_id` groups a rotation chain, `revoked_at` |
| `restaurants` | `slug` unique; `currency_code`, `default_locale_code` foreign keys |
| `restaurant_members` | PK (`restaurant_id`, `user_id`); `role` enum OWNER, MANAGER, WAITER, KITCHEN |
| `branches` | `tax_rate_bp`, `service_charge_bp` 0..10000 (CHECK); `auto_approve_orders`; `self_open_sessions`; Wi-Fi name and password both set or both null (CHECK); unique (`restaurant_id`, `name`) |
| `dining_tables` | `qr_token` unique (128-bit random); unique (`floor_area_id`, `label`) **among active tables** (partial index); 5 seats by default; seats and size greater than 0 (CHECK) |
| `floor_areas` | name unique per branch **among active areas** (partial index); `archived_at` marks an area removed after it held tables |
| `table_qr_images` | one row per table (primary key = table id): encoded address, image address, storage `CLOUDINARY` or `DATABASE`, asset id present exactly for Cloudinary (CHECK) |
| `table_sessions` | `join_code` 6 characters; `opened_by_user_id` null means guest self-opened; **partial unique (`dining_table_id`) where `closed_at is null`**: one open session per table |
| `guests` | unique (`session_id`, `device_uuid`) and unique (`session_id`, `seat_no`) |
| `dishes` | price, spice 0..5, serves, prep minutes, calories checked; `row_version`; category and station must share a restaurant (trigger) |
| `dish_photos` | at most one per dish (unique `dish_id`); storage `CLOUDINARY` or `DATABASE`; the bytes are present exactly for database photos and the asset id exactly for Cloudinary ones (CHECK); JPEG, PNG or WebP (CHECK) |
| `stations` | name unique per restaurant **among stations that are not removed** (partial index) |
| `dish_ingredients` | PK (`dish_id`, `ingredient_id`); `quantity numeric(10,3)` greater than 0; `is_removable` |
| `orders` | **unique (`guest_id`, `client_uuid`)** is the idempotency key; `decision` APPROVED/REJECTED with `decided_at` in step (CHECK); rejection reason iff REJECTED (CHECK); `cancelled_at` |
| `order_items` | price snapshot; kitchen timestamps `started_at <= ready_at <= served_at`, each requiring the previous (CHECK `ck_item_times`); `voided_at` iff `void_reason` (CHECK) |
| `staff_calls` | `claimed_by_user_id` iff `claimed_at` (CHECK); `resolved_at` |
| `bills` | **partial unique (`session_id`) where `locked_at is null`**: one open bill per session |
| `bill_items` | PK `order_item_id`: an item is on at most one bill |
| `bill_item_shares` | PK (`order_item_id`, `guest_id`); weight greater than 0 |
| `payments` | **unique `idempotency_key`**; amount greater than 0, tip at least 0; not both confirmed and failed (CHECK) |
| `receipt_deliveries` | unique (`bill_id`, `email`); `sent_at` / `failed_at` |
| `reviews` | PK `guest_id`: one review per guest; rating 1..5 |
| `audit_logs` | append-only; index (`restaurant_id`, `created_at desc`) |

## Constraint triggers (cross-table rules a foreign key cannot express)

Deferred, so a multi-row transaction can finish before they are checked.

| Trigger | Rule |
|---------|------|
| `trg_dish_same_restaurant` | A dish's category and station belong to the same restaurant |
| `trg_dish_ingredient_same_restaurant` | Every ingredient of a dish belongs to the dish's restaurant |
| `trg_stockout_same_restaurant` | A stockout's branch and dish belong to the same restaurant |
| `trg_omission_removable` | An omitted ingredient must be removable in that dish |
| `trg_bill_item_valid` | A billed item is in the bill's session, approved, not cancelled, not voided |
| `trg_share_guest_in_session` | A share's guest belongs to the bill's session |

## Views

| View | Purpose |
|------|---------|
| `v_table_status` | Status of every table: `FREE`, `SEATED`, `ORDERED`, `FOOD_READY`, `NEEDS_HELP`, `BILL_REQUESTED`, `PAYING` (precedence: bill request, open payment, other call, food ready, ordered, seated). Also exposes `branch_id` and `session_id`. |
| `v_kds_open_items` | One flat row per approved, not-yet-served item of an **open** session, with dish name in the restaurant's default language, table, guest and timings. Feeds the kitchen board in one query. |

## Migrations (forward only)

| Migration | Contents |
|-----------|----------|
| `20261124193157_init` | All tables, enums, foreign keys, plain indexes (generated by Prisma) |
| `20261124193200_constraints_views` | CHECK constraints, partial indexes, six integrity triggers, first versions of both views |
| `20261125000100_kitchen_floor_views` | Views replaced: floor view gains `branch_id`; kitchen view includes READY items; open-item index widened |
| `20261125000200_kds_open_sessions_only` | Kitchen view hides items of closed sessions |
| `20261125033558_review_indexes` | Four missing foreign-key indexes; 19 CHECK constraints bounding free text, slug format, lowercase emails |
| `20261126000000_table_qr_images_dynamic_floor` | stored QR pictures, removable areas, reusable names after removal, 5 seats by default |
| `20261126120000_scan_to_order` | scanning a table's code starts the visit by default, also for existing branches |
| `20261127000000_menu_management` | dish photos, station names reusable after removal, the image storage enum renamed to `ImageStorage` |

Never edit an applied migration; add a new one. `npm run db:migrate` applies pending ones (`prisma migrate deploy`).

## ACID in practice (where the code relies on the database)

| Concern | Mechanism |
|---------|-----------|
| Atomic multi-row writes | `PrismaService.transaction()` wraps every use case that writes more than one row (orders with items and omissions, bills with items, session close with call resolution, member changes with audit). |
| Idempotent order submit | Unique key (`guest_id`, `client_uuid`); a racing duplicate hits the key and returns the winner's order. |
| Idempotent payment | Unique `idempotency_key`, checked while the bill row is locked. |
| One open session per table, one open bill per session | Partial unique indexes; the API maps the violation to `409`. |
| Session closes vs. orders and payments | Writers take `FOR SHARE` on the session row; closing takes `FOR UPDATE`, so a close waits for in-flight work or fails it. |
| Two payments at once cannot overspend | The bill row is `FOR UPDATE` for the whole decision; the outstanding amount is recomputed under the lock. |
| Cancel vs. kitchen start | Both lock the order item rows (`FOR UPDATE`) and re-read before acting; exactly one wins. |
| Last owner cannot be removed | Owner rows are locked (`FOR UPDATE`) before counting. |
| Seat numbers and first scan of an empty table | `pg_advisory_xact_lock` on the table serialises join and open. |
| Claiming a call, approving or rejecting an order, kitchen transitions | Conditional `UPDATE ... WHERE` (only the first matching update wins). |
| Events never describe rolled-back work | `afterCommit` queue in `PrismaService`. |

## Avoiding N+1

* Prisma nested `select` loads each relation level with one batched statement, independent of row count.
* Lists that need flat joins (floor map, kitchen board, reports) use SQL views or one raw query.
* Many-by-id lookups use `IN`.
* The `X-DB-Queries` header makes every test able to assert query counts (menu cold build 14 queries regardless of dish count; inbox 19 for page size 1 and 50).

## Seed data (`apps/api/prisma/seed.ts`)

Idempotent (upserts by deterministic ids); safe to run repeatedly. Ids are UUIDv5-style hashes of stable names so tests and docs can rely on them.
Contents: reference data (2 currencies, 2 locales, 11 allergens, 3 diets, 7 units), two restaurants, three branches, 11 tables,
6 stations, 5 categories, 29 ingredients, 17 dishes (English and Urdu), recipes for 4 dishes, and 7 staff accounts. See
[getting-started.md](getting-started.md#demo-accounts-password-for-all-passw0rd2026).

The demo restaurant also gets:
* **Dish photos** for 11 dishes (`prisma/demo-photos/`, openly licensed, credits in `CREDITS.md`), stored in `dish_photos` like an upload without
  Cloudinary. A dish that already has a photo keeps it, so a manager's upload is never replaced.
* **A past week of service** (`prisma/seed-history.ts`): about 90 finished visits across both branches, each seated, ordered, approved, cooked with realistic timings
  (one dish in eight runs late), billed with the real split rules (`allocateBill`), paid by card, cash, wallet or transfer, and closed, plus reviews.
  Reports, best sellers and kitchen timings therefore have data on day one. Today is left empty for a clean live demo. Ids are deterministic and the
  random numbers come from a fixed seed, so running the seed again **replaces** the history (moved to the new "last week") instead of adding to it.
  Payments always add up exactly to each bill's total.

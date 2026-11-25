# System endpoints: health, reference data, audit log

## Health (`modules/health`)

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/health/live` | public | The process is running: `{ "status": "ok" }` |
| GET | `/health/ready` | public | Dependencies answer: `{ "status": "ok", "checks": { "database": "up", "redis": "up" } }` |

Health routes are **not** versioned (no `/v1`) and use the `publicRead` rate policy. `/health/ready` answers `503` with `"status": "degraded"` and the failing check marked `down`.
Use `/health/live` for restarts and `/health/ready` for deploy gates and uptime monitors (it also keeps a free-tier database awake).

## Reference data (`modules/reference`)

| Method | Path | Auth |
|--------|------|------|
| GET | `/v1/reference` | public |

Allergens, diets, units (with kind), locales (with `isRtl`) and currencies (with `minorUnit`). Cached in Redis for an hour and served with `ETag`/`Cache-Control`.
The same lists validate codes everywhere (guest preferences, ingredients, dish units, restaurant languages): an unknown code is `422 UNKNOWN_REFERENCE` naming the unknown values.
Details in [catalog.md](catalog.md).

## Audit log (`modules/audit`)

Append-only record of sensitive actions, written **in the same transaction** as the action, so both commit or neither does.

| Method | Path | Roles |
|--------|------|-------|
| GET | `/v1/restaurants/:restaurantId/audit?limit&cursor&entityType` | OWNER, MANAGER (tenant-scoped) |

Query (strict): `limit` 1..100 (default 25), `cursor` (opaque; a tampered cursor is `400`), `entityType` optional lowercase with underscores (`user`, `dish`, `order_item`, `payment`, `bill`, `session`, `branch`, `restaurant`, ...).

```json
{ "items": [ { "id", "action": "member.role", "entityType": "user", "entityId": "uuid",
               "payload": { "from": "KITCHEN", "to": "WAITER" }, "createdAt": "...", "actor": { "id", "fullName" } } ],
  "nextCursor": "..." }
```

Newest first, keyset pagination on (`created_at`, `id`).

### What is recorded

| Action | When |
|--------|------|
| `restaurant.rename`, `restaurant.locales` | tenancy changes |
| `branch.create`, `branch.update` | branch settings (payload shows the changed fields) |
| `member.add`, `member.role`, `member.remove` | staff changes |
| `session.open`, `session.close`, `session.move` | table sessions |
| `station.*`, `category.*`, `ingredient.*`, `dish.create`, `dish.update` (with `priceFrom`/`priceTo`), `dish.recipe`, `dish.archive`, `dish.sold_out`, `dish.restocked` | menu |
| `item.void` | voided lines (with reason) |
| `bill.open`, `bill.lock` | billing |
| `payment.confirm`, `payment.fail` | payment decisions |

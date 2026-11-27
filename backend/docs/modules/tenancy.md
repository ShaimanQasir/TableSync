# Tenancy (restaurants, branches, staff)

A **restaurant** is the tenant. It has **branches** (physical sites with their own tax, service charge, Wi-Fi and ordering mode), supported **languages**, and
**members** (staff with a role). All other data hangs off these.

**Tables** `restaurants`, `restaurant_locales`, `restaurant_members`, `branches` (+ `users` for new accounts) &nbsp;|&nbsp; **Code** `modules/tenancy/`

## Endpoints

| Method | Path | Roles | Purpose |
|--------|------|-------|---------|
| GET | `/v1/restaurants/:restaurantId` | any staff | Restaurant, languages, branches |
| PATCH | `/v1/restaurants/:restaurantId` | OWNER | Rename |
| PUT | `/v1/restaurants/:restaurantId/locales` | OWNER, MANAGER | Set supported languages and the default |
| GET | `/v1/restaurants/:restaurantId/branches` | any staff | List branches |
| POST | `/v1/restaurants/:restaurantId/branches` | OWNER | Create a branch |
| GET | `/v1/branches/:branchId` | any staff | Read a branch |
| PATCH | `/v1/branches/:branchId` | OWNER, MANAGER | Update branch settings |
| GET | `/v1/restaurants/:restaurantId/members` | OWNER, MANAGER | List staff |
| POST | `/v1/restaurants/:restaurantId/members` | OWNER, MANAGER | Add staff (creates the account if needed) |
| PATCH | `/v1/restaurants/:restaurantId/members/:userId` | OWNER, MANAGER | Change a role |
| DELETE | `/v1/restaurants/:restaurantId/members/:userId` | OWNER, MANAGER | Remove a member (`200`, `data: []`) |

All routes are tenant-scoped: ids of another restaurant answer `404`. Roles other than those listed answer `403`.

### PATCH /v1/restaurants/:restaurantId
Body `{ "name": string(1..120) }`. Any other field (for example `slug`) is `400`. Audited as `restaurant.rename`.

### PUT /v1/restaurants/:restaurantId/locales
Body `{ "localeCodes": ["en","ur"], "defaultLocaleCode": "en" }`: 1 to 5 unique two-letter codes, the default must be in the list (`400` otherwise).
Unknown locale: `422 UNKNOWN_REFERENCE`. **Rule T7:** the default can only change to a language in which every active category, ingredient and dish has a
translation; otherwise `409 CONFLICT` with `{ "missing": { "categories": n, "ingredients": n, "dishes": n } }`. Returns the restaurant.

### Branch fields (create and update)

| Field | Type | Rules / default |
|-------|------|-----------------|
| `name` | string | 1..120, unique per restaurant (`409` on duplicate) |
| `timezone` | string | valid IANA zone, default `Asia/Karachi` |
| `taxRateBp` | int | 0..10000 basis points (1600 = 16%), default 0 |
| `serviceChargeBp` | int | 0..10000, default 0 |
| `autoApproveOrders` | boolean | default `false`; when true orders skip the staff inbox |
| `selfOpenSessions` | boolean | default `true`: scanning a table's QR code starts the visit; `false`: a waiter opens the table and guests type the join code |
| `wifiSsid`, `wifiPassword` | string or null | set or cleared **together** (`400` otherwise) |

`POST` requires only `name`. `PATCH` accepts any subset (at least one field; unknown fields such as `restaurantId` are `400`). New bills copy the current
rates; changing them does not alter existing bills. Audited as `branch.create` / `branch.update`.

### POST /v1/restaurants/:restaurantId/members
Body: `email`, `fullName` (1..120), `password` (10..128), `role` (`OWNER|MANAGER|WAITER|KITCHEN`). If the email already has an account it is attached to this restaurant
(its existing password is untouched); otherwise the account is created. `201` returns `{ userId, email, fullName, role, active, joinedAt }`.
`409` if already a member.

### PATCH /v1/restaurants/:restaurantId/members/:userId
Body `{ "role": ... }`. `200` returns the member. `404` for an unknown member.

### Who may manage whom

| Caller | May create, change or remove |
|--------|------------------------------|
| OWNER | everyone, including other owners |
| MANAGER | only WAITER and KITCHEN accounts (`403` when the target or the new role is MANAGER or OWNER) |

**A restaurant always keeps at least one owner.** Demoting or removing the last owner is `409 LAST_OWNER`. The check runs under a row lock on the owner rows,
so two owners demoting each other at the same instant cannot both succeed (one gets `409`).

After any membership change the Redis staff cache is invalidated after commit, so a removed member loses access on their very next request
(they get `403` because they then belong to no restaurant).

## Edge cases covered

* Removing someone twice: second call `404`.
* Weak password (`< 10`): `400`. Unknown role: `400`.
* Case-insensitive duplicate email: stored lowercased, so `A@x` and `a@x` are one account.
* Audit entries: `member.add`, `member.role`, `member.remove`, `restaurant.locales` (see [system.md](system.md)).

## Tested by
`scripts/curl/tests/02_tenancy.sh` (77 checks): role matrix, cross-tenant 404s, branch validation, language rules, staff lifecycle, cache invalidation, last-owner race, audit pagination.

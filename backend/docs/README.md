# TableSync backend documentation

TableSync is a QR-code table ordering, kitchen display and billing platform. This folder documents the NestJS backend
that serves the web app today and the mobile app tomorrow (one REST API and one Socket.IO namespace for both).

## Read in this order

| # | Document | What it answers |
|---|----------|-----------------|
| 1 | [getting-started.md](getting-started.md) | How do I run it, migrate, seed and test it? |
| 2 | [architecture.md](architecture.md) | How is the code organised and why? |
| 3 | [database.md](database.md) | The 40-table schema, normal forms, constraints, views, migrations, seed data |
| 4 | [platform.md](platform.md) | Middleware, guards, pipes, interceptors, errors, rate limiting, caching, transactions |
| 5 | [testing.md](testing.md) | The curl test suites and what each one proves |
| 6 | [frontend-integration.md](frontend-integration.md) | **Start here for the UI**: auth flows, screen-to-endpoint map, offline rules, realtime |
| 7 | [review.md](review.md) | The pre-UI review of the backend and database: findings, fixes, accepted risks |

## Feature documentation (one file per module)

| Module | Document | Endpoints |
|--------|----------|-----------|
| Identity (login, tokens) | [modules/identity.md](modules/identity.md) | 4 |
| Tenancy (restaurants, branches, staff) | [modules/tenancy.md](modules/tenancy.md) | 11 |
| Floor (areas, tables, QR codes, live map) | [modules/floor.md](modules/floor.md) | 10 |
| Sessions (opening tables, guests joining) | [modules/sessions.md](modules/sessions.md) | 9 |
| Catalog (menu, ingredients, recipes, public menu) | [modules/catalog.md](modules/catalog.md) | 23 |
| Ordering (orders, approval, cancel, void) | [modules/ordering.md](modules/ordering.md) | 8 |
| Kitchen (display board, cooking states) | [modules/kitchen.md](modules/kitchen.md) | 4 |
| Calls (call-staff) | [modules/calls.md](modules/calls.md) | 5 |
| Billing (bills, splitting, payments, receipts) | [modules/billing.md](modules/billing.md) | 9 |
| Recommendations | [modules/recommendations.md](modules/recommendations.md) | 1 |
| Feedback (reviews) | [modules/feedback.md](modules/feedback.md) | 1 |
| Reporting | [modules/reporting.md](modules/reporting.md) | 3 |
| Realtime (Socket.IO) | [modules/realtime.md](modules/realtime.md) | 1 namespace |
| Health, reference data, audit log | [modules/system.md](modules/system.md) | 4 |

Total: **92 HTTP routes** (every route except `/health/*` lives under `/v1`) plus the `/realtime` socket namespace.

## Conventions used by every endpoint

* **Base URL** `http://localhost:3001`, all business routes under `/v1`.
* **Content type** requests with a body must be `application/json` (otherwise `415`). Bodies larger than 256 KB get `413`.
* **Authentication** `Authorization: Bearer <token>`. Three kinds of caller:
  *public* (no token), *staff* (access token from `POST /v1/auth/login`), *guest* (token from `POST /v1/public/sessions/join`).
* **Roles** `OWNER`, `MANAGER`, `WAITER`, `KITCHEN`. A role belongs to one restaurant, and a staff member can work for several.
* **Tenant isolation** anything that belongs to another restaurant answers `404`, never `403`, so ids cannot be probed.
* **Validation** every body, query string, path parameter and the header DTOs are validated with strict Zod schemas:
  unknown fields are rejected, types are never coerced silently (except query numbers), ids must be UUIDs.
* **Response format** every response, success or error, is `{ "status": 200, "success": true, "message": "one line", "data": ... }`.
  `data` is the payload, or `[]` when there is nothing to send. Errors use `success: false`, a one-line `message`, and `data` holds field problems or extra details
  (else `[]`). The stable machine code is in the `X-Error-Code` header. Body shapes shown in the module docs are the value of `data`.
  Only `304 Not Modified` has no body (HTTP forbids one). Deletes and state changes with nothing to return answer `200` with `data: []`, never `204`. See [platform.md](platform.md#error-format).
* **Money** integers in minor units (paisa). `145000` means Rs 1,450.00. Never decimals.
* **Time** ISO 8601 UTC strings.
* **Pagination** cursor based: `?limit=1..100&cursor=<opaque>`; responses are `{ items, nextCursor }` (`nextCursor` is `null` on the last page).
* **Idempotency** `POST /v1/guest/orders` by `clientUuid` in the body, `POST /v1/guest/payments` by the `Idempotency-Key` header.
  A replay returns `200` with `Idempotent-Replayed: true` instead of `201`.
* **Rate limits** are named policies enforced in Redis; every response carries `X-RateLimit-Limit` and `X-RateLimit-Remaining`, and a blocked
  call gets `429` with `Retry-After`.
* **Diagnostics** every response has `X-Request-Id`; outside production also `X-DB-Queries` (SQL statements used, our N+1 detector).

## Role matrix (who can do what)

| Capability | Public | Guest | Waiter | Kitchen | Manager | Owner |
|------------|:------:|:-----:|:------:|:-------:|:-------:|:-----:|
| Read public menu / table landing | yes | yes | yes | yes | yes | yes |
| Join a table, order, call staff, split, pay, review | | yes | | | | |
| Open/close/move table sessions | | | yes | | yes | yes |
| Approve or reject orders, place orders for guests | | | yes | | yes | yes |
| Kitchen start / ready | | | | yes | yes | yes |
| Mark served, 86 (sold-out) a dish | | | yes | yes | yes | yes |
| Open, lock bills; confirm cash | | | yes | | yes | yes |
| Void items, edit menu, floor, branches, reports, audit | | | | | yes | yes |
| Manage waiters and kitchen accounts | | | | | yes | yes |
| Manage managers, owners, rename restaurant, create branches | | | | | | yes |

# Platform: middleware, guards, pipes, interceptors, errors, limits, cache, transactions

Everything that applies to every request, in the order it runs.

## 0. Configuration (fails fast)

The environment is validated with Zod at boot and the process exits with a readable message otherwise. Beyond types and lengths: `JWT_ACCESS_SECRET`, `JWT_GUEST_SECRET` and
`REFRESH_TOKEN_PEPPER` must all differ; in `production` the placeholder dev secrets are refused and `CORS_ORIGINS` must not be empty; `MAIL_TRANSPORT=smtp` needs `SMTP_URL`.

## 1. Express middleware (`main.ts`)

| Order | Middleware | What it does |
|-------|------------|--------------|
| 1 | `requestContext` | Honours a well-formed `X-Request-Id` (8-64 of `A-Za-z0-9_-`) or generates a UUID, echoes it, opens the AsyncLocalStorage context (trace id, SQL counter), logs one JSON line per request on completion (`id, method, path, status, ms, queries, actor`). Query strings are not logged. |
| 2 | `helmet` | Security headers (CSP, HSTS, nosniff, frame options, referrer policy). `X-Powered-By` is removed. |
| 3 | `compression` | gzip/brotli responses. |
| 4 | `cookieParser` | Reads the web refresh-token cookie. |
| 5 | CORS | Allow-list from `CORS_ORIGINS`, credentials enabled, only `GET POST PUT PATCH DELETE`, explicit allowed and exposed headers. |
| 6 | JSON body parser | Strict JSON (objects and arrays only), 256 KB limit. |
| 7 | `bodyParserErrors` | Turns body-parser failures into error envelopes: malformed JSON `400 MALFORMED_JSON`, too large `413 PAYLOAD_TOO_LARGE`. |
| 8 | `jsonOnly` | For `POST/PUT/PATCH/DELETE` with a body, anything but `application/json` is `415 UNSUPPORTED_MEDIA_TYPE`. |

Unknown routes and methods fall through to Nest and answer `404` in the error envelope.

## 2. Global guards (`app.module.ts`, in this order)

### AuthGuard
Reads the route's declaration and authenticates accordingly.

| Decorator | Meaning |
|-----------|---------|
| `@Public()` | No token needed. |
| `@Staff(...roles)` | Staff access token; the user must hold one of the roles in at least one restaurant (any role if none listed). The default for undeclared routes is `@Staff()`. |
| `@Guest(requireOpenSession = true)` | Guest token. Writes need an open session (`409 SESSION_CLOSED` otherwise); `@Guest(false)` allows reads and a few actions after closing. |

Tokens are HS256 JWTs with different secrets, audiences (`staff`, `guest`) and the issuer `tablesync`, so one kind can never be used as the other.
Staff access tokens live 15 minutes; guest tokens 12 hours. Staff memberships are **not** trusted from the token: they are loaded per request from
a 60-second Redis cache (invalidated whenever memberships change), and deactivated users are refused at once. Guest tokens are checked against the
database every time, so closing a session takes effect immediately.

### RateLimitGuard
See section 5.

### ScopeGuard (tenant isolation)
For routes marked `@Scoped(kind, param)` it resolves the owning restaurant (and branch) of the id in the URL with a single SQL statement,
then requires membership (`404` otherwise, never `403`) and one of the `@Staff` roles for **that** restaurant (`403`). The resolved
`{ restaurantId, branchId, role }` is injected into the handler with `@CurrentScope()`. Because guards run before pipes, the guard
validates the id is a UUID itself (`400`) so Postgres never sees a malformed cast.

Kinds: `restaurant, branch, area, table, session, guest, order, orderItem, call, bill, payment, dish, category, station, ingredient`.

## 3. Pipe: `ZodValidationPipe`

Any parameter typed with a `createDto(schema)` class is parsed. Unknown keys, wrong types, out-of-range values and malformed UUIDs give
`400 VALIDATION_FAILED` with field paths (`body.items.0.quantity`, `query.limit`, `params.branchId`, `headers.idempotency-key`).
Defaults and trimming from the schema are applied, so handlers receive clean, typed data. Rules for contributors:
always take the **whole** object (`@Param() p: BranchParams`, never `@Param('id')`), and use `@RequestHeaders()` (not `@Headers()`) for header DTOs,
because Nest never runs pipes on `@Headers()`.

## 4. Interceptors

| Interceptor | Behaviour |
|-------------|-----------|
| `QueryCountInterceptor` | Adds `X-DB-Queries` outside production. |
| `HttpCacheInterceptor` | For routes with `@HttpCache({visibility, maxAgeSec})`: sets `ETag` (content hash) and `Cache-Control`, and answers `If-None-Match` with `304`. Used by `/v1/public/menu/:slug` and `/v1/reference`. |
| `ResponseEnvelopeInterceptor` | Outermost. Wraps every success body as `{status, success, message, data}`; `message` comes from the route's `@Message('...')` (or `setResponseMessage` for dynamic cases such as an idempotent replay); `data` is `[]` for an empty result. A `304` is left bodiless. The one success response that is not JSON is a dish photo (`GET /v1/public/dish-photos/:photoId`), which is the picture itself; its errors still use the envelope. |
| `TimeoutInterceptor` | Requests running longer than 20 seconds fail with `408 REQUEST_TIMEOUT`. |

## 5. Rate limiting (Redis, custom)

A sliding-window log in one atomic Lua script (`ZREMRANGEBYSCORE`, `ZCARD`, `ZADD`); time comes from Redis, so several API instances agree.
If Redis is unreachable the guard **fails open** and logs, so an infrastructure fault never locks customers out.
Guards run before validation, so malformed requests count against the limit too (intentional).

| Policy | Limit | Window | Key | Applied to |
|--------|-------|--------|-----|------------|
| `default` | 300 | 60 s | principal (user or guest), else IP | every route without another policy |
| `publicRead` | 120 | 60 s | IP | table landing, reference, health |
| `menu` | 1200 | 60 s | IP | the public menu (all guests of a venue share one IP and refetch it after every menu change; answered from cache) |
| `media` | 1200 | 60 s | IP | dish photos |
| `login` | 5 | 60 s | IP + email hash | `POST /v1/auth/login` |
| `refresh` | 30 | 60 s | IP | refresh and logout |
| `guestJoin` | 120 | 60 s | IP | `POST /v1/public/sessions/join` (guests of one venue share the Wi-Fi's public IP, so this is generous; guessing a 6-character code still takes years) |
| `order` | 10 | 60 s | guest | `POST /v1/guest/orders` |
| `call` | 6 | 60 s | guest | `POST /v1/guest/calls` |
| `payment` | 10 | 60 s | guest | `POST /v1/guest/payments` |
| `recommend` | 20 | 60 s | guest | `POST /v1/guest/recommendations` |
| `receipt` | 5 | 300 s | guest | `POST /v1/guest/receipts` |

Responses carry `X-RateLimit-Limit` and `X-RateLimit-Remaining`; a blocked request gets `429 RATE_LIMITED` with `Retry-After` and `retryAfterSec`.
Add a policy in `common/rate-limit/rate-policies.ts` and apply it with `@RateLimit('name')`.

## 6. Caching (Redis)

`CacheService.wrap(namespace, keyParts, ttlSec, loader)` is read-through. Invalidating a **namespace** bumps a version counter in O(1);
old keys simply expire. Concurrent misses for one key share a single loader call. If Redis is down the loader runs directly.

| Namespace | Holds | TTL | Invalidated when |
|-----------|-------|-----|------------------|
| `menu:{restaurantId}` | The public menu per branch and language (includes sold-out flags) | 300 s | any menu, ingredient, category, station or dish change, stockout change, archive |
| `slug` | restaurant slug to id | 300 s | never (slugs are immutable) |
| `reference` | allergens, diets, units, locales, currencies | 3600 s | never (static) |
| `staff` | staff user and memberships (authentication) | 60 s | member added, changed or removed |

Invalidation runs **after the commit** that changed the data, so a request can never re-cache stale pre-commit data.
Browsers and phones add a second layer through `ETag` and `Cache-Control: public, max-age=0` on the menu: they keep a copy but always check whether it changed.

## 7. Response and error format

Every response has exactly these four keys, in this order. Success:

```json
{ "status": 201, "success": true, "message": "Area created", "data": { "id": "...", "name": "Patio" } }
```

Error (the machine code is in the `X-Error-Code` response header, the trace id in `X-Request-Id`):

```json
{
  "status": 400,
  "success": false,
  "message": "The request body is invalid",
  "data": [{ "path": "body.items.0.quantity", "message": "Too small: expected number to be >=1" }]
}
```

Validation errors list the field problems in `data`. Business errors with extra facts (`retryAfterSec`, `dishIds`, `outstandingMinor`, `missing`) put them in one object: `data: [{ "retryAfterSec": 12 }]`. Otherwise `data` is `[]`. `message` is always one line (max 200 characters). The `X-Request-Id` header equals the id in the log line.

The `Code` column below is the value of the `X-Error-Code` header.

| Code | Status | Meaning |
|------|--------|---------|
| `VALIDATION_FAILED` | 400 | invalid body, query, params or headers (also unknown fields, bad cursor) |
| `MALFORMED_JSON` | 400 | body is not valid JSON |
| `UNAUTHENTICATED` | 401 | missing, invalid or expired token |
| `INVALID_CREDENTIALS` | 401 | wrong email or password (identical for unknown email and deactivated account) |
| `TOKEN_REUSED` | 401 | a rotated refresh token was presented again; the whole session family is revoked |
| `FORBIDDEN` | 403 | authenticated but the role does not allow this; also wrong table join code (`JOIN_CODE_INVALID`) |
| `NOT_FOUND` | 404 | unknown route or resource, **and** resources of another restaurant |
| `REQUEST_TIMEOUT` | 408 | request took longer than 20 s |
| `CONFLICT` | 409 | generic uniqueness or state conflict |
| `SESSION_CLOSED`, `SESSION_ALREADY_OPEN`, `TABLE_NOT_SEATED` | 409 | table session state |
| `ORDER_NOT_PENDING`, `ORDER_NOT_CANCELLABLE`, `ILLEGAL_TRANSITION` | 409 | order and item lifecycle |
| `CALL_ALREADY_CLAIMED` | 409 | another waiter claimed first |
| `BILL_ALREADY_OPEN`, `BILL_LOCKED`, `BILL_NOT_LOCKED` | 409 | bill lifecycle |
| `PAYMENT_NOT_PENDING` | 409 | payment already decided |
| `LAST_OWNER` | 409 | a restaurant must keep one owner |
| `VERSION_CONFLICT` | 409 | stale `If-Match` on a dish |
| `PAYLOAD_TOO_LARGE` | 413 | body over 256 KB |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | body is not JSON |
| `PRICE_CHANGED` | 409 | an order was built from prices that have since changed (`data` lists the current ones) |
| `UNKNOWN_REFERENCE`, `ITEM_UNAVAILABLE`, `OMISSION_NOT_ALLOWED`, `BILL_EMPTY`, `AMOUNT_EXCEEDS_DUE`, `PAYMENT_METHOD_INVALID` | 422 | well-formed request that breaks a business rule |
| `RATE_LIMITED` | 429 | too many requests |
| `INTERNAL` | 500 | unexpected; details are only in the log under the `X-Request-Id` |

## 8. Transactions and events

* `PrismaService.transaction(fn, isolationLevel?)` runs `fn` atomically (5 s wait, 15 s timeout). Repositories use `prisma.db`, which is the active
  transaction inside `fn` and the pool otherwise. Nested `transaction()` calls join the outer one.
* `DomainEvents.broadcast(event, rooms, data)` and `emit(topic, payload)` queue work in `afterCommit`: it runs after a successful commit and is
  discarded on rollback. The realtime gateway and the receipt mailer subscribe to these events.
* A `P2002` unique violation aborts a Postgres transaction, so idempotent flows catch it **outside** the transaction and re-read the winner.

## 9. Logging

One JSON line per request (see middleware 1) plus Nest logs. SQL statements are logged when `DB_LOG_QUERIES=true`. 5xx errors log the stack with the request id.
Secrets, tokens and passwords are never logged.

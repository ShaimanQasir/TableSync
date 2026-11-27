# Testing

## Layers

| Layer | Tool | Where | Proves |
|-------|------|-------|--------|
| Pure domain rules | Jest 30 + fast-check (property tests) | `packages/domain/src/*.spec.ts` | Bill shares always sum to the total, allergens never leak, settlement and state rules (27 tests, about 1 second) |
| Whole API, black box | `curl` + bash | `scripts/curl/tests/*.sh` | Every route, status code, error code, rule, race and query count, against real PostgreSQL, Redis and Mailpit |
| Realtime | Node + socket.io-client | `scripts/curl/realtime.mjs` | Socket authentication, room isolation, events after commit |
| Database rules | `psql` inside the API tests | `05_...sh` | CHECK constraints refuse impossible states even if the API were bypassed |
| Route structure | `npm run check:routes` (`scripts/check-routes.mjs`) | all controllers | Every route declares `@Public/@Staff/@Guest`, tenant-scoped routes have `@Scoped` on a real URL parameter, public routes are rate limited, every input is a validated DTO (it fails on a deliberately bad controller, so it is not vacuous) |

```bash
npm test                                   # domain unit and property tests
# If CLOUDINARY_URL is configured, start the API for tests with it blanked (CLOUDINARY_URL= npm run start) so test tables are not uploaded.
npm run test:curl                          # every API suite (about 4 minutes); needs the API running on :3001
npm run build && npm run test:cloudinary   # Cloudinary uploads against a local stand-in (starts its own API on :3011)
bash scripts/curl/run-all.sh 05 06         # selected suites
# Against an API that uses another database (so your own data is left alone):
BASE=http://localhost:3011 DB_NAME=tablesync_test bash scripts/curl/run-all.sh
```

`run-all.sh` first runs `reset-demo.sh` (closes leftover sessions, archives test menu items and throwaway tables so each run starts from the seeded baseline), logs each demo user in
**once** (the login rate limiter is real), then runs the suites. Each suite creates its own throwaway table where it needs a private session and cleans up after itself.

## Harness (`scripts/curl/lib.sh`)

`req METHOD PATH [json] [curl args]` sets `STATUS`, `BODY` and response headers; `as owner|manager|waiter|kitchen|other|none` selects a cached token; `jv .path` reads JSON;
`expect_status`, `expect_json`, `expect_code`, `expect_header`, `expect_body_has/lacks`, `expect_le` print PASS/FAIL; `parallel N METHOD PATH body` fires N simultaneous requests and
prints a status histogram; `status_of` returns one clean status code (used for race tests). Needs no `jq`: `jq.mjs` reads JSON paths with Node.

## Suites

| Suite | Checks | Highlights |
|-------|-------:|-----------|
| `00_guardrails` | 49 | health, 404/415/400/413 shapes, malformed JSON, strict validation (unknown fields, types, UUIDs, cursors), security headers, request id handling, tampered tokens, CORS |
| `01_auth` | 36 | login (mobile body vs web cookie), indistinguishable errors, rotation, **reuse revokes the family**, **concurrent refresh: one winner**, logout, **brute-force 429** |
| `02_tenancy` | 80 | role matrix, **cross-tenant 404s on every kind of resource**, branch validation, language rules, staff lifecycle, **cache invalidation on removal**, **last-owner race**, audit pagination |
| `03_floor_sessions` | 145 | floor map query count, areas/tables validation, QR rotation kills printed codes, join-code rules, **rejoin keeps allergies**, **6 simultaneous scans: unique seats, one session**, **concurrent opens**, move, walk-ins, closing |
| `04_catalog` | 143 | derived allergens follow ingredient edits at once, Urdu and fallback, ETag/304, **0-query cached hits**, **menu cost independent of dish count**, validation matrix, `If-Match`, cook vs customer view, archiving, per-branch stockouts, **category and dish ordering**, **dish photos** |
| `05_ordering_kitchen_calls` | 147 | **idempotent submit incl. 8 concurrent retries**, **prices shown offline are checked (`PRICE_CHANGED`)**, validation, unavailable and foreign dishes, omission rules, **allergen warnings**, inbox constant queries, **approve-vs-reject race**, kitchen board, **five screens tapping start**, **cancel-vs-start race**, CHECK constraints, void, walk-ins, auto-approval, calls (**claim race**, spam 429) |
| `06_billing_payments_receipts` | 112 | hand-calculated bill and split, concurrent claims, locking, payment validation, **idempotent replay storm**, declined then good card, **double-spend race (2 of 5 succeed)**, staff confirmation, PAID, **real email in Mailpit**, reviews |
| `07_recommendations_reports` | 51 | **no mood can surface an allergen**, diets, budget and spice limits, sold-out exclusion, report validation and RBAC |
| `08_realtime` | 27 | socket auth, tenant room isolation, order lifecycle events, **nothing emitted for a rolled-back request**, call and menu events, **a removed waiter's socket is dropped** |
| `09_envelope` | 67 | **every response is `{status, success, message, data}`**: four keys in order, `data: []` when empty, one-line messages, `X-Error-Code` on 400/401/403/404/409/413/415/422/429, bodiless 304, health |

Concurrency tests assert the *shape* of the outcome (for example exactly one `200` and the rest `409`), never a lucky ordering.

## Reading a failure

Every response carries `X-Request-Id`; the API logs one JSON line per request with the same id (`/tmp` or the terminal running `npm start`). Set `DB_LOG_QUERIES=true` to see the SQL.
`X-DB-Queries` on any response shows how many statements it cost.

## Caveats

* The suites run against the **local Docker** database and Redis and assume the seeded demo data; they are not for shared or production databases.
* `reset-demo.sh` writes directly to the database named by `DB_NAME` (default `tablesync`) to close leftover sessions.
* Several suites depend on real time (rate-limit windows are 60 seconds); `run-all.sh` ordering and the single up-front login keep them from interfering.

## Envelope check on every request

`lib.sh` verifies the `{status, success, message, data}` format on **every** request of every suite (status equals the HTTP status, `success` is true exactly below 400, one-line message, `data` present) and fails the suite on any violation. 304 and CORS preflight answers are exempt because they have no body. `realtime.mjs` does the same for its REST calls.

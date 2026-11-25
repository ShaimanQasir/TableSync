# Backend and database review

A full review of the backend and database layers before starting the UI. It combined objective checks (database catalog queries, dependency audit, a static route
guard, compiler checks, the whole curl suite) with reading the code for logic gaps. Everything found was fixed unless listed under "Accepted".

## Method

| Check | How |
|-------|-----|
| Foreign keys without an index | catalog query over `pg_constraint` and `pg_index` |
| Unbounded free text | catalog query for text columns with no CHECK |
| Dependency advisories | `npm audit` |
| Route structure | `npm run check:routes` (new, see below) |
| Dead code | `tsc --noUnusedLocals --noUnusedParameters`, plus an unused-export scan across packages |
| Behaviour | `npm test` (27 domain tests) and `npm run test:curl` (about 690 checks, every route, races, realtime) |
| Drift | `prisma migrate status` |

## Findings and fixes

### Database
| # | Finding | Fix |
|---|---------|-----|
| D1 | `dishes.station_id`, `payments.guest_id`, `branch_dish_stockouts.dish_id`, `order_item_omissions.ingredient_id` were foreign keys with no index (slow station checks, per-guest payment lookups, parent-side checks) | Declared in `schema.prisma` and created by migration `review_indexes` |
| D2 | Free text (names, notes, reasons, emails, user agent, instructions) was length-limited only by the API | 19 CHECK constraints added (lengths, non-empty names, slug format, lowercase emails). The database now refuses oversized or empty values even if the API were bypassed |
| D3 | The client-supplied `User-Agent` was stored unbounded | Truncated to 512 characters in the API and capped by `ck_refresh_user_agent` |
| D4 | Demo seed data (published password, guessable QR tokens) could be loaded into any environment | `db:seed` refuses to run when `NODE_ENV=production` |

Verified fine: normal forms and the nine deliberate snapshot columns ([database.md](database.md)); every table has a primary key; cascade and restrict rules; both views; six triggers;
four forward-only migrations in sync with the schema; seed is idempotent.

### Backend
| # | Finding | Fix |
|---|---------|-----|
| B1 | A **removed or demoted staff member's live socket kept receiving** their old restaurant's events (rooms are decided at connect time) | Membership changes publish `staff.access_changed` after commit; the gateway disconnects that user's sockets so they reconnect with their new rooms. Covered by a new realtime test |
| B2 | Configuration allowed the three secrets to be identical, placeholder dev secrets in production, or an empty CORS list in production | Config validation now refuses all three (the process will not start) |
| B3 | Structural rules (every route declares auth, tenant-scoped routes have `@Scoped`, public routes are rate limited, inputs are validated DTOs) were enforced only by discipline | New `scripts/check-routes.mjs` (`npm run check:routes`) fails on any violation; proven against a deliberately bad controller (7 violations detected) and passes on all 92 routes |

| B4 | Found while re-verifying after the move: the local SMTP setting used `localhost`, which on Windows can resolve to IPv6 first and stall the first receipt email for tens of seconds | `.env.example` uses `smtp://127.0.0.1:1025`. Receipts are sent after the response, so guests were never blocked, but delivery is now immediate |

Verified fine: guard order (authenticate, rate limit, tenant scope); cross-tenant ids always answer 404; all state transitions are conditional or lock-protected; events only after commit;
no raw SQL concatenation of user input (reports use static SQL with bound parameters); secrets, tokens and passwords never logged; refresh tokens stored only as keyed hashes; the guest cannot widen
recommendation filters; no unused locals, imports or exports.

## Accepted risks and known limits

| Item | Why it is acceptable now | When to revisit |
|------|--------------------------|-----------------|
| `npm audit` reports a high ReDoS advisory in `effect` (pulled in by the **Prisma CLI**, `@prisma/config`) | Only the migration/generation tooling uses it; the running server loads `@prisma/client` and the pg adapter, not `effect`. The suggested fix downgrades Prisma to 6.12, a breaking change | When Prisma 7.x publishes a patched `@prisma/config` |
| Moderate advisories in development tooling | Dev dependencies only | routine `npm audit` |
| Realtime is single-instance (in-process event bus) | One API instance for the MVP | Add the Socket.IO Redis adapter before scaling out |
| Free-text card tokens are a sandbox | Real card gateway needs a registered business | Replace `PaymentProviders.charge` with a gateway adapter |
| `imagePath` is a string; there is no image upload endpoint | Storage is infrastructure | Add signed uploads when the UI needs photos |
| No OpenAPI document | Contracts package plus the Markdown docs are the contract | Generate OpenAPI from the Zod schemas if external consumers appear |

## How to re-run the review

```bash
cd backend
npm run check:routes          # structural rules
npm test                      # domain tests
npm run test:curl             # full API verification (API must be running)
(cd apps/api && npx prisma migrate status)   # database and migrations in sync
```

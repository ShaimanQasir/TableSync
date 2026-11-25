# Architecture

## Shape: a modular monolith

One deployable NestJS application made of strictly separated feature modules. A module owns its tables, exposes a small public
service to the others, and talks to them through that service or through domain events, never through their repositories.
This gives MVP speed now and lets a module (ordering, first) be extracted into its own service later without a rewrite.

```
 HTTP / Socket.IO
       |
 Express middleware      request id + logging, helmet, compression, cookies, CORS, JSON body limit, JSON-only guard
       |
 Global guards           AuthGuard -> RateLimitGuard -> ScopeGuard   (authenticate, throttle, enforce tenant and role)
 Global pipe             ZodValidationPipe   (every typed @Body/@Query/@Param/headers parameter)
 Interceptors            QueryCount, HttpCache (ETag/304), Timeout (20 s)
       |
 Controller              thin: validate -> call one service method -> shape the HTTP status
       |
 Service (use cases)     owns transactions, authorization details, domain events, audit entries
       |            \
 Repository          packages/domain      pure functions: split bills, allergen safety, recommendations, state derivation
 (Prisma + raw SQL)
       |
 PostgreSQL 17   Redis 7 (rate limits, cache)
```

## Layers and what they may do

| Layer | Responsibility | Must not |
|-------|----------------|----------|
| Controller | Declare route, auth, role, scope, rate policy and the typed DTOs; pick the HTTP status | Contain business rules or touch the database |
| Service | One method per use case; open transactions; call repositories and domain functions; emit events; write audit entries | Use Prisma directly |
| Repository | All Prisma and SQL for the module's own tables; returns plain data | Hold business decisions |
| `packages/domain` | Money, bill allocation, settlement, safety rules, recommendation scoring, state derivation | Import Nest, Prisma or Node APIs |
| `packages/contracts` | Zod schemas for requests, enums, error codes, socket event and room names | Import anything but Zod |

## Source tree (`apps/api/src`)

```
main.ts                         bootstrap: middleware order, CORS, versioning (/v1), WebSocket adapter
app.module.ts                   modules + global guards, pipe, filter, interceptors
config/                         Zod-validated environment (fails fast)
common/
  auth/                         tokens, principal loading, tenant resolution, decorators, guards, role sets
  context/                      AsyncLocalStorage request context (trace id, SQL counter)
  errors/                       AppError, error to envelope mapping, global exception filter
  events/                       DomainEvents: publishes only after the transaction commits
  http/                         createDto, validation pipe, params DTOs, pagination, ETag cache, middleware, interceptors
  mail/                         Mailer port with log and SMTP adapters
  rate-limit/                   named policies, decorator, Redis sliding-window guard
  redis/ cache/                 Redis client with the Lua script, read-through cache with namespace invalidation
  security/                     Argon2id password service
database/                       PrismaService (transactions via AsyncLocalStorage), db error helpers, session lock, generated client
modules/
  identity/ tenancy/ floor/ sessions/ catalog/ ordering/ kitchen/ calls/ billing/
  recommendations/ feedback/ reporting/ realtime/ reference/ audit/ health/
```

Every feature module follows the same file pattern: `x.module.ts`, `x.controller.ts`, `x.service.ts`, `x.repository.ts`, `x.dto.ts`
(plus small view/mapper files such as `order.view.ts` or `bill.view.ts`).

## Key design decisions

1. **Contracts first.** Request shapes live in `packages/contracts` as Zod schemas. The API wraps them with `createDto(schema)`
   so they are real TypeScript classes (`@Body() body: LoginDto`), and the global pipe validates anything typed with such a class.
   The web and mobile apps import the same schemas, so client and server cannot disagree.
2. **State is derived, not stored twice.** Order, item, payment and table states come from timestamps (and the `v_table_status`
   view), so a status can never contradict the facts behind it. See [database.md](database.md).
3. **One transaction boundary per use case.** `PrismaService.transaction()` uses AsyncLocalStorage, so repositories automatically join
   the active transaction. Nested calls join the outer one. Events are queued with `afterCommit` and dropped on rollback.
4. **Concurrency is handled by the database.** Row locks (`FOR UPDATE`, `FOR SHARE`), advisory locks, unique and partial unique indexes,
   conditional `UPDATE ... WHERE` and CHECK constraints decide races; application code never "reads then writes" a contested value.
5. **No N+1.** Lists use nested Prisma selects (a fixed number of batched statements), SQL views for flat reads, and `IN` lookups.
   Tests compare `X-DB-Queries` for page size 1 and 50 and for a menu with more dishes.
6. **Cache what is read often and changes rarely.** The public menu (including sold-out state), reference lists and staff memberships
   live in Redis, invalidated by namespace version bumps after the commit that changed them.
7. **Realtime is a hint, REST is the truth.** Socket events carry ids and are emitted only after commit; clients refetch to repair misses.
8. **Safety is never delegated.** Allergen and diet filtering is a pure, property-tested function. Recommendations apply it as a hard
   filter before any ranking.

## Deviations from the earlier plan (honest list)

| Plan said | Built | Why |
|-----------|-------|-----|
| Use `@nestjs/throttler` | Custom Redis sliding-window guard | The request asked for custom Redis limiting; per-IP-and-email and per-principal keys, atomic Lua |
| `nestjs-zod`, OpenAPI via zod-to-openapi | Own `createDto` + per-module Markdown docs | `nestjs-zod` does not declare Nest 12 support; OpenAPI generation was out of scope |
| pg-boss job queue | In-process event + mailer with delivery rows | No second moving part for the MVP; `receipt_deliveries` records sent/failed and retries on re-request |
| pnpm + Turborepo | npm workspaces | Requested |
| Image upload to object storage | `imagePath` string field | Storage is infrastructure; the column and API are ready |

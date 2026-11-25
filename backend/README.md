# TableSync backend

QR-code table ordering, kitchen display and fair-split billing for restaurants. Guests scan a code, see a live menu with derived allergen information,
order from their phone, call staff, split the bill and pay. Staff approve orders; the kitchen sees tickets with timers and allergy alerts; the floor map shows every table live.

This folder contains the **backend** (NestJS 12, PostgreSQL, Redis, Socket.IO), the shared **contracts** and pure **domain** packages, the database
migrations and seed, the curl test suites, and the documentation.

## Quick start

```bash
npm run infra:up                              # PostgreSQL 17 (5433), Redis 7 (6380), Mailpit (8025)
npm install
cp apps/api/.env.example apps/api/.env
npm run build
npm run db:migrate && npm run db:seed
npm start                                     # http://localhost:3001
npm run check:routes                          # structural guard over all routes
npm test                                      # domain unit and property tests
npm run test:curl                             # all 92 routes + realtime, about 4 minutes
```

Demo login: `waiter@democafe.test` / `Passw0rd!2026` (more accounts in the docs).

## Documentation

Building the UI? Read **[docs/frontend-integration.md](docs/frontend-integration.md)** first. Everything else starts at **[docs/README.md](docs/README.md)**: getting started, architecture, database, platform (middleware, guards, rate limits, cache, errors),
one detailed file per feature with every endpoint, and the testing guide.

## Stack (all versions pinned and verified compatible)

Node 24, TypeScript 6.0.3, NestJS 12.6, Express 5, Prisma 7.10.1, PostgreSQL 17, Redis 7 (ioredis), Zod 4, Socket.IO 4.8, Argon2id, Jest 30, fast-check 4, Mailpit.
Deliberately **not** used: TypeScript 7 and Prisma 8 RC (tooling does not support them yet); see `docs/architecture.md` for the other decisions.

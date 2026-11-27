# Getting started

## Requirements

* Node.js 24 LTS and npm 11 (the repository uses **npm workspaces**, not pnpm)
* Docker (for PostgreSQL 17, Redis 7 and Mailpit)
* `curl` and a POSIX shell (Git Bash on Windows) to run the API tests

All commands below are run from the **`backend/`** folder; the UI lives separately in `frontend/`.

## 1. Start the infrastructure

```bash
npm run infra:up          # docker compose up -d --wait
```

| Service | Host port | Purpose |
|---------|-----------|---------|
| PostgreSQL 17 | **5433** | the database (`tablesync` / `tablesync_dev`) |
| Redis 7 | **6380** | rate limiting and caching |
| Mailpit | 1025 (SMTP), **8025** (web/API) | catches receipt emails |

The ports are offset on purpose so they never collide with a PostgreSQL or Redis you already run locally.

## 2. Install, configure, build

```bash
npm install                                   # installs every workspace
cp apps/api/.env.example apps/api/.env        # defaults already match docker-compose.yml
npm run build                                 # contracts -> domain -> api (runs prisma generate first)
```

### Environment variables (`apps/api/.env`)

| Variable | Default | Meaning |
|----------|---------|---------|
| `NODE_ENV` | `development` | `production` hides `X-DB-Queries` and enables secure cookies (see `COOKIE_SECURE`) |
| `PORT` | `3001` | HTTP port |
| `TRUST_PROXY` | `0` | number of reverse proxies in front (so `req.ip` is the client) |
| `COOKIE_SECURE` | on in production | the refresh cookie's Secure flag; browsers drop it over plain http, so a production-mode deployment without TLS must set `false` |
| `DATABASE_URL` | local Docker | PostgreSQL connection string |
| `REDIS_URL` | local Docker | Redis connection string |
| `JWT_ACCESS_SECRET`, `JWT_GUEST_SECRET`, `REFRESH_TOKEN_PEPPER` | dev values | **at least 32 characters**, all different in production |
| `CORS_ORIGINS` | `http://localhost:3000` | comma separated browser origins (REST and sockets) |
| `PUBLIC_WEB_URL` | `http://localhost:3000` | base of the guest URL printed on QR codes |
| `MAIL_TRANSPORT` | `smtp` in `.env.example` | `log` prints receipts, `smtp` sends them |
| `SMTP_URL`, `MAIL_FROM` | Mailpit | receipt email transport |
| `DB_LOG_QUERIES` | `false` | print every SQL statement |
| `CLOUDINARY_URL` | unset | `cloudinary://<key>:<secret>@<cloud>`; table QR pictures are uploaded there, otherwise kept in the database |
| `CLOUDINARY_FOLDER` | `tablesync` | folder of those pictures and of dish photos |

The server validates the environment at boot and exits with a readable message when something is missing or too short.

## 3. Database

```bash
npm run db:migrate         # applies the migrations (prisma migrate deploy)
npm run db:seed            # loads the demo data; safe to run repeatedly
```

`npm run db:reset` drops and rebuilds the development database. Prisma asks for explicit human consent for that command, so it will
not run unattended.

### Demo accounts (password for all: `Passw0rd!2026`)

| Email | Role | Restaurant |
|-------|------|------------|
| `owner@democafe.test` | OWNER | Demo Cafe (`demo-cafe`) |
| `manager@democafe.test` | MANAGER | Demo Cafe |
| `waiter@democafe.test` | WAITER | Demo Cafe |
| `kitchen@democafe.test` | KITCHEN | Demo Cafe |
| `qa@democafe.test` | WAITER | Demo Cafe (used only by the login tests) |
| `former@democafe.test` | WAITER, **deactivated** | Demo Cafe (cannot sign in) |
| `owner@otherbistro.test` | OWNER | Other Bistro (`other-bistro`), used to prove tenant isolation |

Demo Cafe has two branches: **Clifton** (staff approve orders, join code required, 8 tables, 5% service + 16% tax, Wi-Fi card)
and **Express Counter** (auto-approves orders, guests open their own session, 2 tables). 17 dishes with English and Urdu text,
29 ingredients with allergen and diet links, recipes for 4 dishes. Table QR tokens are readable in demo data
(`DEMO-CLIFTON-T1` ... `DEMO-CLIFTON-T8`, `DEMO-EXPRESS-C1`, `DEMO-EXPRESS-C2`); real tables get 128-bit random tokens.

## 4. Run

```bash
npm run dev        # watch mode (nest start --watch)
# or
npm start          # runs the compiled dist/main.js
```

```bash
curl http://localhost:3001/health/ready
curl -X POST http://localhost:3001/v1/auth/login -H 'Content-Type: application/json' \
     -d '{"email":"waiter@democafe.test","password":"Passw0rd!2026"}'
```

## 5. Test

```bash
npm run check:routes           # static guard: every route declares auth, scope, rate limit and validated inputs
npm test                       # 27 unit and property tests of the pure domain rules (Jest)
npm run test:curl              # all API suites against the running server (about 4 minutes)
bash scripts/curl/run-all.sh 05 06     # only suites 05 and 06
```

See [testing.md](testing.md) for what every suite verifies.

## Project layout

```
tablesync/
  backend/                everything server side (this documentation lives here)
    apps/api/             NestJS backend (src/, prisma/ with schema, migrations, seed)
    packages/contracts/   Zod request schemas, enums, error codes, socket event names (the one package the UI imports)
    packages/domain/      pure business rules: bill split, allergen safety, recommendations, state derivation
    scripts/              curl and Socket.IO test suites, route guard
    docs/                 documentation
    docker-compose.yml    PostgreSQL, Redis, Mailpit
  frontend/               the UI (separate; talks to the backend over HTTP and Socket.IO only)
```

The seed refuses to run when `NODE_ENV=production`; the server refuses to start in production with placeholder or identical secrets or without a CORS origin.

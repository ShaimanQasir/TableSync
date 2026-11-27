# Deploying TableSync with Docker

One compose file at the repository root runs everything: reverse proxy with automatic HTTPS, the web app, the API, PostgreSQL and Redis.

```
bash deploy/up.sh                                         # local: http://localhost
bash deploy/up.sh --url https://tables.example.com       # server: HTTPS with automatic certificates
```

That command creates `.env` with random secrets (first run only), builds the images, runs the database migrations, starts the stack, waits until every
service is healthy and verifies it. Run it again at any time to upgrade. It prints the owner's first password once.

## What runs

| Service | Image | Role | Published |
|---------|-------|------|-----------|
| `proxy` | `caddy:2.11.9-alpine` | TLS, routing (`/v1`, `/socket.io`, `/health` to the API, the rest to the web app), compression, security headers | ports 80, 443 |
| `web` | `tablesync/web` (built here) | Next.js standalone server, non-root, read-only filesystem | no |
| `api` | `tablesync/api` (built here) | NestJS API and realtime, non-root, read-only filesystem | no |
| `setup` | `tablesync/api-tools` (built here) | one-shot: `prisma migrate deploy`, then reference data and first owner (idempotent) | no |
| `db` | `postgres:17.12-alpine` | PostgreSQL, data in the `pg_data` volume | no |
| `redis` | `redis:7.4.12-alpine` | rate limits and caches (password, memory cap, no persistence) | no |
| `demo-seed`, `mailpit` | profile `demo` only | demo restaurant, mail catcher on 127.0.0.1:8025 | no |

Start order is enforced: `db` and `redis` healthy, then `setup` finishes successfully, then `api`, then `web`, then `proxy`. If a migration fails the API never starts.
The database and Redis sit on an internal network with no route to or from the internet.

## First deployment on a server

1. A Linux server with Docker Engine and the Compose plugin; a domain name whose DNS A/AAAA record points at it; ports 80 and 443 open (80 is needed for certificate issuing).
2. Get the code onto the server (clone or copy this repository), then:
   ```bash
   bash deploy/up.sh --url https://tables.example.com --owner-email you@example.com --restaurant "Your Restaurant"
   ```
3. Open the address, sign in with the printed owner account, change the password, then delete the `BOOTSTRAP_OWNER_PASSWORD` line from `.env`.

`.env` is created readable only by its owner. It holds every secret; keep a copy somewhere safe (losing `POSTGRES_PASSWORD` or the JWT secrets means a reset; see below).

## Settings (`.env`)

Documented line by line in [`.env.example`](../.env.example). The important ones:

| Variable | Meaning |
|----------|---------|
| `PUBLIC_WEB_URL` | the address users type; used in QR codes and as the allowed browser origin |
| `SITE_ADDRESS` | `:80` for plain HTTP, or the domain name for HTTPS with automatic certificates |
| `COOKIE_SECURE` | `true` with HTTPS, `false` with plain HTTP (otherwise browsers drop the sign-in cookie) |
| `POSTGRES_PASSWORD`, `REDIS_PASSWORD` | letters and digits only (they go into connection URLs); generated as hex |
| `JWT_ACCESS_SECRET`, `JWT_GUEST_SECRET`, `REFRESH_TOKEN_PEPPER` | at least 32 characters, all different; the API refuses to start otherwise |
| `BOOTSTRAP_*` | first owner, restaurant, branch, tax rates and number of tables; used once, ignored when the restaurant exists |
| `MAIL_TRANSPORT`, `SMTP_URL`, `MAIL_FROM` | receipt email: `log` prints them in the API log, `smtp` sends them |
| `CLOUDINARY_URL`, `CLOUDINARY_FOLDER` | where table QR pictures and dish photos are uploaded; empty keeps them in the database. After editing run `docker compose up -d` |
| `TABLESYNC_VERSION` | image tag; set a release number to keep older builds for rollback |

## Operating it

| Task | Command |
|------|---------|
| Status | `docker compose ps` |
| Logs | `docker compose logs -f api` (one JSON line per request) |
| Verify everything | `bash deploy/verify.sh` |
| Upgrade (pull new code, then) | `bash deploy/up.sh` (rebuilds, migrates, restarts only what changed) |
| Stop / start | `docker compose stop` / `docker compose start` |
| Back up the database | `bash deploy/backup.sh` (keeps the newest 14 in `deploy/backups/`; copy them off the server; schedule it with cron) |
| Restore | `bash deploy/backup.sh restore deploy/backups/FILE.dump` |
| Remove containers, keep data | `docker compose down` |
| Remove everything including data | `docker compose down -v` (destroys the database and certificates) |

Containers restart automatically (`unless-stopped`) after a crash or a reboot, as long as the Docker service starts at boot (`systemctl enable docker`).

### Upgrades and rollback
Migrations are forward-only and run before the new API starts. To keep a rollback point, tag builds (`TABLESYNC_VERSION=2026.12.1` in `.env`), back up first, and
to go back set the previous tag and run `docker compose up -d` (restore the database backup too if the new version had applied a migration).

### Changing secrets
Rotating `JWT_*` or `REFRESH_TOKEN_PEPPER` signs everyone out (acceptable, safe). Changing `POSTGRES_PASSWORD` in `.env` does **not** change an existing database:
run `ALTER USER` inside it first (`docker compose exec db psql -U tablesync -c "ALTER USER tablesync PASSWORD '...'"`), then update `.env` and `docker compose up -d`.

## Testing from phones on your Wi-Fi

The QR codes contain `PUBLIC_WEB_URL`, so a phone can only open them if that address is reachable from the phone (never `localhost`).
Use this computer's network address (for example `192.168.1.20`) and edit these lines in `.env`, leaving the rest as it is:

```
PUBLIC_WEB_URL=https://192.168.1.20
SITE_ADDRESS=192.168.1.20
HTTP_PORT=80
HTTPS_PORT=443
COOKIE_SECURE=true
```

Then run `bash deploy/up.sh`. The proxy makes its own certificate for an IP address, so each phone shows a warning once (choose to continue); after that the
in-app scanner can use the camera. Allow ports 80 and 443 through the computer's firewall. Over plain `http` a phone can still use its own camera app, or
**Scan from a photo** in the app, but browsers keep the live in-app camera closed. A real domain (above) has none of these limits.
QR pictures are re-made automatically for the new address the next time they are shown; reprint cards that were printed earlier.

## Cloudinary

Set `CLOUDINARY_URL` in `.env`, then check that the key may upload and delete (a key can be valid yet lack that permission):

```bash
cd backend && npm run check:cloudinary      # reads CLOUDINARY_URL from backend/apps/api/.env or ../.env
```

## Demo and testing

```bash
bash deploy/up.sh --url http://localhost:8088 --demo     # also loads the demo restaurant and a mail catcher (never on a real server)
E2E_BASE_URL=http://localhost:8088 npm run test:e2e --prefix frontend      # the browser tests against the running stack
```
Demo accounts and their published password are in the [frontend README](../frontend/README.md); the demo seed refuses to run when the API is in production mode.

## Security notes

- Only the proxy publishes ports. API, web, database and Redis have no published ports.
- API and web containers run as a non-root user, with a read-only root filesystem, all Linux capabilities dropped and `no-new-privileges`.
- The proxy overwrites client-supplied `X-Forwarded-*` headers; the API trusts exactly one proxy hop, so rate limits apply per real client address.
- Secrets live only in `.env` (git-ignored, excluded from image builds by `.dockerignore`). The API refuses placeholder or duplicated secrets in production.
- Postgres and Redis require passwords even on the internal network; Redis is memory-capped and never writes to disk.
- Use a firewall (for example `ufw allow 22,80,443/tcp`) and keep the host patched; Docker publishes ports around some firewalls, which is why only 80/443 are published at all.

## Continuous integration and deployment

**CI** (`.github/workflows/ci.yml`, every push and pull request): the API job runs the route rules, domain tests, every curl suite and the Cloudinary
integration against real PostgreSQL, Redis and Mailpit; the web job runs type checks, lint, unit tests, the production build and every browser test
(offline mode included); the images job runs `bash deploy/up.sh --demo` on a fresh machine, which builds the three images, boots the stack and verifies it.

**CD** (`.github/workflows/deploy.yml`): pushing a tag such as `v1.2.0` (or running the workflow by hand) connects to your server over SSH, backs up the
database, checks out that release and runs `bash deploy/up.sh`. Set it up once:

1. Deploy the server by hand once (above), from a git clone.
2. In the GitHub repository, *Settings > Environments*, create `production` (optionally require an approval), and add the secrets
   `DEPLOY_HOST`, `DEPLOY_USER` (a user allowed to run docker), `DEPLOY_SSH_KEY` (its private key) and `DEPLOY_PATH` (the clone, for example `/opt/tablesync`).
3. Release: `git tag v1.0.0 && git push origin v1.0.0`.

Each build carries an id (`BUILD_ID`, the commit by default) that versions the web app's offline worker: phones that installed the app are offered the new
version ("A new version of TableSync is ready") and switch when they tap *Refresh*, never in the middle of an order.

## Troubleshooting

| Symptom | Cause and fix |
|---------|---------------|
| `required variable ... is missing` | no `.env`: run `bash deploy/init-env.sh` |
| Staff are signed out on every reload | HTTP deployment with `COOKIE_SECURE=true`: set it to `false`, or use HTTPS |
| Certificate not issued | the domain must resolve to this server and ports 80/443 must be reachable; see `docker compose logs proxy` |
| `setup` exits with an error | read `docker compose logs setup` (wrong database password after changing `.env`, or an invalid `BOOTSTRAP_*` value) |
| `api` is unhealthy | `docker compose logs api`: the API prints exactly which setting is invalid and exits |
| Everyone shares one rate limit | the proxy is not in front of the API (needs `TRUST_PROXY=1`, already set in the compose file) |
| Port already in use | set `HTTP_PORT` / `HTTPS_PORT` in `.env` (for a domain with HTTPS they must stay 80 and 443) |

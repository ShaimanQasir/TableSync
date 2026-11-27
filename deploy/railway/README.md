# Public hackathon deployment on Railway

One Railway project contains four services: `web`, `api`, `Postgres`, and `Redis`.
The web and API services use this GitHub repository. PostgreSQL and Redis use Railway's database templates and private connection URLs.
Keep one API replica so Socket.IO rooms and application events share the same process.
Judges use the web service's public HTTPS address; no store network restriction applies to this demo.

## 1. Create the project and services

Sign in to [Railway](https://railway.com/) with GitHub and create an empty project. Add PostgreSQL and Redis databases.
Push the deployment files in this guide to GitHub before creating the application services.
Add this repository twice, naming the application services `api` and `web`. Keep both Root Directory settings at the repository root (`/`),
because each image also builds the shared contracts in `backend/packages/contracts`.
Pause automatic deploys until variables and service settings are configured.

| Service | `RAILWAY_DOCKERFILE_PATH` variable | Port | Healthcheck path |
| --- | --- | --- | --- |
| api | `deploy/railway/api.Dockerfile` | `3001` | `/health/ready` |
| web | `frontend/Dockerfile` | `3000` | `/login` |

Generate a public domain for each application service, targeting its port. Railway provides HTTPS.
Do not add public database TCP proxies; the API uses the database services' private URLs.
Use the same region for all four services. Keep application service sleeping disabled while judges are evaluating live updates.

## 2. API service variables

Set these on `api`, replacing the example web address with the actual generated web domain:

```dotenv
NODE_ENV=production
PORT=3001
TRUST_PROXY=1
COOKIE_SECURE=true
DATABASE_URL=${{Postgres.DATABASE_URL}}
REDIS_URL=${{Redis.REDIS_URL}}
PUBLIC_WEB_URL=https://YOUR-WEB-DOMAIN.up.railway.app
CORS_ORIGINS=https://YOUR-WEB-DOMAIN.up.railway.app
MAIL_TRANSPORT=log
```

Reference syntax uses the exact database service names; adjust `Postgres` or `Redis` if yours differ.
Set `JWT_ACCESS_SECRET`, `JWT_GUEST_SECRET`, and `REFRESH_TOKEN_PEPPER` to three different, independently generated secrets of at least 32 characters.
Keep secrets in Railway service variables. To generate one value in PowerShell, run this three separate times:

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$rng.Dispose()
[System.BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
```

Set the API **Pre-deploy Command** to:

```sh
npx prisma migrate deploy && npx tsx prisma/bootstrap.ts
```

Leave the start command unset: the Dockerfile runs `node dist/main.js`.
The Railway API image deliberately retains migration and seed tools so the pre-deploy command needs no runtime package downloads.
Migrations and bootstrap run against Railway PostgreSQL before the new API starts.
Do not put database credentials in build arguments: the placeholder URL used during image compilation only generates Prisma's client.

## 3. Web service variables

```dotenv
PORT=3000
HOSTNAME=0.0.0.0
API_ORIGIN=https://YOUR-API-DOMAIN.up.railway.app
NEXT_PUBLIC_SOCKET_URL=https://YOUR-API-DOMAIN.up.railway.app
```

Both URL variables use the API origin without `/v1`, `/socket.io`, or a trailing slash.
Railway passes these Docker build arguments when building the web image. Redeploy the web service whenever either address changes.
Leave `NEXT_PUBLIC_API_BASE_URL` unset: browsers use `/v1` on the web origin and Next.js forwards HTTP requests to the API.
This keeps staff refresh cookies on the same origin as the web app. Socket.IO connects directly to the public API domain;
`CORS_ORIGINS` must therefore include the exact web origin.
Leave the start command unset: the Dockerfile starts the standalone Next.js server.

Deploy `api` first and check `/health/ready`, then deploy `web`.

## 4. Load the hackathon demo once

Install the Railway CLI, run `railway login`, and `railway link` from this repository to select the project and environment.
Open a shell inside the deployed API:

```sh
railway ssh --service api
```

At that remote Linux shell, run:

```sh
NODE_ENV=development npx tsx prisma/seed.ts
```

The command-level environment override applies only to the sample-data job; the API remains in production mode.
Only run this against the separate hackathon demo database. The seed creates sample restaurants, tables, dishes, photos and accounts,
and resets demo account passwords when rerun. Keep it out of the automatic pre-deploy command.
No bootstrap owner variables are required when using these demo accounts.

Share these links using your web domain:

| Purpose | Path |
| --- | --- |
| Landing page | `/` |
| Guest demo, table T1 | `/r/demo-cafe/t/DEMO-CLIFTON-T1` |
| Staff sign-in | `/login` |

Demo accounts: `owner@democafe.test`, `waiter@democafe.test`, and `kitchen@democafe.test`; sample password `Passw0rd!2026`.
These published credentials are for the disposable demo only. The extras catalog includes water prices and free table essentials.
With `MAIL_TRANSPORT=log`, receipt emails are logged rather than delivered. Photos and QR images use PostgreSQL unless Cloudinary is configured.

## 5. Verify before sharing

- API `/health/ready` reports both database and Redis up.
- A phone on mobile data can open the web link and join demo table T1.
- A joined guest can open `/guest/play` directly and refresh; Menu Quiz appears when games are enabled, otherwise the page explains that games are switched off.
- Staff can sign in, reload, and stay signed in.
- A water or free-utensil request appears on the waiter board without a reload; claim and delivery update the guest screen.
- A paid extra appears on the bill with the advertised price; free items stay free.
- Food orders reach the waiter and kitchen; split billing and payment confirmation work.

Railway bills the four services' resource usage. Check your account's current trial credits and usage before the judging period;
do not assume this stack is permanently free. Keep demo data separate from any future real store database.

Official references: [Dockerfiles](https://docs.railway.com/builds/dockerfiles),
[pre-deploy commands](https://docs.railway.com/deployments/pre-deploy-command),
[reference variables](https://docs.railway.com/variables/reference),
[healthchecks](https://docs.railway.com/deployments/healthchecks),
[domains](https://docs.railway.com/networking/domains/working-with-domains).

# TableSync frontend

The web app for guests (phone, after scanning a table's QR code) and staff (waiters, kitchen, managers, owners). Built with Next.js 16 (App Router), React 19,
Tailwind CSS 4 and shadcn/ui. It talks to the backend only over HTTP and Socket.IO and shares one small package with it, `@tablesync/contracts`
(request schemas, enums, error codes, socket event names).

## Run it

With Docker (everything, one command): `bash deploy/up.sh` from the repository root, see [../deploy/README.md](../deploy/README.md). For development:

```bash
# 1. backend (in ../backend): infrastructure, demo data, API on :3001
npm run infra:up && npm run db:migrate && npm run db:seed && npm run build && npm run start

# 2. this app (in frontend/)
npm install          # first time; also needs `npm run build:packages` once in ../backend
npm run dev          # http://localhost:3000
```

| Try | Where |
|-----|-------|
| Guest experience (table T1: the link opens its menu straight away) | `http://localhost:3000/r/demo-cafe/t/DEMO-CLIFTON-T1` |
| Staff app (demo accounts `owner`, `manager`, `waiter`, `kitchen` @democafe.test, password `Passw0rd!2026`) | `http://localhost:3000/login` |

Settings are optional (`.env.local`): `API_ORIGIN` (backend for the `/v1` rewrite, default `http://localhost:3001`), `NEXT_PUBLIC_API_BASE_URL` (default `/v1`),
`NEXT_PUBLIC_SOCKET_URL` (default `http://localhost:3001`; empty = the page's own origin, which the Docker build uses). The browser calls its own origin and Next.js forwards `/v1/*` to the backend, so the httpOnly refresh cookie is first-party.

## Folder structure

```
src/
  api/                  the ONLY code that talks to the backend; no React, no Next.js (reusable by the mobile app)
    core/                 http client (envelope, errors, token renewal), in-flight request guard
    endpoints/            one file per area: auth, public, guest, staff (floor/orders/kitchen/calls/billing), admin, catalog (menu management)
    types/                response shapes
    index.ts              the public surface: `import { guestApi, ApiError } from '@/api'`
  realtime/             Socket.IO connection (framework-free)
  stores/               Zustand stores: auth (staff), guest (table session), cart (+ order outbox)
  hooks/                TanStack Query hooks per area, cache keys, realtime-to-cache wiring, useAction
  config/               routes + role access (one map used by the proxy, sidebar and guards), env, marker cookies
  lib/                  formatting, toasts, query client, form error messages, app setup
  proxy.ts              Next.js proxy (middleware): redirects before a page renders
  components/
    ui/                   shadcn/ui primitives (button, dialog, sheet, sonner toaster, ...)
    shared/               reusable pieces used across screens (LoadingButton, QueryBoundary, ConfirmDialog, StatusBadge, Money, FormField, ...)
    layout/               staff shell, guest shell, route gates, user menu, branch switcher
    providers/            React Query, theme, toaster
  features/             screens, by audience: auth/, guest/ (menu, orders, bill, help), staff/ (floor, orders, kitchen, calls, menu, tables, reports, team)
  app/                  routes only; each page is a few lines that render a feature
e2e/                    Playwright browser tests against the real backend
```

## How it works

**Responses.** Every backend answer is `{ status, success, message, data }`. The client unwraps `data`, turns failures into one `ApiError` (HTTP status, the code from the
`X-Error-Code` header, field problems from `data`), and reports through two hooks the app wires up: the server's `message` becomes a shadcn **Sonner toast**
(success for changes, error for failures). A caller can opt out with `quiet`.

**One request at a time.** `api/core/in-flight.ts`: while a request is pending, the identical request (same method, URL, auth and body) is not sent again; the second caller waits for the
first one's response. The key is freed the moment the response arrives. On top of that, `LoadingButton` disables itself while its action is pending. A concurrent staff-token renewal is shared the same way.

**Auth and navigation.**
- Staff: access token in memory only; the httpOnly `ts_refresh` cookie renews it (after a reload, and silently when it expires). Sign-in state is mirrored into a marker cookie (`ts_staff` = active role).
- Guest: the 12-hour guest token, device id and table live in Zustand with `persist` (localStorage); marker cookie `ts_guest`.
- `proxy.ts` reads the marker cookies and redirects early: signed-out visitors to `/login?next=...`, signed-in staff away from `/login`, a role away from pages it may not open
  (kitchen: kitchen and menu only; waiter: floor, orders, calls, kitchen, menu; manager and owner: everything), guests without a table to the home page.
  The cookies are hints, not security: the backend authorises every call. `StaffGate` and `GuestGate` repeat the checks on the client (session restore after reload, expiry).
- A second layer in the UI: the sidebar only lists pages the role may open (same map in `config/routes.ts`).

**Safe ordering.** The cart is persisted. *Send* moves it into an **order outbox** (`stores/cart-store.ts`), delivered by `hooks/use-order-outbox.ts`: each order keeps
one `clientUuid` for good, so however often it is resent (a dropped answer, a reload, two tabs) the server creates it once. Each line carries the price the guest
saw; if it changed meanwhile the server refuses with `PRICE_CHANGED` and the dishes come back to the cart showing old and new price. A dish sold out
meanwhile comes back marked and must be removed before sending. Payments use one `Idempotency-Key` per attempt and are never queued.

**Allergen safety.** The guest's allergies come from the table session. The menu marks each dish safe, adjustable (the offending ingredient is removable and is pre-selected for removal) or
unsafe (cannot be ordered); `features/guest/dish-safety.ts` mirrors the server's rule for display, and the server checks again on every order.

**Tables and QR codes.** Managers add, edit and remove areas and tables on *Tables & QR*. Each table is drawn from above (`components/shared/table-model`)
with a numbered chair per seat (5 by default). Pressing a table plays the QR reveal (`features/staff/tables/qr-reveal.tsx`): the card grows out of the middle of
the table and the code unfolds from its centre (a plain fade for people who prefer reduced motion). The picture is stored by the backend (Cloudinary or database) and can be
downloaded, printed or copied; managers can replace a code. On the floor, pressing a table manages it and the small code button shows its QR code.

**Menu management.** On *Menu*, managers and owners get the editor (`features/staff/menu/`): categories (add, rename in each of the restaurant's languages, reorder, remove
once empty) with a card per dish showing its photo, price (press it, type, Enter), sold-out switch, order and removal. The dish editor holds the photo, names and descriptions,
price, category, kitchen station, timings, spice, the ingredients with amounts (new ingredients can be created on the spot with their allergens and diets) and the recipe steps.
*Ingredients* and *Kitchen stations* are the other two tabs; anything still used by a dish cannot be removed. Photos are shrunk in the browser (`lib/image.ts`) before upload.
A dish saved from an out-of-date screen is refused instead of overwriting someone else's change. Waiters and cooks see the sold-out board only. Guests' menus update live.

**Scan to order.** Opening a table's address (by phone camera or the in-app scanner) joins the table by itself and shows the menu: no name, no code. The phone remembers
the guest's name and allergies and sends them every time; a new guest is asked about allergies on the menu, without blocking it. A phone that is still seated goes straight
back to its menu. One safeguard: if the visit has ended and the old page is only reloaded or reopened from history, it asks for one tap before seating the table again.
A branch can instead require the waiter's code (switch on *Tables & QR*); then the page shows that single field (`features/guest/entry/`).

**Scanning a table code.** `/scan` (linked from the home page, the table page and the guest header) opens the camera with an aiming frame, torch and camera switch
where the device has them, and **Scan from a photo** as a fallback (denied permission, no camera, or a plain-http address, where browsers do not allow a live camera).
Only TableSync table addresses are accepted, and only their path is used, so a code can never send a guest to another website
(`features/scanner/parse-table-code.ts`). A phone's own camera app works too, provided `PUBLIC_WEB_URL` is an address the phone can reach.

## Offline mode

The web app installs ("Add to Home screen", `app/manifest.ts`, icons drawn at build time) and keeps working without a connection once it has been opened online.

| Layer | What it does | Where |
|-------|--------------|-------|
| Service worker | Saves every screen's HTML and build files (network first for pages, cache first for hashed files and dish photos); never touches the API. Guest screens are saved when a guest sits down, staff screens at sign-in, so they open offline even if never visited. A screen never saved shows `/offline`, which reloads by itself when the connection returns. | `public/sw.js`, `lib/pwa.ts` |
| Saved data | The menu, the guest's visit (allergies, orders, bill) and the reference lists are saved on the device for 24 hours and shown at once on the next open. Staff data is never saved (shared devices). | `lib/query-client.ts` |
| Allergy safety | Works fully offline: the check runs on the phone, and it warns about the allergies of both the server's copy and the phone's own copy, so a warning can never be lost to an older copy. | `features/guest/menu/menu-view.tsx` |
| Order outbox | Orders sent offline wait on the phone (they survive closing the app) and are delivered by themselves when the connection returns, exactly once. An order that never left the phone can be taken back and changed. | `hooks/use-order-outbox.ts` |
| Everything else | Reads wait and show the last data; actions (call staff, pay, approve) fail at once with "You are offline" instead of firing later by themselves. A banner says when the device is offline and when it is back. | `api/core/http.ts`, `components/shared/connection-banner.tsx` |
| Staff sessions | A tablet that loses the connection stays signed in and resumes by itself, including when the server is down while the Wi-Fi is fine. | `hooks/use-staff-session.ts` |
| Updates | Each build versions the worker (`BUILD_ID`); a new version is offered with a *Refresh* button and never switches a page in the middle of an action. | `components/providers/app-updates.tsx` |

Limits, stated honestly: the first visit needs a connection; service workers need HTTPS (or `localhost`); an order reaches the kitchen only once the phone is back
online. The worker is used in production builds only (`next build`), never in `next dev`.

**Realtime.** One Socket.IO connection per signed-in role; each event invalidates the cached lists it affects (floor, orders, kitchen tickets, calls, bills), on every device. A 30-second refetch is the
safety net if the socket is down.

## Testing

```bash
npm run typecheck     # route types + tsc
npm run lint
npm test              # Vitest: request guard, API client (envelope, errors, renewal), cart store, allergen rules, role access
npm run build
npm run test:e2e      # Playwright (installed Chrome) against the production build and the real backend
npm run test:all      # all of the above
```

Set `E2E_BASE_URL` (for example `http://localhost:8088`) to run the same tests against a running Docker deployment started with `--demo` instead of local processes.

To test without disturbing running dev servers, start a second API on its own port, database and Redis index, then:

```bash
API_ORIGIN=http://localhost:3011 NEXT_PUBLIC_SOCKET_URL=http://localhost:3011 npm run build
npx next start -p 3100
E2E_BASE_URL=http://localhost:3100 E2E_API_URL=http://localhost:3011 npm run test:e2e   # E2E_API_URL: where the API itself listens
```

The second API needs `CORS_ORIGINS` to include `http://localhost:3100` (for the live updates).

The browser tests (`e2e/`) cover: sign-in, return-to page, wrong credentials, contract validation, role guards, session restore and sign-out; the duplicate-request guard
(a double tap sends one request) and the dropped-connection order retry; offline mode (menu, allergy filter and every guest screen without a connection, an order queued offline delivered exactly once, a price changed or a dish sold out meanwhile, taking a queued order back, a kitchen tablet surviving an outage); table management (add, seats, QR reveal, guest link, replace, waiter view, remove and re-add); menu management (category, dish with new station, ingredient, recipe and photo, price changes, ordering, live guest view, removal, waiter board); one end-to-end journey with three browsers on one table (guest joins with an allergy, orders, waiter approves, kitchen cooks with live
updates, call staff, split, pay by card, close the table); the scanner (a generated video acts as the camera: join by scanning, foreign codes refused, permission and http fallbacks); and every manager page. They need the backend running with the demo data, create their own throwaway table, and clean up.
Note that login is rate limited by the backend (5 a minute per account), so the tests sign in once per role per group.

## Conventions

- No API calls in components or pages: screens call hooks, hooks call `@/api`.
- Forms validate with the contracts schemas (`contractResolver`), so the rules are exactly the server's, with plain-language messages.
- Money is an integer in minor units; format it with `formatMoney`/`<Money>` only.
- Use the shared components before writing new markup; add new URLs and role rules to `config/routes.ts`.

# Frontend integration guide

Everything a web or mobile UI needs to talk to this backend. The backend lives in `backend/`; the UI lives in its own folder (`frontend/`) and never imports
backend source. The only code shared between them is the **contracts package**. The web app (`frontend/`, see its README) implements this guide: its `src/api` folder is a framework-free reference client.

## 1. Connection basics

| Item | Value |
|------|-------|
| REST base URL | `http://localhost:3001/v1` (health checks are at `/health/*`, unversioned) |
| Realtime | `http://localhost:3001/realtime` (Socket.IO namespace) |
| Format | JSON in and out; every response is `{ status, success, message, data }` (`ApiResponse<T>` in `@tablesync/contracts`); branch on `success`, show `message`, read `data`; the error code is the `X-Error-Code` header |
| CORS | The UI origin must be listed in `CORS_ORIGINS` (`backend/apps/api/.env`, default `http://localhost:3000`) |
| Auth header | `Authorization: Bearer <token>` |
| Client hint | `X-Client-Platform: web | mobile` on login and refresh |

During development, either allow the UI origin in `CORS_ORIGINS` or proxy `/api/*` to the backend from the UI dev server (recommended for the web app: it makes the
refresh-token cookie first-party). The backend itself needs no change for either.

## 2. Sharing the contracts (typed requests)

`backend/packages/contracts` holds the Zod schema of every request body and query, the enums (roles, call kinds, payment methods, moods, states), the stable error codes,
and the socket event and room names. Using it means the UI validates forms with the exact rules the server enforces.

```bash
# in backend/
npm run build:packages

# in frontend/package.json
"dependencies": { "@tablesync/contracts": "file:../backend/packages/contracts", "zod": "4.6.7" }
```

```ts
import { createCallBody, SOCKET_EVENTS, ERROR_CODES, type CallKind } from '@tablesync/contracts';
const body = createCallBody.parse({ kind: 'WATER' });          // same validation as the server
```

`packages/domain` (bill split, allergen safety, recommendation scoring) is framework-free and can be reused on the phone, for example to run the allergen filter offline:
`import { evaluateDish } from '@tablesync/domain'`. Build it with the same command.

## 3. Authentication flows

### Staff (waiter, kitchen, manager, owner)
1. `POST /auth/login { email, password }` with `X-Client-Platform: web` or `mobile`.
2. Response `{ user, accessToken, expiresInSec: 900 }`. **Mobile** also gets `refreshToken` in the body (store it in secure storage). **Web** gets it as an httpOnly cookie `ts_refresh`
   (path `/v1/auth`), so scripts never see it; send requests with `credentials: 'include'`.
3. Keep the access token in memory. About 1 minute before `expiresInSec` (or on any `401`), call `POST /auth/refresh` (empty body for web, `{ refreshToken }` for mobile). Every refresh returns a **new** refresh token; always store the newest.
4. `401 TOKEN_REUSED` means the old token was replayed: the whole session was revoked, so send the user to the login screen.
5. `GET /auth/me` returns the user and `memberships: [{ role, restaurant: { id, name, slug } }]`. Use it to decide which app (floor, kitchen, admin) to show and to learn the restaurant ids.
6. `POST /auth/logout` revokes the session (idempotent, `200` with `data: []`).

### Guest (no account)
1. The QR code opens `<PUBLIC_WEB_URL>/r/<restaurant-slug>/t/<qrToken>`.
2. `GET /public/tables/:qrToken` returns the table label, branch, restaurant and `sessionOpen`. Show "ask your waiter to open the table" when it is closed on a staff-opened branch.
3. `POST /public/sessions/join { qrToken, joinCode?, deviceUuid, displayName, allergens?, diets? }`. Generate `deviceUuid` once per phone and keep it in storage (it keeps the guest's seat on re-scan).
   When `branch.selfOpenSessions` is true (the default) join at once, with no input: `displayName` is optional. Ask for the 6-character `joinCode` only when it is false. Response contains the guest `token` (12 hours), the Wi-Fi card (`branch.wifi`) and ids.
4. Use that token as the bearer for every `/guest/*` call. After the table closes, `409 SESSION_CLOSED` is returned for writes; reads still work so the bill and receipt stay visible.
5. Send allergies and diets only when the guest changes them; omitting them keeps what is saved (so a re-scan never erases an allergy).

## 4. Screen to endpoint map

### Guest app
| Screen | Calls |
|--------|-------|
| Landing | `GET /public/tables/:qrToken`, `GET /reference` (allergen and diet labels by code) |
| Menu | `GET /public/menu/:slug?branchId&locale` (cache with the `ETag`; revalidate with `If-None-Match`) |
| Dish sheet | data is already in the menu response: ingredients, allergens, `avoidable`, `suitableDiets`, per-ingredient flags for offline filtering |
| Mood strip | `POST /guest/recommendations { mood?, budgetMinor?, spiceMax?, partySize?, limit? }` |
| Cart and submit | `POST /guest/orders { clientUuid, items: [{ dishId, quantity, note?, omissions[] }], note? }` |
| Order tracker | `GET /guest/orders?scope=mine|table`, live via sockets, `POST /guest/orders/:id/cancel` |
| Call staff | `POST /guest/calls { kind, note? }`, `GET /guest/calls` |
| Bill and split | `GET /guest/bills`, `PUT /guest/bills/:billId/shares { claims: [{ orderItemId, weight }] }` |
| Pay | `POST /guest/payments` with header `Idempotency-Key`, `POST /guest/receipts`, `POST /guest/reviews` |

### Kitchen display
`GET /branches/:branchId/kds[?stationId]` for the three lanes, `POST /order-items/:id/start|ready`, `GET /dishes/:id/preview?view=cook&quantity=n` for the recipe panel,
`PUT|DELETE /branches/:branchId/stockouts/:dishId` for 86. Subscribe to the station rooms for live tickets.

### Staff floor app
`GET /branches/:branchId/floor` (map + live status), `GET /branches/:branchId/orders` (approval inbox), `POST /orders/:id/approve|reject`, `GET /branches/:branchId/calls`,
`POST /calls/:id/claim|resolve`, `POST /tables/:tableId/sessions` (show the returned `joinCode` to the guests), `POST /sessions/:id/move|close`, `POST /sessions/:id/guests` and
`POST /guests/:id/orders` for guests without a phone, `POST /sessions/:id/bills`, `POST /bills/:id/lock`, `POST /payments/:id/confirm|fail`.

### Admin
Tenancy and staff (`/restaurants/:id`, `/members`, `/branches`), floor editor (`/areas`, `/tables`, `/tables/:id/qr`, `/branches/:id/qr-cards` for printing), menu
(`/stations`, `/categories`, `/ingredients`, `/dishes` with `If-Match` versions, `PUT /dishes/:id/recipe`, `/dishes/:id/preview`), `/reports/*`, `/audit`.
Every endpoint is documented with parameters and errors in [modules/](modules/).

## 5. Rules the UI must respect

* **Money** is an integer number of paisa; format with `Intl.NumberFormat` using the restaurant's `currencyCode` and `minorUnit`. Never send decimals.
* **Never send prices, statuses or guest ids**; the server computes them and rejects unknown fields with `400`.
* **Ids** are UUIDs, **times** are ISO 8601 UTC.
* **Lists** are cursor paginated: pass `nextCursor` back as `cursor` until it is `null`.
* **Languages**: pass `locale` to the menu; unsupported ones fall back to the default and the response states which was used. Labels for allergens and diets come from your own translation files keyed by `code`.
  Urdu is right-to-left (`reference.locales[].isRtl`).
* **Responses**: unwrap `data` on success; on failure branch on the `X-Error-Code` header, not on the message. Validation problems arrive as `data: [{ path, message }]` with paths such as `body.items.0.quantity`; show them next to the matching field. Pagination, `nextCursor` and every payload shown in the module docs live inside `data`.
* **Rate limits**: a `429` carries `Retry-After` (seconds). Back off; do not retry in a loop. Limits are listed in [platform.md](platform.md#5-rate-limiting-redis-custom).

## 6. Offline and flaky networks

The API is built for retries:

* **Orders**: create `clientUuid = crypto.randomUUID()` when the guest taps "send" and store the order in a local outbox. Replay the same body until you get `201` or `200` (replay). A `200`
  with `Idempotent-Replayed: true` is success: the original order is returned and nothing is duplicated. Do not generate a new `clientUuid` on retry.
* **Payments**: do the same with the `Idempotency-Key` header (one UUID per payment attempt). A retry after a timeout returns the first result.
* Send `expectedUnitPriceMinor` with each order line; on `409 PRICE_CHANGED` show the new prices from `data[0].prices` and ask again.
* Treat `422 ITEM_UNAVAILABLE`-style answers as *final* (show which dishes to remove); treat `5xx`, `408` and network errors as *retry*.
* The menu includes everything needed to filter allergens locally (per-ingredient allergens, `isRemovable`), so the guest can still browse safely from a cached menu.
* Read operations stay available after a table closes, so the bill and receipt can be shown at the end.

## 7. Realtime in the UI

```ts
import { io } from 'socket.io-client';
import { SOCKET_EVENTS } from '@tablesync/contracts';
const socket = io(`${API}/realtime`, { auth: { token }, transports: ['websocket'] });
socket.on(SOCKET_EVENTS.KDS_ITEM_ADDED, ({ orderId, orderItemIds }) => refetchBoard());
```

* The server chooses your rooms; staff receive events for all their restaurants' branches, guests only for their table and their branch's menu.
* Events carry ids and a new state only. **Treat them as a signal to update or refetch**, and refetch the REST snapshot after every reconnect.
* Reconnect after logging in as a different user or after a role change: the server disconnects staff whose membership changed so they cannot keep receiving old rooms.
* Event and room names are exported by the contracts package; full table in [modules/realtime.md](modules/realtime.md).

## 8. Demo data for UI development

After `npm run db:seed` the backend has a complete demo restaurant (see [getting-started.md](getting-started.md#demo-accounts-password-for-all-passw0rd2026)): staff accounts for every role,
17 dishes with allergens in English and Urdu, 11 tables with QR tokens such as `DEMO-CLIFTON-T4`, a counter branch that auto-approves, and a second restaurant for isolation tests.
A typical happy path to drive screens: log in as the waiter, `POST /tables/:id/sessions`, join as a guest with the returned code, order, approve, cook, bill, pay.

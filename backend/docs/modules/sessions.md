# Sessions (opening tables and guests joining)

A **table session** is one party's sitting at a table, from being seated until closing. Guests join by scanning the table's QR code; there is no account.
At most one session can be open per table (database rule). Branches choose how a session starts: the **first guest scan opens it** (`selfOpenSessions`, the default:
scan to order, nothing to type), or **staff open it** and share a 6-character join code (`selfOpenSessions: false`).

**Tables** `table_sessions`, `guests`, `guest_allergens`, `guest_diets` &nbsp;|&nbsp; **Code** `modules/sessions/`

## Endpoints

| Method | Path | Auth | Rate | Purpose |
|--------|------|------|------|---------|
| GET | `/v1/public/tables/:qrToken` | public | `publicRead` | What a scanned QR code points at |
| POST | `/v1/public/sessions/join` | public | `guestJoin` | Join (or start) a session, get a guest token |
| POST | `/v1/tables/:tableId/sessions` | OWNER, MANAGER, WAITER | default | Open a table, receive the join code (`201`) |
| GET | `/v1/sessions/:sessionId` | OWNER, MANAGER, WAITER | default | Session with guests and their allergy profiles |
| POST | `/v1/sessions/:sessionId/close` | OWNER, MANAGER, WAITER | default | Close the table (`200`, `data: []`) |
| POST | `/v1/sessions/:sessionId/move` | OWNER, MANAGER, WAITER | default | Move the party to another table (`200`, `data: []`) |
| POST | `/v1/sessions/:sessionId/guests` | OWNER, MANAGER, WAITER | default | Add a guest without a phone (`201`) |
| GET | `/v1/guest/session` | guest (works after close) | default | The guest's session, table, Wi-Fi |
| PUT | `/v1/guest/preferences` | guest (open session) | default | Replace allergies and diets, optionally the name |

### GET /v1/public/tables/:qrToken
Path: `qrToken` = 8 to 64 characters of `A-Za-z0-9_-`. `200`:
`{ table: { id, label }, branch: { id, name, selfOpenSessions }, restaurant: { id, slug, name, defaultLocaleCode, currencyCode }, sessionOpen: boolean }`.
It never reveals the join code or any guest. Unknown, rotated or archived table: `404`.

### POST /v1/public/sessions/join
Body (strict):

| Field | Type | Rules |
|-------|------|-------|
| `qrToken` | string | as above |
| `joinCode` | string, optional | exactly 6 of `A-Z0-9`; required unless the branch is self-open |
| `deviceUuid` | uuid | identifies the phone; the same device always maps to the same guest |
| `displayName` | string optional | trimmed, 1..40; omitted: a new guest is named after the seat (`Guest 2`), a returning one keeps the saved name |
| `allergens` | string[] optional | up to 15 unique reference codes (`PEANUT`, `MILK`, ...); **omit to keep what is saved** |
| `diets` | string[] optional | up to 15 unique codes (`VEGETARIAN`, `VEGAN`, `HALAL`) |

`200` response: `{ token, guest: { id, displayName, seatNo }, session: { id }, table: { id, label }, branch: { id, name, wifi: { ssid, password } | null }, restaurant: {...} }`.
The token is a 12-hour guest JWT bound to the guest and the session.

Behaviour:
* No open session and the branch is staff-opened: `409 TABLE_NOT_SEATED` ("ask a waiter").
* No open session and the branch is self-open: the session is created by this scan.
* Open session, staff-opened branch: missing or wrong code is `403 JOIN_CODE_INVALID` (constant-time comparison).
* Same `deviceUuid` again: the same guest, keeps its seat; **name, allergies and diets are replaced only if sent**. A returning guest therefore can never lose
  a saved allergy by re-scanning.
* Seat numbers are 1, 2, 3, ... assigned under a per-table advisory lock: six guests scanning an empty self-open table at once get six unique seats and share one session.
* Unknown allergen or diet code: `422 UNKNOWN_REFERENCE`. Duplicates in the list: `400`.

### POST /v1/tables/:tableId/sessions
No body. `201`: `{ id, tableId, tableLabel, joinCode, openedAt }`. `409 SESSION_ALREADY_OPEN` if the table is occupied (six simultaneous attempts: one `201`, five `409`).
Archived or foreign table: `404`. Audited as `session.open`.

### GET /v1/sessions/:sessionId
`{ id, joinCode, openedAt, closedAt, table: { id, label }, guests: [{ id, displayName, seatNo, allergens: [...], diets: [...] }], bills: [{ id, lockedAt }] }`. `bills` lists the session's bills oldest first, so a waiter's screen can find the current bill without remembering its id.

### POST /v1/sessions/:sessionId/close
`200`, `data: []`. Under a row lock on the session: `409 SESSION_CLOSED` if already closed; `409 CONFLICT` while any payment is pending confirmation (confirm or reject it first);
all open calls are resolved and the table becomes `FREE`. After closing, guests get `409 SESSION_CLOSED` on writes but can still read their session, orders and bills.
Audited as `session.close`.

### POST /v1/sessions/:sessionId/move
Body `{ "tableId": uuid }`. The target must be an active table of the **same branch** (`422 UNKNOWN_REFERENCE` otherwise) with no open session (`409 SESSION_ALREADY_OPEN`).
Orders, bills and guests move with the party. Both tables publish a status change. Audited as `session.move`.

### POST /v1/sessions/:sessionId/guests
Body: `displayName` (1..40), optional `allergens`, `diets`. Creates a guest with a random device id and the next seat, so staff can then order for them
(`POST /v1/guests/:guestId/orders`, see [ordering.md](ordering.md)).

### GET /v1/guest/session
`{ guest: { id, displayName, seatNo, allergens, diets }, session: { id, open }, table, branch: { id, name, wifi }, restaurant }` (lists sorted, so output is deterministic).

### PUT /v1/guest/preferences
Body `{ "allergens": [...], "diets": [...] }` (both required here, may be empty). Replaces both lists. `422` for unknown codes. `409 SESSION_CLOSED` after close.

## Events
`table.status_changed` on open, close and move.

## Tested by
`03_floor_sessions.sh` (109 checks overall): join-code rules, rejoin keeping allergies, six simultaneous scans, concurrent opens, move, walk-ins, closing rules.

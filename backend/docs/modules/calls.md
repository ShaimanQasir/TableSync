# Calls (call staff)

One tap on the phone alerts the floor: water, cutlery, assistance, the bill, or something else. A waiter claims the call so two people do not rush the same table, then resolves it.

**Tables** `staff_calls` (state derived from `claimed_at`, `resolved_at`) &nbsp;|&nbsp; **Code** `modules/calls/`

## Endpoints

| Method | Path | Auth | Rate | Purpose |
|--------|------|------|------|---------|
| POST | `/v1/guest/calls` | guest (open session) | `call` 6/min | Ask for staff (`201` new, `200` already open) |
| GET | `/v1/guest/calls` | guest | default | The guest's last 20 calls |
| GET | `/v1/branches/:branchId/calls?state=open|all&limit&cursor` | OWNER, MANAGER, WAITER | default | Staff inbox |
| POST | `/v1/calls/:callId/claim` | OWNER, MANAGER, WAITER | default | Take the call |
| POST | `/v1/calls/:callId/resolve` | OWNER, MANAGER, WAITER | default | Mark it done |

### POST /v1/guest/calls
Body (strict): `{ "kind": "WATER|ASSISTANCE|CUTLERY|BILL|OTHER", "note"?: string 1..300 }` (empty note is `400`).
If the guest already has an **open** call of the same kind, that call is returned with `200` and nothing is created, so a nervous guest tapping repeatedly produces one alert.
Beyond that the Redis policy allows 6 calls per minute per guest (`429` with `Retry-After`).

Call object: `{ id, kind, note, createdAt, claimedAt, resolvedAt, claimedBy: { id, fullName } | null }`.

### GET /v1/branches/:branchId/calls
`{ items: [ call + { guest: { displayName, seatNo }, tableLabel } ], nextCursor }`. `state=open` (default) shows unresolved calls; `all` includes history. Newest first, keyset pagination.

### POST /v1/calls/:callId/claim
Atomic: `UPDATE ... WHERE claimed_at IS NULL AND resolved_at IS NULL`. Two waiters claiming at once: one `200`, one `409 CALL_ALREADY_CLAIMED`. Claiming a resolved call: `409 ILLEGAL_TRANSITION`. Returns the call.

### POST /v1/calls/:callId/resolve
Second resolve is `409 ILLEGAL_TRANSITION`. A call can be resolved without being claimed. Closing the table resolves every open call automatically.

## Effects on the floor map
An open `BILL` call turns the table `BILL_REQUESTED`; any other open call turns it `NEEDS_HELP` (see precedence in [floor.md](floor.md)). Both publish `table.status_changed`.

## Events (after commit)
`call.created`, `call.updated` to the branch floor room and the table session room.

## Tested by
`05_ordering_kitchen_calls.sh` section "Calling staff" and "Spam protection": collapsing duplicates, claim race (200/409), resolve rules, floor status, throttling.

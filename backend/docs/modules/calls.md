# Calls (call staff)

The guest's **Requests** tab sends water, extra utensils and custom requests directly to the separate **Service requests** waiter board. Requests include quantity and optional details. Waiters see the oldest open requests first, elapsed wait time, and a live notification when a new request arrives. They claim a request, then mark it delivered. Assistance and bill calls remain available too.

`GET /v1/guest/service-items` returns the visual extras catalog: `{ currencyCode, items: [{ key, name, description, category, kind, imagePath, unitPriceMinor }] }`. It includes mineral water (500 ml and 1.5 l), sparkling water, tissues, spoon, fork, knife, glass and plate. Table essentials are free. Starter water prices are configured server-side in `service-catalog.ts` (PKR 150/250/250; USD 2/3.50/3). Images are bundled with the web app.

Catalog requests send `{ itemKey, expectedUnitPriceMinor, quantity?, note? }`. The server validates the displayed price and snapshots the item's name and unit price. A stale price is `409 PRICE_CHANGED`; catalog prices cannot be overridden on delivery, including free items. An omitted delivery price uses the quoted amount. Different items of the same kind (such as spoon and fork) remain separate requests. Unlisted custom requests retain the staff-entered pricing flow below.

Water, cutlery and custom items can carry a unit price entered by staff on delivery; zero means complimentary. Charges never create food orders or kitchen tickets. A delivered charge joins the current unlocked bill, or waits for staff to open the next bill. Locked bills stay unchanged. The final bill and receipt show a separate service-request section; charges, service and tax are allocated to the requesting guest without changing other guests' food shares. Delivery and billing use session and bill locks so concurrent deliveries cannot charge the same request twice. Closing a table with delivered, unbilled extras is refused.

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
Body (strict): `{ "kind": "WATER|ASSISTANCE|CUTLERY|BILL|OTHER", "note"?: string 1..300, "quantity"?: integer 1..100 }`. Quantity defaults to 1; only water, cutlery and other items can exceed 1. OTHER requires a note describing the item. Guests cannot submit prices.
If the guest already has an **open** call of the same kind, that call is returned with `200` and nothing is created, so a nervous guest tapping repeatedly produces one alert.
Beyond that the Redis policy allows 6 calls per minute per guest (`429` with `Retry-After`).

Call object: `{ id, kind, note, quantity, unitPriceMinor, billId, createdAt, claimedAt, resolvedAt, claimedBy: { id, fullName } | null }`. `unitPriceMinor` is null until staff deliver an item; zero means complimentary. Guest history includes all open requests and the last 20 resolved requests. Duplicate custom requests match both kind and note.

### GET /v1/branches/:branchId/calls
`{ items: [ call + { guest: { displayName, seatNo }, tableLabel } ], nextCursor }`. `state=open` (default) shows unresolved calls; `all` includes history. Newest first, keyset pagination.

### POST /v1/calls/:callId/claim
Atomic: `UPDATE ... WHERE claimed_at IS NULL AND resolved_at IS NULL`. Two waiters claiming at once: one `200`, one `409 CALL_ALREADY_CLAIMED`. Claiming a resolved call: `409 ILLEGAL_TRANSITION`. Returns the call.

### POST /v1/calls/:callId/resolve
Body (strict, optional): `{ "unitPriceMinor"?: integer 0..1000000000 }`, default 0. The quantity times unit price must not exceed 1,000,000,000 minor units. Positive prices are only allowed for WATER, CUTLERY and OTHER. A second resolve is `409 ILLEGAL_TRANSITION`. A call can be resolved without being claimed. Closing the table resolves remaining open calls without charging for undelivered items. Delivery records the acting staff member and charge in the audit log.

## Effects on the floor map
An open `BILL` call turns the table `BILL_REQUESTED`; any other open call turns it `NEEDS_HELP` (see precedence in [floor.md](floor.md)). Both publish `table.status_changed`.

## Events (after commit)
`call.created`, `call.updated` to the branch floor room and the table session room.

## Tested by
`05_ordering_kitchen_calls.sh` section "Calling staff" and "Spam protection": collapsing duplicates, claim race (200/409), resolve rules, floor status, throttling.

`scripts/service-requests.test.cjs`: isolated live API and bill calculation regression tests, including paid and complimentary extras, bill-only requests without food, guest isolation, duplicate delivery, locked bills, receipts, and payments. From the repository root in PowerShell: `Get-Content -Raw backend/scripts/service-requests.test.cjs | docker compose exec -T api node`.

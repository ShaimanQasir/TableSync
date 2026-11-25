# Kitchen (display board and cooking states)

The kitchen display (KDS) reads one flat SQL view and moves items through `QUEUED -> COOKING -> READY -> SERVED`. State is derived from three timestamps on
`order_items`, so it cannot disagree with them, and a database CHECK keeps the timestamps in order even if the API were bypassed.

**Tables/Views** `order_items`, `v_kds_open_items` &nbsp;|&nbsp; **Code** `modules/kitchen/`

## Endpoints

| Method | Path | Roles | Purpose |
|--------|------|-------|---------|
| GET | `/v1/branches/:branchId/kds?stationId=<uuid>` | any staff | The board |
| POST | `/v1/order-items/:itemId/start` | OWNER, MANAGER, KITCHEN | QUEUED to COOKING |
| POST | `/v1/order-items/:itemId/ready` | OWNER, MANAGER, KITCHEN | COOKING to READY |
| POST | `/v1/order-items/:itemId/served` | any staff | READY to SERVED (waiters carry food out) |

### GET /v1/branches/:branchId/kds
Optional `stationId` (uuid) filters one station; any other query parameter is `400`.

```json
{ "queued": [ Ticket ], "cooking": [ Ticket ], "ready": [ Ticket ] }

Ticket = { "id": "item uuid", "orderId", "dishId", "stationId", "dishName": "Seekh Kabab", "quantity": 1,
           "note": "well done", "orderNote": null, "tableLabel": "T4", "guestName": "Ayesha",
           "state": "QUEUED", "submittedAt", "startedAt": null, "readyAt": null,
           "waitingSeconds": 95, "targetSeconds": 720, "overdue": false,
           "omitted": ["Onion"], "guestAllergens": ["PEANUT"],
           "allergyAlert": false, "conflicts": { "allergens": [], "diets": [] } }
```

* Only **approved** items of **open** sessions appear; rejected, cancelled, voided, served and closed-table items never do. Oldest order first.
* `overdue` is true when the wait exceeds the dish's prep target. `waitingSeconds` is measured from order submission.
* `allergyAlert` is true when the dish, after the guest's omissions, still contains an allergen or breaks a diet of **that guest**; `conflicts` names them. `guestAllergens` is always shown so cooks can prevent cross-contact.
* `omitted` lists ingredient names in the restaurant's default language.
* Statement count is constant (about 16), independent of the number of tickets.

### POST .../start | ready | served
No body. `200` returns `{ "id": "<item uuid>", "state": "COOKING|READY|SERVED" }`.

Rules (all enforced under a row lock on the item, then re-read):
* The order must be **approved and not cancelled** (`409 ILLEGAL_TRANSITION`).
* Legal moves only: `start` from QUEUED, `ready` from COOKING, `served` from READY. Anything else is `409 ILLEGAL_TRANSITION` with a message naming the current state.
* Five kitchen screens tapping *start* together: exactly one `200`, four `409`.
* A guest cancelling while the kitchen taps *start*: exactly one wins (both lock the item rows).
* Wrong role (for example a waiter calling *start*): `403`. Another restaurant's item: `404`.

## Events (after commit)
`item.state_changed` to the table session room and the branch floor room, `kds.item_state_changed` to the item's station room, and `table.status_changed`
(`ORDERED` while cooking, `FOOD_READY` when ready, back to `SEATED` when everything is served).

## Database safety net
`ck_item_times` rejects `ready_at` without `started_at`, `served_at` without `ready_at`, and times going backwards; `ck_item_values` limits quantity to 1..50. Tested by running the
invalid `UPDATE` directly in PostgreSQL.

## Tested by
`05_ordering_kitchen_calls.sh` sections "Kitchen display", "Kitchen transitions", the CHECK-constraint section, "Cancel versus start".

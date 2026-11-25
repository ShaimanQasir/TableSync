# Billing (bills, splitting, payments, receipts)

Staff open a bill for everything approved at the table, guests **claim** what they ate and pay their own fair share (cash, bank transfer, or card/wallet in a sandbox),
staff confirm cash, and a receipt is emailed. Money is integer paisa throughout, and every number comes from the pure, property-tested functions in `packages/domain`.

**Tables** `bills`, `bill_items`, `bill_item_shares`, `payments`, `receipt_deliveries` &nbsp;|&nbsp; **Code** `modules/billing/`

## Lifecycle

```
OPEN (staff opened, guests claim items) --lock--> LOCKED (frozen, guests pay) --confirmed payments cover the total--> PAID
```
Items added or served later go on a **second** bill (an item is on at most one bill). Only one **open** bill per session can exist.

## Endpoints

| Method | Path | Auth | Rate | Purpose |
|--------|------|------|------|---------|
| POST | `/v1/sessions/:sessionId/bills` | OWNER, MANAGER, WAITER | default | Open a bill (`201`) |
| GET | `/v1/bills/:billId` | OWNER, MANAGER, WAITER | default | Bill with every guest's share and payment state |
| POST | `/v1/bills/:billId/lock` | OWNER, MANAGER, WAITER | default | Freeze lines and claims |
| POST | `/v1/payments/:paymentId/confirm` | OWNER, MANAGER, WAITER | default | Cash or transfer arrived |
| POST | `/v1/payments/:paymentId/fail` | OWNER, MANAGER, WAITER | default | Reject a pending payment |
| GET | `/v1/guest/bills` | guest (works after close) | default | All bills of the table, plus `mine` |
| PUT | `/v1/guest/bills/:billId/shares` | guest (open session) | default | Replace my claims (bill must be unlocked) |
| POST | `/v1/guest/payments` | guest (open session) | `payment` 10/min | Pay my share |
| POST | `/v1/guest/receipts` | guest | `receipt` 5 per 5 min | Email me the receipt (`202`) |

## Bill view

```json
{ "id", "sessionId", "status": "OPEN|LOCKED|PAID", "taxRateBp": 1600, "serviceChargeBp": 500, "createdAt", "lockedAt",
  "lines": [ { "orderItemId", "dishId", "dishName", "quantity", "unitPriceMinor", "lineMinor", "orderedBy": "guestId",
               "claims": [ { "guestId", "weight" } ] } ],
  "totals": { "subtotalMinor": 324000, "serviceMinor": 16200, "taxMinor": 54432, "totalMinor": 394632 },
  "guests": [ { "guestId", "displayName", "seatNo", "subtotalMinor", "serviceMinor", "taxMinor",
                "dueMinor", "paidMinor", "pendingMinor", "outstandingMinor" } ],
  "payments": [ { "id", "guestId", "method", "amountMinor", "tipMinor", "state": "PENDING|CONFIRMED|FAILED", "failureReason", "createdAt" } ],
  "paidMinor", "pendingMinor", "outstandingMinor", "tipsMinor" }
```
`GET /v1/guest/bills` returns `{ bills: [ bill + { mine: <my guests[] row> | null } ] }`.

### The arithmetic (identical on server and, later, on phones)
1. `subtotal` = sum of `quantity x unit price` of the bill's lines (prices are the snapshots taken when ordered).
2. `service` = subtotal x service rate; `tax` = (subtotal + service) x tax rate; each rounded **half up** to a whole paisa.
3. Each line is divided between its **claimants by weight**; a line nobody claimed is split equally between the **participants**
   (guests who ordered something on this bill, claimed something, or already paid; a guest who only sat down owes nothing).
4. Service and tax are spread **proportionally** to each guest's subtotal using the largest-remainder method, so guest totals always add up to the bill total **exactly**
   (property-tested). Worked example in the tests: 3 guests, a shared 4-naan plate: dues Rs 2009.70 + Rs 1327.62 + Rs 609.00 = Rs 3946.32.
5. A guest's `outstandingMinor` = due minus confirmed minus pending payments (failed ones never count). Tips are **not** part of the bill.

### POST /v1/sessions/:sessionId/bills
No body. Copies the branch's current tax and service rates onto the bill and attaches every approved, uncancelled, unvoided item not yet on a bill, in one transaction
that share-locks the session. `422 BILL_EMPTY` when nothing is billable (pending orders do not count). `409 BILL_ALREADY_OPEN` when an unlocked bill exists
(partial unique index). `409 SESSION_CLOSED`. Audited as `bill.open`.

### POST /v1/bills/:billId/lock
Row-locks the bill, then sets `locked_at`. `409 BILL_LOCKED` if already locked. Guests editing shares at that instant are ordered strictly before or after it. Audited as `bill.lock`.

### PUT /v1/guest/bills/:billId/shares
Body `{ "claims": [ { "orderItemId": uuid, "weight": integer 1..10 } ] }` (up to 200, each item once). **Replaces** this guest's claims on the bill, so
"equal split" is simply: claim nothing and let unclaimed lines split equally; "I pay for everyone" is claiming every line. Errors: `404` bill of another table, `409 BILL_LOCKED`,
`422 UNKNOWN_REFERENCE` for items not on this bill, `400` for weight 0 or duplicate items. Several guests edit simultaneously (shared row lock); only a lock excludes them.

### POST /v1/guest/payments
**Required header** `Idempotency-Key: <uuid>` (`400` if missing or malformed).

Body (strict):

| Field | Rules |
|-------|-------|
| `billId` | uuid of a bill of the guest's table |
| `method` | `CASH`, `BANK_TRANSFER`, `CARD`, `WALLET` |
| `amountMinor` | optional integer >= 1; **defaults to everything the guest still owes** |
| `tipMinor` | integer >= 0, default 0 |
| `cardToken` | required for `CARD` and `WALLET`, forbidden otherwise: `tok_success`, `tok_decline`, `tok_insufficient` (sandbox) |
| `reference` | required for `BANK_TRANSFER` (3..100 chars) |

Responses: `201` with the payment, or `200` + `Idempotent-Replayed: true` for a repeated key. Payment:
`{ id, billId, guestId, method, amountMinor, tipMinor, state, providerReference, failureReason, createdAt }`.

Behaviour:
* `CASH` and `BANK_TRANSFER` start `PENDING` until staff confirm. `CARD`/`WALLET` settle immediately in the sandbox: `tok_success` is `CONFIRMED`, the decline tokens are recorded as `FAILED`
  (`failureReason` `card_declined` / `insufficient_funds`, still `201` because the attempt was stored); an unknown token is `422 PAYMENT_METHOD_INVALID`.
* The amount is validated **before** the provider is called: more than owed, or nothing owed, is `422 AMOUNT_EXCEEDS_DUE` with `outstandingMinor`.
* The bill must be locked (`409 BILL_NOT_LOCKED`) and belong to the guest's table (`404`). The session must be open (`409 SESSION_CLOSED`).
* **Double-spend proof:** the bill row is locked for the whole decision and the outstanding amount recomputed under the lock. Five simultaneous payments of Rs 300 against Rs 609 due:
  exactly two succeed (`2 x 201`, `3 x 422`).
* The same key used by a different guest or bill is `409 CONFLICT`. Concurrent retries of one key all return the first payment.

### POST /v1/payments/:paymentId/confirm  and  /fail
Fail body `{ "reason": 3..200 }`. Conditional update: only an undecided payment can be decided, once (`409 PAYMENT_NOT_PENDING`). Confirming the last pending cash flips the bill to `PAID`.
A rejected cash payment becomes `FAILED` and the guest owes the amount again. Audited as `payment.confirm` / `payment.fail`. Closing the table is refused while any payment is pending.

### POST /v1/guest/receipts
Body `{ "billId": uuid, "email": valid address }`. Bill must belong to the table and be locked (`409 BILL_NOT_LOCKED`). Returns `202 { id, status: "QUEUED" | "SENT" }`.
The email is sent after the request commits (SMTP, or logged when `MAIL_TRANSPORT=log`) and the delivery row records `sent_at` or `failed_at`. Asking again for an address already
delivered does **not** send a second email; a failed delivery is retried. Content: lines, subtotal, service, tax, **TOTAL**, confirmed payments and tips.

## Events (after commit)
`bill.updated`, `payment.updated` (with `state`), `table.status_changed` (`PAYING` while a payment awaits confirmation, `BILL_REQUESTED` from a BILL call).

## Tested by
`06_billing_payments_receipts.sh` (109 checks): empty and pending bills, hand-calculated dues, concurrent claims, lock rules, payment validation matrix, idempotent replay and a 5-way replay storm,
declined then successful card, the double-spend race, staff confirmation, PAID derivation, real email received in Mailpit with the correct total, reviews.
Domain math: `packages/domain/src/bill.spec.ts` and `settlement.spec.ts` (property tests: shares always sum to the total).

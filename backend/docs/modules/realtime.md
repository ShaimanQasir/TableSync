# Realtime (Socket.IO)

Live updates for the kitchen display, floor map, staff alerts and the guest's order tracker. One namespace for web and mobile.

**Code** `modules/realtime/` (gateway, repository, CORS adapter) &nbsp;|&nbsp; contract in `packages/contracts/src/events.ts`

## Connecting

```js
import { io } from 'socket.io-client';
const socket = io('http://localhost:3001/realtime', { auth: { token: ACCESS_OR_GUEST_TOKEN }, transports: ['websocket'] });
socket.on('realtime.connected', ({ kind, rooms }) => { /* kind: 'staff' | 'guest' */ });
```

* The token goes in the handshake `auth.token`: a **staff access token** or a **guest token**. A missing, invalid, expired or forged token is **disconnected immediately**.
* The **server decides the rooms**; clients cannot subscribe to anything. On success the server emits `realtime.connected { kind, rooms }`.
* CORS uses the same `CORS_ORIGINS` allow-list as REST.

## Rooms

| Room | Members | Purpose |
|------|---------|---------|
| `branch:{branchId}:floor` | staff of the restaurant | orders to approve, calls, table status, payments, bills |
| `branch:{branchId}:station:{stationId}` | staff of the restaurant | kitchen tickets for that station |
| `branch:{branchId}:menu` | staff and every guest of the branch | menu and sold-out changes |
| `session:{sessionId}` | the guests of one table (and staff events about it) | order tracker, bill and payment updates |

A staff socket joins the floor, menu and every station room of **each branch of each restaurant it belongs to**; a guest socket joins only its session room and its branch menu room.
Another restaurant's rooms never overlap (tested).

## Events (server to client)

| Event | Rooms | Payload |
|-------|-------|---------|
| `order.submitted` | floor, session | `{ orderId, guestId, tableId, autoApproved }` |
| `order.decided` | floor, session | `{ orderId, decision: APPROVED|REJECTED|CANCELLED, reason? }` |
| `kds.item_added` | station | `{ orderId, orderItemIds[] }` (sent when an order is approved) |
| `kds.item_state_changed` | station | `{ orderItemId?, orderItemIds?, orderId, state }` (`COOKING`, `READY`, `SERVED`, `VOIDED`, `CANCELLED`) |
| `item.state_changed` | session, floor | `{ orderItemId, orderId, state }` |
| `call.created`, `call.updated` | floor, session | `{ callId, kind, tableId }` |
| `table.status_changed` | floor (+ session) | `{ tableId, status, sessionId }` |
| `bill.updated` | session, floor | `{ billId }` |
| `payment.updated` | session, floor | `{ billId, paymentId, state }` |
| `menu.updated`, `menu.stockout_changed` | branch menu | `{ restaurantId, branchId?, dishId?, soldOut? }` |

## Guarantees and how to use them

* **After commit only.** Events are queued with the database transaction and dropped if it rolls back: a refused order produces no `order.submitted` (tested).
* **Hints, not truth.** Payloads carry ids and the new state. After a reconnect (or any doubt) refetch the REST snapshot (`/v1/branches/:id/floor`, `/kds`, `/v1/guest/orders`, ...); a missed event can never leave a screen wrong for long.
* **Access changes disconnect sockets.** Rooms are chosen at connect time, so when a staff member's role changes or they are removed the server publishes `staff.access_changed` (after commit) and drops their sockets;
  the client reconnects and is placed in the rooms it is now entitled to (tested: a removed waiter is disconnected immediately). Branches or stations created later also appear after a reconnect.
* Delivery is in-process and single-instance for the MVP. To run several API instances add the Socket.IO Redis adapter (Redis is already part of the stack).

## Tested by
`scripts/curl/realtime.mjs` via `tests/08_realtime.sh` (26 checks): authentication and forged tokens, room isolation between tenants, the full order lifecycle, kitchen routing, a rolled-back request emitting nothing,
call and sold-out events, FREE after closing.

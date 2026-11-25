// Realtime checks for the Socket.IO gateway. Run by tests/08_realtime.sh (tokens come from the environment).
import { io } from 'socket.io-client';

const BASE = process.env.BASE ?? 'http://localhost:3001';
const { WAITER_TOKEN, KITCHEN_TOKEN, MANAGER_TOKEN, OTHER_TOKEN, RESTAURANT, CLIFTON, TABLE_AREA, DISH_KARAHI, DISH_LEMONADE } = process.env;
let passed = 0;
let failed = 0;
const check = (ok, label, detail = '') => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m ${label}`); } else { failed++; console.log(`  \x1b[31mFAIL\x1b[0m ${label}\n         ${detail}`); }
};
const section = (t) => console.log(`\n\x1b[1m${t}\x1b[0m`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const uuid = () => crypto.randomUUID();

let envelopeViolations = 0;

async function api(method, path, token, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  const wellFormed = json && json.status === res.status && json.success === res.status < 400 && typeof json.message === 'string' && !json.message.includes('\n') && 'data' in json;
  if (res.status !== 304 && !wellFormed) envelopeViolations++;
  return { status: res.status, body: json && 'data' in json ? json.data : json };
}

/** Connects a socket and records every event it receives. */
function connect(token) {
  const events = [];
  const socket = io(`${BASE}/realtime`, { auth: token ? { token } : {}, transports: ['websocket'], reconnection: false });
  socket.onAny((name, data) => events.push({ name, data }));
  const ready = new Promise((resolve) => {
    socket.once('realtime.connected', (info) => resolve(info));
    socket.once('disconnect', () => resolve(null));
    socket.once('connect_error', () => resolve(null));
  });
  return { socket, events, ready };
}
const waitFor = async (events, predicate, ms = 4000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { const hit = events.find(predicate); if (hit) return hit; await sleep(50); }
  return undefined;
};
const count = (events, name) => events.filter((e) => e.name === name).length;

// ───────── setup: a private table with one guest ─────────
const suffix = String(Math.floor(Math.random() * 1e9));
const table = await api('POST', `/v1/areas/${TABLE_AREA}/tables`, MANAGER_TOKEN, { label: `S${suffix}` });
const qr = (await api('GET', `/v1/tables/${table.body.id}/qr`, MANAGER_TOKEN)).body.qrToken;
const session = (await api('POST', `/v1/tables/${table.body.id}/sessions`, WAITER_TOKEN)).body;
const joined = (await api('POST', '/v1/public/sessions/join', null, { qrToken: qr, joinCode: session.joinCode, deviceUuid: uuid(), displayName: 'Sock' })).body;

section('Connecting');
const waiter = connect(WAITER_TOKEN), kitchen = connect(KITCHEN_TOKEN), guest = connect(joined.token), other = connect(OTHER_TOKEN);
const anonymous = connect(undefined), forged = connect('eyJhbGciOiJIUzI1NiJ9.e30.forged');
const [w, k, g, o, a, f] = await Promise.all([waiter.ready, kitchen.ready, guest.ready, other.ready, anonymous.ready, forged.ready]);
check(w?.kind === 'staff' && w.rooms.length > 0, 'staff socket authenticates and is placed in rooms', JSON.stringify(w));
check(g?.kind === 'guest' && g.rooms.length === 2, 'guest socket joins only its table room and its branch menu room', JSON.stringify(g));
check(a === null, 'a socket without a token is disconnected');
check(f === null, 'a forged token is disconnected');
check(w && o && !o.rooms.some((r) => w.rooms.includes(r)), 'another restaurant\'s rooms never overlap with ours');
check(w.rooms.some((r) => r.includes(':station:')), 'staff are placed in kitchen station rooms');

section('An order flows through the rooms (after commit only)');
const order = await api('POST', '/v1/guest/orders', joined.token, { clientUuid: uuid(), items: [{ dishId: DISH_KARAHI, quantity: 1 }] });
const itemId = order.body.items[0].id;
check(!!(await waitFor(waiter.events, (e) => e.name === 'order.submitted' && e.data.orderId === order.body.id)), 'waiter receives order.submitted');
check(!!(await waitFor(guest.events, (e) => e.name === 'order.submitted')), 'the guest receives it too (session room)');
await sleep(300);
check(count(other.events, 'order.submitted') === 0, 'another restaurant receives nothing');
check(count(kitchen.events, 'kds.item_added') === 0, 'the kitchen hears nothing until staff approve');

await api('POST', `/v1/orders/${order.body.id}/approve`, WAITER_TOKEN);
const added = await waitFor(kitchen.events, (e) => e.name === 'kds.item_added');
check(!!added && added.data.orderItemIds.includes(itemId), 'kitchen receives kds.item_added with the item ids');
check(!!(await waitFor(guest.events, (e) => e.name === 'order.decided' && e.data.decision === 'APPROVED')), 'guest is told the order was approved');
check(!!(await waitFor(waiter.events, (e) => e.name === 'table.status_changed' && e.data.status === 'ORDERED')), 'floor map receives table.status_changed ORDERED');

await api('POST', `/v1/order-items/${itemId}/start`, KITCHEN_TOKEN);
check(!!(await waitFor(guest.events, (e) => e.name === 'item.state_changed' && e.data.state === 'COOKING')), 'guest tracker receives COOKING');
check(!!(await waitFor(kitchen.events, (e) => e.name === 'kds.item_state_changed' && e.data.state === 'COOKING')), 'kitchen screen receives the state change');
await api('POST', `/v1/order-items/${itemId}/ready`, KITCHEN_TOKEN);
check(!!(await waitFor(waiter.events, (e) => e.name === 'table.status_changed' && e.data.status === 'FOOD_READY')), 'floor map receives FOOD_READY');

section('A rolled-back request publishes nothing');
const before = count(waiter.events, 'order.submitted');
const bad = await api('POST', '/v1/guest/orders', joined.token, { clientUuid: uuid(), items: [{ dishId: uuid(), quantity: 1 }] });
await sleep(500);
check(bad.status === 422, 'an order for an unavailable dish is refused', `status ${bad.status}`);
check(count(waiter.events, 'order.submitted') === before, 'no order.submitted event was emitted for the failed order');

section('Calls and menu changes');
await api('POST', '/v1/guest/calls', joined.token, { kind: 'ASSISTANCE' });
check(!!(await waitFor(waiter.events, (e) => e.name === 'call.created' && e.data.kind === 'ASSISTANCE')), 'waiter receives call.created');
check(!!(await waitFor(waiter.events, (e) => e.name === 'table.status_changed' && e.data.status === 'NEEDS_HELP')), 'floor map shows NEEDS_HELP');
await api('PUT', `/v1/branches/${CLIFTON}/stockouts/${DISH_LEMONADE}`, WAITER_TOKEN);
check(!!(await waitFor(guest.events, (e) => e.name === 'menu.stockout_changed' && e.data.soldOut === true)), 'guests are told a dish is sold out');
check(!!(await waitFor(kitchen.events, (e) => e.name === 'menu.stockout_changed')), 'the kitchen is told as well');
await api('DELETE', `/v1/branches/${CLIFTON}/stockouts/${DISH_LEMONADE}`, WAITER_TOKEN);
check(count(other.events, 'menu.stockout_changed') === 0, 'another restaurant is not told');

section('Closing the table');
const calls = (await api('GET', `/v1/branches/${CLIFTON}/calls`, WAITER_TOKEN)).body.items;
for (const c of calls.filter((x) => x.tableLabel === `S${suffix}`)) await api('POST', `/v1/calls/${c.id}/resolve`, WAITER_TOKEN);
await api('POST', `/v1/sessions/${session.id}/close`, WAITER_TOKEN);
check(!!(await waitFor(waiter.events, (e) => e.name === 'table.status_changed' && e.data.status === 'FREE')), 'floor map receives FREE');
await api('DELETE', `/v1/tables/${table.body.id}`, MANAGER_TOKEN);

section('Losing access drops live sockets');
const exEmail = `ex-${suffix}@democafe.test`;
const exMember = await api('POST', `/v1/restaurants/${RESTAURANT}/members`, MANAGER_TOKEN, { email: exEmail, fullName: 'Ex Waiter', password: 'Sup3rSecret!pw', role: 'WAITER' });
const exLogin = await api('POST', '/v1/auth/login', null, { email: exEmail, password: 'Sup3rSecret!pw' });
const ex = connect(exLogin.body.accessToken);
const exInfo = await ex.ready;
check(exInfo?.kind === 'staff' && exInfo.rooms.length > 0, 'a newly added waiter is placed in the restaurant rooms');
const dropped = new Promise((resolve) => ex.socket.once('disconnect', () => resolve(true)));
await api('DELETE', `/v1/restaurants/${RESTAURANT}/members/${exMember.body.userId}`, MANAGER_TOKEN);
check(await Promise.race([dropped, sleep(3000).then(() => false)]), 'removing the member disconnects their live socket at once');
ex.socket.close();

[waiter, kitchen, guest, other, anonymous, forged].forEach((c) => c.socket.close());
check(envelopeViolations === 0, 'every REST response in this suite used the {status, success, message, data} envelope', `${envelopeViolations} violations`);
console.log(`\n\x1b[1mResult: ${passed} passed, ${failed} failed\x1b[0m`);
process.exit(failed === 0 ? 0 : 1);

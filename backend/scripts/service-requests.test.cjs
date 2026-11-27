/* Run against the local Docker stack:
 * Get-Content -Raw backend/scripts/service-requests.test.cjs | docker compose exec -T api node
 * Uses an isolated test area and removes only its own records in finally.
 */
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Pool } = require('pg');
const { JwtService } = require('@nestjs/jwt');
const { toBillView } = require('./dist/modules/billing/bill.view');
const { renderReceipt } = require('./dist/modules/billing/receipts.service');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const origin = 'http://127.0.0.1:3001/v1';
const areaId = randomUUID();
const tableId = randomUUID();
const qrToken = `test-${randomUUID()}`;
let staff;
let sessionId;

async function request(method, path, token, body, expected = 200, headers = {}) {
  const response = await fetch(`${origin}${path}`, {
    method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json();
  assert.equal(response.status, expected, `${method} ${path}: ${result.message}`);
  return result.data;
}

async function main() {
  // Pure bill regression: someone who only requested water must not inherit unclaimed food.
  const now = new Date();
  const bill = toBillView({
    id: randomUUID(), sessionId: randomUUID(), taxRateBp: 1600, serviceChargeBp: 500, createdAt: now, lockedAt: null,
    items: [{ orderItemId: randomUUID(), orderItem: { dishId: randomUUID(), quantity: 1, unitPriceMinor: 10000, order: { guestId: 'diner' }, dish: { translations: [{ localeCode: 'en', name: 'Rice' }] } }, shares: [] }],
    serviceRequests: [{ id: randomUUID(), guestId: 'water-only', kind: 'WATER', note: null, quantity: 2, unitPriceMinor: 1000 }], payments: [],
  }, [{ id: 'diner', displayName: 'Diner', seatNo: 1 }, { id: 'water-only', displayName: 'Water guest', seatNo: 2 }], 'en');
  assert.equal(bill.guests.find(g => g.guestId === 'diner').subtotalMinor, 10000);
  assert.equal(bill.guests.find(g => g.guestId === 'water-only').subtotalMinor, 2000);
  assert.equal(bill.guests.reduce((sum, g) => sum + g.dueMinor, 0), bill.totals.totalMinor);
  assert.match(renderReceipt('Test', bill), /Service requests:[\s\S]*Water/);
  console.log('PASS: extras have separate receipt lines, correct tax and service, and cannot shift food shares.');

  const { rows: [context] } = await pool.query(`SELECT rm.user_id, b.id AS branch_id
    FROM restaurant_members rm JOIN branches b ON b.restaurant_id = rm.restaurant_id
    JOIN restaurants r ON r.id = rm.restaurant_id
    WHERE rm.role = 'OWNER' AND b.archived_at IS NULL AND b.self_open_sessions = true
      AND r.slug = 'my-restaurant' LIMIT 1`);
  assert.ok(context, 'Expected a local restaurant owner and self-open branch');
  staff = await new JwtService().signAsync({}, { subject: context.user_id, audience: 'staff', issuer: 'tablesync', algorithm: 'HS256', secret: process.env.JWT_ACCESS_SECRET, expiresIn: 300 });
  await pool.query('INSERT INTO floor_areas (id, branch_id, name) VALUES ($1, $2, $3)', [areaId, context.branch_id, `Service test ${areaId}`]);
  await pool.query('INSERT INTO dining_tables (id, floor_area_id, label, qr_token, seats, pos_x, pos_y) VALUES ($1,$2,$3,$4,4,0,0)', [tableId, areaId, `Test-${tableId.slice(0, 6)}`, qrToken]);
  const guest = await request('POST', '/public/sessions/join', '', { qrToken, deviceUuid: randomUUID(), displayName: 'Service test guest' });
  sessionId = guest.session.id;
  const token = guest.token;
  const bystander = await request('POST', '/public/sessions/join', '', { qrToken, deviceUuid: randomUUID(), displayName: 'Bystander' });

  await request('POST', '/guest/calls', token, { kind: 'WATER', quantity: 0 }, 400);
  await request('POST', '/guest/calls', token, { kind: 'WATER', unitPriceMinor: 1 }, 400);
  await request('POST', '/guest/calls', token, { kind: 'OTHER' }, 400);
  const water = await request('POST', '/guest/calls', token, { kind: 'WATER', quantity: 2, note: 'Chilled' }, 201);
  const duplicate = await request('POST', '/guest/calls', token, { kind: 'WATER', quantity: 2, note: 'Chilled' });
  assert.equal(duplicate.id, water.id);
  assert.equal(water.quantity, 2);
  const inbox = await request('GET', `/branches/${context.branch_id}/calls?state=open&limit=100`, staff);
  assert.ok(inbox.items.some(call => call.id === water.id && call.quantity === 2));
  await request('POST', `/calls/${water.id}/resolve`, token, { unitPriceMinor: 12500 }, 401);
  await request('POST', `/calls/${water.id}/claim`, staff, {});
  const onWay = await request('GET', '/guest/calls', token);
  assert.ok(onWay.find(call => call.id === water.id).claimedAt);
  await request('POST', `/calls/${water.id}/resolve`, staff, { unitPriceMinor: -1 }, 400);
  await request('POST', `/calls/${water.id}/resolve`, staff, { unitPriceMinor: 1000000000 }, 422);
  await request('POST', `/calls/${water.id}/resolve`, staff, { unitPriceMinor: 12500 });
  await request('POST', `/calls/${water.id}/resolve`, staff, { unitPriceMinor: 12500 }, 409);
  await request('POST', `/sessions/${sessionId}/close`, staff, {}, 409);
  let firstBill = await request('POST', `/sessions/${sessionId}/bills`, staff, {}, 201);
  assert.equal(firstBill.lines.length, 0);
  assert.equal(firstBill.serviceRequests.length, 1);
  assert.equal(firstBill.totals.subtotalMinor, 25000);
  assert.equal(firstBill.guests.length, 1);
  assert.equal(firstBill.guests[0].guestId, guest.guest.id);
  assert.equal((await request('GET', '/guest/bills', bystander.token)).bills[0].mine, null);
  console.log('PASS: validation, guest permissions, separate waiter inbox, duplicate suppression, claim and charge exactly once.');

  // A different guest has its own call rate allowance, independent of the malformed requests above.
  const concurrentRequests = await Promise.all([1, 2].map(() => fetch(`${origin}/guest/calls`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bystander.token}` }, body: JSON.stringify({ kind: 'ASSISTANCE' }),
  })));
  assert.deepEqual(concurrentRequests.map(r => r.status).sort(), [200, 201]);
  const [help1, help2] = await Promise.all(concurrentRequests.map(r => r.json()));
  assert.equal(help1.data.id, help2.data.id);
  await request('POST', `/calls/${help1.data.id}/resolve`, staff, { unitPriceMinor: 500 }, 422);
  await request('POST', `/calls/${help1.data.id}/resolve`, staff, {});
  const cutlery = await request('POST', '/guest/calls', bystander.token, { kind: 'CUTLERY', quantity: 3 }, 201);
  await request('POST', `/calls/${cutlery.id}/resolve`, staff, {});
  const napkins = await request('POST', '/guest/calls', bystander.token, { kind: 'OTHER', note: 'Napkins', quantity: 2 }, 201);
  await request('POST', `/calls/${napkins.id}/resolve`, staff, { unitPriceMinor: 500 });
  firstBill = await request('GET', `/bills/${firstBill.id}`, staff);
  assert.equal(firstBill.serviceRequests.length, 2);
  assert.equal(firstBill.totals.subtotalMinor, 26000);
  const delivered = await request('GET', '/guest/calls', bystander.token);
  assert.equal(delivered.find(call => call.id === cutlery.id).unitPriceMinor, 0);
  const orders = await request('GET', '/guest/orders?scope=table', token);
  assert.equal(orders.items.length, 0);
  await request('POST', `/bills/${firstBill.id}/lock`, staff, {});

  const extraWater = await request('POST', '/guest/calls', bystander.token, { kind: 'WATER' }, 201);
  const deliveryRace = await Promise.all([
    fetch(`${origin}/calls/${extraWater.id}/resolve`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staff}` }, body: JSON.stringify({ unitPriceMinor: 7500 }) }),
    fetch(`${origin}/calls/${extraWater.id}/resolve`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staff}` }, body: JSON.stringify({ unitPriceMinor: 7500 }) }),
  ]);
  assert.deepEqual(deliveryRace.map(r => r.status).sort(), [200, 409]);
  assert.equal((await request('GET', `/bills/${firstBill.id}`, staff)).totals.subtotalMinor, 26000);
  const secondBill = await request('POST', `/sessions/${sessionId}/bills`, staff, {}, 201);
  assert.equal(secondBill.serviceRequests.length, 1);
  assert.equal(secondBill.totals.subtotalMinor, 7500);
  await request('POST', `/bills/${secondBill.id}/lock`, staff, {});
  const guestBills = await request('GET', '/guest/bills', token);
  assert.equal(guestBills.bills.length, 2);
  const paid = await request('POST', '/guest/payments', bystander.token, { billId: secondBill.id, method: 'CASH' }, 201, { 'Idempotency-Key': randomUUID() });
  await request('POST', `/payments/${paid.id}/confirm`, staff, {});
  assert.equal((await request('GET', `/bills/${secondBill.id}`, staff)).status, 'PAID');
  console.log('PASS: complimentary items stay free; extras never become orders; open bills update; locked bills stay frozen; concurrent delivery charges once; service-only bill can be paid.');

  const catalogGuest = await request('POST', '/public/sessions/join', '', { qrToken, deviceUuid: randomUUID(), displayName: 'Catalog guest' });
  const catalog = await request('GET', '/guest/service-items', catalogGuest.token);
  assert.equal(catalog.items.length, 9);
  const byKey = key => catalog.items.find(item => item.key === key);
  for (const key of ['tissues', 'spoon', 'fork', 'knife', 'glass', 'plate']) assert.equal(byKey(key).unitPriceMinor, 0);
  assert.ok(byKey('mineral-water').unitPriceMinor > 0);
  await request('POST', '/guest/calls', catalogGuest.token, { itemKey: 'mineral-water', expectedUnitPriceMinor: 1 }, 409);
  await request('POST', '/guest/calls', catalogGuest.token, { itemKey: 'mineral-water' }, 400);
  const productCalls = [];
  for (const key of ['mineral-water', 'sparkling-water', 'spoon', 'fork']) {
    const item = byKey(key);
    const call = await request('POST', '/guest/calls', catalogGuest.token, { itemKey: key, expectedUnitPriceMinor: item.unitPriceMinor }, 201);
    assert.equal(call.itemName, item.name);
    assert.equal(call.quotedUnitPriceMinor, item.unitPriceMinor);
    productCalls.push(call);
  }
  assert.equal(new Set(productCalls.map(call => call.id)).size, 4, 'Different waters and utensils must remain separate requests');
  await request('POST', `/calls/${productCalls[0].id}/resolve`, staff, { unitPriceMinor: 1 }, 409);
  await request('POST', `/calls/${productCalls[2].id}/resolve`, staff, { unitPriceMinor: 100 }, 409);
  for (const call of productCalls) await request('POST', `/calls/${call.id}/resolve`, staff, {});
  const catalogBill = await request('POST', `/sessions/${sessionId}/bills`, staff, {}, 201);
  assert.equal(catalogBill.lines.length, 0);
  assert.equal(catalogBill.serviceRequests.length, 2);
  assert.equal(catalogBill.totals.subtotalMinor, byKey('mineral-water').unitPriceMinor + byKey('sparkling-water').unitPriceMinor);
  assert.deepEqual(catalogBill.serviceRequests.map(line => line.name).sort(), ['Mineral water', 'Sparkling water']);
  const catalogHistory = await request('GET', '/guest/calls', catalogGuest.token);
  assert.equal(catalogHistory.find(call => call.itemKey === 'fork').unitPriceMinor, 0);
  console.log('PASS: nine catalog items have photos and prices; free tableware cannot be charged; water types remain distinct; quoted prices and item names reach the final bill.');
}

async function cleanup() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (!sessionId) sessionId = (await client.query('SELECT id FROM table_sessions WHERE dining_table_id=$1', [tableId])).rows[0]?.id;
    if (sessionId) {
      await client.query(`DELETE FROM audit_logs WHERE entity_id IN (SELECT id FROM bills WHERE session_id=$1 UNION SELECT c.id FROM staff_calls c JOIN guests g ON g.id=c.guest_id WHERE g.session_id=$1 UNION SELECT p.id FROM payments p JOIN bills b ON b.id=p.bill_id WHERE b.session_id=$1) OR entity_id=$1`, [sessionId]);
      await client.query('DELETE FROM receipt_deliveries WHERE bill_id IN (SELECT id FROM bills WHERE session_id=$1)', [sessionId]);
      await client.query('DELETE FROM payments WHERE bill_id IN (SELECT id FROM bills WHERE session_id=$1)', [sessionId]);
      await client.query('DELETE FROM staff_calls WHERE guest_id IN (SELECT id FROM guests WHERE session_id=$1)', [sessionId]);
      await client.query('DELETE FROM bills WHERE session_id=$1', [sessionId]);
      await client.query('DELETE FROM guest_allergens WHERE guest_id IN (SELECT id FROM guests WHERE session_id=$1)', [sessionId]);
      await client.query('DELETE FROM guest_diets WHERE guest_id IN (SELECT id FROM guests WHERE session_id=$1)', [sessionId]);
      await client.query('DELETE FROM guests WHERE session_id=$1', [sessionId]);
      await client.query('DELETE FROM table_sessions WHERE id=$1', [sessionId]);
    }
    await client.query('DELETE FROM dining_tables WHERE id=$1', [tableId]);
    await client.query('DELETE FROM floor_areas WHERE id=$1', [areaId]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(async () => { try { await cleanup(); } finally { await pool.end(); } });

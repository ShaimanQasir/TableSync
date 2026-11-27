// Table games over real sockets against a running API with the demo data:
//   npm run test:games                       (BASE defaults to http://localhost:3001)
// Covers authentication, isolation between tables, hidden answers, repeated moves, joining late, rate limits,
// reconnecting and closing a table.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { io } from 'socket.io-client';

const BASE = process.env.BASE ?? 'http://localhost:3001';
const ORIGIN = process.env.ORIGIN; // set when testing through a proxy that checks the browser origin
const PASSWORD = 'Passw0rd!2026';
const sockets = [];

async function api(method, path, { token, body } = {}) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`${BASE}/v1${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(ORIGIN ? { Origin: ORIGIN } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    // Logins are rate limited per account and other suites sign in too.
    if (response.status === 429 && attempt < 2) {
      await sleep((Number(response.headers.get('retry-after')) || 15) * 1000);
      continue;
    }
    const json = await response.json();
    assert.ok(json.success, `${method} ${path}: ${response.status} ${json.message}`);
    return json.data;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const login = async (role) => (await api('POST', '/auth/login', { body: { email: `${role}@democafe.test`, password: PASSWORD } })).accessToken;

function open(token, protocol = 1) {
  const socket = io(`${BASE}/games`, { auth: { token, protocol }, transports: ['websocket'], reconnection: false, extraHeaders: ORIGIN ? { Origin: ORIGIN } : {} });
  socket.events = [];
  socket.onAny((event, data) => socket.events.push({ event, data }));
  sockets.push(socket);
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err) => reject(err));
  });
}

const send = (socket, event, body) => socket.timeout(5000).emitWithAck(event, body ?? {});
const expectOk = async (socket, event, body) => {
  const reply = await send(socket, event, body);
  assert.equal(reply.success, true, `${event}: ${reply.message}`);
  return reply.data;
};
const expectRefused = async (socket, event, body, code) => {
  const reply = await send(socket, event, body);
  assert.equal(reply.success, false, `${event} should have been refused`);
  assert.equal(reply.data.code, code, `${event}: ${reply.message}`);
};

async function until(check, what, timeout = 8000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const value = check();
    if (value) return value;
    await sleep(50);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

let step = 0;
const done = (text) => console.log(`  ok ${++step}  ${text}`);

const manager = await login('manager');
const waiter = await login('qa');
const me = await api('GET', '/auth/me', { token: manager });
const [branch] = await api('GET', `/restaurants/${me.memberships[0].restaurant.id}/branches`, { token: manager });
const floor = await api('GET', `/branches/${branch.id}/floor`, { token: manager });
const stamp = Date.now().toString().slice(-6);
const tables = [];

async function table(name, guestNames) {
  const created = await api('POST', `/areas/${floor.areas[0].id}/tables`, { token: manager, body: { label: `G${name}${stamp}`, seats: 6 } });
  const { qrToken } = await api('GET', `/tables/${created.id}/qr`, { token: manager });
  const session = await api('POST', `/tables/${created.id}/sessions`, { token: waiter });
  const guests = [];
  for (const displayName of guestNames) {
    guests.push(await api('POST', '/public/sessions/join', { body: { qrToken, joinCode: session.joinCode, deviceUuid: randomUUID(), displayName } }));
  }
  const entry = { id: created.id, sessionId: session.id, guests, closed: false };
  tables.push(entry);
  return entry;
}

const close = async (entry) => {
  await api('POST', `/sessions/${entry.sessionId}/close`, { token: waiter, body: {} });
  entry.closed = true;
};

try {
  const a = await table('A', ['Ayesha', 'Bilal', 'Chand']);
  const b = await table('B', ['Dua']);

  await assert.rejects(open('not-a-token'), /UNAUTHENTICATED/);
  await assert.rejects(open(manager), /UNAUTHENTICATED/);
  await assert.rejects(open(a.guests[0].token, 0), /OUTDATED_CLIENT/);
  done('only a seated guest on a current app can connect');

  const [ayesha, bilal, chand] = await Promise.all(a.guests.map((g) => open(g.token)));
  const dua = await open(b.guests[0].token);

  const match = await expectOk(ayesha, 'match.create', { gameKey: 'menu-quiz' });
  const matchId = match.matchId;
  assert.equal(match.match.status, 'LOBBY');
  assert.equal((await expectOk(bilal, 'lobby.list'))[0].id, matchId);
  await until(() => bilal.events.find((e) => e.event === 'lobby.updated'), 'the lobby update');
  done('table-mates see the same lobby');

  assert.deepEqual(await expectOk(dua, 'lobby.list'), []);
  for (const event of ['match.join', 'match.sync', 'match.start', 'match.leave']) await expectRefused(dua, event, { matchId }, 'MATCH_NOT_FOUND');
  await expectRefused(dua, 'match.move', { matchId, moveId: randomUUID(), move: {} }, 'MATCH_NOT_FOUND');
  assert.ok(!dua.events.some((e) => JSON.stringify(e).includes(matchId)), 'another table heard about the match');
  done('another table cannot list, join, read or play it');

  await expectOk(bilal, 'match.join', { matchId });
  await expectRefused(bilal, 'match.start', { matchId }, 'FORBIDDEN');
  await expectRefused(bilal, 'match.create', { gameKey: 'menu-quiz' }, 'MATCH_LIMIT');
  await expectRefused(ayesha, 'match.join', { matchId: 'nonsense' }, 'VALIDATION_FAILED');
  const started = await expectOk(ayesha, 'match.start', { matchId });
  assert.equal(started.view.phase, 'question');
  assert.equal(started.view.total, 8);
  done('the host starts it');

  const move = { type: 'answer', question: 0, choice: 1 };
  const moveId = randomUUID();
  const first = await expectOk(ayesha, 'match.move', { matchId, moveId, move });
  assert.equal(first.view.yourChoice, 1);
  const repeat = await expectOk(ayesha, 'match.move', { matchId, moveId, move });
  assert.equal(repeat.version, first.version, 'a repeated move changed the match');
  await expectRefused(ayesha, 'match.move', { matchId, moveId: randomUUID(), move }, 'MOVE_REFUSED');
  await expectRefused(chand, 'match.move', { matchId, moveId: randomUUID(), move }, 'FORBIDDEN');
  done('a retried move is applied once, and only players may move');

  const late = await expectOk(chand, 'match.join', { matchId });
  assert.equal(late.view.playing, false);
  for (const socket of [ayesha, bilal, chand]) {
    for (const e of socket.events.filter((x) => x.event === 'match.view' && x.data.view?.phase === 'question')) {
      assert.equal(e.data.view.correct, null, 'the answer left the server early');
    }
  }
  assert.equal((await expectOk(bilal, 'match.sync', { matchId })).view.yourChoice, null);
  done('no answer or other choice is visible while a question is open; late arrivals wait');

  const second = await expectOk(bilal, 'match.move', { matchId, moveId: randomUUID(), move: { type: 'answer', question: 0, choice: 2 } });
  assert.equal(second.view.phase, 'reveal');
  assert.ok(Number.isInteger(second.view.correct));
  const next = await until(() => ayesha.events.find((e) => e.event === 'match.view' && e.data.view?.round === 2), 'the server to move to question 2', 9000);
  assert.equal(next.data.view.correct, null);
  done('the round closes when everyone answered, and the server moves on by itself');

  // Two moves at the same moment must both count.
  const answer = (socket) => expectOk(socket, 'match.move', { matchId, moveId: randomUUID(), move: { type: 'answer', question: 1, choice: 0 } });
  await Promise.all([answer(ayesha), answer(bilal), answer(chand)]);
  assert.equal((await expectOk(ayesha, 'match.sync', { matchId })).view.answered, 3);
  done('moves arriving together are all kept');

  bilal.disconnect();
  await until(() => ayesha.events.find((e) => e.event === 'match.view' && e.data.match.players.some((p) => p.name === 'Bilal' && !p.connected)), 'Bilal to show as away');
  const back = await open(a.guests[1].token);
  const resynced = await expectOk(back, 'match.sync', { matchId });
  assert.ok(resynced.match.players.some((p) => p.name === 'Bilal'));
  done('a dropped player keeps their seat and resyncs');

  let limited = false;
  for (let i = 0; i < 25 && !limited; i++) {
    const reply = await send(chand, 'match.move', { matchId, moveId: randomUUID(), move: {} });
    limited = reply.data?.code === 'RATE_LIMITED';
  }
  assert.ok(limited, 'moves were never rate limited');
  done('moves are rate limited per guest');

  await close(a);
  await until(() => ayesha.events.find((e) => e.event === 'match.ended' && e.data.reason === 'TABLE_CLOSED'), 'the match to end');
  await until(() => !ayesha.connected && !back.connected, 'the sockets to be disconnected');
  await assert.rejects(open(a.guests[0].token), /UNAUTHENTICATED/);
  assert.ok(dua.connected);
  done('closing the table ends its games and refuses its guests');

  console.log(`\nAll ${step} table game checks passed.`);
} finally {
  for (const socket of sockets) socket.disconnect();
  for (const entry of tables) {
    if (!entry.closed) await close(entry).catch(() => undefined);
    await api('DELETE', `/tables/${entry.id}`, { token: manager }).catch(() => undefined);
  }
}

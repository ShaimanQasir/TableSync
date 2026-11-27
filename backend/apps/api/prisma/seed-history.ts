import { allocateBill } from '@tablesync/domain';
import type { PrismaClient } from '../src/database/generated/client';
import { seedId } from './seed-lib';

/**
 * A believable past week for the demo restaurant, so reports, best sellers and kitchen timings have something to show on day one.
 * Every visit is finished: seated, ordered, approved, cooked, served, billed, paid and closed. Today stays empty, so a live demo
 * starts from a clean floor.
 *
 * Deterministic and repeatable: ids come from `seedId` and the randomness from a fixed seed, so running the seed again replaces
 * the previous history (moved to the new "last week") instead of adding to it. Rows are written with the same rules the API
 * enforces (approved items only on bills, kitchen timestamps in order, shares adding up to the total).
 */

export const HISTORY_DAYS = 7;
/** Visits per table per day at most: lunch and dinner. */
const SITTINGS = [
  { from: 12, to: 15 },
  { from: 19, to: 22 },
] as const;
const MAX_VISITS_PER_DAY = 40;

const NAMES = ['Ayesha', 'Bilal', 'Sara', 'Hamza', 'Zainab', 'Omar', 'Fatima', 'Ali', 'Hira', 'Usman', 'Mariam', 'Danish', 'Iqra', 'Saad', 'Noor', 'Fahad'];
const COMMENTS = [
  'The karahi was perfect, and ordering from the table was so easy.',
  'Fast service and the allergy warnings made me feel safe.',
  'Loved splitting the bill on our phones.',
  'Great biryani, will come again.',
  'Food was good, the wait was a little long tonight.',
  null,
  null,
];

/** Small, fast, reproducible random numbers (mulberry32). */
function random(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    chance: (p: number) => next() < p,
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!,
    weighted: <T>(items: readonly { item: T; weight: number }[]): T => {
      let roll = next() * items.reduce((sum, i) => sum + i.weight, 0);
      for (const { item, weight } of items) if ((roll -= weight) <= 0) return item;
      return items.at(-1)!.item;
    },
  };
}

export interface HistoryBranch {
  key: string;
  branchId: string;
  timezone: string;
  taxRateBp: number;
  serviceChargeBp: number;
  tableIds: string[];
  /** How likely a table is used in each sitting (0..1). */
  occupancy: number;
  /** Dishes guests choose from, with how popular each is. */
  dishes: { id: string; priceMinor: number; prepMinutes: number; popularity: number }[];
  waiterId: string;
}

/** Midnight of a calendar day in a time zone, as a UTC instant (the branch's report day, see ReportingRepository). */
function localDayStart(daysAgo: number, timezone: string): Date {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  const utcMidnight = Date.UTC(y, m - 1, d - daysAgo);
  // The zone's offset on that day, read back from how it formats a known instant.
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
    .formatToParts(new Date(utcMidnight));
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const asLocal = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
  return new Date(utcMidnight - (asLocal - utcMidnight));
}

const minutes = (base: Date, count: number) => new Date(base.getTime() + Math.round(count * 60_000));

/** Every id history could have used, so a re-run removes exactly the previous history and nothing else. */
const historySessionIds = (key: string) =>
  Array.from({ length: HISTORY_DAYS }, (_, d) => Array.from({ length: MAX_VISITS_PER_DAY }, (_, n) => seedId('history', key, 'session', String(d + 1), String(n)))).flat();

async function removeHistory(db: PrismaClient, key: string): Promise<void> {
  const sessions = historySessionIds(key);
  const guests = `SELECT id FROM guests WHERE session_id = ANY($1::uuid[])`;
  const items = `SELECT oi.id FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.guest_id IN (${guests})`;
  const bills = `SELECT id FROM bills WHERE session_id = ANY($1::uuid[])`;
  for (const sql of [
    `DELETE FROM payments WHERE bill_id IN (${bills})`,
    `DELETE FROM bill_item_shares WHERE order_item_id IN (${items})`,
    `DELETE FROM bill_items WHERE bill_id IN (${bills})`,
    `DELETE FROM receipt_deliveries WHERE bill_id IN (${bills})`,
    `DELETE FROM bills WHERE session_id = ANY($1::uuid[])`,
    `DELETE FROM order_item_omissions WHERE order_item_id IN (${items})`,
    `DELETE FROM order_items WHERE id IN (${items})`,
    `DELETE FROM orders WHERE guest_id IN (${guests})`,
    `DELETE FROM reviews WHERE guest_id IN (${guests})`,
    `DELETE FROM staff_calls WHERE guest_id IN (${guests})`,
    `DELETE FROM guest_allergens WHERE guest_id IN (${guests})`,
    `DELETE FROM guest_diets WHERE guest_id IN (${guests})`,
    `DELETE FROM guests WHERE session_id = ANY($1::uuid[])`,
    `DELETE FROM table_sessions WHERE id = ANY($1::uuid[])`,
  ]) {
    await db.$executeRawUnsafe(sql, sessions);
  }
}

export async function seedHistory(db: PrismaClient, branch: HistoryBranch): Promise<{ visits: number; orders: number; items: number }> {
  const rng = random([...branch.key].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261));
  const id = (...parts: (string | number)[]) => seedId('history', branch.key, ...parts.map(String));
  const menu = branch.dishes.map((dish) => ({ item: dish, weight: dish.popularity }));

  const rows = {
    sessions: [] as { id: string; diningTableId: string; joinCode: string; openedByUserId: string; openedAt: Date; closedAt: Date }[],
    guests: [] as { id: string; sessionId: string; displayName: string; seatNo: number; deviceUuid: string; joinedAt: Date }[],
    orders: [] as { id: string; guestId: string; clientUuid: string; submittedAt: Date; decision: 'APPROVED' | 'REJECTED'; decidedAt: Date; decidedByUserId: string; rejectionReason: string | null }[],
    items: [] as { id: string; orderId: string; dishId: string; quantity: number; unitPriceMinor: number; createdAt: Date; startedAt: Date | null; readyAt: Date | null; servedAt: Date | null }[],
    bills: [] as { id: string; sessionId: string; taxRateBp: number; serviceChargeBp: number; createdAt: Date; lockedAt: Date }[],
    billItems: [] as { orderItemId: string; billId: string }[],
    shares: [] as { orderItemId: string; guestId: string; weight: number }[],
    payments: [] as { id: string; billId: string; guestId: string; method: 'CASH' | 'CARD' | 'WALLET' | 'BANK_TRANSFER'; amountMinor: number; tipMinor: number; idempotencyKey: string; createdAt: Date; confirmedAt: Date; confirmedByUserId: string | null }[],
    reviews: [] as { guestId: string; rating: number; comment: string | null; createdAt: Date }[],
  };

  for (let day = 1; day <= HISTORY_DAYS; day += 1) {
    const midnight = localDayStart(day, branch.timezone);
    // Friday and Saturday evenings are busier.
    const weekday = new Date(midnight.getTime() + 12 * 3_600_000).getUTCDay();
    const busy = weekday === 5 || weekday === 6 ? 0.2 : 0;
    let visit = 0;
    for (const sitting of SITTINGS) {
      for (const tableId of branch.tableIds) {
        if (visit >= MAX_VISITS_PER_DAY || !rng.chance(Math.min(0.95, branch.occupancy + busy))) continue;
        const sessionId = id('session', day, visit);
        visit += 1;
        const openedAt = minutes(midnight, sitting.from * 60 + rng.int(0, (sitting.to - sitting.from) * 60 - 75));
        const party = rng.weighted([{ item: 1, weight: 2 }, { item: 2, weight: 4 }, { item: 3, weight: 2 }, { item: 4, weight: 2 }]);
        const guests = Array.from({ length: party }, (_, seat) => ({
          id: id('guest', sessionId, seat), sessionId, displayName: rng.pick(NAMES), seatNo: seat + 1,
          deviceUuid: id('device', sessionId, seat), joinedAt: minutes(openedAt, seat * rng.int(0, 3)),
        }));
        rows.guests.push(...guests);

        let lastServed = openedAt;
        const approved: { id: string; guestId: string; lineMinor: number }[] = [];
        const rounds = rng.chance(0.35) ? 2 : 1;
        for (let round = 0; round < rounds; round += 1) {
          for (const guest of guests) {
            if (round > 0 && !rng.chance(0.5)) continue;
            const orderId = id('order', guest.id, round);
            const submittedAt = minutes(openedAt, 6 + round * 40 + rng.int(0, 8));
            const rejected = rng.chance(0.02);
            const decidedAt = minutes(submittedAt, rng.int(1, 4));
            rows.orders.push({
              id: orderId, guestId: guest.id, clientUuid: id('client', orderId), submittedAt, decision: rejected ? 'REJECTED' : 'APPROVED', decidedAt,
              decidedByUserId: branch.waiterId, rejectionReason: rejected ? 'The kitchen ran out of this dish' : null,
            });
            const lines = rng.int(1, round === 0 ? 3 : 2);
            const chosen = new Set<string>();
            for (let line = 0; line < lines; line += 1) {
              const dish = rng.weighted(menu);
              if (chosen.has(dish.id)) continue;
              chosen.add(dish.id);
              const quantity = rng.chance(0.15) ? 2 : 1;
              const itemId = id('item', orderId, dish.id);
              const startedAt = rejected ? null : minutes(decidedAt, rng.int(1, 6));
              // Most dishes come in around their target; one in eight runs late.
              const cookMinutes = dish.prepMinutes * (rng.chance(0.12) ? 1.25 + rng.next() * 0.4 : 0.75 + rng.next() * 0.35);
              const readyAt = startedAt && minutes(startedAt, cookMinutes);
              const servedAt = readyAt && minutes(readyAt, 1 + rng.next() * 3);
              rows.items.push({ id: itemId, orderId, dishId: dish.id, quantity, unitPriceMinor: dish.priceMinor, createdAt: submittedAt, startedAt, readyAt, servedAt });
              if (servedAt) {
                approved.push({ id: itemId, guestId: guest.id, lineMinor: quantity * dish.priceMinor });
                if (servedAt > lastServed) lastServed = servedAt;
              }
            }
          }
        }
        if (approved.length === 0) {
          rows.sessions.push({ id: sessionId, diningTableId: tableId, joinCode: joinCode(sessionId), openedByUserId: branch.waiterId, openedAt, closedAt: minutes(openedAt, 30) });
          continue;
        }

        const billId = id('bill', sessionId);
        const createdAt = minutes(lastServed, 15 + rng.int(0, 20));
        const lockedAt = minutes(createdAt, rng.int(1, 4));
        rows.bills.push({ id: billId, sessionId, taxRateBp: branch.taxRateBp, serviceChargeBp: branch.serviceChargeBp, createdAt, lockedAt });
        const claims = approved.flatMap((item) => {
          rows.billItems.push({ orderItemId: item.id, billId });
          // Now and then a dish is shared with the person in the next seat.
          const sharer = guests.length > 1 && rng.chance(0.2) ? guests[(guests.findIndex((g) => g.id === item.guestId) + 1) % guests.length]!.id : null;
          return [item.guestId, ...(sharer ? [sharer] : [])].map((guestId) => ({ orderItemId: item.id, guestId, weight: 1 }));
        });
        rows.shares.push(...claims);

        const split = allocateBill({
          lines: approved.map((a) => ({ orderItemId: a.id, lineMinor: a.lineMinor })), claims,
          guestIds: guests.map((g) => g.id), serviceBp: branch.serviceChargeBp, taxBp: branch.taxRateBp,
        });
        // Sometimes one person pays for the table, otherwise everyone pays their own share.
        const payers = rng.chance(0.3) ? [{ guestId: guests[0]!.id, totalMinor: split.totals.totalMinor }] : split.perGuest.filter((s) => s.totalMinor > 0);
        let paidAt = lockedAt;
        for (const payer of payers) {
          const method = rng.weighted([{ item: 'CARD' as const, weight: 5 }, { item: 'CASH' as const, weight: 3 }, { item: 'WALLET' as const, weight: 2 }, { item: 'BANK_TRANSFER' as const, weight: 1 }]);
          paidAt = minutes(paidAt, rng.int(1, 3));
          const paymentId = id('payment', billId, payer.guestId);
          rows.payments.push({
            id: paymentId, billId, guestId: payer.guestId, method, amountMinor: payer.totalMinor,
            tipMinor: rng.chance(0.3) ? Math.round(payer.totalMinor * 0.05 / 1000) * 1000 : 0,
            idempotencyKey: id('pay-key', paymentId), createdAt: paidAt, confirmedAt: minutes(paidAt, 1),
            // Cash and transfers are confirmed by a waiter; card and wallet by the provider.
            confirmedByUserId: method === 'CASH' || method === 'BANK_TRANSFER' ? branch.waiterId : null,
          });
        }
        const closedAt = minutes(paidAt, rng.int(3, 10));
        rows.sessions.push({ id: sessionId, diningTableId: tableId, joinCode: joinCode(sessionId), openedByUserId: branch.waiterId, openedAt, closedAt });
        if (rng.chance(0.4)) {
          rows.reviews.push({ guestId: guests[0]!.id, rating: rng.weighted([{ item: 5, weight: 6 }, { item: 4, weight: 3 }, { item: 3, weight: 1 }]), comment: rng.pick(COMMENTS), createdAt: minutes(closedAt, -2) });
        }
      }
    }
  }

  await db.$transaction(
    async (tx) => {
      await removeHistory(tx as unknown as PrismaClient, branch.key);
      await tx.tableSession.createMany({ data: rows.sessions });
      await tx.guest.createMany({ data: rows.guests });
      await tx.order.createMany({ data: rows.orders });
      await tx.orderItem.createMany({ data: rows.items });
      await tx.bill.createMany({ data: rows.bills });
      await tx.billItem.createMany({ data: rows.billItems });
      await tx.billItemShare.createMany({ data: rows.shares });
      await tx.payment.createMany({ data: rows.payments });
      await tx.review.createMany({ data: rows.reviews });
    },
    { timeout: 120_000 },
  );
  return { visits: rows.sessions.length, orders: rows.orders.length, items: rows.items.length };
}

/** Six characters from the id; join codes of closed visits are never used again. */
const joinCode = (sessionId: string) => sessionId.replace(/-/g, '').slice(0, 6).toUpperCase();

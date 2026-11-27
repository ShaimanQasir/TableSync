import { Injectable } from '@nestjs/common';
import type { PaymentMethod } from '@tablesync/contracts';
import type { Prisma } from '../../database/generated/client';
import { PrismaService } from '../../database/prisma.service';
import { lockOpenSession } from '../../database/session-lock';

const BILL_SELECT = {
  id: true, sessionId: true, taxRateBp: true, serviceChargeBp: true, createdAt: true, lockedAt: true,
  serviceRequests: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, guestId: true, kind: true, note: true, itemName: true, quantity: true, unitPriceMinor: true },
  },
  items: {
    orderBy: { orderItemId: 'asc' },
    select: {
      orderItemId: true,
      orderItem: {
        select: {
          dishId: true, quantity: true, unitPriceMinor: true,
          order: { select: { guestId: true } },
          dish: { select: { translations: { select: { localeCode: true, name: true } } } },
        },
      },
      shares: { select: { guestId: true, weight: true } },
    },
  },
  payments: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, guestId: true, method: true, amountMinor: true, tipMinor: true, createdAt: true, confirmedAt: true, failedAt: true, failureReason: true },
  },
} satisfies Prisma.BillSelect;

export type BillRow = Prisma.BillGetPayload<{ select: typeof BILL_SELECT }>;

const PAYMENT_SELECT = {
  id: true, billId: true, guestId: true, method: true, amountMinor: true, tipMinor: true, providerReference: true,
  createdAt: true, confirmedAt: true, failedAt: true, failureReason: true,
} satisfies Prisma.PaymentSelect;

export interface NewPayment {
  billId: string;
  guestId: string;
  method: PaymentMethod;
  amountMinor: number;
  tipMinor: number;
  idempotencyKey: string;
  providerReference: string | null;
  confirmed: boolean;
  failureReason: string | null;
}

export interface LockedBill {
  session_id: string;
  locked_at: Date | null;
}

@Injectable()
export class BillingRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.db;
  }

  lockOpenSession(sessionId: string): Promise<boolean> {
    return lockOpenSession(this.db, sessionId);
  }

  /** The tax and service rates of the table's branch (copied onto a bill when it is created) and its language. */
  async billingContext(sessionId: string) {
    const session = await this.db.tableSession.findUnique({
      where: { id: sessionId },
      select: { diningTable: { select: { floorArea: { select: { branch: { select: { taxRateBp: true, serviceChargeBp: true, restaurant: { select: { defaultLocaleCode: true } } } } } } } } },
    });
    const branch = session?.diningTable.floorArea.branch;
    return branch && { taxRateBp: branch.taxRateBp, serviceChargeBp: branch.serviceChargeBp, defaultLocale: branch.restaurant.defaultLocaleCode };
  }

  guestsOfSession(sessionId: string) {
    return this.db.guest.findMany({ where: { sessionId }, orderBy: { joinedAt: 'asc' }, select: { id: true, displayName: true, seatNo: true } });
  }

  /** Items that can still be billed: approved, not cancelled, not voided, and on no bill yet. */
  billableItemIds(sessionId: string) {
    return this.db.orderItem.findMany({
      where: { voidedAt: null, billItem: null, order: { decision: 'APPROVED', cancelledAt: null, guest: { sessionId } } },
      select: { id: true },
    });
  }

  createBill(sessionId: string, taxRateBp: number, serviceChargeBp: number) {
    return this.db.bill.create({ data: { sessionId, taxRateBp, serviceChargeBp }, select: { id: true } });
  }

  async addServiceRequests(billId: string, sessionId: string): Promise<number> {
    const { count } = await this.db.staffCall.updateMany({
      where: { guest: { sessionId }, resolvedAt: { not: null }, unitPriceMinor: { gt: 0 }, billId: null },
      data: { billId },
    });
    return count;
  }

  async addItems(billId: string, orderItemIds: string[]): Promise<void> {
    await this.db.billItem.createMany({ data: orderItemIds.map((orderItemId) => ({ orderItemId, billId })) });
  }

  getBill(id: string) {
    return this.db.bill.findUnique({ where: { id }, select: BILL_SELECT });
  }

  billsOfSession(sessionId: string) {
    return this.db.bill.findMany({ where: { sessionId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: BILL_SELECT });
  }

  /** Serialises everything that changes the money of one bill (locking it, paying it). */
  async lockForUpdate(billId: string): Promise<LockedBill | undefined> {
    const rows = await this.db.$queryRaw<LockedBill[]>`SELECT session_id, locked_at FROM bills WHERE id = ${billId}::uuid FOR UPDATE`;
    return rows[0];
  }

  /** Lets many guests edit their shares at once while still blocking a concurrent lock. */
  async lockForShare(billId: string): Promise<LockedBill | undefined> {
    const rows = await this.db.$queryRaw<LockedBill[]>`SELECT session_id, locked_at FROM bills WHERE id = ${billId}::uuid FOR SHARE`;
    return rows[0];
  }

  async markLocked(billId: string): Promise<boolean> {
    const { count } = await this.db.bill.updateMany({ where: { id: billId, lockedAt: null }, data: { lockedAt: new Date() } });
    return count === 1;
  }

  async billedItemIds(billId: string): Promise<Set<string>> {
    return new Set((await this.db.billItem.findMany({ where: { billId }, select: { orderItemId: true } })).map((i) => i.orderItemId));
  }

  async replaceShares(billId: string, guestId: string, claims: { orderItemId: string; weight: number }[]): Promise<void> {
    await this.db.billItemShare.deleteMany({ where: { guestId, billItem: { billId } } });
    await this.db.billItemShare.createMany({ data: claims.map((c) => ({ guestId, orderItemId: c.orderItemId, weight: c.weight })) });
  }

  paymentByKey(idempotencyKey: string) {
    return this.db.payment.findUnique({ where: { idempotencyKey }, select: PAYMENT_SELECT });
  }

  createPayment(p: NewPayment) {
    return this.db.payment.create({
      data: {
        billId: p.billId, guestId: p.guestId, method: p.method, amountMinor: p.amountMinor, tipMinor: p.tipMinor,
        idempotencyKey: p.idempotencyKey, providerReference: p.providerReference,
        ...(p.confirmed ? { confirmedAt: new Date() } : {}),
        ...(p.failureReason ? { failedAt: new Date(), failureReason: p.failureReason } : {}),
      },
      select: PAYMENT_SELECT,
    });
  }

  getPayment(id: string) {
    return this.db.payment.findUnique({ where: { id }, select: { ...PAYMENT_SELECT, bill: { select: { sessionId: true } } } });
  }

  /** Only a payment that is still undecided can be confirmed or rejected, and only once. */
  async decidePayment(id: string, outcome: { confirmedByUserId: string } | { failureReason: string }): Promise<boolean> {
    const { count } = await this.db.payment.updateMany({
      where: { id, confirmedAt: null, failedAt: null },
      data: 'confirmedByUserId' in outcome ? { confirmedAt: new Date(), confirmedByUserId: outcome.confirmedByUserId } : { failedAt: new Date(), failureReason: outcome.failureReason },
    });
    return count === 1;
  }

  upsertReceipt(billId: string, email: string) {
    return this.db.receiptDelivery.upsert({
      where: { billId_email: { billId, email } },
      update: {},
      create: { billId, email },
      select: { id: true, sentAt: true, failedAt: true, requestedAt: true },
    });
  }

  async resetReceipt(id: string): Promise<void> {
    await this.db.receiptDelivery.update({ where: { id }, data: { failedAt: null } });
  }

  getReceipt(id: string) {
    return this.db.receiptDelivery.findUnique({ where: { id }, select: { id: true, billId: true, email: true, sentAt: true, bill: { select: { sessionId: true } } } });
  }

  async markReceipt(id: string, outcome: 'sent' | 'failed'): Promise<void> {
    await this.db.receiptDelivery.update({ where: { id }, data: outcome === 'sent' ? { sentAt: new Date(), failedAt: null } : { failedAt: new Date() } });
  }

  async restaurantName(sessionId: string): Promise<string> {
    const session = await this.db.tableSession.findUniqueOrThrow({
      where: { id: sessionId },
      select: { diningTable: { select: { label: true, floorArea: { select: { branch: { select: { name: true, restaurant: { select: { name: true } } } } } } } } },
    });
    const { label, floorArea } = session.diningTable;
    return `${floorArea.branch.restaurant.name}, ${floorArea.branch.name} (table ${label})`;
  }
}

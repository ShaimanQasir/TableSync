import { Injectable } from '@nestjs/common';
import { ERROR_CODES, rooms, SOCKET_EVENTS } from '@tablesync/contracts';
import type { GuestPrincipal } from '../../common/auth/principal';
import { conflict, notFound, unprocessable } from '../../common/errors/app-error';
import { DomainEvents } from '../../common/events/domain-events.service';
import { isUniqueViolation } from '../../database/db-errors';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { FloorService } from '../floor/floor.service';
import { toBillView, toPaymentView, type BillView } from './bill.view';
import type { ClaimSharesDto, CreatePaymentDto } from './billing.dto';
import { BillingRepository } from './billing.repository';
import { PaymentProviders } from './payment-providers';

@Injectable()
export class BillingService {
  constructor(
    private readonly repo: BillingRepository,
    private readonly prisma: PrismaService,
    private readonly floor: FloorService,
    private readonly events: DomainEvents,
    private readonly audit: AuditService,
    private readonly providers: PaymentProviders,
  ) {}

  /** Opens a bill for everything approved and not yet billed at the table. One open bill per session (database rule). */
  async open(sessionId: string, restaurantId: string, userId: string): Promise<BillView> {
    try {
      return await this.prisma.transaction(async () => {
        if (!(await this.repo.lockOpenSession(sessionId))) throw conflict(ERROR_CODES.SESSION_CLOSED, 'This table session is closed');
        const ctx = await this.requireContext(sessionId);
        const bill = await this.repo.createBill(sessionId, ctx.taxRateBp, ctx.serviceChargeBp);
        const items = await this.repo.billableItemIds(sessionId);
        const serviceRequests = await this.repo.addServiceRequests(bill.id, sessionId);
        if (items.length === 0 && serviceRequests === 0) throw unprocessable(ERROR_CODES.BILL_EMPTY, 'There is nothing to bill at this table yet');
        await this.repo.addItems(bill.id, items.map((i) => i.id));
        await this.audit.record({ restaurantId, actorUserId: userId, action: 'bill.open', entityType: 'bill', entityId: bill.id, payload: { items: items.length, serviceRequests } });
        await this.announce(sessionId, bill.id);
        return this.viewOf(bill.id);
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict(ERROR_CODES.BILL_ALREADY_OPEN, 'This table already has an open bill; lock it first');
      throw err;
    }
  }

  /** Locking freezes the lines and claims. Row-locked, so a guest editing shares at that instant is ordered before or after it. */
  async lock(billId: string, restaurantId: string, userId: string): Promise<BillView> {
    return this.prisma.transaction(async () => {
      const locked = await this.repo.lockForUpdate(billId);
      if (!locked) throw notFound('Bill');
      if (!(await this.repo.markLocked(billId))) throw conflict(ERROR_CODES.BILL_LOCKED, 'This bill is already locked');
      await this.audit.record({ restaurantId, actorUserId: userId, action: 'bill.lock', entityType: 'bill', entityId: billId });
      await this.announce(locked.session_id, billId);
      return this.viewOf(billId);
    });
  }

  getForStaff(billId: string): Promise<BillView> {
    return this.viewOf(billId);
  }

  /** Every bill of the guest's table, each with the same numbers staff see, plus which row is "me". */
  async listForGuest(guest: GuestPrincipal) {
    const [ctx, guests, bills] = await Promise.all([this.requireContext(guest.sessionId), this.repo.guestsOfSession(guest.sessionId), this.repo.billsOfSession(guest.sessionId)]);
    return { bills: bills.map((b) => { const view = toBillView(b, guests, ctx.defaultLocale); return { ...view, mine: view.guests.find((g) => g.guestId === guest.guestId) ?? null }; }) };
  }

  /** Replaces this guest's claims on an unlocked bill. A shared lock lets guests edit together but not against a lock. */
  async claim(guest: GuestPrincipal, billId: string, dto: ClaimSharesDto): Promise<BillView> {
    return this.prisma.transaction(async () => {
      const bill = await this.repo.lockForShare(billId);
      if (!bill || bill.session_id !== guest.sessionId) throw notFound('Bill');
      if (bill.locked_at) throw conflict(ERROR_CODES.BILL_LOCKED, 'The bill is locked; ask staff to change it');
      const billed = await this.repo.billedItemIds(billId);
      const unknown = dto.claims.filter((c) => !billed.has(c.orderItemId)).map((c) => c.orderItemId);
      if (unknown.length > 0) throw unprocessable(ERROR_CODES.UNKNOWN_REFERENCE, 'Some items are not on this bill', { orderItemIds: unknown });
      await this.repo.replaceShares(billId, guest.guestId, dto.claims);
      await this.announce(guest.sessionId, billId);
      return this.viewOf(billId);
    });
  }

  /**
   * A guest pays their own share. The bill row is locked for the whole decision, so two simultaneous payments can never
   * overshoot what is due, and a repeated Idempotency-Key returns the first result instead of charging twice.
   */
  async pay(guest: GuestPrincipal, dto: CreatePaymentDto, idempotencyKey: string) {
    return this.prisma.transaction(async () => {
      if (!(await this.repo.lockOpenSession(guest.sessionId))) throw conflict(ERROR_CODES.SESSION_CLOSED, 'This table session is closed');
      const bill = await this.repo.lockForUpdate(dto.billId);
      if (!bill || bill.session_id !== guest.sessionId) throw notFound('Bill');

      const previous = await this.repo.paymentByKey(idempotencyKey);
      if (previous) {
        if (previous.guestId !== guest.guestId || previous.billId !== dto.billId) throw conflict(ERROR_CODES.CONFLICT, 'This Idempotency-Key was already used for a different payment');
        return { payment: toPaymentView(previous), replayed: true };
      }
      if (!bill.locked_at) throw conflict(ERROR_CODES.BILL_NOT_LOCKED, 'Ask staff to lock the bill before paying');

      const mine = (await this.viewOf(dto.billId)).guests.find((g) => g.guestId === guest.guestId);
      const outstanding = mine?.outstandingMinor ?? 0;
      const amount = dto.amountMinor ?? outstanding;
      if (amount <= 0 || amount > outstanding) {
        throw unprocessable(ERROR_CODES.AMOUNT_EXCEEDS_DUE, outstanding === 0 ? 'Nothing is due from you on this bill' : 'The amount is more than you owe', { outstandingMinor: outstanding });
      }

      const result = this.providers.charge({ method: dto.method, amountMinor: amount, cardToken: dto.cardToken, reference: dto.reference });
      const payment = await this.repo.createPayment({
        billId: dto.billId, guestId: guest.guestId, method: dto.method, amountMinor: amount, tipMinor: dto.tipMinor,
        idempotencyKey, providerReference: result.providerReference, confirmed: result.state === 'CONFIRMED',
        failureReason: result.state === 'FAILED' ? result.failureReason : null,
      });
      await this.announce(guest.sessionId, dto.billId, payment.id, result.state);
      return { payment: toPaymentView(payment), replayed: false };
    });
  }

  /** Staff confirm that cash or a transfer actually arrived. */
  async confirmPayment(paymentId: string, restaurantId: string, userId: string) {
    return this.decide(paymentId, restaurantId, userId, { confirmedByUserId: userId }, 'payment.confirm');
  }

  async rejectPayment(paymentId: string, restaurantId: string, userId: string, reason: string) {
    return this.decide(paymentId, restaurantId, userId, { failureReason: reason }, 'payment.fail');
  }

  /** Called by the receipts pipeline and by guests to see the current state of a bill. */
  async viewOf(billId: string): Promise<BillView> {
    const bill = await this.repo.getBill(billId);
    if (!bill) throw notFound('Bill');
    const [ctx, guests] = await Promise.all([this.requireContext(bill.sessionId), this.repo.guestsOfSession(bill.sessionId)]);
    return toBillView(bill, guests, ctx.defaultLocale);
  }

  // ───────── internals ─────────
  private decide(paymentId: string, restaurantId: string, userId: string, outcome: { confirmedByUserId: string } | { failureReason: string }, action: string) {
    return this.prisma.transaction(async () => {
      const payment = await this.repo.getPayment(paymentId);
      if (!payment) throw notFound('Payment');
      if (!(await this.repo.decidePayment(paymentId, outcome))) throw conflict(ERROR_CODES.PAYMENT_NOT_PENDING, 'This payment was already confirmed or rejected');
      await this.audit.record({ restaurantId, actorUserId: userId, action, entityType: 'payment', entityId: paymentId, payload: { amountMinor: payment.amountMinor, method: payment.method } });
      await this.announce(payment.bill.sessionId, payment.billId, paymentId, 'confirmedByUserId' in outcome ? 'CONFIRMED' : 'FAILED');
      return toPaymentView((await this.repo.getPayment(paymentId))!);
    });
  }

  private async announce(sessionId: string, billId: string, paymentId?: string, state?: string): Promise<void> {
    const { tableId, branchId } = await this.floor.locateSession(sessionId);
    const roomsOfTable = [rooms.session(sessionId), rooms.branchFloor(branchId)];
    this.events.broadcast(SOCKET_EVENTS.BILL_UPDATED, roomsOfTable, { billId });
    if (paymentId) this.events.broadcast(SOCKET_EVENTS.PAYMENT_UPDATED, roomsOfTable, { billId, paymentId, state });
    this.floor.publishTableStatus(tableId);
  }

  private async requireContext(sessionId: string) {
    const ctx = await this.repo.billingContext(sessionId);
    if (!ctx) throw notFound('Session');
    return ctx;
  }
}

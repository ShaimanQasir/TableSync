import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ERROR_CODES } from '@tablesync/contracts';
import { Mailer } from '../../common/mail/mailer';
import type { GuestPrincipal } from '../../common/auth/principal';
import { conflict, notFound } from '../../common/errors/app-error';
import { DomainEvents } from '../../common/events/domain-events.service';
import { PrismaService } from '../../database/prisma.service';
import type { BillView } from './bill.view';
import { BillingRepository } from './billing.repository';
import { BillingService } from './billing.service';
import type { ReceiptDto } from './billing.dto';

const RECEIPT_TOPIC = 'receipt.requested';
const money = (minor: number): string => (minor / 100).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Plain-text receipt: lines, totals and payments. */
export function renderReceipt(place: string, bill: BillView): string {
  const rows = bill.lines.map((l) => `${String(l.quantity).padStart(2)} x ${l.dishName.padEnd(24)} ${money(l.lineMinor).padStart(12)}`);
  const pays = bill.payments.filter((p) => p.state === 'CONFIRMED').map((p) => `  ${p.method.padEnd(14)} ${money(p.amountMinor).padStart(12)}${p.tipMinor ? `  (tip ${money(p.tipMinor)})` : ''}`);
  return [
    `Receipt - ${place}`, '', ...rows, '',
    ...(bill.serviceRequests.length ? ['Service requests:', ...bill.serviceRequests.map((r) => `${String(r.quantity).padStart(2)} x ${r.name.padEnd(24)} ${money(r.lineMinor).padStart(12)}`), ''] : []),
    `Subtotal        ${money(bill.totals.subtotalMinor).padStart(12)}`,
    `Service charge  ${money(bill.totals.serviceMinor).padStart(12)}`,
    `Tax             ${money(bill.totals.taxMinor).padStart(12)}`,
    `TOTAL           ${money(bill.totals.totalMinor).padStart(12)}`, '',
    'Payments received:', ...(pays.length ? pays : ['  none yet']), '',
    'Thank you for dining with us.',
  ].join('\n');
}

@Injectable()
export class ReceiptsService {
  private readonly logger = new Logger(ReceiptsService.name);

  constructor(
    private readonly repo: BillingRepository,
    private readonly billing: BillingService,
    private readonly prisma: PrismaService,
    private readonly events: DomainEvents,
    private readonly mailer: Mailer,
  ) {}

  /**
   * Records the request and queues the email. Asking twice for the same address is harmless: a delivered receipt is not
   * resent, and one that failed is retried.
   */
  async request(guest: GuestPrincipal, dto: ReceiptDto) {
    return this.prisma.transaction(async () => {
      const bill = await this.repo.getBill(dto.billId);
      if (!bill || bill.sessionId !== guest.sessionId) throw notFound('Bill');
      if (!bill.lockedAt) throw conflict(ERROR_CODES.BILL_NOT_LOCKED, 'A receipt is available once the bill is locked');
      const receipt = await this.repo.upsertReceipt(dto.billId, dto.email);
      if (receipt.sentAt) return { id: receipt.id, status: 'SENT' as const };
      if (receipt.failedAt) await this.repo.resetReceipt(receipt.id);
      this.events.emit(RECEIPT_TOPIC, { receiptId: receipt.id });
      return { id: receipt.id, status: 'QUEUED' as const };
    });
  }

  /** Runs after the request commits, outside the HTTP response, and records success or failure on the delivery row. */
  @OnEvent(RECEIPT_TOPIC)
  async deliver(event: { receiptId: string }): Promise<void> {
    const receipt = await this.repo.getReceipt(event.receiptId);
    if (!receipt || receipt.sentAt) return;
    try {
      const [bill, place] = await Promise.all([this.billing.viewOf(receipt.billId), this.repo.restaurantName(receipt.bill.sessionId)]);
      await this.mailer.send({ to: receipt.email, subject: `Your receipt from ${place}`, text: renderReceipt(place, bill) });
      await this.repo.markReceipt(receipt.id, 'sent');
    } catch (err) {
      this.logger.warn(`Receipt ${receipt.id} failed: ${(err as Error).message}`);
      await this.repo.markReceipt(receipt.id, 'failed');
    }
  }
}

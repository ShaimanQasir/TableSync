import { Injectable } from '@nestjs/common';
import type { CallKind } from '@tablesync/contracts';
import { olderThan, toPage } from '../../common/http/pagination';
import type { Prisma } from '../../database/generated/client';
import { PrismaService } from '../../database/prisma.service';

const CALL_SELECT = {
  id: true, kind: true, note: true, quantity: true, itemKey: true, itemName: true, quotedUnitPriceMinor: true, unitPriceMinor: true, billId: true, createdAt: true, claimedAt: true, resolvedAt: true,
  claimedBy: { select: { id: true, fullName: true } },
} satisfies Prisma.StaffCallSelect;

@Injectable()
export class CallsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.db;
  }

  async lockOpenSession(sessionId: string): Promise<boolean> {
    // Serialize requests and delivery against each other, bill creation, and closing the table.
    const rows = await this.db.$queryRaw<{ id: string }[]>`SELECT id FROM table_sessions WHERE id = ${sessionId}::uuid AND closed_at IS NULL FOR UPDATE`;
    return rows.length === 1;
  }

  findOpenOfKind(guestId: string, kind: CallKind, note?: string, itemKey?: string) {
    return this.db.staffCall.findFirst({ where: { guestId, kind, itemKey: itemKey ?? null, ...(!itemKey && kind === 'OTHER' ? { note: note ?? null } : {}), resolvedAt: null }, select: CALL_SELECT });
  }

  create(guestId: string, kind: CallKind, note: string | undefined, quantity: number, item?: { key: string; name: string; unitPriceMinor: number }) {
    return this.db.staffCall.create({ data: { guestId, kind, note: note ?? null, quantity, itemKey: item?.key, itemName: item?.name, quotedUnitPriceMinor: item?.unitPriceMinor }, select: CALL_SELECT });
  }

  async currencyOfSession(sessionId: string): Promise<string> {
    const session = await this.db.tableSession.findUniqueOrThrow({ where: { id: sessionId }, select: { diningTable: { select: { floorArea: { select: { branch: { select: { restaurant: { select: { currencyCode: true } } } } } } } } } });
    return session.diningTable.floorArea.branch.restaurant.currencyCode;
  }

  async listForGuest(guestId: string) {
    const [open, recent] = await Promise.all([
      this.db.staffCall.findMany({ where: { guestId, resolvedAt: null }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: CALL_SELECT }),
      this.db.staffCall.findMany({ where: { guestId, resolvedAt: { not: null } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 20, select: CALL_SELECT }),
    ]);
    return [...open, ...recent];
  }

  /** Open calls of a branch (or all), each with who is calling and from which table, in one batch of queries. */
  async listForBranch(branchId: string, state: 'open' | 'all', limit: number, cursor: string | undefined) {
    const rows = await this.db.staffCall.findMany({
      where: {
        guest: { session: { diningTable: { floorArea: { branchId } } } },
        ...(state === 'open' ? { resolvedAt: null } : {}),
        ...olderThan<Prisma.StaffCallWhereInput>('createdAt', cursor),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: { ...CALL_SELECT, guest: { select: { displayName: true, seatNo: true, session: { select: { diningTable: { select: { label: true } } } } } } },
    });
    return toPage(rows, limit, (r) => r.createdAt);
  }

  get(id: string) {
    return this.db.staffCall.findUnique({ where: { id }, select: { ...CALL_SELECT, guest: { select: { sessionId: true } } } });
  }

  /** First claim wins: the update only matches a call nobody claimed and nobody resolved. */
  async claim(id: string, userId: string): Promise<boolean> {
    const { count } = await this.db.staffCall.updateMany({ where: { id, claimedAt: null, resolvedAt: null }, data: { claimedByUserId: userId, claimedAt: new Date() } });
    return count === 1;
  }

  async resolve(id: string, unitPriceMinor: number | null, billId: string | null): Promise<boolean> {
    const { count } = await this.db.staffCall.updateMany({ where: { id, resolvedAt: null }, data: { resolvedAt: new Date(), unitPriceMinor, billId } });
    return count === 1;
  }

  async lockOpenBill(sessionId: string): Promise<string | null> {
    const rows = await this.db.$queryRaw<{ id: string }[]>`SELECT id FROM bills WHERE session_id = ${sessionId}::uuid AND locked_at IS NULL FOR UPDATE`;
    return rows[0]?.id ?? null;
  }
}

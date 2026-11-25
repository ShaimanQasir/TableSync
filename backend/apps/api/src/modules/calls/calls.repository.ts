import { Injectable } from '@nestjs/common';
import type { CallKind } from '@tablesync/contracts';
import { olderThan, toPage } from '../../common/http/pagination';
import type { Prisma } from '../../database/generated/client';
import { PrismaService } from '../../database/prisma.service';

const CALL_SELECT = {
  id: true, kind: true, note: true, createdAt: true, claimedAt: true, resolvedAt: true,
  claimedBy: { select: { id: true, fullName: true } },
} satisfies Prisma.StaffCallSelect;

@Injectable()
export class CallsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.db;
  }

  findOpenOfKind(guestId: string, kind: CallKind) {
    return this.db.staffCall.findFirst({ where: { guestId, kind, resolvedAt: null }, select: CALL_SELECT });
  }

  create(guestId: string, kind: CallKind, note: string | undefined) {
    return this.db.staffCall.create({ data: { guestId, kind, note: note ?? null }, select: CALL_SELECT });
  }

  listForGuest(guestId: string) {
    return this.db.staffCall.findMany({ where: { guestId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 20, select: CALL_SELECT });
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

  async resolve(id: string): Promise<boolean> {
    const { count } = await this.db.staffCall.updateMany({ where: { id, resolvedAt: null }, data: { resolvedAt: new Date() } });
    return count === 1;
  }
}

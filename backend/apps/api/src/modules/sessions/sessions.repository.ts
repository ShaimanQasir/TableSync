import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

export interface LockedSession {
  closed_at: Date | null;
  dining_table_id: string;
}

const BRANCH_SELECT = {
  id: true, name: true, archivedAt: true, selfOpenSessions: true, wifiSsid: true, wifiPassword: true,
  restaurant: { select: { id: true, slug: true, name: true, defaultLocaleCode: true, currencyCode: true } },
} as const;

@Injectable()
export class SessionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findTableByQr(qrToken: string) {
    return this.prisma.db.diningTable.findUnique({
      where: { qrToken },
      select: { id: true, label: true, archivedAt: true, floorArea: { select: { branch: { select: BRANCH_SELECT } } } },
    });
  }

  tableForOpen(id: string) {
    return this.prisma.db.diningTable.findUnique({ where: { id }, select: { id: true, label: true, archivedAt: true, floorArea: { select: { branchId: true } } } });
  }

  findOpenSession(diningTableId: string) {
    return this.prisma.db.tableSession.findFirst({ where: { diningTableId, closedAt: null }, select: { id: true, joinCode: true } });
  }

  createSession(data: { diningTableId: string; openedByUserId: string | null; joinCode: string }) {
    return this.prisma.db.tableSession.create({ data, select: { id: true, joinCode: true, openedAt: true, diningTableId: true } });
  }

  /** Serialises work that must not interleave (for example two guests scanning an empty table at once). */
  async advisoryLock(key: string): Promise<void> {
    await this.prisma.db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
  }

  async lockSession(sessionId: string): Promise<LockedSession | undefined> {
    const rows = await this.prisma.db.$queryRaw<LockedSession[]>`
      SELECT closed_at, dining_table_id FROM table_sessions WHERE id = ${sessionId}::uuid FOR UPDATE`;
    return rows[0];
  }

  countUnsettledPayments(sessionId: string) {
    return this.prisma.db.payment.count({ where: { bill: { sessionId }, confirmedAt: null, failedAt: null } });
  }

  async resolveOpenCalls(sessionId: string): Promise<void> {
    await this.prisma.db.staffCall.updateMany({ where: { guest: { sessionId }, resolvedAt: null }, data: { resolvedAt: new Date() } });
  }

  async closeSession(id: string): Promise<void> {
    await this.prisma.db.tableSession.update({ where: { id }, data: { closedAt: new Date() } });
  }

  async moveSession(id: string, diningTableId: string): Promise<void> {
    await this.prisma.db.tableSession.update({ where: { id }, data: { diningTableId } });
  }

  sessionDetail(id: string) {
    return this.prisma.db.tableSession.findUnique({
      where: { id },
      select: {
        id: true, joinCode: true, openedAt: true, closedAt: true,
        diningTable: { select: { id: true, label: true } },
        guests: {
          orderBy: { joinedAt: 'asc' },
          select: { id: true, displayName: true, seatNo: true, allergens: { select: { allergenCode: true } }, diets: { select: { dietCode: true } } },
        },
        bills: { orderBy: { createdAt: 'asc' }, select: { id: true, lockedAt: true } },
      },
    });
  }

  findGuest(sessionId: string, deviceUuid: string) {
    return this.prisma.db.guest.findUnique({ where: { sessionId_deviceUuid: { sessionId, deviceUuid } }, select: { id: true, seatNo: true } });
  }

  async nextSeatNo(sessionId: string): Promise<number> {
    const { _max } = await this.prisma.db.guest.aggregate({ where: { sessionId }, _max: { seatNo: true } });
    return (_max.seatNo ?? 0) + 1;
  }

  createGuest(data: { sessionId: string; deviceUuid: string; displayName: string; seatNo: number; allergens: string[]; diets: string[] }) {
    const { allergens, diets, ...guest } = data;
    return this.prisma.db.guest.create({
      data: {
        ...guest,
        allergens: { create: allergens.map((allergenCode) => ({ allergenCode })) },
        diets: { create: diets.map((dietCode) => ({ dietCode })) },
      },
      select: { id: true, displayName: true, seatNo: true },
    });
  }

  async renameGuest(id: string, displayName: string): Promise<void> {
    await this.prisma.db.guest.update({ where: { id }, data: { displayName } });
  }

  /** Replaces whichever lists are given and leaves the other untouched. */
  async updatePreferences(guestId: string, allergens: string[] | undefined, diets: string[] | undefined): Promise<void> {
    const db = this.prisma.db;
    if (allergens) {
      await db.guestAllergen.deleteMany({ where: { guestId } });
      await db.guestAllergen.createMany({ data: allergens.map((allergenCode) => ({ guestId, allergenCode })) });
    }
    if (diets) {
      await db.guestDiet.deleteMany({ where: { guestId } });
      await db.guestDiet.createMany({ data: diets.map((dietCode) => ({ guestId, dietCode })) });
    }
  }

  /** Everything the guest app needs about its own session in one nested query. */
  guestContext(guestId: string) {
    return this.prisma.db.guest.findUnique({
      where: { id: guestId },
      select: {
        id: true, displayName: true, seatNo: true,
        allergens: { select: { allergenCode: true } },
        diets: { select: { dietCode: true } },
        session: {
          select: {
            id: true, closedAt: true,
            diningTable: { select: { id: true, label: true, floorArea: { select: { branch: { select: BRANCH_SELECT } } } } },
          },
        },
      },
    });
  }
}

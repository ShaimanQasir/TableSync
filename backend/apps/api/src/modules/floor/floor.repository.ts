import { Injectable } from '@nestjs/common';
import type { TableStatus } from '@tablesync/contracts';
import type { Prisma } from '../../database/generated/client';
import { PrismaService } from '../../database/prisma.service';

const TABLE_SELECT = {
  id: true, floorAreaId: true, label: true, seats: true, posX: true, posY: true, width: true, height: true, shape: true,
} satisfies Prisma.DiningTableSelect;

export interface TableStatusRow {
  dining_table_id: string;
  branch_id: string;
  session_id: string | null;
  status: TableStatus;
}

@Injectable()
export class FloorRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Areas with their active tables in one nested query: two statements regardless of table count. */
  areasWithTables(branchId: string) {
    return this.prisma.db.floorArea.findMany({
      where: { branchId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, sortOrder: true, tables: { where: { archivedAt: null }, orderBy: { label: 'asc' }, select: TABLE_SELECT } },
    });
  }

  /** Status of every table of a branch from the v_table_status view (one query). */
  statusesOfBranch(branchId: string) {
    return this.prisma.db.$queryRaw<TableStatusRow[]>`
      SELECT dining_table_id, branch_id, session_id, status FROM v_table_status WHERE branch_id = ${branchId}::uuid`;
  }

  async statusOfTable(tableId: string): Promise<TableStatusRow | undefined> {
    const rows = await this.prisma.db.$queryRaw<TableStatusRow[]>`
      SELECT dining_table_id, branch_id, session_id, status FROM v_table_status WHERE dining_table_id = ${tableId}::uuid`;
    return rows[0];
  }

  createArea(branchId: string, data: { name: string; sortOrder: number }) {
    return this.prisma.db.floorArea.create({ data: { ...data, branchId }, select: { id: true, name: true, sortOrder: true } });
  }

  updateArea(id: string, data: Prisma.FloorAreaUpdateInput) {
    return this.prisma.db.floorArea.update({ where: { id }, data, select: { id: true, name: true, sortOrder: true } });
  }

  countTablesInArea(areaId: string) {
    return this.prisma.db.diningTable.count({ where: { floorAreaId: areaId } });
  }

  async deleteArea(id: string): Promise<void> {
    await this.prisma.db.floorArea.delete({ where: { id } });
  }

  branchIdOfArea(areaId: string) {
    return this.prisma.db.floorArea.findUnique({ where: { id: areaId }, select: { branchId: true } });
  }

  createTable(floorAreaId: string, qrToken: string, data: Omit<Prisma.DiningTableUncheckedCreateInput, 'floorAreaId' | 'qrToken'>) {
    return this.prisma.db.diningTable.create({ data: { ...data, floorAreaId, qrToken }, select: TABLE_SELECT });
  }

  updateTable(id: string, data: Prisma.DiningTableUncheckedUpdateInput) {
    return this.prisma.db.diningTable.update({ where: { id }, data, select: TABLE_SELECT });
  }

  setQrToken(id: string, qrToken: string) {
    return this.prisma.db.diningTable.update({ where: { id }, data: { qrToken }, select: { id: true, qrToken: true } });
  }

  /** Table plus the restaurant slug, enough to build the guest URL printed on the QR card. */
  tableWithSlug(id: string) {
    return this.prisma.db.diningTable.findUnique({
      where: { id },
      select: { id: true, label: true, qrToken: true, archivedAt: true, floorArea: { select: { branch: { select: { restaurant: { select: { slug: true } } } } } } },
    });
  }

  hasOpenSession(tableId: string) {
    return this.prisma.db.tableSession.count({ where: { diningTableId: tableId, closedAt: null } });
  }

  async archiveTable(id: string): Promise<void> {
    await this.prisma.db.diningTable.update({ where: { id }, data: { archivedAt: new Date() } });
  }

  /** Table and branch of a session, for routing realtime events. */
  async locateSession(sessionId: string): Promise<{ tableId: string; branchId: string } | undefined> {
    const session = await this.prisma.db.tableSession.findUnique({
      where: { id: sessionId },
      select: { diningTableId: true, diningTable: { select: { floorArea: { select: { branchId: true } } } } },
    });
    return session ? { tableId: session.diningTableId, branchId: session.diningTable.floorArea.branchId } : undefined;
  }

  branchWithSlug(branchId: string) {
    return this.prisma.db.branch.findUnique({ where: { id: branchId }, select: { name: true, restaurant: { select: { slug: true } } } });
  }

  qrCardRows(branchId: string) {
    return this.prisma.db.diningTable.findMany({
      where: { archivedAt: null, floorArea: { branchId } },
      orderBy: [{ floorArea: { sortOrder: 'asc' } }, { label: 'asc' }],
      select: { id: true, label: true, qrToken: true, floorArea: { select: { name: true } } },
    });
  }
}

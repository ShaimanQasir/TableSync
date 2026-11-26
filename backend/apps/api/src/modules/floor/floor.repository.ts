import { Injectable } from '@nestjs/common';
import type { TableStatus } from '@tablesync/contracts';
import type { Prisma } from '../../database/generated/client';
import { PrismaService } from '../../database/prisma.service';
import type { QrImage } from './qr/qr-image.service';

const TABLE_SELECT = {
  id: true, floorAreaId: true, label: true, seats: true, posX: true, posY: true, width: true, height: true, shape: true,
} satisfies Prisma.DiningTableSelect;

const AREA_SELECT = { id: true, name: true, sortOrder: true } satisfies Prisma.FloorAreaSelect;

const QR_IMAGE_SELECT = { targetUrl: true, imageUrl: true, storage: true, publicId: true } satisfies Prisma.TableQrImageSelect;

/** Everything needed to build a table's QR card: its code and picture, and the restaurant slug for the guest address. */
const QR_TABLE_SELECT = {
  id: true, label: true, seats: true, qrToken: true, archivedAt: true,
  qrImage: { select: QR_IMAGE_SELECT },
  floorArea: { select: { name: true, branch: { select: { restaurant: { select: { slug: true } } } } } },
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

  /** Active areas with their active tables in one nested query: two statements regardless of table count. */
  areasWithTables(branchId: string) {
    return this.prisma.db.floorArea.findMany({
      where: { branchId, archivedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { ...AREA_SELECT, tables: { where: { archivedAt: null }, orderBy: { label: 'asc' }, select: TABLE_SELECT } },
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
    return this.prisma.db.floorArea.create({ data: { ...data, branchId }, select: AREA_SELECT });
  }

  updateArea(id: string, data: Prisma.FloorAreaUpdateInput) {
    return this.prisma.db.floorArea.update({ where: { id, archivedAt: null }, data, select: AREA_SELECT });
  }

  /** Locks an active area until the transaction ends, so tables cannot be added to it while it is being removed. */
  async lockArea(id: string): Promise<boolean> {
    const rows = await this.prisma.db.$queryRaw<{ id: string }[]>`
      SELECT id FROM floor_areas WHERE id = ${id}::uuid AND archived_at IS NULL FOR UPDATE`;
    return rows.length > 0;
  }

  async countTablesInArea(areaId: string): Promise<{ active: number; total: number }> {
    const [active, total] = await Promise.all([
      this.prisma.db.diningTable.count({ where: { floorAreaId: areaId, archivedAt: null } }),
      this.prisma.db.diningTable.count({ where: { floorAreaId: areaId } }),
    ]);
    return { active, total };
  }

  async archiveArea(id: string): Promise<void> {
    await this.prisma.db.floorArea.update({ where: { id }, data: { archivedAt: new Date() } });
  }

  async deleteArea(id: string): Promise<void> {
    await this.prisma.db.floorArea.delete({ where: { id } });
  }

  branchIdOfArea(areaId: string) {
    return this.prisma.db.floorArea.findUnique({ where: { id: areaId, archivedAt: null }, select: { branchId: true } });
  }

  createTable(floorAreaId: string, qrToken: string, data: Omit<Prisma.DiningTableUncheckedCreateInput, 'floorAreaId' | 'qrToken' | 'qrImage'>) {
    return this.prisma.db.diningTable.create({ data: { ...data, floorAreaId, qrToken }, select: TABLE_SELECT });
  }

  updateTable(id: string, data: Prisma.DiningTableUncheckedUpdateInput) {
    return this.prisma.db.diningTable.update({ where: { id, archivedAt: null }, data, select: TABLE_SELECT });
  }

  async setQrToken(id: string, qrToken: string): Promise<void> {
    await this.prisma.db.diningTable.update({ where: { id }, data: { qrToken } });
  }

  qrTable(id: string) {
    return this.prisma.db.diningTable.findUnique({ where: { id }, select: QR_TABLE_SELECT });
  }

  qrTablesOfBranch(branchId: string) {
    return this.prisma.db.diningTable.findMany({
      where: { archivedAt: null, floorArea: { branchId } },
      orderBy: [{ floorArea: { sortOrder: 'asc' } }, { label: 'asc' }],
      select: QR_TABLE_SELECT,
    });
  }

  async saveQrImage(diningTableId: string, image: QrImage): Promise<void> {
    await this.prisma.db.tableQrImage.upsert({
      where: { diningTableId },
      create: { diningTableId, ...image },
      update: { ...image, createdAt: new Date() },
    });
  }

  async deleteQrImage(diningTableId: string): Promise<QrImage | null> {
    const image = await this.prisma.db.tableQrImage.findUnique({ where: { diningTableId }, select: QR_IMAGE_SELECT });
    if (image) await this.prisma.db.tableQrImage.delete({ where: { diningTableId } });
    return image;
  }

  async isActiveTable(id: string): Promise<boolean> {
    return (await this.prisma.db.diningTable.count({ where: { id, archivedAt: null } })) > 0;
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
}

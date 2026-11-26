import { randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ERROR_CODES, rooms, SOCKET_EVENTS } from '@tablesync/contracts';
import { DomainEvents } from '../../common/events/domain-events.service';
import { conflict, notFound, unprocessable } from '../../common/errors/app-error';
import { APP_CONFIG, type AppConfig } from '../../config/app-config';
import { isUniqueViolation } from '../../database/db-errors';
import { PrismaService } from '../../database/prisma.service';
import type { CreateAreaDto, CreateTableDto, UpdateAreaDto, UpdateTableDto } from './floor.dto';
import { FloorRepository } from './floor.repository';
import { QrImageService } from './qr/qr-image.service';

type QrTable = NonNullable<Awaited<ReturnType<FloorRepository['qrTable']>>>;

/** How many QR images may be made at the same time when a whole branch is missing them. */
const QR_BATCH = 4;
const DUPLICATE_AREA = 'An area with this name already exists in this branch';
const DUPLICATE_TABLE = 'A table with this label already exists in this area';

@Injectable()
export class FloorService {
  private readonly logger = new Logger(FloorService.name);

  constructor(
    private readonly repo: FloorRepository,
    private readonly prisma: PrismaService,
    private readonly events: DomainEvents,
    private readonly qrImages: QrImageService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** The live floor map: areas, tables and each table's derived status, in two queries. */
  async getFloor(branchId: string) {
    const [areas, statuses] = await Promise.all([this.repo.areasWithTables(branchId), this.repo.statusesOfBranch(branchId)]);
    const byTable = new Map(statuses.map((s) => [s.dining_table_id, s]));
    return {
      areas: areas.map((area) => ({
        ...area,
        tables: area.tables.map((t) => ({ ...t, status: byTable.get(t.id)?.status ?? 'FREE', sessionId: byTable.get(t.id)?.session_id ?? null })),
      })),
    };
  }

  createArea(branchId: string, dto: CreateAreaDto) {
    return unique(this.repo.createArea(branchId, dto), DUPLICATE_AREA);
  }

  updateArea(areaId: string, dto: UpdateAreaDto) {
    return unique(this.repo.updateArea(areaId, dto), DUPLICATE_AREA);
  }

  /** An area without tables is deleted; one that used to hold tables is archived so past orders keep their history. */
  async deleteArea(areaId: string): Promise<void> {
    await this.prisma.transaction(async () => {
      if (!(await this.repo.lockArea(areaId))) throw notFound('Area');
      const tables = await this.repo.countTablesInArea(areaId);
      if (tables.active > 0) throw conflict(ERROR_CODES.CONFLICT, 'Remove the tables of this area first');
      await (tables.total > 0 ? this.repo.archiveArea(areaId) : this.repo.deleteArea(areaId));
    });
  }

  /** Creates the table and, once it is saved, its QR code picture. */
  async createTable(areaId: string, dto: CreateTableDto) {
    const table = await unique(
      this.prisma.transaction(async () => {
        if (!(await this.repo.lockArea(areaId))) throw notFound('Area');
        const created = await this.repo.createTable(areaId, newQrToken(), dto);
        this.publishTableStatus(created.id);
        return created;
      }),
      DUPLICATE_TABLE,
    );
    const { url, imageUrl, storage } = await this.getQr(table.id);
    return { ...table, qr: { url, imageUrl, storage } };
  }

  async updateTable(tableId: string, branchId: string, dto: UpdateTableDto) {
    if (dto.floorAreaId) {
      const target = await this.repo.branchIdOfArea(dto.floorAreaId);
      if (target?.branchId !== branchId) throw unprocessable(ERROR_CODES.UNKNOWN_REFERENCE, 'The target area is not part of this branch');
    }
    const table = await unique(this.repo.updateTable(tableId, dto), DUPLICATE_TABLE);
    this.publishTableStatus(tableId);
    return table;
  }

  /** Removes a table from the floor. Its QR code stops working and its picture is deleted; past orders stay. */
  async archiveTable(tableId: string, branchId: string): Promise<void> {
    const image = await this.prisma.transaction(async () => {
      await this.lockActiveTable(tableId);
      if ((await this.repo.hasOpenSession(tableId)) > 0) throw conflict(ERROR_CODES.SESSION_ALREADY_OPEN, 'Close the open session before removing this table');
      await this.repo.archiveTable(tableId);
      this.prisma.afterCommit(() =>
        this.events.broadcast(SOCKET_EVENTS.TABLE_STATUS_CHANGED, [rooms.branchFloor(branchId)], { tableId, status: 'FREE', sessionId: null }),
      );
      return this.repo.deleteQrImage(tableId);
    });
    await this.qrImages.discard(image);
  }

  async getQr(tableId: string) {
    const table = await this.repo.qrTable(tableId);
    if (!table || table.archivedAt) throw notFound('Table');
    return this.qrView(table);
  }

  /** Rotating invalidates every printed code of this table, for example after one was photographed and abused. */
  async rotateQr(tableId: string) {
    const before = await this.repo.qrTable(tableId);
    if (!before || before.archivedAt) throw notFound('Table');
    await this.repo.setQrToken(tableId, newQrToken());
    const after = await this.getQr(tableId);
    await this.qrImages.discard(before.qrImage);
    return after;
  }

  /** One printable card per active table. Missing pictures are made on the way, a few at a time. */
  async qrCards(branchId: string) {
    const tables = await this.repo.qrTablesOfBranch(branchId);
    const cards: Awaited<ReturnType<FloorService['qrView']>>[] = [];
    for (let i = 0; i < tables.length; i += QR_BATCH) {
      cards.push(...(await Promise.all(tables.slice(i, i + QR_BATCH).map((t) => this.qrView(t)))));
    }
    return cards;
  }

  /** Serialises changes to one table (seating, moving, removing) and fails if it has been removed. Call inside a transaction. */
  async lockActiveTable(tableId: string): Promise<void> {
    await this.prisma.advisoryLock(`table:${tableId}`);
    if (!(await this.repo.isActiveTable(tableId))) throw notFound('Table');
  }

  async locateSession(sessionId: string): Promise<{ tableId: string; branchId: string }> {
    const located = await this.repo.locateSession(sessionId);
    if (!located) throw notFound('Session');
    return located;
  }

  /** Pushes a table's new status to the floor map once the surrounding transaction has committed. */
  publishTableStatus(tableId: string): void {
    this.prisma.afterCommit(() => {
      this.repo.statusOfTable(tableId).then((row) => {
        if (!row) return;
        const message = { tableId, status: row.status, sessionId: row.session_id };
        this.events.broadcast(SOCKET_EVENTS.TABLE_STATUS_CHANGED, [rooms.branchFloor(row.branch_id), ...(row.session_id ? [rooms.session(row.session_id)] : [])], message);
      }).catch((err: Error) => this.logger.warn(`Could not publish status of table ${tableId}: ${err.message}`));
    });
  }

  /** The table's guest address and the stored picture of it. */
  private async qrView(table: QrTable) {
    const url = `${this.config.PUBLIC_WEB_URL}/r/${table.floorArea.branch.restaurant.slug}/t/${table.qrToken}`;
    const image = await this.qrImages.ensure({ tableId: table.id, qrToken: table.qrToken, targetUrl: url, current: table.qrImage });
    return {
      tableId: table.id, label: table.label, seats: table.seats, area: table.floorArea.name,
      qrToken: table.qrToken, url, imageUrl: image.imageUrl, storage: image.storage,
    };
  }
}

/** 128 random bits, URL-safe: unguessable, so a table cannot be found by trying codes. */
const newQrToken = (): string => randomBytes(16).toString('base64url');

/** Turns a database uniqueness failure into a message a manager understands. */
async function unique<T>(write: Promise<T>, message: string): Promise<T> {
  try {
    return await write;
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict(ERROR_CODES.CONFLICT, message);
    throw err;
  }
}

import { randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ERROR_CODES, rooms, SOCKET_EVENTS } from '@tablesync/contracts';
import { DomainEvents } from '../../common/events/domain-events.service';
import { conflict, notFound, unprocessable } from '../../common/errors/app-error';
import { APP_CONFIG, type AppConfig } from '../../config/app-config';
import { PrismaService } from '../../database/prisma.service';
import type { CreateAreaDto, CreateTableDto, UpdateAreaDto, UpdateTableDto } from './floor.dto';
import { FloorRepository } from './floor.repository';

@Injectable()
export class FloorService {
  private readonly logger = new Logger(FloorService.name);

  constructor(
    private readonly repo: FloorRepository,
    private readonly prisma: PrismaService,
    private readonly events: DomainEvents,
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
    return this.repo.createArea(branchId, dto);
  }

  updateArea(areaId: string, dto: UpdateAreaDto) {
    return this.repo.updateArea(areaId, dto);
  }

  async deleteArea(areaId: string): Promise<void> {
    if ((await this.repo.countTablesInArea(areaId)) > 0) throw conflict(ERROR_CODES.CONFLICT, 'Remove or archive the tables of this area first');
    await this.repo.deleteArea(areaId);
  }

  createTable(areaId: string, dto: CreateTableDto) {
    return this.repo.createTable(areaId, newQrToken(), dto);
  }

  async updateTable(tableId: string, branchId: string, dto: UpdateTableDto) {
    if (dto.floorAreaId) {
      const target = await this.repo.branchIdOfArea(dto.floorAreaId);
      if (target?.branchId !== branchId) throw unprocessable(ERROR_CODES.UNKNOWN_REFERENCE, 'The target area is not part of this branch');
    }
    return this.repo.updateTable(tableId, dto);
  }

  async archiveTable(tableId: string): Promise<void> {
    if ((await this.repo.hasOpenSession(tableId)) > 0) throw conflict(ERROR_CODES.SESSION_ALREADY_OPEN, 'Close the open session before archiving this table');
    await this.repo.archiveTable(tableId);
  }

  async getQr(tableId: string) {
    const table = await this.repo.tableWithSlug(tableId);
    if (!table) throw notFound('Table');
    return this.qrView(table.floorArea.branch.restaurant.slug, table.id, table.label, table.qrToken);
  }

  /** Rotating invalidates every printed code of this table, for example after one was photographed and abused. */
  async rotateQr(tableId: string) {
    await this.repo.setQrToken(tableId, newQrToken());
    return this.getQr(tableId);
  }

  async qrCards(branchId: string) {
    const [branch, tables] = await Promise.all([this.repo.branchWithSlug(branchId), this.repo.qrCardRows(branchId)]);
    if (!branch) throw notFound('Branch');
    return tables.map((t) => ({ ...this.qrView(branch.restaurant.slug, t.id, t.label, t.qrToken), area: t.floorArea.name }));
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

  private qrView(slug: string, tableId: string, label: string, qrToken: string) {
    return { tableId, label, qrToken, url: `${this.config.PUBLIC_WEB_URL}/r/${slug}/t/${qrToken}` };
  }
}

/** 128 random bits, URL-safe: unguessable, so a table cannot be found by trying codes. */
const newQrToken = (): string => randomBytes(16).toString('base64url');

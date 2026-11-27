import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ERROR_CODES, rooms, SOCKET_EVENTS } from '@tablesync/contracts';
import { TokenService } from '../../common/auth/token.service';
import { AppError, conflict, notFound, unprocessable } from '../../common/errors/app-error';
import { DomainEvents, SESSION_CLOSED_TOPIC } from '../../common/events/domain-events.service';
import { isUniqueViolation } from '../../database/db-errors';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { FloorService } from '../floor/floor.service';
import { ReferenceService } from '../reference/reference.service';
import type { JoinSessionDto, PreferencesDto, WalkInGuestDto } from './sessions.dto';
import { SessionsRepository } from './sessions.repository';

/** No 0/O/1/I so a code read aloud or typed from a receipt is not misread. */
const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newJoinCode = (): string => Array.from({ length: 6 }, () => JOIN_CODE_ALPHABET[randomInt(JOIN_CODE_ALPHABET.length)]).join('');
const sameCode = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

type Branch = NonNullable<Awaited<ReturnType<SessionsRepository['findTableByQr']>>>['floorArea']['branch'];

const wifiOf = (b: Branch) => (b.wifiSsid && b.wifiPassword ? { ssid: b.wifiSsid, password: b.wifiPassword } : null);

@Injectable()
export class SessionsService {
  constructor(
    private readonly repo: SessionsRepository,
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly reference: ReferenceService,
    private readonly floor: FloorService,
    private readonly events: DomainEvents,
    private readonly audit: AuditService,
  ) {}

  /** Public landing data for a scanned QR code. Reveals nothing about the session itself. */
  async describeTable(qrToken: string) {
    const table = await this.repo.findTableByQr(qrToken);
    const branch = table?.floorArea.branch;
    if (!table || table.archivedAt || !branch || branch.archivedAt) throw notFound('Table');
    const open = await this.repo.findOpenSession(table.id);
    return {
      table: { id: table.id, label: table.label },
      branch: { id: branch.id, name: branch.name, selfOpenSessions: branch.selfOpenSessions },
      restaurant: branch.restaurant,
      sessionOpen: open !== null,
    };
  }

  /** Guest scans, optionally enters the waiter's code, and receives a session token. */
  async join(dto: JoinSessionDto) {
    await this.assertPreferences(dto.allergens ?? [], dto.diets ?? []);
    const table = await this.repo.findTableByQr(dto.qrToken);
    const branch = table?.floorArea.branch;
    if (!table || table.archivedAt || !branch || branch.archivedAt) throw notFound('Table');

    const { session, guest } = await this.prisma.transaction(async () => {
      await this.floor.lockActiveTable(table.id);
      let open = await this.repo.findOpenSession(table.id);
      if (!open) {
        if (!branch.selfOpenSessions) throw conflict(ERROR_CODES.TABLE_NOT_SEATED, 'Ask a waiter to open your table first');
        open = await this.repo.createSession({ diningTableId: table.id, openedByUserId: null, joinCode: newJoinCode() });
        this.floor.publishTableStatus(table.id);
      } else if (!branch.selfOpenSessions && !(dto.joinCode && sameCode(dto.joinCode, open.joinCode))) {
        throw new AppError(403, ERROR_CODES.JOIN_CODE_INVALID, 'The table code is missing or incorrect');
      }
      return { session: open, guest: await this.upsertGuest(open.id, dto) };
    });

    return {
      token: await this.tokens.signGuest(guest.id, session.id),
      guest,
      session: { id: session.id },
      table: { id: table.id, label: table.label },
      branch: { id: branch.id, name: branch.name, wifi: wifiOf(branch), gamesEnabled: branch.gamesEnabled },
      restaurant: branch.restaurant,
    };
  }

  /** Staff opens a table for seated guests and receives the code to share with them. */
  async open(tableId: string, restaurantId: string, userId: string) {
    const table = await this.repo.tableForOpen(tableId);
    if (!table || table.archivedAt) throw notFound('Table');
    try {
      return await this.prisma.transaction(async () => {
        await this.floor.lockActiveTable(tableId);
        const session = await this.repo.createSession({ diningTableId: tableId, openedByUserId: userId, joinCode: newJoinCode() });
        await this.audit.record({ restaurantId, actorUserId: userId, action: 'session.open', entityType: 'session', entityId: session.id });
        this.floor.publishTableStatus(tableId);
        return { id: session.id, tableId, tableLabel: table.label, joinCode: session.joinCode, openedAt: session.openedAt };
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict(ERROR_CODES.SESSION_ALREADY_OPEN, 'This table already has an open session');
      throw err;
    }
  }

  async detail(sessionId: string) {
    const session = await this.repo.sessionDetail(sessionId);
    if (!session) throw notFound('Session');
    return {
      id: session.id, joinCode: session.joinCode, openedAt: session.openedAt, closedAt: session.closedAt, table: session.diningTable,
      guests: session.guests.map((g) => ({ id: g.id, displayName: g.displayName, seatNo: g.seatNo, allergens: g.allergens.map((a) => a.allergenCode), diets: g.diets.map((d) => d.dietCode) })),
      bills: session.bills,
    };
  }

  /** Closing needs the session row locked, so it cannot race with an order or payment that is being written. */
  async close(sessionId: string, restaurantId: string, userId: string): Promise<void> {
    await this.prisma.transaction(async () => {
      const session = await this.repo.lockSession(sessionId);
      if (!session) throw notFound('Session');
      if (session.closed_at) throw conflict(ERROR_CODES.SESSION_CLOSED, 'This table session is already closed');
      if ((await this.repo.countUnsettledPayments(sessionId)) > 0) {
        throw conflict(ERROR_CODES.CONFLICT, 'Confirm or reject the pending payments before closing the table');
      }
      if ((await this.repo.countUnbilledServiceRequests(sessionId)) > 0) {
        throw conflict(ERROR_CODES.CONFLICT, 'Open a bill for the delivered service requests before closing the table');
      }
      await this.repo.resolveOpenCalls(sessionId);
      await this.repo.closeSession(sessionId);
      await this.audit.record({ restaurantId, actorUserId: userId, action: 'session.close', entityType: 'session', entityId: sessionId });
      this.events.emit(SESSION_CLOSED_TOPIC, { sessionId });
      this.floor.publishTableStatus(session.dining_table_id);
    });
  }

  /** Moves a seated party to another free table of the same branch. */
  async move(sessionId: string, targetTableId: string, branchId: string, restaurantId: string, userId: string): Promise<void> {
    const target = await this.repo.tableForOpen(targetTableId);
    if (!target || target.archivedAt || target.floorArea.branchId !== branchId) {
      throw unprocessable(ERROR_CODES.UNKNOWN_REFERENCE, 'The target table is not part of this branch');
    }
    try {
      await this.prisma.transaction(async () => {
        const session = await this.repo.lockSession(sessionId);
        if (!session) throw notFound('Session');
        if (session.closed_at) throw conflict(ERROR_CODES.SESSION_CLOSED, 'This table session is closed');
        await this.floor.lockActiveTable(targetTableId);
        await this.repo.moveSession(sessionId, targetTableId);
        await this.audit.record({ restaurantId, actorUserId: userId, action: 'session.move', entityType: 'session', entityId: sessionId, payload: { from: session.dining_table_id, to: targetTableId } });
        this.floor.publishTableStatus(session.dining_table_id);
        this.floor.publishTableStatus(targetTableId);
        this.events.broadcast(SOCKET_EVENTS.TABLE_STATUS_CHANGED, [rooms.session(sessionId)], { tableId: targetTableId, sessionId });
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict(ERROR_CODES.SESSION_ALREADY_OPEN, 'The target table already has an open session');
      throw err;
    }
  }

  /** Staff adds a guest who has no phone, so orders can still be taken on their behalf. */
  async addWalkIn(sessionId: string, dto: WalkInGuestDto) {
    await this.assertPreferences(dto.allergens, dto.diets);
    return this.prisma.transaction(async () => {
      const session = await this.repo.lockSession(sessionId);
      if (!session) throw notFound('Session');
      if (session.closed_at) throw conflict(ERROR_CODES.SESSION_CLOSED, 'This table session is closed');
      return this.repo.createGuest({ sessionId, deviceUuid: randomUUID(), displayName: dto.displayName, seatNo: await this.repo.nextSeatNo(sessionId), allergens: dto.allergens, diets: dto.diets });
    });
  }

  async guestContext(guestId: string) {
    const guest = await this.repo.guestContext(guestId);
    if (!guest) throw notFound('Guest');
    const { diningTable } = guest.session;
    const branch = diningTable.floorArea.branch;
    return {
      guest: { id: guest.id, displayName: guest.displayName, seatNo: guest.seatNo, allergens: guest.allergens.map((a) => a.allergenCode).sort(), diets: guest.diets.map((d) => d.dietCode).sort() },
      session: { id: guest.session.id, open: guest.session.closedAt === null },
      table: { id: diningTable.id, label: diningTable.label },
      branch: { id: branch.id, name: branch.name, wifi: wifiOf(branch), gamesEnabled: branch.gamesEnabled },
      restaurant: branch.restaurant,
    };
  }

  async updatePreferences(guestId: string, dto: PreferencesDto) {
    await this.assertPreferences(dto.allergens, dto.diets);
    await this.prisma.transaction(async () => {
      if (dto.displayName !== undefined) await this.repo.renameGuest(guestId, dto.displayName);
      await this.repo.updatePreferences(guestId, dto.allergens, dto.diets);
    });
    return { allergens: dto.allergens, diets: dto.diets };
  }

  /** A returning device keeps its seat; a new one takes the next seat number. Runs under the table advisory lock. */
  private async upsertGuest(sessionId: string, dto: { deviceUuid: string; displayName?: string | undefined; allergens?: string[] | undefined; diets?: string[] | undefined }) {
    const existing = await this.repo.findGuest(sessionId, dto.deviceUuid);
    if (existing) {
      if (dto.displayName !== undefined) await this.repo.renameGuest(existing.id, dto.displayName);
      if (dto.allergens !== undefined || dto.diets !== undefined) await this.repo.updatePreferences(existing.id, dto.allergens, dto.diets);
      return { id: existing.id, displayName: dto.displayName ?? existing.displayName, seatNo: existing.seatNo };
    }
    const seatNo = await this.repo.nextSeatNo(sessionId);
    return this.repo.createGuest({ sessionId, deviceUuid: dto.deviceUuid, displayName: dto.displayName ?? `Guest ${seatNo}`, seatNo, allergens: dto.allergens ?? [], diets: dto.diets ?? [] });
  }

  private async assertPreferences(allergens: string[], diets: string[]): Promise<void> {
    await this.reference.assertKnown('allergens', allergens);
    await this.reference.assertKnown('diets', diets);
  }
}

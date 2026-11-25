import { Injectable } from '@nestjs/common';
import { ERROR_CODES, rooms, SOCKET_EVENTS, type CallKind } from '@tablesync/contracts';
import { conflict, notFound } from '../../common/errors/app-error';
import { DomainEvents } from '../../common/events/domain-events.service';
import { PrismaService } from '../../database/prisma.service';
import { FloorService } from '../floor/floor.service';
import { CallsRepository } from './calls.repository';

@Injectable()
export class CallsService {
  constructor(
    private readonly repo: CallsRepository,
    private readonly prisma: PrismaService,
    private readonly floor: FloorService,
    private readonly events: DomainEvents,
  ) {}

  /**
   * A guest calls staff. Asking again for something already requested returns the open call instead of stacking
   * duplicates, so a nervous guest tapping repeatedly produces one alert on the floor.
   */
  async create(guestId: string, sessionId: string, kind: CallKind, note: string | undefined) {
    const open = await this.repo.findOpenOfKind(guestId, kind);
    if (open) return { call: open, created: false };
    const call = await this.prisma.transaction(async () => {
      const created = await this.repo.create(guestId, kind, note);
      await this.announce(sessionId, SOCKET_EVENTS.CALL_CREATED, created);
      return created;
    });
    return { call, created: true };
  }

  listForGuest(guestId: string) {
    return this.repo.listForGuest(guestId);
  }

  async listForBranch(branchId: string, state: 'open' | 'all', limit: number, cursor: string | undefined) {
    const page = await this.repo.listForBranch(branchId, state, limit, cursor);
    return {
      items: page.items.map(({ guest, ...call }) => ({ ...call, guest: { displayName: guest.displayName, seatNo: guest.seatNo }, tableLabel: guest.session.diningTable.label })),
      nextCursor: page.nextCursor,
    };
  }

  async claim(callId: string, userId: string) {
    return this.prisma.transaction(async () => {
      if (!(await this.repo.claim(callId, userId))) {
        const call = await this.repo.get(callId);
        throw conflict(call?.resolvedAt ? ERROR_CODES.ILLEGAL_TRANSITION : ERROR_CODES.CALL_ALREADY_CLAIMED, call?.resolvedAt ? 'This call was already resolved' : 'Another staff member already claimed this call');
      }
      return this.publishUpdate(callId);
    });
  }

  async resolve(callId: string) {
    return this.prisma.transaction(async () => {
      if (!(await this.repo.resolve(callId))) throw conflict(ERROR_CODES.ILLEGAL_TRANSITION, 'This call was already resolved');
      return this.publishUpdate(callId);
    });
  }

  private async publishUpdate(callId: string) {
    const call = await this.repo.get(callId);
    if (!call) throw notFound('Call');
    const { guest, ...view } = call;
    await this.announce(guest.sessionId, SOCKET_EVENTS.CALL_UPDATED, view);
    return view;
  }

  private async announce(sessionId: string, event: typeof SOCKET_EVENTS.CALL_CREATED | typeof SOCKET_EVENTS.CALL_UPDATED, call: { id: string; kind: CallKind }) {
    const { tableId, branchId } = await this.floor.locateSession(sessionId);
    this.events.broadcast(event, [rooms.branchFloor(branchId), rooms.session(sessionId)], { callId: call.id, kind: call.kind, tableId });
    this.floor.publishTableStatus(tableId);
  }
}

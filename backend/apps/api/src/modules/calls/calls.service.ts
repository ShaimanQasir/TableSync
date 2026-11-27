import { Injectable } from '@nestjs/common';
import { ERROR_CODES, isServiceRequest, rooms, SOCKET_EVENTS, type CallKind } from '@tablesync/contracts';
import { conflict, notFound, unprocessable } from '../../common/errors/app-error';
import { DomainEvents } from '../../common/events/domain-events.service';
import { PrismaService } from '../../database/prisma.service';
import { FloorService } from '../floor/floor.service';
import { AuditService } from '../audit/audit.service';
import { CallsRepository } from './calls.repository';
import { serviceCatalog } from './service-catalog';

@Injectable()
export class CallsService {
  constructor(
    private readonly repo: CallsRepository,
    private readonly prisma: PrismaService,
    private readonly floor: FloorService,
    private readonly events: DomainEvents,
    private readonly audit: AuditService,
  ) {}

  /**
   * A guest calls staff. Asking again for something already requested returns the open call instead of stacking
   * duplicates, so a nervous guest tapping repeatedly produces one alert on the floor.
   */
  async catalog(sessionId: string) {
    const currencyCode = await this.repo.currencyOfSession(sessionId);
    return { currencyCode, items: serviceCatalog(currencyCode) };
  }

  async create(guestId: string, sessionId: string, requestedKind: CallKind | undefined, note: string | undefined, quantity: number, itemKey?: string, expectedPrice?: number) {
    return this.prisma.transaction(async () => {
      if (!(await this.repo.lockOpenSession(sessionId))) throw conflict(ERROR_CODES.SESSION_CLOSED, 'This table session is closed');
      const item = itemKey ? (await this.catalog(sessionId)).items.find((item) => item.key === itemKey) : undefined;
      if (itemKey && !item) throw notFound('Service item');
      if (item && expectedPrice !== item.unitPriceMinor) throw conflict(ERROR_CODES.PRICE_CHANGED, 'This item price has changed. Refresh the list before requesting it');
      if (item && requestedKind && requestedKind !== item.kind) throw unprocessable(ERROR_CODES.VALIDATION_FAILED, 'The request type does not match the selected item');
      const kind = item?.kind ?? requestedKind;
      if (!kind) throw unprocessable(ERROR_CODES.VALIDATION_FAILED, 'Choose a service item');
      const open = await this.repo.findOpenOfKind(guestId, kind, note, itemKey);
      if (open) return { call: open, created: false };
      const created = await this.repo.create(guestId, kind, note, quantity, item);
      await this.announce(sessionId, SOCKET_EVENTS.CALL_CREATED, created);
      return { call: created, created: true };
    });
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

  async resolve(callId: string, requestedPrice: number | undefined, userId: string) {
    return this.prisma.transaction(async () => {
      const call = await this.repo.get(callId);
      if (!call) throw notFound('Call');
      const sessionId = call.guest.sessionId;
      if (!(await this.repo.lockOpenSession(sessionId))) throw conflict(ERROR_CODES.SESSION_CLOSED, 'This table session is closed');
      const unitPriceMinor = call.quotedUnitPriceMinor ?? requestedPrice ?? 0;
      if (call.quotedUnitPriceMinor !== null && requestedPrice !== undefined && requestedPrice !== call.quotedUnitPriceMinor) {
        throw conflict(ERROR_CODES.CONFLICT, 'The price must match the amount shown to the guest');
      }
      if ((!isServiceRequest(call.kind) && unitPriceMinor > 0) || unitPriceMinor * call.quantity > 1_000_000_000) {
        throw unprocessable(ERROR_CODES.VALIDATION_FAILED, 'Only delivered items can be charged, up to 1,000,000,000 minor units per request');
      }
      const billId = unitPriceMinor > 0 ? await this.repo.lockOpenBill(sessionId) : null;
      if (!(await this.repo.resolve(callId, isServiceRequest(call.kind) ? unitPriceMinor : null, billId))) throw conflict(ERROR_CODES.ILLEGAL_TRANSITION, 'This call was already resolved');
      const { branchId } = await this.floor.locateSession(sessionId);
      const branch = await this.prisma.db.branch.findUniqueOrThrow({ where: { id: branchId }, select: { restaurantId: true } });
      await this.audit.record({ restaurantId: branch.restaurantId, actorUserId: userId, action: 'service_request.deliver', entityType: 'call', entityId: callId, payload: { quantity: call.quantity, unitPriceMinor, billId } });
      if (billId) this.events.broadcast(SOCKET_EVENTS.BILL_UPDATED, [rooms.branchFloor(branchId), rooms.session(sessionId)], { billId });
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

import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../database/generated/client';
import { PrismaService } from '../../database/prisma.service';
import { lockOpenSession } from '../../database/session-lock';
import { olderThan, toPage } from '../../common/http/pagination';

const ITEM_SELECT = {
  id: true, dishId: true, quantity: true, unitPriceMinor: true, note: true,
  startedAt: true, readyAt: true, servedAt: true, voidedAt: true, voidReason: true,
  omissions: { select: { ingredientId: true } },
  dish: { select: { translations: { select: { localeCode: true, name: true } } } },
} satisfies Prisma.OrderItemSelect;

export const ORDER_SELECT = {
  id: true, guestId: true, note: true, submittedAt: true, decision: true, decidedAt: true, rejectionReason: true, cancelledAt: true,
  items: { orderBy: { id: 'asc' }, select: ITEM_SELECT },
} satisfies Prisma.OrderSelect;

export type OrderRow = Prisma.OrderGetPayload<{ select: typeof ORDER_SELECT }>;

export interface NewOrder {
  guestId: string;
  clientUuid: string;
  note: string | undefined;
  approvedByUserId: string | null | undefined;
  items: { dishId: string; quantity: number; unitPriceMinor: number; note?: string | undefined; omissions: string[] }[];
}

export interface OrderRouting {
  orderId: string;
  sessionId: string;
  tableId: string;
  branchId: string;
  items: { id: string; stationId: string }[];
}

@Injectable()
export class OrderingRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.db;
  }

  /** The guest, their allergy profile, and the branch/restaurant of their table, in one nested read. */
  guestContext(guestId: string) {
    return this.db.guest.findUnique({
      where: { id: guestId },
      select: {
        id: true, sessionId: true,
        allergens: { select: { allergenCode: true } },
        diets: { select: { dietCode: true } },
        session: {
          select: {
            diningTableId: true,
            diningTable: { select: { floorArea: { select: { branch: { select: { id: true, restaurantId: true, autoApproveOrders: true, restaurant: { select: { defaultLocaleCode: true } } } } } } } },
          },
        },
      },
    });
  }

  lockOpenSession(sessionId: string): Promise<boolean> {
    return lockOpenSession(this.db, sessionId);
  }

  findByClientUuid(guestId: string, clientUuid: string) {
    return this.db.order.findUnique({ where: { guestId_clientUuid: { guestId, clientUuid } }, select: ORDER_SELECT });
  }

  createOrder(order: NewOrder) {
    const approved = order.approvedByUserId !== undefined;
    return this.db.order.create({
      data: {
        guestId: order.guestId,
        clientUuid: order.clientUuid,
        note: order.note ?? null,
        ...(approved ? { decision: 'APPROVED' as const, decidedAt: new Date(), decidedByUserId: order.approvedByUserId } : {}),
        items: {
          create: order.items.map((i) => ({
            dishId: i.dishId, quantity: i.quantity, unitPriceMinor: i.unitPriceMinor, note: i.note ?? null,
            omissions: { create: i.omissions.map((ingredientId) => ({ ingredientId })) },
          })),
        },
      },
      select: ORDER_SELECT,
    });
  }

  getOrder(id: string) {
    return this.db.order.findUnique({ where: { id }, select: ORDER_SELECT });
  }

  /** Orders of one guest or of the whole table, newest first, with items in the same batch of queries. */
  async listForGuest(guestId: string, sessionId: string, scope: 'mine' | 'table', limit: number, cursor: string | undefined) {
    const rows = await this.db.order.findMany({
      where: { guest: scope === 'mine' ? { id: guestId } : { sessionId }, ...olderThan<Prisma.OrderWhereInput>('submittedAt', cursor) },
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: ORDER_SELECT,
    });
    return toPage(rows, limit, (r) => r.submittedAt);
  }

  /** The staff inbox: orders of a branch with who ordered, where, and the guest's allergy profile. */
  async listForBranch(branchId: string, state: 'pending' | 'all', limit: number, cursor: string | undefined) {
    const rows = await this.db.order.findMany({
      where: {
        guest: { session: { diningTable: { floorArea: { branchId } } } },
        ...(state === 'pending' ? { decision: null, cancelledAt: null } : {}),
        ...olderThan<Prisma.OrderWhereInput>('submittedAt', cursor),
      },
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: {
        ...ORDER_SELECT,
        guest: {
          select: {
            displayName: true, seatNo: true,
            allergens: { select: { allergenCode: true } },
            diets: { select: { dietCode: true } },
            session: { select: { diningTable: { select: { label: true } } } },
          },
        },
      },
    });
    return toPage(rows, limit, (r) => r.submittedAt);
  }

  /** Atomic decision: succeeds only while the order is still undecided and not cancelled. */
  async decide(orderId: string, data: { decision: 'APPROVED' | 'REJECTED'; userId: string; reason?: string }): Promise<boolean> {
    const { count } = await this.db.order.updateMany({
      where: { id: orderId, decision: null, cancelledAt: null },
      data: { decision: data.decision, decidedAt: new Date(), decidedByUserId: data.userId, rejectionReason: data.reason ?? null },
    });
    return count === 1;
  }

  /** Locks every item of the order so a kitchen "start" and a guest "cancel" cannot both win. */
  async lockItems(orderId: string): Promise<void> {
    await this.db.$queryRaw`SELECT id FROM order_items WHERE order_id = ${orderId}::uuid FOR UPDATE`;
  }

  countStartedItems(orderId: string) {
    return this.db.orderItem.count({ where: { orderId, startedAt: { not: null } } });
  }

  async cancel(orderId: string, guestId: string): Promise<boolean> {
    const { count } = await this.db.order.updateMany({
      where: { id: orderId, guestId, cancelledAt: null, OR: [{ decision: null }, { decision: 'APPROVED' }] },
      data: { cancelledAt: new Date() },
    });
    return count === 1;
  }

  async voidItem(itemId: string, reason: string): Promise<boolean> {
    const { count } = await this.db.orderItem.updateMany({ where: { id: itemId, voidedAt: null }, data: { voidedAt: new Date(), voidReason: reason } });
    return count === 1;
  }

  billOfItem(itemId: string) {
    return this.db.billItem.findUnique({ where: { orderItemId: itemId }, select: { bill: { select: { id: true, lockedAt: true } } } });
  }

  async removeFromBill(itemId: string): Promise<void> {
    await this.db.billItem.deleteMany({ where: { orderItemId: itemId } });
  }

  /** Where an order's events must go: its session, table, branch and the station of each live item. */
  async routing(orderId: string): Promise<OrderRouting | undefined> {
    const order = await this.db.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        guest: { select: { session: { select: { id: true, diningTableId: true, diningTable: { select: { floorArea: { select: { branchId: true } } } } } } } },
        items: { where: { voidedAt: null }, select: { id: true, dish: { select: { stationId: true } } } },
      },
    });
    if (!order) return undefined;
    const session = order.guest.session;
    return {
      orderId: order.id, sessionId: session.id, tableId: session.diningTableId, branchId: session.diningTable.floorArea.branchId,
      items: order.items.map((i) => ({ id: i.id, stationId: i.dish.stationId })),
    };
  }

  /** Routing of a single item (for voids). */
  async itemRouting(itemId: string) {
    const item = await this.db.orderItem.findUnique({
      where: { id: itemId },
      select: {
        id: true, orderId: true, dish: { select: { stationId: true } },
        order: { select: { guest: { select: { session: { select: { id: true, diningTableId: true, diningTable: { select: { floorArea: { select: { branchId: true } } } } } } } } } },
      },
    });
    if (!item) return undefined;
    const session = item.order.guest.session;
    return { itemId: item.id, orderId: item.orderId, stationId: item.dish.stationId, sessionId: session.id, tableId: session.diningTableId, branchId: session.diningTable.floorArea.branchId };
  }
}

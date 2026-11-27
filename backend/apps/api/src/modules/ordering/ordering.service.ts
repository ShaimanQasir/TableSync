import { Injectable } from '@nestjs/common';
import { ERROR_CODES, rooms, SOCKET_EVENTS } from '@tablesync/contracts';
import { evaluateDish, type GuestProfile } from '@tablesync/domain';
import { conflict, notFound, unprocessable } from '../../common/errors/app-error';
import { DomainEvents } from '../../common/events/domain-events.service';
import { isUniqueViolation } from '../../database/db-errors';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MenuReader, type OrderableDish } from '../catalog/menu.reader';
import { FloorService } from '../floor/floor.service';
import { toOrderView, type AllergenWarning } from './order.view';
import type { BranchOrdersQueryDto, GuestOrdersQueryDto, SubmitOrderDto } from './ordering.dto';
import { OrderingRepository, type OrderRouting } from './ordering.repository';

interface SubmitResult {
  order: ReturnType<typeof toOrderView>;
  /** True when the same clientUuid was already accepted: the original order is returned, nothing is created. */
  replayed: boolean;
}

@Injectable()
export class OrderingService {
  constructor(
    private readonly repo: OrderingRepository,
    private readonly prisma: PrismaService,
    private readonly menu: MenuReader,
    private readonly events: DomainEvents,
    private readonly floor: FloorService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Places an order. It is idempotent on (guest, clientUuid): a phone that retries after a dropped connection,
   * or replays its offline queue, gets the original order back instead of a duplicate.
   * `approvedBy` is set when staff place the order on a guest's behalf (it is then approved immediately).
   */
  async submit(guestId: string, dto: SubmitOrderDto, approvedBy?: string): Promise<SubmitResult> {
    const replay = await this.replayOf(guestId, dto);
    if (replay) return replay;
    try {
      return { order: await this.prisma.transaction(() => this.place(guestId, dto, approvedBy)), replayed: false };
    } catch (err) {
      // Two identical requests raced: the loser hits the unique key and reads the winner's order.
      if (isUniqueViolation(err)) {
        const winner = await this.replayOf(guestId, dto);
        if (winner) return winner;
      }
      throw err;
    }
  }

  async listForGuest(guestId: string, query: GuestOrdersQueryDto) {
    const ctx = await this.requireContext(guestId);
    const page = await this.repo.listForGuest(guestId, ctx.sessionId, query.scope, query.limit, query.cursor);
    const locale = ctx.session.diningTable.floorArea.branch.restaurant.defaultLocaleCode;
    return { items: page.items.map((o) => toOrderView(o, locale)), nextCursor: page.nextCursor };
  }

  /** The staff inbox, each order carrying allergen warnings computed from its guest's saved profile. */
  async listForBranch(restaurantId: string, branchId: string, query: BranchOrdersQueryDto) {
    const [page, locale] = await Promise.all([
      this.repo.listForBranch(branchId, query.state, query.limit, query.cursor),
      this.menu.defaultLocale(restaurantId),
    ]);
    const dishIds = [...new Set(page.items.flatMap((o) => o.items.map((i) => i.dishId)))];
    const dishes = await this.menu.loadForOrdering(dishIds, restaurantId, branchId);
    return {
      items: page.items.map((o) => {
        const profile = { allergens: o.guest.allergens.map((a) => a.allergenCode), diets: o.guest.diets.map((d) => d.dietCode) };
        return {
          ...toOrderView(o, locale ?? 'en', this.warnings(o.items.map((i) => ({ dishId: i.dishId, omissions: i.omissions.map((x) => x.ingredientId) })), profile, dishes)),
          guest: { displayName: o.guest.displayName, seatNo: o.guest.seatNo, allergens: profile.allergens, diets: profile.diets },
          tableLabel: o.guest.session.diningTable.label,
        };
      }),
      nextCursor: page.nextCursor,
    };
  }

  async approve(orderId: string, restaurantId: string, userId: string) {
    await this.prisma.transaction(async () => {
      if (!(await this.repo.decide(orderId, { decision: 'APPROVED', userId }))) throw conflict(ERROR_CODES.ORDER_NOT_PENDING, 'This order is no longer waiting for a decision');
      await this.announceApproved(orderId);
    });
    return this.view(orderId, restaurantId);
  }

  async reject(orderId: string, restaurantId: string, userId: string, reason: string) {
    await this.prisma.transaction(async () => {
      if (!(await this.repo.decide(orderId, { decision: 'REJECTED', userId, reason }))) throw conflict(ERROR_CODES.ORDER_NOT_PENDING, 'This order is no longer waiting for a decision');
      const routing = await this.routingOf(orderId);
      this.events.broadcast(SOCKET_EVENTS.ORDER_DECIDED, [rooms.branchFloor(routing.branchId), rooms.session(routing.sessionId)], { orderId, decision: 'REJECTED', reason });
      this.floor.publishTableStatus(routing.tableId);
    });
    return this.view(orderId, restaurantId);
  }

  /** A guest may cancel until the kitchen starts any item. Item rows are locked so a start and a cancel cannot both win. */
  async cancel(guestId: string, orderId: string) {
    const ctx = await this.requireContext(guestId);
    await this.prisma.transaction(async () => {
      const order = await this.repo.getOrder(orderId);
      if (!order || order.guestId !== guestId) throw notFound('Order');
      await this.repo.lockItems(orderId);
      if ((await this.repo.countStartedItems(orderId)) > 0 || !(await this.repo.cancel(orderId, guestId))) {
        throw conflict(ERROR_CODES.ORDER_NOT_CANCELLABLE, 'The kitchen has started cooking, or the order was already decided');
      }
      const routing = await this.routingOf(orderId);
      this.events.broadcast(SOCKET_EVENTS.ORDER_DECIDED, [rooms.branchFloor(routing.branchId), rooms.session(routing.sessionId)], { orderId, decision: 'CANCELLED' });
      for (const stationId of new Set(routing.items.map((i) => i.stationId))) {
        this.events.broadcast(SOCKET_EVENTS.KDS_ITEM_STATE_CHANGED, [rooms.branchStation(routing.branchId, stationId)], {
          orderId, orderItemIds: routing.items.filter((i) => i.stationId === stationId).map((i) => i.id), state: 'CANCELLED',
        });
      }
      this.floor.publishTableStatus(routing.tableId);
    });
    return toOrderView((await this.repo.getOrder(orderId))!, ctx.session.diningTable.floorArea.branch.restaurant.defaultLocaleCode);
  }

  /** Voiding removes the line from the kitchen and from any unlocked bill; a locked bill must be settled as it stands. */
  async voidItem(itemId: string, restaurantId: string, userId: string, reason: string): Promise<void> {
    await this.prisma.transaction(async () => {
      const routing = await this.repo.itemRouting(itemId);
      if (!routing) throw notFound('Order item');
      const bill = await this.repo.billOfItem(itemId);
      if (bill?.bill.lockedAt) throw conflict(ERROR_CODES.BILL_LOCKED, 'This item is on a locked bill');
      if (!(await this.repo.voidItem(itemId, reason))) throw conflict(ERROR_CODES.ILLEGAL_TRANSITION, 'This item was already voided');
      if (bill) await this.repo.removeFromBill(itemId);
      await this.audit.record({ restaurantId, actorUserId: userId, action: 'item.void', entityType: 'order_item', entityId: itemId, payload: { reason } });
      this.events.broadcast(SOCKET_EVENTS.ITEM_STATE_CHANGED, [rooms.session(routing.sessionId), rooms.branchFloor(routing.branchId)], { orderItemId: itemId, orderId: routing.orderId, state: 'VOIDED' });
      this.events.broadcast(SOCKET_EVENTS.KDS_ITEM_STATE_CHANGED, [rooms.branchStation(routing.branchId, routing.stationId)], { orderItemId: itemId, orderId: routing.orderId, state: 'VOIDED' });
      this.floor.publishTableStatus(routing.tableId);
    });
  }

  /** Routing of one item, used by the kitchen module to announce state changes. */
  async routingOfItem(itemId: string) {
    const routing = await this.repo.itemRouting(itemId);
    if (!routing) throw notFound('Order item');
    return routing;
  }

  // ───────── internals ─────────
  private async place(guestId: string, dto: SubmitOrderDto, approvedBy: string | undefined) {
    const ctx = await this.requireContext(guestId);
    if (!(await this.repo.lockOpenSession(ctx.sessionId))) throw conflict(ERROR_CODES.SESSION_CLOSED, 'This table session is closed');
    const branch = ctx.session.diningTable.floorArea.branch;

    const dishes = await this.menu.loadForOrdering([...new Set(dto.items.map((i) => i.dishId))], branch.restaurantId, branch.id);
    const unavailable = dto.items.filter((i) => !dishes.get(i.dishId)?.available).map((i) => i.dishId);
    if (unavailable.length > 0) throw unprocessable(ERROR_CODES.ITEM_UNAVAILABLE, 'Some dishes are not available', { dishIds: [...new Set(unavailable)] });
    const badOmissions = dto.items.filter((i) => i.omissions.some((o) => !dishes.get(i.dishId)?.facts.ingredients.some((x) => x.ingredientId === o && x.isRemovable)));
    if (badOmissions.length > 0) throw unprocessable(ERROR_CODES.OMISSION_NOT_ALLOWED, 'Only removable ingredients can be left out', { dishIds: badOmissions.map((i) => i.dishId) });
    const repriced = dto.items.filter((i) => i.expectedUnitPriceMinor !== undefined && i.expectedUnitPriceMinor !== dishes.get(i.dishId)!.priceMinor);
    if (repriced.length > 0) {
      const prices = [...new Map(repriced.map((i) => [i.dishId, { dishId: i.dishId, unitPriceMinor: dishes.get(i.dishId)!.priceMinor }])).values()];
      throw conflict(ERROR_CODES.PRICE_CHANGED, 'Some prices have changed; please check your order', { prices });
    }

    const order = await this.repo.createOrder({
      guestId, clientUuid: dto.clientUuid, note: dto.note,
      approvedByUserId: approvedBy ?? (branch.autoApproveOrders ? null : undefined),
      items: dto.items.map((i) => ({ ...i, unitPriceMinor: (dishes.get(i.dishId) as OrderableDish).priceMinor })),
    });

    const routing = await this.routingOf(order.id);
    this.events.broadcast(SOCKET_EVENTS.ORDER_SUBMITTED, [rooms.branchFloor(routing.branchId), rooms.session(routing.sessionId)], {
      orderId: order.id, guestId, tableId: routing.tableId, autoApproved: order.decision === 'APPROVED',
    });
    if (order.decision === 'APPROVED') this.announce(routing);
    this.floor.publishTableStatus(routing.tableId);

    return toOrderView(order, branch.restaurant.defaultLocaleCode, this.warnings(dto.items, this.profileOf(ctx), dishes));
  }

  private async replayOf(guestId: string, dto: SubmitOrderDto): Promise<SubmitResult | undefined> {
    const existing = await this.repo.findByClientUuid(guestId, dto.clientUuid);
    if (!existing) return undefined;
    const ctx = await this.requireContext(guestId);
    const branch = ctx.session.diningTable.floorArea.branch;
    const dishes = await this.menu.loadForOrdering([...new Set(existing.items.map((i) => i.dishId))], branch.restaurantId, branch.id);
    const lines = existing.items.map((i) => ({ dishId: i.dishId, omissions: i.omissions.map((o) => o.ingredientId) }));
    return { order: toOrderView(existing, branch.restaurant.defaultLocaleCode, this.warnings(lines, this.profileOf(ctx), dishes)), replayed: true };
  }

  /** An order is flagged (never silently changed) when a dish still carries something the guest told us to avoid. */
  private warnings(lines: { dishId: string; omissions: string[] }[], profile: GuestProfile, dishes: Map<string, OrderableDish>): AllergenWarning[] {
    return lines.flatMap((line) => {
      const dish = dishes.get(line.dishId);
      if (!dish) return [];
      const verdict = evaluateDish(dish.facts, profile, line.omissions);
      return verdict.safe ? [] : [{ dishId: line.dishId, allergens: verdict.blockedBy.allergens, diets: verdict.blockedBy.diets }];
    });
  }

  private profileOf(ctx: NonNullable<Awaited<ReturnType<OrderingRepository['guestContext']>>>): GuestProfile {
    return { allergens: ctx.allergens.map((a) => a.allergenCode), diets: ctx.diets.map((d) => d.dietCode) };
  }

  private async requireContext(guestId: string) {
    const ctx = await this.repo.guestContext(guestId);
    if (!ctx) throw notFound('Guest');
    return ctx;
  }

  private async routingOf(orderId: string): Promise<OrderRouting> {
    const routing = await this.repo.routing(orderId);
    if (!routing) throw notFound('Order');
    return routing;
  }

  /** Tells the guest, the floor and each kitchen station that an order was approved. */
  private async announceApproved(orderId: string): Promise<void> {
    const routing = await this.routingOf(orderId);
    this.events.broadcast(SOCKET_EVENTS.ORDER_DECIDED, [rooms.branchFloor(routing.branchId), rooms.session(routing.sessionId)], { orderId, decision: 'APPROVED' });
    this.announce(routing);
    this.floor.publishTableStatus(routing.tableId);
  }

  private announce(routing: OrderRouting): void {
    for (const stationId of new Set(routing.items.map((i) => i.stationId))) {
      this.events.broadcast(SOCKET_EVENTS.KDS_ITEM_ADDED, [rooms.branchStation(routing.branchId, stationId)], {
        orderId: routing.orderId, orderItemIds: routing.items.filter((i) => i.stationId === stationId).map((i) => i.id),
      });
    }
  }

  private async view(orderId: string, restaurantId: string) {
    const [order, locale] = await Promise.all([this.repo.getOrder(orderId), this.menu.defaultLocale(restaurantId)]);
    if (!order) throw notFound('Order');
    return toOrderView(order, locale ?? 'en');
  }
}

import { Injectable } from '@nestjs/common';
import { ERROR_CODES, rooms, SOCKET_EVENTS } from '@tablesync/contracts';
import { canApplyAction, deriveItemState, evaluateDish, type ItemAction } from '@tablesync/domain';
import { conflict, notFound } from '../../common/errors/app-error';
import { DomainEvents } from '../../common/events/domain-events.service';
import { PrismaService } from '../../database/prisma.service';
import { pickTranslation } from '../catalog/dish-views';
import { MenuReader } from '../catalog/menu.reader';
import { FloorService } from '../floor/floor.service';
import { OrderingService } from '../ordering/ordering.service';
import { KitchenRepository } from './kitchen.repository';

/** A legal transition always lands on one fixed state. */
const NEXT_STATE = { start: 'COOKING', ready: 'READY', served: 'SERVED' } as const;

@Injectable()
export class KitchenService {
  constructor(
    private readonly repo: KitchenRepository,
    private readonly prisma: PrismaService,
    private readonly menu: MenuReader,
    private readonly ordering: OrderingService,
    private readonly floor: FloorService,
    private readonly events: DomainEvents,
  ) {}

  /**
   * The kitchen display: three lanes (queued, cooking, ready). Besides the ticket it reports how long each item has
   * waited against its prep target, what the guest left out, and whether the dish still contains the guest's allergens.
   */
  async board(restaurantId: string, branchId: string, stationId: string | undefined) {
    const [rows, locale] = await Promise.all([this.repo.openItems(branchId, stationId), this.menu.defaultLocale(restaurantId)]);
    const itemIds = rows.map((r) => r.order_item_id);
    const [omissions, profiles, dishes] = await Promise.all([
      this.repo.omissionsOf(itemIds),
      this.repo.guestProfiles([...new Set(rows.map((r) => r.guest_id))]),
      this.menu.loadForOrdering([...new Set(rows.map((r) => r.dish_id))], restaurantId, branchId),
    ]);
    const profileOf = new Map(profiles.map((p) => [p.id, { allergens: p.allergens.map((a) => a.allergenCode).sort(), diets: p.diets.map((d) => d.dietCode).sort() }]));
    const now = Date.now();

    const items = rows.map((r) => {
      const state = deriveItemState({ startedAt: r.started_at, readyAt: r.ready_at, servedAt: null, voidedAt: null });
      const profile = profileOf.get(r.guest_id) ?? { allergens: [], diets: [] };
      const omitted = omissions.filter((o) => o.orderItemId === r.order_item_id);
      const dish = dishes.get(r.dish_id);
      const verdict = dish ? evaluateDish(dish.facts, profile, omitted.map((o) => o.ingredientId)) : undefined;
      const waitingSeconds = Math.max(0, Math.round((now - r.submitted_at.getTime()) / 1000));
      return {
        id: r.order_item_id, orderId: r.order_id, dishId: r.dish_id, stationId: r.station_id, dishName: r.dish_name,
        quantity: r.quantity, note: r.note, orderNote: r.order_note, tableLabel: r.table_label, guestName: r.guest_name,
        state, submittedAt: r.submitted_at, startedAt: r.started_at, readyAt: r.ready_at,
        waitingSeconds, targetSeconds: r.prep_minutes * 60, overdue: state !== 'READY' && waitingSeconds > r.prep_minutes * 60,
        omitted: omitted.map((o) => pickTranslation(o.ingredient.translations, locale ?? 'en', locale ?? 'en')?.name ?? ''),
        guestAllergens: profile.allergens,
        allergyAlert: verdict ? !verdict.safe : false,
        conflicts: verdict?.blockedBy ?? { allergens: [], diets: [] },
      };
    });
    return {
      queued: items.filter((i) => i.state === 'QUEUED'),
      cooking: items.filter((i) => i.state === 'COOKING'),
      ready: items.filter((i) => i.state === 'READY'),
    };
  }

  /**
   * start, ready or served. The item row is locked first, then its order and timestamps are re-read, so a guest's
   * cancellation, a void and a second tap on another screen can never produce an impossible state.
   */
  async transition(itemId: string, action: Exclude<ItemAction, 'void'>) {
    const routing = await this.ordering.routingOfItem(itemId);
    const state = await this.prisma.transaction(async () => {
      await this.repo.lockItem(itemId);
      const item = await this.repo.item(itemId);
      if (!item) throw notFound('Order item');
      if (item.order.decision !== 'APPROVED' || item.order.cancelledAt) throw conflict(ERROR_CODES.ILLEGAL_TRANSITION, 'The order is not approved or was cancelled');
      const current = deriveItemState(item);
      if (!canApplyAction(current, action)) throw conflict(ERROR_CODES.ILLEGAL_TRANSITION, `An item that is ${current} cannot be moved with "${action}"`);
      await this.repo.stamp(itemId, action);
      const next = NEXT_STATE[action];
      const payload = { orderItemId: itemId, orderId: routing.orderId, state: next };
      this.events.broadcast(SOCKET_EVENTS.ITEM_STATE_CHANGED, [rooms.session(routing.sessionId), rooms.branchFloor(routing.branchId)], payload);
      this.events.broadcast(SOCKET_EVENTS.KDS_ITEM_STATE_CHANGED, [rooms.branchStation(routing.branchId, routing.stationId)], payload);
      this.floor.publishTableStatus(routing.tableId);
      return next;
    });
    return { id: itemId, state };
  }
}

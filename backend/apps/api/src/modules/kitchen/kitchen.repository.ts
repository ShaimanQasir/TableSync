import { Injectable } from '@nestjs/common';
import type { ItemAction } from '@tablesync/domain';
import { PrismaService } from '../../database/prisma.service';

export interface KdsRow {
  order_item_id: string;
  order_id: string;
  dish_id: string;
  station_id: string;
  prep_minutes: number;
  dish_name: string;
  quantity: number;
  note: string | null;
  order_note: string | null;
  started_at: Date | null;
  ready_at: Date | null;
  submitted_at: Date;
  table_label: string;
  guest_id: string;
  guest_name: string;
}

@Injectable()
export class KitchenRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** One flat query over v_kds_open_items, oldest order first. */
  openItems(branchId: string, stationId: string | undefined) {
    return this.prisma.db.$queryRaw<KdsRow[]>`
      SELECT order_item_id, order_id, dish_id, station_id, prep_minutes, dish_name, quantity, note, order_note,
             started_at, ready_at, submitted_at, table_label, guest_id, guest_name
      FROM v_kds_open_items
      WHERE branch_id = ${branchId}::uuid AND (${stationId ?? null}::uuid IS NULL OR station_id = ${stationId ?? null}::uuid)
      ORDER BY submitted_at ASC, order_item_id ASC`;
  }

  /** Omitted ingredients of many items in one query, with every translation so the caller can pick a language. */
  omissionsOf(itemIds: string[]) {
    return this.prisma.db.orderItemOmission.findMany({
      where: { orderItemId: { in: itemIds } },
      select: { orderItemId: true, ingredientId: true, ingredient: { select: { translations: { select: { localeCode: true, name: true } } } } },
    });
  }

  guestProfiles(guestIds: string[]) {
    return this.prisma.db.guest.findMany({
      where: { id: { in: guestIds } },
      select: { id: true, allergens: { select: { allergenCode: true } }, diets: { select: { dietCode: true } } },
    });
  }

  async lockItem(itemId: string): Promise<void> {
    await this.prisma.db.$queryRaw`SELECT id FROM order_items WHERE id = ${itemId}::uuid FOR UPDATE`;
  }

  item(itemId: string) {
    return this.prisma.db.orderItem.findUnique({
      where: { id: itemId },
      select: { startedAt: true, readyAt: true, servedAt: true, voidedAt: true, order: { select: { decision: true, cancelledAt: true } } },
    });
  }

  /** Stamps the timestamp for the action; the database CHECK constraints are the last line of defence on ordering. */
  async stamp(itemId: string, action: Exclude<ItemAction, 'void'>): Promise<void> {
    const column = { start: 'startedAt', ready: 'readyAt', served: 'servedAt' }[action];
    await this.prisma.db.orderItem.update({ where: { id: itemId }, data: { [column]: new Date() } });
  }
}

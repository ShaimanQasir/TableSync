import { Injectable, Logger } from '@nestjs/common';
import { rooms, SOCKET_EVENTS } from '@tablesync/contracts';
import { CacheService } from '../../common/cache/cache.service';
import { DomainEvents } from '../../common/events/domain-events.service';
import { PrismaService } from '../../database/prisma.service';
import { CatalogRepository } from './catalog.repository';

export const menuNamespace = (restaurantId: string): string => `menu:${restaurantId}`;

/**
 * Announces that guest-visible menu data changed. After the commit it drops the cached menu of the restaurant
 * (so the next read rebuilds it) and tells every connected guest and staff screen of its branches to refresh.
 */
@Injectable()
export class MenuChangePublisher {
  private readonly logger = new Logger(MenuChangePublisher.name);

  constructor(
    private readonly cache: CacheService,
    private readonly prisma: PrismaService,
    private readonly events: DomainEvents,
    private readonly repo: CatalogRepository,
  ) {}

  publish(restaurantId: string, event: typeof SOCKET_EVENTS.MENU_UPDATED | typeof SOCKET_EVENTS.STOCKOUT_CHANGED = SOCKET_EVENTS.MENU_UPDATED, data: object = {}): void {
    this.prisma.afterCommit(() => {
      void (async () => {
        await this.cache.invalidate(menuNamespace(restaurantId));
        const branchIds = await this.repo.branchIds(restaurantId);
        this.events.broadcast(event, branchIds.map(rooms.branchMenu), { restaurantId, ...data });
      })().catch((err: Error) => this.logger.warn(`Menu change notification failed: ${err.message}`));
    });
  }
}

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CacheService } from '../cache/cache.service';
import type { GuestPrincipal, StaffPrincipal } from './principal';

/** Cache namespace holding staff principals; bump it whenever memberships or users change. */
export const STAFF_CACHE_NS = 'staff';
const STAFF_TTL_SEC = 60;

@Injectable()
export class PrincipalLoader {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  /** Staff memberships are cached briefly so authentication costs no database query on the hot path. */
  async staff(userId: string): Promise<StaffPrincipal | null> {
    const user = await this.cache.wrap(STAFF_CACHE_NS, [userId], STAFF_TTL_SEC, () =>
      this.prisma.db.user.findUnique({
        where: { id: userId },
        select: { id: true, deactivatedAt: true, memberships: { select: { restaurantId: true, role: true } } },
      }),
    );
    if (!user || user.deactivatedAt) return null;
    return { kind: 'staff', userId: user.id, memberships: user.memberships };
  }

  /** Guests are checked against the database each time because closing a session must take effect at once. */
  async guest(guestId: string, sessionId: string): Promise<GuestPrincipal | null> {
    const guest = await this.prisma.db.guest.findUnique({
      where: { id: guestId },
      select: { id: true, sessionId: true, session: { select: { closedAt: true } } },
    });
    if (!guest || guest.sessionId !== sessionId) return null;
    return { kind: 'guest', guestId: guest.id, sessionId: guest.sessionId, sessionOpen: guest.session.closedAt === null };
  }
}

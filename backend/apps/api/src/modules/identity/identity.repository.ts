import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

export interface NewRefreshToken {
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  userAgent: string | null;
}

@Injectable()
export class IdentityRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserByEmail(email: string) {
    return this.prisma.db.user.findUnique({ where: { email }, select: { id: true, passwordHash: true, deactivatedAt: true } });
  }

  /** The user with every restaurant they belong to, in a single query. */
  profile(userId: string) {
    return this.prisma.db.user.findUnique({
      where: { id: userId },
      select: {
        id: true, email: true, fullName: true,
        memberships: { select: { role: true, restaurant: { select: { id: true, name: true, slug: true } } } },
      },
    });
  }

  createToken(token: NewRefreshToken) {
    return this.prisma.db.refreshToken.create({ data: token, select: { id: true } });
  }

  findTokenByHash(tokenHash: string) {
    return this.prisma.db.refreshToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, familyId: true, expiresAt: true, revokedAt: true, user: { select: { deactivatedAt: true } } },
    });
  }

  /** Atomically revokes a token; false means someone else already did (a concurrent or replayed use). */
  async revokeIfActive(id: string): Promise<boolean> {
    const { count } = await this.prisma.db.refreshToken.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
    return count === 1;
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.db.refreshToken.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}

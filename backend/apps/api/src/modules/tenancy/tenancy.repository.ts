import { Injectable } from '@nestjs/common';
import type { MemberRole } from '@tablesync/contracts';
import type { Prisma } from '../../database/generated/client';
import { PrismaService } from '../../database/prisma.service';

const BRANCH_SELECT = {
  id: true, restaurantId: true, name: true, timezone: true, taxRateBp: true, serviceChargeBp: true,
  autoApproveOrders: true, selfOpenSessions: true, gamesEnabled: true, wifiSsid: true, wifiPassword: true, archivedAt: true,
} satisfies Prisma.BranchSelect;

const MEMBER_SELECT = {
  role: true, createdAt: true, user: { select: { id: true, email: true, fullName: true, deactivatedAt: true } },
} satisfies Prisma.RestaurantMemberSelect;

@Injectable()
export class TenancyRepository {
  constructor(private readonly prisma: PrismaService) {}

  getRestaurant(id: string) {
    return this.prisma.db.restaurant.findUnique({
      where: { id },
      select: {
        id: true, slug: true, name: true, currencyCode: true, defaultLocaleCode: true,
        locales: { select: { localeCode: true }, orderBy: { localeCode: 'asc' } },
        branches: { select: BRANCH_SELECT, orderBy: { name: 'asc' } },
      },
    });
  }

  updateRestaurant(id: string, name: string) {
    return this.prisma.db.restaurant.update({ where: { id }, data: { name }, select: { id: true, name: true } });
  }

  /** How many entities lack a translation in `localeCode`: all three must be zero before it can become the default. */
  async untranslatedCounts(restaurantId: string, localeCode: string) {
    const db = this.prisma.db;
    const missing = (locale: string) => ({ translations: { none: { localeCode: locale } } });
    const [categories, ingredients, dishes] = await Promise.all([
      db.menuCategory.count({ where: { restaurantId, archivedAt: null, ...missing(localeCode) } }),
      db.ingredient.count({ where: { restaurantId, archivedAt: null, ...missing(localeCode) } }),
      db.dish.count({ where: { category: { restaurantId }, archivedAt: null, ...missing(localeCode) } }),
    ]);
    return { categories, ingredients, dishes };
  }

  async replaceLocales(restaurantId: string, localeCodes: string[], defaultLocaleCode: string): Promise<void> {
    const db = this.prisma.db;
    await db.restaurant.update({ where: { id: restaurantId }, data: { defaultLocaleCode } });
    await db.restaurantLocale.deleteMany({ where: { restaurantId } });
    await db.restaurantLocale.createMany({ data: localeCodes.map((localeCode) => ({ restaurantId, localeCode })) });
  }

  listBranches(restaurantId: string) {
    return this.prisma.db.branch.findMany({ where: { restaurantId }, select: BRANCH_SELECT, orderBy: { name: 'asc' } });
  }

  createBranch(restaurantId: string, data: Omit<Prisma.BranchUncheckedCreateInput, 'restaurantId'>) {
    return this.prisma.db.branch.create({ data: { ...data, restaurantId }, select: BRANCH_SELECT });
  }

  getBranch(id: string) {
    return this.prisma.db.branch.findUnique({ where: { id }, select: BRANCH_SELECT });
  }

  updateBranch(id: string, data: Prisma.BranchUpdateInput) {
    return this.prisma.db.branch.update({ where: { id }, data, select: BRANCH_SELECT });
  }

  listMembers(restaurantId: string) {
    return this.prisma.db.restaurantMember.findMany({ where: { restaurantId }, select: MEMBER_SELECT, orderBy: { createdAt: 'asc' } });
  }

  getMember(restaurantId: string, userId: string) {
    return this.prisma.db.restaurantMember.findUnique({ where: { restaurantId_userId: { restaurantId, userId } }, select: MEMBER_SELECT });
  }

  findUserIdByEmail(email: string) {
    return this.prisma.db.user.findUnique({ where: { email }, select: { id: true } });
  }

  createUser(data: { email: string; fullName: string; passwordHash: string }) {
    return this.prisma.db.user.create({ data, select: { id: true } });
  }

  addMember(restaurantId: string, userId: string, role: MemberRole) {
    return this.prisma.db.restaurantMember.create({ data: { restaurantId, userId, role }, select: MEMBER_SELECT });
  }

  updateMemberRole(restaurantId: string, userId: string, role: MemberRole) {
    return this.prisma.db.restaurantMember.update({ where: { restaurantId_userId: { restaurantId, userId } }, data: { role }, select: MEMBER_SELECT });
  }

  async removeMember(restaurantId: string, userId: string): Promise<void> {
    await this.prisma.db.restaurantMember.delete({ where: { restaurantId_userId: { restaurantId, userId } } });
  }

  /** Locks the restaurant's owner rows so two concurrent demotions cannot both succeed and leave no owner. */
  async lockOwners(restaurantId: string): Promise<number> {
    const rows = await this.prisma.db.$queryRaw<{ user_id: string }[]>`
      SELECT user_id FROM restaurant_members WHERE restaurant_id = ${restaurantId}::uuid AND role = 'OWNER' FOR UPDATE`;
    return rows.length;
  }
}

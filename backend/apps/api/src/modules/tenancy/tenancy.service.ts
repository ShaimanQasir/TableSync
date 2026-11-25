import { Injectable } from '@nestjs/common';
import { ERROR_CODES, type MemberRole } from '@tablesync/contracts';
import { STAFF_CACHE_NS } from '../../common/auth/principal-loader.service';
import { CacheService } from '../../common/cache/cache.service';
import { DomainEvents, STAFF_ACCESS_CHANGED_TOPIC } from '../../common/events/domain-events.service';
import { conflict, forbidden, notFound } from '../../common/errors/app-error';
import { PasswordService } from '../../common/security/password.service';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ReferenceService } from '../reference/reference.service';
import type { AddMemberDto, CreateBranchDto, SetLocalesDto, UpdateBranchDto } from './tenancy.dto';
import { TenancyRepository } from './tenancy.repository';

@Injectable()
export class TenancyService {
  constructor(
    private readonly repo: TenancyRepository,
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly passwords: PasswordService,
    private readonly reference: ReferenceService,
    private readonly audit: AuditService,
    private readonly events: DomainEvents,
  ) {}

  async getRestaurant(id: string) {
    const restaurant = await this.repo.getRestaurant(id);
    if (!restaurant) throw notFound('Restaurant');
    const { locales, ...rest } = restaurant;
    return { ...rest, localeCodes: locales.map((l) => l.localeCode) };
  }

  async rename(id: string, name: string, actorId: string) {
    return this.prisma.transaction(async () => {
      const updated = await this.repo.updateRestaurant(id, name);
      await this.audit.record({ restaurantId: id, actorUserId: actorId, action: 'restaurant.rename', entityType: 'restaurant', entityId: id, payload: { name } });
      return updated;
    });
  }

  /** The default language can only change once every active menu entity has a translation in it (rule T7). */
  async setLocales(restaurantId: string, dto: SetLocalesDto, actorId: string) {
    await this.reference.assertKnown('locales', dto.localeCodes);
    const current = await this.repo.getRestaurant(restaurantId);
    if (!current) throw notFound('Restaurant');
    if (current.defaultLocaleCode !== dto.defaultLocaleCode) {
      const missing = await this.repo.untranslatedCounts(restaurantId, dto.defaultLocaleCode);
      if (missing.categories + missing.ingredients + missing.dishes > 0) {
        throw conflict(ERROR_CODES.CONFLICT, `Some menu items have no ${dto.defaultLocaleCode} translation yet`, { missing });
      }
    }
    await this.prisma.transaction(async () => {
      await this.repo.replaceLocales(restaurantId, dto.localeCodes, dto.defaultLocaleCode);
      await this.audit.record({ restaurantId, actorUserId: actorId, action: 'restaurant.locales', entityType: 'restaurant', entityId: restaurantId, payload: { ...dto } });
    });
    return this.getRestaurant(restaurantId);
  }

  listBranches(restaurantId: string) {
    return this.repo.listBranches(restaurantId);
  }

  createBranch(restaurantId: string, dto: CreateBranchDto, actorId: string) {
    return this.prisma.transaction(async () => {
      const branch = await this.repo.createBranch(restaurantId, dto);
      await this.audit.record({ restaurantId, actorUserId: actorId, action: 'branch.create', entityType: 'branch', entityId: branch.id });
      return branch;
    });
  }

  async getBranch(id: string) {
    const branch = await this.repo.getBranch(id);
    if (!branch) throw notFound('Branch');
    return branch;
  }

  updateBranch(id: string, restaurantId: string, dto: UpdateBranchDto, actorId: string) {
    return this.prisma.transaction(async () => {
      const branch = await this.repo.updateBranch(id, dto);
      await this.audit.record({ restaurantId, actorUserId: actorId, action: 'branch.update', entityType: 'branch', entityId: id, payload: { ...dto } });
      return branch;
    });
  }

  async listMembers(restaurantId: string) {
    return (await this.repo.listMembers(restaurantId)).map(toMemberView);
  }

  /** Adds an existing account to the restaurant, or creates the account first when the email is new. */
  async addMember(restaurantId: string, dto: AddMemberDto, actor: { userId: string; role: MemberRole }) {
    this.assertMayAssign(actor.role, dto.role);
    const passwordHash = await this.passwords.hash(dto.password);
    const member = await this.prisma.transaction(async () => {
      const existing = await this.repo.findUserIdByEmail(dto.email);
      const userId = existing?.id ?? (await this.repo.createUser({ email: dto.email, fullName: dto.fullName, passwordHash })).id;
      if (await this.repo.getMember(restaurantId, userId)) throw conflict(ERROR_CODES.CONFLICT, 'This person is already a member');
      const created = await this.repo.addMember(restaurantId, userId, dto.role);
      await this.audit.record({ restaurantId, actorUserId: actor.userId, action: 'member.add', entityType: 'user', entityId: userId, payload: { role: dto.role } });
      return created;
    });
    this.invalidateStaffCache();
    return toMemberView(member);
  }

  async changeRole(restaurantId: string, userId: string, role: MemberRole, actor: { userId: string; role: MemberRole }) {
    const member = await this.prisma.transaction(async () => {
      const ownerCount = await this.repo.lockOwners(restaurantId);
      const current = await this.repo.getMember(restaurantId, userId);
      if (!current) throw notFound('Member');
      this.assertMayAssign(actor.role, role);
      this.assertMayAssign(actor.role, current.role);
      if (current.role === 'OWNER' && role !== 'OWNER' && ownerCount <= 1) throw conflict(ERROR_CODES.LAST_OWNER, 'A restaurant must keep at least one owner');
      const updated = await this.repo.updateMemberRole(restaurantId, userId, role);
      await this.audit.record({ restaurantId, actorUserId: actor.userId, action: 'member.role', entityType: 'user', entityId: userId, payload: { from: current.role, to: role } });
      return updated;
    });
    this.invalidateStaffCache();
    this.events.emit(STAFF_ACCESS_CHANGED_TOPIC, { userId });
    return toMemberView(member);
  }

  async removeMember(restaurantId: string, userId: string, actor: { userId: string; role: MemberRole }): Promise<void> {
    await this.prisma.transaction(async () => {
      const ownerCount = await this.repo.lockOwners(restaurantId);
      const current = await this.repo.getMember(restaurantId, userId);
      if (!current) throw notFound('Member');
      this.assertMayAssign(actor.role, current.role);
      if (current.role === 'OWNER' && ownerCount <= 1) throw conflict(ERROR_CODES.LAST_OWNER, 'A restaurant must keep at least one owner');
      await this.repo.removeMember(restaurantId, userId);
      await this.audit.record({ restaurantId, actorUserId: actor.userId, action: 'member.remove', entityType: 'user', entityId: userId, payload: { role: current.role } });
    });
    this.invalidateStaffCache();
    this.events.emit(STAFF_ACCESS_CHANGED_TOPIC, { userId });
  }

  /** Owners manage everyone; managers may only manage waiters and kitchen staff. */
  private assertMayAssign(actorRole: MemberRole, targetRole: MemberRole): void {
    if (actorRole === 'OWNER') return;
    if (actorRole === 'MANAGER' && (targetRole === 'WAITER' || targetRole === 'KITCHEN')) return;
    throw forbidden('Only an owner can manage owners and managers');
  }

  /** Memberships are cached in Redis for authentication; drop them after the commit so no stale role survives. */
  private invalidateStaffCache(): void {
    void this.cache.invalidate(STAFF_CACHE_NS);
  }
}

function toMemberView(m: { role: MemberRole; createdAt: Date; user: { id: string; email: string; fullName: string; deactivatedAt: Date | null } }) {
  return { userId: m.user.id, email: m.user.email, fullName: m.user.fullName, role: m.role, active: m.user.deactivatedAt === null, joinedAt: m.createdAt };
}

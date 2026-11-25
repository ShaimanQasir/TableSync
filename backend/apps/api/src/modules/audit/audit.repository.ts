import { Injectable } from '@nestjs/common';
import { olderThan, toPage, type Page } from '../../common/http/pagination';
import type { Prisma } from '../../database/generated/client';
import { PrismaService } from '../../database/prisma.service';

export interface AuditEntry {
  restaurantId: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  payload?: Prisma.InputJsonValue;
}

@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  async insert(entry: AuditEntry): Promise<void> {
    await this.prisma.db.auditLog.create({ data: { ...entry, payload: entry.payload ?? undefined } });
  }

  async list(restaurantId: string, limit: number, cursor: string | undefined, entityType: string | undefined) {
    const rows = await this.prisma.db.auditLog.findMany({
      where: { restaurantId, ...(entityType ? { entityType } : {}), ...olderThan<Prisma.AuditLogWhereInput>('createdAt', cursor) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: { id: true, action: true, entityType: true, entityId: true, payload: true, createdAt: true, actor: { select: { id: true, fullName: true } } },
    });
    return toPage(rows, limit, (r) => r.createdAt) satisfies Page<(typeof rows)[number]>;
  }
}

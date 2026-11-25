import { Injectable } from '@nestjs/common';
import type { PageQuery } from '@tablesync/contracts';
import { AuditEntry, AuditRepository } from './audit.repository';

/** Append-only record of sensitive actions (voids, price changes, role changes, payment decisions). */
@Injectable()
export class AuditService {
  constructor(private readonly repo: AuditRepository) {}

  /** Joins the caller's transaction, so an action and its audit entry commit or roll back together. */
  record(entry: AuditEntry): Promise<void> {
    return this.repo.insert(entry);
  }

  list(restaurantId: string, query: PageQuery & { entityType?: string | undefined }) {
    return this.repo.list(restaurantId, query.limit, query.cursor, query.entityType);
  }
}

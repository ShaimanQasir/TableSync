import { Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@tablesync/contracts';
import { CacheService } from '../../common/cache/cache.service';
import { unprocessable } from '../../common/errors/app-error';
import { ReferenceRepository } from './reference.repository';

export const REFERENCE_CACHE_NS = 'reference';
const REFERENCE_TTL_SEC = 3600;

type Kind = 'allergens' | 'diets' | 'units' | 'locales';

/** Reference lists (allergens, diets, units, locales, currencies) change almost never, so they live in Redis for an hour. */
@Injectable()
export class ReferenceService {
  constructor(
    private readonly repo: ReferenceRepository,
    private readonly cache: CacheService,
  ) {}

  getAll() {
    return this.cache.wrap(REFERENCE_CACHE_NS, ['all'], REFERENCE_TTL_SEC, () => this.repo.loadAll());
  }

  /** Rejects codes that are not in the reference list with a precise 422 instead of a raw foreign-key error. */
  async assertKnown(kind: Kind, codes: readonly string[]): Promise<void> {
    if (codes.length === 0) return;
    const known = new Set((await this.getAll())[kind].map((r) => r.code));
    const unknown = codes.filter((c) => !known.has(c));
    if (unknown.length > 0) throw unprocessable(ERROR_CODES.UNKNOWN_REFERENCE, `Unknown ${kind}: ${unknown.join(', ')}`, { unknown });
  }
}

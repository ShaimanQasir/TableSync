import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';

/**
 * Read-through cache on Redis with two guarantees:
 *  - namespaces are invalidated in O(1) by bumping a version counter (old keys simply expire);
 *  - concurrent misses for one key share a single loader call (no stampede inside one instance).
 * If Redis is unavailable the loader runs directly, so caching never breaks a request.
 */
@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);
  private readonly inflight = new Map<string, Promise<unknown>>();

  constructor(private readonly redis: RedisService) {}

  private async keyFor(namespace: string, parts: string[]): Promise<string> {
    const version = (await this.redis.client.get(`cache:ver:${namespace}`)) ?? '0';
    return `cache:${namespace}:v${version}:${parts.join(':')}`;
  }

  async wrap<T>(namespace: string, parts: string[], ttlSec: number, loader: () => Promise<T>): Promise<T> {
    let key: string;
    try {
      key = await this.keyFor(namespace, parts);
      const hit = await this.redis.client.get(key);
      if (hit !== null) return JSON.parse(hit) as T;
    } catch (err) {
      this.logger.warn(`Cache read skipped: ${(err as Error).message}`);
      return loader();
    }
    const pending = this.inflight.get(key) as Promise<T> | undefined;
    if (pending) return pending;
    const load = loader()
      .then(async (value) => {
        await this.redis.client.set(key, JSON.stringify(value), 'EX', ttlSec).catch((err: Error) =>
          this.logger.warn(`Cache write skipped: ${err.message}`));
        return value;
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, load);
    return load;
  }

  /** Makes every key of the namespace unreachable immediately. */
  async invalidate(namespace: string): Promise<void> {
    await this.redis.client.incr(`cache:ver:${namespace}`).catch((err: Error) =>
      this.logger.warn(`Cache invalidation failed for ${namespace}: ${err.message}`));
  }
}

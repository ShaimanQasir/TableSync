import { createHash, randomUUID } from 'node:crypto';
import { CanActivate, ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ERROR_CODES } from '@tablesync/contracts';
import type { Response } from 'express';
import { AppError } from '../errors/app-error';
import type { AuthedRequest } from '../auth/principal';
import { RedisService } from '../redis/redis.service';
import { RATE_LIMIT_KEY } from './rate-limit.decorator';
import { RATE_POLICIES, type RateKey, type RatePolicyName } from './rate-policies';

/**
 * Sliding-window rate limiter backed by Redis (atomic Lua script, shared by every API instance).
 * If Redis is down the guard fails open and logs, so an infrastructure fault never blocks customers.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const name = this.reflector.getAllAndOverride<RatePolicyName | undefined>(RATE_LIMIT_KEY, [context.getHandler(), context.getClass()]) ?? 'default';
    const policy = RATE_POLICIES[name];
    const http = context.switchToHttp();
    const req = http.getRequest<AuthedRequest>();
    const res = http.getResponse<Response>();

    let allowed: number, remaining: number, retryMs: number;
    try {
      [allowed, remaining, retryMs] = await this.redis.client.slidingWindow(
        `rl:${name}:${this.identity(policy.key, req)}`, policy.windowSec * 1000, policy.limit, randomUUID());
    } catch (err) {
      this.logger.warn(`Rate limiter unavailable, allowing request: ${(err as Error).message}`);
      return true;
    }

    res.setHeader('X-RateLimit-Limit', String(policy.limit));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    if (allowed === 1) return true;
    const retryAfter = Math.max(1, Math.ceil(retryMs / 1000));
    res.setHeader('Retry-After', String(retryAfter));
    throw new AppError(429, ERROR_CODES.RATE_LIMITED, `Too many requests. Try again in ${retryAfter} seconds.`, { retryAfterSec: retryAfter });
  }

  private identity(key: RateKey, req: AuthedRequest): string {
    const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    if (key === 'ip') return ip;
    if (key === 'principal') {
      const p = req.principal;
      return p ? (p.kind === 'staff' ? `u:${p.userId}` : `g:${p.guestId}`) : ip;
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return `${ip}:${createHash('sha256').update(email).digest('hex').slice(0, 16)}`;
  }
}

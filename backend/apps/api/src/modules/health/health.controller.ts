import { Message, setResponseMessage } from '../../common/http/response-envelope';
import { Controller, Get, Res, VERSION_NEUTRAL } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../../common/auth/auth.decorators';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { RedisService } from '../../common/redis/redis.service';
import { PrismaService } from '../../database/prisma.service';

@Controller({ path: 'health', version: VERSION_NEUTRAL })
@Public()
@RateLimit('publicRead')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /** The process is up. Used by load balancers and keep-alive pings. */
  @Get('live')
  @Message('Service is running')
  live() {
    return { status: 'ok' };
  }

  /** Dependencies answer. Responds 503 with the failing checks so deploys can wait for readiness. */
  @Get('ready')
  @Message('Service is ready')
  async ready(@Res({ passthrough: true }) res: Response) {
    const [db, cache] = await Promise.allSettled([this.prisma.isHealthy(), this.redis.ping()]);
    const checks = { database: db.status === 'fulfilled' ? 'up' : 'down', redis: cache.status === 'fulfilled' ? 'up' : 'down' };
    const healthy = Object.values(checks).every((c) => c === 'up');
    res.status(healthy ? 200 : 503);
    if (!healthy) setResponseMessage(res, 'Service is degraded');
    return { status: healthy ? 'ok' : 'degraded', checks };
  }
}

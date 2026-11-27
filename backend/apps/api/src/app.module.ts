import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { AuthCoreModule } from './common/auth/auth-core.module';
import { AuthGuard } from './common/auth/auth.guard';
import { ScopeGuard } from './common/auth/scope.guard';
import { MailModule } from './common/mail/mail.module';
import { MediaModule } from './common/media/media.module';
import { EventsModule } from './common/events/events.module';
import { ProblemDetailsFilter } from './common/errors/problem-details.filter';
import { HttpCacheInterceptor } from './common/http/http-cache';
import { QueryCountInterceptor } from './common/http/query-count.interceptor';
import { ResponseEnvelopeInterceptor } from './common/http/response-envelope';
import { TimeoutInterceptor } from './common/http/timeout.interceptor';
import { ZodValidationPipe } from './common/http/zod-validation.pipe';
import { RateLimitGuard } from './common/rate-limit/rate-limit.guard';
import { RedisModule } from './common/redis/redis.module';
import { SecurityModule } from './common/security/security.module';
import { ConfigModule } from './config/config.module';
import { PrismaModule } from './database/prisma.module';
import { AuditModule } from './modules/audit/audit.module';
import { BillingModule } from './modules/billing/billing.module';
import { CallsModule } from './modules/calls/calls.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { FloorModule } from './modules/floor/floor.module';
import { GamesModule } from './modules/games/games.module';
import { HealthModule } from './modules/health/health.module';
import { IdentityModule } from './modules/identity/identity.module';
import { KitchenModule } from './modules/kitchen/kitchen.module';
import { FeedbackModule } from './modules/feedback/feedback.module';
import { OrderingModule } from './modules/ordering/ordering.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { RecommendationsModule } from './modules/recommendations/recommendations.module';
import { ReferenceModule } from './modules/reference/reference.module';
import { ReportingModule } from './modules/reporting/reporting.module';
import { SessionsModule } from './modules/sessions/sessions.module';
import { TenancyModule } from './modules/tenancy/tenancy.module';

@Module({
  imports: [
    ConfigModule, PrismaModule, RedisModule, EventsModule, AuthCoreModule, SecurityModule, MailModule, MediaModule,
    ReferenceModule, AuditModule, HealthModule, IdentityModule, TenancyModule, FloorModule, SessionsModule, CatalogModule, OrderingModule, KitchenModule, CallsModule, BillingModule,
    RecommendationsModule, FeedbackModule, ReportingModule, RealtimeModule, GamesModule,
  ],
  providers: [
    // Guards run in this order: authenticate, rate-limit, then enforce tenant scope and role.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: ScopeGuard },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
    // Registered first so it wraps last: the ETag is computed over the payload, then everything is put in the envelope.
    { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
    { provide: APP_INTERCEPTOR, useClass: QueryCountInterceptor },
    { provide: APP_INTERCEPTOR, useClass: HttpCacheInterceptor },
    { provide: APP_INTERCEPTOR, useClass: TimeoutInterceptor },
  ],
})
export class AppModule {}

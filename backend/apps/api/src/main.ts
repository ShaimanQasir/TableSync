import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { Logger, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

if (existsSync('.env')) process.loadEnvFile('.env');

async function bootstrap(): Promise<void> {
  // Imported after the environment is loaded so configuration validation sees every variable.
  const [{ AppModule }, { APP_CONFIG }, middleware, { SocketAdapter }] = await Promise.all([
    import('./app.module'), import('./config/app-config'), import('./common/http/express-middleware'), import('./modules/realtime/socket.adapter'),
  ]);

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  const config = app.get<import('./config/app-config').AppConfig>(APP_CONFIG);

  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY);
  app.use(middleware.requestContext);
  app.use(helmet());
  app.use(compression());
  app.use(cookieParser());
  app.enableCors({
    origin: config.CORS_ORIGINS,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'If-None-Match', 'If-Match', 'X-Client-Platform', 'X-Request-Id'],
    exposedHeaders: ['ETag', 'Retry-After', 'X-Request-Id', 'X-Error-Code', 'Idempotent-Replayed', 'X-RateLimit-Limit', 'X-RateLimit-Remaining'],
  });
  app.useWebSocketAdapter(new SocketAdapter(app, config));
  app.useBodyParser('json', { limit: '256kb' });
  app.use(middleware.bodyParserErrors);
  app.use(middleware.jsonOnly);
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.enableShutdownHooks();

  await app.listen(config.PORT);
  new Logger('Bootstrap').log(`TableSync API listening on port ${config.PORT} (${config.NODE_ENV})`);
}

bootstrap().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

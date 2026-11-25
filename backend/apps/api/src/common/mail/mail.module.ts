import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/app-config';
import { createMailer, Mailer } from './mailer';

@Global()
@Module({
  providers: [{ provide: Mailer, inject: [APP_CONFIG], useFactory: (config: AppConfig) => createMailer(config) }],
  exports: [Mailer],
})
export class MailModule {}

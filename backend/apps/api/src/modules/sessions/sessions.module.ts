import { Module } from '@nestjs/common';
import { FloorModule } from '../floor/floor.module';
import { SessionsController } from './sessions.controller';
import { SessionsRepository } from './sessions.repository';
import { SessionsService } from './sessions.service';

@Module({ imports: [FloorModule], controllers: [SessionsController], providers: [SessionsRepository, SessionsService] })
export class SessionsModule {}

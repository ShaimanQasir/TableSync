import { Module } from '@nestjs/common';
import { FloorModule } from '../floor/floor.module';
import { CallsController } from './calls.controller';
import { CallsRepository } from './calls.repository';
import { CallsService } from './calls.service';

@Module({ imports: [FloorModule], controllers: [CallsController], providers: [CallsRepository, CallsService] })
export class CallsModule {}

import { Module } from '@nestjs/common';
import { FloorModule } from '../floor/floor.module';
import { RealtimeGateway } from './realtime.gateway';
import { RealtimeRepository } from './realtime.repository';

@Module({ imports: [FloorModule], providers: [RealtimeGateway, RealtimeRepository] })
export class RealtimeModule {}

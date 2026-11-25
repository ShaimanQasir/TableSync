import { Module } from '@nestjs/common';
import { FloorController } from './floor.controller';
import { FloorRepository } from './floor.repository';
import { FloorService } from './floor.service';

@Module({ controllers: [FloorController], providers: [FloorRepository, FloorService], exports: [FloorService] })
export class FloorModule {}

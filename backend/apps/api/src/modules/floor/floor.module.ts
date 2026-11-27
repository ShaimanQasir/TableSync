import { Module } from '@nestjs/common';
import { FloorController } from './floor.controller';
import { FloorRepository } from './floor.repository';
import { FloorService } from './floor.service';
import { QrImageService } from './qr/qr-image.service';

@Module({
  controllers: [FloorController],
  providers: [FloorRepository, FloorService, QrImageService],
  exports: [FloorService],
})
export class FloorModule {}

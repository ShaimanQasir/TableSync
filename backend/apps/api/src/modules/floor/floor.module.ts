import { Module } from '@nestjs/common';
import { APP_CONFIG } from '../../config/app-config';
import { FloorController } from './floor.controller';
import { FloorRepository } from './floor.repository';
import { FloorService } from './floor.service';
import { QrImageService } from './qr/qr-image.service';
import { createQrImageStore, QR_IMAGE_STORE } from './qr/qr-image.store';

@Module({
  controllers: [FloorController],
  providers: [FloorRepository, FloorService, QrImageService, { provide: QR_IMAGE_STORE, useFactory: createQrImageStore, inject: [APP_CONFIG] }],
  exports: [FloorService],
})
export class FloorModule {}

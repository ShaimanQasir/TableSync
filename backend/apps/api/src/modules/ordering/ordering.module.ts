import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { FloorModule } from '../floor/floor.module';
import { OrderingController } from './ordering.controller';
import { OrderingRepository } from './ordering.repository';
import { OrderingService } from './ordering.service';

@Module({
  imports: [CatalogModule, FloorModule],
  controllers: [OrderingController],
  providers: [OrderingRepository, OrderingService],
  exports: [OrderingService],
})
export class OrderingModule {}

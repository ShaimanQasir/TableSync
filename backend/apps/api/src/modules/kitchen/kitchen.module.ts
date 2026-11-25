import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { FloorModule } from '../floor/floor.module';
import { OrderingModule } from '../ordering/ordering.module';
import { KitchenController } from './kitchen.controller';
import { KitchenRepository } from './kitchen.repository';
import { KitchenService } from './kitchen.service';

@Module({
  imports: [CatalogModule, FloorModule, OrderingModule],
  controllers: [KitchenController],
  providers: [KitchenRepository, KitchenService],
})
export class KitchenModule {}

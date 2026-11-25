import { Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { CatalogRepository } from './catalog.repository';
import { CatalogService } from './catalog.service';
import { MenuChangePublisher } from './menu-change.publisher';
import { MenuReader } from './menu.reader';
import { PublicMenuController } from './public-menu.controller';
import { PublicMenuService } from './public-menu.service';

@Module({
  controllers: [CatalogController, PublicMenuController],
  providers: [CatalogRepository, CatalogService, MenuChangePublisher, MenuReader, PublicMenuService],
  exports: [MenuReader, PublicMenuService],
})
export class CatalogModule {}

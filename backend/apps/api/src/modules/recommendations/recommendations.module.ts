import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { RecommendationsController } from './recommendations.controller';
import { RecommendationsService } from './recommendations.service';

@Module({ imports: [CatalogModule], controllers: [RecommendationsController], providers: [RecommendationsService] })
export class RecommendationsModule {}

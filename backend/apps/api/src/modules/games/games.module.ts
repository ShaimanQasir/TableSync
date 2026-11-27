import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { GamesGateway } from './games.gateway';
import { GamesRepository } from './games.repository';
import { GamesService } from './games.service';
import { MatchScheduler } from './match.scheduler';
import { MatchStore } from './match.store';

@Module({ imports: [CatalogModule], providers: [GamesGateway, GamesRepository, GamesService, MatchScheduler, MatchStore] })
export class GamesModule {}

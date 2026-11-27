import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { GamesService } from './games.service';
import { MatchStore } from './match.store';

const INTERVAL_MS = 500;

/**
 * Advances matches whose deadline has passed. Deadlines are stored in Redis, so they survive a restart, and every save is
 * a compare-and-set, so it is safe for several API instances to run this at once.
 */
@Injectable()
export class MatchScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MatchScheduler.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private failing = false;

  constructor(
    private readonly store: MatchStore,
    private readonly games: GamesService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.run(), INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  private async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (const id of await this.store.due(Date.now())) {
        await this.games.tick(id).catch((err: Error) => this.logger.warn(`Could not advance match ${id}: ${err.message}`));
      }
      this.failing = false;
    } catch (err) {
      // Said once per outage, not twice a second.
      if (!this.failing) this.logger.warn(`Game deadlines are paused: ${(err as Error).message}`);
      this.failing = true;
    } finally {
      this.running = false;
    }
  }
}

import { AsyncLocalStorage } from 'node:async_hooks';
import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { APP_CONFIG, type AppConfig } from '../config/app-config';
import { countDbQuery } from '../common/context/request-context';
import { Prisma, PrismaClient } from './generated/client';

/** The client every repository uses: the active transaction when there is one, otherwise the pool. */
export type Db = Prisma.TransactionClient;

interface TxStore {
  tx: Db;
  afterCommit: Array<() => void>;
}

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('SQL');
  private readonly client: PrismaClient<'query'>;
  private readonly txStore = new AsyncLocalStorage<TxStore>();

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.client = new PrismaClient({
      adapter: new PrismaPg({ connectionString: config.DATABASE_URL, max: 10 }),
      log: [{ emit: 'event', level: 'query' }],
    });
    this.client.$on('query', (event: Prisma.QueryEvent) => {
      countDbQuery();
      if (config.DB_LOG_QUERIES) this.logger.debug(`${event.duration}ms ${event.query}`);
    });
  }

  /** Always use this inside repositories: it joins the surrounding transaction automatically. */
  get db(): Db {
    return this.txStore.getStore()?.tx ?? this.client;
  }

  /**
   * Runs `fn` atomically. Nested calls join the outer transaction. Callbacks registered with
   * `afterCommit` run only after a successful commit and are dropped on rollback.
   */
  async transaction<T>(fn: () => Promise<T>, isolationLevel?: Prisma.TransactionIsolationLevel): Promise<T> {
    if (this.txStore.getStore()) return fn();
    const afterCommit: Array<() => void> = [];
    const result = await this.client.$transaction((tx) => this.txStore.run({ tx, afterCommit }, fn), {
      maxWait: 5000,
      timeout: 15000,
      ...(isolationLevel ? { isolationLevel } : {}),
    });
    for (const callback of afterCommit) {
      try {
        callback();
      } catch (err) {
        this.logger.error(`afterCommit callback failed: ${(err as Error).message}`);
      }
    }
    return result;
  }

  /** Serialises transactions that name the same key until each commits or rolls back. Call inside `transaction()`. */
  async advisoryLock(key: string): Promise<void> {
    await this.db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
  }

  afterCommit(callback: () => void): void {
    const store = this.txStore.getStore();
    if (store) store.afterCommit.push(callback);
    else callback();
  }

  async isHealthy(): Promise<boolean> {
    await this.client.$queryRaw`SELECT 1`;
    return true;
  }

  async onModuleInit(): Promise<void> {
    await this.client.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }
}

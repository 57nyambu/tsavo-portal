import path from 'node:path';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { AppConfig } from '../config/app-config.js';
import * as schema from './schema.js';

export type Database = NodePgDatabase<typeof schema>;
/** The argument of `db.transaction(async (tx) => …)`. */
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
/** Either the database itself or a transaction on it. */
export type Executor = Database | Tx;

export const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '../../drizzle');

export function createPool(config: Pick<AppConfig, 'database'>): Pool {
  return new Pool({
    connectionString: config.database.url,
    max: config.database.poolMax,
    ssl: config.database.ssl ? { rejectUnauthorized: false } : undefined,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
}

export async function runMigrations(db: Database): Promise<void> {
  await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
}

@Injectable()
export class DbService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DbService.name);
  readonly pool: Pool;
  readonly db: Database;

  constructor(private readonly config: AppConfig) {
    this.pool = createPool(config);
    this.pool.on('error', (error) => this.logger.error(`Idle database connection error: ${error.message}`));
    this.db = drizzle(this.pool, { schema });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.db.execute(sql`select 1`);
    } catch (error) {
      throw new Error(`Cannot connect to the database (check DATABASE_URL): ${(error as Error).message}`);
    }
    if (this.config.database.autoMigrate) {
      await runMigrations(this.db);
      this.logger.log('Database is up to date (migrations applied)');
    }
  }

  async ping(): Promise<boolean> {
    try {
      await this.db.execute(sql`select 1`);
      return true;
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}

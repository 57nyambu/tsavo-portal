import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Database from 'better-sqlite3';
import { DIR_MODE, StorageService } from './storage.service.js';

interface Migration {
  version: number;
  name: string;
  sql: string;
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial schema',
    sql: `
      CREATE TABLE counters (
        key   TEXT PRIMARY KEY,
        value INTEGER NOT NULL
      );

      CREATE TABLE applications (
        id                       INTEGER PRIMARY KEY AUTOINCREMENT,
        reference                TEXT    NOT NULL UNIQUE,
        intake_year              INTEGER NOT NULL,
        status                   TEXT    NOT NULL DEFAULT 'SUBMITTED',
        applicant_name           TEXT    NOT NULL,
        gender                   TEXT    NOT NULL,
        date_of_birth            TEXT    NOT NULL,
        county                   TEXT    NOT NULL,
        sub_county               TEXT    NOT NULL,
        kjsea_index              TEXT    NOT NULL,
        kjsea_level              TEXT    NOT NULL,
        kjsea_points             REAL    NOT NULL,
        senior_school            TEXT    NOT NULL,
        annual_fees              INTEGER NOT NULL,
        contact_name             TEXT    NOT NULL,
        contact_phone            TEXT    NOT NULL,
        contact_email            TEXT    NOT NULL,
        orphan_status            TEXT    NOT NULL,
        household_monthly_income INTEGER NOT NULL,
        priority_county          INTEGER NOT NULL DEFAULT 0,
        data_json                TEXT    NOT NULL,
        summary_json             TEXT    NOT NULL,
        documents_json           TEXT    NOT NULL,
        storage_path             TEXT    NOT NULL,
        payload_sha256           TEXT    NOT NULL,
        ip_address               TEXT,
        user_agent               TEXT,
        applicant_email_status   TEXT    NOT NULL DEFAULT 'PENDING',
        admin_email_status       TEXT    NOT NULL DEFAULT 'PENDING',
        submitted_at             TEXT    NOT NULL,
        updated_at               TEXT    NOT NULL
      );
      CREATE UNIQUE INDEX ux_applications_kjsea ON applications (intake_year, kjsea_index);
      CREATE INDEX ix_applications_county ON applications (county);
      CREATE INDEX ix_applications_submitted ON applications (submitted_at);

      CREATE TABLE submission_tickets (
        token_hash  TEXT PRIMARY KEY,
        kjsea_index TEXT NOT NULL,
        ip_address  TEXT,
        created_at  TEXT NOT NULL,
        expires_at  TEXT NOT NULL,
        consumed_at TEXT,
        reference   TEXT
      );
      CREATE INDEX ix_tickets_expires ON submission_tickets (expires_at);
    `,
  },
];

export function openDatabase(file: string, options: Database.Options = {}): Database.Database {
  mkdirSync(path.dirname(file), { recursive: true, mode: DIR_MODE });
  const db = new Database(file, options);
  if (!options.readonly) {
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = NORMAL');
  }
  db.pragma('busy_timeout = 5000');
  db.pragma('foreign_keys = ON');
  return db;
}

function migrate(db: Database.Database): string[] {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version    INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    applied_at TEXT NOT NULL
  )`);
  const applied = new Set(
    (db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[]).map((row) => row.version),
  );
  const ran: string[] = [];
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    db.transaction(() => {
      db.exec(migration.sql);
      db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(
        migration.version,
        migration.name,
        new Date().toISOString(),
      );
    })();
    ran.push(`${migration.version} (${migration.name})`);
  }
  return ran;
}

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  readonly db: Database.Database;

  constructor(storage: StorageService) {
    this.db = openDatabase(storage.databaseFile);
    const ran = migrate(this.db);
    if (ran.length) this.logger.log(`Applied database migrations: ${ran.join(', ')}`);
  }

  /** Runs `fn` inside a single SQLite transaction (rolled back if it throws). */
  transaction<T>(fn: () => T): T {
    return this.db.transaction(fn)();
  }

  /** Atomically increments and returns a named counter (used for reference numbers). */
  nextSequence(key: string): number {
    const row = this.db
      .prepare(
        `INSERT INTO counters (key, value) VALUES (?, 1)
         ON CONFLICT(key) DO UPDATE SET value = value + 1
         RETURNING value`,
      )
      .get(key) as { value: number };
    return row.value;
  }

  ping(): boolean {
    return (this.db.prepare('SELECT 1 AS ok').get() as { ok: number }).ok === 1;
  }

  onModuleDestroy(): void {
    this.db.close();
  }
}

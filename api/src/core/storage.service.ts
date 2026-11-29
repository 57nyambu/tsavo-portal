import { copyFileSync, mkdirSync, renameSync, unlinkSync } from 'node:fs';
import { readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AppConfig } from '../config/app-config.js';

/** Directories are private to the service user; files are never world-readable. */
export const DIR_MODE = 0o750;
export const FILE_MODE = 0o640;

/**
 * Owns the on-disk layout under STORAGE_DIR:
 *
 *   STORAGE_DIR/
 *     database/ignite.sqlite                 application index (SQLite, WAL)
 *     applications/<year>/<reference>/
 *       application.json                     full submission + document manifest (sha256)
 *       documents/<reference>_<doc>.<ext>    uploaded files, renamed server-side
 *     tmp/                                   in-flight uploads (swept automatically)
 *     exports/                               CSV exports
 *
 * Nothing here is ever served over HTTP.
 */
@Injectable()
export class StorageService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(StorageService.name);
  private sweepTimer?: NodeJS.Timeout;

  readonly root: string;
  readonly tmpDir: string;
  readonly applicationsDir: string;
  readonly exportsDir: string;
  readonly databaseFile: string;

  constructor(config: AppConfig) {
    this.root = config.storageDir;
    this.tmpDir = path.join(this.root, 'tmp');
    this.applicationsDir = path.join(this.root, 'applications');
    this.exportsDir = path.join(this.root, 'exports');
    this.databaseFile = path.join(this.root, 'database', 'ignite.sqlite');

    for (const dir of [this.root, this.tmpDir, this.applicationsDir, this.exportsDir, path.dirname(this.databaseFile)]) {
      mkdirSync(dir, { recursive: true, mode: DIR_MODE });
    }
  }

  onModuleInit(): void {
    void this.sweepTmp();
    this.sweepTimer = setInterval(() => void this.sweepTmp(), 60 * 60 * 1000);
    this.sweepTimer.unref();
  }

  onModuleDestroy(): void {
    if (this.sweepTimer) clearInterval(this.sweepTimer);
  }

  applicationDir(intakeYear: number, reference: string): string {
    return path.join(this.applicationsDir, String(intakeYear), reference);
  }

  /** Path relative to STORAGE_DIR, always with forward slashes (stored in the database and emails). */
  toRelative(absolutePath: string): string {
    return path.relative(this.root, absolutePath).split(path.sep).join('/');
  }

  async removeFiles(paths: string[]): Promise<void> {
    await Promise.all(paths.map((file) => rm(file, { force: true }).catch(() => undefined)));
  }

  /** Deletes abandoned in-flight uploads (aborted requests, crashes). */
  async sweepTmp(maxAgeMs = 6 * 60 * 60 * 1000): Promise<void> {
    try {
      const now = Date.now();
      let removed = 0;
      for (const name of await readdir(this.tmpDir)) {
        const file = path.join(this.tmpDir, name);
        const info = await stat(file).catch(() => null);
        if (info && now - info.mtimeMs > maxAgeMs) {
          await rm(file, { force: true, recursive: true });
          removed += 1;
        }
      }
      if (removed) this.logger.log(`Removed ${removed} abandoned upload(s) from tmp/`);
    } catch (error) {
      this.logger.warn(`Temp sweep failed: ${(error as Error).message}`);
    }
  }
}

/** Atomic rename within the same filesystem, with a copy fallback across mounts. */
export function moveFileSync(from: string, to: string): void {
  try {
    renameSync(from, to);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error;
    copyFileSync(from, to);
    unlinkSync(from);
  }
}

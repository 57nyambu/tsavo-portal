import { Injectable, Logger } from '@nestjs/common';
import { DbService } from './db.service.js';
import { auditLogs } from './schema.js';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly database: DbService) {}

  /** Never throws: an audit write failing must not break the action being audited. */
  async record(entry: { actorId?: string | null; action: string; entity?: string; entityId?: string; ip?: string; meta?: Record<string, unknown> }): Promise<void> {
    try {
      await this.database.db.insert(auditLogs).values({
        actorId: entry.actorId ?? null,
        action: entry.action,
        entity: entry.entity ?? null,
        entityId: entry.entityId ?? null,
        ipAddress: entry.ip || null,
        meta: entry.meta ?? null,
      });
    } catch (error) {
      this.logger.error(`Audit log write failed (${entry.action}): ${(error as Error).message}`);
    }
  }
}

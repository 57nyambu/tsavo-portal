import { Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import { hashToken, newToken } from '../auth/tokens.js';
import { DbService, type Executor } from '../db/db.service.js';
import { submissionTickets } from '../db/schema.js';

/**
 * A submission ticket is issued after the application passes Turnstile and validation
 * (POST /applications/precheck). The multipart upload must present it, so documents are
 * only accepted from verified sessions — and the check happens before the body is read.
 */
export interface SubmissionTicket {
  tokenHash: string;
  userId: string;
  kjseaIndex: string;
}

const TTL_MS = 60 * 60 * 1000;

@Injectable()
export class SubmissionTicketsService {
  constructor(private readonly database: DbService) {}

  async issue(userId: string, kjseaIndex: string, ipAddress: string): Promise<{ ticket: string; expiresAt: string }> {
    const ticket = newToken();
    const expiresAt = new Date(Date.now() + TTL_MS);
    const { db } = this.database;
    await db.delete(submissionTickets).where(lt(submissionTickets.expiresAt, new Date(Date.now() - 24 * TTL_MS)));
    await db.insert(submissionTickets).values({ tokenHash: hashToken(ticket), userId, kjseaIndex, ipAddress: ipAddress || null, expiresAt });
    return { ticket, expiresAt: expiresAt.toISOString() };
  }

  /** The ticket if it exists, belongs to this user, has not expired and has not been used. */
  async findValid(ticket: string, userId: string): Promise<SubmissionTicket | null> {
    if (ticket.length < 20 || ticket.length > 100) return null;
    const [row] = await this.database.db
      .select({ tokenHash: submissionTickets.tokenHash, userId: submissionTickets.userId, kjseaIndex: submissionTickets.kjseaIndex })
      .from(submissionTickets)
      .where(and(eq(submissionTickets.tokenHash, hashToken(ticket)), eq(submissionTickets.userId, userId), isNull(submissionTickets.consumedAt), gt(submissionTickets.expiresAt, new Date())))
      .limit(1);
    return row ?? null;
  }

  async consume(executor: Executor, ticket: SubmissionTicket, reference: string): Promise<void> {
    await executor.update(submissionTickets).set({ consumedAt: new Date(), reference }).where(eq(submissionTickets.tokenHash, ticket.tokenHash));
  }
}

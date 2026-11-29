import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../core/database.service.js';

/**
 * A submission ticket is issued after the application passes Turnstile and validation
 * (POST /applications/precheck). The multipart upload must present it, so documents are
 * only accepted from verified sessions — and the check happens before the body is read.
 */
export interface SubmissionTicket {
  tokenHash: string;
  kjseaIndex: string;
  expiresAt: string;
}

const TTL_MS = 60 * 60 * 1000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class SubmissionTicketsService {
  constructor(private readonly database: DatabaseService) {}

  issue(kjseaIndex: string, ipAddress: string): { ticket: string; expiresAt: string } {
    const ticket = randomBytes(32).toString('base64url');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + TTL_MS).toISOString();
    const db = this.database.db;

    db.prepare('DELETE FROM submission_tickets WHERE expires_at < ?').run(new Date(now.getTime() - 24 * TTL_MS).toISOString());
    db.prepare(
      `INSERT INTO submission_tickets (token_hash, kjsea_index, ip_address, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(hashToken(ticket), kjseaIndex, ipAddress, now.toISOString(), expiresAt);

    return { ticket, expiresAt };
  }

  /** Returns the ticket if it exists, has not expired and has not been used. */
  findValid(ticket: string): SubmissionTicket | null {
    if (ticket.length < 20 || ticket.length > 100) return null;
    const row = this.database.db
      .prepare(
        `SELECT token_hash AS tokenHash, kjsea_index AS kjseaIndex, expires_at AS expiresAt
         FROM submission_tickets
         WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > ?`,
      )
      .get(hashToken(ticket), new Date().toISOString()) as SubmissionTicket | undefined;
    return row ?? null;
  }

  consume(ticket: SubmissionTicket, reference: string): void {
    this.database.db
      .prepare('UPDATE submission_tickets SET consumed_at = ?, reference = ? WHERE token_hash = ?')
      .run(new Date().toISOString(), reference, ticket.tokenHash);
  }
}

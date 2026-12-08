import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import type { SubmissionTicket } from '../applications/submission-tickets.service.js';
import type { AuthUser } from '../auth/auth.types.js';

export interface ClientRequest extends Request {
  clientIp?: string;
  submissionTicket?: SubmissionTicket;
  /** Set by the session middleware when a valid session cookie is present. */
  user?: AuthUser;
  sessionId?: string;
}

/**
 * Real client IP. Behind nginx, Express resolves it from X-Forwarded-For (TRUST_PROXY).
 * When the site is proxied by Cloudflare, enable TRUST_CF_CONNECTING_IP to use CF-Connecting-IP.
 */
export function resolveClientIp(req: Request, trustCfConnectingIp: boolean): string {
  if (trustCfConnectingIp) {
    const header = req.headers['cf-connecting-ip'];
    if (typeof header === 'string' && header.trim()) return header.trim();
  }
  return req.ip ?? req.socket.remoteAddress ?? 'unknown';
}

/** Rate limits per real client IP rather than per proxy address. */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, any>): Promise<string> {
    return (req as ClientRequest).clientIp ?? (req as ClientRequest).ip ?? 'unknown';
  }
}

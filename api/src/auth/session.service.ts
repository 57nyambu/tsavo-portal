import { Injectable, Logger } from '@nestjs/common';
import { eq, lt } from 'drizzle-orm';
import type { CookieOptions, Request, Response } from 'express';
import { AppConfig } from '../config/app-config.js';
import { DbService } from '../db/db.service.js';
import { sessions, users } from '../db/schema.js';
import type { AuthUser, UserRole } from './auth.types.js';
import { hashToken, newToken } from './tokens.js';

export interface ResolvedSession {
  sessionId: string;
  user: AuthUser;
}

type UserRow = typeof users.$inferSelect;

export const toAuthUser = (row: Pick<UserRow, 'id' | 'email' | 'name' | 'phone' | 'role' | 'emailVerifiedAt' | 'createdAt'>): AuthUser => ({
  id: row.id,
  email: row.email,
  name: row.name,
  phone: row.phone,
  role: row.role,
  emailVerified: row.emailVerifiedAt !== null,
  createdAt: row.createdAt.toISOString(),
});

function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  constructor(
    private readonly config: AppConfig,
    private readonly database: DbService,
  ) {}

  private cookieOptions(expires?: Date): CookieOptions {
    return { httpOnly: true, sameSite: 'lax', secure: this.config.isProduction, path: '/', ...(expires ? { expires } : {}) };
  }

  /** Admins get shorter sessions than families. */
  private lifetimeMs(role: UserRole): number {
    const { applicantDays, adminHours } = this.config.sessions;
    return role === 'ADMIN' ? adminHours * 3_600_000 : applicantDays * 86_400_000;
  }

  async create(res: Response, user: { id: string; role: UserRole }, ctx: { ip: string; userAgent: string }): Promise<void> {
    const token = newToken();
    const expiresAt = new Date(Date.now() + this.lifetimeMs(user.role));
    await this.database.db.insert(sessions).values({
      userId: user.id,
      tokenHash: hashToken(token),
      ipAddress: ctx.ip || null,
      userAgent: ctx.userAgent || null,
      expiresAt,
    });
    res.cookie(this.config.sessions.cookieName, token, this.cookieOptions(expiresAt));
    // Opportunistic cleanup of long-expired sessions.
    void this.database.db.delete(sessions).where(lt(sessions.expiresAt, new Date(Date.now() - 7 * 86_400_000))).catch(() => undefined);
  }

  /** Looks up the session named by the request's cookie. Returns null when absent, expired or the account is disabled. */
  async resolve(req: Request): Promise<ResolvedSession | null> {
    const token = readCookie(req.headers.cookie, this.config.sessions.cookieName);
    if (!token || token.length > 100) return null;

    const [row] = await this.database.db
      .select({ session: sessions, user: users })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.tokenHash, hashToken(token)))
      .limit(1);
    if (!row || row.session.expiresAt.getTime() <= Date.now() || row.user.disabledAt) return null;

    if (Date.now() - row.session.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
      this.database.db.update(sessions).set({ lastUsedAt: new Date() }).where(eq(sessions.id, row.session.id)).catch((error: Error) => this.logger.warn(error.message));
    }
    return { sessionId: row.session.id, user: toAuthUser(row.user) };
  }

  async destroy(req: Request, res: Response): Promise<void> {
    const token = readCookie(req.headers.cookie, this.config.sessions.cookieName);
    if (token) await this.database.db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
    res.clearCookie(this.config.sessions.cookieName, this.cookieOptions());
  }

  /** Signs a user out everywhere (password reset, account disabled). */
  async destroyAllFor(userId: string): Promise<void> {
    await this.database.db.delete(sessions).where(eq(sessions.userId, userId));
  }
}

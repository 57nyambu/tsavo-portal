import { randomBytes } from 'node:crypto';
import { ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import type { Response } from 'express';
import { AppConfig } from '../config/app-config.js';
import { parseBody } from '../common/validation.js';
import { MailService } from '../core/mail.service.js';
import { TurnstileService } from '../core/turnstile.service.js';
import { AuditService } from '../db/audit.service.js';
import { isUniqueViolation } from '../db/errors.js';
import { DbService } from '../db/db.service.js';
import { authTokens, sessions, users } from '../db/schema.js';
import { resetPasswordMessage, verifyEmailMessage } from './auth-emails.js';
import { ForgotPasswordSchema, LoginSchema, ResetPasswordSchema, SignupSchema, VerifyEmailSchema } from './auth.schemas.js';
import type { AuthUser } from './auth.types.js';
import { PasswordService } from './password.service.js';
import { SessionService, toAuthUser } from './session.service.js';
import { hashToken, newToken } from './tokens.js';

export interface RequestContext {
  ip: string;
  userAgent: string;
}

const MAX_FAILED_LOGINS = 8;
const LOCK_MINUTES = 15;
const VERIFY_TTL_MS = 48 * 3_600_000;
const RESET_TTL_MS = 3_600_000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  /** Verified against when the e-mail is unknown, so response time does not reveal which accounts exist. */
  private readonly dummyHash: Promise<string>;

  constructor(
    private readonly config: AppConfig,
    private readonly database: DbService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly turnstile: TurnstileService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {
    this.dummyHash = this.passwords.hash(randomBytes(12).toString('hex'));
  }

  private get portalUrl(): string {
    return this.config.portalUrl || 'http://localhost:5173';
  }

  async signup(body: unknown, ctx: RequestContext, res: Response): Promise<{ user: AuthUser }> {
    const input = parseBody(SignupSchema, body);
    await this.turnstile.assertHuman(input.turnstileToken, ctx.ip, 'signup');

    const emailInUse = new ConflictException({
      code: 'EMAIL_IN_USE',
      message: 'An account with this email address already exists. Log in instead, or reset your password.',
    });
    const [existing] = await this.database.db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
    if (existing) throw emailInUse;

    const passwordHash = await this.passwords.hash(input.password);
    let user: typeof users.$inferSelect;
    try {
      [user] = await this.database.db
        .insert(users)
        .values({ email: input.email, name: input.name, phone: input.phone ?? null, passwordHash, lastLoginAt: new Date() })
        .returning();
    } catch (error) {
      if (isUniqueViolation(error)) throw emailInUse;
      throw error;
    }

    await this.sessions.create(res, user, ctx);
    void this.audit.record({ actorId: user.id, action: 'auth.signup', entity: 'user', entityId: user.id, ip: ctx.ip });
    void this.sendVerification(user);
    return { user: toAuthUser(user) };
  }

  async login(body: unknown, ctx: RequestContext, res: Response): Promise<{ user: AuthUser }> {
    const input = parseBody(LoginSchema, body);
    await this.turnstile.assertHuman(input.turnstileToken, ctx.ip, 'login');

    const invalid = () => new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Incorrect email or password.' });
    const [user] = await this.database.db.select().from(users).where(eq(users.email, input.email)).limit(1);
    if (!user) {
      await this.passwords.verify(input.password, await this.dummyHash);
      throw invalid();
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
      throw new HttpException(
        { code: 'TOO_MANY_ATTEMPTS', message: `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}, or reset your password.` },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const correct = await this.passwords.verify(input.password, user.passwordHash);
    if (!correct) {
      const failed = user.failedLoginCount + 1;
      const lock = failed >= MAX_FAILED_LOGINS;
      await this.database.db
        .update(users)
        .set({ failedLoginCount: lock ? 0 : failed, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : user.lockedUntil })
        .where(eq(users.id, user.id));
      if (lock) void this.audit.record({ actorId: user.id, action: 'auth.locked', entity: 'user', entityId: user.id, ip: ctx.ip });
      throw invalid();
    }

    if (user.disabledAt) {
      throw new ForbiddenException({ code: 'ACCOUNT_DISABLED', message: `This account has been disabled. Contact ${this.config.foundation.email}.` });
    }

    await this.database.db.update(users).set({ failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(users.id, user.id));
    await this.sessions.create(res, user, ctx);
    void this.audit.record({ actorId: user.id, action: 'auth.login', entity: 'user', entityId: user.id, ip: ctx.ip });
    return { user: toAuthUser(user) };
  }

  /** Always answers the same way, whether or not the address has an account. */
  async forgotPassword(body: unknown, ctx: RequestContext): Promise<{ ok: true }> {
    const input = parseBody(ForgotPasswordSchema, body);
    await this.turnstile.assertHuman(input.turnstileToken, ctx.ip, 'forgot_password');

    const [user] = await this.database.db.select().from(users).where(eq(users.email, input.email)).limit(1);
    if (user && !user.disabledAt) {
      const token = await this.issueToken(user.id, 'RESET_PASSWORD', RESET_TTL_MS);
      const message = resetPasswordMessage(user, `${this.portalUrl}/reset-password?token=${token}`, this.config.foundation.email);
      void this.mail.send({ ...message, to: [user.email], idempotencyKey: `reset/${hashToken(token).slice(0, 24)}`, tags: [{ name: 'category', value: 'password_reset' }] });
      void this.audit.record({ actorId: user.id, action: 'auth.password_reset_requested', entity: 'user', entityId: user.id, ip: ctx.ip });
    }
    return { ok: true };
  }

  async resetPassword(body: unknown, ctx: RequestContext): Promise<{ ok: true }> {
    const input = parseBody(ResetPasswordSchema, body);
    const passwordHash = await this.passwords.hash(input.password);

    const userId = await this.database.db.transaction(async (tx) => {
      const [token] = await tx
        .update(authTokens)
        .set({ usedAt: new Date() })
        .where(and(eq(authTokens.tokenHash, hashToken(input.token)), eq(authTokens.purpose, 'RESET_PASSWORD'), isNull(authTokens.usedAt), gt(authTokens.expiresAt, new Date())))
        .returning({ userId: authTokens.userId });
      if (!token) {
        throw new BadRequestException({ code: 'INVALID_TOKEN', message: 'This reset link is invalid or has expired. Request a new one.' });
      }
      await tx
        .update(users)
        .set({ passwordHash, failedLoginCount: 0, lockedUntil: null, emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`, updatedAt: new Date() })
        .where(eq(users.id, token.userId));
      await tx.delete(sessions).where(eq(sessions.userId, token.userId));
      return token.userId;
    });
    void this.audit.record({ actorId: userId, action: 'auth.password_reset', entity: 'user', entityId: userId, ip: ctx.ip });
    return { ok: true };
  }

  async verifyEmail(body: unknown): Promise<{ ok: true }> {
    const input = parseBody(VerifyEmailSchema, body);
    await this.database.db.transaction(async (tx) => {
      const [token] = await tx
        .update(authTokens)
        .set({ usedAt: new Date() })
        .where(and(eq(authTokens.tokenHash, hashToken(input.token)), eq(authTokens.purpose, 'VERIFY_EMAIL'), isNull(authTokens.usedAt), gt(authTokens.expiresAt, new Date())))
        .returning({ userId: authTokens.userId });
      if (!token) throw new BadRequestException({ code: 'INVALID_TOKEN', message: 'This confirmation link is invalid or has expired. Log in and request a new one.' });
      await tx.update(users).set({ emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`, updatedAt: new Date() }).where(eq(users.id, token.userId));
    });
    return { ok: true };
  }

  async resendVerification(userId: string): Promise<{ ok: true }> {
    const [user] = await this.database.db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (user && !user.emailVerifiedAt) await this.sendVerification(user);
    return { ok: true };
  }

  private async sendVerification(user: typeof users.$inferSelect): Promise<void> {
    try {
      const token = await this.issueToken(user.id, 'VERIFY_EMAIL', VERIFY_TTL_MS);
      const message = verifyEmailMessage(user, `${this.portalUrl}/verify-email?token=${token}`, this.config.foundation.email);
      await this.mail.send({ ...message, to: [user.email], idempotencyKey: `verify/${hashToken(token).slice(0, 24)}`, tags: [{ name: 'category', value: 'verify_email' }] });
    } catch (error) {
      this.logger.error(`Could not send verification email to user ${user.id}: ${(error as Error).message}`);
    }
  }

  /** Creates a single-use token and invalidates earlier unused ones of the same kind. */
  private async issueToken(userId: string, purpose: 'VERIFY_EMAIL' | 'RESET_PASSWORD', ttlMs: number): Promise<string> {
    const token = newToken();
    await this.database.db.transaction(async (tx) => {
      await tx
        .update(authTokens)
        .set({ usedAt: new Date() })
        .where(and(eq(authTokens.userId, userId), eq(authTokens.purpose, purpose), isNull(authTokens.usedAt)));
      await tx.insert(authTokens).values({ userId, purpose, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + ttlMs) });
    });
    return token;
  }
}

import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { PasswordService } from '../auth/password.service.js';
import type { Database } from './db.service.js';
import { users } from './schema.js';

export interface EnsureAdminResult {
  email: string;
  created: boolean;
  promoted: boolean;
  /** The account exists but is disabled (the seed leaves it that way; `admin:create` re-enables it). */
  disabled: boolean;
  /** Only set when a password was generated for a newly created account. */
  generatedPassword?: string;
}

/**
 * Creates the administrator, or promotes an existing account to administrator.
 *
 * Idempotent and conservative, because the seed can run on every deploy: it changes only what is
 * missing, never touches an existing password unless `resetPassword` is set, and never re-enables a
 * disabled account unless `reactivate` is set (an explicit `npm run admin:create`).
 */
export async function ensureAdmin(
  db: Database,
  input: { email: string; name: string; password?: string; resetPassword?: boolean; reactivate?: boolean },
): Promise<EnsureAdminResult> {
  const passwords = new PasswordService();
  const email = input.email.trim().toLowerCase();
  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  if (existing) {
    const changes: Partial<typeof users.$inferInsert> = {};
    if (existing.role !== 'ADMIN') changes.role = 'ADMIN';
    if (!existing.emailVerifiedAt) changes.emailVerifiedAt = new Date();
    if (input.reactivate && existing.disabledAt) changes.disabledAt = null;
    if (input.resetPassword && input.password) {
      changes.passwordHash = await passwords.hash(input.password);
      changes.failedLoginCount = 0;
      changes.lockedUntil = null;
    }
    if (Object.keys(changes).length) await db.update(users).set({ ...changes, updatedAt: new Date() }).where(eq(users.id, existing.id));
    return { email, created: false, promoted: changes.role === 'ADMIN', disabled: Boolean(existing.disabledAt) && !changes.hasOwnProperty('disabledAt') };
  }

  const generated = input.password ? undefined : randomBytes(12).toString('base64url');
  await db.insert(users).values({
    email,
    name: input.name,
    passwordHash: await passwords.hash(input.password ?? (generated as string)),
    role: 'ADMIN',
    emailVerifiedAt: new Date(),
  });
  return { email, created: true, promoted: false, disabled: false, generatedPassword: generated };
}

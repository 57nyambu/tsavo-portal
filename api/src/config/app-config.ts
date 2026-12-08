import path from 'node:path';
import { z } from 'zod';

export type AppEnv = 'development' | 'production' | 'test';

/**
 * Typed runtime configuration, built once from environment variables.
 * The class doubles as the dependency-injection token: inject `AppConfig` anywhere.
 */
export abstract class AppConfig {
  declare readonly env: AppEnv;
  declare readonly isProduction: boolean;
  declare readonly host: string;
  declare readonly port: number;
  declare readonly trustProxy: boolean | number | string;
  /** Test-only: turns request throttling off. Refused in production. */
  declare readonly rateLimitDisabled: boolean;
  declare readonly trustCfConnectingIp: boolean;
  declare readonly corsOrigins: string[];
  declare readonly portalUrl: string;
  declare readonly storageDir: string;
  declare readonly database: {
    readonly url: string;
    readonly ssl: boolean;
    readonly poolMax: number;
    readonly autoMigrate: boolean;
  };
  declare readonly sessions: {
    readonly cookieName: string;
    readonly applicantDays: number;
    readonly adminHours: number;
  };
  declare readonly intakeYear: number;
  declare readonly referencePrefix: string;
  declare readonly applicationsOpen: boolean;
  declare readonly deadline: Date | null;
  declare readonly priorityCounty: string;
  declare readonly maxSubmissionBytes: number;
  declare readonly turnstile: {
    readonly siteKey: string;
    readonly secretKey: string;
    readonly allowedHostnames: string[];
    readonly verifyUrl: string;
  };
  declare readonly mail: {
    readonly apiKey: string;
    readonly from: string;
    readonly replyTo: string;
    readonly adminRecipients: string[];
  };
  declare readonly foundation: {
    readonly email: string;
    readonly phone: string;
  };
}

export function isAcceptingApplications(config: AppConfig, now = new Date()): boolean {
  return config.applicationsOpen && (!config.deadline || now.getTime() <= config.deadline.getTime());
}

const flag = (fallback: boolean) =>
  z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((value, ctx) => {
      if (value === undefined) return fallback;
      if (['true', '1', 'yes', 'on'].includes(value)) return true;
      if (['false', '0', 'no', 'off'].includes(value)) return false;
      ctx.addIssue({ code: 'custom', message: 'must be true or false' });
      return z.NEVER;
    });

const list = z
  .string()
  .optional()
  .transform((value) =>
    (value ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  );

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  HOST: z.string().trim().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4310),
  TRUST_PROXY: z.string().trim().default('loopback'),
  TRUST_CF_CONNECTING_IP: flag(false),
  RATE_LIMIT_DISABLED: flag(false),
  CORS_ORIGINS: list,
  PORTAL_URL: z.string().trim().default(''),
  STORAGE_DIR: z.string().trim().default('./storage'),
  DATABASE_URL: z.string().trim().min(1, 'is required, e.g. postgresql://user:password@127.0.0.1:5432/ignite'),
  DATABASE_SSL: flag(false),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  AUTO_MIGRATE: flag(true),
  SESSION_COOKIE_NAME: z.string().trim().default('ignite_session'),
  SESSION_DAYS: z.coerce.number().int().min(1).max(90).default(14),
  ADMIN_SESSION_HOURS: z.coerce.number().int().min(1).max(72).default(8),
  INTAKE_YEAR: z.coerce.number().int().min(2024).max(2100).default(2026),
  REFERENCE_PREFIX: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2,6}$/, 'must be 2–6 letters')
    .default('IGN'),
  APPLICATIONS_OPEN: flag(true),
  APPLICATION_DEADLINE: z.string().trim().optional(),
  PRIORITY_COUNTY: z.string().trim().default('Taita-Taveta'),
  MAX_SUBMISSION_MB: z.coerce.number().int().min(5).max(500).default(80),
  TURNSTILE_SITE_KEY: z.string().trim().default(''),
  TURNSTILE_SECRET_KEY: z.string().trim().default(''),
  TURNSTILE_ALLOWED_HOSTNAMES: list,
  /** Only change for tests or an outbound proxy. */
  TURNSTILE_VERIFY_URL: z.string().trim().default('https://challenges.cloudflare.com/turnstile/v0/siteverify'),
  RESEND_API_KEY: z.string().trim().default(''),
  MAIL_FROM: z.string().trim().default('TSAVO Foundation Ignite <ignite@tsavo.ke>'),
  MAIL_REPLY_TO: z.string().trim().default('tsavofoundation@tsavo.ke'),
  ADMIN_EMAILS: list,
  FOUNDATION_EMAIL: z.string().trim().default('tsavofoundation@tsavo.ke'),
  FOUNDATION_PHONE: z.string().trim().default('+254 768 187 128'),
});

function parseTrustProxy(value: string): boolean | number | string {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

/** Builds and validates the configuration. Throws with a readable message when misconfigured. */
export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  // Treat empty values (e.g. `PORT=`) as unset so defaults apply.
  const env = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value.trim() !== ''),
  );

  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  const e = parsed.data;

  let deadline: Date | null = null;
  if (e.APPLICATION_DEADLINE) {
    deadline = new Date(e.APPLICATION_DEADLINE);
    if (Number.isNaN(deadline.getTime())) {
      throw new Error('Invalid environment configuration:\n  - APPLICATION_DEADLINE: must be an ISO date, e.g. 2026-03-31T23:59:59+03:00');
    }
  }

  const isProduction = e.NODE_ENV === 'production';
  if (isProduction && e.RATE_LIMIT_DISABLED) throw new Error('RATE_LIMIT_DISABLED cannot be used with NODE_ENV=production');
  if (isProduction) {
    const missing = (['TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY', 'RESEND_API_KEY', 'PORTAL_URL'] as const).filter((key) => !e[key]);
    if (missing.length) {
      throw new Error(`Missing required environment variables for production: ${missing.join(', ')}`);
    }
  }

  const config: AppConfig = {
    env: e.NODE_ENV,
    isProduction,
    host: e.HOST,
    port: e.PORT,
    trustProxy: parseTrustProxy(e.TRUST_PROXY),
    rateLimitDisabled: e.RATE_LIMIT_DISABLED,
    trustCfConnectingIp: e.TRUST_CF_CONNECTING_IP,
    corsOrigins: e.CORS_ORIGINS,
    portalUrl: e.PORTAL_URL.replace(/\/+$/, ''),
    storageDir: path.resolve(e.STORAGE_DIR),
    database: { url: e.DATABASE_URL, ssl: e.DATABASE_SSL, poolMax: e.DB_POOL_MAX, autoMigrate: e.AUTO_MIGRATE },
    sessions: { cookieName: e.SESSION_COOKIE_NAME, applicantDays: e.SESSION_DAYS, adminHours: e.ADMIN_SESSION_HOURS },
    intakeYear: e.INTAKE_YEAR,
    referencePrefix: e.REFERENCE_PREFIX,
    applicationsOpen: e.APPLICATIONS_OPEN,
    deadline,
    priorityCounty: e.PRIORITY_COUNTY,
    maxSubmissionBytes: e.MAX_SUBMISSION_MB * 1024 * 1024,
    turnstile: {
      siteKey: e.TURNSTILE_SITE_KEY,
      secretKey: e.TURNSTILE_SECRET_KEY,
      allowedHostnames: e.TURNSTILE_ALLOWED_HOSTNAMES,
      verifyUrl: e.TURNSTILE_VERIFY_URL,
    },
    mail: {
      apiKey: e.RESEND_API_KEY,
      from: e.MAIL_FROM,
      replyTo: e.MAIL_REPLY_TO,
      adminRecipients: e.ADMIN_EMAILS.length ? e.ADMIN_EMAILS : [e.FOUNDATION_EMAIL],
    },
    foundation: {
      email: e.FOUNDATION_EMAIL,
      phone: e.FOUNDATION_PHONE,
    },
  };
  return config;
}

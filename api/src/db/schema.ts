// Database schema (PostgreSQL, Drizzle ORM).
//
// Keep this file self-contained (no relative imports): drizzle-kit reads it directly to
// generate SQL migrations (`npm run db:generate`) into api/drizzle/.
import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

// ── Enums ──────────────────────────────────────────────────────────────────────────────────

export const USER_ROLES = ['APPLICANT', 'ADMIN'] as const;
export const userRole = pgEnum('user_role', USER_ROLES);

export const APPLICATION_STATUSES = ['SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'AWARDED', 'NOT_SELECTED'] as const;
export const applicationStatus = pgEnum('application_status', APPLICATION_STATUSES);

export const AUTH_TOKEN_PURPOSES = ['VERIFY_EMAIL', 'RESET_PASSWORD'] as const;
export const authTokenPurpose = pgEnum('auth_token_purpose', AUTH_TOKEN_PURPOSES);

export const ORPHAN_STATUSES = ['TOTAL_ORPHAN', 'PARTIAL_ORPHAN', 'NOT_ORPHAN'] as const;
export const orphanStatus = pgEnum('orphan_status', ORPHAN_STATUSES);

export const MAIL_STATUSES = ['PENDING', 'SENT', 'SKIPPED', 'FAILED'] as const;
export const mailStatus = pgEnum('mail_status', MAIL_STATUSES);

// ── Reference data ─────────────────────────────────────────────────────────────────────────

/** The 47 counties, keyed by their official code (1 = Mombasa … 47 = Nairobi). Filled by the seed. */
export const counties = pgTable('counties', {
  id: smallint('id').primaryKey(),
  name: text('name').notNull().unique(),
});

// ── Accounts ───────────────────────────────────────────────────────────────────────────────

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Always stored lower-case. */
    email: text('email').notNull().unique(),
    name: text('name').notNull(),
    phone: text('phone'),
    passwordHash: text('password_hash').notNull(),
    role: userRole('role').notNull().default('APPLICANT'),
    emailVerifiedAt: timestamptz('email_verified_at'),
    disabledAt: timestamptz('disabled_at'),
    failedLoginCount: integer('failed_login_count').notNull().default(0),
    lockedUntil: timestamptz('locked_until'),
    lastLoginAt: timestamptz('last_login_at'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at').notNull().defaultNow(),
  },
  (t) => [index('ix_users_role').on(t.role), index('ix_users_created').on(t.createdAt)],
);

/** Server-side sessions. Only a SHA-256 of the cookie token is stored. */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    lastUsedAt: timestamptz('last_used_at').notNull().defaultNow(),
    expiresAt: timestamptz('expires_at').notNull(),
  },
  (t) => [index('ix_sessions_user').on(t.userId), index('ix_sessions_expires').on(t.expiresAt)],
);

/** Single-use tokens for e-mail verification and password reset (hashed, expiring). */
export const authTokens = pgTable(
  'auth_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    purpose: authTokenPurpose('purpose').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    expiresAt: timestamptz('expires_at').notNull(),
    usedAt: timestamptz('used_at'),
  },
  (t) => [index('ix_auth_tokens_user').on(t.userId, t.purpose)],
);

// ── Applications ───────────────────────────────────────────────────────────────────────────

export const applications = pgTable(
  'applications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** IGN-2026-00001 */
    reference: text('reference').notNull().unique(),
    /** Null only for applications imported from the earlier, account-less version of the portal. */
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    intakeYear: integer('intake_year').notNull(),
    status: applicationStatus('status').notNull().default('SUBMITTED'),

    // Columns used for searching, filtering and triage. The complete answers live in `data`.
    applicantName: text('applicant_name').notNull(),
    gender: text('gender').notNull(),
    dateOfBirth: date('date_of_birth', { mode: 'string' }).notNull(),
    countyId: smallint('county_id').notNull().references(() => counties.id),
    subCounty: text('sub_county').notNull(),
    kjseaIndex: text('kjsea_index').notNull(),
    kjseaLevel: text('kjsea_level').notNull(),
    kjseaPoints: doublePrecision('kjsea_points').notNull(),
    seniorSchool: text('senior_school').notNull(),
    annualFees: integer('annual_fees').notNull(),
    contactName: text('contact_name').notNull(),
    contactPhone: text('contact_phone').notNull(),
    contactEmail: text('contact_email').notNull(),
    orphanStatus: orphanStatus('orphan_status').notNull(),
    householdMonthlyIncome: integer('household_monthly_income').notNull(),
    priorityCounty: boolean('priority_county').notNull().default(false),
    applicantDisability: boolean('applicant_disability').notNull().default(false),

    /** Everything the family entered (validated and normalised by the API). */
    data: jsonb('data').notNull(),
    /** Derived values (age, orphan status, household income …). */
    summary: jsonb('summary').notNull(),

    // Vetting
    scoreAcademic: smallint('score_academic'),
    scoreNeed: smallint('score_need'),
    scoreEndorsement: smallint('score_endorsement'),
    /** Weighted total: 40% academic, 45% need, 15% endorsements. */
    scoreTotal: doublePrecision('score_total'),
    scoredBy: uuid('scored_by').references(() => users.id, { onDelete: 'set null' }),
    scoredAt: timestamptz('scored_at'),

    // Storage & audit
    storagePath: text('storage_path').notNull(),
    payloadSha256: text('payload_sha256').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    applicantEmailStatus: mailStatus('applicant_email_status').notNull().default('PENDING'),
    adminEmailStatus: mailStatus('admin_email_status').notNull().default('PENDING'),

    submittedAt: timestamptz('submitted_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('ux_applications_kjsea').on(t.intakeYear, t.kjseaIndex),
    index('ix_applications_user').on(t.userId),
    index('ix_applications_status').on(t.status),
    index('ix_applications_county').on(t.countyId),
    index('ix_applications_submitted').on(t.submittedAt),
    check('ck_applications_scores', sql`(${t.scoreAcademic} IS NULL OR ${t.scoreAcademic} BETWEEN 0 AND 100)
      AND (${t.scoreNeed} IS NULL OR ${t.scoreNeed} BETWEEN 0 AND 100)
      AND (${t.scoreEndorsement} IS NULL OR ${t.scoreEndorsement} BETWEEN 0 AND 100)`),
  ],
);

export const applicationDocuments = pgTable(
  'application_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    applicationId: uuid('application_id').notNull().references(() => applications.id, { onDelete: 'cascade' }),
    /** Document slot, e.g. passportPhoto, motherId. */
    slot: text('slot').notNull(),
    label: text('label').notNull(),
    fileName: text('file_name').notNull(),
    /** Relative to STORAGE_DIR. */
    path: text('path').notNull(),
    originalName: text('original_name').notNull(),
    mimeType: text('mime_type').notNull(),
    size: integer('size').notNull(),
    sha256: text('sha256').notNull(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('ux_documents_file').on(t.applicationId, t.fileName), index('ix_documents_application').on(t.applicationId)],
);

/** Every status change. `message` is shown to the applicant (and e-mailed when `notified`). */
export const applicationStatusHistory = pgTable(
  'application_status_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    applicationId: uuid('application_id').notNull().references(() => applications.id, { onDelete: 'cascade' }),
    fromStatus: applicationStatus('from_status'),
    toStatus: applicationStatus('to_status').notNull(),
    message: text('message'),
    notified: boolean('notified').notNull().default(false),
    changedBy: uuid('changed_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (t) => [index('ix_status_history_application').on(t.applicationId, t.createdAt)],
);

/** Internal reviewer notes. Never shown to applicants. */
export const applicationNotes = pgTable(
  'application_notes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    applicationId: uuid('application_id').notNull().references(() => applications.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    body: text('body').notNull(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (t) => [index('ix_notes_application').on(t.applicationId, t.createdAt)],
);

// ── Supporting tables ──────────────────────────────────────────────────────────────────────

/** Next reference number per intake year. */
export const referenceCounters = pgTable('reference_counters', {
  intakeYear: integer('intake_year').primaryKey(),
  value: integer('value').notNull(),
});

/** Issued by /applications/precheck; the upload is only read once a valid ticket is presented. */
export const submissionTickets = pgTable(
  'submission_tickets',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    kjseaIndex: text('kjsea_index').notNull(),
    ipAddress: text('ip_address'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    expiresAt: timestamptz('expires_at').notNull(),
    consumedAt: timestamptz('consumed_at'),
    reference: text('reference'),
  },
  (t) => [index('ix_tickets_expires').on(t.expiresAt)],
);

/** Who looked at or changed what (admin access to children's records, exports, status changes). */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entity: text('entity'),
    entityId: text('entity_id'),
    ipAddress: text('ip_address'),
    meta: jsonb('meta'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  (t) => [index('ix_audit_created').on(t.createdAt), index('ix_audit_actor').on(t.actorId)],
);


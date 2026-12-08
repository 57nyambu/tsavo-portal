import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, StreamableFile } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, ilike, or, sql } from 'drizzle-orm';
import type { Response } from 'express';
import type { ApplicationData } from '../applications/application.schema.js';
import { STATUS_LABELS, type ApplicationStatus } from '../applications/status.js';
import type { ApplicationSummary } from '../applications/summary.js';
import type { AuthUser } from '../auth/auth.types.js';
import { SessionService } from '../auth/session.service.js';
import { parseBody } from '../common/validation.js';
import { AppConfig } from '../config/app-config.js';
import { MailService } from '../core/mail.service.js';
import { StorageService } from '../core/storage.service.js';
import { AuditService } from '../db/audit.service.js';
import { DbService } from '../db/db.service.js';
import { applicationDocuments, applicationNotes, applicationStatusHistory, applications, counties, users } from '../db/schema.js';
import { ListQuerySchema, NoteBodySchema, ScoreBodySchema, StatusBodySchema, UsersQuerySchema, weightedScore, type ListQuery } from './admin.schemas.js';
import { buildFilters, buildOrder, fetchExportRows } from './applications-query.js';
import { buildApplicationsCsv } from './csv.js';
import { statusUpdateEmail } from './status-email.js';

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Application not found.' });
const iso = (value: Date | null) => (value ? value.toISOString() : null);

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly config: AppConfig,
    private readonly database: DbService,
    private readonly storage: StorageService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly sessions: SessionService,
  ) {}

  // ── Overview ────────────────────────────────────────────────────────────────────────────

  async stats() {
    const { db } = this.database;
    const intake = eq(applications.intakeYear, this.config.intakeYear);
    const [totals, byStatus, byCounty, byLevel, byOrphan, daily, accounts] = await Promise.all([
      db
        .select({
          total: count(),
          priority: sql<number>`count(*) filter (where ${applications.priorityCounty})::int`,
          disability: sql<number>`count(*) filter (where ${applications.applicantDisability})::int`,
          scored: sql<number>`count(${applications.scoreTotal})::int`,
          avgIncome: sql<number>`coalesce(round(avg(${applications.householdMonthlyIncome}))::int, 0)`,
        })
        .from(applications)
        .where(intake),
      db.select({ key: applications.status, value: count() }).from(applications).where(intake).groupBy(applications.status),
      db
        .select({ key: counties.name, value: count() })
        .from(applications)
        .innerJoin(counties, eq(counties.id, applications.countyId))
        .where(intake)
        .groupBy(counties.name)
        .orderBy(desc(count()), asc(counties.name))
        .limit(8),
      db.select({ key: applications.kjseaLevel, value: count() }).from(applications).where(intake).groupBy(applications.kjseaLevel),
      db.select({ key: applications.orphanStatus, value: count() }).from(applications).where(intake).groupBy(applications.orphanStatus),
      db
        .select({
          day: sql<string>`to_char((${applications.submittedAt} at time zone 'Africa/Nairobi')::date, 'YYYY-MM-DD')`,
          value: count(),
        })
        .from(applications)
        .where(and(intake, gte(applications.submittedAt, new Date(Date.now() - 14 * 86_400_000))))
        .groupBy(sql`1`)
        .orderBy(sql`1`),
      db.select({ total: count() }).from(users),
    ]);

    // Fill in days with no submissions so the chart has no gaps.
    const perDay = new Map(daily.map((row) => [row.day, row.value]));
    const last14Days = Array.from({ length: 14 }, (_, index) => {
      const day = new Date(Date.now() - (13 - index) * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Africa/Nairobi' });
      return { day, value: perDay.get(day) ?? 0 };
    });

    return {
      intakeYear: this.config.intakeYear,
      priorityCounty: this.config.priorityCounty,
      totals: { ...totals[0], accounts: accounts[0].total },
      byStatus,
      byCounty,
      byLevel,
      byOrphan,
      last14Days,
    };
  }

  // ── Applications ────────────────────────────────────────────────────────────────────────

  async list(rawQuery: unknown) {
    const query = parseBody(ListQuerySchema, rawQuery);
    const where = buildFilters({ ...query, intakeYear: undefined });
    const { db } = this.database;

    const [rows, [{ total }]] = await Promise.all([
      db
        .select({
          reference: applications.reference,
          status: applications.status,
          applicantName: applications.applicantName,
          county: counties.name,
          subCounty: applications.subCounty,
          kjseaLevel: applications.kjseaLevel,
          kjseaPoints: applications.kjseaPoints,
          orphanStatus: applications.orphanStatus,
          householdMonthlyIncome: applications.householdMonthlyIncome,
          priorityCounty: applications.priorityCounty,
          scoreTotal: applications.scoreTotal,
          contactName: applications.contactName,
          contactPhone: applications.contactPhone,
          submittedAt: applications.submittedAt,
        })
        .from(applications)
        .innerJoin(counties, eq(counties.id, applications.countyId))
        .where(where)
        .orderBy(...buildOrder(query.sort, query.order))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize),
      db.select({ total: count() }).from(applications).where(where),
    ]);

    return {
      items: rows.map((row) => ({ ...row, submittedAt: row.submittedAt.toISOString() })),
      total,
      page: query.page,
      pageSize: query.pageSize,
      pages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async exportCsv(rawQuery: unknown, admin: AuthUser, ip: string): Promise<StreamableFile> {
    const query = parseBody(ListQuerySchema, rawQuery);
    const rows = await fetchExportRows(this.database.db, query);
    await this.audit.record({ actorId: admin.id, action: 'applications.export', ip, meta: { rows: rows.length, filters: { ...query, page: undefined, pageSize: undefined } } });
    return new StreamableFile(Buffer.from(buildApplicationsCsv(rows), 'utf8'));
  }

  async detail(reference: string, admin: AuthUser, ip: string) {
    const { db } = this.database;
    const [row] = await db
      .select({ application: applications, county: counties.name, account: { id: users.id, name: users.name, email: users.email, verifiedAt: users.emailVerifiedAt } })
      .from(applications)
      .innerJoin(counties, eq(counties.id, applications.countyId))
      .leftJoin(users, eq(users.id, applications.userId))
      .where(eq(applications.reference, reference))
      .limit(1);
    if (!row) throw notFound();
    const app = row.application;

    const [documents, history, notes, scorer] = await Promise.all([
      db
        .select({
          id: applicationDocuments.id,
          slot: applicationDocuments.slot,
          label: applicationDocuments.label,
          fileName: applicationDocuments.fileName,
          originalName: applicationDocuments.originalName,
          mimeType: applicationDocuments.mimeType,
          size: applicationDocuments.size,
          sha256: applicationDocuments.sha256,
        })
        .from(applicationDocuments)
        .where(eq(applicationDocuments.applicationId, app.id))
        .orderBy(asc(applicationDocuments.label), asc(applicationDocuments.fileName)),
      db
        .select({
          id: applicationStatusHistory.id,
          fromStatus: applicationStatusHistory.fromStatus,
          toStatus: applicationStatusHistory.toStatus,
          message: applicationStatusHistory.message,
          notified: applicationStatusHistory.notified,
          at: applicationStatusHistory.createdAt,
          by: users.name,
        })
        .from(applicationStatusHistory)
        .leftJoin(users, eq(users.id, applicationStatusHistory.changedBy))
        .where(eq(applicationStatusHistory.applicationId, app.id))
        .orderBy(desc(applicationStatusHistory.createdAt)),
      db
        .select({ id: applicationNotes.id, body: applicationNotes.body, at: applicationNotes.createdAt, author: users.name })
        .from(applicationNotes)
        .leftJoin(users, eq(users.id, applicationNotes.authorId))
        .where(eq(applicationNotes.applicationId, app.id))
        .orderBy(desc(applicationNotes.createdAt)),
      app.scoredBy ? db.select({ name: users.name }).from(users).where(eq(users.id, app.scoredBy)).limit(1) : Promise.resolve([]),
    ]);

    void this.audit.record({ actorId: admin.id, action: 'application.view', entity: 'application', entityId: reference, ip });

    return {
      reference: app.reference,
      intakeYear: app.intakeYear,
      status: app.status,
      county: row.county,
      submittedAt: app.submittedAt.toISOString(),
      updatedAt: app.updatedAt.toISOString(),
      data: app.data as ApplicationData,
      summary: app.summary as ApplicationSummary,
      priorityCounty: app.priorityCounty,
      kjseaPoints: app.kjseaPoints,
      mail: { applicant: app.applicantEmailStatus, admin: app.adminEmailStatus },
      score: {
        academic: app.scoreAcademic,
        need: app.scoreNeed,
        endorsement: app.scoreEndorsement,
        total: app.scoreTotal,
        by: scorer[0]?.name ?? null,
        at: iso(app.scoredAt),
      },
      account: row.account?.id ? { id: row.account.id, name: row.account.name, email: row.account.email, emailVerified: row.account.verifiedAt !== null } : null,
      documents,
      history: history.map((entry) => ({ ...entry, at: entry.at.toISOString() })),
      notes: notes.map((note) => ({ ...note, at: note.at.toISOString() })),
    };
  }

  async changeStatus(reference: string, body: unknown, admin: AuthUser, ip: string) {
    const input = parseBody(StatusBodySchema, body);
    const result = await this.database.db.transaction(async (tx) => {
      const [app] = await tx
        .select({ id: applications.id, status: applications.status, applicantName: applications.applicantName, contactName: applications.contactName, contactEmail: applications.contactEmail, submittedAt: applications.submittedAt })
        .from(applications)
        .where(eq(applications.reference, reference))
        .for('update')
        .limit(1);
      if (!app) throw notFound();
      if (app.status === input.status) {
        throw new BadRequestException({ code: 'NO_CHANGE', message: `The application is already "${STATUS_LABELS[input.status]}".` });
      }
      await tx.update(applications).set({ status: input.status, updatedAt: new Date() }).where(eq(applications.id, app.id));
      await tx.insert(applicationStatusHistory).values({
        applicationId: app.id,
        fromStatus: app.status,
        toStatus: input.status,
        message: input.message ?? null,
        notified: input.notify,
        changedBy: admin.id,
      });
      return { app, from: app.status };
    });

    void this.audit.record({ actorId: admin.id, action: 'application.status', entity: 'application', entityId: reference, ip, meta: { from: result.from, to: input.status, notified: input.notify } });

    let emailStatus: 'SENT' | 'SKIPPED' | 'FAILED' | null = null;
    if (input.notify) {
      const trackUrl = `${this.config.portalUrl || 'http://localhost:5173'}/applications/${reference}`;
      const message = statusUpdateEmail({ reference, applicantName: result.app.applicantName, contactName: result.app.contactName, submittedAt: result.app.submittedAt.toISOString() }, input.status, input.message, trackUrl, this.config.foundation.email);
      emailStatus = await this.mail.send({
        ...message,
        to: [result.app.contactEmail],
        idempotencyKey: `status/${reference}/${input.status}/${Date.now()}`,
        tags: [{ name: 'category', value: 'status_update' }],
      });
    }
    return { status: input.status, emailStatus };
  }

  async addNote(reference: string, body: unknown, admin: AuthUser, ip: string) {
    const input = parseBody(NoteBodySchema, body);
    const { db } = this.database;
    const [app] = await db.select({ id: applications.id }).from(applications).where(eq(applications.reference, reference)).limit(1);
    if (!app) throw notFound();
    const [note] = await db.insert(applicationNotes).values({ applicationId: app.id, authorId: admin.id, body: input.body }).returning();
    void this.audit.record({ actorId: admin.id, action: 'application.note', entity: 'application', entityId: reference, ip });
    return { id: note.id, body: note.body, at: note.createdAt.toISOString(), author: admin.name };
  }

  async setScore(reference: string, body: unknown, admin: AuthUser, ip: string) {
    const input = parseBody(ScoreBodySchema, body);
    const total = weightedScore(input);
    const [row] = await this.database.db
      .update(applications)
      .set({ scoreAcademic: input.academic, scoreNeed: input.need, scoreEndorsement: input.endorsement, scoreTotal: total, scoredBy: admin.id, scoredAt: new Date(), updatedAt: new Date() })
      .where(eq(applications.reference, reference))
      .returning({ id: applications.id });
    if (!row) throw notFound();
    void this.audit.record({ actorId: admin.id, action: 'application.score', entity: 'application', entityId: reference, ip, meta: { ...input, total } });
    return { ...input, total };
  }

  /** Streams one uploaded document. Files are never served by a public URL; every access is checked and logged. */
  async streamDocument(reference: string, documentId: string, download: boolean, res: Response, admin: AuthUser, ip: string): Promise<StreamableFile> {
    if (!/^[0-9a-f-]{36}$/i.test(documentId)) throw notFound();
    const [doc] = await this.database.db
      .select({ path: applicationDocuments.path, originalName: applicationDocuments.originalName, fileName: applicationDocuments.fileName, mimeType: applicationDocuments.mimeType })
      .from(applicationDocuments)
      .innerJoin(applications, eq(applications.id, applicationDocuments.applicationId))
      .where(and(eq(applications.reference, reference), eq(applicationDocuments.id, documentId)))
      .limit(1);
    if (!doc) throw notFound();

    // Defence in depth: the stored path must stay inside STORAGE_DIR.
    const absolute = path.resolve(this.storage.root, doc.path);
    if (!absolute.startsWith(this.storage.root + path.sep)) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Access denied.' });
    const info = await stat(absolute).catch(() => null);
    if (!info?.isFile()) throw new NotFoundException({ code: 'FILE_MISSING', message: 'The file is missing from storage.' });

    void this.audit.record({ actorId: admin.id, action: 'document.view', entity: 'application', entityId: reference, ip, meta: { file: doc.fileName } });

    // Images open in the browser; PDFs are downloaded (a PDF can carry active content).
    const inline = !download && doc.mimeType.startsWith('image/');
    res.set({
      'Content-Type': doc.mimeType,
      'Content-Length': String(info.size),
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${doc.fileName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });
    return new StreamableFile(createReadStream(absolute));
  }

  // ── Users ───────────────────────────────────────────────────────────────────────────────

  async listUsers(rawQuery: unknown) {
    const query = parseBody(UsersQuerySchema, rawQuery);
    const term = query.q ? `%${query.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    const where = term ? or(ilike(users.email, term), ilike(users.name, term)) : undefined;
    const { db } = this.database;

    const [rows, [{ total }]] = await Promise.all([
      db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          phone: users.phone,
          role: users.role,
          emailVerifiedAt: users.emailVerifiedAt,
          disabledAt: users.disabledAt,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
          // Qualified by hand: Drizzle omits the table name in single-table queries, which would bind to the subquery's own `id`.
          applications: sql<number>`(select count(*)::int from applications a where a.user_id = "users"."id")`,
        })
        .from(users)
        .where(where)
        .orderBy(desc(users.createdAt))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize),
      db.select({ total: count() }).from(users).where(where),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        role: row.role,
        emailVerified: row.emailVerifiedAt !== null,
        disabled: row.disabledAt !== null,
        lastLoginAt: iso(row.lastLoginAt),
        createdAt: row.createdAt.toISOString(),
        applications: row.applications,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
      pages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async setUserDisabled(userId: string, disabled: boolean, admin: AuthUser, ip: string) {
    if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new NotFoundException({ code: 'NOT_FOUND', message: 'User not found.' });
    if (userId === admin.id) throw new ConflictException({ code: 'SELF_DISABLE', message: 'You cannot disable your own account.' });
    const [row] = await this.database.db
      .update(users)
      .set({ disabledAt: disabled ? new Date() : null, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning({ id: users.id });
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'User not found.' });
    if (disabled) await this.sessions.destroyAllFor(userId);
    void this.audit.record({ actorId: admin.id, action: disabled ? 'user.disable' : 'user.enable', entity: 'user', entityId: userId, ip });
    return { ok: true, disabled };
  }
}

export type { ListQuery };

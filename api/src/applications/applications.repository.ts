import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq } from 'drizzle-orm';
import { COUNTY_CODES } from '../db/counties.js';
import { DbService, type Executor } from '../db/db.service.js';
import type { MailStatus } from '../core/mail.service.js';
import { applicationDocuments, applicationStatusHistory, applications, counties } from '../db/schema.js';
import type { ApplicationRecord } from './application-record.js';
import type { ApplicationStatus } from './status.js';

/** What a family sees about their own application. */
export interface MyApplicationSummary {
  reference: string;
  applicantName: string;
  status: ApplicationStatus;
  county: string;
  seniorSchool: string;
  kjseaLevel: string;
  intakeYear: number;
  submittedAt: string;
  updatedAt: string;
}

export interface MyApplicationDetail extends MyApplicationSummary {
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  annualFees: number;
  kjseaIndex: string;
  timeline: { status: ApplicationStatus; message: string | null; at: string }[];
  documents: { label: string; size: number; mimeType: string }[];
}

/** Writes one submitted application (row, documents, first history entry) and returns its id. */
export async function insertApplication(executor: Executor, record: ApplicationRecord, userId: string): Promise<string> {
  const { data, summary } = record;
  const countyId = COUNTY_CODES[data.applicant.residence.county];
  const [row] = await executor
    .insert(applications)
    .values({
      reference: record.reference,
      userId,
      intakeYear: record.intakeYear,
      status: 'SUBMITTED',
      applicantName: summary.applicantName,
      gender: data.applicant.gender,
      dateOfBirth: data.applicant.dateOfBirth,
      countyId,
      subCounty: data.applicant.residence.subCounty,
      kjseaIndex: data.kjsea.indexNumber,
      kjseaLevel: data.kjsea.performanceLevel,
      kjseaPoints: data.kjsea.points,
      seniorSchool: data.seniorSchool.name,
      annualFees: data.seniorSchool.annualFees,
      contactName: data.contact.name,
      contactPhone: data.contact.phone,
      contactEmail: data.contact.email,
      orphanStatus: summary.orphanStatus,
      householdMonthlyIncome: summary.householdMonthlyIncome,
      priorityCounty: summary.priorityCounty,
      applicantDisability: summary.applicantDisability,
      data,
      summary,
      storagePath: record.storagePath,
      payloadSha256: record.audit.payloadSha256,
      ipAddress: record.audit.ipAddress || null,
      userAgent: record.audit.userAgent || null,
      submittedAt: new Date(record.submittedAt),
    })
    .returning({ id: applications.id });

  if (record.documents.length) {
    await executor.insert(applicationDocuments).values(
      record.documents.map((doc) => ({
        applicationId: row.id,
        slot: doc.slot,
        label: doc.label,
        fileName: doc.fileName,
        path: doc.path,
        originalName: doc.originalName,
        mimeType: doc.mimeType,
        size: doc.size,
        sha256: doc.sha256,
      })),
    );
  }
  await executor.insert(applicationStatusHistory).values({
    applicationId: row.id,
    fromStatus: null,
    toStatus: 'SUBMITTED',
    message: 'Application received.',
    changedBy: userId,
    createdAt: new Date(record.submittedAt),
  });
  return row.id;
}

@Injectable()
export class ApplicationsRepository {
  constructor(private readonly database: DbService) {}

  async findReferenceByKjsea(intakeYear: number, kjseaIndex: string): Promise<string | null> {
    const [row] = await this.database.db
      .select({ reference: applications.reference })
      .from(applications)
      .where(and(eq(applications.intakeYear, intakeYear), eq(applications.kjseaIndex, kjseaIndex)))
      .limit(1);
    return row?.reference ?? null;
  }

  /** Inserts the application, its documents and the first status-history entry. Call inside a transaction. */
  insert(executor: Executor, record: ApplicationRecord, userId: string): Promise<string> {
    return insertApplication(executor, record, userId);
  }

  async updateEmailStatus(reference: string, recipient: 'applicant' | 'admin', status: MailStatus): Promise<void> {
    await this.database.db
      .update(applications)
      .set(recipient === 'applicant' ? { applicantEmailStatus: status, updatedAt: new Date() } : { adminEmailStatus: status, updatedAt: new Date() })
      .where(eq(applications.reference, reference));
  }

  async listForUser(userId: string): Promise<MyApplicationSummary[]> {
    const rows = await this.database.db
      .select({
        reference: applications.reference,
        applicantName: applications.applicantName,
        status: applications.status,
        county: counties.name,
        seniorSchool: applications.seniorSchool,
        kjseaLevel: applications.kjseaLevel,
        intakeYear: applications.intakeYear,
        submittedAt: applications.submittedAt,
        updatedAt: applications.updatedAt,
      })
      .from(applications)
      .innerJoin(counties, eq(counties.id, applications.countyId))
      .where(eq(applications.userId, userId))
      .orderBy(desc(applications.submittedAt));
    return rows.map((row) => ({ ...row, submittedAt: row.submittedAt.toISOString(), updatedAt: row.updatedAt.toISOString() }));
  }

  /** Only returns the application if it belongs to `userId`. */
  async findForUser(userId: string, reference: string): Promise<MyApplicationDetail | null> {
    const { db } = this.database;
    const [row] = await db
      .select({
        id: applications.id,
        reference: applications.reference,
        applicantName: applications.applicantName,
        status: applications.status,
        county: counties.name,
        seniorSchool: applications.seniorSchool,
        kjseaLevel: applications.kjseaLevel,
        kjseaIndex: applications.kjseaIndex,
        intakeYear: applications.intakeYear,
        annualFees: applications.annualFees,
        contactName: applications.contactName,
        contactEmail: applications.contactEmail,
        contactPhone: applications.contactPhone,
        submittedAt: applications.submittedAt,
        updatedAt: applications.updatedAt,
      })
      .from(applications)
      .innerJoin(counties, eq(counties.id, applications.countyId))
      .where(and(eq(applications.reference, reference), eq(applications.userId, userId)))
      .limit(1);
    if (!row) return null;

    const [history, docs] = await Promise.all([
      db
        .select({ status: applicationStatusHistory.toStatus, message: applicationStatusHistory.message, at: applicationStatusHistory.createdAt })
        .from(applicationStatusHistory)
        .where(eq(applicationStatusHistory.applicationId, row.id))
        .orderBy(asc(applicationStatusHistory.createdAt)),
      db
        .select({ label: applicationDocuments.label, size: applicationDocuments.size, mimeType: applicationDocuments.mimeType })
        .from(applicationDocuments)
        .where(eq(applicationDocuments.applicationId, row.id))
        .orderBy(asc(applicationDocuments.label)),
    ]);

    const { id: _id, ...rest } = row;
    return {
      ...rest,
      submittedAt: row.submittedAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      timeline: history.map((entry) => ({ ...entry, at: entry.at.toISOString() })),
      documents: docs,
    };
  }
}

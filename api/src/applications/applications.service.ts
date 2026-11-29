import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { z } from 'zod';
import { AppConfig, isAcceptingApplications } from '../config/app-config.js';
import { DatabaseService } from '../core/database.service.js';
import { sha256File, sniffFile, stripJpegMetadata, type SniffResult } from '../core/file-inspection.js';
import { DIR_MODE, FILE_MODE, StorageService, moveFileSync } from '../core/storage.service.js';
import { TurnstileService } from '../core/turnstile.service.js';
import {
  buildApplicationSchema,
  normalizeApplication,
  toValidationIssues,
  type ApplicationData,
  type ApplicationSchema,
  type ValidationIssue,
} from './application.schema.js';
import type { ApplicationRecord, StoredDocument, UploadedPart } from './application-record.js';
import { ApplicationsRepository } from './applications.repository.js';
import { DOCUMENT_SLOTS, type DocumentSlot } from './documents.js';
import { NotificationsService } from './notifications.service.js';
import { SubmissionTicketsService, type SubmissionTicket } from './submission-tickets.service.js';
import { summarize } from './summary.js';

const MB = 1024 * 1024;

const PrecheckBody = z.object({
  turnstileToken: z.string().max(4096).optional(),
  data: z.unknown(),
  documents: z
    .record(z.string(), z.array(z.object({ size: z.number().nonnegative(), type: z.string().max(120).optional() })).max(10))
    .optional(),
});

interface InspectedUpload {
  slot: DocumentSlot;
  index: number;
  part: UploadedPart;
  sniff: SniffResult;
  size: number;
  sha256: string;
}

function validationError(issues: ValidationIssue[]): BadRequestException {
  return new BadRequestException({ code: 'VALIDATION_FAILED', message: 'Some answers need your attention.', issues });
}

function kindsLabel(slot: DocumentSlot): string {
  return slot.kinds.includes('pdf') ? 'a JPG, PNG or PDF file' : 'a JPG or PNG photo';
}

function safeOriginalName(name: string): string {
  return path.basename(name || 'upload').replace(/[^\w.\- ()]+/g, '_').slice(0, 120);
}

@Injectable()
export class ApplicationsService {
  private readonly logger = new Logger(ApplicationsService.name);
  private readonly schema: ApplicationSchema;

  constructor(
    private readonly config: AppConfig,
    private readonly database: DatabaseService,
    private readonly storage: StorageService,
    private readonly turnstile: TurnstileService,
    private readonly tickets: SubmissionTicketsService,
    private readonly repository: ApplicationsRepository,
    private readonly notifications: NotificationsService,
  ) {
    this.schema = buildApplicationSchema({ intakeYear: config.intakeYear });
  }

  /**
   * Step 1 of submitting: verify Turnstile, validate all answers and the list of documents the
   * client is about to upload, reject duplicates — then issue a short-lived submission ticket.
   * Families on slow connections learn about problems before uploading anything.
   */
  async precheck(body: unknown, ip: string): Promise<{ ticket: string; expiresAt: string }> {
    this.assertOpen();
    const input = PrecheckBody.safeParse(body);
    if (!input.success) throw new BadRequestException({ code: 'MALFORMED_REQUEST', message: 'The request was not understood.' });

    const verification = await this.turnstile.verify(input.data.turnstileToken, ip);
    if (!verification.success) {
      this.logger.warn(`Turnstile rejected a precheck from ${ip}: ${verification.errorCodes.join(', ')}`);
      throw new ForbiddenException({
        code: 'VERIFICATION_FAILED',
        message:
          verification.errorCodes[0] === 'verification-unavailable'
            ? 'Human verification is temporarily unavailable. Please try again in a minute.'
            : 'We could not verify that you are human. Please complete the verification and try again.',
      });
    }

    const data = this.validate(input.data.data);
    const manifestIssues = this.checkManifest(data, input.data.documents ?? {});
    if (manifestIssues.length) throw validationError(manifestIssues);
    this.assertNotDuplicate(data);

    return this.tickets.issue(data.kjsea.indexNumber, ip);
  }

  /** Step 2: the multipart upload (answers + documents), authorised by the submission ticket. */
  async submit(params: {
    rawData: unknown;
    files: Record<string, UploadedPart[]> | undefined;
    ticket: SubmissionTicket;
    ip: string;
    userAgent: string;
  }): Promise<{ reference: string; submittedAt: string; applicantName: string; contactEmail: string }> {
    const files = params.files ?? {};
    const uploadedPaths = Object.values(files)
      .flat()
      .map((file) => file.path);

    try {
      this.assertOpen();
      if (typeof params.rawData !== 'string' || !params.rawData) {
        throw new BadRequestException({ code: 'MALFORMED_REQUEST', message: 'Application answers are missing.' });
      }
      let raw: unknown;
      try {
        raw = JSON.parse(params.rawData);
      } catch {
        throw new BadRequestException({ code: 'MALFORMED_REQUEST', message: 'Application answers could not be read.' });
      }

      const data = this.validate(raw);
      if (data.kjsea.indexNumber !== params.ticket.kjseaIndex) {
        throw new ForbiddenException({ code: 'TICKET_MISMATCH', message: 'This upload does not match the verified application. Please submit again.' });
      }

      const uploads = await this.inspectUploads(data, files);
      this.assertNotDuplicate(data);

      const record = this.persist(data, uploads, params.ip, params.userAgent);
      this.tickets.consume(params.ticket, record.reference);
      this.logger.log(`Stored application ${record.reference} (${record.documents.length} documents)`);

      void this.notifications.applicationSubmitted(record);

      return {
        reference: record.reference,
        submittedAt: record.submittedAt,
        applicantName: record.summary.applicantName,
        contactEmail: data.contact.email,
      };
    } finally {
      // Accepted files were moved out of tmp/; this removes anything left behind (rejected or ignored uploads).
      await this.storage.removeFiles(uploadedPaths);
    }
  }

  private assertOpen(): void {
    if (!isAcceptingApplications(this.config)) {
      throw new ForbiddenException({
        code: 'APPLICATIONS_CLOSED',
        message: `Applications for the ${this.config.intakeYear} intake are closed.`,
      });
    }
  }

  private validate(raw: unknown): ApplicationData {
    const result = this.schema.safeParse(raw);
    if (!result.success) throw validationError(toValidationIssues(result.error));
    return normalizeApplication(result.data);
  }

  private assertNotDuplicate(data: ApplicationData): void {
    if (this.repository.findReferenceByKjsea(this.config.intakeYear, data.kjsea.indexNumber)) {
      throw new ConflictException({
        code: 'DUPLICATE_APPLICATION',
        message: `An application for KJSEA index number ${data.kjsea.indexNumber} has already been submitted. If this is a mistake, contact ${this.config.foundation.email}.`,
      });
    }
  }

  private checkManifest(data: ApplicationData, manifest: Record<string, { size: number; type?: string }[]>): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    for (const slot of DOCUMENT_SLOTS) {
      if (!slot.appliesTo(data)) continue;
      const files = manifest[slot.key] ?? [];
      const path = `documents.${slot.key}`;
      if (files.length === 0) issues.push({ path, message: `${slot.label} is required` });
      else if (files.length > slot.maxFiles) issues.push({ path, message: `${slot.label}: upload at most ${slot.maxFiles} file(s)` });
      else if (files.some((file) => file.size > slot.maxMb * MB)) issues.push({ path, message: `${slot.label}: each file must be under ${slot.maxMb} MB` });
    }
    return issues;
  }

  private async inspectUploads(data: ApplicationData, files: Record<string, UploadedPart[]>): Promise<InspectedUpload[]> {
    const issues: ValidationIssue[] = [];
    const accepted: InspectedUpload[] = [];

    for (const slot of DOCUMENT_SLOTS) {
      if (!slot.appliesTo(data)) continue; // uploads for questions that no longer apply are discarded
      const parts = files[slot.key] ?? [];
      const path = `documents.${slot.key}`;
      if (parts.length === 0) {
        issues.push({ path, message: `${slot.label} is required` });
        continue;
      }
      for (const [index, part] of parts.entries()) {
        const label = parts.length > 1 ? `${slot.label} (file ${index + 1})` : slot.label;
        const sniff = await sniffFile(part.path);
        if (!sniff || !slot.kinds.includes(sniff.kind)) {
          issues.push({ path, message: `${label} must be ${kindsLabel(slot)}` });
        } else if (part.size === 0 || part.size > slot.maxMb * MB) {
          issues.push({ path, message: `${label} must be smaller than ${slot.maxMb} MB` });
        } else {
          accepted.push({ slot, index, part, sniff, size: part.size, sha256: '' });
        }
      }
    }
    if (issues.length) throw validationError(issues);

    for (const upload of accepted) {
      if (upload.sniff.mime === 'image/jpeg') {
        // Remove EXIF (GPS location, device details) before the photo is stored.
        const { output, removedSegments } = stripJpegMetadata(await readFile(upload.part.path));
        if (removedSegments) await writeFile(upload.part.path, output);
      }
      upload.size = (await stat(upload.part.path)).size;
      upload.sha256 = await sha256File(upload.part.path);
    }
    return accepted;
  }

  /**
   * Allocates the reference number, moves files into the application folder, writes
   * application.json and inserts the database row — all-or-nothing.
   */
  private persist(data: ApplicationData, uploads: InspectedUpload[], ip: string, userAgent: string): ApplicationRecord {
    const submittedAt = new Date().toISOString();
    const year = this.config.intakeYear;
    const summary = summarize(data, year, this.config.priorityCounty);
    let createdDir: string | null = null;

    try {
      return this.database.transaction(() => {
        const sequence = this.database.nextSequence(`reference:${year}`);
        const reference = `${this.config.referencePrefix}-${year}-${String(sequence).padStart(5, '0')}`;
        const dir = this.storage.applicationDir(year, reference);
        const documentsDir = path.join(dir, 'documents');
        mkdirSync(documentsDir, { recursive: true, mode: DIR_MODE });
        createdDir = dir;

        const documents: StoredDocument[] = uploads.map((upload) => {
          const suffix = upload.slot.maxFiles > 1 ? `-${upload.index + 1}` : '';
          const fileName = `${reference}_${upload.slot.fileStem}${suffix}.${upload.sniff.ext}`;
          const target = path.join(documentsDir, fileName);
          moveFileSync(upload.part.path, target);
          chmodSync(target, FILE_MODE);
          return {
            slot: upload.slot.key,
            label: upload.slot.label,
            fileName,
            path: this.storage.toRelative(target),
            originalName: safeOriginalName(upload.part.originalname),
            mimeType: upload.sniff.mime,
            size: upload.size,
            sha256: upload.sha256,
          };
        });

        const payloadSha256 = createHash('sha256')
          .update(JSON.stringify({ data, documents: documents.map((doc) => [doc.slot, doc.sha256]) }))
          .digest('hex');

        const record: ApplicationRecord = {
          reference,
          intakeYear: year,
          status: 'SUBMITTED',
          submittedAt,
          summary,
          data,
          documents,
          storagePath: this.storage.toRelative(dir),
          audit: { payloadSha256, ipAddress: ip, userAgent },
        };

        writeFileSync(path.join(dir, 'application.json'), `${JSON.stringify(record, null, 2)}\n`, { mode: FILE_MODE });
        this.repository.insert(record);
        return record;
      });
    } catch (error) {
      if (createdDir) rmSync(createdDir, { recursive: true, force: true });
      if ((error as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new ConflictException({
          code: 'DUPLICATE_APPLICATION',
          message: `An application for KJSEA index number ${data.kjsea.indexNumber} has already been submitted.`,
        });
      }
      throw error;
    }
  }
}

import type { ApplicationData } from './application.schema.js';
import type { DocumentKey } from './documents.js';
import type { ApplicationSummary } from './summary.js';

export interface StoredDocument {
  slot: DocumentKey;
  label: string;
  fileName: string;
  /** Relative to STORAGE_DIR, e.g. applications/2026/IGN-2026-00001/documents/IGN-2026-00001_passport-photo.jpg */
  path: string;
  originalName: string;
  mimeType: string;
  size: number;
  sha256: string;
}

/** Shape of application.json and of the record passed to notifications. */
export interface ApplicationRecord {
  reference: string;
  intakeYear: number;
  status: 'SUBMITTED';
  submittedAt: string;
  summary: ApplicationSummary;
  data: ApplicationData;
  documents: StoredDocument[];
  /** Relative to STORAGE_DIR. */
  storagePath: string;
  audit: {
    payloadSha256: string;
    ipAddress: string;
    userAgent: string;
  };
}

/** Multer disk-storage file (only the fields we use). */
export interface UploadedPart {
  fieldname: string;
  originalname: string;
  mimetype: string;
  size: number;
  path: string;
}

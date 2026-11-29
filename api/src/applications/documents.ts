import type { FileKind } from '../core/file-inspection.js';
import type { ApplicationData, ProviderData } from './application.schema.js';

export type DocumentKey =
  | 'passportPhoto'
  | 'homesteadPhoto'
  | 'kjseaResultSlip'
  | 'admissionLetter'
  | 'fatherId'
  | 'motherId'
  | 'guardianId'
  | 'fatherDeathCertificate'
  | 'motherDeathCertificate'
  | 'fatherIncomeProof'
  | 'motherIncomeProof'
  | 'guardianIncomeProof'
  | 'applicantMedical'
  | 'parentMedical'
  | 'recommendationHeadTeacher'
  | 'recommendationChief'
  | 'recommendationReligious';

export interface DocumentSlot {
  key: DocumentKey;
  label: string;
  /** Server-side file name stem, e.g. IGN-2026-00001_passport-photo.jpg */
  fileStem: string;
  maxFiles: number;
  maxMb: number;
  kinds: readonly FileKind[];
  /** Whether this document must be provided, given the applicant's answers. */
  appliesTo: (d: ApplicationData) => boolean;
}

const PHOTO = ['image'] as const;
const DOC = ['image', 'pdf'] as const;

const hasFormalIncome = (p?: ProviderData) => !!p && (p.employed === 'YES' || p.ownsBusiness === 'YES');
const always = () => true;

/** Module 7 — mandatory and conditional attachments, plus the three signed recommendations (Part E). */
export const DOCUMENT_SLOTS: readonly DocumentSlot[] = [
  { key: 'passportPhoto', label: 'Applicant passport photo', fileStem: 'passport-photo', maxFiles: 1, maxMb: 5, kinds: PHOTO, appliesTo: always },
  { key: 'homesteadPhoto', label: 'Homestead family photo', fileStem: 'homestead-photo', maxFiles: 2, maxMb: 10, kinds: PHOTO, appliesTo: always },
  { key: 'kjseaResultSlip', label: 'KJSEA result slip', fileStem: 'kjsea-result-slip', maxFiles: 2, maxMb: 5, kinds: DOC, appliesTo: always },
  { key: 'admissionLetter', label: 'Admission letter & 2026 fee structure', fileStem: 'admission-letter-fees', maxFiles: 4, maxMb: 5, kinds: DOC, appliesTo: always },
  { key: 'fatherId', label: 'Father’s national ID (front & back)', fileStem: 'father-id', maxFiles: 2, maxMb: 5, kinds: DOC, appliesTo: (d) => d.father.lifeStatus === 'LIVING' },
  { key: 'motherId', label: 'Mother’s national ID (front & back)', fileStem: 'mother-id', maxFiles: 2, maxMb: 5, kinds: DOC, appliesTo: (d) => d.mother.lifeStatus === 'LIVING' },
  { key: 'guardianId', label: 'Guardian’s national ID (front & back)', fileStem: 'guardian-id', maxFiles: 2, maxMb: 5, kinds: DOC, appliesTo: (d) => d.livesWith === 'GUARDIAN' },
  { key: 'fatherDeathCertificate', label: 'Father’s death certificate / burial permit', fileStem: 'father-death-certificate', maxFiles: 2, maxMb: 5, kinds: DOC, appliesTo: (d) => d.father.lifeStatus === 'DECEASED' },
  { key: 'motherDeathCertificate', label: 'Mother’s death certificate / burial permit', fileStem: 'mother-death-certificate', maxFiles: 2, maxMb: 5, kinds: DOC, appliesTo: (d) => d.mother.lifeStatus === 'DECEASED' },
  { key: 'fatherIncomeProof', label: 'Father’s payslip / bank or M-Pesa statement', fileStem: 'father-income-proof', maxFiles: 3, maxMb: 10, kinds: DOC, appliesTo: (d) => hasFormalIncome(d.need.providers.father) },
  { key: 'motherIncomeProof', label: 'Mother’s payslip / bank or M-Pesa statement', fileStem: 'mother-income-proof', maxFiles: 3, maxMb: 10, kinds: DOC, appliesTo: (d) => hasFormalIncome(d.need.providers.mother) },
  { key: 'guardianIncomeProof', label: 'Guardian’s payslip / bank or M-Pesa statement', fileStem: 'guardian-income-proof', maxFiles: 3, maxMb: 10, kinds: DOC, appliesTo: (d) => hasFormalIncome(d.need.providers.guardian) },
  { key: 'applicantMedical', label: 'Applicant medical report / NCPWD card', fileStem: 'applicant-medical', maxFiles: 2, maxMb: 5, kinds: DOC, appliesTo: (d) => d.need.hasDisability === 'YES' },
  {
    key: 'parentMedical',
    label: 'Parent / guardian medical report / NCPWD card',
    fileStem: 'parent-medical',
    maxFiles: 3,
    maxMb: 5,
    kinds: DOC,
    appliesTo: (d) => Object.values(d.need.providers).some((p) => p?.hasDisability === 'YES'),
  },
  { key: 'recommendationHeadTeacher', label: 'Head teacher’s signed & stamped recommendation', fileStem: 'recommendation-head-teacher', maxFiles: 2, maxMb: 5, kinds: DOC, appliesTo: always },
  { key: 'recommendationChief', label: 'Chief’s signed & stamped recommendation', fileStem: 'recommendation-chief', maxFiles: 2, maxMb: 5, kinds: DOC, appliesTo: always },
  { key: 'recommendationReligious', label: 'Religious leader’s signed recommendation', fileStem: 'recommendation-religious-leader', maxFiles: 2, maxMb: 5, kinds: DOC, appliesTo: always },
];

export const MAX_FILE_BYTES = Math.max(...DOCUMENT_SLOTS.map((slot) => slot.maxMb)) * 1024 * 1024;
export const MAX_FILE_COUNT = DOCUMENT_SLOTS.reduce((sum, slot) => sum + slot.maxFiles, 0);

export function slotByKey(key: string): DocumentSlot | undefined {
  return DOCUMENT_SLOTS.find((slot) => slot.key === key);
}

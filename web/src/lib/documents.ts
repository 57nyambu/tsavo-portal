import type { FormValues, PickedFile, ProviderValues } from './types';

// Kept in step with api/src/applications/documents.ts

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

export type FileKind = 'image' | 'pdf';
export type DocumentGroup = 'applicant' | 'family' | 'financial' | 'medical' | 'recommendation';

export interface DocumentSlot {
  key: DocumentKey;
  label: string;
  hint: (v: FormValues) => string;
  maxFiles: number;
  maxMb: number;
  kinds: FileKind[];
  group: DocumentGroup;
  appliesTo: (v: FormValues) => boolean;
}

export type FilesState = Partial<Record<DocumentKey, PickedFile[]>>;

const PHOTO: FileKind[] = ['image'];
const DOC: FileKind[] = ['image', 'pdf'];
const always = () => true;

const fatherLiving = (v: FormValues) => v.father.lifeStatus === 'LIVING';
const motherLiving = (v: FormValues) => v.mother.lifeStatus === 'LIVING';
const hasGuardian = (v: FormValues) => v.livesWith === 'GUARDIAN';

const formalIncome = (p: ProviderValues) => p.employed === 'YES' || p.ownsBusiness === 'YES';
function incomeHint(p: ProviderValues): string {
  if (p.employed === 'YES' && p.ownsBusiness === 'YES') return 'The latest payslip, and a bank or M-Pesa statement for the business.';
  if (p.employed === 'YES') return 'The latest payslip.';
  return 'A bank or M-Pesa statement for the business.';
}

export const DOCUMENT_SLOTS: DocumentSlot[] = [
  {
    key: 'passportPhoto',
    label: 'Applicant passport photo',
    hint: () => 'A recent, clear head-and-shoulders photo of the applicant against a plain background.',
    maxFiles: 1, maxMb: 5, kinds: PHOTO, group: 'applicant', appliesTo: always,
  },
  {
    key: 'homesteadPhoto',
    label: 'Homestead family photo',
    hint: () => 'The applicant with their parent or guardian at the family home, with the house in view.',
    maxFiles: 2, maxMb: 10, kinds: PHOTO, group: 'applicant', appliesTo: always,
  },
  {
    key: 'kjseaResultSlip',
    label: 'KJSEA result slip',
    hint: () => 'The 2025 result slip or assessment report showing EE1 or EE2.',
    maxFiles: 2, maxMb: 5, kinds: DOC, group: 'applicant', appliesTo: always,
  },
  {
    key: 'admissionLetter',
    label: 'Admission letter & 2026 fee structure',
    hint: () => 'The senior school admission letter and the 2026 fee structure. Up to 4 pages.',
    maxFiles: 4, maxMb: 5, kinds: DOC, group: 'applicant', appliesTo: always,
  },
  {
    key: 'fatherId', label: 'Father’s national ID', hint: () => 'Front and back: two photos, or one PDF.',
    maxFiles: 2, maxMb: 5, kinds: DOC, group: 'family', appliesTo: fatherLiving,
  },
  {
    key: 'motherId', label: 'Mother’s national ID', hint: () => 'Front and back: two photos, or one PDF.',
    maxFiles: 2, maxMb: 5, kinds: DOC, group: 'family', appliesTo: motherLiving,
  },
  {
    key: 'guardianId', label: 'Guardian’s national ID', hint: () => 'Front and back: two photos, or one PDF.',
    maxFiles: 2, maxMb: 5, kinds: DOC, group: 'family', appliesTo: hasGuardian,
  },
  {
    key: 'fatherDeathCertificate', label: 'Father’s death certificate', hint: () => 'The death certificate or burial permit.',
    maxFiles: 2, maxMb: 5, kinds: DOC, group: 'family', appliesTo: (v) => v.father.lifeStatus === 'DECEASED',
  },
  {
    key: 'motherDeathCertificate', label: 'Mother’s death certificate', hint: () => 'The death certificate or burial permit.',
    maxFiles: 2, maxMb: 5, kinds: DOC, group: 'family', appliesTo: (v) => v.mother.lifeStatus === 'DECEASED',
  },
  {
    key: 'fatherIncomeProof', label: 'Father’s proof of income', hint: (v) => incomeHint(v.need.providers.father),
    maxFiles: 3, maxMb: 10, kinds: DOC, group: 'financial', appliesTo: (v) => fatherLiving(v) && formalIncome(v.need.providers.father),
  },
  {
    key: 'motherIncomeProof', label: 'Mother’s proof of income', hint: (v) => incomeHint(v.need.providers.mother),
    maxFiles: 3, maxMb: 10, kinds: DOC, group: 'financial', appliesTo: (v) => motherLiving(v) && formalIncome(v.need.providers.mother),
  },
  {
    key: 'guardianIncomeProof', label: 'Guardian’s proof of income', hint: (v) => incomeHint(v.need.providers.guardian),
    maxFiles: 3, maxMb: 10, kinds: DOC, group: 'financial', appliesTo: (v) => hasGuardian(v) && formalIncome(v.need.providers.guardian),
  },
  {
    key: 'applicantMedical', label: 'Applicant medical report', hint: () => 'A medical report, or the NCPWD disability card.',
    maxFiles: 2, maxMb: 5, kinds: DOC, group: 'medical', appliesTo: (v) => v.need.hasDisability === 'YES',
  },
  {
    key: 'parentMedical', label: 'Parent or guardian medical report', hint: () => 'A medical report, or the NCPWD disability card.',
    maxFiles: 3, maxMb: 5, kinds: DOC, group: 'medical',
    appliesTo: (v) =>
      (fatherLiving(v) && v.need.providers.father.hasDisability === 'YES') ||
      (motherLiving(v) && v.need.providers.mother.hasDisability === 'YES') ||
      (hasGuardian(v) && v.need.providers.guardian.hasDisability === 'YES'),
  },
  {
    key: 'recommendationHeadTeacher', label: 'Head teacher’s signed recommendation', hint: () => 'A photo or scan of the completed page, signed and stamped.',
    maxFiles: 2, maxMb: 5, kinds: DOC, group: 'recommendation', appliesTo: always,
  },
  {
    key: 'recommendationChief', label: 'Chief’s signed recommendation', hint: () => 'A photo or scan of the completed page, signed and stamped.',
    maxFiles: 2, maxMb: 5, kinds: DOC, group: 'recommendation', appliesTo: always,
  },
  {
    key: 'recommendationReligious', label: 'Religious leader’s signed recommendation', hint: () => 'A photo or scan of the completed page, signed (and stamped if possible).',
    maxFiles: 2, maxMb: 5, kinds: DOC, group: 'recommendation', appliesTo: always,
  },
];

export const slotFor = (key: DocumentKey) => DOCUMENT_SLOTS.find((slot) => slot.key === key)!;

export const GROUP_TITLES: Record<DocumentGroup, string> = {
  applicant: 'About the applicant',
  family: 'Parents and guardian',
  financial: 'Proof of income',
  medical: 'Medical',
  recommendation: 'Recommendations',
};

export function applicableSlots(values: FormValues, group?: DocumentGroup | 'non-recommendation'): DocumentSlot[] {
  return DOCUMENT_SLOTS.filter((slot) => {
    if (!slot.appliesTo(values)) return false;
    if (!group) return true;
    if (group === 'non-recommendation') return slot.group !== 'recommendation';
    return slot.group === group;
  });
}

/** Required-document problems for a set of slots, keyed by document key. */
export function missingDocuments(slots: DocumentSlot[], files: FilesState): Record<string, string> {
  const issues: Record<string, string> = {};
  for (const slot of slots) {
    // Lower-case the first letter for the sentence, but keep acronyms such as KJSEA intact.
    const label = /^[A-Z][a-z]/.test(slot.label) ? slot.label.charAt(0).toLowerCase() + slot.label.slice(1) : slot.label;
    if (!files[slot.key]?.length) issues[slot.key] = `Add the ${label}`;
  }
  return issues;
}

import { applicableSlots, type FilesState } from './documents';
import type { FormValues, ParentValues, ProviderValues } from './types';
import { toNumber } from './validation';

// Turns form state into the exact JSON the API validates: only the answers that apply,
// numbers as numbers, everything else as typed (the API normalises case and phone formats).

const opt = (value: string) => (value.trim() ? value.trim() : undefined);

function parent(p: ParentValues) {
  const names = { firstName: p.firstName, middleName: opt(p.middleName), surname: p.surname };
  if (p.lifeStatus === 'LIVING') {
    return { lifeStatus: p.lifeStatus, ...names, nationalId: p.nationalId, phone: opt(p.phone), address: p.address, incomeSource: p.incomeSource };
  }
  if (p.lifeStatus === 'DECEASED') return { lifeStatus: p.lifeStatus, ...names, nationalId: opt(p.nationalId) };
  return { lifeStatus: p.lifeStatus, firstName: opt(p.firstName), middleName: opt(p.middleName), surname: opt(p.surname) };
}

function provider(p: ProviderValues) {
  return {
    age: toNumber(p.age),
    hasDisability: p.hasDisability,
    disabilityDetails: p.hasDisability === 'YES' ? p.disabilityDetails : undefined,
    employed: p.employed,
    ...(p.employed === 'YES' ? { jobTitle: p.jobTitle, employer: p.employer, monthlySalary: toNumber(p.monthlySalary) } : {}),
    ownsBusiness: p.ownsBusiness,
    ...(p.ownsBusiness === 'YES'
      ? { businessDescription: p.businessDescription, businessMonthlyIncome: toNumber(p.businessMonthlyIncome) }
      : {}),
    ownsLand: p.ownsLand,
    ...(p.ownsLand === 'YES' ? { landAcres: toNumber(p.landAcres), crops: p.crops } : {}),
    cows: toNumber(p.cows || '0'),
    sheep: toNumber(p.sheep || '0'),
    goats: toNumber(p.goats || '0'),
    donkeys: toNumber(p.donkeys || '0'),
    farmMonthlyIncome: toNumber(p.farmMonthlyIncome),
    otherMonthlyIncome: toNumber(p.otherMonthlyIncome),
    otherIncomeDetails: opt(p.otherIncomeDetails),
  };
}

export function needsLivingExplanation(v: Pick<FormValues, 'livesWith' | 'parentsLivingTogether'>): boolean {
  return Boolean(v.livesWith) && (v.livesWith !== 'BOTH_PARENTS' || v.parentsLivingTogether === 'NO');
}

export function buildPayload(v: FormValues) {
  const fatherLiving = v.father.lifeStatus === 'LIVING';
  const motherLiving = v.mother.lifeStatus === 'LIVING';
  const withGuardian = v.livesWith === 'GUARDIAN';

  return {
    seniorSchool: { ...v.seniorSchool, admissionNumber: opt(v.seniorSchool.admissionNumber), annualFees: toNumber(v.seniorSchool.annualFees) },
    applicant: { ...v.applicant, middleName: opt(v.applicant.middleName) },
    contact: v.contact,
    juniorSchool: { ...v.juniorSchool, altPhone: opt(v.juniorSchool.altPhone) },
    kjsea: { ...v.kjsea, points: Number(v.kjsea.points.replace(/[,\s]/g, '')) },
    father: parent(v.father),
    mother: parent(v.mother),
    parentsLivingTogether: fatherLiving && motherLiving ? v.parentsLivingTogether : undefined,
    livesWith: v.livesWith,
    guardian: withGuardian ? { ...v.guardian, middleName: opt(v.guardian.middleName) } : undefined,
    siblings: v.siblings.map((s) => ({ ...s, age: toNumber(s.age) })),
    need: {
      motivation: v.need.motivation,
      priorSupport: v.need.priorSupport,
      priorSupportDetails: v.need.priorSupport === 'YES' ? v.need.priorSupportDetails : undefined,
      hasDisability: v.need.hasDisability,
      disabilityDetails: v.need.hasDisability === 'YES' ? v.need.disabilityDetails : undefined,
      inheritance: v.need.inheritance,
      inheritanceDetails: v.need.inheritance === 'YES' ? v.need.inheritanceDetails : undefined,
      livingArrangementExplanation: needsLivingExplanation(v) ? v.need.livingArrangementExplanation : undefined,
      providers: {
        father: fatherLiving ? provider(v.need.providers.father) : undefined,
        mother: motherLiving ? provider(v.need.providers.mother) : undefined,
        guardian: withGuardian ? provider(v.need.providers.guardian) : undefined,
      },
    },
    recommendations: {
      ...v.recommendations,
      headTeacher: { ...v.recommendations.headTeacher, tscNumber: opt(v.recommendations.headTeacher.tscNumber), email: opt(v.recommendations.headTeacher.email) },
    },
    declarations: v.declarations,
  };
}

export type ApplicationPayload = ReturnType<typeof buildPayload>;

/** Only the files for documents that apply, in slot order. */
export function filesToUpload(values: FormValues, files: FilesState): [string, File][] {
  return applicableSlots(values).flatMap((slot) => (files[slot.key] ?? []).map((picked) => [slot.key, picked.file] as [string, File]));
}

export function manifestOf(entries: [string, File][]): Record<string, { size: number; type: string }[]> {
  const manifest: Record<string, { size: number; type: string }[]> = {};
  for (const [key, file] of entries) (manifest[key] ??= []).push({ size: file.size, type: file.type });
  return manifest;
}

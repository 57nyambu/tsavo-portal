import { ageOn, type ApplicationData } from './application.schema.js';

export type OrphanStatus = 'TOTAL_ORPHAN' | 'PARTIAL_ORPHAN' | 'NOT_ORPHAN';

export const ORPHAN_LABELS: Record<OrphanStatus, string> = {
  TOTAL_ORPHAN: 'Total orphan',
  PARTIAL_ORPHAN: 'Partial orphan',
  NOT_ORPHAN: 'Not an orphan',
};

/** Derived values used for triage (admin email, CSV export, database columns). */
export interface ApplicationSummary {
  applicantName: string;
  ageAtIntake: number;
  orphanStatus: OrphanStatus;
  householdMonthlyIncome: number;
  priorityCounty: boolean;
  applicantDisability: boolean;
  siblingsCount: number;
}

export function fullName(parts: { firstName?: string; middleName?: string; surname?: string }): string {
  return [parts.firstName, parts.middleName, parts.surname].filter(Boolean).join(' ');
}

export function summarize(d: ApplicationData, intakeYear: number, priorityCounty: string): ApplicationSummary {
  const fatherDeceased = d.father.lifeStatus === 'DECEASED';
  const motherDeceased = d.mother.lifeStatus === 'DECEASED';
  const orphanStatus: OrphanStatus =
    fatherDeceased && motherDeceased ? 'TOTAL_ORPHAN' : fatherDeceased || motherDeceased ? 'PARTIAL_ORPHAN' : 'NOT_ORPHAN';

  const householdMonthlyIncome = Object.values(d.need.providers).reduce(
    (sum, p) =>
      p ? sum + (p.monthlySalary ?? 0) + (p.businessMonthlyIncome ?? 0) + p.farmMonthlyIncome + p.otherMonthlyIncome : sum,
    0,
  );

  return {
    applicantName: fullName(d.applicant),
    ageAtIntake: ageOn(d.applicant.dateOfBirth, `${intakeYear}-01-01`),
    orphanStatus,
    householdMonthlyIncome,
    priorityCounty: d.applicant.residence.county.toLowerCase() === priorityCounty.toLowerCase(),
    applicantDisability: d.need.hasDisability === 'YES',
    siblingsCount: d.siblings.length,
  };
}

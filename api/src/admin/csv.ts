import { LABELS, type ApplicationData } from '../applications/application.schema.js';
import { STATUS_LABELS, type ApplicationStatus } from '../applications/status.js';
import { ORPHAN_LABELS, fullName, type ApplicationSummary } from '../applications/summary.js';

export interface ExportRow {
  reference: string;
  status: ApplicationStatus;
  submittedAt: Date;
  data: ApplicationData;
  summary: ApplicationSummary;
  documentsCount: number;
  storagePath: string;
  applicantEmailStatus: string;
  adminEmailStatus: string;
  scoreTotal: number | null;
}

type Column = [header: string, value: (d: ApplicationData, s: ApplicationSummary, r: ExportRow) => unknown];

const yesNo = (value?: string) => (value === 'YES' ? 'Yes' : value === 'NO' ? 'No' : '');

const columns: Column[] = [
  ['Status', (_d, _s, r) => STATUS_LABELS[r.status]],
  ['Score (0-100)', (_d, _s, r) => r.scoreTotal ?? ''],
  ['Reference', (_d, _s, r) => r.reference],
  ['Submitted (UTC)', (_d, _s, r) => r.submittedAt.toISOString()],
  ['Applicant name', (_d, s) => s.applicantName],
  ['Gender', (d) => LABELS.gender[d.applicant.gender]],
  ['Date of birth', (d) => d.applicant.dateOfBirth],
  ['Age on 1 Jan', (_d, s) => s.ageAtIntake],
  ['County', (d) => d.applicant.residence.county],
  ['Sub-county', (d) => d.applicant.residence.subCounty],
  ['Ward', (d) => d.applicant.residence.ward],
  ['Location', (d) => d.applicant.residence.location],
  ['Sub-location', (d) => d.applicant.residence.subLocation],
  ['Postal address', (d) => `${d.applicant.postalAddress}, ${d.applicant.town}`],
  ['Junior school', (d) => d.juniorSchool.name],
  ['Junior school phone', (d) => d.juniorSchool.phone],
  ['KJSEA index', (d) => d.kjsea.indexNumber],
  ['KJSEA level', (d) => d.kjsea.performanceLevel],
  ['KJSEA points', (d) => d.kjsea.points],
  ['Senior school', (d) => d.seniorSchool.name],
  ['Admission no.', (d) => d.seniorSchool.admissionNumber ?? ''],
  ['Annual fees (KES)', (d) => d.seniorSchool.annualFees],
  ['School contact', (d) => `${LABELS.contactRole[d.seniorSchool.contactRole]}: ${d.seniorSchool.contactName} ${d.seniorSchool.contactPhone}`],
  ['Lives with', (d) => LABELS.livesWith[d.livesWith]],
  ['Parents living together', (d) => yesNo(d.parentsLivingTogether)],
  ['Father status', (d) => LABELS.lifeStatus[d.father.lifeStatus]],
  ['Father name', (d) => fullName(d.father)],
  ['Father ID', (d) => d.father.nationalId ?? ''],
  ['Father phone', (d) => d.father.phone ?? ''],
  ['Father income source', (d) => d.father.incomeSource ?? ''],
  ['Mother status', (d) => LABELS.lifeStatus[d.mother.lifeStatus]],
  ['Mother name', (d) => fullName(d.mother)],
  ['Mother ID', (d) => d.mother.nationalId ?? ''],
  ['Mother phone', (d) => d.mother.phone ?? ''],
  ['Mother income source', (d) => d.mother.incomeSource ?? ''],
  ['Guardian name', (d) => (d.guardian ? fullName(d.guardian) : '')],
  ['Guardian relationship', (d) => d.guardian?.relationship ?? ''],
  ['Guardian ID', (d) => d.guardian?.nationalId ?? ''],
  ['Guardian phone', (d) => d.guardian?.phone ?? ''],
  ['Siblings', (_d, s) => s.siblingsCount],
  ['Orphan status', (_d, s) => ORPHAN_LABELS[s.orphanStatus]],
  ['Household monthly income (KES)', (_d, s) => s.householdMonthlyIncome],
  ['Priority county', (_d, s) => (s.priorityCounty ? 'Yes' : 'No')],
  ['Applicant disability', (d) => yesNo(d.need.hasDisability)],
  ['Prior support', (d) => (d.need.priorSupport === 'YES' ? `Yes: ${d.need.priorSupportDetails ?? ''}` : 'No')],
  ['Inheritance', (d) => (d.need.inheritance === 'YES' ? `Yes: ${d.need.inheritanceDetails ?? ''}` : 'No')],
  ['Contact name', (d) => d.contact.name],
  ['Contact relationship', (d) => LABELS.relationship[d.contact.relationship]],
  ['Contact phone', (d) => d.contact.phone],
  ['Contact email', (d) => d.contact.email],
  ['Head teacher', (d) => d.recommendations.headTeacher.fullName],
  ['Head teacher phone', (d) => d.recommendations.headTeacher.phone],
  ['Chief', (d) => `${LABELS.chiefTitle[d.recommendations.chief.title]} ${d.recommendations.chief.fullName}`],
  ['Chief phone', (d) => d.recommendations.chief.phone],
  ['Religious leader', (d) => `${d.recommendations.religiousLeader.title} ${d.recommendations.religiousLeader.fullName}`],
  ['Religious leader phone', (d) => d.recommendations.religiousLeader.phone],
  ['Documents', (_d, _s, r) => r.documentsCount],
  ['Storage path', (_d, _s, r) => r.storagePath],
  ['Applicant email', (_d, _s, r) => r.applicantEmailStatus],
  ['Admin email', (_d, _s, r) => r.adminEmailStatus],
];

function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  // Keep spreadsheet apps from treating values as formulas (and phone numbers as numbers).
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) || text.startsWith("'") ? `"${text.replace(/"/g, '""')}"` : text;
}


/** UTF-8 CSV with a BOM so Excel opens it correctly. */
export function buildApplicationsCsv(rows: ExportRow[]): string {
  const lines = [columns.map(([title]) => csvCell(title)).join(',')];
  for (const row of rows) lines.push(columns.map(([, value]) => csvCell(value(row.data, row.summary, row))).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

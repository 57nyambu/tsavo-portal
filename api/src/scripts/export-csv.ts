/**
 * Exports submitted applications to a CSV file for the vetting committee.
 *
 *   npm run export:csv              # configured INTAKE_YEAR → STORAGE_DIR/exports/
 *   npm run export:csv -- --all     # every intake year
 *   npm run export:csv -- --out /path/to/file.csv
 */
import { chmodSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { loadConfig } from '../config/app-config.js';
import { loadEnvFile } from '../config/load-env.js';
import { LABELS, type ApplicationData } from '../applications/application.schema.js';
import type { StoredDocument } from '../applications/application-record.js';
import { ORPHAN_LABELS, fullName, type ApplicationSummary } from '../applications/summary.js';
import { openDatabase } from '../core/database.service.js';

interface Row {
  reference: string;
  submitted_at: string;
  data_json: string;
  summary_json: string;
  documents_json: string;
  storage_path: string;
  applicant_email_status: string;
  admin_email_status: string;
}

type Column = [header: string, value: (d: ApplicationData, s: ApplicationSummary, r: Row, docs: StoredDocument[]) => unknown];

const yesNo = (value?: string) => (value === 'YES' ? 'Yes' : value === 'NO' ? 'No' : '');

const columns: Column[] = [
  ['Reference', (_d, _s, r) => r.reference],
  ['Submitted (UTC)', (_d, _s, r) => r.submitted_at],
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
  ['Documents', (_d, _s, _r, docs) => docs.length],
  ['Storage path', (_d, _s, r) => r.storage_path],
  ['Applicant email', (_d, _s, r) => r.applicant_email_status],
  ['Admin email', (_d, _s, r) => r.admin_email_status],
];

function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  // Keep spreadsheet apps from treating values as formulas (and phone numbers as numbers).
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) || text.startsWith("'") ? `"${text.replace(/"/g, '""')}"` : text;
}

function main(): void {
  loadEnvFile();
  const config = loadConfig({ ...process.env, NODE_ENV: 'development' });
  const args = process.argv.slice(2);
  const all = args.includes('--all');
  const outIndex = args.indexOf('--out');

  const databaseFile = path.join(config.storageDir, 'database', 'ignite.sqlite');
  const db = openDatabase(databaseFile, { readonly: true, fileMustExist: true });
  const sql = `SELECT reference, submitted_at, data_json, summary_json, documents_json, storage_path,
                      applicant_email_status, admin_email_status
               FROM applications ${all ? '' : 'WHERE intake_year = ?'} ORDER BY id`;
  const rows = (all ? db.prepare(sql).all() : db.prepare(sql).all(config.intakeYear)) as Row[];
  db.close();

  const lines = [columns.map(([header]) => csvCell(header)).join(',')];
  for (const row of rows) {
    const data = JSON.parse(row.data_json) as ApplicationData;
    const summary = JSON.parse(row.summary_json) as ApplicationSummary;
    const documents = JSON.parse(row.documents_json) as StoredDocument[];
    lines.push(columns.map(([, value]) => csvCell(value(data, summary, row, documents))).join(','));
  }

  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
  const target =
    outIndex !== -1 && args[outIndex + 1]
      ? path.resolve(args[outIndex + 1])
      : path.join(config.storageDir, 'exports', `ignite-applications-${all ? 'all' : config.intakeYear}-${stamp}.csv`);

  writeFileSync(target, `﻿${lines.join('\r\n')}\r\n`, { mode: 0o640 });
  chmodSync(target, 0o640);
  console.log(`Exported ${rows.length} application(s) to ${target}`);
}

main();

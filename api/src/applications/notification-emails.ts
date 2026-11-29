import type { AppConfig } from '../config/app-config.js';
import { LABELS } from './application.schema.js';
import type { ApplicationRecord } from './application-record.js';
import { ORPHAN_LABELS, fullName } from './summary.js';

const C = {
  navy: '#0B192C',
  blue: '#0056B3',
  amber: '#F59E0B',
  amberSoft: '#FFF7E6',
  text: '#1E293B',
  muted: '#64748B',
  border: '#E2E8F0',
  surface: '#F8FAFC',
  green: '#10B981',
};
const SANS = 'Arial, Helvetica, sans-serif';
const DISPLAY = "Montserrat, 'Segoe UI', Arial, Helvetica, sans-serif";

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDateTime(iso: string): string {
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
  return `${formatted} EAT`;
}

export const formatKes = (amount: number) => `KES ${new Intl.NumberFormat('en-KE').format(amount)}`;

/** "MARY WANJIKU" → "Mary Wanjiku" (names are stored in capitals, as on the paper form). */
const titleCase = (value: string) => value.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, sep: string, letter: string) => sep + letter.toUpperCase());

const humanPhone = (phone?: string) => (phone ? phone.replace(/^\+254(\d{3})(\d{3})(\d{3})$/, '+254 $1 $2 $3') : '—');

interface Rendered {
  subject: string;
  html: string;
  text: string;
}

function layout(options: { title: string; preheader: string; body: string; footer: string }): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${escapeHtml(options.title)}</title>
</head>
<body style="margin:0;padding:0;background:${C.surface};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(options.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.surface};">
  <tr>
    <td align="center" style="padding:28px 12px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid ${C.border};border-radius:12px;overflow:hidden;">
        <tr>
          <td style="background:${C.navy};padding:22px 32px;">
            <div style="font-family:${DISPLAY};font-weight:800;font-size:13px;letter-spacing:3px;color:#FFFFFF;">TSAVO FOUNDATION</div>
            <div style="font-family:${SANS};font-weight:700;font-size:11px;letter-spacing:2px;color:${C.amber};margin-top:6px;">IGNITE SCHOLARSHIP PROGRAMME</div>
          </td>
        </tr>
        <tr><td style="height:3px;line-height:3px;font-size:0;background:${C.amber};">&nbsp;</td></tr>
        <tr>
          <td style="padding:32px;font-family:${SANS};font-size:15px;line-height:1.6;color:${C.text};">
${options.body}
          </td>
        </tr>
        <tr>
          <td style="padding:20px 32px;background:${C.surface};border-top:1px solid ${C.border};font-family:${SANS};font-size:12px;line-height:1.6;color:${C.muted};">
${options.footer}
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

function referenceCard(reference: string, submittedAt: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;background:${C.surface};border:1px solid ${C.border};border-left:4px solid ${C.amber};border-radius:8px;">
  <tr><td style="padding:16px 20px;">
    <div style="font-family:${SANS};font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:${C.muted};">Reference number</div>
    <div style="font-family:'Courier New',Courier,monospace;font-size:24px;font-weight:700;letter-spacing:1px;color:${C.navy};margin-top:4px;">${escapeHtml(reference)}</div>
    <div style="font-family:${SANS};font-size:13px;color:${C.muted};margin-top:6px;">Submitted ${escapeHtml(formatDateTime(submittedAt))}</div>
  </td></tr>
</table>`;
}

const heading = (text: string, size = 22) =>
  `<h1 style="margin:0 0 16px;font-family:${DISPLAY};font-size:${size}px;line-height:1.3;color:${C.navy};">${escapeHtml(text)}</h1>`;
const subheading = (text: string) =>
  `<h2 style="margin:28px 0 10px;font-family:${DISPLAY};font-size:15px;letter-spacing:.5px;text-transform:uppercase;color:${C.navy};">${escapeHtml(text)}</h2>`;

// ---------------------------------------------------------------------------------------------
// Applicant confirmation
// ---------------------------------------------------------------------------------------------

export function applicantConfirmationEmail(record: ApplicationRecord, config: AppConfig): Rendered {
  const { reference, submittedAt, data, summary, intakeYear } = record;
  const { email, phone } = config.foundation;
  const subject = `Application received · ${reference}`;

  const body = `${heading('Application received')}
<p style="margin:0 0 12px;">Dear ${escapeHtml(titleCase(data.contact.name))},</p>
<p style="margin:0 0 12px;">Thank you. We have received the ${intakeYear} Ignite Scholarship application for <strong>${escapeHtml(summary.applicantName)}</strong>.</p>
${referenceCard(reference, submittedAt)}
${subheading('What happens next')}
<ol style="margin:0;padding-left:20px;">
  <li style="margin:0 0 8px;">The vetting committee reviews every application and verifies the information and documents provided.</li>
  <li style="margin:0 0 8px;">Shortlisted applicants are contacted by phone or email and invited for an interview.</li>
  <li style="margin:0;">Attend the interview with a parent or guardian and <strong>all original documents</strong>.</li>
</ol>
<p style="margin:24px 0 0;padding:14px 16px;background:${C.amberSoft};border-radius:8px;font-size:14px;line-height:1.55;">
  <strong>This application is free of charge.</strong> TSAVO Foundation never asks for money to process or approve an application.
  Any false information or forged document leads to disqualification, and a refund of all fees paid if discovered after award.
</p>
<p style="margin:24px 0 0;">Questions? Email <a href="mailto:${escapeHtml(email)}" style="color:${C.blue};">${escapeHtml(email)}</a> or WhatsApp ${escapeHtml(phone)}, quoting your reference number.</p>
<p style="margin:24px 0 0;">Warm regards,<br><strong>TSAVO Foundation</strong><br><span style="color:${C.muted};">Ignite Scholarship Programme</span></p>`;

  const footer = `TSAVO Foundation · Coral Bells, Thindigua, off Kiambu Road, Nairobi, Kenya<br>
You received this email because it was given as the contact address on a scholarship application.`;

  const text = [
    `Application received — ${reference}`,
    '',
    `Dear ${titleCase(data.contact.name)},`,
    '',
    `Thank you. We have received the ${intakeYear} Ignite Scholarship application for ${summary.applicantName}.`,
    '',
    `Reference number: ${reference}`,
    `Submitted: ${formatDateTime(submittedAt)}`,
    '',
    'What happens next',
    '1. The vetting committee reviews every application and verifies the information and documents provided.',
    '2. Shortlisted applicants are contacted by phone or email and invited for an interview.',
    '3. Attend the interview with a parent or guardian and all original documents.',
    '',
    'This application is free of charge. TSAVO Foundation never asks for money to process or approve an application.',
    '',
    `Questions? Email ${email} or WhatsApp ${phone}, quoting your reference number.`,
    '',
    'TSAVO Foundation · Ignite Scholarship Programme',
  ].join('\n');

  return {
    subject,
    html: layout({ title: subject, preheader: `Your reference number is ${reference}. Keep it safe.`, body, footer }),
    text,
  };
}

// ---------------------------------------------------------------------------------------------
// Foundation (admin) notification
// ---------------------------------------------------------------------------------------------

function badge(label: string, color: string, background: string): string {
  return `<span style="display:inline-block;margin:0 6px 6px 0;padding:4px 10px;border-radius:999px;background:${background};color:${color};font-family:${SANS};font-size:12px;font-weight:700;">${escapeHtml(label)}</span>`;
}

function rows(entries: [string, string][]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-family:${SANS};font-size:14px;">
${entries
  .map(
    ([label, value]) => `  <tr>
    <td style="padding:8px 12px 8px 0;border-bottom:1px solid ${C.border};color:${C.muted};width:38%;vertical-align:top;">${escapeHtml(label)}</td>
    <td style="padding:8px 0;border-bottom:1px solid ${C.border};color:${C.text};vertical-align:top;">${escapeHtml(value)}</td>
  </tr>`,
  )
  .join('\n')}
</table>`;
}

function parentLine(p: ApplicationRecord['data']['father']): string {
  const status = LABELS.lifeStatus[p.lifeStatus];
  const name = fullName(p) || 'Name not given';
  return p.lifeStatus === 'LIVING' ? `${name} · ${humanPhone(p.phone)} · ${p.incomeSource ?? ''}` : `${name} (${status})`;
}

export function adminNotificationEmail(record: ApplicationRecord, config: AppConfig): Rendered {
  const { reference, submittedAt, data, summary, documents, storagePath } = record;
  const residence = data.applicant.residence;
  const subject = `New application ${reference} · ${summary.applicantName} · ${residence.county}`;

  const badges = [
    summary.priorityCounty ? badge(`${config.priorityCounty} priority`, '#92400E', '#FEF3C7') : '',
    badge(`KJSEA ${data.kjsea.performanceLevel}`, C.blue, '#DBEAFE'),
    summary.orphanStatus !== 'NOT_ORPHAN' ? badge(ORPHAN_LABELS[summary.orphanStatus], '#9F1239', '#FFE4E6') : '',
    summary.applicantDisability ? badge('Disability / chronic illness', '#5B21B6', '#EDE9FE') : '',
  ].join('');

  const facts: [string, string][] = [
    ['Applicant', `${summary.applicantName} · ${LABELS.gender[data.applicant.gender]} · ${summary.ageAtIntake} yrs`],
    ['Residence', `${residence.county} › ${residence.subCounty} › ${residence.ward} › ${residence.location} › ${residence.subLocation}`],
    ['Junior school', `${data.juniorSchool.name}, ${data.juniorSchool.town}`],
    ['KJSEA', `${data.kjsea.indexNumber} · ${data.kjsea.performanceLevel} · ${data.kjsea.points} points`],
    ['Senior school', `${data.seniorSchool.name}${data.seniorSchool.admissionNumber ? ` · Adm. ${data.seniorSchool.admissionNumber}` : ''}`],
    ['2026 annual fees', formatKes(data.seniorSchool.annualFees)],
    ['School contact', `${LABELS.contactRole[data.seniorSchool.contactRole]}: ${data.seniorSchool.contactName} · ${humanPhone(data.seniorSchool.contactPhone)}`],
    ['Lives with', LABELS.livesWith[data.livesWith]],
    ['Father', parentLine(data.father)],
    ['Mother', parentLine(data.mother)],
    ...(data.guardian
      ? ([['Guardian', `${fullName(data.guardian)} (${data.guardian.relationship}) · ${humanPhone(data.guardian.phone)}`]] as [string, string][])
      : []),
    ['Siblings', String(summary.siblingsCount)],
    ['Declared household income', `${formatKes(summary.householdMonthlyIncome)} / month`],
    ['Prior bursary / support', data.need.priorSupport === 'YES' ? `Yes — ${data.need.priorSupportDetails ?? ''}` : 'No'],
    ['Contact', `${data.contact.name} (${LABELS.relationship[data.contact.relationship]}) · ${humanPhone(data.contact.phone)} · ${data.contact.email}`],
  ];

  const recs = data.recommendations;
  const endorsers: [string, string][] = [
    ['Head teacher', `${recs.headTeacher.fullName}${recs.headTeacher.tscNumber ? ` (TSC ${recs.headTeacher.tscNumber})` : ''} · ${humanPhone(recs.headTeacher.phone)}`],
    [LABELS.chiefTitle[recs.chief.title], `${recs.chief.fullName} · ${recs.chief.location} · ${humanPhone(recs.chief.phone)}`],
    ['Religious leader', `${recs.religiousLeader.title} ${recs.religiousLeader.fullName} · ${recs.religiousLeader.institution} · ${humanPhone(recs.religiousLeader.phone)}`],
  ];

  const docCounts = new Map<string, number>();
  for (const doc of documents) docCounts.set(doc.label, (docCounts.get(doc.label) ?? 0) + 1);
  const docList = [...docCounts.entries()]
    .map(([label, count]) => `<li style="margin:0 0 4px;">${escapeHtml(label)}${count > 1 ? ` <span style="color:${C.muted};">(${count} files)</span>` : ''}</li>`)
    .join('');

  const body = `${heading('New application received', 20)}
${referenceCard(reference, submittedAt)}
<div style="margin:0 0 8px;">${badges}</div>
${subheading('Summary')}
${rows(facts)}
${subheading('Recommendations')}
${rows(endorsers)}
${subheading(`Documents (${documents.length} files)`)}
<ul style="margin:0;padding-left:20px;font-size:14px;">${docList}</ul>
<p style="margin:20px 0 0;font-size:13px;color:${C.muted};">Full details and files are stored on the portal server under <code style="font-family:'Courier New',monospace;color:${C.text};">${escapeHtml(storagePath)}/</code> (inside STORAGE_DIR). Reply to this email to contact the family.</p>`;

  const footer = 'Automated notification from the Ignite Scholarship application portal. Contains personal data of a minor — handle under the Kenya Data Protection Act, 2019.';

  const text = [
    `New application ${reference}`,
    `Submitted: ${formatDateTime(submittedAt)}`,
    '',
    ...facts.map(([label, value]) => `${label}: ${value}`),
    '',
    'Recommendations',
    ...endorsers.map(([label, value]) => `${label}: ${value}`),
    '',
    `Documents (${documents.length} files)`,
    ...[...docCounts.entries()].map(([label, count]) => `- ${label}${count > 1 ? ` (${count} files)` : ''}`),
    '',
    `Stored at: ${storagePath}/`,
  ].join('\n');

  return {
    subject,
    html: layout({ title: subject, preheader: `${summary.applicantName} · ${residence.county} · KJSEA ${data.kjsea.performanceLevel}`, body, footer }),
    text,
  };
}

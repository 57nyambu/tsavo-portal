import { C, button, escapeHtml, heading, layout, referenceCard, titleCase, type Rendered } from '../core/email-layout.js';
import { STATUS_EXPLANATIONS, STATUS_LABELS, type ApplicationStatus } from '../applications/status.js';

export function statusUpdateEmail(
  application: { reference: string; applicantName: string; contactName: string; submittedAt: string },
  status: ApplicationStatus,
  message: string | undefined,
  trackUrl: string,
  supportEmail: string,
): Rendered {
  const label = STATUS_LABELS[status];
  const subject = `${label} · application ${application.reference}`;
  const note = message
    ? `<p style="margin:16px 0 0;padding:14px 16px;background:${C.surface};border-left:3px solid ${C.blue};border-radius:4px;white-space:pre-line;">${escapeHtml(message)}</p>`
    : '';
  const body = `${heading(`Application update: ${label}`, 20)}
<p style="margin:0 0 12px;">Dear ${escapeHtml(titleCase(application.contactName))},</p>
<p style="margin:0 0 4px;">There is an update on the Ignite Scholarship application for <strong>${escapeHtml(application.applicantName)}</strong>.</p>
${referenceCard(application.reference, application.submittedAt)}
<p style="margin:0;"><strong>Status: ${escapeHtml(label)}</strong><br>${escapeHtml(STATUS_EXPLANATIONS[status])}</p>
${note}
${button(trackUrl, 'View application progress')}
<p style="margin:0;font-size:13px;color:${C.muted};">Questions? Reply to this email or write to ${escapeHtml(supportEmail)}, quoting the reference number. TSAVO Foundation never asks for money to process an application.</p>`;
  const text = [
    `Dear ${titleCase(application.contactName)},`,
    '',
    `There is an update on the Ignite Scholarship application for ${application.applicantName} (${application.reference}).`,
    '',
    `Status: ${label}`,
    STATUS_EXPLANATIONS[status],
    ...(message ? ['', message] : []),
    '',
    `View progress: ${trackUrl}`,
    '',
    `Questions? Write to ${supportEmail}, quoting the reference number.`,
  ].join('\n');
  return {
    subject,
    html: layout({
      title: subject,
      preheader: `${application.reference}: ${label}`,
      body,
      footer: 'TSAVO Foundation · Ignite Scholarship Programme. You received this because you gave this address on a scholarship application.',
    }),
    text,
  };
}

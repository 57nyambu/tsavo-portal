export const C = {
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
export const SANS = 'Arial, Helvetica, sans-serif';
export const DISPLAY = "Montserrat, 'Segoe UI', Arial, Helvetica, sans-serif";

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

export function layout(options: { title: string; preheader: string; body: string; footer: string }): string {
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

export const heading = (text: string, size = 22) =>
  `<h1 style="margin:0 0 16px;font-family:${DISPLAY};font-size:${size}px;line-height:1.3;color:${C.navy};">${escapeHtml(text)}</h1>`;
export const subheading = (text: string) =>
  `<h2 style="margin:28px 0 10px;font-family:${DISPLAY};font-size:15px;letter-spacing:.5px;text-transform:uppercase;color:${C.navy};">${escapeHtml(text)}</h2>`;


export interface Rendered {
  subject: string;
  html: string;
  text: string;
}

/** A call-to-action button that survives most e-mail clients (table-based, inline styles). */
export function button(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0;"><tr><td style="background:${C.amber};border-radius:8px;">
  <a href="${escapeHtml(href)}" style="display:inline-block;padding:13px 26px;font-family:${SANS};font-size:15px;font-weight:700;color:${C.navy};text-decoration:none;">${escapeHtml(label)}</a>
</td></tr></table>`;
}

/** "MARY WANJIKU" → "Mary Wanjiku" (names are stored in capitals, as on the paper form). */
export const titleCase = (value: string) => value.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, sep: string, letter: string) => sep + letter.toUpperCase());

export const humanPhone = (phone?: string) => (phone ? phone.replace(/^\+254(\d{3})(\d{3})(\d{3})$/, '+254 $1 $2 $3') : '—');

export function referenceCard(reference: string, submittedAt: string, label = 'Submitted'): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;background:${C.surface};border:1px solid ${C.border};border-left:4px solid ${C.amber};border-radius:8px;">
  <tr><td style="padding:16px 20px;">
    <div style="font-family:${SANS};font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:${C.muted};">Reference number</div>
    <div style="font-family:'Courier New',Courier,monospace;font-size:24px;font-weight:700;letter-spacing:1px;color:${C.navy};margin-top:4px;">${escapeHtml(reference)}</div>
    <div style="font-family:${SANS};font-size:13px;color:${C.muted};margin-top:6px;">${escapeHtml(label)} ${escapeHtml(formatDateTime(submittedAt))}</div>
  </td></tr>
</table>`;
}

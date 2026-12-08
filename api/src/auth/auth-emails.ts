import { C, button, escapeHtml, heading, layout, titleCase, type Rendered } from '../core/email-layout.js';

const footer = (email: string) => `TSAVO Foundation · Ignite Scholarship Programme · <a href="mailto:${escapeHtml(email)}" style="color:#64748B;">${escapeHtml(email)}</a><br>
If you didn't expect this email you can safely ignore it.`;

const small = (text: string) => `<p style="margin:0;font-size:13px;color:${C.muted};">${text}</p>`;

export function verifyEmailMessage(user: { name: string; email: string }, link: string, supportEmail: string): Rendered {
  const subject = 'Confirm your email address · Ignite Scholarship';
  const body = `${heading('Confirm your email address')}
<p style="margin:0 0 12px;">Hello ${escapeHtml(titleCase(user.name))},</p>
<p style="margin:0 0 4px;">Thank you for creating an account on the Ignite Scholarship portal. Please confirm that this email address is yours.</p>
${button(link, 'Confirm email address')}
${small(`This link works for 48 hours. If the button doesn't work, copy this address into your browser:<br><span style="word-break:break-all;">${escapeHtml(link)}</span>`)}`;
  const text = [`Hello ${titleCase(user.name)},`, '', 'Thank you for creating an account on the Ignite Scholarship portal. Please confirm that this email address is yours:', '', link, '', 'This link works for 48 hours.'].join('\n');
  return { subject, html: layout({ title: subject, preheader: 'Confirm your email to finish setting up your account.', body, footer: footer(supportEmail) }), text };
}

export function resetPasswordMessage(user: { name: string; email: string }, link: string, supportEmail: string): Rendered {
  const subject = 'Reset your password · Ignite Scholarship';
  const body = `${heading('Reset your password')}
<p style="margin:0 0 12px;">Hello ${escapeHtml(titleCase(user.name))},</p>
<p style="margin:0 0 4px;">We received a request to reset the password for the account ${escapeHtml(user.email)}. Choose a new password with the button below.</p>
${button(link, 'Choose a new password')}
${small(`This link works for 1 hour and can be used once. If you didn't ask for it, ignore this email — your password stays the same.<br><br>If the button doesn't work, copy this address into your browser:<br><span style="word-break:break-all;">${escapeHtml(link)}</span>`)}`;
  const text = [`Hello ${titleCase(user.name)},`, '', `We received a request to reset the password for ${user.email}. Choose a new password here:`, '', link, '', "This link works for 1 hour and can be used once. If you didn't ask for it, ignore this email."].join('\n');
  return { subject, html: layout({ title: subject, preheader: 'Use this link to choose a new password.', body, footer: footer(supportEmail) }), text };
}

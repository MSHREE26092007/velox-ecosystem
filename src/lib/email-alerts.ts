import { z } from 'zod';

/** Emails that tell the site owner about a new lead, order or request. Kept free of server code so it can be tested alone. */

export interface OwnerAlert {
  title: string;
  body?: string | null;
  /** A page of this site, such as "/owner/shop". */
  href: string;
}

const email = (message: string) => z.string().trim().toLowerCase().max(254).email(message);

export const alertSettingsSchema = z.object({
  from: email('Enter the Gmail address that sends the alerts.'),
  to: email('Enter the email address that should get the alerts.'),
  password: z
    .string()
    .transform((value) => value.replace(/\s+/g, '').toLowerCase())
    .refine(
      (value) => /^[a-z]{16}$/.test(value),
      'That is not a Gmail app password. An app password is 16 letters that Google makes for you, not the password you sign in with.'
    ),
});

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// Visitors type names and messages, so line breaks and other control characters never reach the subject.
const oneLine = (value: string) => value.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim();

function pageUrl(href: string, site: URL): string {
  const url = new URL(href, site);
  return url.origin === site.origin ? url.href : new URL('/owner', site).href;
}

export function composeAlert(alert: OwnerAlert, site: URL): { subject: string; text: string; html: string } {
  const title = oneLine(alert.title).slice(0, 120);
  const body = alert.body?.trim().slice(0, 1000) ?? '';
  const url = pageUrl(alert.href, site);
  const footer = `You get this because email alerts are on. Change them at ${new URL('/owner/alerts', site).href}`;
  return {
    subject: `Velox: ${title}`,
    text: [title, body, `Open it: ${url}`, footer].filter(Boolean).join('\n\n'),
    html: `<!doctype html><html lang="en"><body style="margin:0;padding:24px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px">
<p style="margin:0 0 12px;font-size:12px;font-weight:bold;letter-spacing:1px;color:#047857">VELOX CONNECT</p>
<h1 style="margin:0 0 12px;font-size:20px;line-height:1.35">${escapeHtml(title)}</h1>
${body ? `<p style="margin:0 0 20px;font-size:15px;line-height:1.5;white-space:pre-line">${escapeHtml(body)}</p>` : ''}
<p style="margin:0 0 24px"><a href="${escapeHtml(url)}" style="display:inline-block;background:#047857;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 22px;border-radius:12px">Open it</a></p>
<p style="margin:0;font-size:12px;line-height:1.5;color:#52525b">${escapeHtml(footer)}</p>
</div></body></html>`,
  };
}

/** What went wrong, for the owner to read. The mail server's own words are never shown or kept. */
export function mailErrorMessage(error: unknown): string {
  const { code, responseCode } = (error ?? {}) as { code?: string; responseCode?: number };
  if (code === 'EAUTH' || responseCode === 535 || responseCode === 534) {
    return 'Gmail did not accept this address and app password. Check that the app password was made for the same Gmail account, then paste it again.';
  }
  if (code === 'EENVELOPE' || responseCode === 550 || responseCode === 553) {
    return 'Gmail refused the email address the alerts go to. Check it for typing mistakes.';
  }
  if (code && ['ETIMEDOUT', 'ECONNECTION', 'ESOCKET', 'EDNS', 'ECONNREFUSED', 'ECONNRESET', 'ETLS'].includes(code)) {
    return 'Could not reach Gmail. Please try again in a few minutes.';
  }
  return 'Gmail could not send the email. Please try again in a few minutes.';
}

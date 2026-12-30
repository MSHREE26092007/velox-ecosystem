import { after } from 'next/server';
import nodemailer from 'nodemailer';
import { composeAlert, mailErrorMessage, type OwnerAlert } from '@/lib/email-alerts';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { decryptSecret, encryptSecret } from '@/lib/platform/crypto';
import { withinSiteLimit } from '@/lib/platform/rate-limit';
import { siteUrl } from '@/lib/site-url';

// Emails to the site owner, sent from their own Gmail with an app password they save on /owner/alerts.
// Gmail allows about 500 emails a day, so a flood of messages stops at a limit; everything still shows on the site.

const PASSWORD_CONTEXT = 'platform:alert-email-password';
const MAX_PER_HOUR = 30;
const COLUMNS =
  'alert_email_enabled, alert_email_from, alert_email_to, alert_email_password_ciphertext, alert_email_last_sent_at, alert_email_last_error, alert_email_last_error_at';

interface AlertRow {
  alert_email_enabled: boolean;
  alert_email_from: string | null;
  alert_email_to: string | null;
  alert_email_password_ciphertext: string | null;
  alert_email_last_sent_at: string | null;
  alert_email_last_error: string | null;
  alert_email_last_error_at: string | null;
}

export interface AlertStatus {
  state: 'not-set-up' | 'on' | 'off';
  from: string | null;
  to: string | null;
  lastSentAt: string | null;
  /** Set only while the newest attempt failed. */
  problem: string | null;
}

async function readRow(): Promise<AlertRow | null> {
  const { data, error } = await getControlPlaneAdmin().from('platform_settings').select(COLUMNS).eq('id', true).maybeSingle<AlertRow>();
  if (error) throw new Error(`Could not read the email alert settings: ${error.message}`);
  return data;
}

async function writeRow(values: Partial<AlertRow>): Promise<void> {
  const { error } = await getControlPlaneAdmin()
    .from('platform_settings')
    .upsert({ id: true, ...values, updated_at: new Date().toISOString() }, { onConflict: 'id' });
  if (error) throw new Error(`Could not save the email alert settings: ${error.message}`);
}

/** For the console. Never returns the app password. */
export async function getAlertStatus(): Promise<AlertStatus> {
  const row = await readRow();
  const ready = Boolean(row?.alert_email_password_ciphertext && row.alert_email_from && row.alert_email_to);
  const failedLast = Boolean(
    row?.alert_email_last_error_at && Date.parse(row.alert_email_last_error_at) > Date.parse(row.alert_email_last_sent_at ?? '1970-01-01')
  );
  return {
    state: !ready ? 'not-set-up' : row!.alert_email_enabled ? 'on' : 'off',
    from: row?.alert_email_from ?? null,
    to: row?.alert_email_to ?? null,
    lastSentAt: row?.alert_email_last_sent_at ?? null,
    problem: ready && failedLast ? row!.alert_email_last_error : null,
  };
}

async function send(account: { from: string; to: string; password: string }, alert: OwnerAlert): Promise<void> {
  // The host only changes in the tests, which run their own mail server on this computer.
  const host = process.env.ALERT_SMTP_HOST?.trim() || 'smtp.gmail.com';
  const port = Number(process.env.ALERT_SMTP_PORT) || 465;
  const local = host === 'localhost';
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: !local,
    ignoreTLS: local,
    auth: { user: account.from, pass: account.password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  try {
    await transport.sendMail({ from: { name: 'Velox Connect', address: account.from }, to: account.to, ...composeAlert(alert, siteUrl()) });
  } finally {
    transport.close();
  }
}

const TEST_ALERT: OwnerAlert = {
  title: 'Email alerts are working',
  body: 'From now on you get an email like this for new leads on your own cards, shop orders, card requests, new customers and support messages.',
  href: '/owner',
};

/** Sends a test email with these details. Throws with `mailErrorMessage`'s wording when it doesn't go out. */
export async function sendTestAlert(account: { from: string; to: string; password: string }): Promise<void> {
  await send(account, TEST_ALERT);
}

export async function saveAlertAccount(account: { from: string; to: string; password: string }): Promise<void> {
  await writeRow({
    alert_email_enabled: true,
    alert_email_from: account.from,
    alert_email_to: account.to,
    alert_email_password_ciphertext: encryptSecret(account.password, PASSWORD_CONTEXT),
    alert_email_last_sent_at: new Date().toISOString(),
    alert_email_last_error: null,
    alert_email_last_error_at: null,
  });
}

export async function setAlertsEnabled(enabled: boolean): Promise<void> {
  await writeRow({ alert_email_enabled: enabled });
}

/** Forgets the Gmail address and its app password. */
export async function removeAlertAccount(): Promise<void> {
  await writeRow({
    alert_email_enabled: false,
    alert_email_from: null,
    alert_email_to: null,
    alert_email_password_ciphertext: null,
    alert_email_last_sent_at: null,
    alert_email_last_error: null,
    alert_email_last_error_at: null,
  });
}

/** Visitors on a customer's card are that customer's business, so only the site owner's own cards send alerts. */
async function isOwnersCard(tenantId: string): Promise<boolean> {
  const admin = getControlPlaneAdmin();
  const { data: tenant, error } = await admin.from('tenants').select('owner_user_id').eq('id', tenantId).maybeSingle<{ owner_user_id: string }>();
  if (error) throw new Error(error.message);
  if (!tenant) return false;
  const { data, error: adminError } = await admin.from('platform_admins').select('user_id').eq('user_id', tenant.owner_user_id).maybeSingle();
  if (adminError) throw new Error(adminError.message);
  return Boolean(data);
}

async function deliver(alert: OwnerAlert, onCard?: string): Promise<void> {
  const row = await readRow();
  if (!row?.alert_email_enabled || !row.alert_email_from || !row.alert_email_to || !row.alert_email_password_ciphertext) return;
  if (onCard && !(await isOwnersCard(onCard))) return;
  try {
    if (!(await withinSiteLimit('owner-email-alerts', MAX_PER_HOUR, 60 * 60_000))) {
      await writeRow({
        alert_email_last_error: `More than ${MAX_PER_HOUR} alerts came in one hour, so some were not emailed. Everything is still on this site.`,
        alert_email_last_error_at: new Date().toISOString(),
      });
      return;
    }
    await send({ from: row.alert_email_from, to: row.alert_email_to, password: decryptSecret(row.alert_email_password_ciphertext, PASSWORD_CONTEXT) }, alert);
    await writeRow({ alert_email_last_sent_at: new Date().toISOString() });
  } catch (error) {
    console.error('[velox] an email alert was not sent:', (error as { code?: string })?.code ?? 'unknown');
    await writeRow({ alert_email_last_error: mailErrorMessage(error), alert_email_last_error_at: new Date().toISOString() });
  }
}

/**
 * Emails the site owner after the visitor has had their answer. Never slows down or fails what the visitor is doing.
 * With `onCard`, only when that card belongs to the site owner.
 */
export function alertOwner(alert: OwnerAlert, onCard?: string): void {
  after(() => deliver(alert, onCard).catch((error) => console.error('[velox] email alert failed:', error instanceof Error ? error.message : error)));
}

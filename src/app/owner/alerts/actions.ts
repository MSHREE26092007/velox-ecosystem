'use server';

import { revalidatePath } from 'next/cache';
import { alertSettingsSchema, mailErrorMessage } from '@/lib/email-alerts';
import { runAction } from '@/lib/platform/action-result';
import { getAlertStatus, removeAlertAccount, saveAlertAccount, sendTestAlert, setAlertsEnabled } from '@/lib/platform/email-alerts';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { logAudit } from '@/lib/platform/saas';
import { ActionError, actionPlatformAdmin } from '@/lib/platform/session';
import type { ActionResult } from '@/types/platform';

function refresh() {
  revalidatePath('/owner/alerts');
  revalidatePath('/owner');
}

/** Sends a test email first; the app password is kept only when Gmail accepts it. */
export async function connectAlertEmailAction(input: { from: string; to: string; password: string }): Promise<ActionResult> {
  return runAction('connectAlertEmail', async () => {
    const user = await actionPlatformAdmin();
    await enforceRateLimit('alert-email-setup', 10, 10 * 60_000);
    const account = alertSettingsSchema.parse(input);
    try {
      await sendTestAlert(account);
    } catch (error) {
      throw new ActionError(mailErrorMessage(error));
    }
    await saveAlertAccount(account);
    await logAudit({ actorUserId: user.id, actorLabel: user.email, action: 'email_alerts.connected' });
    refresh();
    return undefined;
  });
}

export async function switchAlertsAction(enabled: boolean): Promise<ActionResult> {
  return runAction('switchAlerts', async () => {
    const user = await actionPlatformAdmin();
    if ((await getAlertStatus()).state === 'not-set-up') throw new ActionError('Save your Gmail app password first.');
    await setAlertsEnabled(enabled === true);
    await logAudit({ actorUserId: user.id, actorLabel: user.email, action: enabled === true ? 'email_alerts.on' : 'email_alerts.off' });
    refresh();
    return undefined;
  });
}

export async function removeAlertEmailAction(): Promise<ActionResult> {
  return runAction('removeAlertEmail', async () => {
    const user = await actionPlatformAdmin();
    await removeAlertAccount();
    await logAudit({ actorUserId: user.id, actorLabel: user.email, action: 'email_alerts.removed' });
    refresh();
    return undefined;
  });
}

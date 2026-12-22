'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  ownerApplySchemaAction,
  ownerContinueSetupAction,
  ownerRetryFailedAction,
  ownerSetSuspendedAction,
} from '@/app/owner/actions';
import { Notice, SecondaryButton } from '@/components/ui/form';
import type { ActionResult, ProvisioningState } from '@/types/platform';

function setupResult(state: string | null): string {
  if (state === 'active') return 'Setup finished. The workspace is active.';
  if (state === 'failed') return 'Setup failed again. See the last error above.';
  return `Setup moved forward. Current step: ${(state ?? 'unknown').replace(/_/g, ' ')}.`;
}

export function TenantActions({
  tenantId,
  state,
  schemaOutdated,
  shared = false,
  customerOwned = false,
}: {
  tenantId: string;
  state: ProvisioningState;
  schemaOutdated: boolean;
  /** Shared-database member: there is no project to re-check, replace or update. */
  shared?: boolean;
  /** The member's own database: connected and updated from the database panel instead. */
  customerOwned?: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const run = (
    label: string,
    action: () => Promise<ActionResult<string | null>>,
    done: (data: string | null) => string,
    confirmText?: string
  ) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setRunning(label);
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) setMessage({ tone: 'success', text: done(result.data) });
        else setMessage({ tone: 'error', text: result.error });
      } catch {
        setMessage({ tone: 'error', text: 'Could not reach the server.' });
      } finally {
        setRunning(null);
        router.refresh();
      }
    });
  };

  const settingUp = !['active', 'failed', 'suspended'].includes(state);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {settingUp && !(customerOwned && state === 'waiting_for_owner') ? (
          <SecondaryButton pending={running === 'Continue setup'} onClick={() => run('Continue setup', () => ownerContinueSetupAction(tenantId), setupResult)}>
            Continue setup
          </SecondaryButton>
        ) : null}
        {state === 'failed' && (shared || customerOwned) ? (
          <SecondaryButton pending={running === 'Try setup again'} onClick={() => run('Try setup again', () => ownerRetryFailedAction(tenantId, 'recheck'), setupResult)}>
            Try setup again
          </SecondaryButton>
        ) : null}
        {state === 'failed' && !shared && !customerOwned ? (
          <>
            <SecondaryButton pending={running === 'Re-check project'} onClick={() => run('Re-check project', () => ownerRetryFailedAction(tenantId, 'recheck'), setupResult)}>
              Re-check project
            </SecondaryButton>
            <SecondaryButton
              pending={running === 'New project'}
              onClick={() =>
                run(
                  'New project',
                  () => ownerRetryFailedAction(tenantId, 'new_project'),
                  setupResult,
                  'Create a brand-new database project for this member? Delete the failed project in Supabase afterwards to avoid paying for it.'
                )
              }
            >
              Start over with a new project
            </SecondaryButton>
          </>
        ) : null}
        {state === 'active' && schemaOutdated && !shared && !customerOwned ? (
          <SecondaryButton pending={running === 'Apply schema updates'} onClick={() => run('Apply schema updates', () => ownerApplySchemaAction(tenantId), (version) => `Schema is up to date (${version ?? 'unknown'}).`)}>
            Apply schema updates
          </SecondaryButton>
        ) : null}
        {state === 'active' ? (
          <SecondaryButton
            pending={running === 'Suspend'}
            onClick={() =>
              run(
                'Suspend',
                () => ownerSetSuspendedAction(tenantId, true),
                () => 'Card suspended. Their card page now says it is paused.',
                'Suspend this member? Their card page stops working until reactivated.'
              )
            }
          >
            Suspend card
          </SecondaryButton>
        ) : null}
        {state === 'suspended' ? (
          <SecondaryButton pending={running === 'Reactivate'} onClick={() => run('Reactivate', () => ownerSetSuspendedAction(tenantId, false), () => 'Card reactivated. The card page works again.')}>
            Reactivate card
          </SecondaryButton>
        ) : null}
      </div>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
    </div>
  );
}

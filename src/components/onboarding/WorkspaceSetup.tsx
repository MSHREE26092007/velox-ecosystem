'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Circle, Loader2 } from 'lucide-react';
import { pollWorkspaceAction, retryWorkspaceAction } from '@/app/onboarding/actions';
import { Notice, PrimaryButton } from '@/components/ui/form';
import { buildVeloxCardUrl } from '@/lib/validators/velox';
import type { ProvisioningState, ProvisioningStatus } from '@/types/platform';

type Step = { state: ProvisioningState; label: string };

const DEDICATED_STEPS: Step[] = [
  { state: 'pending', label: 'Reserving your card address' },
  { state: 'creating_project', label: 'Creating your private database' },
  { state: 'waiting_for_project', label: 'Starting your database (usually 1–2 minutes)' },
  { state: 'applying_schema', label: 'Installing tables and security rules' },
  { state: 'storing_keys', label: 'Locking down access keys' },
  { state: 'seeding', label: 'Publishing your card' },
];

const SHARED_STEPS: Step[] = [
  { state: 'pending', label: 'Reserving your card address' },
  { state: 'seeding', label: 'Publishing your card' },
];

const OWN_DATABASE_STEPS: Step[] = [
  { state: 'pending', label: 'Reserving your card address' },
  { state: 'waiting_for_owner', label: 'The Velox team sets up your own private database' },
  { state: 'seeding', label: 'Publishing your card' },
];

function pollDelay(state: ProvisioningState): number {
  if (state === 'waiting_for_owner') return 15_000;
  return state === 'waiting_for_project' ? 4000 : 1500;
}

function stepIndex(steps: Step[], state: ProvisioningState): number {
  if (state === 'active') return steps.length;
  const index = steps.findIndex((step) => step.state === state);
  return index < 0 ? 0 : index;
}

export function WorkspaceSetup({ initial }: { initial: ProvisioningStatus }) {
  const router = useRouter();
  const [status, setStatus] = useState(initial);
  const [pollFailures, setPollFailures] = useState(0);
  const [retrying, startRetry] = useTransition();

  const halted = status.state === 'failed' || status.state === 'suspended' || status.stalled;

  useEffect(() => {
    if (status.state === 'active') {
      router.replace('/dashboard');
      return;
    }
    if (halted) return;
    let cancelled = false;
    const delay = pollDelay(status.state);
    const timer = setTimeout(async () => {
      try {
        const result = await pollWorkspaceAction();
        if (cancelled) return;
        if (result.ok) {
          setStatus(result.data);
          setPollFailures(0);
        } else {
          setPollFailures((count) => count + 1);
        }
      } catch {
        if (!cancelled) setPollFailures((count) => count + 1);
      }
    }, delay + Math.min(pollFailures, 5) * 2000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [status, pollFailures, halted, router]);

  const steps = status.shared ? SHARED_STEPS : status.ownDatabase ? OWN_DATABASE_STEPS : DEDICATED_STEPS;
  const waitingForTeam = status.state === 'waiting_for_owner';
  const current = stepIndex(steps, status.state);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 px-4 py-3">
        <p className="text-[11px] uppercase tracking-wider text-zinc-500">Your card link</p>
        <p className="mt-1 break-all font-mono text-sm text-emerald-300">{buildVeloxCardUrl(status.slug)}</p>
      </div>

      <ol className="space-y-3">
        {steps.map((step, index) => {
          const done = index < current;
          const active = index === current && !halted;
          const blocked = index === current && halted;
          return (
            <li key={step.state} className="flex items-start gap-3 text-sm">
              <span className="mt-0.5 shrink-0">
                {done ? <CheckCircle2 className="h-5 w-5 text-emerald-400" /> : null}
                {active ? <Loader2 className="h-5 w-5 animate-spin text-emerald-300" /> : null}
                {blocked ? <AlertTriangle className="h-5 w-5 text-amber-400" /> : null}
                {!done && !active && !blocked ? <Circle className="h-5 w-5 text-zinc-700" /> : null}
              </span>
              <span className={done ? 'text-zinc-300' : active || blocked ? 'font-semibold text-white' : 'text-zinc-500'}>
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>

      {status.error ? (
        <Notice tone={halted ? 'error' : 'info'}>
          {halted ? 'Setup is paused: ' : 'Retrying automatically: '}
          {status.error}
        </Notice>
      ) : null}
      {pollFailures > 2 ? (
        <Notice tone="info">Having trouble reaching the server. We will keep trying.</Notice>
      ) : null}

      {halted ? (
        <div className="space-y-2">
          <PrimaryButton
            type="button"
            pending={retrying}
            className="w-full"
            onClick={() =>
              startRetry(async () => {
                const result = await retryWorkspaceAction();
                if (result.ok) setStatus(result.data);
              })
            }
          >
            Try again
          </PrimaryButton>
          <p className="text-center text-[11px] text-zinc-500">
            The Velox support team can see this too and will help if it keeps failing.
          </p>
        </div>
      ) : waitingForTeam ? (
        <Notice tone="info">
          Your card data will be kept in a Supabase database of your own. The Velox team prepares it with you and then
          switches your card on. You can close this page: sign in again later and you will go straight to your dashboard
          once it is ready.
        </Notice>
      ) : (
        <p className="text-center text-[11px] text-zinc-500">
          You can keep this page open. We will take you to your dashboard when it is ready.
        </p>
      )}
    </div>
  );
}

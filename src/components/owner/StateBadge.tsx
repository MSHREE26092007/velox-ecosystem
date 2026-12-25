import type { ProvisioningState } from '@/types/platform';

const STYLES: Record<ProvisioningState, string> = {
  pending: 'border-zinc-600 bg-zinc-800 text-zinc-300',
  creating_project: 'border-sky-500/40 bg-sky-500/10 text-sky-200',
  waiting_for_project: 'border-sky-500/40 bg-sky-500/10 text-sky-200',
  applying_schema: 'border-sky-500/40 bg-sky-500/10 text-sky-200',
  storing_keys: 'border-sky-500/40 bg-sky-500/10 text-sky-200',
  seeding: 'border-sky-500/40 bg-sky-500/10 text-sky-200',
  active: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200',
  failed: 'border-red-500/40 bg-red-500/10 text-red-200',
  suspended: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
  waiting_for_owner: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
};

const LABELS: Partial<Record<ProvisioningState, string>> = {
  waiting_for_owner: 'awaiting founder',
};

export function StateBadge({ state }: { state: ProvisioningState }) {
  return (
    <span className={`inline-flex shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${STYLES[state]}`}>
      {LABELS[state] ?? state.replace(/_/g, ' ')}
    </span>
  );
}

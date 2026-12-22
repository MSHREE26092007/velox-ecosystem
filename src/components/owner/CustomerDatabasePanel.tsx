'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Download, KeyRound, RefreshCw } from 'lucide-react';
import { ownerApplySchemaAction } from '@/app/owner/actions';
import { ownerCheckUsageAction, ownerConnectDatabaseAction, ownerUseSharedDatabaseAction } from '@/app/owner/database-actions';
import { Field, Notice, PrimaryButton, SecondaryButton, TextInput } from '@/components/ui/form';
import type { ProvisioningState } from '@/types/platform';

type Message = { tone: 'success' | 'error' | 'info'; text: string } | null;

const linkButton =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-800';

function ConnectForm({
  tenantId,
  initialProject,
  live,
  onConnected,
}: {
  tenantId: string;
  initialProject: string;
  live: boolean;
  /** Success is reported by the panel: this form disappears once the member is connected. */
  onConnected: (text: string) => void;
}) {
  const router = useRouter();
  const [project, setProject] = useState(initialProject);
  const [publishableKey, setPublishableKey] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [message, setMessage] = useState<Message>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setMessage(null);
        startTransition(async () => {
          try {
            const result = await ownerConnectDatabaseAction(tenantId, { project, publishableKey, secretKey });
            if (!result.ok) {
              setMessage({ tone: 'error', text: result.error });
              return;
            }
            setSecretKey('');
            setPublishableKey('');
            const installed = result.data.installedByVelox ? 'Velox installed the tables itself. ' : '';
            onConnected(live ? `${installed}New keys saved.` : `${installed}Connected. The member’s card is switched on.`);
            router.refresh();
          } catch {
            setMessage({ tone: 'error', text: 'Could not reach the server.' });
          }
        });
      }}
    >
      <Field label="Project URL" hint="Shown under the project’s Connect button. A link to the project in the Supabase dashboard also works.">
        <TextInput
          name="project"
          required
          autoComplete="off"
          spellCheck={false}
          placeholder="https://abcdefghijklmnopqrst.supabase.co"
          value={project}
          onChange={(event) => setProject(event.target.value)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Publishable key" hint="Settings → API Keys. Starts with sb_publishable_ (the older anon key also works).">
          <TextInput
            name="publishable_key"
            required
            autoComplete="off"
            spellCheck={false}
            placeholder="sb_publishable_…"
            value={publishableKey}
            onChange={(event) => setPublishableKey(event.target.value)}
          />
        </Field>
        <Field label="Secret key" hint="Settings → API Keys → Secret keys (the older service_role key also works). Velox stores it encrypted.">
          <TextInput
            name="secret_key"
            type="password"
            required
            autoComplete="off"
            spellCheck={false}
            placeholder="sb_secret_…"
            value={secretKey}
            onChange={(event) => setSecretKey(event.target.value)}
          />
        </Field>
      </div>
      <PrimaryButton type="submit" pending={pending}>
        {live ? 'Save new keys' : 'Connect and switch on'}
      </PrimaryButton>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
    </form>
  );
}

/** Owner console: connect a member's own Supabase project, keep it updated, or change its keys. */
export function CustomerDatabasePanel({
  tenantId,
  memberName,
  state,
  connected,
  projectUrl,
  missingUpdates,
}: {
  tenantId: string;
  memberName: string;
  state: ProvisioningState;
  /** A project and its keys are saved. */
  connected: boolean;
  projectUrl: string | null;
  /** Setup files the member's database does not have yet. */
  missingUpdates: string[];
}) {
  const router = useRouter();
  const [message, setMessage] = useState<Message>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [changingKeys, setChangingKeys] = useState(false);
  const [, startTransition] = useTransition();
  const live = state === 'active' || state === 'suspended';

  const run = (label: string, task: () => Promise<Message>) => {
    setRunning(label);
    setMessage(null);
    startTransition(async () => {
      try {
        setMessage(await task());
      } catch {
        setMessage({ tone: 'error', text: 'Could not reach the server.' });
      } finally {
        setRunning(null);
        router.refresh();
      }
    });
  };

  if (!connected) {
    return (
      <div className="space-y-5">
        <ol className="list-decimal space-y-2 pl-5 text-xs leading-relaxed text-zinc-300 marker:font-bold marker:text-zinc-500">
          <li>
            The member makes a free account at supabase.com and creates a new project there, in the region{' '}
            <strong className="text-white">South Asia (Mumbai)</strong>. They keep the database password.
          </li>
          <li>
            They invite you to their organization as a <strong className="text-white">Developer</strong> (Organization
            settings → Team). Developers can run SQL and read the keys, cannot delete the project, and the project does not
            count towards your own free-project limit. They can also do step 3 themselves and send you the address and keys.
          </li>
          <li>
            In the project’s SQL Editor, paste the setup SQL and press Run. If the Supabase connection you saved on the
            Connect Supabase page can open the project, Velox runs it for you when you press Connect.
          </li>
          <li>
            Copy the project URL from the project’s Connect button, and the publishable and secret keys from Project
            Settings → API Keys, into the form below.
          </li>
        </ol>
        <a href="/owner/customer-db/setup-sql" className={linkButton}>
          <Download className="h-4 w-4 text-emerald-400" />
          Download setup SQL
        </a>
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4">
          <ConnectForm
            tenantId={tenantId}
            initialProject={projectUrl ?? ''}
            live={false}
            onConnected={(text) => setMessage({ tone: 'success', text })}
          />
        </div>
        {!live ? (
          <div className="space-y-2 border-t border-zinc-800 pt-4">
            <p className="text-xs text-zinc-400">
              No database of their own yet? Their card can run on the shared Velox database instead, right away.
            </p>
            <SecondaryButton
              pending={running === 'shared'}
              onClick={() => {
                if (
                  !window.confirm(
                    `Keep ${memberName}’s card data in the shared Velox database instead of a database of their own? Their card goes live right away. Moving them to their own database later is not available here.`
                  )
                ) {
                  return;
                }
                run('shared', async () => {
                  const result = await ownerUseSharedDatabaseAction(tenantId);
                  return result.ok
                    ? { tone: 'success', text: result.data === 'active' ? 'Moved to the shared database. The card is live.' : 'Moved to the shared database.' }
                    : { tone: 'error', text: result.error };
                });
              }}
            >
              Use the shared Velox database instead
            </SecondaryButton>
          </div>
        ) : null}
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {missingUpdates.length > 0 ? (
        <Notice tone="info">
          This database is missing {missingUpdates.length === 1 ? 'one update' : `${missingUpdates.length} updates`} (
          {missingUpdates.join(', ')}). Run the update SQL in the SQL Editor of the member’s project, then press Check now.
          {live ? ' Install updates does it for you if your saved Supabase connection can open the project.' : null}
        </Notice>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <SecondaryButton
          pending={running === 'check'}
          onClick={() =>
            run('check', async () => {
              const result = await ownerCheckUsageAction(tenantId);
              if (!result.ok) return { tone: 'error', text: result.error };
              return result.data.error ? { tone: 'error', text: result.data.error } : { tone: 'success', text: 'Checked. Storage use and version are up to date.' };
            })
          }
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Check now
        </SecondaryButton>
        {missingUpdates.length > 0 ? (
          <>
            <a href={`/owner/customer-db/update-sql?member=${tenantId}`} className={linkButton}>
              <Download className="h-4 w-4 text-emerald-400" />
              Download update SQL
            </a>
            {live ? (
              <SecondaryButton
                pending={running === 'install'}
                onClick={() =>
                  run('install', async () => {
                    const result = await ownerApplySchemaAction(tenantId);
                    return result.ok ? { tone: 'success', text: `Updates installed (${result.data ?? 'latest'}).` } : { tone: 'error', text: result.error };
                  })
                }
              >
                Install updates
              </SecondaryButton>
            ) : null}
          </>
        ) : null}
        <SecondaryButton onClick={() => setChangingKeys((open) => !open)} aria-expanded={changingKeys}>
          <KeyRound className="h-3.5 w-3.5" />
          {changingKeys ? 'Keep current keys' : 'Change keys'}
        </SecondaryButton>
      </div>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {changingKeys ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4">
          <p className="mb-3 text-xs text-zinc-400">
            Use this after the member creates new keys in Supabase. The project must stay the same.
          </p>
          <ConnectForm
            tenantId={tenantId}
            initialProject={projectUrl ?? ''}
            live={live}
            onConnected={(text) => {
              setChangingKeys(false);
              setMessage({ tone: 'success', text });
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

/** Reads a member's storage use again (shared or Velox-run members, who have no database panel). */
export function UsageCheckButton({ tenantId }: { tenantId: string }) {
  const router = useRouter();
  const [message, setMessage] = useState<Message>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-3">
      <SecondaryButton
        pending={pending}
        onClick={() => {
          setMessage(null);
          startTransition(async () => {
            try {
              const result = await ownerCheckUsageAction(tenantId);
              if (!result.ok) setMessage({ tone: 'error', text: result.error });
              else if (result.data.error) setMessage({ tone: 'error', text: result.data.error });
              else setMessage({ tone: 'success', text: 'Storage use checked.' });
            } catch {
              setMessage({ tone: 'error', text: 'Could not reach the server.' });
            } finally {
              router.refresh();
            }
          });
        }}
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Check now
      </SecondaryButton>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
    </div>
  );
}

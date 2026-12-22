import Link from 'next/link';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { ConnectSupabaseForm } from '@/components/setup/ConnectSupabaseForm';
import { AuthShell, PlatformSetupNotice } from '@/components/ui/AuthShell';
import { formatDateTime } from '@/lib/format';
import { getControlPlaneEnv, getTenantDatabaseMode, missingPlatformSettings } from '@/lib/platform/env';
import { getSupabaseConnection } from '@/lib/platform/platform-settings';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Connect Supabase | Velox Connect', robots: { index: false, follow: false } };

const TOKENS_PAGE = 'https://supabase.com/dashboard/account/tokens';

// One-time platform setup for dedicated mode (TENANT_DATABASE_MODE=dedicated): the owner
// pastes the Supabase access token that creates each member's private database. Anyone may submit, but only a token from the Velox Supabase
// organization is accepted, so only the owner (or their team in Supabase) can set it.
// With members' own databases (TENANT_DATABASE_MODE=customer) the token is optional: it lets Velox install
// tables and updates in members' projects whose organizations invited the owner.
export default async function SetupPage() {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const footer = (
    <Link href="/" className="font-semibold text-emerald-400 hover:text-emerald-300">
      Back to Velox Connect
    </Link>
  );

  if (getTenantDatabaseMode() === 'shared') {
    return (
      <AuthShell
        title="No setup needed"
        subtitle="New members are stored in the main Velox database, kept apart by member, so no Supabase access token is needed."
        footer={footer}
      >
        <p className="flex items-center gap-2 text-sm text-emerald-300">
          <CheckCircle2 className="h-5 w-5" />
          Members can sign up and get their card right away.
        </p>
      </AuthShell>
    );
  }

  const connection = await getSupabaseConnection();
  const customerMode = getTenantDatabaseMode() === 'customer';
  const whatItDoes = customerMode
    ? 'Velox installs the tables and later updates by itself in members’ own projects whose organization invited you.'
    : 'New members get their own private database automatically.';

  if (connection.source === 'hosting') {
    return (
      <AuthShell
        title="Supabase is connected"
        subtitle={`The access token comes from the hosting settings (SUPABASE_ACCESS_TOKEN). ${whatItDoes}`}
        footer={footer}
      >
        <p className="flex items-center gap-2 text-sm text-emerald-300">
          <CheckCircle2 className="h-5 w-5" />
          Nothing to do here.
        </p>
      </AuthShell>
    );
  }

  const connected = connection.source === 'site';
  return (
    <AuthShell
      title={connected ? 'Supabase is connected' : 'Connect Supabase'}
      subtitle={
        connected
          ? whatItDoes
          : customerMode
            ? 'Optional. Members keep their data in their own Supabase projects. With your access token saved here, Velox installs the tables and later updates in a member’s project by itself once they invite you to their organization. Saving the token also needs SUPABASE_ORG_SLUG (your own Supabase organization) in the hosting settings. Without them, you run the setup SQL by hand.'
            : 'Velox Connect needs one access token from your Supabase account to create a private database for each new member. You only do this once.'
      }
      footer={footer}
    >
      <div className="space-y-5">
        {connected ? (
          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs leading-relaxed text-emerald-100">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <p>
              Token saved{connection.setAt ? ` on ${formatDateTime(connection.setAt)} IST` : ''}. To use a different
              token, paste it below.
            </p>
          </div>
        ) : null}
        {connection.source === 'none' && connection.unreadable ? (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-100">
            The saved token can no longer be read because the encryption key changed. Paste a token again.
          </div>
        ) : null}

        <ol className="space-y-2.5 text-sm leading-relaxed text-zinc-300">
          <li className="flex gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-[11px] font-bold text-white">1</span>
            <span>
              Open{' '}
              <a
                href={TOKENS_PAGE}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-emerald-400 hover:text-emerald-300"
              >
                your Supabase access tokens
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              . Sign in with the account that owns the Velox project.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-[11px] font-bold text-white">2</span>
            <span>
              Press <strong className="text-white">Create legacy token</strong>, name it{' '}
              <strong className="text-white">Velox Connect</strong> and create it.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-[11px] font-bold text-white">3</span>
            <span>
              Copy the token (it starts with <code className="text-white">sbp_</code>; Supabase shows it only once) and
              paste it here.
            </span>
          </li>
        </ol>

        <ConnectSupabaseForm connected={connected} successText={customerMode ? `Connected. ${whatItDoes}` : undefined} />
      </div>
    </AuthShell>
  );
}

import Link from 'next/link';
import { ShieldOff } from 'lucide-react';
import { SmartLinkPasscodeGate } from '@/components/profile/SmartLinkPasscodeGate';
import { VeloxProfileHub } from '@/components/profile/VeloxProfileHub';
import { loadPublicCard, toPublicProfile } from '@/lib/platform/cards';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getSmartLinkByToken, recordSmartLinkView } from '@/lib/platform/saas';
import { applyPrivacyFlags, evaluateSmartLinkAccess } from '@/lib/security/smart-links';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Shared Card | Velox Connect', robots: { index: false } };

export default async function SmartLinkPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const link = await getSmartLinkByToken(token);

  if (!link) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 text-center text-zinc-100">
        <div className="max-w-sm space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/90 p-7">
          <ShieldOff className="mx-auto h-10 w-10 text-zinc-400" />
          <h1 className="text-xl font-bold text-white">Link not found</h1>
          <p className="text-sm text-zinc-400">This smart share link does not exist or was removed.</p>
          <Link href="/" className="inline-block rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950">
            Visit Velox Connect
          </Link>
        </div>
      </main>
    );
  }

  const access = evaluateSmartLinkAccess({
    revokedAt: link.revoked_at,
    expiresAt: link.expires_at,
    maxViews: link.max_views,
    viewCount: link.view_count,
  });

  if (access !== 'active') {
    const label =
      access === 'revoked'
        ? 'This link was revoked by the card owner.'
        : access === 'expired'
          ? 'This temporary link has expired.'
          : 'This link has reached its maximum view limit.';
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 text-center text-zinc-100">
        <div className="max-w-sm space-y-3 rounded-3xl border border-amber-500/40 bg-zinc-900/90 p-7">
          <ShieldOff className="mx-auto h-10 w-10 text-amber-300" />
          <h1 className="text-xl font-bold text-white">Access unavailable</h1>
          <p className="text-sm text-zinc-300">{label}</p>
          <Link href="/" className="inline-block rounded-xl border border-zinc-700 px-4 py-2 text-xs font-semibold text-zinc-200">
            Visit Velox Connect
          </Link>
        </div>
      </main>
    );
  }

  if (link.passcode_hash) {
    return <SmartLinkPasscodeGate token={link.token} label={link.label} greeting={link.greeting} />;
  }

  const { data: tenant } = await getControlPlaneAdmin()
    .from('tenants')
    .select('slug')
    .eq('id', link.tenant_id)
    .maybeSingle();
  if (!tenant?.slug) {
    return <div className="p-8 text-center text-sm text-zinc-400">Card unavailable.</div>;
  }
  const card = await loadPublicCard(tenant.slug as string);
  if (card.status !== 'ok') {
    return <div className="p-8 text-center text-sm text-zinc-400">Card unavailable.</div>;
  }

  await recordSmartLinkView(link);
  const redacted = applyPrivacyFlags(toPublicProfile(card.profile), link.privacy_flags);

  return (
    <>
      {link.greeting ? (
        <div className="bg-emerald-500/15 px-4 py-2.5 text-center text-xs font-semibold text-emerald-200">
          {link.greeting}
        </div>
      ) : null}
      <VeloxProfileHub profile={redacted} />
    </>
  );
}

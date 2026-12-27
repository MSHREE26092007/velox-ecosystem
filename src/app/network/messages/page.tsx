import Link from 'next/link';
import { ArrowLeft, Nfc } from 'lucide-react';
import { DirectMessagesClient } from '@/components/network/DirectMessagesClient';
import { NotificationBell } from '@/components/site/NotificationBell';
import { ThemeToggle } from '@/components/site/ThemeToggle';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import {
  getOrCreateConversation,
  listConversationsForTenant,
  loadConversationMessages,
} from '@/lib/platform/messages';
import { loadNetworkMemberProfiles, loadSuggestedMembers } from '@/lib/platform/network';
import { requireActiveTenant } from '@/lib/platform/session';
import { VELOX_SITE_ORIGIN } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Messages — Velox Network | Velox Connect' };

export default async function NetworkMessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; to?: string }>;
}) {
  const { tenant } = await requireActiveTenant('/network/messages');
  const { c: rawConvId, to: targetSlug } = await searchParams;

  let activeId = rawConvId ?? null;
  if (!activeId && targetSlug) {
    const { data: target } = await getControlPlaneAdmin()
      .from('tenants')
      .select('id')
      .eq('slug', targetSlug.trim().toLowerCase())
      .maybeSingle();
    if (target && String(target.id) !== tenant.id) {
      activeId = await getOrCreateConversation(tenant.id, String(target.id));
    }
  }

  const [conversations, directoryMembers, viewerProfiles] = await Promise.all([
    listConversationsForTenant(tenant.id).catch(() => []),
    loadSuggestedMembers(tenant.id, 30).catch(() => []),
    loadNetworkMemberProfiles([tenant.id]).catch(() => new Map()),
  ]);

  if (!activeId && conversations.length > 0) {
    activeId = conversations[0].id;
  }

  const initialMessages = activeId
    ? (await loadConversationMessages(activeId, tenant.id).catch(() => [])) ?? []
    : [];

  const viewer = viewerProfiles.get(tenant.id) ?? {
    tenantId: tenant.id,
    slug: tenant.slug,
    fullName: tenant.full_name,
    businessName: tenant.business_name ?? null,
    jobTitle: tenant.job_title ?? null,
    industry: null,
    city: null,
    bio: null,
    avatarUrl: null,
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/network" className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-300 hover:text-white">
              <ArrowLeft className="h-4 w-4" /> Feed
            </Link>
            <Link href="/" className="flex items-center gap-2 text-sm font-bold text-white">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
                <Nfc className="h-4 w-4" />
              </span>
              Velox DMs
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell />
            <ThemeToggle />
            <Link href="/dashboard" className="rounded-xl border border-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-emerald-400">
              Dashboard
            </Link>
          </div>
        </div>
      </header>

      <div className="px-4 py-6 sm:px-6 lg:px-8">
        <DirectMessagesClient
          viewer={viewer}
          initialConversations={conversations}
          initialActiveId={activeId}
          initialMessages={initialMessages}
          directoryMembers={directoryMembers}
          siteOrigin={VELOX_SITE_ORIGIN}
        />
      </div>
    </div>
  );
}

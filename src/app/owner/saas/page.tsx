import { Layers } from 'lucide-react';
import { SaasAdminConsole } from '@/components/owner/SaasAdminConsole';
import { BackButton } from '@/components/site/BackButton';
import { FloatingNfcCards } from '@/components/site/FloatingNfcCards';
import { ThemeToggle } from '@/components/site/ThemeToggle';
import { loadSaasAdminOverview } from '@/lib/platform/saas';
import { requireCardOwner } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'SaaS Platform Admin | Velox Owner Console', robots: { index: false } };

export default async function OwnerSaasPage() {
  await requireCardOwner('/owner/saas');
  const overview = await loadSaasAdminOverview();

  return (
    <main className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100">
      <FloatingNfcCards variant="studio" />
      <div className="relative z-10 mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BackButton href="/owner" />
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/owner/experience"
              className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/20"
            >
              Experience Admin →
            </a>
            <a
              href="/owner/security"
              className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/20"
            >
              Security &amp; Trust →
            </a>
            <a
              href="/owner/integrations"
              className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20"
            >
              Phase 2 Integrations →
            </a>
            <ThemeToggle />
          </div>
        </div>
        <header className="rounded-3xl border border-zinc-800/90 bg-zinc-900/80 p-5 backdrop-blur-sm sm:p-6">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
            <Layers className="h-3.5 w-3.5" />
            Velox SaaS Control Center
          </p>
          <h1 className="mt-1.5 text-2xl font-extrabold text-white sm:text-3xl">
            Plans, Verification, API Keys &amp; Webhooks
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Founder-only administration for subscriptions, card themes, GST/MSME verification, privacy deletion requests, REST API keys, HMAC webhooks, and audit logs.
          </p>
        </header>
        <SaasAdminConsole initial={overview as Parameters<typeof SaasAdminConsole>[0]['initial']} />
      </div>
    </main>
  );
}

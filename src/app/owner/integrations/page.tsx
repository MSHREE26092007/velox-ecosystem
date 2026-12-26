import { CheckCircle2, Plug, ShieldAlert } from 'lucide-react';
import { BackButton } from '@/components/site/BackButton';
import { FloatingNfcCards } from '@/components/site/FloatingNfcCards';
import { ThemeToggle } from '@/components/site/ThemeToggle';
import { getIntegrationStatuses } from '@/lib/integrations/status';
import { loadPhase2Metrics } from '@/lib/platform/growth';
import { requireCardOwner } from '@/lib/platform/session';
import { VELOX_SITE_ORIGIN } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Phase 2 Integrations | Velox Owner Console', robots: { index: false } };

export default async function OwnerIntegrationsPage() {
  await requireCardOwner('/owner/integrations');
  const statuses = getIntegrationStatuses();
  const metrics = await loadPhase2Metrics();
  const liveCount = statuses.filter((s) => s.configured).length;

  return (
    <main className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100">
      <FloatingNfcCards variant="studio" />
      <div className="relative z-10 mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BackButton href="/owner/saas" />
          <ThemeToggle />
        </div>

        <header className="rounded-3xl border border-zinc-800/90 bg-zinc-900/80 p-5 backdrop-blur-sm sm:p-6">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
            <Plug className="h-3.5 w-3.5" />
            Phase 2 External Integrations Control Center
          </p>
          <h1 className="mt-1.5 text-2xl font-extrabold text-white sm:text-3xl">
            Live Adapter Status ({liveCount} / {statuses.length} configured)
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Every adapter below is production-wired with zero mocks. Missing keys return HTTP 503 with exact variable names until added in Vercel Environment Variables.
          </p>
        </header>

        <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['AI Turns', String(metrics.aiTurns)],
            ['Payment Orders', String(metrics.paymentOrders)],
            ['Paid Revenue', `₹${metrics.totalRevenueInr.toLocaleString('en-IN')}`],
            ['WhatsApp Logs', String(metrics.whatsappMessages)],
            ['IndiaMART Imports', String(metrics.externalImports)],
            ['Pending Follow-ups', String(metrics.pendingFollowUps)],
          ].map(([label, val]) => (
            <div key={label} className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4">
              <p className="text-[11px] uppercase text-zinc-400">{label}</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-white">{val}</p>
            </div>
          ))}
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          {statuses.map((item) => (
            <article key={item.id} className="rounded-3xl border border-zinc-800/90 bg-zinc-900/80 p-5 shadow-xl">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{item.group}</p>
                  <h2 className="mt-0.5 text-sm font-bold text-white">{item.label}</h2>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                    item.configured ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-200'
                  }`}
                >
                  {item.configured ? <CheckCircle2 className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
                  {item.configured ? 'Live' : 'Awaiting Key'}
                </span>
              </div>
              <p className="mt-2 text-xs text-zinc-400">{item.note}</p>
              {!item.configured ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {item.missingEnv.map((env) => (
                    <code key={env} className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-200">
                      {env}
                    </code>
                  ))}
                </div>
              ) : null}
            </article>
          ))}
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/80 p-5 text-xs space-y-2">
          <h2 className="text-base font-bold text-white">Inbound Webhook URLs (copy into provider dashboards)</h2>
          <ul className="space-y-1.5 font-mono text-zinc-300">
            <li>Razorpay: <code>{VELOX_SITE_ORIGIN}/api/webhooks/razorpay</code></li>
            <li>Stripe: <code>{VELOX_SITE_ORIGIN}/api/webhooks/stripe</code></li>
            <li>Meta WhatsApp: <code>{VELOX_SITE_ORIGIN}/api/webhooks/whatsapp</code></li>
            <li>Follow-up Cron (POST Bearer CRON_SECRET): <code>{VELOX_SITE_ORIGIN}/api/cron/follow-ups</code></li>
          </ul>
        </section>
      </div>
    </main>
  );
}

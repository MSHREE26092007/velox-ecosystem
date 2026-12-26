import { Sparkles } from 'lucide-react';
import { BackButton } from '@/components/site/BackButton';
import { FloatingNfcCards } from '@/components/site/FloatingNfcCards';
import { ThemeToggle } from '@/components/site/ThemeToggle';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { requireCardOwner } from '@/lib/platform/session';
import { ExperienceAdminConsole } from '@/components/owner/ExperienceAdminConsole';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Experience Admin | Velox Owner Console', robots: { index: false } };

export default async function OwnerExperiencePage() {
  await requireCardOwner('/owner/experience');
  const admin = getControlPlaneAdmin();
  const [apprec, notices, orders, leaders] = await Promise.all([
    admin.from('appreciation_notes').select('id, author_name, message, status').order('created_at', { ascending: false }).limit(50),
    admin.from('opportunity_notices').select('id, title, category, is_active').order('created_at', { ascending: false }).limit(50),
    admin.from('customer_orders').select('tracking_code, customer_name, item_summary, stage').order('created_at', { ascending: false }).limit(30),
    admin.from('gamification_profiles').select('xp, streak_days, opt_in_leaderboard, tenants(full_name, slug)').order('xp', { ascending: false }).limit(20),
  ]);

  return (
    <main className="relative min-h-screen overflow-x-clip bg-black text-zinc-100">
      <FloatingNfcCards variant="studio" />
      <div className="relative z-10 mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BackButton href="/owner/saas" />
          <ThemeToggle />
        </div>
        <header className="rounded-3xl border border-amber-500/35 bg-zinc-950/90 p-6">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
            <Sparkles className="h-3.5 w-3.5" /> Founder Moderation &amp; Gamification Admin
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-white">Appreciations, Noticeboard, Orders &amp; XP</h1>
        </header>
        <ExperienceAdminConsole
          appreciations={(apprec.data ?? []) as Array<{ id: string; author_name: string; message: string; status: string }>}
          notices={(notices.data ?? []) as Array<{ id: string; title: string; category: string; is_active: boolean }>}
          orders={(orders.data ?? []) as Array<{ tracking_code: string; customer_name: string; item_summary: string; stage: string }>}
          leaders={(leaders.data ?? []).map((r) => {
            const t = (Array.isArray(r.tenants) ? r.tenants[0] : r.tenants) as { full_name?: string; slug?: string } | null;
            return { name: t?.full_name ?? 'Member', slug: t?.slug ?? '', xp: Number(r.xp), streak: Number(r.streak_days), optIn: Boolean(r.opt_in_leaderboard) };
          })}
        />
      </div>
    </main>
  );
}

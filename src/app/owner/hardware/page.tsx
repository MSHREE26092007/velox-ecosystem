import { Cpu } from 'lucide-react';
import { HardwareConsole } from '@/components/owner/HardwareConsole';
import { BackButton } from '@/components/site/BackButton';
import { FloatingNfcCards } from '@/components/site/FloatingNfcCards';
import { ThemeToggle } from '@/components/site/ThemeToggle';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { requireCardOwner } from '@/lib/platform/session';
import type { EinkModel, LedPattern } from '@/lib/hardware/eink';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Smart Hardware & E-ink Studio | Velox Owner Console', robots: { index: false } };

export default async function OwnerHardwarePage() {
  await requireCardOwner('/owner/hardware');
  const admin = getControlPlaneAdmin();

  const [tenantsRes, hwRes, reportsRes, codesRes] = await Promise.all([
    admin.from('tenants').select('id, full_name, slug, business_name, job_title, phone').order('created_at', { ascending: false }).limit(200),
    admin.from('card_hardware_profiles').select('*').limit(200),
    admin.from('lost_card_reports').select('*').order('created_at', { ascending: false }).limit(100),
    admin.from('card_codes').select('code, tenant_id').not('tenant_id', 'is', null).limit(300),
  ]);

  const codeByTenant = new Map<string, string>();
  for (const row of codesRes.data ?? []) {
    if (row.tenant_id && !codeByTenant.has(String(row.tenant_id))) {
      codeByTenant.set(String(row.tenant_id), String(row.code));
    }
  }

  const tenants = (tenantsRes.data ?? []).map((t) => ({
    id: String(t.id),
    full_name: String(t.full_name),
    slug: String(t.slug),
    company_name: (t.business_name as string | null) ?? null,
    role_title: (t.job_title as string | null) ?? null,
    phone: (t.phone as string | null) ?? null,
    card_code: codeByTenant.get(String(t.id)) ?? null,
  }));

  const profiles = (hwRes.data ?? []).map((p) => ({
    tenant_id: String(p.tenant_id),
    card_code: (p.card_code as string | null) ?? null,
    single_tap_url: (p.single_tap_url as string | null) ?? null,
    double_tap_url: (p.double_tap_url as string | null) ?? null,
    long_press_url: (p.long_press_url as string | null) ?? null,
    led_pattern: (p.led_pattern as LedPattern) ?? 'emerald_pulse',
    led_color: String(p.led_color ?? '#10b981'),
    eink_model: (p.eink_model as EinkModel) ?? '296x128_bwr',
    is_lost: Boolean(p.is_lost),
    lost_message: (p.lost_message as string | null) ?? null,
    lost_reward_note: (p.lost_reward_note as string | null) ?? null,
    lost_contact_hint: (p.lost_contact_hint as string | null) ?? null,
    lost_last_lat: p.lost_last_lat == null ? null : Number(p.lost_last_lat),
    lost_last_lng: p.lost_last_lng == null ? null : Number(p.lost_last_lng),
    lost_last_seen_at: (p.lost_last_seen_at as string | null) ?? null,
  }));

  const reports = (reportsRes.data ?? []).map((r) => ({
    id: String(r.id),
    card_code: String(r.card_code),
    tenant_id: (r.tenant_id as string | null) ?? null,
    finder_name: String(r.finder_name ?? 'Anonymous finder'),
    finder_phone: (r.finder_phone as string | null) ?? null,
    message: (r.message as string | null) ?? null,
    latitude: r.latitude == null ? null : Number(r.latitude),
    longitude: r.longitude == null ? null : Number(r.longitude),
    created_at: String(r.created_at),
  }));

  const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL || 'https://velox-connect.vercel.app';

  return (
    <main className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100">
      <FloatingNfcCards variant="studio" />
      <div className="relative z-10 mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BackButton href="/owner" />
          <ThemeToggle />
        </div>
        <header className="rounded-3xl border border-zinc-800/90 bg-zinc-900/80 p-5 backdrop-blur-sm sm:p-6">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
            <Cpu className="h-3.5 w-3.5" />
            Velox Smart Hardware Companion
          </p>
          <h1 className="mt-1.5 text-2xl font-extrabold text-white sm:text-3xl">
            E-ink Studio, LED Tap Patterns, Programmable Buttons &amp; Lost-Card Recovery
          </h1>
        </header>
        <HardwareConsole tenants={tenants} profiles={profiles} reports={reports} siteOrigin={siteOrigin} />
      </div>
    </main>
  );
}

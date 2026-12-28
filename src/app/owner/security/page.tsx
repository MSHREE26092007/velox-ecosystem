import { ShieldCheck } from 'lucide-react';
import { NfcTapLockPanel } from '@/components/owner/NfcTapLockPanel';
import { SecurityAdminConsole } from '@/components/owner/SecurityAdminConsole';
import { PasskeySecurityPanel } from '@/components/security/PasskeySecurityPanel';
import { BackButton } from '@/components/site/BackButton';
import { FloatingNfcCards } from '@/components/site/FloatingNfcCards';
import { ThemeToggle } from '@/components/site/ThemeToggle';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { requireCardOwner } from '@/lib/platform/session';
import { loadNfcSecurityPolicy } from '@/lib/platform/tap-gate';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Security & Trust Admin | Velox Owner Console', robots: { index: false } };

export default async function OwnerSecurityPage() {
  await requireCardOwner('/owner/security');
  const admin = getControlPlaneAdmin();
  const [policy, tenantsRes, credsRes, alertsRes, keysRes] = await Promise.all([
    loadNfcSecurityPolicy(),
    admin.from('tenants').select('id, full_name, slug, card_uid, nfc_tap_only, dashboard_nfc_lock_enabled').order('created_at', { ascending: false }).limit(200),
    admin.from('professional_credentials').select('id, title, issuer, status, signer_key_id, tenants(full_name, slug)').order('created_at', { ascending: false }).limit(100),
    admin.from('impersonation_alerts').select('id, candidate_slug, candidate_name, matched_slug, risk_score, reasons, status').order('risk_score', { ascending: false }).limit(100),
    admin.from('nfc_hardware_keys').select('id, tag_uid_hex, key_label, last_counter, last_verified_at, is_active').order('created_at', { ascending: false }).limit(100),
  ]);

  const creds = (credsRes.data ?? []).map((c) => ({
    ...c,
    tenants: (Array.isArray(c.tenants) ? c.tenants[0] : c.tenants) as { full_name?: string; slug?: string } | null,
  }));
  const tenants = (tenantsRes.data ?? []).map((t) => ({
    id: String(t.id),
    full_name: String(t.full_name),
    slug: String(t.slug),
    card_uid: (t.card_uid as string | null) ?? null,
    nfc_tap_only: Boolean(t.nfc_tap_only),
    dashboard_nfc_lock_enabled: t.dashboard_nfc_lock_enabled !== false,
  }));
  const keys = (keysRes.data ?? []) as Array<{ id: string; tag_uid_hex: string; key_label: string; last_counter: number; last_verified_at: string | null; is_active: boolean }>;

  return (
    <main className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100">
      <FloatingNfcCards variant="studio" />
      <div className="relative z-10 mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BackButton href="/owner/saas" />
          <ThemeToggle />
        </div>
        <header className="rounded-3xl border border-zinc-800/90 bg-zinc-900/80 p-5 backdrop-blur-sm sm:p-6">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Velox Security &amp; Trust Center
          </p>
          <h1 className="mt-1.5 text-2xl font-extrabold text-white sm:text-3xl">
            NFC-Only Lock, Biometric Passkeys, Ed25519 Signing &amp; Alerts
          </h1>
        </header>
        <PasskeySecurityPanel heading="Founder Biometric Passkey (Face ID / Touch ID)" />
        <NfcTapLockPanel
          initialGlobalEnabled={policy.globalNfcTapOnly}
          initialTtlMinutes={policy.tapSessionMinutes}
          initialDashboardLockEnabled={policy.globalDashboardNfcLock}
          initialDashboardUnlockMinutes={policy.dashboardUnlockMinutes}
          initialTenants={tenants}
          initialKeys={keys}
        />
        <SecurityAdminConsole
          tenants={tenants.map(({ id, full_name, slug }) => ({ id, full_name, slug }))}
          credentials={creds}
          alerts={(alertsRes.data ?? []) as Array<{ id: string; candidate_slug: string | null; candidate_name: string | null; matched_slug: string | null; risk_score: number; reasons: string[]; status: string }>}
          hardwareKeys={keys}
        />
      </div>
    </main>
  );
}

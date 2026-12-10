import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CreditCard, Nfc, ShieldCheck } from 'lucide-react';
import { createOptionalClient } from '@/lib/supabase/server';
import { TapModeSwitcher } from '@/components/dashboard/TapModeSwitcher';
import { ReceivedCatalogsList } from '@/components/dashboard/ReceivedCatalogsList';
import { WalletManager } from '@/components/dashboard/WalletManager';
import type { ConnectionLead, VendorProfile } from '@/types/velox';

export const dynamic = 'force-dynamic';

export default async function VendorDashboardPage() {
  const supabase = await createOptionalClient();
  if (!supabase) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-6 text-zinc-200">
        <div className="max-w-md rounded-3xl border border-amber-500/40 bg-zinc-900 p-6 text-center">
          <h1 className="text-lg font-bold text-white">Supabase Configuration Needed</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Copy <code className="text-emerald-300">.env.local.example</code> to{' '}
            <code className="text-emerald-300">.env.local</code> with your Supabase URL and anon key to load the Vendor Command Center.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/pos');
  }

  const [{ data: profileRow }, { data: connectionRows }] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'id, slug, full_name, business_name, job_title, bio, avatar_url, phone, whatsapp_number, email, website_url, linkedin_handle, instagram_handle, location, card_uid, tap_mode, direct_redirect_url, upi_id, catalog_pdf_url'
      )
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('connections')
      .select(
        'id, vendor_id, customer_name, customer_phone, customer_email, company_name, catalog_url, catalog_storage_path, notes, created_at'
      )
      .eq('vendor_id', user.id)
      .order('created_at', { ascending: false }),
  ]);

  if (!profileRow) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-6 text-zinc-200">
        <div className="max-w-md rounded-3xl border border-zinc-800 bg-zinc-900 p-6 text-center">
          <h1 className="text-lg font-bold text-white">Vendor Profile Pending</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Create your row in <code className="text-emerald-300">profiles</code> for user{' '}
            <code className="text-zinc-300">{user.id}</code> to unlock the Velox Connect dashboard.
          </p>
        </div>
      </div>
    );
  }

  const profile = profileRow as VendorProfile;
  const initialConnections = (connectionRows || []) as ConnectionLead[];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-6">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
              SHREE GROUPS • Velox Connect Command Center
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">
              Welcome, {profile.full_name}
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/encode"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              <Nfc className="h-4 w-4 text-emerald-400" />
              NFC Card Encoder
            </Link>
            <Link
              href="/pos"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
            >
              <CreditCard className="h-4 w-4" />
              Open Velox Pay POS
            </Link>
          </div>
        </header>

        <TapModeSwitcher profile={profile} />
        <ReceivedCatalogsList
          vendorId={profile.id}
          vendorName={profile.full_name}
          initialConnections={initialConnections}
        />
        <WalletManager merchantId={profile.id} />
      </div>
    </div>
  );
}

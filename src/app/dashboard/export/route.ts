import { NextResponse } from 'next/server';
import { getMyTenant, getSessionUser } from '@/lib/platform/session';
import { evaluateDashboardUnlock } from '@/lib/platform/tap-gate';
import { loadEntryLogs, loadEntryPasses } from '@/lib/platform/entry';
import { getTenantDb } from '@/lib/platform/tenant-db';
import {
  loadLeads,
  loadProducts,
  loadProfile,
  loadSavedContacts,
  loadWalletLedger,
} from '@/lib/platform/workspace';

export const dynamic = 'force-dynamic';

// "Download my data": everything stored for this member, as one JSON file.
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const tenant = await getMyTenant();
  if (!tenant || tenant.provisioning_state !== 'active') {
    return NextResponse.json({ error: 'Your workspace is not ready yet.' }, { status: 409 });
  }
  const unlock = await evaluateDashboardUnlock({ tenantId: tenant.id, userId: user.id });
  if (!unlock.unlocked) {
    return NextResponse.json({ error: 'Tap your physical Velox NFC card to unlock your dashboard before exporting data.' }, { status: 403 });
  }

  const db = getTenantDb(tenant);
  const [profile, products, leads, savedContacts, ledger, entryPasses, entryLog] = await Promise.all([
    loadProfile(db, tenant.owner_user_id),
    loadProducts(db, tenant.owner_user_id),
    loadLeads(db, tenant.owner_user_id, 10000),
    loadSavedContacts(db, tenant.owner_user_id),
    loadWalletLedger(db, 10000),
    loadEntryPasses(db),
    loadEntryLogs(db, 10000),
  ]);

  const body = JSON.stringify(
    {
      exported_at: new Date().toISOString(),
      card: `/c/${tenant.slug}`,
      ...(tenant.project_ref ? { database_project: tenant.project_ref } : {}),
      profile,
      products,
      leads,
      saved_contacts: savedContacts,
      wallets: ledger.wallets,
      wallet_transactions: ledger.transactions.map((tx) => {
        const { wallets: walletInfo, ...rest } = tx;
        return { ...rest, holder_name: walletInfo?.holder_name ?? null, card_uid: walletInfo?.card_uid ?? null };
      }),
      entry_passes: entryPasses,
      entry_log: entryLog,
    },
    null,
    2
  );

  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="velox-${tenant.slug}-${date}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}

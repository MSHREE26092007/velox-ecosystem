import { NextResponse } from 'next/server';
import { filterAndRankConnections, normalizeCategory, type ContactCategory } from '@/lib/contacts/filter';
import { loadUnifiedConnections } from '@/lib/platform/connections';
import { getMyTenant, getSessionUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';

/**
 * Private authenticated typeahead search across the signed-in member's own NFC connections
 * (saved contacts + card tap leads + digital handshakes). Never exposes another user's list.
 */
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Sign in required to search your connections.' }, { status: 401 });
  }
  const tenant = await getMyTenant();
  if (!tenant || tenant.provisioning_state !== 'active') {
    return NextResponse.json({ ok: false, error: 'Active workspace required.' }, { status: 403 });
  }

  const url = new URL(req.url);
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 80);
  const rawCat = (url.searchParams.get('category') ?? 'all').trim().toLowerCase();
  const category: 'all' | ContactCategory = rawCat === 'all' ? 'all' : normalizeCategory(rawCat);
  const letter = (url.searchParams.get('letter') ?? '').trim().slice(0, 3);

  const all = await loadUnifiedConnections(tenant);
  const results = filterAndRankConnections(all, { query: q, category, letter }).slice(0, 30);

  return NextResponse.json({ ok: true, total: all.length, results });
}

import { NextResponse, type NextRequest } from 'next/server';
import { cardCodeStatus, listCardCodes } from '@/lib/platform/card-codes';
import { getControlPlaneEnv } from '@/lib/platform/env';
import { getIsPlatformAdmin, getSessionUser } from '@/lib/platform/session';
import { buildCardCodeUrl, formatCardCode } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';

function csvCell(value: string | null | undefined): string {
  const text = value ?? '';
  // Quote everything; neutralise spreadsheet formulas.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** One batch of card codes as CSV: for printing, or for writing cards with an NFC app. */
export async function GET(request: NextRequest) {
  if (!getControlPlaneEnv()) return NextResponse.json({ error: 'Platform not configured.' }, { status: 503 });
  if (!(await getSessionUser()) || !(await getIsPlatformAdmin())) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }
  const batch = request.nextUrl.searchParams.get('batch') ?? '';
  const cards = await listCardCodes({ batch, limit: 5000 });
  const rows = [
    ['code', 'printed_code', 'link', 'status', 'member', 'chip_uid'].map(csvCell).join(','),
    ...cards
      .slice()
      .reverse()
      .map((card) =>
        [card.code, formatCardCode(card.code), buildCardCodeUrl(card.code), cardCodeStatus(card), card.member_slug, card.chip_uid]
          .map(csvCell)
          .join(',')
      ),
  ];
  const name = (batch || 'cards').replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'cards';
  return new NextResponse(`${rows.join('\r\n')}\r\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="velox-cards-${name}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}

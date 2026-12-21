import { NextResponse, type NextRequest } from 'next/server';
import { getTenantById } from '@/lib/platform/control-plane';
import { customerDatabaseSql } from '@/lib/platform/customer-db';
import { getControlPlaneEnv } from '@/lib/platform/env';
import { getIsPlatformAdmin, getSessionUser } from '@/lib/platform/session';
import { isCustomerOwned } from '@/lib/platform/tenant-db';

export const dynamic = 'force-dynamic';

/** The setup files one member's own database is still missing. */
export async function GET(request: NextRequest) {
  if (!getControlPlaneEnv()) return NextResponse.json({ error: 'Platform not configured.' }, { status: 503 });
  if (!(await getSessionUser()) || !(await getIsPlatformAdmin())) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }
  const id = request.nextUrl.searchParams.get('member') ?? '';
  const tenant = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? await getTenantById(id) : null;
  if (!tenant || !isCustomerOwned(tenant)) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  const { sql } = await customerDatabaseSql(tenant.schema_version);
  return new NextResponse(sql, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="velox-update-${tenant.slug}.sql"`,
      'Cache-Control': 'no-store',
    },
  });
}

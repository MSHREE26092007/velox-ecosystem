import { NextResponse } from 'next/server';
import { customerDatabaseSql } from '@/lib/platform/customer-db';
import { getControlPlaneEnv } from '@/lib/platform/env';
import { getIsPlatformAdmin, getSessionUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';

/** Every setup file for a member's own database, in one paste for the Supabase SQL Editor. */
export async function GET() {
  if (!getControlPlaneEnv()) return NextResponse.json({ error: 'Platform not configured.' }, { status: 503 });
  if (!(await getSessionUser()) || !(await getIsPlatformAdmin())) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }
  const { sql } = await customerDatabaseSql(null);
  return new NextResponse(sql, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="velox-member-database-setup.sql"',
      'Cache-Control': 'no-store',
    },
  });
}

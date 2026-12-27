import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getMyTenant, getSessionUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';

const patchSchema = z.union([
  z.object({ markAll: z.literal(true) }),
  z.object({ id: z.string().uuid() }),
]);

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
  const tenant = await getMyTenant();
  if (!tenant || tenant.provisioning_state !== 'active') {
    return NextResponse.json({ ok: false, error: 'Active workspace required.' }, { status: 403 });
  }

  const admin = getControlPlaneAdmin();
  const [listRes, unreadRes] = await Promise.all([
    admin
      .from('user_notifications')
      .select('id, kind, title, body, href, is_read, created_at')
      .eq('tenant_id', tenant.id)
      .order('created_at', { ascending: false })
      .limit(25),
    admin
      .from('user_notifications')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenant.id)
      .eq('is_read', false),
  ]);

  return NextResponse.json({
    ok: true,
    unreadCount: unreadRes.count ?? 0,
    notifications: listRes.data ?? [],
  });
}

export async function PATCH(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
  const tenant = await getMyTenant();
  if (!tenant || tenant.provisioning_state !== 'active') {
    return NextResponse.json({ ok: false, error: 'Active workspace required.' }, { status: 403 });
  }

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  const admin = getControlPlaneAdmin();
  if ('markAll' in parsed.data) {
    await admin
      .from('user_notifications')
      .update({ is_read: true })
      .eq('tenant_id', tenant.id)
      .eq('is_read', false);
  } else {
    await admin
      .from('user_notifications')
      .update({ is_read: true })
      .eq('id', parsed.data.id)
      .eq('tenant_id', tenant.id);
  }

  const { count } = await admin
    .from('user_notifications')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenant.id)
    .eq('is_read', false);

  return NextResponse.json({ ok: true, unreadCount: count ?? 0 });
}

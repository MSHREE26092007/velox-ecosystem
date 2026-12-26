import { NextResponse } from 'next/server';
import { buildOndcCatalogPayload } from '@/lib/india/ondc';
import { getMyTenant, getSessionUser } from '@/lib/platform/session';
import { getTenantDb } from '@/lib/platform/tenant-db';
import { loadProducts } from '@/lib/platform/workspace';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
  const tenant = await getMyTenant();
  if (!tenant || tenant.provisioning_state !== 'active') {
    return NextResponse.json({ ok: false, error: 'Active workspace required.' }, { status: 403 });
  }
  const products = await loadProducts(getTenantDb(tenant), tenant.owner_user_id).catch(() => []);
  const subscriberId = process.env.ONDC_SUBSCRIBER_ID?.trim() || 'velox-connect.vercel.app';
  const payload = buildOndcCatalogPayload(
    {
      tenantId: tenant.id,
      businessName: tenant.business_name || tenant.full_name,
      subscriberId,
    },
    products.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      price: Number(p.price),
      unit: p.unit,
      sku: p.sku,
      image_url: p.image_url,
      stock_qty: p.stock_qty,
      hsn_code: p.hsn_code,
    }))
  );
  return NextResponse.json({
    ok: true,
    signed: Boolean(process.env.ONDC_SIGNING_PRIVATE_KEY?.trim()),
    payload,
  });
}

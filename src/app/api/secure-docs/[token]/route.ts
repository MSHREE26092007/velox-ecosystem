import { NextResponse } from 'next/server';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { verifyPasscode } from '@/lib/platform/saas';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const body = (await req.json().catch(() => ({}))) as { passcode?: string };
  const admin = getControlPlaneAdmin();
  const { data: doc } = await admin
    .from('secure_documents')
    .select('*')
    .eq('token', token)
    .maybeSingle();

  if (!doc || doc.revoked_at) {
    return NextResponse.json({ ok: false, error: 'Document not found or revoked.' }, { status: 404 });
  }
  if (doc.expires_at && new Date(doc.expires_at as string).getTime() < Date.now()) {
    return NextResponse.json({ ok: false, error: 'This secure document link has expired.' }, { status: 410 });
  }
  if (doc.max_downloads && Number(doc.download_count) >= Number(doc.max_downloads)) {
    return NextResponse.json({ ok: false, error: 'Download limit reached.' }, { status: 410 });
  }
  if (doc.passcode_hash && !verifyPasscode(body.passcode ?? '', doc.passcode_hash as string)) {
    return NextResponse.json({ ok: false, error: 'Incorrect passcode.' }, { status: 403 });
  }

  await admin
    .from('secure_documents')
    .update({ download_count: Number(doc.download_count) + 1 })
    .eq('id', doc.id);

  return NextResponse.json({
    ok: true,
    title: doc.title,
    documentUrl: doc.document_url,
    sha256: doc.sha256_hex,
    watermarkText: doc.watermark_text,
    remainingDownloads: doc.max_downloads ? Math.max(0, Number(doc.max_downloads) - Number(doc.download_count) - 1) : null,
  });
}

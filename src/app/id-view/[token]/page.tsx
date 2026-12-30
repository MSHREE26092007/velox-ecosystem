import Link from 'next/link';
import { Clock, ExternalLink, Lock, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { decryptSecret } from '@/lib/platform/crypto';
import { isAccessRequestViewable } from '@/lib/security/id-vault';
import { formatDateTime } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Protected ID Viewer | Velox Connect',
  robots: { index: false, follow: false },
};

export default async function ProtectedIdViewPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const admin = getControlPlaneAdmin();

  const { data: reqRow } = await admin
    .from('id_access_requests')
    .select('id, tenant_id, document_id, requester_name, requester_phone, purpose, status, expires_at, view_count, max_views')
    .eq('token', token.trim())
    .maybeSingle();

  if (!reqRow) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-6 text-zinc-200">
        <div className="max-w-md space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900 p-6 text-center">
          <Lock className="mx-auto h-10 w-10 text-zinc-500" />
          <h1 className="text-lg font-bold text-white">Request link not found</h1>
          <Link href="/" className="inline-flex rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950">
            Velox Home
          </Link>
        </div>
      </main>
    );
  }

  const [{ data: owner }, { data: doc }] = await Promise.all([
    admin.from('tenants').select('full_name, slug').eq('id', reqRow.tenant_id).maybeSingle(),
    admin
      .from('id_vault_documents')
      .select('id, doc_type, doc_label, holder_name, issuer, number_ciphertext, file_url_ciphertext, notes_ciphertext')
      .eq('id', reqRow.document_id)
      .maybeSingle(),
  ]);

  const ownerName = owner ? String(owner.full_name) : 'the card owner';
  const docLabel = doc ? String(doc.doc_label) : 'Protected ID';

  const check = isAccessRequestViewable({
    status: String(reqRow.status),
    expires_at: reqRow.expires_at ? String(reqRow.expires_at) : null,
    view_count: Number(reqRow.view_count ?? 0),
    max_views: Number(reqRow.max_views ?? 3),
  });

  if (!check.viewable || !doc) {
    const messages: Record<string, { title: string; body: string; icon: 'wait' | 'block' }> = {
      pending: {
        title: `Waiting for ${ownerName}'s Approval`,
        body: `Your request to view "${docLabel}" has been sent to ${ownerName}'s Velox dashboard. Refresh this page once they approve it.`,
        icon: 'wait',
      },
      denied: {
        title: 'Access Request Denied',
        body: `${ownerName} declined this request to view "${docLabel}".`,
        icon: 'block',
      },
      revoked: {
        title: 'Access Revoked',
        body: `${ownerName} revoked access to this ID document.`,
        icon: 'block',
      },
      expired: {
        title: 'Approved Link Expired',
        body: 'This temporary ID viewing window has ended for security. Submit a new request from the NFC card if needed.',
        icon: 'block',
      },
      limit: {
        title: 'Maximum Views Reached',
        body: 'This temporary approval has already been viewed the maximum allowed number of times.',
        icon: 'block',
      },
    };
    const msg = messages[check.reason] ?? messages.pending;

    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-6 text-zinc-100">
        <div className="w-full max-w-md space-y-4 rounded-[2rem] border border-amber-400/35 bg-zinc-900 p-7 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
            {msg.icon === 'wait' ? <Clock className="h-7 w-7" /> : <ShieldAlert className="h-7 w-7 text-rose-300" />}
          </div>
          <h1 className="text-xl font-extrabold text-white">{msg.title}</h1>
          <p className="text-sm text-zinc-400">{msg.body}</p>
          <div className="flex flex-wrap justify-center gap-2 pt-2 text-xs font-bold">
            {check.reason === 'pending' ? (
              <a
                href={`/id-view/${encodeURIComponent(token)}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-zinc-950 hover:bg-amber-300"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Check Approval Status
              </a>
            ) : null}
            {owner?.slug ? (
              <Link href={`/c/${owner.slug}`} className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-zinc-200">
                Back to Card
              </Link>
            ) : null}
          </div>
        </div>
      </main>
    );
  }

  // Approved & valid: increment view counter and decrypt strictly this single document
  const nextViews = Number(reqRow.view_count ?? 0) + 1;
  await admin
    .from('id_access_requests')
    .update({ view_count: nextViews, last_viewed_at: new Date().toISOString() })
    .eq('id', reqRow.id);

  const aad = `id-vault:${String(reqRow.tenant_id)}:${String(doc.doc_type)}`;
  const idNumber = decryptSecret(String(doc.number_ciphertext), `${aad}:num`);
  const fileUrl = doc.file_url_ciphertext ? decryptSecret(String(doc.file_url_ciphertext), `${aad}:file`) : null;
  const notes = doc.notes_ciphertext ? decryptSecret(String(doc.notes_ciphertext), `${aad}:notes`) : null;

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-10 text-zinc-100">
      <div className="mx-auto max-w-lg space-y-5">
        <div className="relative overflow-hidden rounded-[2rem] border border-emerald-500/45 bg-zinc-900 p-6 shadow-2xl space-y-4">
          {/* Subtle deterrent watermark */}
          <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.06] -rotate-12">
            <p className="text-center font-mono text-2xl font-black uppercase tracking-widest text-white">
              {String(reqRow.requester_name)}
              <br />
              {reqRow.requester_phone ? String(reqRow.requester_phone) : 'RESTRICTED'}
            </p>
          </div>

          <div className="relative flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                <ShieldCheck className="h-3 w-3" /> Owner Approved
              </span>
              <h1 className="mt-2 text-2xl font-extrabold text-white">{docLabel}</h1>
              <p className="text-xs text-zinc-400">
                Approved by <strong className="text-white">{ownerName}</strong>
                {doc.issuer ? ` · Issued by ${String(doc.issuer)}` : ''}
              </p>
            </div>
            <span className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-[10px] font-bold text-amber-200">
              View {nextViews} / {Number(reqRow.max_views ?? 3)}
            </span>
          </div>

          <div className="relative space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-4 select-none">
            {doc.holder_name ? (
              <div>
                <p className="text-[10px] font-semibold uppercase text-zinc-500">Holder Name</p>
                <p className="text-sm font-bold text-white">{String(doc.holder_name)}</p>
              </div>
            ) : null}
            <div>
              <p className="text-[10px] font-semibold uppercase text-zinc-500">ID / Reference Number</p>
              <p className="mt-0.5 break-all font-mono text-xl font-black tracking-wider text-amber-300">
                {idNumber}
              </p>
            </div>
            {notes ? (
              <div>
                <p className="text-[10px] font-semibold uppercase text-zinc-500">Notes</p>
                <p className="text-xs text-zinc-300">{notes}</p>
              </div>
            ) : null}
            {fileUrl ? (
              <a
                href={fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-zinc-950 hover:bg-emerald-400"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open Protected Document
              </a>
            ) : null}
          </div>

          <div className="relative border-t border-zinc-800 pt-3 text-[11px] text-zinc-400 space-y-1">
            <p>
              Authorized viewer: <strong className="text-white">{String(reqRow.requester_name)}</strong>
              {reqRow.requester_phone ? ` (${String(reqRow.requester_phone)})` : ''}
            </p>
            <p>Reason: {String(reqRow.purpose)}</p>
            {reqRow.expires_at ? (
              <p className="text-amber-300">
                Link expires: {formatDateTime(String(reqRow.expires_at))}
              </p>
            ) : null}
            <p className="text-[10px] text-zinc-500">
              Every view is logged in {ownerName}&apos;s Velox ID Vault audit log and can be revoked anytime.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

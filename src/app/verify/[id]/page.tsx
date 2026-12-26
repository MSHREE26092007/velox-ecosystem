import Link from 'next/link';
import { ShieldCheck, ShieldX } from 'lucide-react';
import { z } from 'zod';
import { verifyPublicCredential } from '@/lib/platform/features50';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Verify Signed Credential | Velox Connect' };

export default async function VerifyCredentialPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = z.string().uuid().safeParse(id).success ? await verifyPublicCredential(id) : null;

  if (!result) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-6 text-zinc-200">
        <div className="max-w-md rounded-3xl border border-zinc-800 bg-zinc-900 p-6 text-center">
          <h1 className="text-lg font-bold text-white">Credential not found</h1>
          <Link href="/" className="mt-4 inline-block text-xs text-emerald-300 underline">Back to Velox Connect</Link>
        </div>
      </main>
    );
  }

  const { cred, cryptoValid } = result;
  const holder = (Array.isArray(cred.tenants) ? cred.tenants[0] : cred.tenants) as { full_name?: string; business_name?: string; slug?: string } | null;
  const ok = cred.status === 'verified' && cryptoValid;

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-4 text-zinc-100">
      <div className={`w-full max-w-lg rounded-3xl border p-6 shadow-2xl space-y-4 ${ok ? 'border-emerald-500/40 bg-zinc-900/90' : 'border-red-500/40 bg-zinc-900/90'}`}>
        <div className="flex items-center gap-3">
          {ok ? <ShieldCheck className="h-9 w-9 text-emerald-400" /> : <ShieldX className="h-9 w-9 text-red-400" />}
          <div>
            <p className={`text-[10px] font-bold uppercase tracking-wider ${ok ? 'text-emerald-300' : 'text-red-300'}`}>
              {ok ? 'Cryptographically Verified · Ed25519' : 'Signature Pending / Invalid'}
            </p>
            <h1 className="text-xl font-extrabold text-white">{cred.title as string}</h1>
          </div>
        </div>
        <dl className="grid gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/75 p-4 text-xs">
          <div><dt className="text-zinc-500">Issued By</dt><dd className="font-semibold text-white">{cred.issuer as string}</dd></div>
          <div><dt className="text-zinc-500">Holder</dt><dd className="font-semibold text-white">{holder?.full_name ?? 'Member'} {holder?.business_name ? `(${holder.business_name})` : ''}</dd></div>
          {cred.credential_code ? <div><dt className="text-zinc-500">Credential ID</dt><dd className="font-mono text-zinc-200">{cred.credential_code as string}</dd></div> : null}
          {cred.signer_key_id ? <div><dt className="text-zinc-500">Signer Key ID</dt><dd className="font-mono text-emerald-300">{cred.signer_key_id as string}</dd></div> : null}
        </dl>
        {holder?.slug ? (
          <Link href={`/c/${holder.slug}`} className="inline-block text-xs font-semibold text-cyan-300 underline">
            View holder&apos;s Velox card →
          </Link>
        ) : null}
      </div>
    </main>
  );
}

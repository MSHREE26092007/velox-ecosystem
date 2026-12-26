import Link from 'next/link';
import { SecureDocGate } from '@/components/site/SecureDocGate';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Secure Document | Velox Connect', robots: { index: false } };

export default async function SecureDocPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { data: doc } = await getControlPlaneAdmin()
    .from('secure_documents')
    .select('title, passcode_hash, revoked_at, expires_at')
    .eq('token', token)
    .maybeSingle();

  const expired = doc?.expires_at && new Date(doc.expires_at as string).getTime() < Date.now();
  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-4 text-zinc-100">
      {!doc || doc.revoked_at || expired ? (
        <div className="max-w-md rounded-3xl border border-zinc-800 bg-zinc-900 p-6 text-center">
          <h1 className="text-lg font-bold text-white">{expired ? 'Link expired' : 'Document unavailable'}</h1>
          <Link href="/" className="mt-4 inline-block text-xs text-emerald-300 underline">Back to Velox Connect</Link>
        </div>
      ) : (
        <SecureDocGate token={token} title={doc.title as string} requiresPasscode={Boolean(doc.passcode_hash)} />
      )}
    </main>
  );
}

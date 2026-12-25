'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { AuthShell } from '@/components/ui/AuthShell';

// Shown when a page fails to render. The reference lets the Velox team find the error in the logs.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const pathname = usePathname();
  const workspace = pathname === '/dashboard' || pathname === '/onboarding';
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <AuthShell
      title={workspace ? 'Could not open your workspace' : 'Something went wrong'}
      subtitle={
        <>
          Please try again. If it keeps happening,{' '}
          <Link href="/contact" className="text-emerald-300 underline">contact the Velox team</Link>
          {error.digest ? ' with the reference below' : ''}.
        </>
      }
      footer={error.digest ? <span className="font-mono">Reference: {error.digest}</span> : undefined}
    >
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          // reset() alone reuses a failed Server Component response.
          onClick={error.digest || workspace ? () => window.location.reload() : reset}
          className="inline-flex flex-1 items-center justify-center rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400"
        >
          Try again
        </button>
        <Link
          href="/"
          className="inline-flex flex-1 items-center justify-center rounded-xl border border-zinc-700 px-4 py-3 text-sm font-semibold text-zinc-100 hover:border-zinc-500"
        >
          Go to home
        </Link>
      </div>
      {workspace && (
        <div className="mt-5 space-y-2 text-sm text-zinc-300">
          <p>Already have a card? Open its tools directly.</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2 font-semibold text-emerald-300">
            <Link href="/activate">Activate with a code</Link>
            <Link href="/admin/encode">Encode a blank card</Link>
          </div>
        </div>
      )}
    </AuthShell>
  );
}

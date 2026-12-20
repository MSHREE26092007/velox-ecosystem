import Link from 'next/link';
import { AuthShell } from '@/components/ui/AuthShell';

export const metadata = { title: 'Page not found | Velox Connect' };

export default function NotFound() {
  return (
    <AuthShell
      title="We couldn’t find that page"
      subtitle="The link may be mistyped, or the card it points to is no longer active."
    >
      <div className="flex flex-col gap-3 sm:flex-row">
        <Link
          href="/"
          className="inline-flex flex-1 items-center justify-center rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400"
        >
          Go to home
        </Link>
        <Link
          href="/directory"
          className="inline-flex flex-1 items-center justify-center rounded-xl border border-zinc-700 px-4 py-3 text-sm font-semibold text-zinc-100 hover:border-zinc-500"
        >
          Browse founders
        </Link>
      </div>
    </AuthShell>
  );
}

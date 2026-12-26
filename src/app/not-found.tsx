import Link from 'next/link';
import { AuthShell } from '@/components/ui/AuthShell';

export const metadata = { title: 'Page not found | Velox Connect' };

export default function NotFound() {
  return (
    <AuthShell
      title="We couldn’t find that page"
      subtitle="This site is dedicated exclusively to submitting your Velox Connect NFC card request."
    >
      <Link
        href="/"
        className="inline-flex w-full items-center justify-center rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400"
      >
        Submit card details
      </Link>
    </AuthShell>
  );
}

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Nfc } from 'lucide-react';
import { BackButton } from '@/components/site/BackButton';

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  back = '/',
  wide = false,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Where the Back button goes when there is no earlier page of the site to return to. */
  back?: string;
  /** More room, for a long form. */
  wide?: boolean;
}) {
  return (
    <main className="relative flex min-h-screen items-center justify-center bg-zinc-950 px-4 py-16">
      <div className="absolute left-4 top-4 sm:left-6 sm:top-6">
        <BackButton href={back} />
      </div>
      <div className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
        <Link href="/" className="mx-auto flex w-fit items-center gap-2 text-sm font-bold text-white">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <Nfc className="h-5 w-5" />
          </span>
          Velox Connect
        </Link>
        <div className="mt-6 rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-6 shadow-2xl shadow-black/40 sm:p-7">
          <h1 className="text-xl font-extrabold tracking-tight text-white">{title}</h1>
          {subtitle ? <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{subtitle}</p> : null}
          <div className="mt-6">{children}</div>
        </div>
        {footer ? <div className="mt-5 text-center text-xs text-zinc-500">{footer}</div> : null}
      </div>
    </main>
  );
}

export function PlatformSetupNotice({ missing }: { missing: string[] }) {
  return (
    <AuthShell
      title="Platform setup needed"
      subtitle="Velox Connect needs its central Supabase project before anyone can sign up."
    >
      <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-100">
        <p className="font-bold text-amber-300">Missing settings</p>
        <ul className="mt-2 space-y-1 font-mono text-[11px] text-white">
          {missing.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
        <p className="mt-3 text-amber-200/80">
          Add them to <code className="text-white">.env.local</code> (or your hosting settings). See{' '}
          <code className="text-white">docs/PLATFORM_SETUP.md</code>.
        </p>
      </div>
    </AuthShell>
  );
}

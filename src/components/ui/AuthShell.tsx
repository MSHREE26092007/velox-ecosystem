import Link from 'next/link';
import type { ReactNode } from 'react';
import { Nfc } from 'lucide-react';

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-zinc-950 px-4 py-10 text-zinc-100 sm:py-16">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-flex items-center gap-2 text-lg font-extrabold tracking-tight text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
              <Nfc className="h-5 w-5" />
            </span>
            Velox Connect
          </Link>
          <h1 className="mt-5 text-2xl font-bold text-white">{title}</h1>
          {subtitle ? <p className="mt-2 text-sm text-zinc-400">{subtitle}</p> : null}
        </div>
        <div className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-6 shadow-2xl">{children}</div>
        {footer ? <p className="text-center text-xs text-zinc-400">{footer}</p> : null}
      </div>
    </div>
  );
}

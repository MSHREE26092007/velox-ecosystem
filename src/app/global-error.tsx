'use client';

import './globals.css';

// Last-resort screen for errors in the root layout itself; it must render its own <html> and <body>.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en" className="dark">
      <body className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 text-zinc-100 antialiased">
        <div className="w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-900/70 p-6 text-center">
          <h1 className="text-xl font-extrabold text-white">Velox Connect is having trouble</h1>
          <p className="mt-2 text-sm text-zinc-400">Please try again in a moment.</p>
          {error.digest ? <p className="mt-2 font-mono text-xs text-zinc-500">Reference: {error.digest}</p> : null}
          <button
            type="button"
            onClick={reset}
            className="mt-5 inline-flex rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}

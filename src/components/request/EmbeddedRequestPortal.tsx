'use client';

import { useEffect, useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';

export function EmbeddedRequestPortal({ portalUrl }: { portalUrl: string }) {
  const cleanUrl = portalUrl.replace(/\/+$/, '');
  const embedSrc = `${cleanUrl}?embed=1`;
  const [height, setHeight] = useState(1480);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let expectedOrigin: string;
    try {
      expectedOrigin = new URL(cleanUrl).origin;
    } catch {
      return;
    }

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== expectedOrigin) return;
      const data = event.data as { type?: unknown; height?: unknown } | null;
      if (!data || data.type !== 'velox-request-height') return;
      const next = Number(data.height);
      if (Number.isFinite(next) && next >= 320 && next <= 6000) {
        setHeight(Math.ceil(next));
        setLoaded(true);
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [cleanUrl]);

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-3xl border border-zinc-800/80 bg-zinc-950/90 shadow-2xl">
        {!loaded ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
            Loading Velox Card Request Portal…
          </div>
        ) : null}
        <iframe
          src={embedSrc}
          title="Velox Connect Card Request Form"
          onLoad={() => setLoaded(true)}
          style={{ height: `${height}px` }}
          className="w-full border-0 bg-zinc-950 transition-[height] duration-200"
          allow="clipboard-write"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-zinc-500">
        <span>Powered securely by the separate Velox Card Request Portal.</span>
        <a
          href={cleanUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-cyan-300 hover:text-cyan-200"
        >
          Open standalone form
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}

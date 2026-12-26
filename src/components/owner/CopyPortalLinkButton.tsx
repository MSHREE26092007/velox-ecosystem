'use client';

import { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';

export function CopyPortalLinkButton({
  url,
  label = 'Customer form link',
  compact = false,
}: {
  url: string;
  label?: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt('Copy the customer request portal URL:', url);
    }
  };

  return (
    <div className="inline-flex items-center overflow-hidden rounded-xl border border-cyan-500/35 bg-cyan-500/10">
      <button
        type="button"
        onClick={handleCopy}
        className={`inline-flex items-center gap-1.5 font-semibold text-cyan-200 transition hover:bg-cyan-500/20 ${
          compact ? 'px-2.5 py-2 text-xs' : 'px-3.5 py-2 text-xs'
        }`}
        title={`Copy ${url}`}
      >
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? 'Link copied!' : label}
      </button>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="border-l border-cyan-500/30 px-2.5 py-2 text-cyan-200 transition hover:bg-cyan-500/20"
        aria-label="Open customer request form"
        title="Open customer request form in new tab"
      >
        <ExternalLink className="h-3.5 w-3.5" />
      </a>
    </div>
  );
}

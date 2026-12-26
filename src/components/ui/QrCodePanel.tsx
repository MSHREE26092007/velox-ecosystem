'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, FileCode2 } from 'lucide-react';

interface QrCodePanelProps {
  value: string;
  filenamePrefix?: string;
  size?: number;
  showDownloads?: boolean;
  caption?: string;
}

export function QrCodePanel({
  value,
  filenamePrefix = 'velox-qr',
  size = 240,
  showDownloads = true,
  caption,
}: QrCodePanelProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [pngDataUrl, setPngDataUrl] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function renderCodes() {
      if (!value.trim()) {
        setSvgMarkup('');
        setPngDataUrl('');
        return;
      }

      try {
        const [svg, png] = await Promise.all([
          QRCode.toString(value, {
            type: 'svg',
            width: 1024,
            margin: 2,
            errorCorrectionLevel: 'H',
            color: {
              dark: '#09090B',
              light: '#FFFFFF',
            },
          }),
          QRCode.toDataURL(value, {
            width: 1200,
            margin: 2,
            errorCorrectionLevel: 'H',
            color: {
              dark: '#09090B',
              light: '#FFFFFF',
            },
          }),
        ]);

        if (active) {
          setSvgMarkup(svg);
          setPngDataUrl(png);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to generate QR code.');
        }
      }
    }

    renderCodes();
    return () => {
      active = false;
    };
  }, [value]);

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filenamePrefix}.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = () => {
    if (!pngDataUrl) return;
    const link = document.createElement('a');
    link.href = pngDataUrl;
    link.download = `${filenamePrefix}-1200px.png`;
    link.click();
  };

  if (error) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300">
        {error}
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div
        className="aspect-square w-full overflow-hidden rounded-3xl border-2 border-white/90 bg-white p-3.5 shadow-2xl"
        style={{ maxWidth: size }}
      >
        {pngDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={pngDataUrl}
            alt={`QR code for ${value}`}
            className="h-full w-full object-contain"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-zinc-500">
            Generating QR...
          </div>
        )}
      </div>

      {caption && (
        <p className="max-w-xs break-all text-center font-mono text-xs text-zinc-400">{caption}</p>
      )}

      {showDownloads && pngDataUrl && svgMarkup && (
        <div className="flex w-full flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
          >
            <Download className="h-3.5 w-3.5" />
            Download 1200px PNG
          </button>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800/80 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-700"
          >
            <FileCode2 className="h-3.5 w-3.5" />
            Download Vector SVG
          </button>
        </div>
      )}
    </div>
  );
}

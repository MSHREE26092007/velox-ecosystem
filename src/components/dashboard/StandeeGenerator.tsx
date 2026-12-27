'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Nfc, Printer, QrCode, Smartphone } from 'lucide-react';
import { buildUpiUri } from '@/lib/validators/velox';

type StandeeTheme = 'gold' | 'emerald' | 'light';
type StandeeSize = 'a5' | 'a4';

const THEME_STYLES: Record<
  StandeeTheme,
  {
    label: string;
    bg: string;
    border: string;
    title: string;
    sub: string;
    accent: string;
    qrBox: string;
    canvasBg: string;
    canvasText: string;
    canvasSub: string;
    canvasAccent: string;
  }
> = {
  gold: {
    label: 'Black & Gold',
    bg: 'bg-zinc-950',
    border: 'border-amber-400/70',
    title: 'text-white',
    sub: 'text-amber-200',
    accent: 'text-amber-300',
    qrBox: 'bg-white',
    canvasBg: '#09090b',
    canvasText: '#ffffff',
    canvasSub: '#fde68a',
    canvasAccent: '#fbbf24',
  },
  emerald: {
    label: 'Emerald Dark',
    bg: 'bg-zinc-950',
    border: 'border-emerald-400/70',
    title: 'text-white',
    sub: 'text-emerald-300',
    accent: 'text-emerald-400',
    qrBox: 'bg-white',
    canvasBg: '#09090b',
    canvasText: '#ffffff',
    canvasSub: '#6ee7b7',
    canvasAccent: '#10b981',
  },
  light: {
    label: 'Clean Print (White)',
    bg: 'bg-white',
    border: 'border-zinc-900',
    title: 'text-zinc-950',
    sub: 'text-zinc-700',
    accent: 'text-emerald-700',
    qrBox: 'bg-white border border-zinc-200',
    canvasBg: '#ffffff',
    canvasText: '#09090b',
    canvasSub: '#3f3f46',
    canvasAccent: '#047857',
  },
};

export function StandeeGenerator({
  slug,
  fullName,
  businessName,
  jobTitle,
  phone,
  websiteUrl,
  upiId,
  cardUrl,
}: {
  slug: string;
  fullName: string;
  businessName: string | null;
  jobTitle: string | null;
  phone: string | null;
  websiteUrl: string | null;
  upiId: string | null;
  cardUrl: string;
}) {
  const [theme, setTheme] = useState<StandeeTheme>('gold');
  const [size, setSize] = useState<StandeeSize>('a5');
  const [showUpi, setShowUpi] = useState(Boolean(upiId));
  const [tagline, setTagline] = useState('Tap or Scan to Save My Contact & Connect');
  const [cardQr, setCardQr] = useState<string>('');
  const [upiQr, setUpiQr] = useState<string>('');

  const t = THEME_STYLES[theme];

  useEffect(() => {
    QRCode.toDataURL(cardUrl, {
      errorCorrectionLevel: 'H',
      width: 600,
      margin: 2,
      color: { dark: '#09090b', light: '#ffffff' },
    })
      .then(setCardQr)
      .catch(() => undefined);

    if (upiId) {
      const uri = buildUpiUri({ upiId, payeeName: businessName || fullName });
      QRCode.toDataURL(uri, {
        errorCorrectionLevel: 'H',
        width: 500,
        margin: 2,
        color: { dark: '#09090b', light: '#ffffff' },
      })
        .then(setUpiQr)
        .catch(() => undefined);
    }
  }, [cardUrl, upiId, businessName, fullName]);

  const downloadPng = async () => {
    if (!cardQr) return;
    const width = 1240;
    const height = 1754; // Crisp A5/A4 150-300dpi aspect ratio
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = t.canvasBg;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = t.canvasAccent;
    ctx.lineWidth = 18;
    ctx.strokeRect(48, 48, width - 96, height - 96);

    ctx.fillStyle = t.canvasAccent;
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VELOX CONNECT • NFC DIGITAL CARD', width / 2, 150);

    ctx.fillStyle = t.canvasText;
    ctx.font = 'bold 68px system-ui, -apple-system, sans-serif';
    ctx.fillText((businessName || fullName).slice(0, 28), width / 2, 260);

    ctx.fillStyle = t.canvasSub;
    ctx.font = '600 38px system-ui, -apple-system, sans-serif';
    const subLine = businessName ? [fullName, jobTitle].filter(Boolean).join(' · ') : jobTitle || '';
    ctx.fillText(subLine.slice(0, 42), width / 2, 325);

    ctx.fillStyle = t.canvasSub;
    ctx.font = '500 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(tagline.slice(0, 50), width / 2, 415);

    const loadImg = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });

    const cardImg = await loadImg(cardQr);
    const qrSize = showUpi && upiQr ? 440 : 620;
    const qrY = 480;

    if (showUpi && upiQr) {
      const upiImg = await loadImg(upiQr);
      // Left: Card QR
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(130, qrY, qrSize + 40, qrSize + 40);
      ctx.drawImage(cardImg, 150, qrY + 20, qrSize, qrSize);
      ctx.fillStyle = t.canvasText;
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillText('SCAN FOR CARD', 130 + (qrSize + 40) / 2, qrY + qrSize + 95);

      // Right: UPI QR
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(width - 130 - (qrSize + 40), qrY, qrSize + 40, qrSize + 40);
      ctx.drawImage(upiImg, width - 110 - qrSize, qrY + 20, qrSize, qrSize);
      ctx.fillStyle = t.canvasAccent;
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillText('PAY VIA UPI', width - 130 - (qrSize + 40) / 2, qrY + qrSize + 95);
      ctx.fillStyle = t.canvasSub;
      ctx.font = '26px monospace';
      ctx.fillText(upiId ?? '', width - 130 - (qrSize + 40) / 2, qrY + qrSize + 140);
    } else {
      const x = (width - (qrSize + 48)) / 2;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, qrY, qrSize + 48, qrSize + 48);
      ctx.drawImage(cardImg, x + 24, qrY + 24, qrSize, qrSize);
      ctx.fillStyle = t.canvasAccent;
      ctx.font = 'bold 36px system-ui, sans-serif';
      ctx.fillText('POINT PHONE CAMERA HERE', width / 2, qrY + qrSize + 115);
    }

    ctx.fillStyle = t.canvasSub;
    ctx.font = '30px monospace';
    ctx.fillText(cardUrl.replace('https://', ''), width / 2, height - 210);

    const footer = [phone, websiteUrl?.replace(/^https?:\/\//, '')].filter(Boolean).join('   •   ');
    ctx.fillStyle = t.canvasText;
    ctx.font = '600 32px system-ui, sans-serif';
    ctx.fillText(footer.slice(0, 56), width / 2, height - 140);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `velox-standee-${slug}.png`;
    a.click();
  };

  return (
    <div className="space-y-6">
      {/* Controls (hidden on print) */}
      <div className="print:hidden space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900/80 p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-extrabold text-white">Print-Ready QR Standee Studio</h1>
            <p className="text-xs text-zinc-400">
              Put this standee on reception desks, retail counters, or expo booths. Save as PDF or download crisp PNG.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadPng}
              disabled={!cardQr}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
            >
              <Download className="h-4 w-4" /> Download PNG
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-zinc-950 hover:bg-emerald-400"
            >
              <Printer className="h-4 w-4" /> Print / Save PDF
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-zinc-400">Theme</label>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(THEME_STYLES) as StandeeTheme[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTheme(key)}
                  className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold ${
                    theme === key
                      ? 'border-amber-400 bg-amber-400 text-zinc-950'
                      : 'border-zinc-700 bg-zinc-950 text-zinc-300'
                  }`}
                >
                  {THEME_STYLES[key].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-zinc-400">Paper Size</label>
            <div className="flex gap-1.5">
              {(['a5', 'a4'] as StandeeSize[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSize(s)}
                  className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold uppercase ${
                    size === s
                      ? 'border-emerald-400 bg-emerald-500 text-zinc-950'
                      : 'border-zinc-700 bg-zinc-950 text-zinc-300'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-zinc-400">Tagline</label>
            <input
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              maxLength={60}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white outline-none focus:border-amber-400"
            />
          </div>
        </div>

        {upiId ? (
          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={showUpi}
              onChange={(e) => setShowUpi(e.target.checked)}
              className="h-4 w-4 rounded accent-amber-400"
            />
            Include UPI Payment QR (<code className="text-amber-300">{upiId}</code>) side-by-side
          </label>
        ) : null}
      </div>

      {/* Live Printable Standee Preview */}
      <div className="flex justify-center">
        <div
          className={`print:m-0 print:w-full print:max-w-none print:rounded-none print:border-[6px] print:shadow-none flex flex-col items-center justify-between rounded-[2rem] border-4 p-8 text-center shadow-2xl ${t.bg} ${t.border} ${
            size === 'a5' ? 'w-full max-w-[460px] min-h-[640px]' : 'w-full max-w-[600px] min-h-[820px]'
          }`}
        >
          <div className="space-y-2">
            <p className={`inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.2em] ${t.accent}`}>
              <Nfc className="h-4 w-4" /> Velox Connect
            </p>
            <h2 className={`text-3xl font-black tracking-tight sm:text-4xl ${t.title}`}>
              {businessName || fullName}
            </h2>
            <p className={`text-sm font-semibold ${t.sub}`}>
              {businessName ? [fullName, jobTitle].filter(Boolean).join(' · ') : jobTitle || 'Founder & Digital Card'}
            </p>
            <p className={`pt-2 text-sm font-medium ${t.sub}`}>{tagline}</p>
          </div>

          <div className={`my-6 grid w-full gap-4 ${showUpi && upiQr ? 'grid-cols-2' : 'grid-cols-1 place-items-center'}`}>
            <div className="flex flex-col items-center gap-2">
              <div className={`rounded-2xl p-3 shadow-lg ${t.qrBox}`}>
                {cardQr ? (
                  <img src={cardQr} alt="Card QR code" className={showUpi && upiQr ? 'h-40 w-40' : 'h-56 w-56'} />
                ) : (
                  <div className="flex h-48 w-48 items-center justify-center text-zinc-400">
                    <QrCode className="h-10 w-10" />
                  </div>
                )}
              </div>
              <p className={`inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider ${t.title}`}>
                <Smartphone className="h-3.5 w-3.5" /> Save Contact
              </p>
            </div>

            {showUpi && upiQr ? (
              <div className="flex flex-col items-center gap-2">
                <div className={`rounded-2xl p-3 shadow-lg ${t.qrBox}`}>
                  <img src={upiQr} alt="UPI Payment QR code" className="h-40 w-40" />
                </div>
                <p className={`text-xs font-extrabold uppercase tracking-wider ${t.accent}`}>Pay via UPI</p>
                <p className={`break-all font-mono text-[10px] ${t.sub}`}>{upiId}</p>
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5 border-t border-zinc-800/40 pt-4 w-full">
            <p className={`break-all font-mono text-xs ${t.sub}`}>{cardUrl.replace('https://', '')}</p>
            <p className={`text-xs font-semibold ${t.title}`}>
              {[phone, websiteUrl?.replace(/^https?:\/\//, '')].filter(Boolean).join(' • ')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

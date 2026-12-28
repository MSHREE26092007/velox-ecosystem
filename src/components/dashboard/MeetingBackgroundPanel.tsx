'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Monitor,
  RotateCcw,
  UserRound,
} from 'lucide-react';
import {
  BG_HEIGHT,
  BG_WIDTH,
  MEETING_BG_DESIGNS,
  buildMeetingBgFilename,
  type MeetingBgCorner,
  type MeetingBgDesignId,
} from '@/lib/meeting-background';
import { renderMeetingBackground } from '@/lib/meeting-background-render';

interface MeetingBackgroundPanelProps {
  slug: string;
  cardUrl: string;
  qrUrl: string;
  defaults: {
    fullName: string;
    role: string;
    business: string;
  };
}

export function MeetingBackgroundPanel({
  slug,
  cardUrl,
  qrUrl,
  defaults,
}: MeetingBackgroundPanelProps) {
  const [fullName, setFullName] = useState(defaults.fullName);
  const [role, setRole] = useState(defaults.role);
  const [business, setBusiness] = useState(defaults.business);

  const [showRole, setShowRole] = useState(true);
  const [showBusiness, setShowBusiness] = useState(true);
  const [showCardUrl, setShowCardUrl] = useState(true);

  const [design, setDesign] = useState<MeetingBgDesignId>('obsidian-gold');
  const [corner, setCorner] = useState<MeetingBgCorner>('top-right');
  const [showGuide, setShowGuide] = useState(false);

  const [rendering, setRendering] = useState(true);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let active = true;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    setRendering(true);
    setRenderError(null);

    renderMeetingBackground(canvas, {
      fullName,
      role,
      business,
      cardUrl,
      qrValue: qrUrl,
      design,
      corner,
      showRole,
      showBusiness,
      showCardUrl,
    })
      .then(() => {
        if (active) setRendering(false);
      })
      .catch((err) => {
        if (active) {
          setRendering(false);
          setRenderError(err instanceof Error ? err.message : 'Could not render background.');
        }
      });

    return () => {
      active = false;
    };
  }, [fullName, role, business, cardUrl, qrUrl, design, corner, showRole, showBusiness, showCardUrl]);

  const handleReset = () => {
    setFullName(defaults.fullName);
    setRole(defaults.role);
    setBusiness(defaults.business);
    setShowRole(true);
    setShowBusiness(true);
    setShowCardUrl(true);
    setDesign('obsidian-gold');
    setCorner('top-right');
    setRenderError(null);
  };

  const handleDownload = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setRenderError(null);

    const filename = buildMeetingBgFilename(slug, design);
    try {
      await renderMeetingBackground(canvas, {
        fullName,
        role,
        business,
        cardUrl,
        qrValue: qrUrl,
        design,
        corner,
        showRole,
        showBusiness,
        showCardUrl,
      });

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      const href = blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = href;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (blob) {
        window.setTimeout(() => URL.revokeObjectURL(href), 2000);
      }

      setDownloaded(true);
      window.setTimeout(() => setDownloaded(false), 2600);
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : 'Could not export PNG.');
    }
  };

  const handleCopyCardUrl = async () => {
    try {
      await navigator.clipboard.writeText(cardUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // No-op.
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              <Monitor className="h-3.5 w-3.5" />
              Virtual Meeting Background
            </div>
            <h2 className="mt-1 text-lg font-bold text-white sm:text-xl">
              Full HD 1920×1080 backdrop with your card QR
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-zinc-400">
              Built for Zoom, Google Meet, and Microsoft Teams. Your scannable QR code sits in a top corner and your
              name, role, and business sit on the opposite side so your webcam stays unobstructed. QR scans count in
              Card activity.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950/70 px-3 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to profile
          </button>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Controls */}
          <div className="min-w-0 space-y-5 lg:col-span-4">
            <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">Overlay Details</h3>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-400">Full name</span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  maxLength={64}
                  placeholder="Your name"
                  className="w-full rounded-xl border border-zinc-700/80 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
              </label>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-400">Role / Title</span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-400">
                    <input
                      type="checkbox"
                      checked={showRole}
                      onChange={(e) => setShowRole(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    Show
                  </label>
                </div>
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  maxLength={64}
                  disabled={!showRole}
                  placeholder="Founder & CEO"
                  className="w-full rounded-xl border border-zinc-700/80 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none disabled:opacity-45"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-400">Business / Company</span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-400">
                    <input
                      type="checkbox"
                      checked={showBusiness}
                      onChange={(e) => setShowBusiness(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    Show
                  </label>
                </div>
                <input
                  type="text"
                  value={business}
                  onChange={(e) => setBusiness(e.target.value)}
                  maxLength={64}
                  disabled={!showBusiness}
                  placeholder="Company name"
                  className="w-full rounded-xl border border-zinc-700/80 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none disabled:opacity-45"
                />
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 pt-1 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  checked={showCardUrl}
                  onChange={(e) => setShowCardUrl(e.target.checked)}
                  className="accent-emerald-500"
                />
                Show card URL beneath business
              </label>
            </div>

            <div className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">Design (3 styles)</h3>
                <div className="mt-2.5 space-y-2">
                  {MEETING_BG_DESIGNS.map((item) => {
                    const active = design === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setDesign(item.id)}
                        className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                          active
                            ? 'border-emerald-500 bg-emerald-500/10 text-white'
                            : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        <span className={`h-3.5 w-3.5 shrink-0 rounded-full border border-zinc-600 ${item.swatch}`} />
                        <span className="min-w-0">
                          <span className="block text-xs font-bold">{item.label}</span>
                          <span className="block text-[11px] text-zinc-400">{item.desc}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">QR Corner</h3>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'top-left', label: 'Top left' },
                      { id: 'top-right', label: 'Top right' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCorner(opt.id)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        corner === opt.id
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 16:9 Live Preview & Export */}
          <div className="min-w-0 space-y-4 lg:col-span-8">
            <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-300">Live Preview</span>
                  <span className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                    {BG_WIDTH} × {BG_HEIGHT} PNG
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    showGuide
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-white'
                  }`}
                >
                  <UserRound className="h-3 w-3" />
                  {showGuide ? 'Hide webcam guide' : 'Show webcam guide'}
                </button>
              </div>

              <div className="relative w-full overflow-hidden bg-zinc-950">
                <canvas
                  ref={canvasRef}
                  width={BG_WIDTH}
                  height={BG_HEIGHT}
                  aria-label={`Meeting background preview, ${BG_WIDTH} by ${BG_HEIGHT} pixels`}
                  className="block aspect-video h-auto w-full"
                />

                {showGuide ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end"
                  >
                    <svg
                      viewBox="0 0 1920 1080"
                      className="h-full w-full"
                      preserveAspectRatio="xMidYMid slice"
                    >
                      <path
                        d="M960 390c78 0 140 66 140 150s-62 152-140 152-140-68-140-152 62-150 140-150zm0 326c164 0 302 106 322 254l16 110H622l16-110c20-148 158-254 322-254z"
                        fill="rgba(16, 185, 129, 0.14)"
                        stroke="rgba(52, 211, 153, 0.7)"
                        strokeWidth="6"
                        strokeDasharray="16 12"
                      />
                    </svg>
                    <span className="absolute bottom-3 rounded-full border border-emerald-500/50 bg-zinc-950/85 px-3 py-1 text-[10px] font-semibold text-emerald-300">
                      Guide only — not included in downloaded PNG
                    </span>
                  </div>
                ) : null}
              </div>
            </div>

            {renderError ? (
              <p role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                {renderError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownload}
                disabled={rendering}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-60"
              >
                {downloaded ? <Check className="h-4 w-4" /> : <Download className="h-4 w-4" />}
                {downloaded ? 'Downloaded 1920×1080 PNG' : 'Download PNG (1920×1080)'}
              </button>

              <button
                type="button"
                onClick={handleCopyCardUrl}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
              >
                {copiedUrl ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                {copiedUrl ? 'Card link copied' : 'Copy card link'}
              </button>
            </div>

            <p className="rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 py-2.5 text-[11px] leading-relaxed text-zinc-400">
              <strong className="text-zinc-200">Mirror-view tip:</strong> If your own Zoom or Google Meet self-view
              looks flipped, other participants still see the crisp, readable orientation shown above. You can also
              disable &ldquo;Mirror my video&rdquo; in your video settings to check it straight on.
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <article className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5">
          <h3 className="text-sm font-bold text-white">Zoom</h3>
          <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-zinc-300">
            <li>Open <strong className="text-white">Settings → Background &amp; Effects</strong>.</li>
            <li>Click <strong className="text-white">+ → Add Image</strong> and pick the downloaded PNG.</li>
            <li>Select it to apply — uncheck &ldquo;Blur&rdquo; if active.</li>
          </ol>
        </article>
        <article className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5">
          <h3 className="text-sm font-bold text-white">Google Meet</h3>
          <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-zinc-300">
            <li>Click <strong className="text-white">⋮ → Apply visual effects</strong> before or during a call.</li>
            <li>Under <strong className="text-white">Backgrounds</strong>, click <strong className="text-white">+ Upload a background image</strong>.</li>
            <li>Choose the PNG and check your framing.</li>
          </ol>
        </article>
        <article className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5">
          <h3 className="text-sm font-bold text-white">Microsoft Teams</h3>
          <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-zinc-300">
            <li>In a meeting, open <strong className="text-white">More → Video effects and settings</strong>.</li>
            <li>Click <strong className="text-white">Add new</strong> and upload the 1920×1080 PNG.</li>
            <li>Select the preview tile and click <strong className="text-white">Apply</strong>.</li>
          </ol>
        </article>
      </section>
    </div>
  );
}

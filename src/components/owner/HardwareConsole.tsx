'use client';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Code2, Cpu, Download, Loader2, MapPin, ShieldAlert, Sparkles } from 'lucide-react';
import { saveHardwareProfileAction } from '@/app/owner/hardware/actions';
import { buildCBitmapHeader, EINK_SPECS, LED_PATTERNS, packEinkPlanes, type EinkModel, type LedPattern } from '@/lib/hardware/eink';

type TenantItem = {
  id: string;
  full_name: string;
  slug: string;
  company_name?: string | null;
  role_title?: string | null;
  phone?: string | null;
  card_code?: string | null;
};

type HardwareRow = {
  tenant_id: string;
  card_code: string | null;
  single_tap_url: string | null;
  double_tap_url: string | null;
  long_press_url: string | null;
  led_pattern: LedPattern;
  led_color: string;
  eink_model: EinkModel;
  is_lost: boolean;
  lost_message: string | null;
  lost_reward_note: string | null;
  lost_contact_hint: string | null;
  lost_last_lat: number | null;
  lost_last_lng: number | null;
  lost_last_seen_at: string | null;
};

type LostReportRow = {
  id: string;
  card_code: string;
  tenant_id: string | null;
  finder_name: string;
  finder_phone: string | null;
  message: string | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
};

export function HardwareConsole({
  tenants,
  profiles,
  reports,
  siteOrigin,
}: {
  tenants: TenantItem[];
  profiles: HardwareRow[];
  reports: LostReportRow[];
  siteOrigin: string;
}) {
  const [selectedId, setSelectedId] = useState(tenants[0]?.id ?? '');
  const selectedTenant = tenants.find((t) => t.id === selectedId) ?? tenants[0];
  const existing = profiles.find((p) => p.tenant_id === selectedId);

  const [cardCode, setCardCode] = useState(existing?.card_code ?? selectedTenant?.card_code ?? '');
  const [singleTapUrl, setSingleTapUrl] = useState(existing?.single_tap_url ?? '');
  const [doubleTapUrl, setDoubleTapUrl] = useState(existing?.double_tap_url ?? '');
  const [longPressUrl, setLongPressUrl] = useState(existing?.long_press_url ?? '');
  const [ledPattern, setLedPattern] = useState<LedPattern>(existing?.led_pattern ?? 'emerald_pulse');
  const [ledColor, setLedColor] = useState(existing?.led_color ?? '#10b981');
  const [einkModel, setEinkModel] = useState<EinkModel>(existing?.eink_model ?? '296x128_bwr');
  const [isLost, setIsLost] = useState(Boolean(existing?.is_lost));
  const [lostMessage, setLostMessage] = useState(existing?.lost_message ?? '');
  const [lostRewardNote, setLostRewardNote] = useState(existing?.lost_reward_note ?? '');
  const [lostContactHint, setLostContactHint] = useState(existing?.lost_contact_hint ?? '');

  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const packedRef = useRef<{ bwBytes: Uint8Array; redBytes: Uint8Array } | null>(null);

  useEffect(() => {
    const t = tenants.find((item) => item.id === selectedId);
    const p = profiles.find((item) => item.tenant_id === selectedId);
    setCardCode(p?.card_code ?? t?.card_code ?? '');
    setSingleTapUrl(p?.single_tap_url ?? '');
    setDoubleTapUrl(p?.double_tap_url ?? '');
    setLongPressUrl(p?.long_press_url ?? '');
    setLedPattern(p?.led_pattern ?? 'emerald_pulse');
    setLedColor(p?.led_color ?? '#10b981');
    setEinkModel(p?.eink_model ?? '296x128_bwr');
    setIsLost(Boolean(p?.is_lost));
    setLostMessage(p?.lost_message ?? '');
    setLostRewardNote(p?.lost_reward_note ?? '');
    setLostContactHint(p?.lost_contact_hint ?? '');
    setStatus(null);
  }, [selectedId, profiles, tenants]);

  // Render real dithered E-ink bitmap with QR code whenever model or member changes.
  useEffect(() => {
    if (!selectedTenant || !canvasRef.current) return;
    const spec = EINK_SPECS[einkModel];
    const canvas = canvasRef.current;
    canvas.width = spec.width;
    canvas.height = spec.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    const draw = async () => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, spec.width, spec.height);

      // Header bar (Red on 3-color panels, Black on B/W)
      ctx.fillStyle = spec.threeColor ? '#d2242a' : '#000000';
      const headerH = spec.height >= 300 ? 44 : 26;
      ctx.fillRect(0, 0, spec.width, headerH);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${spec.height >= 300 ? 20 : 12}px sans-serif`;
      ctx.fillText('VELOX CONNECT', 12, spec.height >= 300 ? 29 : 18);

      // Member identity
      const textX = 12;
      const qrSize = spec.height >= 300 ? 156 : 86;
      ctx.fillStyle = '#000000';
      ctx.font = `bold ${spec.height >= 300 ? 30 : 18}px sans-serif`;
      ctx.fillText(selectedTenant.full_name.slice(0, 22), textX, headerH + (spec.height >= 300 ? 48 : 28));

      ctx.font = `${spec.height >= 300 ? 18 : 11}px sans-serif`;
      if (selectedTenant.role_title) {
        ctx.fillText(selectedTenant.role_title.slice(0, 26), textX, headerH + (spec.height >= 300 ? 78 : 46));
      }
      if (selectedTenant.company_name) {
        ctx.fillStyle = spec.threeColor ? '#d2242a' : '#000000';
        ctx.font = `bold ${spec.height >= 300 ? 18 : 12}px sans-serif`;
        ctx.fillText(selectedTenant.company_name.slice(0, 26), textX, headerH + (spec.height >= 300 ? 108 : 64));
      }
      if (selectedTenant.phone) {
        ctx.fillStyle = '#000000';
        ctx.font = `${spec.height >= 300 ? 16 : 11}px monospace`;
        ctx.fillText(selectedTenant.phone, textX, spec.height - (spec.height >= 300 ? 26 : 14));
      }

      const qrTarget = cardCode ? `${siteOrigin}/t/${cardCode}` : `${siteOrigin}/c/${selectedTenant.slug}`;
      const qrDataUrl = await QRCode.toDataURL(qrTarget, { width: qrSize, margin: 1, color: { dark: '#000000', light: '#ffffff' } });
      if (cancelled) return;
      const img = new Image();
      img.onload = () => {
        if (cancelled) return;
        ctx.drawImage(img, spec.width - qrSize - 10, spec.height - qrSize - (spec.height >= 300 ? 20 : 8), qrSize, qrSize);
        const imgData = ctx.getImageData(0, 0, spec.width, spec.height);
        const packed = packEinkPlanes(imgData.data, spec.width, spec.height, spec.threeColor);
        packedRef.current = { bwBytes: packed.bwBytes, redBytes: packed.redBytes };
        ctx.putImageData(new ImageData(new Uint8ClampedArray(packed.previewRgba), spec.width, spec.height), 0, 0);
      };
      img.src = qrDataUrl;
    };
    void draw();
    return () => {
      cancelled = true;
    };
  }, [selectedTenant, einkModel, cardCode, siteOrigin]);

  const downloadPng = () => {
    if (!canvasRef.current || !selectedTenant) return;
    const a = document.createElement('a');
    a.href = canvasRef.current.toDataURL('image/png');
    a.download = `velox-eink-${selectedTenant.slug}-${einkModel}.png`;
    a.click();
  };

  const downloadCHeader = () => {
    if (!packedRef.current || !selectedTenant) return;
    const spec = EINK_SPECS[einkModel];
    const header = buildCBitmapHeader({
      symbolPrefix: `VELOX_${selectedTenant.slug}`,
      width: spec.width,
      height: spec.height,
      threeColor: spec.threeColor,
      bwBytes: packedRef.current.bwBytes,
      redBytes: packedRef.current.redBytes,
    });
    const blob = new Blob([header], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `velox_eink_${selectedTenant.slug}.h`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const save = async () => {
    if (!selectedTenant) return;
    setBusy(true);
    setStatus(null);
    const res = await saveHardwareProfileAction({
      tenantId: selectedTenant.id,
      cardCode: cardCode || undefined,
      singleTapUrl: singleTapUrl || undefined,
      doubleTapUrl: doubleTapUrl || undefined,
      longPressUrl: longPressUrl || undefined,
      ledPattern,
      ledColor,
      einkModel,
      isLost,
      lostMessage: lostMessage || undefined,
      lostRewardNote: lostRewardNote || undefined,
      lostContactHint: lostContactHint || undefined,
    });
    setBusy(false);
    setStatus(res.ok ? { kind: 'ok', text: 'Hardware profile saved to Supabase.' } : { kind: 'err', text: res.error || 'Save failed.' });
  };

  const memberReports = reports.filter((r) => r.tenant_id === selectedId || (cardCode && r.card_code === cardCode));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 rounded-3xl border border-zinc-800 bg-zinc-900/80 p-4">
        <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">Select Member</label>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="min-w-[220px] flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white"
        >
          {tenants.map((t) => (
            <option key={t.id} value={t.id}>
              {t.full_name} ({t.slug})
            </option>
          ))}
        </select>
        <input
          type="text"
          value={cardCode}
          onChange={(e) => setCardCode(e.target.value)}
          placeholder="Card code (optional)"
          className="w-44 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-xs text-white"
        />
      </div>

      {/* E-ink Studio */}
      <section className="rounded-3xl border border-emerald-500/25 bg-zinc-900/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              <Cpu className="h-3.5 w-3.5" />
              E-ink Display Studio
            </p>
            <h2 className="mt-1 text-lg font-bold text-white">Dithered NFC E-ink Bitmap &amp; C Header Generator</h2>
          </div>
          <select
            value={einkModel}
            onChange={(e) => setEinkModel(e.target.value as EinkModel)}
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
          >
            {(Object.keys(EINK_SPECS) as EinkModel[]).map((k) => (
              <option key={k} value={k}>
                {EINK_SPECS[k].label}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-4 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <div className="rounded-2xl border-4 border-zinc-700 bg-white p-2 shadow-xl">
            <canvas ref={canvasRef} className="block max-w-full" style={{ imageRendering: 'pixelated' }} />
          </div>
          <div className="space-y-2.5 text-xs text-zinc-400">
            <p>
              Generates Floyd-Steinberg 1-bit B/W (or 3-color Black/White/Red) pixel planes packed MSB-first for Waveshare and Good Display NFC E-ink cards.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={downloadPng}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 font-bold text-zinc-950 hover:bg-emerald-400"
              >
                <Download className="h-3.5 w-3.5" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={downloadCHeader}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 font-bold text-amber-200 hover:bg-amber-500/25"
              >
                <Code2 className="h-3.5 w-3.5" />
                Export C Header (.h)
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* LED + Programmable Buttons */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-5 space-y-3">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            LED Tap Indicator &amp; Programmable Buttons
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {LED_PATTERNS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setLedPattern(p.id)}
                className={`rounded-2xl border p-3 text-left text-xs ${ledPattern === p.id ? 'border-emerald-400 bg-emerald-500/15 text-white' : 'border-zinc-800 bg-zinc-950/60 text-zinc-400'}`}
              >
                <p className="font-bold">{p.label}</p>
                <p className="mt-0.5 text-[11px] opacity-80">{p.description}</p>
              </button>
            ))}
          </div>
          <label className="flex items-center gap-3 text-xs text-zinc-300">
            LED Color
            <input type="color" value={ledColor} onChange={(e) => setLedColor(e.target.value)} className="h-8 w-12 rounded border border-zinc-700 bg-transparent" />
            <span className="font-mono text-zinc-400">{ledColor}</span>
          </label>
          <input value={singleTapUrl} onChange={(e) => setSingleTapUrl(e.target.value)} placeholder="Single-tap override URL (optional)" className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
          <input value={doubleTapUrl} onChange={(e) => setDoubleTapUrl(e.target.value)} placeholder="Double-tap URL (default: UPI Pay mode)" className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
          <input value={longPressUrl} onChange={(e) => setLongPressUrl(e.target.value)} placeholder="Long-press URL (default: Digital Passport)" className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
          {cardCode ? (
            <p className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-[11px] text-emerald-300 break-all">
              Firmware JSON: {siteOrigin}/api/hardware/{cardCode}
            </p>
          ) : null}
        </div>

        {/* Lost Card Freeze & Recovery */}
        <div className="rounded-3xl border border-amber-500/30 bg-zinc-900/80 p-5 space-y-3">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            Lost-Card Freeze &amp; Recovery Tracking
          </p>
          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950/70 px-4 py-3 text-sm">
            <span className="font-semibold text-white">Freeze card as LOST</span>
            <input type="checkbox" checked={isLost} onChange={(e) => setIsLost(e.target.checked)} className="h-4 w-4 accent-amber-400" />
          </label>
          <textarea rows={2} value={lostMessage} onChange={(e) => setLostMessage(e.target.value)} placeholder="Message shown when someone taps this lost card" className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
          <input value={lostRewardNote} onChange={(e) => setLostRewardNote(e.target.value)} placeholder="Reward note (e.g. Coffee/reward if returned)" className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
          <input value={lostContactHint} onChange={(e) => setLostContactHint(e.target.value)} placeholder="Public safe return hint (e.g. Velox desk, T. Nagar)" className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white" />
          {existing?.lost_last_lat != null && existing?.lost_last_lng != null ? (
            <a
              href={`https://maps.google.com/?q=${existing.lost_last_lat},${existing.lost_last_lng}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 underline"
            >
              <MapPin className="h-3.5 w-3.5" />
              Last reported GPS ping ({existing.lost_last_lat.toFixed(4)}, {existing.lost_last_lng.toFixed(4)})
            </a>
          ) : null}
          {memberReports.length > 0 ? (
            <div className="space-y-1.5 pt-2">
              <p className="text-[11px] font-bold uppercase text-zinc-400">Finder Reports ({memberReports.length})</p>
              {memberReports.slice(0, 4).map((r) => (
                <div key={r.id} className="rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 text-xs">
                  <p className="font-semibold text-white">{r.finder_name} {r.finder_phone ? `· ${r.finder_phone}` : ''}</p>
                  {r.message ? <p className="text-zinc-400">{r.message}</p> : null}
                  {r.latitude != null && r.longitude != null ? (
                    <a href={`https://maps.google.com/?q=${r.latitude},${r.longitude}`} target="_blank" rel="noreferrer" className="text-[11px] text-emerald-300 underline">
                      Open GPS pin in Maps
                    </a>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy || !selectedTenant}
          onClick={save}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
          Save Hardware Profile
        </button>
        {status ? (
          <p className={`text-xs font-semibold ${status.kind === 'ok' ? 'text-emerald-300' : 'text-red-300'}`}>{status.text}</p>
        ) : null}
      </div>
    </div>
  );
}

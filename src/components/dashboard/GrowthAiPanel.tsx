'use client';

import { useState, useTransition } from 'react';
import {
  Bot,
  Check,
  Copy,
  Gift,
  Globe,
  Percent,
  ScanLine,
  Send,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  cancelFollowUpAction,
  createDiscountRuleAction,
  importVCardContactsAction,
  saveSmartProfileAction,
  scheduleFollowUpAction,
  toggleDiscountRuleAction,
} from '@/app/dashboard/growth-actions';
import { Notice } from '@/components/ui/form';
import { parseBusinessCardText, type ParsedCardFields } from '@/lib/contacts/card-ocr-parser';
import { PROFILE_TEMPLATES, type ProfileTemplateId, type SmartProfileRule } from '@/lib/profiles/templates';

interface GrowthProps {
  slug: string;
  siteOrigin: string;
  aiConfigured: boolean;
  gstConfigured: boolean;
  indiaMartConfigured: boolean;
  initial: {
    referral: {
      code: string;
      commission_pct: number;
      commissionEarned: number;
      events: Array<{ id: string; referred_name: string | null; order_ref: string | null; order_amount_inr: number; commission_inr: number; status: string; created_at: string }>;
    };
    loyalty: {
      balance: number;
      ledger: Array<{ id: string; delta: number; reason: string; created_at: string }>;
    };
    discounts: Array<{ id: string; code: string; label: string; percent_off: number; min_amount_inr: number; active: boolean }>;
    followUps: Array<{ id: string; channel: 'whatsapp' | 'email'; recipient: string; subject: string | null; body: string; scheduled_for: string; status: string; last_error: string | null }>;
    profileMeta: {
      template: ProfileTemplateId;
      smartRules: SmartProfileRule[];
      voiceGreeting: string;
    };
  };
}

export function GrowthAiPanel({ slug, siteOrigin, aiConfigured, gstConfigured, indiaMartConfigured, initial }: GrowthProps) {
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  // AI Workbench state
  const [aiMode, setAiMode] = useState<'proposal' | 'negotiation' | 'translate' | 'opportunity' | 'ocr'>('proposal');
  const [aiInput, setAiInput] = useState('');
  const [targetLang, setTargetLang] = useState('Hindi');
  const [aiOutput, setAiOutput] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Offline QR / Business Card Scanner state
  const [scanText, setScanText] = useState('');
  const [parsedScan, setParsedScan] = useState<ParsedCardFields | null>(null);
  const [scanStatus, setScanStatus] = useState<string | null>(null);

  // Referral copy
  const [copiedRef, setCopiedRef] = useState(false);
  const refLink = `${siteOrigin}/request?ref=${encodeURIComponent(initial.referral.code)}`;

  // Discounts
  const [discCode, setDiscCode] = useState('');
  const [discLabel, setDiscLabel] = useState('');
  const [discPct, setDiscPct] = useState('10');
  const [discMin, setDiscMin] = useState('1000');

  // Follow-ups
  const [fuChannel, setFuChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [fuRecipient, setFuRecipient] = useState('');
  const [fuSubject, setFuSubject] = useState('');
  const [fuBody, setFuBody] = useState('');
  const [fuWhen, setFuWhen] = useState('');

  // Smart Profile & Template
  const [template, setTemplate] = useState<ProfileTemplateId>(initial.profileMeta.template);
  const [voiceGreeting, setVoiceGreeting] = useState(initial.profileMeta.voiceGreeting);
  const firstRule = initial.profileMeta.smartRules[0];
  const [ruleLabel, setRuleLabel] = useState(firstRule?.label ?? 'Office hours');
  const [ruleBanner, setRuleBanner] = useState(firstRule?.banner_message ?? '');
  const [ruleStart, setRuleStart] = useState(String(firstRule?.start_hour ?? 9));
  const [ruleEnd, setRuleEnd] = useState(String(firstRule?.end_hour ?? 18));
  const [ruleActive, setRuleActive] = useState(Boolean(firstRule?.active));

  // India APIs preview
  const [ondcPreview, setOndcPreview] = useState<string | null>(null);
  const [gstInput, setGstInput] = useState('');
  const [gstResult, setGstResult] = useState<string | null>(null);

  const runAi = async (imageBase64?: string, imageMimeType?: string) => {
    setAiLoading(true);
    setAiOutput(null);
    setNotice(null);
    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: aiMode,
          input: aiInput || (aiMode === 'ocr' ? 'card' : ''),
          targetLanguage: targetLang,
          imageBase64,
          imageMimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) setNotice({ tone: 'error', text: data?.error || 'AI request failed.' });
      else setAiOutput(`${data.output}`);
    } catch {
      setNotice({ tone: 'error', text: 'Network error calling AI assistant.' });
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      {/* Smart Profile Template & Time-based Rule */}
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          <Sparkles className="h-5 w-5 text-emerald-400" />
          Industry Template, Voice Greeting &amp; Time-Based Banner
        </h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {PROFILE_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => setTemplate(tpl.id)}
              className={`rounded-2xl border p-3 text-left text-xs transition ${
                template === tpl.id
                  ? 'border-emerald-400 bg-emerald-500/15 text-white'
                  : 'border-zinc-800 bg-zinc-950/75 text-zinc-300 hover:border-zinc-600'
              }`}
            >
              <p className="font-bold">{tpl.label}</p>
              <p className="mt-1 text-[11px] text-zinc-400">{tpl.tagline}</p>
            </button>
          ))}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-[11px] font-semibold uppercase text-zinc-400">Voice-first intro text</label>
            <textarea
              rows={2}
              value={voiceGreeting}
              onChange={(e) => setVoiceGreeting(e.target.value)}
              placeholder="Hi! Welcome to our digital card. Tap Listen to hear what we build…"
              className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3 text-xs">
            <label className="flex items-center gap-2 font-semibold text-white">
              <input type="checkbox" checked={ruleActive} onChange={(e) => setRuleActive(e.target.checked)} />
              Show live IST time-window banner on /c/{slug}
            </label>
            <div className="grid grid-cols-3 gap-2">
              <input value={ruleLabel} onChange={(e) => setRuleLabel(e.target.value)} placeholder="Label" className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-white" />
              <input type="number" min={0} max={23} value={ruleStart} onChange={(e) => setRuleStart(e.target.value)} placeholder="Start IST" className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-white" />
              <input type="number" min={1} max={23} value={ruleEnd} onChange={(e) => setRuleEnd(e.target.value)} placeholder="End IST" className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-white" />
            </div>
            <input
              value={ruleBanner}
              onChange={(e) => setRuleBanner(e.target.value)}
              placeholder="Banner text (e.g. Store open now — walk in or book a slot)"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-white"
            />
          </div>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const rules: SmartProfileRule[] = ruleBanner.trim()
                ? [{ id: 'primary', label: ruleLabel || 'Schedule', banner_message: ruleBanner.trim(), start_hour: Number(ruleStart) || 9, end_hour: Number(ruleEnd) || 18, active: ruleActive }]
                : [];
              const res = await saveSmartProfileAction({ template, voiceGreeting, smartRules: rules });
              setNotice(res.ok ? { tone: 'success', text: 'Saved smart profile template, voice intro, and IST banner rule.' } : { tone: 'error', text: res.error });
            })
          }
          className="mt-3 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950"
        >
          Save smart profile settings
        </button>
      </section>

      {/* AI Workbench + Offline vCard Import */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="lg:col-span-2 rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Bot className="h-5 w-5 text-cyan-400" />
              AI Workbench
            </h2>
            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${aiConfigured ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
              {aiConfigured ? 'Live AI Ready' : 'Needs GEMINI_API_KEY'}
            </span>
          </div>
          {!aiConfigured ? (
            <p className="mt-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              AI proposal drafting, negotiation coach, multilingual translation, and opportunity detection activate automatically once the founder sets <code>GEMINI_API_KEY</code> (or <code>OPENAI_API_KEY</code>) in Vercel. Offline QR &amp; Card Scanner below works immediately right now.
            </p>
          ) : (
            <div className="mt-3 space-y-3 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {(['proposal', 'negotiation', 'translate', 'opportunity', 'ocr'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setAiMode(m)}
                    className={`rounded-lg px-3 py-1.5 font-semibold capitalize ${aiMode === m ? 'bg-cyan-500 text-zinc-950' : 'border border-zinc-700 text-zinc-300'}`}
                  >
                    {m === 'ocr' ? 'Card OCR' : m}
                  </button>
                ))}
              </div>
              {aiMode === 'translate' ? (
                <select value={targetLang} onChange={(e) => setTargetLang(e.target.value)} className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-white">
                  {['Hindi', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Marathi', 'Bengali', 'Gujarati', 'English'].map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              ) : null}
              {aiMode === 'ocr' ? (
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => runAi(String(reader.result), file.type);
                    reader.readAsDataURL(file);
                  }}
                  className="block w-full text-xs text-zinc-300"
                />
              ) : (
                <>
                  <textarea
                    rows={3}
                    value={aiInput}
                    onChange={(e) => setAiInput(e.target.value)}
                    placeholder="Paste client brief, negotiation note, message to translate, or lead context…"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white"
                  />
                  <button
                    type="button"
                    disabled={aiLoading || !aiInput.trim()}
                    onClick={() => runAi()}
                    className="rounded-xl bg-cyan-500 px-4 py-2 font-bold text-zinc-950 disabled:opacity-50"
                  >
                    {aiLoading ? 'Generating…' : `Run ${aiMode}`}
                  </button>
                </>
              )}
              {aiOutput ? (
                <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-2xl border border-zinc-800 bg-zinc-950 p-3 font-sans text-xs text-zinc-200">
                  {aiOutput}
                </pre>
              ) : null}
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-emerald-500/25 bg-zinc-900/75 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <ScanLine className="h-5 w-5 text-emerald-400" />
            Instant Card &amp; QR Scanner (Offline)
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Upload a QR business-card photo (Chrome/Android) or paste copied text from Google Lens / phone camera — extracts Name, Role, Company, Phone, Email, Website &amp; GSTIN instantly with zero API key.
          </p>
          <div className="mt-3 space-y-2.5 text-xs">
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="block w-full text-xs text-zinc-300"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setScanStatus('Scanning image for QR business card…');
                try {
                  const Detector = (window as unknown as { BarcodeDetector?: new (opts?: { formats: string[] }) => { detect: (img: ImageBitmap) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
                  if (Detector && typeof createImageBitmap === 'function') {
                    const bitmap = await createImageBitmap(file);
                    const detector = new Detector({ formats: ['qr_code'] });
                    const codes = await detector.detect(bitmap);
                    if (codes.length && codes[0].rawValue) {
                      setScanText(codes[0].rawValue);
                      setParsedScan(parseBusinessCardText(codes[0].rawValue));
                      setScanStatus('QR code decoded! Review and save to Contacts.');
                      return;
                    }
                  }
                  setScanStatus('No QR found (or BarcodeDetector unsupported in this browser). Copy text via phone camera/Lens and paste below.');
                } catch {
                  setScanStatus('Paste the card text copied from your phone camera below to extract fields.');
                }
              }}
            />
            <textarea
              rows={3}
              value={scanText}
              onChange={(e) => {
                setScanText(e.target.value);
                setParsedScan(parseBusinessCardText(e.target.value));
              }}
              placeholder="Paste business card text or vCard QR content…"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white placeholder:text-zinc-500"
            />
            {scanStatus ? <p className="text-[11px] text-amber-200">{scanStatus}</p> : null}
            {parsedScan && (parsedScan.fullName || parsedScan.phone || parsedScan.email) ? (
              <div className="space-y-2 rounded-2xl border border-emerald-500/30 bg-zinc-950/70 p-3">
                <p className="font-bold text-emerald-300">Extracted Fields</p>
                <div className="grid gap-1 text-[11px] text-zinc-300 sm:grid-cols-2">
                  <span><strong>Name:</strong> {parsedScan.fullName || '—'}</span>
                  <span><strong>Role:</strong> {parsedScan.role || '—'}</span>
                  <span><strong>Company:</strong> {parsedScan.company || '—'}</span>
                  <span><strong>Phone:</strong> {parsedScan.phone || '—'}</span>
                  <span><strong>Email:</strong> {parsedScan.email || '—'}</span>
                  <span><strong>Website:</strong> {parsedScan.website || '—'}</span>
                  {parsedScan.gstin ? <span><strong>GSTIN:</strong> {parsedScan.gstin}</span> : null}
                </div>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    const vcf = [
                      'BEGIN:VCARD',
                      'VERSION:3.0',
                      `FN:${parsedScan.fullName || parsedScan.company || 'Scanned Contact'}`,
                      parsedScan.company ? `ORG:${parsedScan.company}` : '',
                      parsedScan.role ? `TITLE:${parsedScan.role}` : '',
                      parsedScan.phone ? `TEL:${parsedScan.phone}` : '',
                      parsedScan.email ? `EMAIL:${parsedScan.email}` : '',
                      parsedScan.website ? `URL:${parsedScan.website}` : '',
                      parsedScan.gstin ? `NOTE:GSTIN ${parsedScan.gstin}` : '',
                      'END:VCARD',
                    ].filter(Boolean).join('\r\n');
                    startTransition(async () => {
                      const res = await importVCardContactsAction(vcf);
                      setNotice({ tone: res.ok ? 'success' : 'error', text: res.ok ? 'Scanned contact saved to Connections!' : res.error || 'Save failed.' });
                      if (res.ok) {
                        setScanText('');
                        setParsedScan(null);
                        setScanStatus(null);
                      }
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  Save Scanned Contact
                </button>
              </div>
            ) : null}
          </div>
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Upload className="h-5 w-5 text-emerald-400" />
            Import Contacts (.vcf)
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Works instantly offline with zero API key. Upload any phone or business-card vCard export to save straight to Contacts.
          </p>
          <input
            type="file"
            accept=".vcf,text/vcard"
            className="mt-3 block w-full text-xs text-zinc-300"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              file.text().then((text) => {
                startTransition(async () => {
                  const res = await importVCardContactsAction(text);
                  setNotice(res.ok ? { tone: 'success', text: `Imported ${res.data.imported} contact(s) into your Contacts tab.` } : { tone: 'error', text: res.error });
                });
              });
            }}
          />
        </section>
      </div>

      {/* Referrals, Loyalty & Smart Discounts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Gift className="h-5 w-5 text-amber-300" />
            Referrals &amp; Loyalty Rewards
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3">
              <p className="text-zinc-400">Commission Earned</p>
              <p className="mt-1 font-mono text-lg font-extrabold text-emerald-300">₹{initial.referral.commissionEarned.toLocaleString('en-IN')}</p>
              <p className="text-[11px] text-zinc-500">{initial.referral.commission_pct}% per paid referral</p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3">
              <p className="text-zinc-400">Loyalty Points</p>
              <p className="mt-1 font-mono text-lg font-extrabold text-amber-300">{initial.loyalty.balance}</p>
              <p className="text-[11px] text-zinc-500">{initial.loyalty.ledger.length} entries</p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs">
            <code className="min-w-0 flex-1 truncate font-mono text-emerald-300">{refLink}</code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(refLink).catch(() => undefined);
                setCopiedRef(true);
                setTimeout(() => setCopiedRef(false), 1800);
              }}
              className="shrink-0 text-zinc-300"
            >
              {copiedRef ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Percent className="h-5 w-5 text-emerald-400" />
            Smart Discount Rules
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <input value={discCode} onChange={(e) => setDiscCode(e.target.value)} placeholder="Code (BULK10)" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
            <input value={discLabel} onChange={(e) => setDiscLabel(e.target.value)} placeholder="Label (Wholesale 10%)" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
            <input type="number" value={discPct} onChange={(e) => setDiscPct(e.target.value)} placeholder="% off" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
            <input type="number" value={discMin} onChange={(e) => setDiscMin(e.target.value)} placeholder="Min ₹" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
          </div>
          <button
            type="button"
            disabled={pending || !discCode.trim() || !discLabel.trim()}
            onClick={() =>
              startTransition(async () => {
                const res = await createDiscountRuleAction({ code: discCode, label: discLabel, percentOff: Number(discPct), minAmountInr: Number(discMin) });
                if (res.ok) window.location.reload();
                else setNotice({ tone: 'error', text: res.error });
              })
            }
            className="mt-2 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950"
          >
            Add discount
          </button>
          <ul className="mt-3 space-y-1.5 text-xs">
            {initial.discounts.map((d) => (
              <li key={d.id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/75 px-3 py-2">
                <div>
                  <span className="font-mono font-bold text-emerald-300">{d.code}</span> — {d.label} ({d.percent_off}% off ≥ ₹{d.min_amount_inr})
                </div>
                <button
                  type="button"
                  onClick={() => startTransition(async () => { await toggleDiscountRuleAction(d.id, !d.active); window.location.reload(); })}
                  className="rounded-lg border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-300"
                >
                  {d.active ? 'Active' : 'Paused'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Follow-up Queue + India Integrations */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Send className="h-5 w-5 text-cyan-400" />
            Automated Follow-Up Queue
          </h2>
          <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
            <select value={fuChannel} onChange={(e) => setFuChannel(e.target.value as 'whatsapp' | 'email')} className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white">
              <option value="whatsapp">WhatsApp</option>
              <option value="email">Email</option>
            </select>
            <input value={fuRecipient} onChange={(e) => setFuRecipient(e.target.value)} placeholder={fuChannel === 'email' ? 'client@co.in' : '919876543210'} className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
            {fuChannel === 'email' ? (
              <input value={fuSubject} onChange={(e) => setFuSubject(e.target.value)} placeholder="Subject" className="sm:col-span-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
            ) : null}
            <input type="datetime-local" value={fuWhen} onChange={(e) => setFuWhen(e.target.value)} className="sm:col-span-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
            <textarea rows={2} value={fuBody} onChange={(e) => setFuBody(e.target.value)} placeholder="Message to send…" className="sm:col-span-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
          </div>
          <button
            type="button"
            disabled={pending || !fuRecipient.trim() || !fuBody.trim() || !fuWhen}
            onClick={() =>
              startTransition(async () => {
                const res = await scheduleFollowUpAction({ channel: fuChannel, recipient: fuRecipient, subject: fuSubject, body: fuBody, scheduledForIso: fuWhen });
                if (res.ok) window.location.reload();
                else setNotice({ tone: 'error', text: res.error });
              })
            }
            className="mt-2 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-bold text-zinc-950"
          >
            Schedule follow-up
          </button>
          <ul className="mt-3 space-y-1.5 text-xs">
            {initial.followUps.slice(0, 6).map((f) => {
              const deepLink = f.channel === 'whatsapp'
                ? `https://wa.me/${f.recipient.replace(/[^\d]/g, '')}?text=${encodeURIComponent(f.body)}`
                : `mailto:${encodeURIComponent(f.recipient)}?subject=${encodeURIComponent(f.subject || 'Follow-up')}&body=${encodeURIComponent(f.body)}`;
              return (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/75 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-white">{f.channel.toUpperCase()} → {f.recipient} <span className="text-[10px] uppercase text-amber-300">({f.status})</span></p>
                    <p className="truncate text-[11px] text-zinc-400">{f.body}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <a href={deepLink} target="_blank" rel="noreferrer" className="rounded-lg border border-emerald-500/40 px-2 py-1 text-[11px] text-emerald-300">Send now</a>
                    {f.status === 'pending' ? (
                      <button type="button" onClick={() => startTransition(async () => { await cancelFollowUpAction(f.id); window.location.reload(); })} className="rounded-lg border border-zinc-700 px-2 py-1 text-[11px] text-zinc-400">Cancel</button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl space-y-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Globe className="h-5 w-5 text-emerald-400" />
            India Ecosystem Connectors
          </h2>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3 text-xs space-y-2">
            <p className="font-bold text-white">ONDC Beckn 1.2 Catalog Export (Ready)</p>
            <button
              type="button"
              onClick={async () => {
                const res = await fetch('/api/india/ondc/catalog');
                const data = await res.json();
                setOndcPreview(JSON.stringify(data.payload ?? data, null, 2).slice(0, 1200));
              }}
              className="rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-zinc-950"
            >
              Generate ONDC catalog JSON
            </button>
            {ondcPreview ? <pre className="max-h-40 overflow-auto rounded-lg bg-zinc-900 p-2 font-mono text-[10px] text-zinc-300">{ondcPreview}</pre> : null}
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3 text-xs space-y-2">
            <p className="font-bold text-white">Live GSTIN Lookup {gstConfigured ? '· Active' : '· Needs GST_API_KEY'}</p>
            {gstConfigured ? (
              <div className="flex gap-2">
                <input value={gstInput} onChange={(e) => setGstInput(e.target.value)} placeholder="33AABCU9603R1ZM" className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-white" />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/india/gst-verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gstin: gstInput }) });
                    setGstResult(JSON.stringify(await res.json(), null, 2));
                  }}
                  className="rounded-lg bg-cyan-500 px-3 py-1.5 font-bold text-zinc-950"
                >
                  Verify
                </button>
              </div>
            ) : (
              <p className="text-[11px] text-zinc-400">Regex format check is live under Privacy &amp; Links. Add GSP keys for real-time government lookup.</p>
            )}
            {gstResult ? <pre className="max-h-28 overflow-auto rounded-lg bg-zinc-900 p-2 font-mono text-[10px] text-zinc-300">{gstResult}</pre> : null}
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3 text-xs space-y-2">
            <p className="font-bold text-white">IndiaMART Lead Sync {indiaMartConfigured ? '· Active' : '· Needs INDIAMART_CRM_KEY'}</p>
            {indiaMartConfigured ? (
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch('/api/india/indiamart/sync', { method: 'POST' });
                  const data = await res.json();
                  setNotice(data.ok ? { tone: 'success', text: `Fetched ${data.fetched} lead(s), imported ${data.imported} new.` } : { tone: 'error', text: data.error });
                }}
                className="rounded-lg bg-amber-400 px-3 py-1.5 font-bold text-zinc-950"
              >
                Pull IndiaMART leads now
              </button>
            ) : (
              <p className="text-[11px] text-zinc-400">Set <code>INDIAMART_CRM_KEY</code> in Vercel to pull and deduplicate leads into CRM.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

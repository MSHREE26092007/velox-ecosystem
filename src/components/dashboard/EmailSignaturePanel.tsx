'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  Mail,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react';
import {
  buildEmailQrImageUrl,
  buildEmailSignatureHtml,
  buildEmailSignatureText,
  type SignatureQrSize,
  type SignatureTheme,
} from '@/lib/email/signature';

interface EmailSignaturePanelProps {
  slug: string;
  siteOrigin: string;
  cardUrl: string;
  defaults: {
    fullName: string;
    role: string;
    business: string;
    phone: string;
    email: string;
  };
}

const THEMES: Array<{ id: SignatureTheme; label: string; swatch: string; desc: string }> = [
  { id: 'emerald', label: 'Emerald Accent', swatch: 'bg-emerald-500', desc: 'Clean white card' },
  { id: 'gold', label: 'Obsidian Gold', swatch: 'bg-amber-400', desc: 'Black & gold badge' },
  { id: 'minimal', label: 'Classic Minimal', swatch: 'bg-zinc-400', desc: 'Compact divider' },
];

const QR_SIZES: SignatureQrSize[] = [72, 88, 104];

function copyViaSelection(html: string): boolean {
  const container = document.createElement('div');
  container.setAttribute('contenteditable', 'true');
  container.style.position = 'fixed';
  container.style.left = '-9999px';
  container.style.top = '0';
  container.style.opacity = '0';
  container.innerHTML = html;
  document.body.appendChild(container);

  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(container);
  selection?.removeAllRanges();
  selection?.addRange(range);

  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  } finally {
    selection?.removeAllRanges();
    document.body.removeChild(container);
  }
  return ok;
}

export function EmailSignaturePanel({
  slug,
  siteOrigin,
  cardUrl,
  defaults,
}: EmailSignaturePanelProps) {
  const [fullName, setFullName] = useState(defaults.fullName);
  const [role, setRole] = useState(defaults.role);
  const [business, setBusiness] = useState(defaults.business);
  const [phone, setPhone] = useState(defaults.phone);
  const [email, setEmail] = useState(defaults.email);

  const [showRole, setShowRole] = useState(true);
  const [showBusiness, setShowBusiness] = useState(true);
  const [showPhone, setShowPhone] = useState(Boolean(defaults.phone.trim()));
  const [showEmail, setShowEmail] = useState(false);
  const [showCardLink, setShowCardLink] = useState(true);
  const [showQr, setShowQr] = useState(true);

  const [theme, setTheme] = useState<SignatureTheme>('emerald');
  const [qrSize, setQrSize] = useState<SignatureQrSize>(88);
  const [inboxBg, setInboxBg] = useState<'light' | 'dark'>('light');

  const [copiedRich, setCopiedRich] = useState(false);
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [copiedQrUrl, setCopiedQrUrl] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  const qrImageUrl = useMemo(() => buildEmailQrImageUrl(siteOrigin, slug), [siteOrigin, slug]);

  const signatureInput = useMemo(
    () => ({
      fullName,
      role,
      business,
      phone,
      email,
      cardUrl,
      qrImageUrl,
      theme,
      qrSize,
      showRole,
      showBusiness,
      showPhone,
      showEmail,
      showCardLink,
      showQr,
    }),
    [
      fullName,
      role,
      business,
      phone,
      email,
      cardUrl,
      qrImageUrl,
      theme,
      qrSize,
      showRole,
      showBusiness,
      showPhone,
      showEmail,
      showCardLink,
      showQr,
    ]
  );

  const signatureHtml = useMemo(() => buildEmailSignatureHtml(signatureInput), [signatureInput]);
  const signatureText = useMemo(() => buildEmailSignatureText(signatureInput), [signatureInput]);

  const flashFlag = (setter: React.Dispatch<React.SetStateAction<boolean>>) => {
    setter(true);
    window.setTimeout(() => setter(false), 2400);
  };

  const handleReset = () => {
    setFullName(defaults.fullName);
    setRole(defaults.role);
    setBusiness(defaults.business);
    setPhone(defaults.phone);
    setEmail(defaults.email);
    setShowRole(true);
    setShowBusiness(true);
    setShowPhone(Boolean(defaults.phone.trim()));
    setShowEmail(false);
    setShowCardLink(true);
    setShowQr(true);
    setTheme('emerald');
    setQrSize(88);
    setCopyError(null);
  };

  const handleCopyRichSignature = async () => {
    setCopyError(null);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        const htmlBlob = new Blob([signatureHtml], { type: 'text/html' });
        const textBlob = new Blob([signatureText], { type: 'text/plain' });
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': htmlBlob,
            'text/plain': textBlob,
          }),
        ]);
        flashFlag(setCopiedRich);
        return;
      }
    } catch {
      // Fall through to selection-based rich HTML copy for restricted browsers/contexts.
    }

    if (copyViaSelection(signatureHtml)) {
      flashFlag(setCopiedRich);
      return;
    }

    if (previewRef.current) {
      try {
        const range = document.createRange();
        range.selectNodeContents(previewRef.current);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
        setCopyError('Auto-copy blocked by browser. The signature preview is selected — press Ctrl+C / Cmd+C.');
        return;
      } catch {
        // Ignore and show generic message.
      }
    }
    setCopyError('Could not copy automatically. Open "View HTML code" below and copy it manually.');
  };

  const handleCopyRawHtml = async () => {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(signatureHtml);
      flashFlag(setCopiedHtml);
    } catch {
      setCopyError('Could not access clipboard. Select the code inside "View HTML code" and copy manually.');
    }
  };

  const handleCopyQrUrl = async () => {
    try {
      await navigator.clipboard.writeText(qrImageUrl);
      flashFlag(setCopiedQrUrl);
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
              <Mail className="h-3.5 w-3.5" />
              Email Signature Builder
            </div>
            <h2 className="mt-1 text-lg font-bold text-white sm:text-xl">
              Share your NFC card at the bottom of every email
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-zinc-400">
              Generates email-safe HTML with your name, role, business, phone, clickable card link, and a live PNG QR
              code hosted at <code className="break-all text-zinc-300">/api/qr/{slug}.png</code> so Gmail, Outlook,
              and Apple Mail load it cleanly. Changes below customize only this signature copy and do not alter your
              locked NFC card profile.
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
          <div className="min-w-0 space-y-5 lg:col-span-5">
            <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">Signature Details</h3>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-400">Full name</span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  maxLength={80}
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
                  maxLength={80}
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
                  maxLength={100}
                  disabled={!showBusiness}
                  placeholder="Company name"
                  className="w-full rounded-xl border border-zinc-700/80 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none disabled:opacity-45"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-400">Phone number</span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-400">
                    <input
                      type="checkbox"
                      checked={showPhone}
                      onChange={(e) => setShowPhone(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    Show
                  </label>
                </div>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={32}
                  disabled={!showPhone}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl border border-zinc-700/80 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none disabled:opacity-45"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-400">Email (optional)</span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-400">
                    <input
                      type="checkbox"
                      checked={showEmail}
                      onChange={(e) => setShowEmail(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    Show
                  </label>
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  maxLength={120}
                  disabled={!showEmail}
                  placeholder="you@company.com"
                  className="w-full rounded-xl border border-zinc-700/80 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none disabled:opacity-45"
                />
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={showCardLink}
                    onChange={(e) => setShowCardLink(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  Card link
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={showQr}
                    onChange={(e) => setShowQr(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  QR code image
                </label>
              </div>
            </div>

            <div className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">Style Theme</h3>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                  {THEMES.map((item) => {
                    const active = theme === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTheme(item.id)}
                        className={`rounded-xl border px-3 py-2 text-left transition ${
                          active
                            ? 'border-emerald-500 bg-emerald-500/10 text-white'
                            : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.swatch}`} />
                          <span className="text-[11px] font-bold">{item.label}</span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-zinc-400">{item.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {showQr ? (
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">QR Size</h3>
                    <span className="font-mono text-[11px] text-zinc-400">{qrSize} × {qrSize} px</span>
                  </div>
                  <div className="mt-2 flex gap-2">
                    {QR_SIZES.map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setQrSize(size)}
                        className={`flex-1 rounded-xl border px-3 py-1.5 font-mono text-xs font-semibold transition ${
                          qrSize === size
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                        }`}
                      >
                        {size}px
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {/* Live preview & actions */}
          <div className="min-w-0 space-y-4 lg:col-span-7">
            <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/80">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-4 py-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-300">Live Inbox Preview</span>
                <div className="inline-flex rounded-lg border border-zinc-700 bg-zinc-900 p-0.5">
                  <button
                    type="button"
                    onClick={() => setInboxBg('light')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      inboxBg === 'light' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Sun className="h-3 w-3" /> Light
                  </button>
                  <button
                    type="button"
                    onClick={() => setInboxBg('dark')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      inboxBg === 'dark' ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Moon className="h-3 w-3" /> Dark
                  </button>
                </div>
              </div>

              <div
                className={`p-4 transition-colors sm:p-5 ${
                  inboxBg === 'light' ? 'bg-white text-zinc-800' : 'bg-[#121214] text-zinc-200'
                }`}
              >
                <div
                  className={`space-y-1 border-b pb-3 text-[11px] ${
                    inboxBg === 'light' ? 'border-zinc-200 text-zinc-500' : 'border-zinc-800 text-zinc-400'
                  }`}
                >
                  <p>
                    <span className="font-semibold">To:</span> client@company.com
                  </p>
                  <p>
                    <span className="font-semibold">Subject:</span> Great meeting you — here is my digital card
                  </p>
                </div>

                <p className="mt-4 text-xs leading-relaxed">
                  Hi there,
                  <br />
                  <br />
                  Thanks for connecting today. Tap the link or scan the QR below to save my contact details and browse
                  our catalog.
                  <br />
                  <br />
                  Best regards,
                </p>

                <div className="mt-4 overflow-x-auto pb-1">
                  <div
                    ref={previewRef}
                    className="inline-block max-w-full"
                    dangerouslySetInnerHTML={{ __html: signatureHtml }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleCopyRichSignature}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-zinc-950 transition hover:bg-emerald-400"
              >
                {copiedRich ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedRich ? 'Copied! Paste into Gmail or Outlook' : 'Copy signature'}
              </button>

              <button
                type="button"
                onClick={handleCopyRawHtml}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
              >
                {copiedHtml ? <Check className="h-4 w-4 text-emerald-400" /> : <Code2 className="h-4 w-4" />}
                {copiedHtml ? 'HTML code copied' : 'Copy HTML code'}
              </button>
            </div>

            {copyError ? (
              <p role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                {copyError}
              </p>
            ) : null}

            {/* Hosted QR URL verification strip */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-zinc-300">Email-safe QR image URL (PNG)</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyQrUrl}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-800"
                  >
                    {copiedQrUrl ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {copiedQrUrl ? 'Copied' : 'Copy URL'}
                  </button>
                  <a
                    href={qrImageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-zinc-800"
                  >
                    Test image <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
              <p className="mt-1.5 break-all font-mono text-[11px] text-zinc-400">{qrImageUrl}</p>
            </div>

            <details className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3.5">
              <summary className="cursor-pointer text-xs font-semibold text-zinc-300 hover:text-white">
                View raw HTML code
              </summary>
              <pre className="mt-3 max-h-56 overflow-auto rounded-xl border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-300 whitespace-pre-wrap break-all">
                {signatureHtml}
              </pre>
            </details>
          </div>
        </div>
      </section>

      {/* Setup guides */}
      <section className="grid gap-4 md:grid-cols-3">
        <article className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5">
          <h3 className="text-sm font-bold text-white">Gmail (Web &amp; Desktop)</h3>
          <ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-zinc-300">
            <li>Click <strong className="text-white">Copy signature</strong> above.</li>
            <li>Open Gmail on desktop, click the <strong className="text-white">gear icon → See all settings</strong>.</li>
            <li>Stay in the <strong className="text-white">General</strong> tab and scroll to <strong className="text-white">Signature</strong>.</li>
            <li>Click <strong className="text-white">Create new</strong>, name it (e.g. &ldquo;Velox Card&rdquo;), and press <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1 py-0.5 font-mono text-[10px]">Ctrl+V</kbd> / <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1 py-0.5 font-mono text-[10px]">⌘V</kbd> in the box.</li>
            <li>Set it under <strong className="text-white">Signature defaults</strong>, then scroll down and click <strong className="text-white">Save Changes</strong>.</li>
          </ol>
          <p className="mt-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5 text-[11px] leading-relaxed text-zinc-400">
            Gmail Mobile app only supports plain-text mobile signatures; leave mobile signature off so Gmail Web&rsquo;s
            HTML signature (with QR) is preserved when you send from desktop.
          </p>
        </article>

        <article className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5">
          <h3 className="text-sm font-bold text-white">New Outlook &amp; Outlook Web</h3>
          <ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-zinc-300">
            <li>Click <strong className="text-white">Copy signature</strong> above.</li>
            <li>Open Outlook Web or New Outlook and click the <strong className="text-white">Settings (gear)</strong> icon.</li>
            <li>Go to <strong className="text-white">Account → Signatures</strong>.</li>
            <li>Click <strong className="text-white">+ New signature</strong>, give it a name, and paste (<kbd className="rounded border border-zinc-700 bg-zinc-800 px-1 py-0.5 font-mono text-[10px]">Ctrl+V</kbd> / <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1 py-0.5 font-mono text-[10px]">⌘V</kbd>) into the editor.</li>
            <li>Pick it under <strong className="text-white">Select default signatures</strong> (new messages &amp; replies) and click <strong className="text-white">Save</strong>.</li>
          </ol>
          <p className="mt-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5 text-[11px] leading-relaxed text-zinc-400">
            If Outlook prompts to download images on recipients&rsquo; screens, clicking &ldquo;Show images&rdquo; loads your
            QR instantly from our HTTPS endpoint.
          </p>
        </article>

        <article className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5">
          <h3 className="text-sm font-bold text-white">Classic Outlook (Windows)</h3>
          <ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-zinc-300">
            <li>Click <strong className="text-white">Copy signature</strong> above.</li>
            <li>Open Outlook and go to <strong className="text-white">File → Options → Mail → Signatures…</strong>.</li>
            <li>Click <strong className="text-white">New</strong>, enter a name, and press <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1 py-0.5 font-mono text-[10px]">Ctrl+V</kbd> in the <strong className="text-white">Edit signature</strong> box.</li>
            <li>Assign it to your email account under <strong className="text-white">Choose default signature</strong>.</li>
            <li>Click <strong className="text-white">OK</strong> twice to save.</li>
          </ol>
          <p className="mt-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5 text-[11px] leading-relaxed text-zinc-400">
            Prefer raw HTML? Click <strong className="text-zinc-200">Copy HTML code</strong>, save it as a <code className="text-zinc-300">.htm</code> file inside <code className="break-all text-zinc-300">%APPDATA%\Microsoft\Signatures</code>, and select it in Outlook.
          </p>
        </article>
      </section>
    </div>
  );
}

'use client';

import { useRef } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, Upload } from 'lucide-react';
import { CardLinkIcon } from '@/components/profile/CardLinks';
import { TextInput } from '@/components/ui/form';
import {
  detectLinkKind,
  isHttpUrl,
  isWebsiteLabel,
  LINK_KIND_NAMES,
  LINK_PRESETS,
  MAX_CARD_LINKS,
  MAX_LINK_LABEL,
  normalizeLinkUrl,
  type CardLink,
} from '@/lib/card-links';
import { cardLinkSchema } from '@/lib/validators/velox';

// The "Links on your card" part of the card editor: up to 20 branded buttons for extra websites,
// Google Drive files/folders, social media, stores, payments, maps, reviews, booking and uploads.

export interface LinkRow {
  key: string;
  label: string;
  url: string;
  placeholder?: string;
  /** Managed inside the Websites section right above when set to 'website'. */
  group?: 'website';
}

let keyCounter = 0;
const newKey = () => `link-${Date.now().toString(36)}-${(keyCounter += 1)}`;

export function rowsFromLinks(links: CardLink[]): LinkRow[] {
  return links.map((link) => ({
    key: newKey(),
    label: link.label,
    url: link.url,
    group: isWebsiteLabel(link.label) ? 'website' : undefined,
  }));
}

export function newLinkRow(link: { label: string; url?: string; placeholder?: string; group?: 'website' }): LinkRow {
  return { key: newKey(), label: link.label, url: link.url ?? '', placeholder: link.placeholder, group: link.group };
}

/** The rows as links to save: empty rows are dropped; a missing name becomes the link's kind. */
export function prepareLinks(rows: LinkRow[]): { links: CardLink[]; error: string | null; errorKey: string | null } {
  const links: CardLink[] = [];
  for (const [index, row] of rows.entries()) {
    const label = row.label.trim();
    const url = row.url.trim();
    if (!label && !url) continue;
    const name = row.group === 'website' ? label || `Website ${index + 2}` : `Link ${index + 1}${label ? ` (“${label}”)` : ''}`;
    if (!url) return { links, error: `${name}: paste its address, or remove it.`, errorKey: row.key };
    const parsed = cardLinkSchema.safeParse({
      label: label || LINK_KIND_NAMES[detectLinkKind(normalizeLinkUrl(url))],
      url,
    });
    if (!parsed.success) {
      return { links, error: `${name}: ${parsed.error.issues[0]?.message ?? 'check this link.'}`, errorKey: row.key };
    }
    links.push(parsed.data);
  }
  return { links, error: null, errorKey: null };
}

const iconButtonClass =
  'flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 transition hover:border-zinc-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-35';

export function CardLinksEditor({
  rows,
  onChange,
  onUploadFile,
  uploading = false,
  errorKey,
  withWebsites = false,
}: {
  rows: LinkRow[];
  onChange: (rows: LinkRow[]) => void;
  /** Without it, no file can be added here. */
  onUploadFile?: (file: File) => void;
  uploading?: boolean;
  errorKey: string | null;
  /** Also list the extra websites here, for a form with no Websites section of its own. */
  withWebsites?: boolean;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const visibleRows = withWebsites ? rows : rows.filter((row) => row.group !== 'website');
  const full = rows.length >= MAX_CARD_LINKS;
  const usedRatio = Math.min(100, Math.round((rows.length / MAX_CARD_LINKS) * 100));

  const update = (key: string, patch: Partial<LinkRow>) =>
    onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const moveVisible = (visibleIndex: number, by: -1 | 1) => {
    const current = visibleRows[visibleIndex];
    const target = visibleRows[visibleIndex + by];
    if (!current || !target) return;
    const next = [...rows];
    const fromIdx = next.findIndex((item) => item.key === current.key);
    const toIdx = next.findIndex((item) => item.key === target.key);
    if (fromIdx < 0 || toIdx < 0) return;
    [next[fromIdx], next[toIdx]] = [next[toIdx], next[fromIdx]];
    onChange(next);
  };

  const add = (row: LinkRow) => {
    if (!full) onChange([...rows, row]);
  };

  const nextWebsiteNumber = rows.filter((row) => row.group === 'website').length + 2;

  return (
    <fieldset className="rounded-3xl border border-zinc-800/90 bg-zinc-950/50 p-4 sm:p-5" data-testid="links-editor">
      <legend className="px-1.5 text-xs font-bold uppercase tracking-wider text-zinc-200">
        Links &amp; buttons on your card
      </legend>

      {/* Header & capacity progress bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-xl text-xs leading-relaxed text-zinc-400">
          Add up to {MAX_CARD_LINKS} branded buttons with automatic logos — extra websites, Google Drive files or folders, social profiles, stores, maps, reviews, payment links and PDFs.
        </p>
        <span
          className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-bold ${
            full ? 'border-amber-500/40 bg-amber-500/15 text-amber-200' : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
          }`}
        >
          {rows.length} / {MAX_CARD_LINKS} used
        </span>
      </div>
      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800/90">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            full ? 'bg-amber-400' : 'bg-gradient-to-r from-emerald-500 to-cyan-400'
          }`}
          style={{ width: `${usedRatio}%` }}
        />
      </div>

      {/* Added link rows */}
      {visibleRows.length > 0 ? (
        <ol className="mt-4 space-y-2.5">
          {visibleRows.map((row, index) => (
            <li
              key={row.key}
              className={`rounded-2xl border p-3 transition ${
                row.key === errorKey
                  ? 'border-red-500/60 bg-red-500/5'
                  : 'border-zinc-800 bg-zinc-900/70 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <CardLinkIcon url={normalizeLinkUrl(row.url)} label={row.label} size="sm" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="shrink-0 rounded-md bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-zinc-400">
                      #{index + 1}
                    </span>
                    <TextInput
                      aria-label={`Link ${index + 1} name`}
                      value={row.label}
                      maxLength={MAX_LINK_LABEL}
                      placeholder="Button label, e.g. “Product Catalog” or “Instagram”"
                      onChange={(event) => update(row.key, { label: event.target.value })}
                      className="min-w-[8.5rem] flex-1 py-2 text-sm"
                    />
                    <div className="ml-auto flex shrink-0 gap-1">
                      <button
                        type="button"
                        className={iconButtonClass}
                        aria-label={`Move link ${index + 1} up`}
                        disabled={index === 0}
                        onClick={() => moveVisible(index, -1)}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className={iconButtonClass}
                        aria-label={`Move link ${index + 1} down`}
                        disabled={index === visibleRows.length - 1}
                        onClick={() => moveVisible(index, 1)}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className={`${iconButtonClass} hover:border-red-500/50 hover:text-red-300`}
                        aria-label={`Remove link ${index + 1}`}
                        onClick={() => onChange(rows.filter((item) => item.key !== row.key))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <TextInput
                    aria-label={`Link ${index + 1} address`}
                    value={row.url}
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    autoFocus={!row.url && Boolean(row.placeholder)}
                    placeholder={row.placeholder ?? 'Paste URL, e.g. drive.google.com/… or yoursite.com'}
                    onChange={(event) => update(row.key, { url: event.target.value })}
                    onBlur={() => {
                      const url = normalizeLinkUrl(row.url);
                      if (!url || !isHttpUrl(url)) return;
                      update(row.key, {
                        url,
                        label: row.label.trim() ? row.label : LINK_KIND_NAMES[detectLinkKind(url)],
                      });
                    }}
                    className="w-full py-2 font-mono text-xs"
                  />
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : null}

      {/* Branded 20-Button Picker Grid */}
      <div className="mt-4">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Tap a logo to add a button
        </p>
        <div
          className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4"
          aria-label="Add a link"
        >
          {LINK_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={full}
              onClick={() =>
                add(
                  preset.kind === 'website'
                    ? newLinkRow({
                        label: `Website ${nextWebsiteNumber}`,
                        placeholder: preset.placeholder,
                        group: 'website',
                      })
                    : newLinkRow(preset)
                )
              }
              className="group flex min-w-0 items-center gap-2 rounded-xl border border-zinc-800/90 bg-zinc-900/75 px-2.5 py-2 text-left text-[11px] font-semibold text-zinc-200 transition hover:border-emerald-500/50 hover:bg-zinc-900 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
            >
              <CardLinkIcon url="" kind={preset.kind} size="xs" />
              <span className="min-w-0 leading-tight sm:truncate">{preset.label}</span>
            </button>
          ))}
        </div>

        <div className="mt-2.5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={full}
            onClick={() => add(newLinkRow({ label: '', placeholder: 'Paste any link' }))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:border-emerald-500/50 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            Other link
          </button>
          {onUploadFile ? (
            <button
              type="button"
              disabled={full || uploading}
              onClick={() => fileInput.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Uploading…' : 'Upload a file (PDF or photo)'}
            </button>
          ) : null}
        </div>

        {onUploadFile ? (
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            className="hidden"
            data-testid="link-file-input"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) onUploadFile(file);
            }}
          />
        ) : null}
      </div>

      {full ? (
        <p className="mt-2.5 text-[11px] text-amber-300">
          All {MAX_CARD_LINKS} button slots are used. Remove one to add another.
        </p>
      ) : null}
    </fieldset>
  );
}

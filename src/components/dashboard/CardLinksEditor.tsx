'use client';

import { useRef } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, Upload } from 'lucide-react';
import { CardLinkIcon } from '@/components/profile/CardLinks';
import { TextInput } from '@/components/ui/form';
import {
  detectLinkKind,
  isHttpUrl,
  LINK_KIND_NAMES,
  LINK_PRESETS,
  MAX_CARD_LINKS,
  MAX_LINK_LABEL,
  normalizeLinkUrl,
  type CardLink,
} from '@/lib/card-links';
import { cardLinkSchema } from '@/lib/validators/velox';

// The "Links on your card" part of the card editor: any number of social media, shop, payment,
// map, booking and document links (up to 20), plus uploaded files.

export interface LinkRow {
  key: string;
  label: string;
  url: string;
  placeholder?: string;
}

let keyCounter = 0;
const newKey = () => `link-${Date.now().toString(36)}-${(keyCounter += 1)}`;

export function rowsFromLinks(links: CardLink[]): LinkRow[] {
  return links.map((link) => ({ key: newKey(), label: link.label, url: link.url }));
}

export function newLinkRow(link: { label: string; url?: string; placeholder?: string }): LinkRow {
  return { key: newKey(), label: link.label, url: link.url ?? '', placeholder: link.placeholder };
}

/** The rows as links to save: empty rows are dropped; a missing name becomes the link's kind. */
export function prepareLinks(rows: LinkRow[]): { links: CardLink[]; error: string | null; errorKey: string | null } {
  const links: CardLink[] = [];
  for (const [index, row] of rows.entries()) {
    const label = row.label.trim();
    const url = row.url.trim();
    if (!label && !url) continue;
    const name = `Link ${index + 1}${label ? ` (“${label}”)` : ''}`;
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

const chipClass =
  'inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-[11px] font-semibold text-zinc-200 transition hover:border-emerald-500/50 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-50';
const iconButtonClass =
  'flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 transition hover:border-zinc-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40';

export function CardLinksEditor({
  rows,
  onChange,
  onUploadFile,
  uploading,
  errorKey,
}: {
  rows: LinkRow[];
  onChange: (rows: LinkRow[]) => void;
  onUploadFile: (file: File) => void;
  uploading: boolean;
  errorKey: string | null;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const full = rows.length >= MAX_CARD_LINKS;

  const update = (key: string, patch: Partial<LinkRow>) =>
    onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...rows];
    const [row] = next.splice(index, 1);
    next.splice(index + by, 0, row);
    onChange(next);
  };
  const add = (row: LinkRow) => {
    if (!full) onChange([...rows, row]);
  };

  return (
    <fieldset className="rounded-2xl border border-zinc-800 bg-zinc-950/40 p-3 sm:p-4" data-testid="links-editor">
      <legend className="px-1 text-xs font-semibold text-zinc-300">Links on your card</legend>
      <p className="text-[11px] leading-relaxed text-zinc-500">
        All your social media, your online store, payment pages, Google Maps and review links, booking pages and documents.
        Each shows as a button on your card. {rows.length} of {MAX_CARD_LINKS} used.
      </p>

      {rows.length > 0 ? (
        <ol className="mt-3 space-y-2.5">
          {rows.map((row, index) => (
            <li
              key={row.key}
              className={`rounded-2xl border p-2.5 sm:p-3 ${
                row.key === errorKey ? 'border-red-500/60 bg-red-500/5' : 'border-zinc-800 bg-zinc-950/70'
              }`}
            >
              <div className="flex items-center gap-2">
                <TextInput
                  aria-label={`Link ${index + 1} name`}
                  value={row.label}
                  maxLength={MAX_LINK_LABEL}
                  placeholder="Name on your card, like “Price list”"
                  onChange={(event) => update(row.key, { label: event.target.value })}
                  className="min-w-0 flex-1"
                />
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    className={iconButtonClass}
                    aria-label={`Move link ${index + 1} up`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className={iconButtonClass}
                    aria-label={`Move link ${index + 1} down`}
                    disabled={index === rows.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className={`${iconButtonClass} hover:border-red-500/50 hover:text-red-300`}
                    aria-label={`Remove link ${index + 1}`}
                    onClick={() => onChange(rows.filter((item) => item.key !== row.key))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              {/* The icon follows the address, so it sits beside it. */}
              <div className="mt-2 flex items-center gap-2">
                <CardLinkIcon url={normalizeLinkUrl(row.url)} size="sm" />
                <TextInput
                  aria-label={`Link ${index + 1} address`}
                  value={row.url}
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoFocus={!row.url && Boolean(row.placeholder)}
                  placeholder={row.placeholder ?? 'Paste the link, like facebook.com/yourpage'}
                  onChange={(event) => update(row.key, { url: event.target.value })}
                  onBlur={() => {
                    const url = normalizeLinkUrl(row.url);
                    if (!url || !isHttpUrl(url)) return;
                    update(row.key, {
                      url,
                      label: row.label.trim() ? row.label : LINK_KIND_NAMES[detectLinkKind(url)],
                    });
                  }}
                  className="min-w-0 flex-1 font-mono text-xs"
                />
              </div>
            </li>
          ))}
        </ol>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Add a link">
        {LINK_PRESETS.map((preset) => (
          <button key={preset.label} type="button" className={chipClass} disabled={full} onClick={() => add(newLinkRow(preset))}>
            <Plus className="h-3 w-3" />
            {preset.label}
          </button>
        ))}
        <button
          type="button"
          className={chipClass}
          disabled={full}
          onClick={() => add(newLinkRow({ label: '', placeholder: 'Paste any link' }))}
        >
          <Plus className="h-3 w-3" />
          Other link
        </button>
        <button
          type="button"
          className={`${chipClass} border-emerald-500/40 text-emerald-200`}
          disabled={full || uploading}
          onClick={() => fileInput.current?.click()}
        >
          <Upload className="h-3 w-3" />
          {uploading ? 'Uploading…' : 'Upload a file (PDF or photo)'}
        </button>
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
      </div>
      {full ? <p className="mt-2 text-[11px] text-amber-300">That is the most links a card can have. Remove one to add another.</p> : null}
    </fieldset>
  );
}

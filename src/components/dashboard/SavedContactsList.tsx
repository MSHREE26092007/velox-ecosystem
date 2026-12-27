'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Globe, Mail, MessageCircle, Phone, Search, Trash2, UsersRound, X } from 'lucide-react';
import {
  deleteSavedContactAction,
  saveConnectionAsContactAction,
  updateSavedContactCategoryAction,
  updateSavedContactNotesAction,
} from '@/app/dashboard/actions';
import { Notice } from '@/components/ui/form';
import {
  CONTACT_CATEGORIES,
  filterAndRankConnections,
  getAvailableLetters,
  type ContactCategory,
  type SearchableConnection,
} from '@/lib/contacts/filter';
import { normalizePhoneForWhatsApp } from '@/lib/validators/velox';

const linkClass =
  'inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 hover:border-emerald-500/40 hover:text-emerald-300';

const SOURCE_LABEL: Record<SearchableConnection['source'], { label: string; cls: string }> = {
  saved: { label: 'Saved', cls: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300' },
  lead: { label: 'NFC Tap', cls: 'border-amber-500/35 bg-amber-500/10 text-amber-200' },
  handshake: { label: 'Handshake', cls: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-200' },
};

export function SavedContactsList({ initialContacts }: { initialContacts: SearchableConnection[] }) {
  const [contacts, setContacts] = useState<SearchableConnection[]>(initialContacts);
  const [notes, setNotes] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialContacts.map((c) => [c.id, c.notes ?? '']))
  );
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | ContactCategory>('all');
  const [letter, setLetter] = useState('ALL');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: contacts.length };
    for (const c of CONTACT_CATEGORIES) map[c.id] = 0;
    for (const item of contacts) map[item.category] = (map[item.category] ?? 0) + 1;
    return map;
  }, [contacts]);

  const letters = useMemo(() => getAvailableLetters(contacts), [contacts]);
  const visible = useMemo(
    () => filterAndRankConnections(contacts, { query, category, letter }),
    [contacts, query, category, letter]
  );
  const dropdownMatches = useMemo(
    () => (query.trim() ? filterAndRankConnections(contacts, { query, category }).slice(0, 10) : []),
    [contacts, query, category]
  );

  const saveNote = async (contact: SearchableConnection) => {
    if (contact.source !== 'saved') return;
    const value = notes[contact.id] ?? '';
    if (value === (contact.notes ?? '')) return;
    setSavingId(contact.id);
    setError(null);
    try {
      const result = await updateSavedContactNotesAction({ id: contact.id, notes: value });
      if (!result.ok) throw new Error(result.error);
      setContacts((list) => list.map((item) => (item.id === contact.id ? { ...item, notes: value || null } : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the note.');
    } finally {
      setSavingId(null);
    }
  };

  const changeCategory = async (contact: SearchableConnection, nextCat: ContactCategory) => {
    setSavingId(contact.id);
    setError(null);
    setNotice(null);
    try {
      if (contact.source === 'saved') {
        const res = await updateSavedContactCategoryAction({ id: contact.id, category: nextCat });
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await saveConnectionAsContactAction({
          name: contact.name,
          company: contact.company,
          phone: contact.phone,
          email: contact.email,
          slug: contact.slug,
          notes: contact.notes,
          category: nextCat,
        });
        if (!res.ok) throw new Error(res.error);
      }
      setContacts((list) =>
        list.map((item) =>
          item.id === contact.id
            ? { ...item, category: nextCat, source: item.source === 'saved' ? 'saved' : 'saved' }
            : item
        )
      );
      setNotice(`Moved ${contact.name} to ${nextCat}s list.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update list category.');
    } finally {
      setSavingId(null);
    }
  };

  const remove = async (contact: SearchableConnection) => {
    if (contact.source !== 'saved') return;
    if (!window.confirm(`Remove ${contact.name} from your saved contacts?`)) return;
    setSavingId(contact.id);
    setError(null);
    try {
      const result = await deleteSavedContactAction(contact.id);
      if (!result.ok) throw new Error(result.error);
      setContacts((list) => list.filter((item) => item.id !== contact.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove the contact.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl sm:p-6 space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          <UsersRound className="h-5 w-5 shrink-0 text-amber-400" />
          My Connections (Friends, Clients, Customers &amp; Founders)
        </h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Everyone saved from your NFC card, tap leads, and handshakes — searchable A–Z. Type <strong className="text-amber-200">A</strong> for A names, <strong className="text-amber-200">B</strong> for B names, or jump by letter.
        </p>
      </div>

      {/* Type-ahead Search Input */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
        <input
          value={query}
          onFocus={() => setDropdownOpen(true)}
          onBlur={() => setTimeout(() => setDropdownOpen(false), 180)}
          onChange={(e) => {
            setQuery(e.target.value);
            setLetter('ALL');
            setDropdownOpen(true);
          }}
          placeholder="Search name, company, phone, or type A, B, C…"
          aria-label="Search connections A to Z"
          className="w-full rounded-2xl border border-amber-500/35 bg-zinc-950 py-2.5 pl-10 pr-10 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-amber-400"
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-3 top-2.5 rounded-lg p-0.5 text-zinc-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}

        {dropdownOpen && query.trim() && dropdownMatches.length > 0 ? (
          <div className="absolute left-0 right-0 top-full z-20 mt-1.5 max-h-64 overflow-y-auto rounded-2xl border border-amber-500/40 bg-zinc-950 shadow-2xl">
            {dropdownMatches.map((m) => (
              <button
                key={`${m.source}:${m.id}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setQuery(m.name);
                  setDropdownOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 border-b border-zinc-800/80 px-4 py-2.5 text-left text-xs last:border-b-0 hover:bg-amber-500/10"
              >
                <span className="min-w-0">
                  <span className="block truncate font-bold text-white">{m.name}</span>
                  <span className="block truncate text-[11px] text-zinc-400">{[m.company, m.phone || m.email].filter(Boolean).join(' · ') || 'Connected'}</span>
                </span>
                <span className="shrink-0 rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-200">
                  {m.category}
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setCategory('all')}
          className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
            category === 'all' ? 'bg-amber-400 text-zinc-950' : 'border border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-amber-400'
          }`}
        >
          All ({counts.all ?? 0})
        </button>
        {CONTACT_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCategory(c.id)}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
              category === c.id ? 'bg-amber-400 text-zinc-950' : 'border border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-amber-400'
            }`}
          >
            {c.plural} ({counts[c.id] ?? 0})
          </button>
        ))}
      </div>

      {/* A-Z Quick Jump Bar */}
      {letters.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1" aria-label="Filter by starting letter">
          <button
            type="button"
            onClick={() => setLetter('ALL')}
            className={`rounded-lg px-2 py-1 text-[11px] font-bold ${
              letter === 'ALL' ? 'bg-emerald-500 text-zinc-950' : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white'
            }`}
          >
            A–Z
          </button>
          {letters.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => { setLetter(l); setQuery(''); }}
              className={`min-w-[1.75rem] rounded-lg px-1.5 py-1 font-mono text-[11px] font-bold ${
                letter === l ? 'bg-emerald-500 text-zinc-950' : 'border border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-emerald-500/50'
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      ) : null}

      {error ? <Notice tone="error">{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
          {contacts.length === 0
            ? 'No connections yet. When someone taps your card, sends a handshake, or you save their card while signed in, they appear here automatically.'
            : 'No connections match this search/filter.'}
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((contact) => {
            const whatsapp = contact.phone ? normalizePhoneForWhatsApp(contact.phone) : '';
            const badge = SOURCE_LABEL[contact.source];
            return (
              <li key={`${contact.source}:${contact.id}`} className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-words text-sm font-bold text-white">{contact.name}</p>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-0.5 break-words text-xs text-zinc-400">
                      {[contact.jobTitle, contact.company, contact.location].filter(Boolean).join(' · ') || 'Connected via Velox NFC'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Category for ${contact.name}`}
                      value={contact.category}
                      disabled={savingId === contact.id}
                      onChange={(e) => changeCategory(contact, e.target.value as ContactCategory)}
                      className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-amber-200 outline-none focus:border-amber-400"
                    >
                      {CONTACT_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    {contact.source === 'saved' ? (
                      <button
                        type="button"
                        onClick={() => remove(contact)}
                        disabled={savingId === contact.id}
                        className="shrink-0 rounded-lg p-2 text-zinc-500 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
                        aria-label={`Remove ${contact.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {contact.phone ? (
                    <a href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`} className={linkClass}>
                      <Phone className="h-3.5 w-3.5 shrink-0" /> Call
                    </a>
                  ) : null}
                  {whatsapp.length >= 10 ? (
                    <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className={linkClass}>
                      <MessageCircle className="h-3.5 w-3.5 shrink-0" /> WhatsApp
                    </a>
                  ) : null}
                  {contact.email ? (
                    <a href={`mailto:${contact.email}`} className={linkClass}>
                      <Mail className="h-3.5 w-3.5 shrink-0" /> Email
                    </a>
                  ) : null}
                  {contact.websiteUrl ? (
                    <a href={contact.websiteUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
                      <Globe className="h-3.5 w-3.5 shrink-0" /> Website
                    </a>
                  ) : null}
                  {contact.slug && !contact.slug.startsWith('vcf-') && !contact.slug.startsWith('hs-') && !contact.slug.startsWith('conn-') ? (
                    <Link href={`/c/${contact.slug}`} className={linkClass}>
                      View card
                    </Link>
                  ) : null}
                </div>
                {contact.source === 'saved' ? (
                  <textarea
                    value={notes[contact.id] ?? ''}
                    onChange={(event) => setNotes((current) => ({ ...current, [contact.id]: event.target.value }))}
                    onBlur={() => saveNote(contact)}
                    maxLength={500}
                    rows={2}
                    placeholder="Private note (saved when you click away)"
                    className="mt-3 w-full resize-y rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-emerald-500/60"
                  />
                ) : contact.notes ? (
                  <p className="mt-2.5 rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3 py-2 text-[11px] text-zinc-300">
                    {contact.notes}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

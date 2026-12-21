'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Globe, Mail, MessageCircle, Phone, Trash2, UsersRound } from 'lucide-react';
import { deleteSavedContactAction, updateSavedContactNotesAction } from '@/app/dashboard/actions';
import { Notice } from '@/components/ui/form';
import type { SavedContact } from '@/lib/platform/workspace';
import { normalizePhoneForWhatsApp } from '@/lib/validators/velox';

const linkClass =
  'inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 hover:border-emerald-500/40 hover:text-emerald-300';

export function SavedContactsList({ initialContacts }: { initialContacts: SavedContact[] }) {
  const [contacts, setContacts] = useState(initialContacts);
  const [notes, setNotes] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialContacts.map((contact) => [contact.id, contact.notes ?? '']))
  );
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const saveNote = async (contact: SavedContact) => {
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

  const remove = async (contact: SavedContact) => {
    if (!window.confirm(`Remove ${contact.full_name} from your saved contacts?`)) return;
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
    <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl sm:p-6">
      <h2 className="flex items-center gap-2 text-base font-bold text-white">
        <UsersRound className="h-5 w-5 shrink-0 text-emerald-400" />
        Saved contacts
      </h2>
      <p className="text-xs text-zinc-400">
        Founders whose Velox cards you saved. Tap someone&apos;s card while signed in and choose “Save to my Velox contacts”.
      </p>

      {error ? (
        <div className="mt-4">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}

      {contacts.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
          No saved contacts yet.
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
          {contacts.map((contact) => {
            const whatsapp = contact.phone ? normalizePhoneForWhatsApp(contact.phone) : '';
            return (
              <li key={contact.id} className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-bold text-white">{contact.full_name}</p>
                    <p className="break-words text-xs text-zinc-400">
                      {[contact.job_title, contact.business_name, contact.location].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(contact)}
                    disabled={savingId === contact.id}
                    className="shrink-0 rounded-lg p-2 text-zinc-500 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
                    aria-label={`Remove ${contact.full_name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {contact.phone ? (
                    <a href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`} className={linkClass}>
                      <Phone className="h-3.5 w-3.5 shrink-0" />
                      Call
                    </a>
                  ) : null}
                  {whatsapp.length >= 10 ? (
                    <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className={linkClass}>
                      <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                      WhatsApp
                    </a>
                  ) : null}
                  {contact.email ? (
                    <a href={`mailto:${contact.email}`} className={linkClass}>
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      Email
                    </a>
                  ) : null}
                  {contact.website_url ? (
                    <a href={contact.website_url} target="_blank" rel="noopener noreferrer" className={linkClass}>
                      <Globe className="h-3.5 w-3.5 shrink-0" />
                      Website
                    </a>
                  ) : null}
                  {contact.slug ? (
                    <Link href={`/c/${contact.slug}`} className={linkClass}>
                      View card
                    </Link>
                  ) : null}
                </div>
                <textarea
                  value={notes[contact.id] ?? ''}
                  onChange={(event) => setNotes((current) => ({ ...current, [contact.id]: event.target.value }))}
                  onBlur={() => saveNote(contact)}
                  maxLength={500}
                  rows={2}
                  placeholder="Private note (saved when you click away)"
                  className="mt-3 w-full resize-y rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-emerald-500/60"
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { Globe2 } from 'lucide-react';
import { updateDirectoryListingAction } from '@/app/dashboard/profile-actions';
import { Field, Notice, PrimaryButton, TextArea, TextInput } from '@/components/ui/form';
import type { DirectoryListing } from '@/types/platform';

export function DirectoryOptIn({
  listing,
  defaults,
}: {
  listing: DirectoryListing | null;
  defaults: { industry: string; city: string; bio: string };
}) {
  const [isListed, setIsListed] = useState(listing?.is_listed ?? false);
  const [industry, setIndustry] = useState(listing?.industry ?? defaults.industry);
  const [city, setCity] = useState(listing?.city ?? defaults.city);
  const [bio, setBio] = useState(listing?.bio ?? defaults.bio.slice(0, 300));
  const [tags, setTags] = useState((listing?.tags ?? []).join(', '));
  const [touched, setTouched] = useState(false);

  // Until there is a listing, prefill from the card and follow card edits made on this page.
  useEffect(() => {
    if (listing || touched) return;
    setIndustry(defaults.industry);
    setCity(defaults.city);
    setBio(defaults.bio.slice(0, 300));
  }, [listing, touched, defaults.industry, defaults.city, defaults.bio]);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [saving, startSaving] = useTransition();

  return (
    <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Globe2 className="h-5 w-5 shrink-0 text-emerald-400" />
            Founder directory
          </h2>
          <p className="text-xs text-zinc-400">
            Let other founders find you by name, industry, city or tags in the{' '}
            <Link href="/directory" className="font-semibold text-emerald-400 hover:text-emerald-300">
              public directory
            </Link>
            . Only what you enter here and your card name, role and photo are shown.
          </p>
        </div>
      </div>

      <form
        className="mt-5 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setFeedback(null);
          startSaving(async () => {
            const result = await updateDirectoryListingAction({
              is_listed: isListed,
              industry,
              city,
              bio,
              tags: tags
                .split(',')
                .map((tag) => tag.trim())
                .filter(Boolean),
            });
            if (!result.ok) setFeedback({ tone: 'error', text: result.error });
            else
              setFeedback({
                tone: 'success',
                text: result.data.is_listed ? 'You are listed in the founder directory.' : 'You are not listed in the directory.',
              });
          });
        }}
      >
        <label className="flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/70 px-4 py-3 text-sm text-zinc-200">
          <input
            type="checkbox"
            checked={isListed}
            onChange={(event) => setIsListed(event.target.checked)}
            className="h-4 w-4 shrink-0 accent-emerald-500"
          />
          List me in the founder directory
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Industry">
            <TextInput value={industry} onChange={(e) => {
                setTouched(true);
                setIndustry(e.target.value);
              }} maxLength={80} />
          </Field>
          <Field label="City">
            <TextInput value={city} onChange={(e) => {
                setTouched(true);
                setCity(e.target.value);
              }} maxLength={80} />
          </Field>
        </div>
        <Field label="One-line pitch">
          <TextArea value={bio} onChange={(e) => {
                setTouched(true);
                setBio(e.target.value);
              }} maxLength={300} />
        </Field>
        <Field label="Tags" hint="Comma separated, up to 8. For example: packaging, exports, b2b">
          <TextInput value={tags} onChange={(e) => {
                setTouched(true);
                setTags(e.target.value);
              }} />
        </Field>
        {feedback ? <Notice tone={feedback.tone}>{feedback.text}</Notice> : null}
        <PrimaryButton type="submit" pending={saving} className="w-full sm:w-auto">
          Save directory listing
        </PrimaryButton>
      </form>
    </section>
  );
}

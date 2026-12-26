'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, FileText, Trash2, Upload, UserRound } from 'lucide-react';
import {
  addFileLinkAction,
  createMediaUploadAction,
  setProfileMediaAction,
  updateProfileAction,
} from '@/app/dashboard/profile-actions';
import { CardLinksEditor, newLinkRow, prepareLinks, rowsFromLinks } from '@/components/dashboard/CardLinksEditor';
import { Field, Notice, PrimaryButton, SecondaryButton, TextArea, TextInput } from '@/components/ui/form';
import { MAX_LINK_LABEL } from '@/lib/card-links';
import { uploadToSignedTarget } from '@/lib/uploads/signed-upload';
import { ALLOWED_CATALOG_MIME_TYPES, MEDIA_MAX_BYTES } from '@/lib/validators/velox';
import type { VendorProfile } from '@/types/velox';

type Feedback = { tone: 'success' | 'error'; text: string } | null;

const TEXT_FIELDS = [
  'full_name',
  'business_name',
  'job_title',
  'bio',
  'phone',
  'whatsapp_number',
  'email',
  'website_url',
  'linkedin_handle',
  'instagram_handle',
  'location',
  'industry',
  'upi_id',
  'catalog_pdf_url',
] as const;
type TextField = (typeof TEXT_FIELDS)[number];

function initialValues(profile: VendorProfile): Record<TextField, string> {
  return Object.fromEntries(TEXT_FIELDS.map((key) => [key, (profile[key] as string | null | undefined) ?? ''])) as Record<
    TextField,
    string
  >;
}

export function ProfileEditor({
  profile: initialProfile,
  clientId,
  onProfileSaved,
}: {
  profile: VendorProfile;
  clientId?: string;
  onProfileSaved?: (profile: VendorProfile) => void;
}) {
  const router = useRouter();
  const [profile, setProfile] = useState(initialProfile);
  const [values, setValues] = useState(() => initialValues(initialProfile));
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [saving, startSaving] = useTransition();
  const [uploading, setUploading] = useState<'avatar_url' | 'catalog_pdf_url' | 'link_file' | null>(null);
  const [linkRows, setLinkRows] = useState(() => rowsFromLinks(initialProfile.links));
  const [linkErrorKey, setLinkErrorKey] = useState<string | null>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const catalogInput = useRef<HTMLInputElement>(null);

  const set = (key: TextField) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [key]: event.target.value }));

  const uploadMedia = async (field: 'avatar_url' | 'catalog_pdf_url', file: File | undefined) => {
    if (!file) return;
    if (file.size > MEDIA_MAX_BYTES) {
      setFeedback({ tone: 'error', text: 'Files can be at most 10 MB.' });
      return;
    }
    setUploading(field);
    setFeedback(null);
    try {
      const slot = await createMediaUploadAction(field === 'avatar_url' ? 'avatar' : 'catalog', {
        name: file.name,
        type: file.type,
        size: file.size,
      }, clientId);
      if (!slot.ok) throw new Error(slot.error);
      const path = await uploadToSignedTarget(slot.data, file);
      const saved = await setProfileMediaAction({ field, path }, clientId);
      if (!saved.ok) throw new Error(saved.error);
      setProfile(saved.data);
      setValues((current) => ({ ...current, catalog_pdf_url: saved.data.catalog_pdf_url ?? '' }));
      onProfileSaved?.(saved.data);
      setFeedback({ tone: 'success', text: field === 'avatar_url' ? 'Photo updated.' : 'Catalog PDF uploaded.' });
      router.refresh();
    } catch (error) {
      setFeedback({ tone: 'error', text: error instanceof Error ? error.message : 'Upload failed.' });
    } finally {
      setUploading(null);
    }
  };

  const removeMedia = async (field: 'avatar_url' | 'catalog_pdf_url') => {
    setUploading(field);
    setFeedback(null);
    try {
      const saved = await setProfileMediaAction({ field, path: null }, clientId);
      if (!saved.ok) throw new Error(saved.error);
      setProfile(saved.data);
      setValues((current) => ({ ...current, catalog_pdf_url: saved.data.catalog_pdf_url ?? '' }));
      onProfileSaved?.(saved.data);
      router.refresh();
    } catch (error) {
      setFeedback({ tone: 'error', text: error instanceof Error ? error.message : 'Could not remove the file.' });
    } finally {
      setUploading(null);
    }
  };

  // A file for the card's links is stored and added to the card straight away.
  const uploadLinkFile = async (file: File) => {
    if (file.size > MEDIA_MAX_BYTES) {
      setFeedback({ tone: 'error', text: 'Files can be at most 10 MB.' });
      return;
    }
    if (!(ALLOWED_CATALOG_MIME_TYPES as readonly string[]).includes(file.type)) {
      setFeedback({ tone: 'error', text: 'Share a PDF or a photo (PNG, JPEG or WEBP).' });
      return;
    }
    setUploading('link_file');
    setFeedback(null);
    try {
      const slot = await createMediaUploadAction('file', { name: file.name, type: file.type, size: file.size }, clientId);
      if (!slot.ok) throw new Error(slot.error);
      const path = await uploadToSignedTarget(slot.data, file);
      const label = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, MAX_LINK_LABEL);
      const saved = await addFileLinkAction({ path, label }, clientId);
      if (!saved.ok) throw new Error(saved.error);
      setProfile(saved.data);
      onProfileSaved?.(saved.data);
      const added = saved.data.links[saved.data.links.length - 1];
      if (added) setLinkRows((rows) => [...rows, newLinkRow(added)]);
      setFeedback({ tone: 'success', text: `“${added?.label ?? file.name}” is on your card now. Rename or move it below.` });
      router.refresh();
    } catch (error) {
      setFeedback({ tone: 'error', text: error instanceof Error ? error.message : 'Upload failed.' });
    } finally {
      setUploading(null);
    }
  };

  const initials = profile.full_name
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-emerald-500/40 bg-zinc-800 text-2xl font-bold text-emerald-300">
          {profile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.avatar_url} alt={profile.full_name} className="h-full w-full object-cover" />
          ) : initials ? (
            initials
          ) : (
            <UserRound className="h-8 w-8" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-white">{clientId ? 'Client profile' : 'Your card'}</h2>
          <p className="text-xs text-zinc-400">{clientId ? 'Changes appear on the public card page immediately.' : 'What people see when they tap your Velox card.'}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <SecondaryButton type="button" pending={uploading === 'avatar_url'} onClick={() => avatarInput.current?.click()}>
              <Camera className="h-3.5 w-3.5 shrink-0" />
              {profile.avatar_url ? 'Change photo' : 'Add photo'}
            </SecondaryButton>
            {profile.avatar_url ? (
              <SecondaryButton type="button" disabled={uploading !== null} onClick={() => removeMedia('avatar_url')}>
                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                Remove
              </SecondaryButton>
            ) : null}
            <input
              ref={avatarInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => {
                void uploadMedia('avatar_url', event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </div>
        </div>
      </div>

      <form
        className="mt-6 space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          setFeedback(null);
          const prepared = prepareLinks(linkRows);
          setLinkErrorKey(prepared.errorKey);
          if (prepared.error) {
            setFeedback({ tone: 'error', text: prepared.error });
            return;
          }
          startSaving(async () => {
            const result = await updateProfileAction({ ...values, links: prepared.links }, clientId);
            if (!result.ok) {
              setFeedback({ tone: 'error', text: result.error });
              return;
            }
            const leftDirectMode = profile.tap_mode !== 'hub' && result.data.tap_mode === 'hub';
            setProfile(result.data);
            setValues(initialValues(result.data));
            setLinkRows(rowsFromLinks(result.data.links));
            onProfileSaved?.(result.data);
            setFeedback({
              tone: 'success',
              text: leftDirectMode
                ? 'Card saved. Taps open your full card again, because the link your tap mode used is no longer on it.'
                : 'Card saved. Taps show the new details right away.',
            });
            router.refresh();
          });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <TextInput value={values.full_name} onChange={set('full_name')} required />
          </Field>
          <Field label="Business name">
            <TextInput value={values.business_name} onChange={set('business_name')} />
          </Field>
          <Field label="Role">
            <TextInput value={values.job_title} onChange={set('job_title')} placeholder="Founder & CEO" />
          </Field>
          <Field label="Industry">
            <TextInput value={values.industry} onChange={set('industry')} placeholder="Packaging, SaaS, Textiles…" />
          </Field>
        </div>
        <Field label="Short bio">
          <TextArea value={values.bio} onChange={set('bio')} maxLength={500} placeholder="What you do and who you help." />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone">
            <TextInput value={values.phone} onChange={set('phone')} type="tel" placeholder="+91 98765 43210" />
          </Field>
          <Field label="WhatsApp" hint="Leave empty to use your phone number.">
            <TextInput value={values.whatsapp_number} onChange={set('whatsapp_number')} type="tel" />
          </Field>
          <Field label="Email shown on card">
            <TextInput value={values.email} onChange={set('email')} type="email" placeholder="you@company.com" />
          </Field>
          <Field label="Website">
            <TextInput value={values.website_url} onChange={set('website_url')} type="url" placeholder="https://" />
          </Field>
          <Field label="LinkedIn">
            <TextInput value={values.linkedin_handle} onChange={set('linkedin_handle')} placeholder="Profile link or handle" />
          </Field>
          <Field label="Instagram">
            <TextInput value={values.instagram_handle} onChange={set('instagram_handle')} placeholder="@handle" />
          </Field>
          <Field label="City / location">
            <TextInput value={values.location} onChange={set('location')} placeholder="Ahmedabad, Gujarat" />
          </Field>
          <Field label="UPI ID">
            <TextInput value={values.upi_id} onChange={set('upi_id')} placeholder="name@bank" />
          </Field>
        </div>

        <Field label="Catalog PDF" hint="Upload a PDF (up to 10 MB) or paste a link to one.">
          <div className="flex flex-col gap-2 sm:flex-row">
            <TextInput
              value={values.catalog_pdf_url}
              onChange={set('catalog_pdf_url')}
              type="url"
              placeholder="https://…/catalog.pdf"
              className="sm:flex-1"
            />
            <div className="flex shrink-0 gap-2">
              <SecondaryButton type="button" pending={uploading === 'catalog_pdf_url'} onClick={() => catalogInput.current?.click()}>
                <Upload className="h-3.5 w-3.5 shrink-0" />
                Upload PDF
              </SecondaryButton>
              {profile.catalog_pdf_url ? (
                <a
                  href={profile.catalog_pdf_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  View
                </a>
              ) : null}
            </div>
          </div>
          <input
            ref={catalogInput}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(event) => {
              void uploadMedia('catalog_pdf_url', event.target.files?.[0]);
              event.target.value = '';
            }}
          />
        </Field>

        <CardLinksEditor
          rows={linkRows}
          onChange={(rows) => {
            setLinkRows(rows);
            setLinkErrorKey(null);
          }}
          onUploadFile={(file) => void uploadLinkFile(file)}
          uploading={uploading === 'link_file'}
          errorKey={linkErrorKey}
        />

        {feedback ? <Notice tone={feedback.tone}>{feedback.text}</Notice> : null}
        <PrimaryButton type="submit" pending={saving} className="w-full sm:w-auto">
          Save card
        </PrimaryButton>
      </form>
    </section>
  );
}

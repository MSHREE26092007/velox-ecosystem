'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, FileText, FolderOpen, Globe, Plus, Trash2, Upload, UserRound } from 'lucide-react';
import {
  addFileLinkAction,
  createMediaUploadAction,
  setProfileMediaAction,
  updateProfileAction,
} from '@/app/dashboard/profile-actions';
import { CardLinksEditor, newLinkRow, prepareLinks, rowsFromLinks } from '@/components/dashboard/CardLinksEditor';
import { CardLinkIcon } from '@/components/profile/CardLinks';
import { Field, Notice, PrimaryButton, SecondaryButton, TextArea, TextInput } from '@/components/ui/form';
import {
  isFolderUrl,
  isGoogleDriveUrl,
  MAX_CARD_LINKS,
  MAX_LINK_LABEL,
  normalizeLinkUrl,
} from '@/lib/card-links';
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

        {/* Multiple Websites (Website 1 primary + Website 2, Website 3, etc.) */}
        <div className="space-y-3 rounded-2xl border border-zinc-800/90 bg-zinc-950/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-200">
                <Globe className="h-3.5 w-3.5 text-cyan-400" />
                Websites
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Add your primary website and extra websites for different products, brands, or stores.
              </p>
            </div>
            <button
              type="button"
              disabled={linkRows.length >= MAX_CARD_LINKS}
              onClick={() => {
                const count = linkRows.filter((r) => r.group === 'website').length;
                setLinkRows((rows) => [
                  ...rows,
                  newLinkRow({
                    label: `Website ${count + 2}`,
                    placeholder: 'yourproduct.com',
                    group: 'website',
                  }),
                ]);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Website {linkRows.filter((r) => r.group === 'website').length + 2}
            </button>
          </div>

          <Field label="Website 1 (Primary)">
            <TextInput
              value={values.website_url}
              onChange={set('website_url')}
              onBlur={() => {
                if (values.website_url.trim()) {
                  setValues((current) => ({ ...current, website_url: normalizeLinkUrl(current.website_url) }));
                }
              }}
              type="text"
              inputMode="url"
              placeholder="https://yourcompany.com"
              className="font-mono text-xs"
            />
          </Field>

          {linkRows
            .filter((row) => row.group === 'website')
            .map((row, idx) => (
              <div
                key={row.key}
                className={`rounded-xl border p-3 ${
                  row.key === linkErrorKey ? 'border-red-500/60 bg-red-500/5' : 'border-zinc-800 bg-zinc-900/60'
                }`}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2 sm:w-44">
                    <CardLinkIcon url={row.url} label={row.label} kind="website" size="sm" />
                    <TextInput
                      aria-label={`Website ${idx + 2} label`}
                      value={row.label}
                      maxLength={MAX_LINK_LABEL}
                      placeholder={`Website ${idx + 2}`}
                      onChange={(e) =>
                        setLinkRows((rows) =>
                          rows.map((item) => (item.key === row.key ? { ...item, label: e.target.value } : item))
                        )
                      }
                      className="min-w-0 flex-1 text-xs"
                    />
                  </div>
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <TextInput
                      aria-label={`Website ${idx + 2} address`}
                      value={row.url}
                      type="text"
                      inputMode="url"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      autoFocus={!row.url}
                      placeholder={row.placeholder ?? 'https://product2.com'}
                      onChange={(e) =>
                        setLinkRows((rows) =>
                          rows.map((item) => (item.key === row.key ? { ...item, url: e.target.value } : item))
                        )
                      }
                      onBlur={() => {
                        if (!row.url.trim()) return;
                        const normalized = normalizeLinkUrl(row.url);
                        setLinkRows((rows) =>
                          rows.map((item) => (item.key === row.key ? { ...item, url: normalized } : item))
                        );
                      }}
                      className="min-w-0 flex-1 font-mono text-xs"
                    />
                    <button
                      type="button"
                      aria-label={`Remove Website ${idx + 2}`}
                      onClick={() => setLinkRows((rows) => rows.filter((item) => item.key !== row.key))}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 transition hover:border-red-500/50 hover:text-red-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
        </div>

        <Field
          label="Catalog PDF, Google Drive, or Folder"
          hint="Upload a PDF (up to 10 MB), or paste a Google Drive file/folder link or Dropbox/OneDrive folder link."
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <CardLinkIcon
                url={values.catalog_pdf_url}
                label={values.catalog_pdf_url ? '' : 'Catalog PDF'}
                kind={
                  isFolderUrl(values.catalog_pdf_url)
                    ? 'folder'
                    : isGoogleDriveUrl(values.catalog_pdf_url)
                      ? 'drive'
                      : 'document'
                }
                size="sm"
              />
              <TextInput
                value={values.catalog_pdf_url}
                onChange={set('catalog_pdf_url')}
                onBlur={() => {
                  if (values.catalog_pdf_url.trim()) {
                    setValues((current) => ({ ...current, catalog_pdf_url: normalizeLinkUrl(current.catalog_pdf_url) }));
                  }
                }}
                type="text"
                inputMode="url"
                placeholder="https://drive.google.com/drive/folders/… or catalog.pdf"
                className="min-w-0 flex-1 font-mono text-xs"
              />
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <SecondaryButton type="button" pending={uploading === 'catalog_pdf_url'} onClick={() => catalogInput.current?.click()}>
                <Upload className="h-3.5 w-3.5 shrink-0" />
                Upload PDF
              </SecondaryButton>
              <SecondaryButton
                type="button"
                disabled={linkRows.length >= MAX_CARD_LINKS}
                onClick={() =>
                  setLinkRows((rows) => [
                    ...rows,
                    newLinkRow({
                      label: 'Catalog Folder',
                      placeholder: 'drive.google.com/drive/folders/…',
                    }),
                  ])
                }
              >
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                Add Drive folder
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

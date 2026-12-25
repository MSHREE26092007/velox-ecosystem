'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import {
  checkSlugAction,
  createBuyerWorkspaceAction,
  createWorkspaceAction,
  updatePendingSubmissionAction,
} from '@/app/onboarding/actions';
import { Field, Notice, PrimaryButton, TextArea, TextInput } from '@/components/ui/form';
import {
  buildVeloxCardUrl,
  getUtf8ByteLength,
  MAX_SLUG_LENGTH,
  NTAG213_MAX_URL_BYTES,
  ntag213SlugSchema,
  suggestSlug,
} from '@/lib/validators/velox';

type SlugCheck = { state: 'idle' | 'checking' | 'available' | 'taken' | 'invalid'; message?: string };

export interface OnboardingInitialValues {
  full_name?: string;
  business_name?: string;
  job_title?: string;
  phone?: string;
  whatsapp_number?: string;
  email?: string;
  bio?: string;
  website_url?: string;
  linkedin_handle?: string;
  instagram_handle?: string;
  location?: string;
  industry?: string;
  upi_id?: string;
  slug?: string;
}

export function OnboardingForm({
  defaultName,
  purchase,
  mode = 'submit',
  initialValues,
}: {
  defaultName: string;
  purchase?: { order: string; email: string };
  /** submit: new customer request; pending: edit details while awaiting founder approval; founder: admin self-card */
  mode?: 'submit' | 'pending' | 'founder';
  initialValues?: OnboardingInitialValues;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initialValues?.full_name ?? defaultName);
  const [businessName, setBusinessName] = useState(initialValues?.business_name ?? '');
  const [jobTitle, setJobTitle] = useState(initialValues?.job_title ?? '');
  const [phone, setPhone] = useState(initialValues?.phone ?? '');
  const [whatsapp, setWhatsapp] = useState(initialValues?.whatsapp_number ?? '');
  const [cardEmail, setCardEmail] = useState(initialValues?.email ?? '');
  const [location, setLocation] = useState(initialValues?.location ?? '');
  const [industry, setIndustry] = useState(initialValues?.industry ?? '');
  const [websiteUrl, setWebsiteUrl] = useState(initialValues?.website_url ?? '');
  const [linkedin, setLinkedin] = useState(initialValues?.linkedin_handle ?? '');
  const [instagram, setInstagram] = useState(initialValues?.instagram_handle ?? '');
  const [upiId, setUpiId] = useState(initialValues?.upi_id ?? '');
  const [bio, setBio] = useState(initialValues?.bio ?? '');
  const [slug, setSlug] = useState(initialValues?.slug ?? suggestSlug(defaultName));
  const [slugEdited, setSlugEdited] = useState(Boolean(initialValues?.slug));
  const [slugCheck, setSlugCheck] = useState<SlugCheck>({ state: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!slugEdited) setSlug(suggestSlug(businessName || fullName));
  }, [businessName, fullName, slugEdited]);

  useEffect(() => {
    const parsed = ntag213SlugSchema.safeParse(slug);
    if (!parsed.success) {
      setSlugCheck({ state: slug ? 'invalid' : 'idle', message: parsed.error.issues[0]?.message });
      return;
    }
    setSlugCheck({ state: 'checking' });
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await checkSlugAction(parsed.data, Boolean(purchase));
      if (cancelled) return;
      if (!result.ok) setSlugCheck({ state: 'invalid', message: result.error });
      else setSlugCheck({ state: result.data.available ? 'available' : 'taken' });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [slug, purchase]);

  const cardUrl = buildVeloxCardUrl(slug || 'your-name');
  const bytes = getUtf8ByteLength(cardUrl);
  const isEditingPending = mode === 'pending';

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        setSavedNotice(null);
        startTransition(async () => {
          const values = {
            full_name: fullName,
            business_name: businessName,
            job_title: jobTitle,
            phone,
            whatsapp_number: whatsapp,
            email: cardEmail,
            bio,
            website_url: websiteUrl,
            linkedin_handle: linkedin,
            instagram_handle: instagram,
            location,
            industry,
            upi_id: upiId,
            slug,
          };
          if (purchase) {
            const result = await createBuyerWorkspaceAction(purchase.order, purchase.email, values);
            if (result.ok) router.push(`/owner/clients/${result.data}`);
            else setError(result.error);
            return;
          }
          const result = isEditingPending
            ? await updatePendingSubmissionAction(values)
            : await createWorkspaceAction(values);
          if (!result.ok) {
            setError(result.error);
            return;
          }
          if (isEditingPending) {
            setSavedNotice('Updated and synced to the Velox Connect admin team.');
          }
          router.refresh();
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={purchase ? 'Client name' : 'Your full name'}>
          <TextInput value={fullName} onChange={(e) => setFullName(e.target.value)} required autoComplete="name" />
        </Field>
        <Field label="Business name">
          <TextInput
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder="Shree Groups"
            autoComplete="organization"
          />
        </Field>
        <Field label="Role / title">
          <TextInput value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Founder & CEO" />
        </Field>
        <Field label="Phone">
          <TextInput
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            type="tel"
            placeholder="+91 98765 43210"
            autoComplete="tel"
          />
        </Field>
      </div>

      <Field
        label="Requested card address"
        hint={`Letters, numbers and hyphens, up to ${MAX_SLUG_LENGTH} characters, so the link fits on the NFC chip.`}
      >
        <div className="flex items-center overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 focus-within:border-emerald-500/70 focus-within:ring-2 focus-within:ring-emerald-500/20">
          <span className="shrink-0 select-none pl-3.5 text-sm text-zinc-500">/c/</span>
          <input
            value={slug}
            onChange={(e) => {
              setSlugEdited(true);
              setSlug(e.target.value.toLowerCase().replace(/\s+/g, '-'));
            }}
            maxLength={MAX_SLUG_LENGTH}
            required
            spellCheck={false}
            autoCapitalize="none"
            className="min-w-0 flex-1 bg-transparent py-2.5 pl-0.5 pr-3 text-sm text-zinc-100 outline-none"
          />
          <span className="flex shrink-0 items-center pr-3">
            {slugCheck.state === 'checking' ? <Loader2 className="h-4 w-4 animate-spin text-zinc-500" /> : null}
            {slugCheck.state === 'available' ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : null}
            {slugCheck.state === 'taken' || slugCheck.state === 'invalid' ? (
              <XCircle className="h-4 w-4 text-red-400" />
            ) : null}
          </span>
        </div>
      </Field>
      <div className="-mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="break-all font-mono text-zinc-400">{cardUrl}</span>
        <span className={bytes > NTAG213_MAX_URL_BYTES ? 'text-red-400' : 'text-zinc-500'}>
          {bytes}/{NTAG213_MAX_URL_BYTES} bytes
        </span>
      </div>

      {!purchase ? (
        <details className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4" open={isEditingPending}>
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Extra details for your card (optional)
          </summary>
          <p className="mt-1 text-xs text-zinc-500">
            Everything you enter here is sent straight to the Velox Connect founder to review and load onto your NFC card.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="WhatsApp number">
              <TextInput
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                type="tel"
                placeholder="+91 98765 43210"
              />
            </Field>
            <Field label="Email shown on card">
              <TextInput
                value={cardEmail}
                onChange={(e) => setCardEmail(e.target.value)}
                type="email"
                placeholder="you@company.com"
              />
            </Field>
            <Field label="City / location">
              <TextInput value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Chennai, Tamil Nadu" />
            </Field>
            <Field label="Industry">
              <TextInput value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="Consulting / Retail" />
            </Field>
            <Field label="Website">
              <TextInput value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://example.com" />
            </Field>
            <Field label="UPI ID">
              <TextInput value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="name@okaxis" />
            </Field>
            <Field label="LinkedIn handle or URL">
              <TextInput value={linkedin} onChange={(e) => setLinkedin(e.target.value)} placeholder="in/your-name" />
            </Field>
            <Field label="Instagram handle or URL">
              <TextInput value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@yourbrand" />
            </Field>
          </div>
          <div className="mt-4">
            <Field label="Short bio">
              <TextArea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={500} placeholder="What you do and how people can reach you." />
            </Field>
          </div>
        </details>
      ) : null}

      {slugCheck.state === 'taken' ? <Notice tone="error">That card address is taken. Try another.</Notice> : null}
      {slugCheck.state === 'invalid' && slugCheck.message ? <Notice tone="error">{slugCheck.message}</Notice> : null}
      {savedNotice ? <Notice tone="success">{savedNotice}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      {purchase ? (
        <label className="flex items-start gap-2 break-all text-sm text-zinc-300">
          <input type="checkbox" required className="mt-1" />
          The buyer approved publishing {purchase.email} and these details.
        </label>
      ) : null}
      <PrimaryButton
        type="submit"
        pending={pending}
        disabled={slugCheck.state === 'taken' || slugCheck.state === 'invalid'}
        className="w-full"
      >
        {purchase
          ? 'Create client profile'
          : isEditingPending
            ? 'Update submitted details'
            : mode === 'founder'
              ? 'Create my founder card'
              : 'Submit details for approval'}
      </PrimaryButton>
    </form>
  );
}

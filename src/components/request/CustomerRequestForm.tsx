'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FolderOpen,
  Globe,
  Loader2,
  Plus,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  CardLinksEditor,
  newLinkRow,
  prepareLinks,
  type LinkRow,
} from '@/components/dashboard/CardLinksEditor';
import { CardLinkIcon } from '@/components/profile/CardLinks';
import { Field, Notice, PrimaryButton, SecondaryButton, TextArea, TextInput } from '@/components/ui/form';
import {
  isFolderUrl,
  isGoogleDriveUrl,
  MAX_CARD_LINKS,
  MAX_LINK_LABEL,
  normalizeLinkUrl,
} from '@/lib/card-links';
import {
  buildVeloxCardUrl,
  getUtf8ByteLength,
  MAX_SLUG_LENGTH,
  NTAG213_MAX_URL_BYTES,
  ntag213SlugSchema,
  suggestSlug,
} from '@/lib/validators/velox';

type SlugCheck = { state: 'idle' | 'checking' | 'available' | 'taken' | 'invalid'; message?: string };

interface SubmittedResult {
  referenceCode: string;
  requestedSlug: string;
  fullName: string;
}

export function CustomerRequestForm() {
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [industry, setIndustry] = useState('');
  const [location, setLocation] = useState('');
  const [bio, setBio] = useState('');

  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [upiId, setUpiId] = useState('');

  const [linkedin, setLinkedin] = useState('');
  const [instagram, setInstagram] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [catalogUrl, setCatalogUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [companyFax, setCompanyFax] = useState('');

  const [linkRows, setLinkRows] = useState<LinkRow[]>([]);
  const [linkErrorKey, setLinkErrorKey] = useState<string | null>(null);

  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [slugCheck, setSlugCheck] = useState<SlugCheck>({ state: 'idle' });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedResult | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    if (!slugEdited && (businessName || fullName)) {
      setSlug(suggestSlug(businessName || fullName));
    }
  }, [businessName, fullName, slugEdited]);

  useEffect(() => {
    if (!slug) {
      setSlugCheck({ state: 'idle' });
      return;
    }
    const parsed = ntag213SlugSchema.safeParse(slug);
    if (!parsed.success) {
      setSlugCheck({ state: 'invalid', message: parsed.error.issues[0]?.message });
      return;
    }
    setSlugCheck({ state: 'checking' });
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/check-slug?slug=${encodeURIComponent(parsed.data)}`);
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok || !data.ok) {
          setSlugCheck({ state: 'invalid', message: data.error || 'Could not check address.' });
        } else {
          setSlugCheck({ state: data.available ? 'available' : 'taken' });
        }
      } catch {
        if (!cancelled) setSlugCheck({ state: 'idle' });
      }
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [slug]);

  const cardUrl = buildVeloxCardUrl(slug || 'your-name');
  const bytes = getUtf8ByteLength(cardUrl);
  const extraWebsiteRows = linkRows.filter((row) => row.group === 'website');

  const handleCopyRef = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      window.prompt('Copy your reference code:', code);
    }
  };

  const resetForm = () => {
    setSubmitted(null);
    setError(null);
    setFullName('');
    setBusinessName('');
    setJobTitle('');
    setIndustry('');
    setLocation('');
    setBio('');
    setPhone('');
    setWhatsapp('');
    setOwnerEmail('');
    setContactEmail('');
    setUpiId('');
    setLinkedin('');
    setInstagram('');
    setWebsiteUrl('');
    setCatalogUrl('');
    setNotes('');
    setCompanyFax('');
    setLinkRows([]);
    setLinkErrorKey(null);
    setSlug('');
    setSlugEdited(false);
    setSlugCheck({ state: 'idle' });
  };

  if (submitted) {
    return (
      <section className="rounded-3xl border border-emerald-500/40 bg-zinc-900/80 p-6 text-center shadow-2xl backdrop-blur-md sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h2 className="mt-4 text-2xl font-extrabold text-white">Request Submitted!</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-zinc-300">
          Thank you, <span className="font-semibold text-white">{submitted.fullName}</span>. Your card details have been sent securely to the Velox Connect founder for approval and NFC programming.
        </p>

        <div className="mx-auto mt-6 max-w-sm space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/80 p-5 text-left">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Reference Code</p>
              <p className="mt-0.5 font-mono text-xl font-extrabold tracking-wider text-emerald-300">
                {submitted.referenceCode}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopyRef(submitted.referenceCode)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              {copiedRef ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedRef ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="border-t border-zinc-800 pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Requested Card URL</p>
            <p className="mt-0.5 break-all font-mono text-xs text-cyan-200">
              {buildVeloxCardUrl(submitted.requestedSlug)}
            </p>
          </div>
        </div>

        <p className="mx-auto mt-5 max-w-md text-xs text-zinc-400">
          Share your reference code with Velox Connect when picking up your card or confirming your order.
        </p>

        <button
          type="button"
          onClick={resetForm}
          className="mt-6 inline-flex items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
        >
          Submit another card request
        </button>
      </section>
    );
  }

  return (
    <form
      className="space-y-6 rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-2xl backdrop-blur-md sm:p-7"
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        setLinkErrorKey(null);

        const prepared = prepareLinks(linkRows);
        setLinkErrorKey(prepared.errorKey);
        if (prepared.error) {
          setError(prepared.error);
          return;
        }

        if (slugCheck.state === 'taken') {
          setError(`The card address /c/${slug} is already taken. Please choose another one.`);
          return;
        }

        setSubmitting(true);
        try {
          const res = await fetch('/api/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              full_name: fullName,
              business_name: businessName,
              job_title: jobTitle,
              industry,
              location,
              bio,
              phone,
              whatsapp_number: whatsapp,
              owner_email: ownerEmail,
              contact_email: contactEmail || ownerEmail,
              upi_id: upiId,
              linkedin_handle: linkedin,
              instagram_handle: instagram,
              website_url: websiteUrl.trim() ? normalizeLinkUrl(websiteUrl) : '',
              catalog_pdf_url: catalogUrl.trim() ? normalizeLinkUrl(catalogUrl) : '',
              links: prepared.links,
              requested_slug: slug.trim().toLowerCase(),
              notes,
              company_fax: companyFax,
            }),
          });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            setError(data.error || 'Could not submit your request. Please check your details and try again.');
            return;
          }
          setSubmitted({
            referenceCode: data.referenceCode,
            requestedSlug: data.requestedSlug,
            fullName: fullName.trim(),
          });
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch {
          setError('Network error while submitting your request. Please check your internet and try again.');
        } finally {
          setSubmitting(false);
        }
      }}
    >
      {/* Hidden honeypot against automated bots */}
      <input
        type="text"
        name="company_fax"
        value={companyFax}
        onChange={(e) => setCompanyFax(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />

      {/* Section 1: Identity */}
      <div className="space-y-4">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-300">1. Identity &amp; Business</h2>
          <p className="mt-0.5 text-xs text-zinc-400">Shown at the top of your digital card when someone taps it.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name *">
            <TextInput
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Aarav Mehta"
              required
              autoComplete="name"
            />
          </Field>
          <Field label="Business / Company name">
            <TextInput
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="e.g. Shree Groups"
              autoComplete="organization"
            />
          </Field>
          <Field label="Role / Title">
            <TextInput
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="e.g. Founder & CEO"
            />
          </Field>
          <Field label="Industry">
            <TextInput
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="e.g. Packaging, SaaS, Retail"
            />
          </Field>
          <Field label="City / Location">
            <TextInput
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Chennai, Tamil Nadu"
            />
          </Field>
        </div>
        <Field label="Short bio">
          <TextArea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={500}
            placeholder="Briefly describe what you do, your products, or who you help."
          />
        </Field>
      </div>

      {/* Section 2: Card Address */}
      <div className="space-y-3 border-t border-zinc-800/80 pt-5">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-300">2. Requested Card Link</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Short link programmed onto your physical NTAG213 NFC chip (max {MAX_SLUG_LENGTH} characters).
          </p>
        </div>
        <Field label="Card address *">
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
              placeholder="your-name"
              spellCheck={false}
              autoCapitalize="none"
              className="min-w-0 flex-1 bg-transparent py-2.5 pl-0.5 pr-3 font-mono text-sm text-zinc-100 outline-none"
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
        <div className="-mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="break-all font-mono text-zinc-400">{cardUrl}</span>
          <span className={bytes > NTAG213_MAX_URL_BYTES ? 'text-red-400' : 'text-zinc-500'}>
            {bytes}/{NTAG213_MAX_URL_BYTES} bytes
            {slugCheck.state === 'available' ? ' · Available' : ''}
            {slugCheck.state === 'taken' ? ' · Already taken' : ''}
          </span>
        </div>
        {slugCheck.message ? <p className="text-xs text-red-300">{slugCheck.message}</p> : null}
      </div>

      {/* Section 3: Contact & Socials */}
      <div className="space-y-4 border-t border-zinc-800/80 pt-5">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-300">3. Contact, Social &amp; UPI</h2>
          <p className="mt-0.5 text-xs text-zinc-400">All fields are verified by the founder before programming your NFC chip.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone number *">
            <TextInput
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              type="tel"
              placeholder="+91 98765 43210"
              required
              autoComplete="tel"
            />
          </Field>
          <Field label="WhatsApp number" hint="Leave empty to use your phone number.">
            <TextInput
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              type="tel"
              placeholder="+91 98765 43210"
            />
          </Field>
          <Field label="Your email (for card record) *">
            <TextInput
              value={ownerEmail}
              onChange={(e) => setOwnerEmail(e.target.value)}
              type="email"
              placeholder="you@company.com"
              required
              autoComplete="email"
            />
          </Field>
          <Field label="Email shown on card" hint="Leave empty to use the email above.">
            <TextInput
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              type="email"
              placeholder="sales@company.com"
            />
          </Field>
          <Field label="LinkedIn ID or profile link">
            <TextInput
              value={linkedin}
              onChange={(e) => setLinkedin(e.target.value)}
              placeholder="linkedin.com/in/yourname"
            />
          </Field>
          <Field label="Instagram ID or handle">
            <TextInput
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              placeholder="@yourbrand"
            />
          </Field>
          <Field label="UPI ID (for one-tap payments)">
            <TextInput
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="name@okaxis"
            />
          </Field>
        </div>
      </div>

      {/* Section 4: Multiple Websites & Catalog */}
      <div className="space-y-4 border-t border-zinc-800/80 pt-5">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-300">4. Websites &amp; Catalog</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Have multiple products or stores? Add Website 1, Website 2, Website 3, and attach a Google Drive file or folder catalog.
          </p>
        </div>

        <div className="space-y-3 rounded-2xl border border-zinc-800/90 bg-zinc-950/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-200">
              <Globe className="h-3.5 w-3.5 text-cyan-400" />
              Websites
            </p>
            <button
              type="button"
              disabled={linkRows.length >= MAX_CARD_LINKS}
              onClick={() =>
                setLinkRows((rows) => [
                  ...rows,
                  newLinkRow({
                    label: `Website ${extraWebsiteRows.length + 2}`,
                    placeholder: 'yourproduct.com',
                    group: 'website',
                  }),
                ])
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Website {extraWebsiteRows.length + 2}
            </button>
          </div>

          <Field label="Website 1 (Primary)">
            <TextInput
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              onBlur={() => {
                if (websiteUrl.trim()) setWebsiteUrl(normalizeLinkUrl(websiteUrl));
              }}
              type="text"
              inputMode="url"
              placeholder="https://yourcompany.com"
              className="font-mono text-xs"
            />
          </Field>

          {extraWebsiteRows.map((row, idx) => (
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
          label="Catalog PDF, Google Drive, or Folder link"
          hint="Paste a shared Google Drive file/folder link, Dropbox/OneDrive folder link, or direct PDF URL."
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <CardLinkIcon
                url={catalogUrl}
                label={catalogUrl ? '' : 'Catalog PDF'}
                kind={
                  isFolderUrl(catalogUrl)
                    ? 'folder'
                    : isGoogleDriveUrl(catalogUrl)
                      ? 'drive'
                      : 'document'
                }
                size="sm"
              />
              <TextInput
                value={catalogUrl}
                onChange={(e) => setCatalogUrl(e.target.value)}
                onBlur={() => {
                  if (catalogUrl.trim()) setCatalogUrl(normalizeLinkUrl(catalogUrl));
                }}
                type="text"
                inputMode="url"
                placeholder="https://drive.google.com/drive/folders/… or catalog.pdf"
                className="min-w-0 flex-1 font-mono text-xs"
              />
            </div>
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
          </div>
        </Field>
      </div>

      {/* Section 5: Branded 20-button links */}
      <div className="space-y-3 border-t border-zinc-800/80 pt-5">
        <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-300">5. Extra Buttons &amp; Social Logos</h2>
        <CardLinksEditor
          rows={linkRows}
          onChange={(rows) => {
            setLinkRows(rows);
            setLinkErrorKey(null);
          }}
          errorKey={linkErrorKey}
        />
      </div>

      {/* Section 6: Optional note */}
      <div className="space-y-3 border-t border-zinc-800/80 pt-5">
        <Field label="Notes for the Velox Connect team (optional)" hint="Preferred card finish, quantity, or handover instructions.">
          <TextArea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            placeholder="e.g. Matte Black NFC card, pickup at Chennai office."
          />
        </Field>
      </div>

      {error ? <Notice tone="error">{error}</Notice> : null}

      <div className="flex flex-col gap-3 border-t border-zinc-800/80 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-zinc-400">
          Your card goes live only after founder review &amp; approval.
        </p>
        <PrimaryButton type="submit" pending={submitting} className="w-full sm:w-auto sm:min-w-[220px]">
          <Send className="h-4 w-4" />
          {submitting ? 'Submitting request…' : 'Submit Card Request'}
        </PrimaryButton>
      </div>
    </form>
  );
}

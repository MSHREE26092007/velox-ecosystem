'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Globe, Loader2, Save, XCircle } from 'lucide-react';
import {
  approveCardRequestAction,
  rejectCardRequestAction,
  updateCardRequestAction,
} from '@/app/owner/requests/actions';
import { CardLinkIcon } from '@/components/profile/CardLinks';
import { Field, Notice, SecondaryButton, TextArea, TextInput } from '@/components/ui/form';
import { isWebsiteLabel, normalizeLinkUrl } from '@/lib/card-links';
import type { CardRequestRecord } from '@/lib/validators/card-request';

export function CardRequestReviewForm({ request }: { request: CardRequestRecord }) {
  const router = useRouter();
  const [saving, startSaving] = useTransition();
  const [acting, startActing] = useTransition();
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [reviewNote, setReviewNote] = useState(request.review_note ?? '');

  const [values, setValues] = useState({
    full_name: request.full_name,
    business_name: request.business_name ?? '',
    job_title: request.job_title ?? '',
    phone: request.phone,
    whatsapp_number: request.whatsapp_number ?? '',
    owner_email: request.owner_email,
    contact_email: request.contact_email ?? '',
    location: request.location ?? '',
    industry: request.industry ?? '',
    upi_id: request.upi_id ?? '',
    website_url: request.website_url ?? '',
    catalog_pdf_url: request.catalog_pdf_url ?? '',
    linkedin_handle: request.linkedin_handle ?? '',
    instagram_handle: request.instagram_handle ?? '',
    requested_slug: request.requested_slug,
    bio: request.bio ?? '',
    notes: request.notes ?? '',
  });
  const [links, setLinks] = useState(request.links);
  const isPending = request.status === 'pending';

  const set = (key: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setValues((prev) => ({ ...prev, [key]: e.target.value }));

  const payload = () => ({
    ...values,
    requested_slug: values.requested_slug.trim().toLowerCase(),
    website_url: values.website_url.trim() ? normalizeLinkUrl(values.website_url) : '',
    catalog_pdf_url: values.catalog_pdf_url.trim() ? normalizeLinkUrl(values.catalog_pdf_url) : '',
    links,
    company_fax: '',
  });

  const handleSave = () => {
    setNotice(null);
    startSaving(async () => {
      const result = await updateCardRequestAction(request.id, payload());
      if (!result.ok) {
        setNotice({ tone: 'error', text: result.error });
        return;
      }
      setNotice({ tone: 'success', text: 'Changes saved to this request.' });
      router.refresh();
    });
  };

  const handleApprove = () => {
    setNotice(null);
    startActing(async () => {
      // Save any edits first so the approved card gets the exact values on screen.
      const saved = await updateCardRequestAction(request.id, payload());
      if (!saved.ok) {
        setNotice({ tone: 'error', text: saved.error });
        return;
      }
      const approved = await approveCardRequestAction(request.id, reviewNote);
      if (!approved.ok) {
        setNotice({ tone: 'error', text: approved.error });
        return;
      }
      router.push(`/admin/encode?client=${approved.data.tenantId}`);
    });
  };

  const handleReject = () => {
    if (!window.confirm(`Reject request ${request.reference_code} from ${values.full_name}?`)) return;
    setNotice(null);
    startActing(async () => {
      const result = await rejectCardRequestAction(request.id, reviewNote);
      if (!result.ok) {
        setNotice({ tone: 'error', text: result.error });
        return;
      }
      setNotice({ tone: 'success', text: 'Request rejected.' });
      router.refresh();
    });
  };

  const extraWebsites = links.filter((l) => isWebsiteLabel(l.label));
  const otherLinks = links.filter((l) => !isWebsiteLabel(l.label));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 backdrop-blur-sm sm:grid-cols-2 sm:p-6">
        <Field label="Full name">
          <TextInput value={values.full_name} onChange={set('full_name')} disabled={!isPending} />
        </Field>
        <Field label="Business name">
          <TextInput value={values.business_name} onChange={set('business_name')} disabled={!isPending} />
        </Field>
        <Field label="Role / title">
          <TextInput value={values.job_title} onChange={set('job_title')} disabled={!isPending} />
        </Field>
        <Field label="Requested card address (/c/<slug>)">
          <TextInput value={values.requested_slug} onChange={set('requested_slug')} disabled={!isPending} className="font-mono" />
        </Field>
        <Field label="Phone">
          <TextInput value={values.phone} onChange={set('phone')} disabled={!isPending} />
        </Field>
        <Field label="WhatsApp">
          <TextInput value={values.whatsapp_number} onChange={set('whatsapp_number')} disabled={!isPending} />
        </Field>
        <Field label="Account email">
          <TextInput value={values.owner_email} onChange={set('owner_email')} disabled={!isPending} />
        </Field>
        <Field label="Email shown on card">
          <TextInput value={values.contact_email} onChange={set('contact_email')} disabled={!isPending} />
        </Field>
        <Field label="City / location">
          <TextInput value={values.location} onChange={set('location')} disabled={!isPending} />
        </Field>
        <Field label="Industry">
          <TextInput value={values.industry} onChange={set('industry')} disabled={!isPending} />
        </Field>
        <Field label="LinkedIn">
          <TextInput value={values.linkedin_handle} onChange={set('linkedin_handle')} disabled={!isPending} />
        </Field>
        <Field label="Instagram">
          <TextInput value={values.instagram_handle} onChange={set('instagram_handle')} disabled={!isPending} />
        </Field>
        <Field label="UPI ID">
          <TextInput value={values.upi_id} onChange={set('upi_id')} disabled={!isPending} />
        </Field>
        <Field label="Website 1 (Primary)">
          <TextInput value={values.website_url} onChange={set('website_url')} disabled={!isPending} className="font-mono text-xs" />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Catalog PDF / Google Drive / Folder">
            <TextInput value={values.catalog_pdf_url} onChange={set('catalog_pdf_url')} disabled={!isPending} className="font-mono text-xs" />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Short bio">
            <TextArea value={values.bio} onChange={set('bio')} disabled={!isPending} />
          </Field>
        </div>
        {values.notes ? (
          <div className="sm:col-span-2 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-3.5 text-xs text-cyan-100">
            <p className="font-bold uppercase tracking-wider text-cyan-300">Customer note</p>
            <p className="mt-1 whitespace-pre-wrap">{values.notes}</p>
          </div>
        ) : null}
      </div>

      {/* Extra websites & 20-button links submitted */}
      {links.length > 0 ? (
        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 backdrop-blur-sm sm:p-6">
          <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
            Submitted websites &amp; link buttons ({links.length})
          </h2>
          {extraWebsites.length > 0 ? (
            <div className="mt-3 space-y-2">
              {extraWebsites.map((site, idx) => (
                <div key={`${site.label}-${idx}`} className="flex items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs">
                  <Globe className="h-4 w-4 shrink-0 text-cyan-400" />
                  <span className="font-semibold text-white">{site.label}</span>
                  <a href={site.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate font-mono text-cyan-300 hover:underline">
                    {site.url}
                  </a>
                  {isPending ? (
                    <button
                      type="button"
                      onClick={() => setLinks((prev) => prev.filter((item) => item !== site))}
                      className="text-[11px] font-semibold text-zinc-400 hover:text-red-300"
                    >
                      Remove
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
          {otherLinks.length > 0 ? (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {otherLinks.map((link, idx) => (
                <li key={`${link.label}-${idx}`} className="flex items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5 text-xs">
                  <CardLinkIcon url={link.url} label={link.label} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-white">{link.label}</p>
                    <a href={link.url} target="_blank" rel="noopener noreferrer" className="block truncate font-mono text-[11px] text-emerald-300 hover:underline">
                      {link.url}
                    </a>
                  </div>
                  {isPending ? (
                    <button
                      type="button"
                      onClick={() => setLinks((prev) => prev.filter((item) => item !== link))}
                      className="text-[11px] font-semibold text-zinc-400 hover:text-red-300"
                    >
                      Remove
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {isPending ? (
        <section className="space-y-4 rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-5 sm:p-6">
          <Field label="Private founder note (optional)">
            <TextInput
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="e.g. Verified payment on WhatsApp, Matte Black NTAG213"
            />
          </Field>
          {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleApprove}
              disabled={acting || saving}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {acting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Approve &amp; Open NFC Studio
            </button>
            <SecondaryButton type="button" pending={saving} disabled={acting} onClick={handleSave}>
              <Save className="h-4 w-4" />
              Save edits
            </SecondaryButton>
            <button
              type="button"
              onClick={handleReject}
              disabled={acting || saving}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-300 transition hover:border-red-500/50 hover:text-red-200 disabled:opacity-50"
            >
              <XCircle className="h-4 w-4" />
              Reject request
            </button>
          </div>
        </section>
      ) : notice ? (
        <Notice tone={notice.tone}>{notice.text}</Notice>
      ) : null}
    </div>
  );
}

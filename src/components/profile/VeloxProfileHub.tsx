'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Download,
  FileText,
  FolderOpen,
  Globe,
  Instagram,
  Link2,
  Linkedin,
  Mail,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Phone,
  Plus,
  QrCode,
  Send,
  ShoppingBag,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  createLeadUploadAction,
  getViewerContextAction,
  saveCardToContactsAction,
  submitLeadAction,
  type ViewerContext,
} from '@/app/c/[slug]/actions';
import { uploadToSignedTarget } from '@/lib/uploads/signed-upload';
import {
  ALLOWED_CATALOG_MIME_TYPES,
  buildUpiUri,
  buildVeloxCardUrl,
  connectionDropSchema,
  extractSocialHandle,
  normalizePhoneForWhatsApp,
  RECEIVED_CATALOG_MAX_BYTES,
} from '@/lib/validators/velox';
import { QrCodePanel } from '@/components/ui/QrCodePanel';
import { CardLinksList, GoogleDriveLogo } from '@/components/profile/CardLinks';
import { FloatingNfcCards } from '@/components/site/FloatingNfcCards';
import { isFolderUrl, isGoogleDriveUrl, isWebsiteLabel, readCardLinks } from '@/lib/card-links';
import type { CatalogProduct, VendorProfile } from '@/types/velox';

interface VeloxProfileHubProps {
  profile: VendorProfile;
}

export function VeloxProfileHub({ profile }: VeloxProfileHubProps) {
  // Signed-in Velox members get a prefilled form and "Save to my contacts".
  const [viewer, setViewer] = useState<ViewerContext | null>(null);
  const [savingContact, setSavingContact] = useState(false);
  const [saveContactError, setSaveContactError] = useState<string | null>(null);

  // Quote Cart state
  const [cart, setCart] = useState<Record<string, number>>({});
  const [showUpiModal, setShowUpiModal] = useState(false);
  const [upiAmount, setUpiAmount] = useState<string>('');

  // Slide-up Connect Back & Share Catalog drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [catalogUrl, setCatalogUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [catalogFile, setCatalogFile] = useState<File | null>(null);
  const [submittingLead, setSubmittingLead] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadSubmitted, setLeadSubmitted] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  useEffect(() => {
    let cancelled = false;
    getViewerContextAction(profile.slug)
      .then((result) => {
        if (cancelled || !result.ok) return;
        setViewer(result.data);
        const prefill = result.data.prefill;
        if (prefill && !result.data.isOwner) {
          setCustomerName((current) => current || prefill.name);
          setCustomerPhone((current) => current || prefill.phone);
          setCustomerEmail((current) => current || prefill.email);
          setCompanyName((current) => current || prefill.company);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [profile.slug]);

  const handleSaveToContacts = async () => {
    setSavingContact(true);
    setSaveContactError(null);
    try {
      const result = await saveCardToContactsAction(profile.slug);
      if (result.ok) setViewer((current) => (current ? { ...current, saved: true } : current));
      else setSaveContactError(result.error);
    } catch {
      setSaveContactError('Could not save this contact. Please try again.');
    } finally {
      setSavingContact(false);
    }
  };

  const products = profile.products || [];
  const links = readCardLinks(profile.links);
  const extraWebsites = links.filter(
    (link) => isWebsiteLabel(link.label) && link.url !== profile.website_url
  );
  const otherLinks = links.filter((link) => !isWebsiteLabel(link.label));
  const catalogIsFolder = profile.catalog_pdf_url ? isFolderUrl(profile.catalog_pdf_url) : false;
  const catalogIsDrive = profile.catalog_pdf_url ? isGoogleDriveUrl(profile.catalog_pdf_url) : false;
  const whatsappDigits = normalizePhoneForWhatsApp(profile.whatsapp_number || profile.phone || '');
  const linkedinUrl = profile.linkedin_handle
    ? `https://www.linkedin.com/in/${encodeURIComponent(extractSocialHandle(profile.linkedin_handle, 'linkedin'))}`
    : null;
  const instagramUrl = profile.instagram_handle
    ? `https://www.instagram.com/${encodeURIComponent(extractSocialHandle(profile.instagram_handle, 'instagram'))}/`
    : null;

  const parsedUpiAmount = Number.parseFloat(upiAmount);
  const upiPayUri = profile.upi_id
    ? buildUpiUri({
        upiId: profile.upi_id,
        payeeName: profile.business_name || profile.full_name,
        amount: Number.isFinite(parsedUpiAmount) && parsedUpiAmount > 0 ? parsedUpiAmount : undefined,
        note: `Velox Connect - ${profile.full_name}`,
      })
    : null;

  const cartItems = useMemo(() => {
    return products
      .filter((item) => (cart[item.id] || 0) > 0)
      .map((item) => ({
        product: item,
        qty: cart[item.id],
        lineTotal: item.price * cart[item.id],
      }));
  }, [cart, products]);

  const cartTotal = useMemo(
    () => cartItems.reduce((sum, entry) => sum + entry.lineTotal, 0),
    [cartItems]
  );

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) => {
      const nextQty = Math.max(0, (prev[productId] || 0) + delta);
      if (nextQty === 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: nextQty };
    });
  };

  const handleSendWhatsAppQuote = () => {
    if (!whatsappDigits || cartItems.length === 0) return;
    const itemLines = cartItems
      .map(
        ({ product, qty, lineTotal }, idx) =>
          `${idx + 1}. ${product.name} x ${qty} (${product.unit || 'unit'}) = ₹${lineTotal.toLocaleString('en-IN')}`
      )
      .join('\n');

    const message = encodeURIComponent(
      `Hello ${profile.full_name},\nI'd like a quote from your Velox Connect catalog:\n\n${itemLines}\n\nEstimated Total: ₹${cartTotal.toLocaleString('en-IN')}`
    );
    window.open(`https://wa.me/${whatsappDigits}?text=${message}`, '_blank', 'noopener,noreferrer');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setCatalogFile(null);
      return;
    }

    if (
      !ALLOWED_CATALOG_MIME_TYPES.includes(
        file.type as (typeof ALLOWED_CATALOG_MIME_TYPES)[number]
      )
    ) {
      setLeadError('Only PDF, PNG, JPEG, or WEBP brochures are allowed.');
      e.target.value = '';
      return;
    }

    if (file.size > RECEIVED_CATALOG_MAX_BYTES) {
      setLeadError('Uploaded brochure exceeds the 15 MB limit.');
      e.target.value = '';
      return;
    }

    setLeadError(null);
    setCatalogFile(file);
  };

  const handleSubmitConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError(null);

    const parsed = connectionDropSchema.safeParse({
      customer_name: customerName,
      customer_phone: customerPhone,
      customer_email: customerEmail,
      company_name: companyName,
      catalog_url: catalogUrl,
      notes,
    });

    if (!parsed.success) {
      setLeadError(parsed.error.issues[0]?.message || 'Please check your contact details.');
      return;
    }

    setSubmittingLead(true);
    let uploadedStoragePath: string | null = null;

    try {
      if (catalogFile) {
        const slot = await createLeadUploadAction(profile.slug, {
          name: catalogFile.name,
          type: catalogFile.type,
          size: catalogFile.size,
        });
        if (!slot.ok) throw new Error(slot.error);
        uploadedStoragePath = await uploadToSignedTarget(slot.data, catalogFile);
      }

      const result = await submitLeadAction(profile.slug, {
        ...parsed.data,
        catalog_storage_path: uploadedStoragePath,
        website: honeypot,
      });
      if (!result.ok) throw new Error(result.error);

      setLeadSubmitted(true);
    } catch (err) {
      setLeadError(err instanceof Error ? err.message : 'Unable to send connection.');
    } finally {
      setSubmittingLead(false);
    }
  };

  const waIntroHref = useMemo(() => {
    if (!whatsappDigits) return null;
    const intro = encodeURIComponent(
      `Hi ${profile.full_name}, I just tapped your Velox card and shared my details${companyName ? ` from ${companyName}` : ''}. Looking forward to connecting! — ${customerName}`
    );
    return `https://wa.me/${whatsappDigits}?text=${intro}`;
  }, [whatsappDigits, profile.full_name, companyName, customerName]);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-zinc-950 pb-28 text-zinc-100">
      <FloatingNfcCards variant="profile" />

      <div className="relative z-10">
        {/* Top Ambient Gradient */}
        <div className="h-36 w-full bg-gradient-to-br from-emerald-600/30 via-zinc-900/90 to-cyan-600/20" />

        <main className="mx-auto -mt-16 max-w-2xl px-4">
        {/* Hero Profile Card */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-zinc-800 bg-zinc-900/90 p-6 shadow-2xl backdrop-blur"
        >
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-emerald-500/40 bg-zinc-800 text-2xl font-bold text-emerald-300">
              {profile.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name}
                  className="h-full w-full object-cover"
                />
              ) : (
                profile.full_name
                  .split(' ')
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-2xl font-bold text-white">{profile.full_name}</h1>
                <BadgeCheck className="h-5 w-5 shrink-0 text-emerald-400" />
              </div>
              {(profile.job_title || profile.business_name) && (
                <p className="mt-0.5 text-sm font-medium text-emerald-300">
                  {[profile.job_title, profile.business_name].filter(Boolean).join(' • ')}
                </p>
              )}
              {profile.location && (
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-zinc-400">
                  <MapPin className="h-3.5 w-3.5" />
                  {profile.location}
                </p>
              )}
            </div>
          </div>

          {profile.bio && (
            <p className="mt-4 text-sm leading-relaxed text-zinc-300">{profile.bio}</p>
          )}

          {viewer?.isOwner ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
              <span>This is your card. Visitors see this page when they tap it.</span>
              <Link href="/dashboard" className="font-bold text-emerald-300 underline-offset-2 hover:underline">
                Open dashboard
              </Link>
            </div>
          ) : viewer?.hasWorkspace ? (
            <div className="mt-4 rounded-2xl border border-zinc-800 bg-zinc-950/70 px-4 py-3">
              {viewer.saved ? (
                <p className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <UserCheck className="h-4 w-4" />
                  Saved to your Velox contacts
                </p>
              ) : (
                <button
                  type="button"
                  onClick={handleSaveToContacts}
                  disabled={savingContact}
                  className="inline-flex items-center gap-2 text-xs font-bold text-emerald-300 hover:text-emerald-200 disabled:opacity-60"
                >
                  <UserPlus className="h-4 w-4" />
                  {savingContact ? 'Saving…' : 'Save to my Velox contacts'}
                </button>
              )}
              {saveContactError ? <p className="mt-1 text-[11px] text-red-300">{saveContactError}</p> : null}
            </div>
          ) : null}

          {/* Primary Actions */}
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Served by /c/<slug>/vcard: iPhones open it as a contact to add, Android opens it in Contacts. */}
            <a
              href={`/c/${encodeURIComponent(profile.slug)}/vcard`}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400"
            >
              <Download className="h-4 w-4" />
              Save Contact
            </a>

            <button
              type="button"
              onClick={() => {
                setLeadSubmitted(false);
                setLeadError(null);
                setDrawerOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm font-bold text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <UserPlus className="h-4 w-4" />
              Connect Back &amp; Drop Catalog
            </button>
          </div>

          {/* Native Deep Links & UPI */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {profile.phone && (
              <a
                href={`tel:${profile.phone.replace(/[^+\d]/g, '')}`}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
              >
                <Phone className="h-4 w-4 text-emerald-400" />
                Call
              </a>
            )}
            {profile.email && (
              <a
                href={`mailto:${profile.email}`}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-amber-500/40 hover:text-amber-200"
              >
                <Mail className="h-4 w-4 text-amber-300" />
                Email
              </a>
            )}
            {whatsappDigits && (
              <a
                href={`https://wa.me/${whatsappDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
              >
                <MessageCircle className="h-4 w-4 text-emerald-400" />
                WhatsApp
              </a>
            )}
            {linkedinUrl && (
              <a
                href={linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-sky-500/40 hover:text-sky-300"
              >
                <Linkedin className="h-4 w-4 text-sky-400" />
                LinkedIn
              </a>
            )}
            {instagramUrl && (
              <a
                href={instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-pink-500/40 hover:text-pink-300"
              >
                <Instagram className="h-4 w-4 text-pink-400" />
                Instagram
              </a>
            )}
            {profile.website_url && (
              <a
                href={profile.website_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-cyan-500/40 hover:text-cyan-200"
              >
                <Globe className="h-4 w-4 text-cyan-400" />
                <span className="truncate">{extraWebsites.length > 0 ? 'Website 1' : 'Website'}</span>
              </a>
            )}
            {extraWebsites.map((site, idx) => (
              <a
                key={`${idx}-${site.url}`}
                href={site.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs font-semibold text-zinc-200 transition hover:border-cyan-500/40 hover:text-cyan-200"
              >
                <Globe className="h-4 w-4 shrink-0 text-cyan-400" />
                <span className="truncate">{site.label}</span>
              </a>
            ))}
          </div>

          {/* One-Tap UPI Pay + Dynamic QR Modal Trigger */}
          {upiPayUri && (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3">
              <div className="min-w-[9rem] flex-1">
                <p className="text-[11px] uppercase tracking-wider text-zinc-500">Instant UPI Pay</p>
                <p className="break-words font-mono text-xs text-zinc-200">{profile.upi_id}</p>
              </div>
              {/* The two buttons wrap together under the UPI ID on narrow phones. */}
              <div className="flex shrink-0 gap-2">
                <a
                  href={upiPayUri}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-indigo-400"
                >
                  Pay via UPI
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                </a>
                <button
                  type="button"
                  onClick={() => setShowUpiModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-700"
                >
                  <QrCode className="h-3.5 w-3.5 shrink-0" />
                  UPI QR
                </button>
              </div>
            </div>
          )}
        </motion.section>

        {otherLinks.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            aria-labelledby="card-links-heading"
            className="mt-6 rounded-3xl border border-zinc-800 bg-zinc-900/75 p-6 backdrop-blur-sm"
          >
            <h2 id="card-links-heading" className="flex items-center gap-2 text-lg font-bold text-white">
              <Link2 className="h-5 w-5 text-emerald-400" />
              Links
            </h2>
            <p className="text-xs text-zinc-400">Social media, shop, payments, maps and files.</p>
            <div className="mt-4">
              <CardLinksList links={otherLinks} />
            </div>
          </motion.section>
        )}

        {/* Product Catalog + PDF Brochure + Quote Cart */}
        <section className="mt-6 rounded-3xl border border-zinc-800 bg-zinc-900/75 p-6 backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-white">
                <Package className="h-5 w-5 text-emerald-400" />
                Active Product Catalog
              </h2>
              <p className="text-xs text-zinc-400">
                Select items to build an instant WhatsApp quote inquiry.
              </p>
            </div>

            {profile.catalog_pdf_url && (
              <a
                href={profile.catalog_pdf_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-700"
              >
                {catalogIsFolder ? (
                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                ) : catalogIsDrive ? (
                  <GoogleDriveLogo className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                )}
                {catalogIsFolder
                  ? 'Open Catalog Folder'
                  : catalogIsDrive
                    ? 'Open Drive Catalog'
                    : 'Download PDF Catalog'}
              </a>
            )}
          </div>

          {products.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
              No active catalog items listed yet. Use WhatsApp or Connect Back to request a bespoke quote.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {products.map((item: CatalogProduct) => {
                const qty = cart[item.id] || 0;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/70 p-3 sm:gap-4 sm:p-4"
                  >
                    {item.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.image_url}
                        alt={item.name}
                        loading="lazy"
                        className="h-16 w-16 shrink-0 rounded-xl border border-zinc-800 object-cover sm:h-20 sm:w-20"
                      />
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <h3 className="break-words text-sm font-bold text-white">{item.name}</h3>
                        {item.sku && (
                          <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                            {item.sku}
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-zinc-400">{item.description}</p>
                      )}
                      <p className="mt-1.5 font-mono text-sm font-bold text-emerald-400">
                        ₹{item.price.toLocaleString('en-IN')}
                        {item.unit ? <span className="text-xs font-normal text-zinc-400"> / {item.unit}</span> : null}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {qty > 0 ? (
                        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-1">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.id, -1)}
                            className="rounded-lg p-1.5 text-emerald-300 hover:bg-emerald-500/20"
                            aria-label={`Remove one ${item.name}`}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[1.5rem] text-center font-mono text-xs font-bold text-white">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.id, 1)}
                            className="rounded-lg p-1.5 text-emerald-300 hover:bg-emerald-500/20"
                            aria-label={`Add one ${item.name}`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.id, 1)}
                          className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-700"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
      </div>

      {/* Sticky WhatsApp Quote Cart Bar */}
      <AnimatePresence>
        {cartItems.length > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed inset-x-0 bottom-4 z-30 mx-auto max-w-2xl px-4"
          >
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-emerald-500/40 bg-zinc-900/95 p-4 shadow-2xl backdrop-blur">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                  <ShoppingBag className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-zinc-400">
                    {cartItems.reduce((sum, i) => sum + i.qty, 0)} item(s) in Quote Cart
                  </p>
                  <p className="font-mono text-base font-bold text-white">
                    ₹{cartTotal.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSendWhatsAppQuote}
                disabled={!whatsappDigits}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp Quote
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dynamic UPI QR Modal */}
      <AnimatePresence>
        {showUpiModal && profile.upi_id && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white">Scan &amp; Pay via UPI</h3>
                <button
                  type="button"
                  onClick={() => setShowUpiModal(false)}
                  className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4">
                <label className="block text-xs font-medium text-zinc-400">
                  Optional Amount (₹ INR)
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={upiAmount}
                  onChange={(e) => setUpiAmount(e.target.value)}
                  placeholder="Leave blank for open amount"
                  className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 font-mono text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div className="mt-5 flex justify-center">
                {upiPayUri && (
                  <QrCodePanel
                    value={upiPayUri}
                    filenamePrefix={`upi-${profile.slug}`}
                    size={210}
                    showDownloads={false}
                    caption={profile.upi_id}
                  />
                )}
              </div>

              {upiPayUri && (
                <a
                  href={upiPayUri}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 py-3 text-sm font-bold text-white transition hover:bg-indigo-400"
                >
                  Open Installed UPI App
                  <ArrowUpRight className="h-4 w-4" />
                </a>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Slide-Up Connect Back & Reverse Catalog Drop Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl sm:rounded-3xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-white">Connect Back &amp; Share Your Catalog</h3>
                  <p className="text-xs text-zinc-400">
                    Send your contact &amp; brochure directly to {profile.full_name}&apos;s Velox Inbox.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-xl p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {leadSubmitted ? (
                <div className="py-6 text-center">
                  <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
                  <h4 className="mt-3 text-lg font-bold text-white">Catalog &amp; Contact Shared!</h4>
                  <p className="mt-1 text-sm text-zinc-400">
                    {profile.full_name} received your details{catalogFile ? ' and brochure file' : ''}.
                  </p>

                  {waIntroHref && (
                    <a
                      href={waIntroHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3.5 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Send One-Tap WhatsApp Intro
                    </a>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSubmitConnection} className="mt-4 space-y-4">
                  <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                    <label>
                      Website
                      <input
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={honeypot}
                        onChange={(e) => setHoneypot(e.target.value)}
                      />
                    </label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-300">Your Name *</label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Aarav Sharma"
                        className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-300">
                        WhatsApp Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-300">
                        Company / Brand
                      </label>
                      <div className="relative mt-1">
                        <Building2 className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-500" />
                        <input
                          type="text"
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          placeholder="Acme Packaging Pvt Ltd"
                          className="w-full rounded-xl border border-zinc-700 bg-zinc-950 py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-300">Email</label>
                      <input
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-300">
                      External Catalog / Website URL (Optional)
                    </label>
                    <input
                      type="url"
                      value={catalogUrl}
                      onChange={(e) => setCatalogUrl(e.target.value)}
                      placeholder="https://yourcompany.com/catalog.pdf"
                      className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-300">
                      Upload PDF / Image Brochure (Max 15 MB)
                    </label>
                    <label className="mt-1 flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-zinc-700 bg-zinc-950/70 px-4 py-3 text-xs text-zinc-300 transition hover:border-emerald-500/50">
                      <span className="flex items-center gap-2 truncate">
                        <Upload className="h-4 w-4 shrink-0 text-emerald-400" />
                        {catalogFile ? catalogFile.name : 'Choose PDF, PNG, JPG, or WEBP'}
                      </span>
                      {catalogFile && (
                        <span className="ml-2 shrink-0 font-mono text-[11px] text-zinc-400">
                          {(catalogFile.size / (1024 * 1024)).toFixed(2)} MB
                        </span>
                      )}
                      <input
                        type="file"
                        accept=".pdf,image/png,image/jpeg,image/webp"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-300">Notes</label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Met at booth B-14, interested in bulk pricing..."
                      className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-emerald-500"
                    />
                  </div>

                  {leadError && (
                    <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                      {leadError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submittingLead}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3.5 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    {submittingLead ? 'Uploading & Sharing...' : 'Submit Connection & Catalog'}
                  </button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

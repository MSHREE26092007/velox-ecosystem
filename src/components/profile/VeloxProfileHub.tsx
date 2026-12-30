'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  BadgeCheck,
  Box,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  FolderOpen,
  Globe,
  Link2,
  Mail,
  MapPin,
  Maximize2,
  MessageCircle,
  Minus,
  Nfc,
  Package,
  Phone,
  Plus,
  QrCode,
  Send,
  ShoppingBag,
  Upload,
  UserCheck,
  UserPlus,
  Wallet,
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
  buildVeloxCardUrl,
  connectionDropSchema,
  extractSocialHandle,
  normalizePhoneForWhatsApp,
  RECEIVED_CATALOG_MAX_BYTES,
} from '@/lib/validators/velox';
import { QrCodePanel } from '@/components/ui/QrCodePanel';
import {
  CardLinksList,
  GoogleDriveLogo,
  InstagramLogo,
  LinkedInLogo,
  WhatsAppLogo,
} from '@/components/profile/CardLinks';
import { FloatingNfcCards } from '@/components/site/FloatingNfcCards';
import { BookMeetingCard } from '@/components/profile/BookMeetingCard';
import { CardAiVoiceWidget } from '@/components/profile/CardAiVoiceWidget';
import { CardAdvancedExtras } from '@/components/profile/CardAdvancedExtras';
import { CinematicWelcome } from '@/components/experience/CinematicWelcome';
import { CardExperienceSections, type PublicExperiencePayload } from '@/components/experience/CardExperienceSections';
import { LocationShareCard, type PublicOwnerLocation } from '@/components/location/LocationShareCard';
import { CardMeetingNotes } from '@/components/notes/CardMeetingNotes';
import { UpiAppButtons } from '@/components/profile/UpiAppButtons';
import { ProtectedIdVaultCard } from '@/components/vault/ProtectedIdVaultCard';
import { buildUpiAppLinks } from '@/lib/upi-links';
import type { PublicLockedIdBadge } from '@/lib/platform/id-vault';
import { checkBusinessAnniversary } from '@/lib/experience/greetings';
import type { SignatureSoundId } from '@/lib/experience/signature-sounds';
import { isFolderUrl, isGoogleDriveUrl, isWebsiteLabel, readCardLinks } from '@/lib/card-links';
import { getCardLabels, type CardLang } from '@/lib/i18n/card-labels';
import { evaluateSmartRules } from '@/lib/profiles/templates';
import type { CatalogProduct, VendorProfile } from '@/types/velox';

interface VeloxProfileHubProps {
  profile: VendorProfile;
  aiConfigured?: boolean;
  googleWalletConfigured?: boolean;
  lang?: CardLang;
  visitorCity?: string;
  experience?: PublicExperiencePayload | null;
  ownerLocation?: PublicOwnerLocation | null;
  lockedIds?: PublicLockedIdBadge[];
}

export function VeloxProfileHub({
  profile,
  aiConfigured = false,
  googleWalletConfigured = false,
  lang = 'en',
  visitorCity,
  experience = null,
  ownerLocation = null,
  lockedIds = [],
}: VeloxProfileHubProps) {
  // Signed-in Velox members get a prefilled form and "Save to my contacts".
  const [viewer, setViewer] = useState<ViewerContext | null>(null);
  const [savingContact, setSavingContact] = useState(false);
  const [saveContactError, setSaveContactError] = useState<string | null>(null);

  // Quote Cart & UPI state
  const [cart, setCart] = useState<Record<string, number>>({});
  const [showUpiModal, setShowUpiModal] = useState(false);
  const [upiAmount, setUpiAmount] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState(false);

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

  const [saveCategory, setSaveCategory] = useState<'friend' | 'client' | 'customer' | 'founder'>('founder');

  const handleSaveToContacts = async () => {
    setSavingContact(true);
    setSaveContactError(null);
    try {
      const result = await saveCardToContactsAction(profile.slug, saveCategory);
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
  const upiAppLinks = profile.upi_id
    ? buildUpiAppLinks({
        upiId: profile.upi_id,
        payeeName: profile.business_name || profile.full_name,
        amount: Number.isFinite(parsedUpiAmount) && parsedUpiAmount > 0 ? parsedUpiAmount : undefined,
        note: `Velox Connect - ${profile.full_name}`,
      })
    : null;
  const upiPayUri = upiAppLinks?.upi ?? null;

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

  const handleCopyUpi = async () => {
    if (!profile.upi_id) return;
    try {
      await navigator.clipboard.writeText(profile.upi_id);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2200);
    } catch {
      window.prompt('Copy UPI ID:', profile.upi_id);
    }
  };

  const hasQuickConnect = Boolean(
    profile.phone ||
      profile.email ||
      whatsappDigits ||
      linkedinUrl ||
      instagramUrl ||
      profile.website_url ||
      extraWebsites.length > 0
  );

  const theme = profile.card_theme ?? 'emerald';
  const bannerClass =
    theme === 'gold'
      ? 'from-amber-500/40 via-zinc-900/95 to-yellow-600/25'
      : theme === 'ocean'
        ? 'from-sky-500/40 via-zinc-900/95 to-indigo-600/30'
        : theme === 'obsidian'
          ? 'from-zinc-700/40 via-zinc-950 to-zinc-800/40'
          : theme === 'light'
            ? 'from-emerald-200 via-white to-cyan-100'
            : 'from-emerald-600/40 via-zinc-900/95 to-cyan-600/30';

  return (
    <div className={`relative min-h-screen overflow-x-clip pb-32 ${theme === 'light' ? 'velox-light bg-zinc-100 text-zinc-900' : 'velox-card-page bg-zinc-950 text-zinc-100'}`} data-theme={theme}>
      <FloatingNfcCards variant="profile" />
      {experience?.meta?.welcome_enabled !== false ? (
        <CinematicWelcome
          slug={profile.slug}
          ownerName={profile.full_name}
          jobTitle={profile.job_title}
          businessName={profile.business_name}
          avatarUrl={profile.avatar_url}
          theme={theme}
          phone={profile.phone}
          whatsappDigits={whatsappDigits}
          hasUpi={Boolean(upiPayUri)}
          hasCatalog={products.length > 0 || Boolean(profile.catalog_pdf_url)}
          welcomeMessage={experience?.meta?.welcome_message as string | null}
          soundId={((experience?.meta?.signature_sound as SignatureSoundId) || 'velvet_chime')}
          anniversary={checkBusinessAnniversary(
            experience?.meta?.founded_on as string | null,
            Boolean(experience?.meta?.anniversary_override)
          )}
          signatureText={experience?.meta?.signature_text as string | null}
          signatureStyle={(experience?.meta?.signature_style as 'script' | 'crest' | 'monogram' | undefined) ?? 'script'}
        />
      ) : null}

      <div className="relative z-10">
        {/* Top Ambient Hero Banner — reserves room so the brand badge and photo never overlap */}
        <div className={`velox-card-banner relative flex flex-col items-center overflow-hidden bg-gradient-to-br px-4 pb-28 pt-6 sm:pb-32 sm:pt-7 ${bannerClass}`}>
          <div className="pointer-events-none absolute -top-12 left-1/2 h-48 w-96 -translate-x-1/2 rounded-full bg-emerald-400/20 blur-3xl" />
          <span className="relative z-10 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-zinc-950/65 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-300 backdrop-blur-md">
            <Nfc className="h-3.5 w-3.5" />
            Velox Connect
          </span>
        </div>

        <main className="mx-auto -mt-4 max-w-xl space-y-6 px-4 sm:-mt-6 sm:max-w-2xl">
          {/* Hero Profile Card */}
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-[2rem] border border-zinc-800/90 bg-zinc-900/85 px-5 pb-6 pt-0 text-center shadow-2xl backdrop-blur-md sm:px-8 sm:pb-8"
          >
            {/* Enlarged Portrait Photo */}
            <div className="flex flex-col items-center">
              <div className="-mt-14 flex h-32 w-32 items-center justify-center overflow-hidden rounded-[2rem] border-4 border-zinc-950 bg-zinc-800 text-4xl font-extrabold text-emerald-300 shadow-[0_18px_50px_-12px_rgba(16,185,129,0.5)] ring-2 ring-emerald-400/50 sm:-mt-16 sm:h-36 sm:w-36">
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

              <div className="mt-4 flex max-w-full items-center justify-center gap-2">
                <h1 className="break-words text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                  {profile.full_name}
                </h1>
                <BadgeCheck className="h-6 w-6 shrink-0 text-emerald-400" />
              </div>

              {(profile.job_title || profile.business_name) && (
                <p className="mt-1.5 text-sm font-semibold text-emerald-300 sm:text-base">
                  {[profile.job_title, profile.business_name].filter(Boolean).join(' • ')}
                </p>
              )}

              {profile.verification_status === 'verified' ? (
                <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-cyan-500/40 bg-cyan-500/15 px-3 py-0.5 text-[11px] font-bold text-cyan-200">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  Verified Business{profile.gst_number ? ' • GST' : profile.msme_number ? ' • MSME' : ''}
                </span>
              ) : null}

              {profile.location && (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-950/70 px-3 py-1 text-xs text-zinc-300">
                  <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                  {profile.location}
                </p>
              )}
            </div>

            {profile.bio && (
              <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-zinc-300 sm:text-[15px]">
                {profile.bio}
              </p>
            )}

            {viewer?.isOwner ? (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-left text-xs text-emerald-200">
                <span>This is your card. Visitors see this page when they tap it.</span>
                <Link href="/dashboard" className="font-bold text-emerald-300 underline-offset-2 hover:underline">
                  Open dashboard
                </Link>
              </div>
            ) : viewer?.hasWorkspace ? (
              <div className="mt-5 flex flex-col items-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/70 px-4 py-3">
                {viewer.saved ? (
                  <p className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-300">
                    <UserCheck className="h-4 w-4" />
                    Saved to your{' '}
                    <Link href="/dashboard?tab=contacts" className="underline hover:text-emerald-200">
                      Connections ({saveCategory}s)
                    </Link>
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <select
                      aria-label="Save as list"
                      value={saveCategory}
                      onChange={(e) => setSaveCategory(e.target.value as 'friend' | 'client' | 'customer' | 'founder')}
                      className="rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-amber-200 outline-none focus:border-amber-400"
                    >
                      <option value="founder">Save as Founder</option>
                      <option value="client">Save as Client</option>
                      <option value="customer">Save as Customer</option>
                      <option value="friend">Save as Friend</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleSaveToContacts}
                      disabled={savingContact}
                      className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-60"
                    >
                      <UserPlus className="h-4 w-4" />
                      {savingContact ? 'Saving…' : 'Save to my list'}
                    </button>
                  </div>
                )}
                {saveContactError ? <p className="mt-1 text-[11px] text-red-300">{saveContactError}</p> : null}
              </div>
            ) : null}

            {/* Primary Actions */}
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Served by /c/<slug>/vcard: iPhones open it as a contact to add, Android opens it in Contacts. */}
              <a
                href={`/c/${encodeURIComponent(profile.slug)}/vcard`}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3.5 text-sm font-extrabold text-zinc-950 shadow-lg shadow-emerald-500/20 transition active:scale-[0.98] hover:bg-emerald-400"
              >
                <Download className="h-5 w-5" />
                Save Contact
              </a>

              <button
                type="button"
                onClick={() => {
                  setLeadSubmitted(false);
                  setLeadError(null);
                  setDrawerOpen(true);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-emerald-500/45 bg-emerald-500/10 px-5 py-3.5 text-sm font-bold text-emerald-300 transition active:scale-[0.98] hover:bg-emerald-500/20"
              >
                <UserPlus className="h-5 w-5" />
                Connect Back &amp; Drop Catalog
              </button>
            </div>
          </motion.section>

          {/* Enlarged Branded Quick Connect Grid */}
          {hasQuickConnect && (
            <motion.section
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.04 }}
              aria-labelledby="quick-connect-heading"
              className="rounded-[2rem] border border-zinc-800/90 bg-zinc-900/80 p-5 shadow-2xl backdrop-blur-md sm:p-6"
            >
              <div className="mb-4">
                <h2 id="quick-connect-heading" className="text-lg font-extrabold text-white">
                  Connect &amp; Socials
                </h2>
                <p className="text-xs text-zinc-400">Tap any logo to call, message, follow, or visit.</p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {profile.phone && (
                  <a
                    href={`tel:${profile.phone.replace(/[^+\d]/g, '')}`}
                    className="group flex flex-col items-center gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-950/85 px-3 py-5 text-center shadow-md transition active:scale-[0.97] hover:border-emerald-500/50 hover:bg-emerald-500/5"
                  >
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 shadow-inner transition group-hover:scale-105">
                      <Phone className="h-7 w-7" />
                    </span>
                    <span className="block">
                      <span className="block text-sm font-bold text-white">Call</span>
                      <span className="block text-[11px] text-zinc-400">Direct phone</span>
                    </span>
                  </a>
                )}

                {profile.email && (
                  <a
                    href={`mailto:${profile.email}`}
                    className="group flex flex-col items-center gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-950/85 px-3 py-5 text-center shadow-md transition active:scale-[0.97] hover:border-amber-500/50 hover:bg-amber-500/5"
                  >
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-400/15 text-amber-300 shadow-inner transition group-hover:scale-105">
                      <Mail className="h-7 w-7" />
                    </span>
                    <span className="block">
                      <span className="block text-sm font-bold text-white">Email</span>
                      <span className="block text-[11px] text-zinc-400">Send mail</span>
                    </span>
                  </a>
                )}

                {whatsappDigits && (
                  <a
                    href={`https://wa.me/${whatsappDigits}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex flex-col items-center gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-950/85 px-3 py-5 text-center shadow-md transition active:scale-[0.97] hover:border-[#25D366]/55 hover:bg-[#25D366]/5"
                  >
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#25D366]/45 bg-[#25D366]/20 text-[#4ade80] shadow-inner transition group-hover:scale-105">
                      <WhatsAppLogo className="h-7 w-7" />
                    </span>
                    <span className="block">
                      <span className="block text-sm font-bold text-white">WhatsApp</span>
                      <span className="block text-[11px] text-zinc-400">Chat now</span>
                    </span>
                  </a>
                )}

                {linkedinUrl && (
                  <a
                    href={linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex flex-col items-center gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-950/85 px-3 py-5 text-center shadow-md transition active:scale-[0.97] hover:border-[#0A66C2]/60 hover:bg-[#0A66C2]/10"
                  >
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#0A66C2]/50 bg-[#0A66C2]/25 text-sky-300 shadow-inner transition group-hover:scale-105">
                      <LinkedInLogo className="h-7 w-7" />
                    </span>
                    <span className="block">
                      <span className="block text-sm font-bold text-white">LinkedIn</span>
                      <span className="block text-[11px] text-zinc-400">Profile</span>
                    </span>
                  </a>
                )}

                {instagramUrl && (
                  <a
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex flex-col items-center gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-950/85 px-3 py-5 text-center shadow-md transition active:scale-[0.97] hover:border-pink-500/55 hover:bg-pink-500/5"
                  >
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-pink-500/45 bg-gradient-to-br from-purple-500/30 via-pink-500/25 to-amber-400/25 text-pink-200 shadow-inner transition group-hover:scale-105">
                      <InstagramLogo className="h-7 w-7" />
                    </span>
                    <span className="block">
                      <span className="block text-sm font-bold text-white">Instagram</span>
                      <span className="block text-[11px] text-zinc-400">Follow</span>
                    </span>
                  </a>
                )}

                {profile.website_url && (
                  <a
                    href={profile.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex flex-col items-center gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-950/85 px-3 py-5 text-center shadow-md transition active:scale-[0.97] hover:border-cyan-500/55 hover:bg-cyan-500/5"
                  >
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-500/40 bg-cyan-500/15 text-cyan-300 shadow-inner transition group-hover:scale-105">
                      <Globe className="h-7 w-7" />
                    </span>
                    <span className="block min-w-0 max-w-full">
                      <span className="block truncate text-sm font-bold text-white">
                        {extraWebsites.length > 0 ? 'Website 1' : 'Website'}
                      </span>
                      <span className="block text-[11px] text-zinc-400">Visit site</span>
                    </span>
                  </a>
                )}

                {extraWebsites.map((site, idx) => (
                  <a
                    key={`${idx}-${site.url}`}
                    href={site.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex flex-col items-center gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-950/85 px-3 py-5 text-center shadow-md transition active:scale-[0.97] hover:border-cyan-500/55 hover:bg-cyan-500/5"
                  >
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-500/40 bg-cyan-500/15 text-cyan-300 shadow-inner transition group-hover:scale-105">
                      <Globe className="h-7 w-7" />
                    </span>
                    <span className="block min-w-0 max-w-full">
                      <span className="block truncate text-sm font-bold text-white">{site.label}</span>
                      <span className="block text-[11px] text-zinc-400">Visit site</span>
                    </span>
                  </a>
                ))}
              </div>
            </motion.section>
          )}

          {/* Inline Large UPI QR & One-Tap Pay Card */}
          {upiPayUri && (
            <motion.section
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.06 }}
              aria-labelledby="upi-pay-heading"
              className="rounded-[2rem] border border-indigo-500/35 bg-gradient-to-br from-zinc-900/90 via-zinc-950/90 to-indigo-950/35 p-6 shadow-2xl backdrop-blur-md sm:p-7"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-indigo-400/40 bg-indigo-500/20 text-indigo-300">
                    <Wallet className="h-6 w-6" />
                  </span>
                  <div>
                    <h2 id="upi-pay-heading" className="text-lg font-extrabold text-white">
                      Instant UPI Pay
                    </h2>
                    <p className="text-xs text-zinc-400">Scan with GPay, PhonePe, Paytm or any UPI app.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowUpiModal(true)}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
                  aria-label="Enlarge UPI QR code"
                  title="Fullscreen QR"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
              </div>

              {/* Large Scannable & Clickable QR directly on the page */}
              <div className="mt-6 flex flex-col items-center">
                <a
                  href={upiPayUri}
                  aria-label={`Tap to open UPI app and pay ${profile.business_name || profile.full_name}`}
                  className="group block rounded-2xl transition active:scale-[0.98] hover:ring-2 hover:ring-indigo-400/70"
                >
                  <QrCodePanel
                    value={upiPayUri}
                    filenamePrefix={`upi-${profile.slug}`}
                    size={260}
                    showDownloads={false}
                  />
                </a>
                <p className="mt-2.5 text-[11px] font-semibold text-indigo-300">
                  Tap the QR code to launch your UPI app instantly
                </p>

                {/* Prominent Copyable UPI ID */}
                <div className="mt-4 flex w-full max-w-sm items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/90 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">UPI ID</p>
                    <p className="break-all font-mono text-sm font-bold text-white sm:text-base">
                      {profile.upi_id}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-bold text-zinc-200 transition hover:border-indigo-400/50 hover:text-white"
                  >
                    {copiedUpi ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedUpi ? 'Copied' : 'Copy'}
                  </button>
                </div>

                {/* Optional Amount */}
                <div className="mt-3 w-full max-w-sm">
                  <label htmlFor="inline-upi-amount" className="block text-[11px] font-semibold text-zinc-400">
                    Optional amount (₹ INR) — updates QR &amp; links live
                  </label>
                  <input
                    id="inline-upi-amount"
                    type="number"
                    min="1"
                    step="0.01"
                    value={upiAmount}
                    onChange={(e) => setUpiAmount(e.target.value)}
                    placeholder="Enter amount (optional)"
                    className="mt-1.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Direct Installed UPI App Launch Buttons */}
                <div className="mt-4 flex w-full flex-col items-center gap-2.5">
                  {upiAppLinks ? <UpiAppButtons links={upiAppLinks} /> : null}
                  <button
                    type="button"
                    onClick={() => setShowUpiModal(true)}
                    className="inline-flex w-full max-w-sm items-center justify-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-xs font-bold text-zinc-200 transition active:scale-[0.98] hover:bg-zinc-800"
                  >
                    <QrCode className="h-4 w-4 shrink-0 text-indigo-300" />
                    Full Screen QR
                  </button>
                </div>
              </div>
            </motion.section>
          )}

          {/* Branded Links & Channels (Enlarged logos) */}
          {otherLinks.length > 0 && (
            <motion.section
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 }}
              aria-labelledby="card-links-heading"
              className="rounded-[2rem] border border-zinc-800/90 bg-zinc-900/80 p-5 shadow-2xl backdrop-blur-md sm:p-6"
            >
              <div className="mb-4">
                <h2 id="card-links-heading" className="flex items-center gap-2 text-lg font-extrabold text-white">
                  <Link2 className="h-5 w-5 text-emerald-400" />
                  Links &amp; Channels
                </h2>
                <p className="text-xs text-zinc-400">Social media, store, payments, maps, Drive &amp; files.</p>
              </div>
              <CardLinksList links={otherLinks} />
            </motion.section>
          )}

          {/* Product Catalog + PDF Brochure + Quote Cart */}
          <section className="rounded-[2rem] border border-zinc-800/90 bg-zinc-900/80 p-5 shadow-2xl backdrop-blur-md sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="catalog-heading" className="flex items-center gap-2 text-lg font-extrabold text-white">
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
                  className="inline-flex items-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:border-emerald-500/40 hover:bg-zinc-700"
                >
                  {catalogIsFolder ? (
                    <FolderOpen className="h-5 w-5 shrink-0 text-amber-300" />
                  ) : catalogIsDrive ? (
                    <GoogleDriveLogo className="h-5 w-5 shrink-0" />
                  ) : (
                    <FileText className="h-5 w-5 shrink-0 text-emerald-400" />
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
                      className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3.5 sm:gap-4 sm:p-4"
                    >
                      {item.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.image_url}
                          alt={item.name}
                          loading="lazy"
                          className="h-20 w-20 shrink-0 rounded-2xl border border-zinc-800 object-cover sm:h-24 sm:w-24"
                        />
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <h3 className="break-words text-sm font-bold text-white sm:text-base">{item.name}</h3>
                          {item.sku && (
                            <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                              {item.sku}
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <p className="mt-0.5 line-clamp-2 text-xs text-zinc-400">{item.description}</p>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <p className="font-mono text-sm font-bold text-emerald-400 sm:text-base">
                            ₹{item.price.toLocaleString('en-IN')}
                            {item.unit ? <span className="text-xs font-normal text-zinc-400"> / {item.unit}</span> : null}
                          </p>
                          <Link
                            href={`/ar/${encodeURIComponent(profile.slug)}/${encodeURIComponent(item.id)}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/20"
                          >
                            <Box className="h-3 w-3" />
                            3D / AR
                          </Link>
                        </div>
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
                            className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2.5 text-xs font-bold text-zinc-200 transition hover:bg-zinc-700"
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

          {(() => {
            const activeRule = evaluateSmartRules(profile.smart_rules ?? []);
            const voiceText =
              profile.voice_greeting?.trim() ||
              `Hello! You are viewing ${profile.full_name}'s Velox Connect card${profile.business_name ? ` from ${profile.business_name}` : ''}. ${profile.bio ?? ''}`;
            return (
              <>
                {activeRule ? (
                  <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-center text-xs font-semibold text-emerald-200">
                    <span className="mr-2 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] uppercase">{activeRule.label}</span>
                    {activeRule.banner_message}
                  </div>
                ) : null}
                <CardAiVoiceWidget
                  slug={profile.slug}
                  ownerName={profile.full_name}
                  voiceText={voiceText}
                  aiConfigured={aiConfigured}
                  googleWalletConfigured={googleWalletConfigured}
                />
                {lang !== 'en' || visitorCity ? (
                  <p className="text-center text-[11px] text-zinc-500">
                    {[lang !== 'en' ? `${getCardLabels(lang).catalog} · ${lang.toUpperCase()}` : '', visitorCity ? `Near ${decodeURIComponent(visitorCity)}` : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                ) : null}
              </>
            );
          })()}

          <CardAdvancedExtras slug={profile.slug} ownerName={profile.full_name} />

          {experience ? (
            <CardExperienceSections
              slug={profile.slug}
              ownerName={profile.full_name}
              businessName={profile.business_name}
              signedIn={Boolean(viewer?.hasWorkspace)}
              data={experience}
            />
          ) : null}

          <LocationShareCard
            slug={profile.slug}
            ownerName={profile.full_name}
            businessName={profile.business_name}
            signedIn={Boolean(viewer?.hasWorkspace)}
            ownerLocation={ownerLocation}
          />

          <CardMeetingNotes
            slug={profile.slug}
            ownerName={profile.full_name}
            businessName={profile.business_name}
            signedIn={Boolean(viewer?.hasWorkspace)}
          />

          <ProtectedIdVaultCard
            slug={profile.slug}
            ownerName={profile.full_name}
            lockedIds={lockedIds}
          />

          <BookMeetingCard slug={profile.slug} ownerName={profile.full_name} />

          {/* Brand Footer Pill */}
          <footer className="pb-4 pt-2 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/75 px-4 py-2 text-xs font-semibold text-zinc-400 backdrop-blur-sm transition hover:border-emerald-500/40 hover:text-emerald-300"
            >
              <Nfc className="h-3.5 w-3.5 text-emerald-400" />
              Powered by Velox Connect · Get your card
            </Link>
          </footer>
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
                  <a
                    href={upiPayUri}
                    aria-label={`Tap to open UPI app and pay ${profile.business_name || profile.full_name}`}
                    className="block rounded-2xl transition active:scale-[0.98] hover:ring-2 hover:ring-indigo-400/70"
                  >
                    <QrCodePanel
                      value={upiPayUri}
                      filenamePrefix={`upi-${profile.slug}`}
                      size={280}
                      showDownloads={false}
                      caption={profile.upi_id}
                    />
                  </a>
                )}
              </div>

              {upiAppLinks && (
                <div className="mt-5 flex justify-center">
                  <UpiAppButtons links={upiAppLinks} />
                </div>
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
                      <label htmlFor="connect-customerName" className="block text-xs font-semibold text-zinc-300">Your Name *</label>
                      <input
                        type="text"
                        required
                        id="connect-customerName"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Aarav Sharma"
                        className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="connect-customerPhone" className="block text-xs font-semibold text-zinc-300">
                        WhatsApp Number *
                      </label>
                      <input
                        type="tel"
                        required
                        id="connect-customerPhone"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="connect-companyName" className="block text-xs font-semibold text-zinc-300">
                        Company / Brand
                      </label>
                      <div className="relative mt-1">
                        <Building2 className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-500" />
                        <input
                          type="text"
                          id="connect-companyName"
                        value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          placeholder="Acme Packaging Pvt Ltd"
                          className="w-full rounded-xl border border-zinc-700 bg-zinc-950 py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="connect-customerEmail" className="block text-xs font-semibold text-zinc-300">Email</label>
                      <input
                        type="email"
                        id="connect-customerEmail"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="connect-catalogUrl" className="block text-xs font-semibold text-zinc-300">
                      External Catalog / Website URL (Optional)
                    </label>
                    <input
                      type="url"
                      id="connect-catalogUrl"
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
                    <label htmlFor="connect-notes" className="block text-xs font-semibold text-zinc-300">Notes</label>
                    <textarea
                      rows={2}
                      id="connect-notes"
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

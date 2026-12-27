'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Cpu,
  CreditCard,
  ExternalLink,
  Globe,
  Inbox,
  Instagram,
  Layers,
  Linkedin,
  Loader2,
  MessageCircle,
  Nfc,
  Pencil,
  Phone,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import {
  bindCardAction,
  checkCardWriteAction,
  listEncoderCardsAction,
  loadEncoderClientDetailsAction,
  lookupScannedTagAction,
  type ScannedTagOwner,
} from '@/app/admin/encode/actions';
import {
  autoGenerateAndSaveCardLockAction,
  checkNtag216LockStatusAction,
  verifyNtag216WritePasswordAction,
} from '@/app/admin/encode/lock-actions';
import { Ntag216PasswordLockPanel } from '@/components/admin/Ntag216PasswordLockPanel';
import { ProfileEditor } from '@/components/dashboard/ProfileEditor';
import { TapModeSwitcher } from '@/components/dashboard/TapModeSwitcher';
import { ApproveClientButtons } from '@/components/owner/ApproveClientButtons';
import { AssignCardForm } from '@/components/owner/AssignCardForm';
import { CardCodeActions } from '@/components/owner/CardBatchTools';
import { CardDetailsForm } from '@/components/owner/CardDetailsForm';
import { CopyPortalLinkButton } from '@/components/owner/CopyPortalLinkButton';
import { BackButton } from '@/components/site/BackButton';
import { FloatingNfcCards } from '@/components/site/FloatingNfcCards';
import { QrCodePanel } from '@/components/ui/QrCodePanel';
import type { CardCode } from '@/lib/platform/card-codes';
import type { EncoderCard } from '@/lib/platform/encoder';
import {
  isWebNfcSupported,
  scanNfcTagOnce,
  writeAndVerifyNtag213Url,
} from '@/lib/nfc/web-nfc';
import {
  buildNfcCardUrl,
  buildQrCardUrl,
  formatCardCode,
  getUtf8ByteLength,
  NTAG213_MAX_URL_BYTES,
  ntag213SlugSchema,
  VELOX_CARD_BASE_URL,
} from '@/lib/validators/velox';
import type { TapMode, VendorProfile } from '@/types/velox';

type EncodePhase = 'idle' | 'writing' | 'verifying' | 'binding' | 'success' | 'error';
type StudioTab = 'nfc' | 'details' | 'tap';
type MemberFilter = 'all' | 'pending' | 'unlinked' | 'linked';

const TAP_MODE_LABELS: Record<TapMode, string> = {
  hub: 'Full Hub',
  linkedin: 'Direct LinkedIn',
  whatsapp: 'Direct WhatsApp',
  instagram: 'Direct Instagram',
  upi: 'Direct UPI Pay',
  link: 'Direct Link',
};

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

interface CardEncoderProps {
  initialCards: EncoderCard[];
  initialId: string | null;
  /** The signed-in user's own active card, if they have one. */
  ownCardId: string | null;
  initialProfile?: VendorProfile | null;
  initialCodes?: CardCode[];
  initialProfileUnavailable?: string | null;
  initialTab?: StudioTab;
  pendingRequests?: number;
  portalUrl?: string;
}

export function CardEncoder({
  initialCards,
  initialId,
  ownCardId,
  initialProfile = null,
  initialCodes = [],
  initialProfileUnavailable = null,
  initialTab = 'nfc',
  pendingRequests = 0,
  portalUrl = 'https://velox-card-request.vercel.app',
}: CardEncoderProps) {
  const firstCard = initialCards.find((card) => card.id === initialId) ?? initialCards[0] ?? null;
  const abortRef = useRef<AbortController | null>(null);
  const detailsReqRef = useRef(0);

  const [nfcSupported, setNfcSupported] = useState<boolean | null>(null);
  const [profiles, setProfiles] = useState<EncoderCard[]>(initialCards);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(firstCard?.id ?? '');
  const [searchQuery, setSearchQuery] = useState('');
  const [memberFilter, setMemberFilter] = useState<MemberFilter>('all');
  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab);

  // Selected client full details (LinkedIn, Instagram, WhatsApp, bio, links, tap mode, codes)
  const [loadedProfile, setLoadedProfile] = useState<VendorProfile | null>(initialProfile);
  const [loadedCodes, setLoadedCodes] = useState<CardCode[]>(initialCodes);
  const [profileUnavailable, setProfileUnavailable] = useState<string | null>(initialProfileUnavailable);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // NFC state
  const [slugInput, setSlugInput] = useState<string>(firstCard?.slug ?? '');
  const [phase, setPhase] = useState<EncodePhase>('idle');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [lastBoundUid, setLastBoundUid] = useState<string | null>(firstCard?.card_uid ?? null);
  const [lockRefreshToken, setLockRefreshToken] = useState(0);
  const [scanResult, setScanResult] = useState<{ cardUid: string; records: string[] } | null>(null);
  const [tagOwner, setTagOwner] = useState<ScannedTagOwner | null>(null);
  const [lookingUpTag, setLookingUpTag] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setNfcSupported(isWebNfcSupported());
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Keep member list in sync after router.refresh() (e.g., after approving a pending submission or saving card details)
  useEffect(() => {
    setProfiles(initialCards);
  }, [initialCards]);

  useEffect(() => {
    setLoadedCodes(initialCodes);
  }, [initialCodes]);

  const counts = useMemo(() => {
    const pending = profiles.filter((p) => p.provisioning_state === 'waiting_for_owner').length;
    const unlinked = profiles.filter((p) => p.provisioning_state === 'active' && !p.card_uid).length;
    const linked = profiles.filter((p) => p.provisioning_state === 'active' && Boolean(p.card_uid)).length;
    return { total: profiles.length, pending, unlinked, linked };
  }, [profiles]);

  const filteredProfiles = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return profiles.filter((item) => {
      if (memberFilter === 'pending' && item.provisioning_state !== 'waiting_for_owner') return false;
      if (memberFilter === 'unlinked' && !(item.provisioning_state === 'active' && !item.card_uid)) return false;
      if (memberFilter === 'linked' && !(item.provisioning_state === 'active' && Boolean(item.card_uid))) return false;
      if (!term) return true;
      return [item.full_name, item.business_name, item.owner_email, item.phone, item.slug, item.card_uid, item.card_model].some(
        (field) => field?.toLowerCase().includes(term)
      );
    });
  }, [profiles, searchQuery, memberFilter]);

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.id === selectedProfileId) || null,
    [profiles, selectedProfileId]
  );

  const fetchClientDetails = async (profileId: string) => {
    const reqId = ++detailsReqRef.current;
    setLoadingDetails(true);
    setProfileUnavailable(null);
    try {
      const result = await loadEncoderClientDetailsAction(profileId);
      if (reqId !== detailsReqRef.current) return;
      if (!result.ok) {
        setLoadedProfile(null);
        setLoadedCodes([]);
        setProfileUnavailable(result.error);
      } else {
        setProfiles((prev) => prev.map((item) => (item.id === result.data.card.id ? result.data.card : item)));
        setLoadedProfile(result.data.profile);
        setLoadedCodes(result.data.codes);
        setProfileUnavailable(result.data.profileUnavailable ?? null);
        setSlugInput(result.data.card.slug);
        setLastBoundUid(result.data.card.card_uid);
      }
    } catch {
      if (reqId !== detailsReqRef.current) return;
      setLoadedProfile(null);
      setLoadedCodes([]);
      setProfileUnavailable('Could not reach the server to load this client’s details.');
    } finally {
      if (reqId === detailsReqRef.current) setLoadingDetails(false);
    }
  };

  const handleSelectProfile = (profileId: string, nextTab?: StudioTab) => {
    setSelectedProfileId(profileId);
    const found = profiles.find((p) => p.id === profileId);
    setSlugInput(found?.slug ?? '');
    setLastBoundUid(found?.card_uid ?? null);
    setPhase('idle');
    setStatusMessage('');
    if (nextTab) setActiveTab(nextTab);
    if (!profileId) {
      setLoadedProfile(null);
      setLoadedCodes([]);
      setProfileUnavailable(null);
      return;
    }
    setLoadedProfile(null);
    setLoadedCodes([]);
    void fetchClientDetails(profileId);
  };

  const loadProfiles = async () => {
    setLoadingProfiles(true);
    try {
      const result = await listEncoderCardsAction();
      if (!result.ok) {
        setStatusMessage(`Failed to load members: ${result.error}`);
        setPhase('error');
      } else {
        setProfiles(result.data);
        const current = result.data.find((card) => card.id === selectedProfileId);
        if (current) {
          setLastBoundUid(current.card_uid);
          setSlugInput(current.slug);
          void fetchClientDetails(current.id);
        } else if (result.data[0]) {
          handleSelectProfile(result.data[0].id);
        } else {
          handleSelectProfile('');
        }
      }
    } catch {
      setStatusMessage('Failed to load members. Check your connection.');
      setPhase('error');
    }
    setLoadingProfiles(false);
  };

  const handleProfileSaved = (updated: VendorProfile) => {
    setLoadedProfile(updated);
    setProfiles((prev) =>
      prev.map((item) =>
        item.id === selectedProfileId
          ? {
              ...item,
              full_name: updated.full_name,
              business_name: updated.business_name,
              phone: updated.phone,
            }
          : item
      )
    );
  };

  const busy = phase === 'writing' || phase === 'verifying' || phase === 'binding';
  const isActive = selectedProfile?.provisioning_state === 'active';
  const isPending = selectedProfile?.provisioning_state === 'waiting_for_owner';
  const isPendingShared = Boolean(selectedProfile && isPending && selectedProfile.database_mode === 'shared');
  const normalizedSlug = slugInput.trim().toLowerCase();
  const targetUrl = buildNfcCardUrl(normalizedSlug);
  const qrUrl = buildQrCardUrl(normalizedSlug);
  const urlByteLength = getUtf8ByteLength(targetUrl);
  const slugValidation = ntag213SlugSchema.safeParse(normalizedSlug);
  const canShare = Boolean(isActive && slugValidation.success && normalizedSlug === selectedProfile?.slug);
  const byteRatio = Math.min(100, Math.round((urlByteLength / NTAG213_MAX_URL_BYTES) * 100));

  const handleWriteAndBind = async () => {
    if (!selectedProfile) {
      setPhase('error');
      setStatusMessage('Select a client from the directory first.');
      return;
    }
    if (selectedProfile.provisioning_state !== 'active') {
      setPhase('error');
      setStatusMessage('Approve this client submission first before writing their NFC card.');
      return;
    }
    if (
      selectedProfile.id !== ownCardId &&
      !window.confirm(
        `Write ${selectedProfile.full_name}'s card link to this chip? The chip will be linked to ${selectedProfile.full_name}'s card.`
      )
    ) {
      return;
    }
    if (
      normalizedSlug !== selectedProfile.slug &&
      !window.confirm(
        `Change this card address from /c/${selectedProfile.slug} to /c/${normalizedSlug}? Existing links and QR codes using the old address will stop working.`
      )
    ) {
      return;
    }
    if (!slugValidation.success) {
      setPhase('error');
      setStatusMessage(slugValidation.error.issues[0]?.message || 'Invalid card address.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      setPhase('writing');
      setStatusMessage('Hold your NFC card against the phone to check the chip and client profile before writing.');
      const tag = await scanNfcTagOnce({ signal: controller.signal });
      const check = await checkCardWriteAction({ tenantId: selectedProfile.id, cardUid: tag.cardUid, slug: normalizedSlug });
      if (controller.signal.aborted) return;
      if (!check.ok) throw new Error(check.error);

      // If this chip UID is already password-locked in the founder's vault, require the password before overwriting.
      const lockStatus = await checkNtag216LockStatusAction(tag.cardUid);
      if (lockStatus.ok && lockStatus.data.locked) {
        const entered = window.prompt(
          `This ${lockStatus.data.chipModel || 'NTAG 216'} card (${tag.cardUid}) is password-locked.\nEnter the founder's 8-character write password to overwrite it:`
        );
        if (!entered) {
          handleCancelNfc();
          return;
        }
        const verified = await verifyNtag216WritePasswordAction({ cardUid: tag.cardUid, password: entered });
        if (!verified.ok || !verified.data.valid) {
          throw new Error('Wrong write password — this card is password-locked by the Velox founder.');
        }
      }

      if (tag.records.some((record) => /^https?:\/\/[^/]+\/t\//i.test(record))) {
        throw new Error('This card already has an activation link. Assign its printed code below instead.');
      }
      const overwrite = tag.records.length > 0;
      if (overwrite && !window.confirm(`This card already contains data. Replace it with ${targetUrl}?`)) {
        handleCancelNfc();
        return;
      }
      setStatusMessage(`Ready to write ${targetUrl}. Keep the same card against the phone or tap it again.`);
      const { cardUid, verifiedUrl } = await writeAndVerifyNtag213Url(targetUrl, {
        signal: controller.signal,
        overwrite,
        onPhase: (next) => {
          if (next === 'verifying') {
            setPhase('verifying');
            setStatusMessage('Written. Hold the same card steady or lift and tap it again to verify the link.');
          }
        },
      });

      if (tag.cardUid !== cardUid) throw new Error('A different card was read back. No chip was linked. Check both cards.');
      setPhase('binding');
      setStatusMessage(`Verified ${verifiedUrl}. Linking UID ${cardUid} to ${selectedProfile.full_name}…`);

      const bound = await bindCardAction({ tenantId: selectedProfile.id, cardUid, slug: normalizedSlug });
      if (!bound.ok) {
        throw new Error(`Card written (${cardUid}), but linking failed: ${bound.error}`);
      }

      // Automatically generate & store a unique founder-only NTAG 216 write-lock password in Supabase.
      const autoLock = await autoGenerateAndSaveCardLockAction({
        tenantId: selectedProfile.id,
        cardUid,
        chipModel: 'NTAG216',
      });
      setLockRefreshToken((n) => n + 1);

      setProfiles((prev) => prev.map((item) => (item.id === selectedProfile.id ? bound.data : item)));
      setLastBoundUid(cardUid);
      setPhase('success');
      setStatusMessage(
        autoLock.ok
          ? `Encoded & verified (${urlByteLength}B), bound UID ${cardUid} to ${selectedProfile.full_name}, and auto-generated NTAG 216 write password (${autoLock.data.pwd_hex}) saved in your Admin Vault below.`
          : `Encoded & verified (${urlByteLength}B) and bound UID ${cardUid} to ${selectedProfile.full_name}.`
      );
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === 'AbortError') {
        setPhase('idle');
        setStatusMessage('NFC operation cancelled.');
        return;
      }
      setPhase('error');
      setStatusMessage(err instanceof Error ? err.message : 'Unexpected NFC encoding failure.');
    }
  };

  const handleScanInspect = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      setPhase('verifying');
      setTagOwner(null);
      setStatusMessage('Hold any NFC card against phone back to read UID, NDEF payload & owner…');
      const result = await scanNfcTagOnce({ signal: controller.signal });
      setScanResult(result);
      setLookingUpTag(true);
      try {
        const lookup = await lookupScannedTagAction({ cardUid: result.cardUid, records: result.records });
        if (lookup.ok) {
          setTagOwner(lookup.data);
          if (lookup.data.member) {
            setStatusMessage(
              `Matched ${lookup.data.member.full_name} (/c/${lookup.data.member.slug}) via ${lookup.data.matchedBy?.replace('_', ' ')}.`
            );
          } else if (lookup.data.cardCode) {
            setStatusMessage(`Pre-written card ${formatCardCode(lookup.data.cardCode)} — not assigned to any client yet.`);
          } else {
            setStatusMessage(`Read UID ${result.cardUid} (${result.records.length} NDEF record(s)). Ready to write to an approved client.`);
          }
        } else {
          setStatusMessage(`Read UID ${result.cardUid} (${result.records.length} NDEF record(s)). Lookup failed: ${lookup.error}`);
        }
      } finally {
        setLookingUpTag(false);
      }
      setPhase('idle');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setLookingUpTag(false);
      setPhase('error');
      setStatusMessage(err instanceof Error ? err.message : 'Unable to scan NFC tag.');
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Copy this card link:', targetUrl);
    }
  };

  const handleCancelNfc = () => {
    abortRef.current?.abort();
    setPhase('idle');
    setStatusMessage('NFC operation cancelled.');
  };

  const extraWebsiteCount = loadedProfile
    ? loadedProfile.links.filter((link) => /^\s*(website|web\s*site|site)\b/i.test(link.label)).length
    : 0;
  const totalWebsites = loadedProfile ? (loadedProfile.website_url ? 1 : 0) + extraWebsiteCount : 0;

  const profileFields = loadedProfile
    ? [
        { label: 'LinkedIn', value: loadedProfile.linkedin_handle, icon: Linkedin },
        { label: 'Instagram', value: loadedProfile.instagram_handle, icon: Instagram },
        { label: 'WhatsApp', value: loadedProfile.whatsapp_number || loadedProfile.phone, icon: MessageCircle },
        { label: 'Phone', value: loadedProfile.phone, icon: Phone },
        {
          label: totalWebsites > 1 ? `Websites (${totalWebsites})` : 'Website',
          value:
            totalWebsites > 1
              ? `${totalWebsites} websites added`
              : loadedProfile.website_url || (extraWebsiteCount ? `${extraWebsiteCount} website` : null),
          icon: Globe,
        },
        { label: 'UPI ID', value: loadedProfile.upi_id, icon: Wallet },
      ]
    : [];
  const missingSocialCount = profileFields.filter((f) => !f.value).length;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100">
      <FloatingNfcCards variant="studio" />

      {/* Hidden compatibility input reflecting the selected client ID */}
      <input id="card-owner" type="hidden" value={selectedProfileId} readOnly />

      <div className="relative z-10 mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <BackButton href="/owner" />
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/owner/requests"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                pendingRequests > 0
                  ? 'border-amber-400/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
              }`}
            >
              <Inbox className="h-3.5 w-3.5 text-amber-300" />
              Customer requests{pendingRequests > 0 ? ` (${pendingRequests})` : ''}
            </Link>
            <Link
              href="/owner/clients"
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              <Users className="h-3.5 w-3.5 text-emerald-400" />
              Card clients
            </Link>
            <Link
              href="/owner/cards"
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              <CreditCard className="h-3.5 w-3.5 text-emerald-400" />
              Pre-written cards
            </Link>
            <CopyPortalLinkButton url={portalUrl} label="Share form link" compact />
          </div>
        </div>

        {/* Executive Header */}
        <header className="mb-6 rounded-3xl border border-zinc-800/90 bg-gradient-to-br from-zinc-900/90 via-zinc-950 to-emerald-950/20 p-5 shadow-2xl sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                <Cpu className="h-3.5 w-3.5" />
                Velox Connect • Founder NFC Studio
              </div>
              <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                NFC Card Studio
              </h1>
              <p className="mt-1 max-w-2xl text-sm text-zinc-400">
                Choose a client from the live directory to edit their LinkedIn, Instagram, links &amp; tap mode, then read or write their NFC card.
              </p>
            </div>
            <button
              type="button"
              onClick={loadProfiles}
              disabled={loadingProfiles || busy}
              className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingProfiles ? 'animate-spin' : ''}`} />
              Refresh directory
            </button>
          </div>

          {/* Clickable KPI Filters */}
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              { id: 'all' as const, label: 'Total members', value: counts.total, tone: 'zinc' },
              { id: 'pending' as const, label: 'Pending approval', value: counts.pending, tone: 'amber' },
              { id: 'unlinked' as const, label: 'Needs NFC write', value: counts.unlinked, tone: 'sky' },
              { id: 'linked' as const, label: 'UID linked', value: counts.linked, tone: 'emerald' },
            ].map((stat) => {
              const selected = memberFilter === stat.id;
              const activeStyle =
                stat.tone === 'amber'
                  ? 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                  : stat.tone === 'sky'
                    ? 'border-sky-400/70 bg-sky-500/15 text-sky-200'
                    : stat.tone === 'emerald'
                      ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                      : 'border-zinc-500 bg-zinc-800/80 text-white';
              return (
                <button
                  key={stat.id}
                  type="button"
                  onClick={() => setMemberFilter(stat.id)}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    selected
                      ? activeStyle
                      : 'border-zinc-800 bg-zinc-950/70 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900'
                  }`}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider opacity-80">{stat.label}</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-white">{stat.value}</p>
                </button>
              );
            })}
          </div>
        </header>

        {/* Web NFC compatibility notice */}
        {nfcSupported === false && (
          <div
            className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm text-amber-100"
            data-testid="iphone-write-help"
          >
            <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-amber-200">You can edit all client details here on any device</p>
              <p className="mt-0.5 text-xs text-amber-100/80">
                Direct chip writing requires <strong>Chrome</strong> or <strong>Samsung Internet</strong> on an Android phone with NFC. On iPhone or desktop, edit LinkedIn/Instagram/links here, then copy the card link below into NFC Tools if writing externally.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <code className="min-w-0 flex-1 break-all rounded-lg border border-amber-500/30 bg-zinc-950/70 px-3 py-2 font-mono text-[11px] text-amber-100">
                  {targetUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  disabled={!canShare}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copied ? 'Copied' : 'Copy card link'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Split Workspace: Visible Directory + Client Studio */}
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          {/* LEFT: Visible Searchable Member Directory */}
          <aside className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-4 shadow-xl sm:p-5 lg:sticky lg:top-6 lg:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-zinc-200">
                <Users className="h-4 w-4 text-emerald-400" />
                Members ({filteredProfiles.length})
              </h2>
              {memberFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={() => setMemberFilter('all')}
                  className="text-xs font-semibold text-emerald-300 hover:text-emerald-200"
                >
                  Show all
                </button>
              ) : null}
            </div>

            {/* Search Input */}
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-500" />
              <input
                type="search"
                aria-label="Search members"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, business, email, /slug, UID…"
                className="w-full rounded-xl border border-zinc-700/80 bg-zinc-950 py-2.5 pl-10 pr-3 text-sm text-white outline-none transition placeholder:text-zinc-500 focus:border-emerald-500"
              />
            </div>

            {/* Visible Filter Pills */}
            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter members">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pending', label: `Pending (${counts.pending})` },
                  { id: 'unlinked', label: 'Needs NFC' },
                  { id: 'linked', label: 'Linked' },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setMemberFilter(pill.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    memberFilter === pill.id
                      ? 'bg-emerald-500 text-zinc-950'
                      : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-white'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {/* Scrollable Directory List */}
            <ul className="mt-4 max-h-[28rem] space-y-2 overflow-y-auto pr-1 lg:max-h-[calc(100vh-19rem)]" aria-label="Member list">
              {filteredProfiles.map((member) => {
                const selected = member.id === selectedProfileId;
                const pendingMember = member.provisioning_state === 'waiting_for_owner';
                return (
                  <li key={member.id}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSelectProfile(member.id)}
                      aria-pressed={selected}
                      className={`group flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition disabled:opacity-60 ${
                        selected
                          ? 'border-emerald-500/80 bg-emerald-500/10 shadow-md shadow-emerald-950/40'
                          : pendingMember
                            ? 'border-amber-500/35 bg-amber-500/5 hover:border-amber-400/60'
                            : 'border-zinc-800/90 bg-zinc-950/60 hover:border-zinc-600 hover:bg-zinc-900'
                      }`}
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-xs font-extrabold ${
                          selected
                            ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                            : pendingMember
                              ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                              : 'border-zinc-700 bg-zinc-900 text-zinc-300'
                        }`}
                      >
                        {getInitials(member.full_name) || '?'}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-sm font-bold text-white">{member.full_name}</p>
                          <ChevronRight
                            className={`mt-0.5 h-4 w-4 shrink-0 transition ${
                              selected ? 'translate-x-0.5 text-emerald-400' : 'text-zinc-600 group-hover:text-zinc-400'
                            }`}
                          />
                        </div>
                        {member.business_name ? (
                          <p className="truncate text-xs text-zinc-300">{member.business_name}</p>
                        ) : null}
                        <p className="truncate text-[11px] text-zinc-500">{member.owner_email}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                            /c/{member.slug}
                          </span>
                          {pendingMember ? (
                            <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                              Awaiting approval
                            </span>
                          ) : member.card_uid ? (
                            <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                              UID linked
                            </span>
                          ) : (
                            <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                              Needs NFC
                            </span>
                          )}
                          {member.id === ownCardId ? (
                            <span className="rounded-md border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                              You
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}

              {filteredProfiles.length === 0 ? (
                <li className="rounded-2xl border border-dashed border-zinc-700 p-5 text-center text-xs text-zinc-400">
                  {searchQuery ? 'No members match your search.' : 'No members in this filter yet.'}
                </li>
              ) : null}
            </ul>
          </aside>

          {/* RIGHT: Selected Member Full Studio */}
          <section className="space-y-5 lg:col-span-8">
            {!ownCardId && !selectedProfile ? (
              <div
                className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 text-sm text-amber-100"
                data-testid="no-own-card"
              >
                <p className="font-semibold text-amber-300">No clients yet</p>
                <p className="mt-1 text-xs leading-relaxed text-amber-100/80">
                  Create your own founder card first, or wait for customers to submit their details on the website.
                </p>
                <Link
                  href="/onboarding"
                  className="mt-3 inline-flex h-10 items-center rounded-xl bg-amber-400 px-4 text-sm font-bold text-zinc-950 hover:bg-amber-300"
                >
                  Create my founder card
                </Link>
              </div>
            ) : null}

            {selectedProfile ? (
              <>
                {/* Selected Client Header Banner */}
                <div className="rounded-3xl border border-zinc-800/90 bg-zinc-900/80 p-5 shadow-xl">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-emerald-500/40 bg-zinc-800 text-lg font-extrabold text-emerald-300">
                        {loadedProfile?.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={loadedProfile.avatar_url} alt={selectedProfile.full_name} className="h-full w-full object-cover" />
                        ) : (
                          getInitials(selectedProfile.full_name) || '?'
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="truncate text-xl font-extrabold text-white">{selectedProfile.full_name}</h2>
                          {isPending ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                              <Clock className="h-3 w-3" />
                              Awaiting approval
                            </span>
                          ) : lastBoundUid ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                              <ShieldCheck className="h-3 w-3" />
                              UID linked
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-200">
                              Active • Ready to write
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 break-words text-xs text-zinc-400">
                          {[selectedProfile.business_name, selectedProfile.owner_email, selectedProfile.phone].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap gap-2">
                      {isActive ? (
                        <a
                          href={`/c/${selectedProfile.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-emerald-500/50 hover:text-white"
                        >
                          Preview card
                          <ExternalLink className="h-3.5 w-3.5 text-emerald-400" />
                        </a>
                      ) : null}
                      <Link
                        href={isPending && !isPendingShared ? `/owner/t/${selectedProfile.id}` : `/owner/clients/${selectedProfile.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-zinc-500 hover:text-white"
                      >
                        Full page
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>

                  {/* Inline approval banner if pending */}
                  {isPending ? (
                    <div className="mt-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4">
                      <p className="mb-3 text-xs leading-relaxed text-amber-100">
                        {isPendingShared
                          ? 'This customer submitted their details and is waiting for your approval. Review or edit their LinkedIn/Instagram/links under “Card Details & Links”, then approve to unlock NFC writing.'
                          : 'Connect this customer’s own Supabase database on their workspace page before approving and writing their NFC card.'}
                      </p>
                      {isPendingShared ? (
                        <ApproveClientButtons
                          tenantId={selectedProfile.id}
                          name={selectedProfile.full_name}
                          slug={selectedProfile.slug}
                          canApprove
                          compact
                        />
                      ) : (
                        <Link
                          href={`/owner/t/${selectedProfile.id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-300"
                        >
                          Open workspace setup
                        </Link>
                      )}
                    </div>
                  ) : null}

                  {/* Studio Workspace Tabs */}
                  <div
                    className="mt-5 grid grid-cols-3 gap-1.5 rounded-2xl border border-zinc-800 bg-zinc-950 p-1"
                    role="tablist"
                    aria-label="Client studio sections"
                  >
                    {(
                      [
                        { id: 'nfc' as const, label: 'NFC Read / Write', icon: Nfc },
                        { id: 'details' as const, label: 'Card Details & Links', icon: Pencil },
                        { id: 'tap' as const, label: 'Tap Mode', icon: Layers },
                      ]
                    ).map((tabItem) => {
                      const Icon = tabItem.icon;
                      const isCurrent = activeTab === tabItem.id;
                      return (
                        <button
                          key={tabItem.id}
                          type="button"
                          role="tab"
                          aria-selected={isCurrent}
                          onClick={() => setActiveTab(tabItem.id)}
                          className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-bold transition sm:gap-2 sm:px-3 ${
                            isCurrent
                              ? 'bg-emerald-500 text-zinc-950 shadow-md shadow-emerald-500/20'
                              : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{tabItem.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* TAB 1: NFC READ / WRITE & QR */}
                {activeTab === 'nfc' ? (
                  <div className="space-y-5">
                    {/* Quick Snapshot of What the Card Shares (LinkedIn, Instagram, WhatsApp, UPI, etc.) */}
                    <div className="rounded-3xl border border-zinc-800/90 bg-zinc-900/60 p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-white">What this card shares on tap</h3>
                          <p className="mt-0.5 text-xs text-zinc-400">
                            The NFC chip stores the short link <code className="text-emerald-300">/c/{selectedProfile.slug}</code> so it taps fast on every phone. Edit LinkedIn, Instagram, UPI &amp; links anytime without rewriting the chip.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('details')}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-zinc-800 px-3 py-2 text-xs font-bold text-emerald-300 transition hover:bg-zinc-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit LinkedIn, Instagram &amp; details
                        </button>
                      </div>

                      {loadingDetails ? (
                        <p className="mt-4 flex items-center gap-2 text-xs text-zinc-400">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                          Loading client details…
                        </p>
                      ) : loadedProfile ? (
                        <>
                          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {profileFields.map((field) => {
                              const Icon = field.icon;
                              return (
                                <button
                                  key={field.label}
                                  type="button"
                                  onClick={() => setActiveTab('details')}
                                  className={`flex min-w-0 items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                                    field.value
                                      ? 'border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500/50'
                                      : 'border-dashed border-zinc-700 bg-zinc-950/60 hover:border-zinc-500'
                                  }`}
                                >
                                  <Icon className={`h-3.5 w-3.5 shrink-0 ${field.value ? 'text-emerald-400' : 'text-zinc-500'}`} />
                                  <div className="min-w-0">
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">{field.label}</p>
                                    <p className={`truncate text-xs ${field.value ? 'font-semibold text-white' : 'text-zinc-500'}`}>
                                      {field.value || 'Not added'}
                                    </p>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="text-zinc-400">
                              Tap mode:{' '}
                              <strong className="text-emerald-300">{TAP_MODE_LABELS[loadedProfile.tap_mode || 'hub']}</strong>
                              {loadedProfile.links.length ? ` · ${loadedProfile.links.length} extra link(s)` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveTab('tap')}
                              className="font-semibold text-zinc-300 underline-offset-2 hover:text-white hover:underline"
                            >
                              Switch to Direct LinkedIn / Instagram / WhatsApp →
                            </button>
                          </div>
                          {missingSocialCount >= 4 ? (
                            <p className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                              Several fields (LinkedIn, Instagram, UPI, website) are still empty. Click <strong>Edit LinkedIn, Instagram &amp; details</strong> above to fill them in before handing over the card.
                            </p>
                          ) : null}
                        </>
                      ) : profileUnavailable ? (
                        <p className="mt-3 text-xs text-amber-200">{profileUnavailable}</p>
                      ) : null}
                    </div>

                    {/* Writer + QR Grid */}
                    <div className="grid gap-5 xl:grid-cols-12">
                      {/* Left: NTAG Writer & Tag Reader */}
                      <div className="space-y-5 rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl xl:col-span-7">
                        <div>
                          <div className="flex items-center justify-between">
                            <label htmlFor="card-address" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                              Card address written to NFC chip
                            </label>
                            <span
                              className={`font-mono text-xs font-semibold ${
                                urlByteLength <= NTAG213_MAX_URL_BYTES ? 'text-emerald-400' : 'text-red-400'
                              }`}
                            >
                              {urlByteLength} / {NTAG213_MAX_URL_BYTES} bytes
                            </span>
                          </div>
                          <div className="mt-2 flex flex-col overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 focus-within:border-emerald-500 sm:flex-row sm:items-center">
                            <span className="shrink-0 border-b border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-xs text-zinc-400 sm:border-b-0 sm:border-r sm:py-3">
                              {VELOX_CARD_BASE_URL}
                            </span>
                            <input
                              id="card-address"
                              type="text"
                              value={slugInput}
                              disabled={busy || loadingProfiles}
                              onChange={(e) => setSlugInput(e.target.value.toLowerCase())}
                              placeholder="shree-traders"
                              spellCheck={false}
                              autoCapitalize="none"
                              className="w-full min-w-0 bg-transparent px-3 py-3 font-mono text-sm text-white outline-none"
                            />
                          </div>
                          <div className="mt-2.5">
                            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                              <div
                                className={`h-full transition-all duration-300 ${
                                  urlByteLength <= NTAG213_MAX_URL_BYTES ? 'bg-emerald-500' : 'bg-red-500'
                                }`}
                                style={{ width: `${byteRatio}%` }}
                              />
                            </div>
                            <p className="mt-1.5 text-xs">
                              {slugValidation.success ? (
                                <span className="text-emerald-300">
                                  Fits NTAG213 (144B), NTAG215 (504B) &amp; NTAG216 (888B).
                                </span>
                              ) : (
                                <span className="text-red-400">{slugValidation.error.issues[0]?.message}</span>
                              )}
                            </p>
                          </div>
                        </div>

                        {normalizedSlug !== selectedProfile.slug ? (
                          <p className="text-xs text-amber-200">
                            Unsaved address change. Keep the existing address unless you want to move this client’s card link.
                          </p>
                        ) : null}

                        {/* Bound UID */}
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Bound hardware UID</p>
                            <p className="mt-0.5 break-all font-mono text-sm font-semibold text-white">
                              {lastBoundUid || 'Unlinked — write a card to bind its UID'}
                            </p>
                          </div>
                          {lastBoundUid ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Linked
                            </span>
                          ) : null}
                        </div>

                        {/* Primary Actions */}
                        <div className="flex flex-wrap gap-2.5">
                          <button
                            type="button"
                            onClick={handleWriteAndBind}
                            disabled={!nfcSupported || !isActive || !slugValidation.success || busy || loadingProfiles}
                            className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <Nfc className="h-4 w-4 shrink-0" />
                            Write &amp; Verify Card
                          </button>
                          <button
                            type="button"
                            onClick={handleScanInspect}
                            disabled={!nfcSupported || busy || loadingProfiles}
                            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-800 px-4 py-3.5 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <ScanLine className="h-4 w-4 shrink-0" />
                            Read NFC Tag
                          </button>
                          {(phase === 'writing' || phase === 'verifying') && (
                            <button
                              type="button"
                              onClick={handleCancelNfc}
                              className="rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3.5 text-sm font-semibold text-red-300 transition hover:bg-red-500/20"
                            >
                              Cancel
                            </button>
                          )}
                        </div>

                        <AnimatePresence mode="wait">
                          {statusMessage ? (
                            <motion.div
                              role="status"
                              key={`${phase}-${statusMessage}`}
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -6 }}
                              className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${
                                phase === 'error'
                                  ? 'border-red-500/40 bg-red-500/10 text-red-200'
                                  : phase === 'success'
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                                    : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200'
                              }`}
                            >
                              {phase === 'error' ? (
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                              ) : phase === 'success' ? (
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                              ) : (
                                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 animate-pulse text-cyan-400" />
                              )}
                              <p className="min-w-0 break-words leading-relaxed">{statusMessage}</p>
                            </motion.div>
                          ) : null}
                        </AnimatePresence>

                        {scanResult ? (
                          <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/80 p-4 text-xs">
                            <div>
                              <p className="font-semibold text-zinc-300">Last Inspected NFC Tag</p>
                              <p className="mt-1 font-mono text-emerald-300">UID: {scanResult.cardUid}</p>
                              <p className="mt-1 break-all font-mono text-zinc-400">
                                Records: {scanResult.records.length ? scanResult.records.join(' | ') : '(blank / unformatted)'}
                              </p>
                            </div>
                            {lookingUpTag ? (
                              <p className="text-zinc-400">Looking up card owner…</p>
                            ) : tagOwner?.member ? (
                              <div className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                                <p className="font-bold text-emerald-200">
                                  Owner: {tagOwner.member.full_name}
                                  {tagOwner.member.business_name ? ` (${tagOwner.member.business_name})` : ''}
                                </p>
                                <p className="text-zinc-300">
                                  {tagOwner.member.owner_email} · /c/{tagOwner.member.slug} · {tagOwner.member.provisioning_state.replace(/_/g, ' ')}
                                </p>
                                {tagOwner.cardCode ? (
                                  <p className="font-mono text-emerald-300">
                                    Pre-written code: {formatCardCode(tagOwner.cardCode)}
                                    {tagOwner.cardCodeDisabled ? ' (switched off)' : ''}
                                  </p>
                                ) : null}
                                <div className="flex flex-wrap gap-2 pt-1">
                                  {profiles.some((p) => p.id === tagOwner.member?.id) ? (
                                    <button
                                      type="button"
                                      onClick={() => handleSelectProfile(tagOwner.member!.id)}
                                      className="rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-zinc-950 hover:bg-emerald-400"
                                    >
                                      Load client in studio
                                    </button>
                                  ) : null}
                                  <Link
                                    href={`/owner/clients/${tagOwner.member.id}`}
                                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-semibold text-zinc-200 hover:bg-zinc-800"
                                  >
                                    Manage card
                                  </Link>
                                </div>
                              </div>
                            ) : tagOwner?.cardCode ? (
                              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-sky-100">
                                <p className="font-bold text-sky-200">
                                  Pre-written card {formatCardCode(tagOwner.cardCode)}
                                  {tagOwner.cardCodeDisabled ? ' (switched off)' : ''}
                                </p>
                                <p className="mt-0.5 text-sky-100/80">Unassigned stock card. Assign it below to a client.</p>
                              </div>
                            ) : tagOwner ? (
                              <div className="rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-zinc-300">
                                Blank or unrecognized tag. Ready to write to the selected client.
                              </div>
                            ) : null}
                          </div>
                        ) : null}

                        <Ntag216PasswordLockPanel
                          tenantId={selectedProfile?.id ?? null}
                          tenantName={selectedProfile?.full_name ?? null}
                          activeUid={scanResult?.cardUid ?? lastBoundUid}
                          refreshToken={lockRefreshToken}
                        />

                        {/* Pre-written code assignment */}
                        {isActive ? (
                          <div className="border-t border-zinc-800 pt-4">
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                              Or assign a pre-written card code
                            </p>
                            <AssignCardForm
                              tenantId={selectedProfile.id}
                              name={selectedProfile.full_name}
                              slug={selectedProfile.slug}
                            />
                            {loadedCodes.length > 0 ? (
                              <ul className="mt-3 divide-y divide-zinc-800 text-xs">
                                {loadedCodes.map((card) => (
                                  <li key={card.code} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                                    <span className="font-mono text-zinc-200">
                                      {formatCardCode(card.code)} · {card.disabled_at ? 'Off' : 'Active'}
                                    </span>
                                    <CardCodeActions code={card.code} linked off={Boolean(card.disabled_at)} />
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </div>
                        ) : null}
                      </div>

                      {/* Right: Reverse QR & Handover Record */}
                      <div className="space-y-5 xl:col-span-5">
                        <div className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                            <QrCode className="h-3.5 w-3.5 text-emerald-400" />
                            CR80 Reverse Backup QR
                          </span>
                          <h3 className="mt-1 text-base font-bold text-white">Print-Ready Vector &amp; PNG</h3>
                          <p className="mt-1 text-xs text-zinc-400">
                            Level H backup QR for phones without NFC. Scans are tracked separately from taps.
                          </p>
                          <div className="mt-5 flex justify-center">
                            {canShare ? (
                              <QrCodePanel
                                value={qrUrl}
                                filenamePrefix={`velox-card-${normalizedSlug}`}
                                size={200}
                                caption={qrUrl}
                              />
                            ) : (
                              <div className="flex h-48 w-48 items-center justify-center rounded-2xl border border-dashed border-zinc-700 p-4 text-center text-xs text-zinc-500">
                                {!isActive
                                  ? 'Approve this client first to activate their QR code.'
                                  : 'Use the saved card address to generate a working QR code.'}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl">
                          <h3 className="text-sm font-bold text-white">Handover record</h3>
                          <p className="mb-3 mt-0.5 text-xs text-zinc-400">Track card model, handover date &amp; private notes.</p>
                          <CardDetailsForm
                            key={`handover-${selectedProfile.id}`}
                            tenantId={selectedProfile.id}
                            initial={{
                              card_model: selectedProfile.card_model,
                              card_given_on: selectedProfile.card_given_on,
                              owner_note: selectedProfile.owner_note,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* TAB 2: CARD DETAILS & LINKS (LinkedIn, Instagram, Phone, WhatsApp, Bio, UPI, Photo, PDF, Links) */}
                {activeTab === 'details' ? (
                  <div className="space-y-4">
                    {loadingDetails ? (
                      <div className="flex items-center gap-2 rounded-3xl border border-zinc-800 bg-zinc-900/70 p-8 text-sm text-zinc-300">
                        <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                        Loading {selectedProfile.full_name}’s profile fields…
                      </div>
                    ) : loadedProfile ? (
                      <ProfileEditor
                        key={`profile-${selectedProfile.id}`}
                        clientId={selectedProfile.id}
                        profile={loadedProfile}
                        onProfileSaved={handleProfileSaved}
                      />
                    ) : (
                      <div className="rounded-3xl border border-amber-500/40 bg-amber-500/10 p-6 text-sm text-amber-100">
                        {profileUnavailable || 'Profile unavailable for this client.'}
                      </div>
                    )}
                  </div>
                ) : null}

                {/* TAB 3: TAP MODE (Hub vs Direct LinkedIn / Instagram / WhatsApp / UPI / Link) */}
                {activeTab === 'tap' ? (
                  <div className="space-y-4">
                    {loadingDetails ? (
                      <div className="flex items-center gap-2 rounded-3xl border border-zinc-800 bg-zinc-900/70 p-8 text-sm text-zinc-300">
                        <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                        Loading tap destination settings…
                      </div>
                    ) : loadedProfile ? (
                      <TapModeSwitcher
                        key={`tap-${selectedProfile.id}:${loadedProfile.tap_mode}:${loadedProfile.direct_redirect_url ?? ''}`}
                        clientId={selectedProfile.id}
                        profile={loadedProfile}
                        onModeUpdated={(tapMode, directRedirectUrl) =>
                          setLoadedProfile((prev) => (prev ? { ...prev, tap_mode: tapMode, direct_redirect_url: directRedirectUrl } : prev))
                        }
                      />
                    ) : (
                      <div className="rounded-3xl border border-amber-500/40 bg-amber-500/10 p-6 text-sm text-amber-100">
                        {profileUnavailable || 'Profile unavailable for this client.'}
                      </div>
                    )}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="rounded-3xl border border-dashed border-zinc-700 bg-zinc-900/50 p-10 text-center">
                <Users className="mx-auto h-8 w-8 text-zinc-500" />
                <p className="mt-3 text-base font-bold text-white">Select a member from the directory</p>
                <p className="mt-1 text-xs text-zinc-400">
                  Click any member on the left to view &amp; edit their LinkedIn, Instagram, links, tap mode, and read/write their NFC card.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

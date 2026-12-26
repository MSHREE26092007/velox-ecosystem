import Link from 'next/link';
import {
  ExternalLink,
  FileText,
  FolderOpen,
  Globe,
  Instagram,
  Linkedin,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShoppingBag,
  Wallet,
} from 'lucide-react';
import { CardLinksList, GoogleDriveLogo } from '@/components/profile/CardLinks';
import { isFolderUrl, isGoogleDriveUrl, isWebsiteLabel, readCardLinks } from '@/lib/card-links';
import type { VendorProfile } from '@/types/velox';

/** Read-only customer card viewer synced live with the founder admin console. Zero editing or NFC writing here. */
export function CustomerCardSummary({ profile }: { profile: VendorProfile }) {
  const links = readCardLinks(profile.links);
  const extraWebsites = links.filter((link) => isWebsiteLabel(link.label) && link.url !== profile.website_url);
  const otherLinks = links.filter((link) => !isWebsiteLabel(link.label));
  const catalogIsFolder = profile.catalog_pdf_url ? isFolderUrl(profile.catalog_pdf_url) : false;
  const catalogIsDrive = profile.catalog_pdf_url ? isGoogleDriveUrl(profile.catalog_pdf_url) : false;

  const details = [
    { label: 'Phone', value: profile.phone, icon: Phone },
    { label: 'WhatsApp', value: profile.whatsapp_number, icon: MessageCircle },
    { label: 'Email on card', value: profile.email, icon: Mail },
    { label: 'City / Location', value: profile.location, icon: MapPin },
    { label: 'LinkedIn', value: profile.linkedin_handle, icon: Linkedin },
    { label: 'Instagram', value: profile.instagram_handle, icon: Instagram },
    { label: 'UPI ID', value: profile.upi_id, icon: Wallet },
  ].filter((item) => Boolean(item.value));

  return (
    <section className="space-y-5 rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
            <Lock className="h-3 w-3" />
            Viewing Portal • Managed by Velox Admin
          </span>
          <h2 className="mt-2 text-lg font-bold text-white">Your synced card details</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            This portal is read-only for card security. Only the Velox Connect founder approves updates and writes physical NFC cards.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/c/${profile.slug}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
          >
            View live card
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/request"
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20"
          >
            Request update / new card
          </Link>
          <Link
            href="/shop"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-emerald-400" />
            Buy card
          </Link>
        </div>
      </div>

      {/* Identity */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4">
        <p className="text-base font-bold text-white">{profile.full_name}</p>
        {(profile.job_title || profile.business_name || profile.industry) ? (
          <p className="mt-0.5 text-xs text-emerald-300">
            {[profile.job_title, profile.business_name, profile.industry].filter(Boolean).join(' • ')}
          </p>
        ) : null}
        {profile.bio ? <p className="mt-2 text-xs leading-relaxed text-zinc-300">{profile.bio}</p> : null}
      </div>

      {/* Contact & socials */}
      {details.length > 0 ? (
        <dl className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {details.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3">
                <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  <Icon className="h-3.5 w-3.5 text-emerald-400" />
                  {item.label}
                </dt>
                <dd className="mt-1 break-words text-xs font-medium text-zinc-200">{item.value}</dd>
              </div>
            );
          })}
        </dl>
      ) : null}

      {/* Websites */}
      {(profile.website_url || extraWebsites.length > 0) ? (
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Websites</h3>
          <div className="flex flex-wrap gap-2">
            {profile.website_url ? (
              <a
                href={profile.website_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-semibold text-cyan-200 hover:border-cyan-500/40"
              >
                <Globe className="h-3.5 w-3.5 text-cyan-400" />
                {extraWebsites.length > 0 ? 'Website 1' : 'Website'}
              </a>
            ) : null}
            {extraWebsites.map((site, idx) => (
              <a
                key={`${site.url}-${idx}`}
                href={site.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-semibold text-cyan-200 hover:border-cyan-500/40"
              >
                <Globe className="h-3.5 w-3.5 text-cyan-400" />
                {site.label}
              </a>
            ))}
          </div>
        </div>
      ) : null}

      {/* Catalog */}
      {profile.catalog_pdf_url ? (
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Catalog</h3>
          <a
            href={profile.catalog_pdf_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-emerald-500/40"
          >
            {catalogIsFolder ? (
              <FolderOpen className="h-4 w-4 text-amber-300" />
            ) : catalogIsDrive ? (
              <GoogleDriveLogo className="h-4 w-4" />
            ) : (
              <FileText className="h-4 w-4 text-emerald-400" />
            )}
            {catalogIsFolder
              ? 'Open Catalog Folder'
              : catalogIsDrive
                ? 'Open Drive Catalog'
                : 'Open PDF Catalog'}
            <ExternalLink className="h-3 w-3 text-zinc-400" />
          </a>
        </div>
      ) : null}

      {/* Extra branded links */}
      {otherLinks.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Card links ({otherLinks.length})</h3>
          <CardLinksList links={otherLinks} />
        </div>
      ) : null}
    </section>
  );
}

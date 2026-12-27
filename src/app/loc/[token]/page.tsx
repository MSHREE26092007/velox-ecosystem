import Link from 'next/link';
import { Clock, ExternalLink, MapPin, MessageCircle, Navigation, Phone, ShieldAlert } from 'lucide-react';
import {
  buildAppleMapsUrl,
  buildGoogleMapsUrl,
  buildOsmEmbedUrl,
  buildWhatsAppLocationShareUrl,
  isLocationActive,
} from '@/lib/location/geo';
import { loadLocationShareByToken } from '@/lib/platform/network';
import { VELOX_SITE_ORIGIN } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Live Shared Location | Velox Connect' };

export default async function SharedLocationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const loaded = await loadLocationShareByToken(token).catch(() => null);

  if (!loaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-6 text-zinc-200">
        <div className="max-w-md space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900 p-6 text-center">
          <MapPin className="mx-auto h-10 w-10 text-zinc-500" />
          <h1 className="text-lg font-bold text-white">Location link not found</h1>
          <p className="text-sm text-zinc-400">
            This live location link does not exist or has been removed.
          </p>
          <Link
            href="/"
            className="inline-flex rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
          >
            Back to Velox Connect
          </Link>
        </div>
      </div>
    );
  }

  const { share, target } = loaded;
  const active = isLocationActive(share);
  const gUrl = buildGoogleMapsUrl(share.lat, share.lng);
  const aUrl = buildAppleMapsUrl(share.lat, share.lng, share.label);
  const shareUrl = `${VELOX_SITE_ORIGIN.replace(/\/$/, '')}/loc/${share.token}`;
  const waUrl = buildWhatsAppLocationShareUrl({
    senderName: share.sender_name,
    label: share.label,
    shareUrl,
    mapsUrl: gUrl,
    note: share.note,
  });

  return (
    <div className="min-h-screen bg-zinc-950 px-4 py-8 text-zinc-100 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-5">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400 hover:text-emerald-300">
          <MapPin className="h-4 w-4" />
          Velox Connect • Live Location
        </Link>

        {!active ? (
          <div className="space-y-3 rounded-3xl border border-amber-500/40 bg-zinc-900 p-6">
            <div className="flex items-center gap-2 text-amber-300">
              <ShieldAlert className="h-5 w-5" />
              <h1 className="text-lg font-bold">This location share has ended</h1>
            </div>
            <p className="text-sm text-zinc-300">
              <strong>{share.sender_name}</strong> stopped sharing or this link expired for privacy.
            </p>
            {target ? (
              <Link
                href={`/c/${target.slug}`}
                className="inline-flex rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950"
              >
                Open {target.fullName}&apos;s Card
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="space-y-4 rounded-3xl border border-emerald-500/35 bg-zinc-900/90 p-5 shadow-2xl sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  Live Share
                </span>
                <h1 className="mt-2 text-2xl font-extrabold text-white">{share.label}</h1>
                <p className="text-sm text-zinc-300">
                  Shared by <strong className="text-white">{share.sender_name}</strong>
                  {target ? (
                    <>
                      {' '}with{' '}
                      <Link href={`/c/${target.slug}`} className="font-semibold text-amber-300 underline">
                        {target.fullName}
                      </Link>
                    </>
                  ) : null}
                </p>
                {share.note ? <p className="mt-1 text-sm text-zinc-400">{share.note}</p> : null}
              </div>
              <div className="text-right text-[11px] text-zinc-400">
                <p className="font-mono text-zinc-300">
                  {share.lat.toFixed(5)}, {share.lng.toFixed(5)}
                </p>
                {share.accuracy_m ? <p>±{Math.round(share.accuracy_m)} m accuracy</p> : null}
                {share.expires_at ? (
                  <p className="mt-1 inline-flex items-center gap-1 text-amber-300">
                    <Clock className="h-3 w-3" />
                    Until {new Date(share.expires_at).toLocaleString()}
                  </p>
                ) : (
                  <p className="mt-1 text-emerald-300">Active until stopped</p>
                )}
              </div>
            </div>

            <iframe
              title={`Map for ${share.label}`}
              src={buildOsmEmbedUrl(share.lat, share.lng)}
              className="h-80 w-full rounded-2xl border border-zinc-800 bg-zinc-950"
            />

            <div className="flex flex-wrap gap-2.5 text-xs font-bold">
              <a
                href={gUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-zinc-950 hover:bg-emerald-400"
              >
                <Navigation className="h-4 w-4" /> Navigate in Google Maps
              </a>
              <a
                href={aUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-zinc-200 hover:border-amber-400"
              >
                <ExternalLink className="h-4 w-4" /> Apple Maps
              </a>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#25D366]/50 bg-[#25D366]/15 px-4 py-2.5 text-[#4ade80]"
              >
                <MessageCircle className="h-4 w-4" /> Forward on WhatsApp
              </a>
              {share.sender_phone ? (
                <a
                  href={`tel:${share.sender_phone.replace(/[^+\d]/g, '')}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-zinc-200 hover:border-emerald-400"
                >
                  <Phone className="h-4 w-4" /> Call {share.sender_name}
                </a>
              ) : null}
            </div>

            <div className="border-t border-zinc-800 pt-3 text-[11px] text-zinc-500">
              Map data © OpenStreetMap contributors. Coordinates are only captured after explicit consent.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

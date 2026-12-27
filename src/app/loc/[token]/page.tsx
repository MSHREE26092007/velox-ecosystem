import Link from 'next/link';
import { MapPin } from 'lucide-react';
import { LiveLocationViewer } from '@/components/location/LiveLocationViewer';
import { isLocationActive } from '@/lib/location/geo';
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
  const shareUrl = `${VELOX_SITE_ORIGIN.replace(/\/$/, '')}/loc/${share.token}`;

  return (
    <div className="min-h-screen bg-zinc-950 px-4 py-8 text-zinc-100 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400 hover:text-emerald-300"
        >
          <MapPin className="h-4 w-4" />
          Velox Connect • Live Location
        </Link>

        <LiveLocationViewer
          shareUrl={shareUrl}
          target={target ? { slug: target.slug, fullName: target.fullName } : null}
          initial={{
            token: share.token,
            senderName: share.sender_name,
            senderPhone: share.sender_phone,
            label: share.label,
            note: share.note,
            lat: share.lat,
            lng: share.lng,
            accuracy_m: share.accuracy_m,
            is_live_stream: share.is_live_stream,
            last_updated_at: share.last_updated_at,
            updates_count: share.updates_count,
            arrived: share.arrived,
            speed_mps: share.speed_mps,
            expires_at: share.expires_at,
            active: isLocationActive(share),
          }}
        />
      </div>
    </div>
  );
}

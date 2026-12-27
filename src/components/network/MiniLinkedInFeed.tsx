'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  Briefcase,
  Compass,
  ExternalLink,
  Heart,
  LocateFixed,
  MapPin,
  MessageSquare,
  Navigation,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  addPostCommentAction,
  createNetworkPostAction,
  deleteNetworkPostAction,
  toggleFollowMemberAction,
  togglePostLikeAction,
} from '@/app/dashboard/network-actions';
import { buildGoogleMapsUrl, buildOsmEmbedUrl, type NetworkPostType } from '@/lib/location/geo';
import type { NetworkFilter, NetworkMemberSummary, NetworkPostItem } from '@/lib/platform/network';
import { VoiceMicButton } from '@/components/ui/VoiceMicButton';

const POST_TYPE_META: Record<NetworkPostType, { label: string; cls: string }> = {
  update: { label: 'Update', cls: 'border-zinc-700 bg-zinc-800/80 text-zinc-200' },
  milestone: { label: 'Milestone', cls: 'border-amber-500/40 bg-amber-500/15 text-amber-200' },
  hiring: { label: 'Hiring', cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200' },
  looking_for: { label: 'Looking For', cls: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200' },
  showcase: { label: 'Showcase', cls: 'border-purple-500/40 bg-purple-500/15 text-purple-200' },
  location_checkin: { label: 'Check-In', cls: 'border-rose-500/40 bg-rose-500/15 text-rose-200' },
};

const FILTERS: Array<{ id: NetworkFilter; label: string }> = [
  { id: 'all', label: 'All Posts' },
  { id: 'following', label: 'Following' },
  { id: 'hiring', label: 'Hiring' },
  { id: 'looking_for', label: 'Looking For' },
  { id: 'showcase', label: 'Showcases' },
  { id: 'location_checkin', label: 'Check-Ins' },
];

function MemberAvatar({ member, size = 'md' }: { member: NetworkMemberSummary; size?: 'sm' | 'md' | 'lg' }) {
  const dim = size === 'lg' ? 'h-14 w-14 text-lg' : size === 'sm' ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm';
  const initials = member.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
  if (member.avatarUrl && member.avatarUrl.startsWith('https://')) {
    return (
      <img
        src={member.avatarUrl}
        alt={member.fullName}
        className={`${dim} shrink-0 rounded-full border border-amber-400/40 object-cover`}
      />
    );
  }
  return (
    <span className={`${dim} flex shrink-0 items-center justify-center rounded-full border border-amber-400/40 bg-gradient-to-br from-amber-500/25 to-emerald-500/20 font-extrabold text-amber-200`}>
      {initials || 'V'}
    </span>
  );
}

function relativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function MiniLinkedInFeed({
  viewer,
  stats,
  activeFilter,
  initialPosts,
  suggestedMembers,
}: {
  viewer: NetworkMemberSummary | null;
  stats: { postsCount: number; followersCount: number; followingCount: number } | null;
  activeFilter: NetworkFilter;
  initialPosts: NetworkPostItem[];
  suggestedMembers: NetworkMemberSummary[];
}) {
  const [posts, setPosts] = useState(initialPosts);
  const [suggested, setSuggested] = useState(suggestedMembers);
  const [postType, setPostType] = useState<NetworkPostType>('update');
  const [body, setBody] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [city, setCity] = useState(viewer?.city ?? '');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  const attachGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setNotice({ text: 'GPS is not supported in this browser.', isError: true });
      return;
    }
    setGpsBusy(true);
    setNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setPostType('location_checkin');
        setGpsBusy(false);
      },
      () => {
        setGpsBusy(false);
        setNotice({ text: 'Allow location permission to attach a live GPS check-in.', isError: true });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  const publishPost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewer || !body.trim()) return;
    setNotice(null);
    startTransition(async () => {
      const res = await createNetworkPostAction({
        postType,
        body: body.trim(),
        mediaUrl: mediaUrl.trim(),
        city: city.trim(),
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
      });
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      const newPost: NetworkPostItem = {
        id: res.data.id,
        tenantId: viewer.tenantId,
        postType,
        body: body.trim(),
        mediaUrl: mediaUrl.trim() || null,
        city: city.trim() || null,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        likesCount: 0,
        commentsCount: 0,
        createdAt: new Date().toISOString(),
        likedByMe: false,
        followingAuthor: false,
        author: viewer,
        comments: [],
      };
      setPosts((prev) => [newPost, ...prev]);
      setBody('');
      setMediaUrl('');
      setCoords(null);
      setNotice({ text: 'Posted to Velox Network! (+15 XP)' });
    });
  };

  const toggleLike = (postId: string) => {
    if (!viewer) {
      setNotice({ text: 'Sign in to like posts.', isError: true });
      return;
    }
    startTransition(async () => {
      const res = await togglePostLikeAction(postId);
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, likedByMe: res.data.liked, likesCount: res.data.likesCount } : p,
        ),
      );
    });
  };

  const submitComment = (postId: string) => {
    if (!viewer) {
      setNotice({ text: 'Sign in to comment.', isError: true });
      return;
    }
    const text = (commentDrafts[postId] ?? '').trim();
    if (!text) return;
    startTransition(async () => {
      const res = await addPostCommentAction({ postId, body: text });
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                commentsCount: res.data.commentsCount,
                comments: [...p.comments, res.data.comment],
              }
            : p,
        ),
      );
      setCommentDrafts((d) => ({ ...d, [postId]: '' }));
    });
  };

  const toggleFollow = (targetTenantId: string) => {
    if (!viewer) {
      setNotice({ text: 'Sign in to follow members.', isError: true });
      return;
    }
    startTransition(async () => {
      const res = await toggleFollowMemberAction(targetTenantId);
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setSuggested((prev) =>
        prev.map((m) => (m.tenantId === targetTenantId ? { ...m, isFollowing: res.data.following } : m)),
      );
      setPosts((prev) =>
        prev.map((p) =>
          p.tenantId === targetTenantId ? { ...p, followingAuthor: res.data.following } : p,
        ),
      );
    });
  };

  const removePost = (postId: string) => {
    startTransition(async () => {
      const res = await deleteNetworkPostAction(postId);
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    });
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 overflow-x-clip lg:grid-cols-[260px_minmax(0,1fr)_280px]">
      {/* Left Rail: Mini Profile */}
      <aside className="min-w-0 space-y-4">
        {viewer ? (
          <div className="overflow-hidden rounded-3xl border border-amber-500/30 bg-zinc-900/85 shadow-xl">
            <div className="h-14 bg-gradient-to-r from-amber-500/30 via-yellow-500/20 to-emerald-500/25" />
            <div className="-mt-7 px-4 pb-5">
              <MemberAvatar member={viewer} size="lg" />
              <h2 className="mt-2.5 text-base font-extrabold text-white">{viewer.fullName}</h2>
              <p className="text-xs text-zinc-400">
                {[viewer.jobTitle, viewer.businessName].filter(Boolean).join(' · ') || 'Velox Founder'}
              </p>
              {viewer.city ? (
                <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-amber-300">
                  <MapPin className="h-3 w-3" /> {viewer.city}
                </p>
              ) : null}

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/70 p-2.5 text-center text-[11px]">
                <div>
                  <p className="font-mono text-sm font-extrabold text-white">{stats?.postsCount ?? 0}</p>
                  <p className="text-zinc-500">Posts</p>
                </div>
                <div>
                  <p className="font-mono text-sm font-extrabold text-emerald-300">{stats?.followersCount ?? 0}</p>
                  <p className="text-zinc-500">Followers</p>
                </div>
                <div>
                  <p className="font-mono text-sm font-extrabold text-amber-300">{stats?.followingCount ?? 0}</p>
                  <p className="text-zinc-500">Following</p>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-1.5 text-xs font-semibold">
                <Link href={`/c/${viewer.slug}`} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-200 hover:border-amber-400">
                  View My NFC Card
                </Link>
                <Link href="/dashboard?tab=contacts" className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-200 hover:border-emerald-400">
                  My Connections (A–Z)
                </Link>
                <Link href="/network/messages" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-200 hover:bg-amber-500/20">
                  Direct Messages (DMs)
                </Link>
                <Link href="/dashboard?tab=locations" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-emerald-200 hover:bg-emerald-500/20">
                  Live Location Inbox
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3 rounded-3xl border border-amber-500/35 bg-zinc-900/85 p-5 shadow-xl">
            <Sparkles className="h-7 w-7 text-amber-300" />
            <h2 className="text-base font-extrabold text-white">Velox Network</h2>
            <p className="text-xs leading-relaxed text-zinc-400">
              A mini LinkedIn built right inside Velox Connect. Share founder updates, hiring posts, showcases, and live GPS check-ins.
            </p>
            <Link
              href="/login?next=/network"
              className="block rounded-xl bg-emerald-500 py-2.5 text-center text-xs font-extrabold text-zinc-950 hover:bg-emerald-400"
            >
              Sign in to post &amp; follow
            </Link>
            <Link
              href="/request"
              className="block rounded-xl border border-zinc-700 py-2 text-center text-xs font-semibold text-zinc-200 hover:border-amber-400"
            >
              Request a Velox Card
            </Link>
          </div>
        )}
      </aside>

      {/* Center Feed */}
      <main className="min-w-0 space-y-4">
        {notice ? (
          <div
            className={`rounded-2xl border px-4 py-2.5 text-xs font-semibold ${
              notice.isError
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
            }`}
          >
            {notice.text}
          </div>
        ) : null}

        {viewer ? (
          <form onSubmit={publishPost} className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/85 p-4 shadow-xl sm:p-5">
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(POST_TYPE_META) as NetworkPostType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setPostType(type)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                    postType === type
                      ? 'border-amber-400 bg-amber-400 text-zinc-950'
                      : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-amber-400/60'
                  }`}
                >
                  {POST_TYPE_META[type].label}
                </button>
              ))}
            </div>

            <textarea
              required
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share a business update, milestone, hiring need, or live event check-in…"
              className="w-full rounded-2xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-400"
            />

            <div className="grid gap-2 sm:grid-cols-2">
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City / Event (optional)"
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
              />
              <input
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder="https:// link or image URL (optional)"
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>

            {coords ? (
              <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" />
                  GPS pin attached ({coords.lat.toFixed(4)}, {coords.lng.toFixed(4)})
                </span>
                <button type="button" onClick={() => setCoords(null)} className="text-[11px] underline">
                  Remove
                </button>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={gpsBusy}
                  onClick={attachGps}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20"
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                  {gpsBusy ? 'Locating…' : 'Attach Live Check-In'}
                </button>
                <VoiceMicButton
                  label="Voice Post"
                  onTranscript={(text) => setBody((prev) => (prev ? `${prev.trimEnd()} ${text}` : text))}
                />
              </div>
              <button
                type="submit"
                disabled={pending || !body.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-5 py-2 text-xs font-extrabold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" /> Publish Post
              </button>
            </div>
          </form>
        ) : null}

        {/* Filter Bar */}
        <nav className="w-full max-w-full overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Feed filters">
          <div className="flex w-max gap-1.5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-1.5">
            {FILTERS.map((f) => (
              <Link
                key={f.id}
                href={f.id === 'all' ? '/network' : `/network?filter=${f.id}`}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  activeFilter === f.id
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                {f.label}
              </Link>
            ))}
          </div>
        </nav>

        {/* Feed Posts */}
        {posts.length === 0 ? (
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-8 text-center">
            <Compass className="mx-auto h-9 w-9 text-zinc-500" />
            <h3 className="mt-3 text-base font-bold text-white">No posts yet in this view</h3>
            <p className="mt-1 text-xs text-zinc-400">
              {activeFilter === 'following'
                ? 'Follow founders on the right to see their latest updates here.'
                : 'Be the first Velox member to share an update, hiring post, or live check-in!'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => {
              const meta = POST_TYPE_META[post.postType] ?? POST_TYPE_META.update;
              const isOwn = viewer?.tenantId === post.tenantId;
              const isImg = post.mediaUrl && /\.(png|jpe?g|webp|gif)(\?|$)/i.test(post.mediaUrl);
              const commentsShown = Boolean(openComments[post.id]);

              return (
                <article key={post.id} className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/80 p-4 shadow-xl sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Link href={post.author.slug ? `/c/${post.author.slug}` : '#'}>
                        <MemberAvatar member={post.author} />
                      </Link>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            href={post.author.slug ? `/c/${post.author.slug}` : '#'}
                            className="truncate text-sm font-extrabold text-white hover:text-amber-300"
                          >
                            {post.author.fullName}
                          </Link>
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}>
                            {meta.label}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-zinc-400">
                          {[post.author.jobTitle, post.author.businessName, post.city].filter(Boolean).join(' · ') || 'Velox Member'}{' '}
                          · {relativeTime(post.createdAt)}
                        </p>
                      </div>
                    </div>

                    {isOwn ? (
                      <button
                        type="button"
                        aria-label="Delete post"
                        onClick={() => removePost(post.id)}
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : viewer ? (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => toggleFollow(post.tenantId)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                          post.followingAuthor
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-zinc-700 bg-zinc-950 text-zinc-200 hover:border-amber-400'
                        }`}
                      >
                        {post.followingAuthor ? <UserCheck className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
                        {post.followingAuthor ? 'Following' : 'Follow'}
                      </button>
                    ) : null}
                  </div>

                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">{post.body}</p>

                  {post.mediaUrl ? (
                    isImg ? (
                      <img
                        src={post.mediaUrl}
                        alt="Post attachment"
                        className="max-h-96 w-full rounded-2xl border border-zinc-800 object-cover"
                      />
                    ) : (
                      <a
                        href={post.mediaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs font-semibold text-cyan-300 hover:border-cyan-500/50"
                      >
                        <span className="truncate">{post.mediaUrl}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      </a>
                    )
                  ) : null}

                  {post.lat !== null && post.lng !== null ? (
                    <div className="space-y-2 rounded-2xl border border-emerald-500/25 bg-zinc-950/70 p-2.5">
                      <iframe
                        title={`Check-in map by ${post.author.fullName}`}
                        src={buildOsmEmbedUrl(post.lat, post.lng)}
                        className="h-44 w-full rounded-xl border border-zinc-800 bg-zinc-900"
                        loading="lazy"
                      />
                      <div className="flex items-center justify-between px-1 text-[11px]">
                        <span className="inline-flex items-center gap-1 text-emerald-300">
                          <MapPin className="h-3 w-3" />
                          {post.city || `${post.lat.toFixed(4)}, ${post.lng.toFixed(4)}`}
                        </span>
                        <a
                          href={buildGoogleMapsUrl(post.lat, post.lng)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-amber-300 hover:text-amber-200"
                        >
                          <Navigation className="h-3 w-3" /> Open in Maps
                        </a>
                      </div>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800/80 pt-3 text-xs">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => toggleLike(post.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-semibold transition ${
                        post.likedByMe
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-zinc-950 text-zinc-300 hover:text-white'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${post.likedByMe ? 'fill-current' : ''}`} />
                      {post.likesCount}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenComments((prev) => ({ ...prev, [post.id]: !prev[post.id] }))}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-950 px-3 py-1.5 font-semibold text-zinc-300 hover:text-white"
                    >
                      <MessageSquare className="h-4 w-4" />
                      {post.commentsCount} {post.commentsCount === 1 ? 'Comment' : 'Comments'}
                    </button>
                    {post.author.slug ? (
                      <div className="ml-auto flex items-center gap-1.5">
                        {viewer && !isOwn ? (
                          <Link
                            href={`/network/messages?to=${encodeURIComponent(post.author.slug)}`}
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20"
                          >
                            Message
                          </Link>
                        ) : null}
                        <Link
                          href={`/c/${post.author.slug}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-[11px] font-semibold text-amber-200 hover:border-amber-400"
                        >
                          <Briefcase className="h-3.5 w-3.5" /> Open Card
                        </Link>
                      </div>
                    ) : null}
                  </div>

                  {commentsShown ? (
                    <div className="space-y-2.5 border-t border-zinc-800/70 pt-3">
                      {post.comments.map((c) => (
                        <div key={c.id} className="flex items-start gap-2.5 rounded-2xl bg-zinc-950/75 p-2.5 text-xs">
                          <MemberAvatar member={c.author} size="sm" />
                          <div className="min-w-0">
                            <p className="font-bold text-white">
                              {c.author.fullName}{' '}
                              <span className="font-normal text-zinc-500">· {relativeTime(c.createdAt)}</span>
                            </p>
                            <p className="mt-0.5 text-zinc-300">{c.body}</p>
                          </div>
                        </div>
                      ))}
                      {viewer ? (
                        <div className="flex gap-2">
                          <input
                            value={commentDrafts[post.id] ?? ''}
                            onChange={(e) => setCommentDrafts((d) => ({ ...d, [post.id]: e.target.value }))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                submitComment(post.id);
                              }
                            }}
                            placeholder="Write a comment…"
                            className="flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                          />
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => submitComment(post.id)}
                            className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                          >
                            Reply
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Right Rail: People You May Know + Location Shortcut */}
      <aside className="space-y-4">
        <div className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/85 p-4 shadow-xl">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-extrabold text-white">Founders on Velox</h2>
          </div>
          {suggested.length === 0 ? (
            <p className="text-xs text-zinc-500">No other members listed yet.</p>
          ) : (
            <div className="space-y-3">
              {suggested.map((m) => (
                <div key={m.tenantId} className="flex items-center justify-between gap-2.5">
                  <Link href={`/c/${m.slug}`} className="flex min-w-0 items-center gap-2.5">
                    <MemberAvatar member={m} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white hover:text-amber-300">{m.fullName}</p>
                      <p className="truncate text-[10px] text-zinc-400">
                        {m.businessName || m.jobTitle || m.city || 'Velox Card'}
                      </p>
                    </div>
                  </Link>
                  {viewer ? (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => toggleFollow(m.tenantId)}
                      className={`shrink-0 rounded-lg border px-2 py-1 text-[10px] font-bold ${
                        m.isFollowing
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-200 hover:border-amber-400'
                      }`}
                    >
                      {m.isFollowing ? 'Following' : '+ Follow'}
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
          <Link href="/directory" className="block pt-1 text-center text-xs font-semibold text-emerald-300 hover:text-emerald-200">
            Browse full directory →
          </Link>
        </div>

        <div className="space-y-2 rounded-3xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs">
          <p className="font-extrabold text-emerald-200">Live Location Sharing</p>
          <p className="text-emerald-100/80">
            Attach your current GPS pin to any post above, or send a private live map link straight to clients from your dashboard.
          </p>
          <Link
            href="/dashboard?tab=locations"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 font-bold text-zinc-950 hover:bg-emerald-400"
          >
            <MapPin className="h-3.5 w-3.5" /> Open Live Location
          </Link>
        </div>
      </aside>
    </div>
  );
}

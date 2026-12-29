'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  CalendarDays,
  CheckCheck,
  Handshake,
  Heart,
  Lock,
  MapPin,
  MessageCircle,
  MessageSquare,
  Sparkles,
  UserPlus,
} from 'lucide-react';

interface NotifItem {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  is_read: boolean;
  created_at: string;
}

function relativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return 'now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  return `${Math.floor(diffSec / 86400)}d`;
}

function KindIcon({ kind }: { kind: string }) {
  if (kind === 'id_request') return <Lock className="h-4 w-4 text-amber-300" />;
  if (kind === 'location') return <MapPin className="h-4 w-4 text-emerald-400" />;
  if (kind === 'dm') return <MessageCircle className="h-4 w-4 text-cyan-300" />;
  if (kind === 'handshake') return <Handshake className="h-4 w-4 text-amber-300" />;
  if (kind === 'lead' || kind === 'requirement') return <UserPlus className="h-4 w-4 text-emerald-400" />;
  if (kind === 'booking') return <CalendarDays className="h-4 w-4 text-cyan-300" />;
  if (kind === 'network_like') return <Heart className="h-4 w-4 text-rose-400" />;
  if (kind === 'network_comment') return <MessageSquare className="h-4 w-4 text-sky-300" />;
  if (kind === 'network_follow') return <UserPlus className="h-4 w-4 text-purple-300" />;
  return <Sparkles className="h-4 w-4 text-amber-300" />;
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotifItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      if (json?.ok) {
        setItems(Array.isArray(json.notifications) ? json.notifications : []);
        setUnread(Number(json.unreadCount ?? 0));
      }
    } catch {
      // Ignore transient network errors during background poll
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 30_000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const markRead = async (id: string) => {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnread((c) => Math.max(0, c - 1));
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }).catch(() => undefined);
  };

  const markAllRead = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnread(0);
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAll: true }),
    }).catch(() => undefined);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={`Notifications${unread > 0 ? ` (${unread} unread)` : ''}`}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) load();
        }}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-200 transition hover:border-amber-400 hover:text-white"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-extrabold text-zinc-950 shadow">
            {unread > 99 ? '99+' : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-amber-500/35 bg-zinc-950 shadow-2xl">
          <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
            <div>
              <p className="text-xs font-extrabold text-white">Notifications</p>
              <p className="text-[10px] text-zinc-400">{unread} unread</p>
            </div>
            {unread > 0 ? (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2 py-1 text-[10px] font-semibold text-amber-300 hover:border-amber-400"
              >
                <CheckCheck className="h-3 w-3" /> Mark all read
              </button>
            ) : null}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-zinc-800/80">
            {loading && items.length === 0 ? (
              <p className="p-4 text-center text-xs text-zinc-500">Loading…</p>
            ) : items.length === 0 ? (
              <p className="p-5 text-center text-xs text-zinc-500">
                No notifications yet. Activity from card taps, locations, likes, and DMs will appear here.
              </p>
            ) : (
              items.map((n) => {
                const inner = (
                  <div
                    className={`flex items-start gap-2.5 px-4 py-3 text-left transition hover:bg-zinc-900 ${
                      n.is_read ? 'opacity-75' : 'bg-amber-500/5'
                    }`}
                  >
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-900">
                      <KindIcon kind={n.kind} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold leading-snug text-white">{n.title}</p>
                        <span className="shrink-0 text-[10px] text-zinc-500">{relativeTime(n.created_at)}</span>
                      </div>
                      {n.body ? <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-400">{n.body}</p> : null}
                    </div>
                    {!n.is_read ? <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-amber-400" /> : null}
                  </div>
                );
                if (n.href) {
                  return (
                    <Link
                      key={n.id}
                      href={n.href}
                      onClick={() => {
                        if (!n.is_read) markRead(n.id);
                        setOpen(false);
                      }}
                      className="block"
                    >
                      {inner}
                    </Link>
                  );
                }
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      if (!n.is_read) markRead(n.id);
                    }}
                    className="block w-full"
                  >
                    {inner}
                  </button>
                );
              })
            )}
          </div>
          <div className="border-t border-zinc-800 bg-zinc-900/60 px-4 py-2 text-center">
            <Link
              href="/network/messages"
              onClick={() => setOpen(false)}
              className="text-[11px] font-bold text-emerald-300 hover:underline"
            >
              Open Direct Messages →
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CreditCard,
  ExternalLink,
  LocateFixed,
  MapPin,
  MessageCircle,
  Search,
  Send,
  UserPlus,
} from 'lucide-react';
import type { DmConversationSummary, DmMessageItem } from '@/lib/platform/messages';
import type { NetworkMemberSummary } from '@/lib/platform/network';
import { VoiceMicButton } from '@/components/ui/VoiceMicButton';

function Avatar({ name, url }: { name: string; url: string | null }) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
  if (url && url.startsWith('https://')) {
    return <img src={url} alt={name} className="h-9 w-9 shrink-0 rounded-full border border-amber-400/40 object-cover" />;
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-amber-400/40 bg-gradient-to-br from-amber-500/25 to-emerald-500/20 text-xs font-extrabold text-amber-200">
      {initials || 'V'}
    </span>
  );
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60_000);
  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m`;
  if (diffMin < 1440) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

export function DirectMessagesClient({
  viewer,
  initialConversations,
  initialActiveId,
  initialMessages,
  directoryMembers,
  siteOrigin,
}: {
  viewer: NetworkMemberSummary;
  initialConversations: DmConversationSummary[];
  initialActiveId: string | null;
  initialMessages: DmMessageItem[];
  directoryMembers: NetworkMemberSummary[];
  siteOrigin: string;
}) {
  const [conversations, setConversations] = useState(initialConversations);
  const [activeId, setActiveId] = useState<string | null>(initialActiveId);
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const activeConv = conversations.find((c) => c.id === activeId) ?? null;

  const refreshConversations = useCallback(async () => {
    const res = await fetch('/api/messages', { cache: 'no-store' }).catch(() => null);
    if (!res || !res.ok) return;
    const json = await res.json();
    if (json?.ok && Array.isArray(json.conversations)) {
      setConversations(json.conversations);
    }
  }, []);

  const loadThread = useCallback(async (convId: string) => {
    const res = await fetch(`/api/messages?conversationId=${encodeURIComponent(convId)}`, {
      cache: 'no-store',
    }).catch(() => null);
    if (!res || !res.ok) return;
    const json = await res.json();
    if (json?.ok && Array.isArray(json.messages)) {
      setMessages(json.messages);
      setConversations((prev) => prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c)));
    }
  }, []);

  useEffect(() => {
    if (!activeId) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadThread(activeId);
        refreshConversations();
      }
    }, 5_000);
    return () => clearInterval(timer);
  }, [activeId, loadThread, refreshConversations]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const openConv = async (convId: string) => {
    setActiveId(convId);
    setError(null);
    await loadThread(convId);
  };

  const sendMessagePayload = async (payload: {
    conversationId?: string;
    targetTenantId?: string;
    body: string;
    attachmentType?: 'none' | 'card' | 'location' | 'catalog';
    attachmentUrl?: string;
    attachmentLabel?: string;
  }) => {
    setError(null);
    setSending(true);
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || 'Could not send message.');
        return;
      }
      if (json.conversationId && json.conversationId !== activeId) {
        setActiveId(json.conversationId);
      }
      setMessages((prev) => [...prev, json.message as DmMessageItem]);
      await refreshConversations();
    } catch {
      setError('Network error while sending message.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !draft.trim()) return;
    const text = draft.trim();
    setDraft('');
    await sendMessagePayload({ conversationId: activeId, body: text });
  };

  const sendMyCard = async () => {
    if (!activeId) return;
    const url = `${siteOrigin.replace(/\/$/, '')}/c/${viewer.slug}`;
    await sendMessagePayload({
      conversationId: activeId,
      body: `Here is my Velox digital business card (${viewer.fullName}).`,
      attachmentType: 'card',
      attachmentUrl: url,
      attachmentLabel: `${viewer.fullName} — Velox Card`,
    });
  };

  const sendLiveLocation = () => {
    if (!activeId) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Location services are not supported in this browser.');
      return;
    }
    setGpsBusy(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const locRes = await fetch('/api/location-shares', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              targetSlug: activeConv?.peer.slug || undefined,
              senderName: viewer.fullName,
              label: `Shared in chat`,
              note: 'Sent via Velox Direct Messages',
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracyM: pos.coords.accuracy ?? null,
              expiry: '1h',
              publicOnCard: false,
            }),
          });
          const locJson = await locRes.json();
          if (!locRes.ok || !locJson.ok) {
            setError(locJson.error || 'Could not capture location.');
            return;
          }
          await sendMessagePayload({
            conversationId: activeId,
            body: 'Shared my current location pin (expires in 1 hour).',
            attachmentType: 'location',
            attachmentUrl: locJson.shareUrl,
            attachmentLabel: 'Open Live Map Pin',
          });
        } finally {
          setGpsBusy(false);
        }
      },
      () => {
        setGpsBusy(false);
        setError('Allow location access to send a live GPS pin.');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  const startChatWith = async (member: NetworkMemberSummary) => {
    setPickerOpen(false);
    setPickerQuery('');
    const existing = conversations.find((c) => c.peer.tenantId === member.tenantId);
    if (existing) {
      await openConv(existing.id);
      return;
    }
    await sendMessagePayload({
      targetTenantId: member.tenantId,
      body: `Hi ${member.fullName}! Connected on Velox Connect.`,
    });
  };

  const filteredMembers = directoryMembers.filter((m) => {
    if (m.tenantId === viewer.tenantId) return false;
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      m.fullName.toLowerCase().includes(q) ||
      (m.businessName ?? '').toLowerCase().includes(q) ||
      (m.city ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-[310px_1fr]">
      {/* Left: Conversations list */}
      <aside className="flex max-h-[75vh] flex-col overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/85 shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-800 p-4">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-amber-300" />
            <h1 className="text-sm font-extrabold text-white">Direct Messages</h1>
          </div>
          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-2.5 py-1.5 text-[11px] font-extrabold text-zinc-950 hover:bg-amber-300"
          >
            <UserPlus className="h-3.5 w-3.5" /> New
          </button>
        </div>

        {pickerOpen ? (
          <div className="border-b border-zinc-800 bg-zinc-950/90 p-3 space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
              <input
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Search founder name or city…"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 py-2 pl-8 pr-3 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
            <div className="max-h-48 overflow-y-auto space-y-1">
              {filteredMembers.length === 0 ? (
                <p className="p-2 text-[11px] text-zinc-500">No matching members found.</p>
              ) : (
                filteredMembers.map((m) => (
                  <button
                    key={m.tenantId}
                    type="button"
                    onClick={() => startChatWith(m)}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-amber-500/15"
                  >
                    <Avatar name={m.fullName} url={m.avatarUrl} />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">{m.fullName}</p>
                      <p className="truncate text-[10px] text-zinc-400">{m.businessName || m.city || m.slug}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/70">
          {conversations.length === 0 ? (
            <p className="p-6 text-center text-xs text-zinc-400">
              No conversations yet. Tap <strong>New</strong> above or message any founder from{' '}
              <Link href="/network" className="text-amber-300 underline">Velox Network</Link>.
            </p>
          ) : (
            conversations.map((c) => {
              const selected = c.id === activeId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => openConv(c.id)}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left transition ${
                    selected ? 'bg-amber-500/15' : 'hover:bg-zinc-800/60'
                  }`}
                >
                  <Avatar name={c.peer.fullName} url={c.peer.avatarUrl} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-bold text-white">{c.peer.fullName}</p>
                      <span className="shrink-0 text-[10px] text-zinc-500">{fmtTime(c.lastMessageAt)}</span>
                    </div>
                    <p className="truncate text-[11px] text-zinc-400">
                      {c.lastMessagePreview || c.peer.businessName || 'Start chatting…'}
                    </p>
                  </div>
                  {c.unreadCount > 0 ? (
                    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-extrabold text-zinc-950">
                      {c.unreadCount}
                    </span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right: Active chat thread */}
      <section className="flex h-[75vh] min-h-[420px] flex-col overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/85 shadow-xl">
        {!activeConv ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <MessageCircle className="h-10 w-10 text-zinc-600" />
            <h2 className="mt-3 text-base font-bold text-white">Select a conversation</h2>
            <p className="mt-1 max-w-sm text-xs text-zinc-400">
              Chat 1-on-1 with Velox founders, send your NFC card, or drop a live GPS pin directly inside the thread.
            </p>
          </div>
        ) : (
          <>
            <header className="flex items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-950/70 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={activeConv.peer.fullName} url={activeConv.peer.avatarUrl} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-white">{activeConv.peer.fullName}</p>
                  <p className="truncate text-[11px] text-zinc-400">
                    {[activeConv.peer.jobTitle, activeConv.peer.businessName].filter(Boolean).join(' · ') || 'Velox Member'}
                  </p>
                </div>
              </div>
              {activeConv.peer.slug ? (
                <Link
                  href={`/c/${activeConv.peer.slug}`}
                  className="shrink-0 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-[11px] font-semibold text-amber-200 hover:border-amber-400"
                >
                  Open Card
                </Link>
              ) : null}
            </header>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
              {messages.map((m) => {
                const mine = m.senderTenantId === viewer.tenantId;
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[82%] space-y-1.5 rounded-2xl px-3.5 py-2.5 text-xs sm:max-w-[70%] ${
                        mine
                          ? 'bg-emerald-500 text-zinc-950 font-medium'
                          : 'border border-zinc-800 bg-zinc-950 text-zinc-100'
                      }`}
                    >
                      <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
                      {m.attachmentUrl ? (
                        <a
                          href={m.attachmentUrl}
                          target={m.attachmentUrl.startsWith('http') ? '_blank' : undefined}
                          rel="noopener noreferrer"
                          className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold ${
                            mine
                              ? 'bg-zinc-950/20 text-zinc-950 hover:bg-zinc-950/30'
                              : 'border border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                          }`}
                        >
                          {m.attachmentType === 'location' ? (
                            <MapPin className="h-3.5 w-3.5" />
                          ) : (
                            <ExternalLink className="h-3.5 w-3.5" />
                          )}
                          {m.attachmentLabel || 'Open Attachment'}
                        </a>
                      ) : null}
                      <p className={`text-[9px] ${mine ? 'text-zinc-900/70' : 'text-zinc-500'}`}>
                        {fmtTime(m.createdAt)}
                        {mine && m.isRead ? ' · Read' : ''}
                      </p>
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>

            {error ? (
              <p className="mx-4 mb-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-200">
                {error}
              </p>
            ) : null}

            <div className="border-t border-zinc-800 bg-zinc-950/70 p-3 space-y-2">
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <button
                  type="button"
                  disabled={sending}
                  onClick={sendMyCard}
                  className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 font-semibold text-amber-200 hover:bg-amber-500/20"
                >
                  <CreditCard className="h-3 w-3" /> Send My Card
                </button>
                <button
                  type="button"
                  disabled={sending || gpsBusy}
                  onClick={sendLiveLocation}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-200 hover:bg-emerald-500/20"
                >
                  <LocateFixed className="h-3 w-3" />
                  {gpsBusy ? 'Locating…' : 'Send Live Pin'}
                </button>
              </div>
              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write or voice type a message…"
                  className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-xs text-white outline-none focus:border-emerald-400"
                />
                <VoiceMicButton
                  compact
                  onTranscript={(text) => setDraft((prev) => (prev ? `${prev.trimEnd()} ${text}` : text))}
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" /> Send
                </button>
              </form>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

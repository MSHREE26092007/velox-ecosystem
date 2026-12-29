'use client';

import { useState, useTransition } from 'react';
import { CheckSquare, MessageSquare, Square } from 'lucide-react';
import {
  addWorkspaceItemAction,
  postWorkspaceMessageAction,
  toggleWorkspaceItemAction,
} from '@/app/dashboard/experience-actions';
import { formatDateTime } from '@/lib/format';

interface Props {
  token: string;
  items: Array<{ id: string; title: string; assignee: string | null; is_done: boolean }>;
  messages: Array<{ id: string; author_name: string; body: string; created_at: string }>;
}

export function SharedWorkspaceClient({ token, items, messages }: Props) {
  const [itemTitle, setItemTitle] = useState('');
  const [assignee, setAssignee] = useState('');
  const [author, setAuthor] = useState('');
  const [msg, setMsg] = useState('');
  const [pending, startTransition] = useTransition();

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section className="rounded-3xl border border-amber-500/30 bg-zinc-950/85 p-5 space-y-3 text-xs">
        <h2 className="flex items-center gap-2 text-base font-bold text-white"><CheckSquare className="h-4 w-4 text-amber-400" /> Action Items ({items.filter((i) => i.is_done).length}/{items.length})</h2>
        <div className="flex gap-2">
          <input value={itemTitle} onChange={(e) => setItemTitle(e.target.value)} placeholder="New action item…" className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-white" />
          <input value={assignee} onChange={(e) => setAssignee(e.target.value)} placeholder="Owner" className="w-24 rounded-xl border border-zinc-700 bg-zinc-900 px-2 py-2 text-white" />
          <button
            type="button"
            disabled={pending || itemTitle.trim().length < 2}
            onClick={() => startTransition(async () => { await addWorkspaceItemAction(token, itemTitle, assignee); window.location.reload(); })}
            className="rounded-xl bg-amber-400 px-3 font-bold text-zinc-950"
          >Add</button>
        </div>
        <ul className="space-y-1.5">
          {items.map((i) => (
            <li key={i.id}>
              <button
                type="button"
                onClick={() => startTransition(async () => { await toggleWorkspaceItemAction(token, i.id, !i.is_done); window.location.reload(); })}
                className="flex w-full items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-left"
              >
                {i.is_done ? <CheckSquare className="h-4 w-4 shrink-0 text-emerald-400" /> : <Square className="h-4 w-4 shrink-0 text-zinc-500" />}
                <span className={i.is_done ? 'line-through text-zinc-500' : 'text-white'}>{i.title}</span>
                {i.assignee ? <span className="ml-auto text-[10px] text-amber-300">{i.assignee}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-3xl border border-zinc-800 bg-zinc-950/85 p-5 space-y-3 text-xs">
        <h2 className="flex items-center gap-2 text-base font-bold text-white"><MessageSquare className="h-4 w-4 text-cyan-400" /> Discussion Thread</h2>
        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
          {messages.map((m) => (
            <div key={m.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3">
              <p className="font-bold text-amber-300">{m.author_name} <span className="ml-1 font-normal text-[10px] text-zinc-500">{formatDateTime(m.created_at)}</span></p>
              <p className="mt-1 text-zinc-200">{m.body}</p>
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Your name" className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-white" />
          <div className="flex gap-2">
            <input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Write a message…" className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-white" />
            <button
              type="button"
              disabled={pending || !author.trim() || !msg.trim()}
              onClick={() => startTransition(async () => { await postWorkspaceMessageAction(token, author, msg); window.location.reload(); })}
              className="rounded-xl bg-cyan-500 px-3.5 font-bold text-zinc-950"
            >Post</button>
          </div>
        </div>
      </section>
    </div>
  );
}

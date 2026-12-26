import Link from 'next/link';
import { SharedWorkspaceClient } from '@/components/experience/SharedWorkspaceClient';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Shared Workspace | Velox Connect', robots: { index: false } };

export default async function SharedWorkspacePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const admin = getControlPlaneAdmin();
  const { data: ws } = await admin.from('shared_workspaces').select('id, title, client_name').eq('token', token).maybeSingle();
  if (!ws) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black p-6 text-zinc-200">
        <Link href="/" className="text-sm text-amber-300 underline">Workspace not found — Back Home</Link>
      </main>
    );
  }
  const [{ data: items }, { data: messages }] = await Promise.all([
    admin.from('workspace_action_items').select('id, title, assignee, is_done').eq('workspace_id', ws.id).order('created_at', { ascending: true }),
    admin.from('workspace_messages').select('id, author_name, body, created_at').eq('workspace_id', ws.id).order('created_at', { ascending: true }),
  ]);

  return (
    <main className="min-h-screen bg-black px-4 py-8 text-zinc-100">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="rounded-3xl border border-amber-500/35 bg-zinc-950 p-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-300">Velox Shared Business Workspace</p>
          <h1 className="mt-1 text-2xl font-extrabold text-white">{ws.title as string}</h1>
          {ws.client_name ? <p className="text-xs text-zinc-400">Shared with {ws.client_name as string}</p> : null}
        </header>
        <SharedWorkspaceClient
          token={token}
          items={(items ?? []) as Array<{ id: string; title: string; assignee: string | null; is_done: boolean }>}
          messages={(messages ?? []) as Array<{ id: string; author_name: string; body: string; created_at: string }>}
        />
      </div>
    </main>
  );
}

import Link from 'next/link';
import type { ReactNode } from 'react';
import { formatDateTime } from '@/lib/format';
import type { SupportAccessEntry } from '@/lib/platform/support';

function describe(entry: SupportAccessEntry, showMember: boolean): ReactNode {
  const query = entry.query ? `“${entry.query}”` : '';
  const name = entry.member_name ?? 'a removed member';
  const member = entry.tenant_id ? (
    <Link href={`/owner/t/${entry.tenant_id}`} className="text-emerald-400 hover:text-emerald-300">
      {name}
    </Link>
  ) : (
    name
  );

  switch (entry.action) {
    case 'deep_search':
      return <>Searched every member database for {query}</>;
    case 'tenant_search':
      return showMember ? <>Searched {member}’s database for {query}</> : <>Searched this database for {query}</>;
    case 'suspend':
      return showMember ? <>Suspended {member}’s card</> : <>Suspended the card</>;
    case 'reactivate':
      return showMember ? <>Reactivated {member}’s card</> : <>Reactivated the card</>;
    case 'setup_continue':
      return showMember ? <>Continued setup for {member}</> : <>Continued setup</>;
    case 'setup_recheck':
      return showMember ? <>Re-checked {member}’s Supabase project</> : <>Re-checked the Supabase project</>;
    case 'setup_new_project':
      return showMember ? <>Started {member} over with a new project</> : <>Started over with a new project</>;
    case 'schema_update':
      return showMember ? <>Applied schema updates to {member}’s database</> : <>Applied schema updates</>;
    default:
      return (
        <>
          {entry.action.replace(/_/g, ' ')} {query}
          {showMember && entry.tenant_id ? <> · {member}</> : null}
        </>
      );
  }
}

/** Support access log rows. `showMember` names the member (off on a member's own page). */
export function SupportLogList({
  entries,
  emptyText,
  showMember = true,
}: {
  entries: SupportAccessEntry[];
  emptyText: string;
  showMember?: boolean;
}) {
  if (entries.length === 0) return <p className="mt-2 text-xs text-zinc-500">{emptyText}</p>;
  return (
    <ul className="mt-3 space-y-1.5 text-xs text-zinc-400">
      {entries.map((entry) => (
        <li key={entry.id} className="break-words">
          <span className="font-mono text-zinc-500">{formatDateTime(entry.created_at)} IST</span> · {describe(entry, showMember)}
        </li>
      ))}
    </ul>
  );
}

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
      return <>Searched every member workspace for {query}</>;
    case 'tenant_search':
      return showMember ? <>Searched {member}’s workspace for {query}</> : <>Searched this workspace for {query}</>;
    case 'suspend':
      return showMember ? <>Suspended {member}’s card</> : <>Suspended the card</>;
    case 'reactivate':
      return showMember ? <>Reactivated {member}’s card</> : <>Reactivated the card</>;
    case 'setup_continue':
      return showMember ? <>Continued setup for {member}</> : <>Continued setup</>;
    case 'setup_recheck':
      return showMember ? <>Re-checked {member}’s setup</> : <>Re-checked the setup</>;
    case 'setup_new_project':
      return showMember ? <>Started {member} over with a new project</> : <>Started over with a new project</>;
    case 'schema_update':
      return showMember ? <>Applied schema updates to {member}’s database</> : <>Applied schema updates</>;
    case 'card_create':
      return <>Started a client profile for order {entry.query}</>;
    case 'card_profile':
      return <>Opened {showMember ? member : 'the client'}’s card profile</>;
    case 'card_edit':
      return <>Requested a profile change for {showMember ? member : 'this client'}</>;
    case 'card_bind':
      return <>Requested a chip binding for {showMember ? member : 'this client'} at /c/{entry.query}</>;
    case 'card_assign':
      return <>Requested assignment of {entry.query} to {showMember ? member : 'this client'}</>;
    case 'card_off':
      return showMember ? <>Switched off {member}’s Velox card {entry.query}</> : <>Switched off Velox card {entry.query}</>;
    case 'card_on':
      return showMember ? <>Switched on {member}’s Velox card {entry.query}</> : <>Switched on Velox card {entry.query}</>;
    case 'database_connect':
      return showMember ? <>Connection to {member}’s own database (new or changed keys)</> : <>Connection to their own database (new or changed keys)</>;
    case 'database_shared':
      return showMember ? <>Moved {member} to the shared database</> : <>Moved to the shared database</>;
    case 'usage_check':
      return showMember ? <>Checked {member}’s storage use</> : <>Checked storage use</>;
    case 'card_details':
      return showMember ? <>Updated {member}’s card details</> : <>Updated card details</>;
    case 'card_approve':
      return showMember ? <>Approved {member}’s card submission (/c/{entry.query})</> : <>Approved card submission (/c/{entry.query})</>;
    case 'card_reject':
      return showMember ? <>Paused or declined {member}’s card submission (/c/{entry.query})</> : <>Paused or declined card submission (/c/{entry.query})</>;
    case 'card_unlink':
      return showMember ? <>Unlinked Velox card {entry.query} from {member}</> : <>Unlinked Velox card {entry.query}</>;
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

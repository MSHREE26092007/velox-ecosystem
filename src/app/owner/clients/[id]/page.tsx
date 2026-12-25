import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Nfc } from 'lucide-react';
import { z } from 'zod';
import { ProfileEditor } from '@/components/dashboard/ProfileEditor';
import { TapModeSwitcher } from '@/components/dashboard/TapModeSwitcher';
import { AssignCardForm } from '@/components/owner/AssignCardForm';
import { CardCodeActions } from '@/components/owner/CardBatchTools';
import { CardDetailsForm } from '@/components/owner/CardDetailsForm';
import { BackButton } from '@/components/site/BackButton';
import { listMemberCards } from '@/lib/platform/card-codes';
import { getTenantById } from '@/lib/platform/control-plane';
import { requireCardOwner } from '@/lib/platform/session';
import { logSupportAccess } from '@/lib/platform/support';
import { getTenantDb } from '@/lib/platform/tenant-db';
import { loadProfile } from '@/lib/platform/workspace';
import { formatCardCode } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Manage client card | Velox owner console', robots: { index: false } };

export default async function ClientCardPage({ params }: { params: Promise<{ id: string }> }) {
  const owner = await requireCardOwner('/owner/clients');
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const tenant = await getTenantById(id);
  if (!tenant) notFound();
  if (tenant.provisioning_state !== 'active') redirect(`/owner/t/${id}`);

  await logSupportAccess({ adminUserId: owner.id, tenantId: id, action: 'card_profile' });
  const [profile, cards] = await Promise.all([
    loadProfile(getTenantDb(tenant), tenant.owner_user_id),
    listMemberCards(id),
  ]);
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <BackButton href="/owner/clients" />
        <header>
          <p className="text-xs font-bold uppercase tracking-wider text-sky-300">Client card</p>
          <h1 className="mt-1 break-words text-2xl font-bold text-white">{tenant.full_name}</h1>
          <p className="mt-1 break-words text-sm text-zinc-400">{[tenant.business_name, tenant.owner_email].filter(Boolean).join(' · ')}</p>
          <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
            <Link className="text-emerald-300 hover:underline" href={`/c/${tenant.slug}`} target="_blank">Preview /c/{tenant.slug}</Link>
            <Link className="text-zinc-300 hover:underline" href={`/owner/t/${id}`}>Workspace &amp; history</Link>
          </div>
        </header>
        <section className="space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="text-base font-bold text-white">Prepare an NFC card</h2>
          <p className="text-sm text-zinc-400">Check the profile below first. For a blank card, use the encoder. For a card from a <Link className="text-emerald-300 underline" href="/owner/cards">pre-written batch</Link>, assign its printed code.</p>
          <Link href={`/admin/encode?client=${id}`} className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-zinc-950 hover:bg-emerald-400">
            <Nfc className="h-4 w-4" />Write NFC card
          </Link>
          {tenant.card_uid ? <p className="break-all font-mono text-xs text-emerald-300">Linked chip · {tenant.card_uid}</p> : null}
          <div className="border-t border-zinc-800 pt-3">
            <AssignCardForm tenantId={id} name={tenant.full_name} slug={tenant.slug} />
          </div>
          {cards.length ? (
            <ul className="divide-y divide-zinc-800">
              {cards.map((card) => (
                <li key={card.code} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <span className="font-mono text-sm">{formatCardCode(card.code)} · {card.disabled_at ? 'Off' : 'Active'}</span>
                  <CardCodeActions code={card.code} linked off={Boolean(card.disabled_at)} />
                </li>
              ))}
            </ul>
          ) : null}
        </section>
        <section className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="font-bold text-white">Handover record</h2>
          <p className="text-sm text-zinc-400">Record the date even for cards prepared with an external writer. This puts the profile under your control.</p>
          <CardDetailsForm tenantId={id} initial={{ card_model: tenant.card_model, card_given_on: tenant.card_given_on, owner_note: tenant.owner_note }} />
        </section>
        {profile ? (
          <>
            <ProfileEditor key={id} clientId={id} profile={profile} />
            <TapModeSwitcher key={`${id}:${profile.tap_mode}:${profile.direct_redirect_url ?? ''}`} clientId={id} profile={profile} />
          </>
        ) : <p role="alert" className="text-amber-200">Profile missing. Check this client’s workspace before issuing a card.</p>}
      </div>
    </main>
  );
}

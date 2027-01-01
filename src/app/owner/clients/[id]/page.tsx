import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Clock, Nfc } from 'lucide-react';
import { z } from 'zod';
import { ProfileEditor } from '@/components/dashboard/ProfileEditor';
import { TapModeSwitcher } from '@/components/dashboard/TapModeSwitcher';
import { ApproveClientButtons } from '@/components/owner/ApproveClientButtons';
import { AssignCardForm } from '@/components/owner/AssignCardForm';
import { CardCodeActions } from '@/components/owner/CardBatchTools';
import { CardDetailsForm } from '@/components/owner/CardDetailsForm';
import { BackButton } from '@/components/site/BackButton';
import { FloatingNfcCards } from '@/components/site/FloatingNfcCards';
import { listMemberCards } from '@/lib/platform/card-codes';
import { getTenantById } from '@/lib/platform/control-plane';
import { requireCardOwner } from '@/lib/platform/session';
import { logSupportAccess } from '@/lib/platform/support';
import { getTenantDb, isSharedTenant } from '@/lib/platform/tenant-db';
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
  const isPendingShared = isSharedTenant(tenant) && tenant.provisioning_state === 'waiting_for_owner';
  if (tenant.provisioning_state !== 'active' && !isPendingShared) redirect(`/owner/t/${id}`);

  await logSupportAccess({ adminUserId: owner.id, tenantId: id, action: 'card_profile' });
  const [profile, cards] = await Promise.all([
    loadProfile(getTenantDb(tenant), tenant.owner_user_id),
    listMemberCards(id),
  ]);
  const isActive = tenant.provisioning_state === 'active';

  return (
    <main className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100">
      <FloatingNfcCards variant="studio" />
      <div className="relative z-10 mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <BackButton href={isPendingShared ? '/owner/clients?view=pending' : '/owner/clients'} />
        <header>
          <div className="flex items-center gap-4">
            {profile?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.avatar_url} alt={`Photo of ${tenant.full_name}`} className="h-16 w-16 shrink-0 rounded-full border-2 border-emerald-500/50 object-cover" />
            ) : null}
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-sky-300">Client card</p>
              <h1 className="mt-1 break-words text-2xl font-bold text-white">{tenant.full_name}</h1>
              <p className="mt-1 break-words text-sm text-zinc-400">{[tenant.business_name, tenant.owner_email, tenant.phone].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
            {isActive ? (
              <Link className="text-emerald-300 hover:underline" href={`/c/${tenant.slug}`} target="_blank">Preview /c/{tenant.slug}</Link>
            ) : (
              <span className="font-mono text-amber-300">Requested: /c/{tenant.slug}</span>
            )}
            <Link className="text-zinc-300 hover:underline" href={`/owner/t/${id}`}>Workspace &amp; history</Link>
          </div>
        </header>

        {isPendingShared ? (
          <section className="space-y-4 rounded-3xl border border-amber-500/40 bg-amber-500/10 p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              <div>
                <h2 className="text-base font-bold text-amber-200">Awaiting your approval</h2>
                <p className="mt-1 text-sm text-amber-100/90">
                  This customer submitted their details through the website. Review or edit their profile below, then approve to make the card live and unlock NFC writing.
                </p>
              </div>
            </div>
            <ApproveClientButtons tenantId={id} name={tenant.full_name} slug={tenant.slug} canApprove />
          </section>
        ) : null}

        {isActive ? (
          <section className="space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6">
            <h2 className="text-base font-bold text-white">Read / Write NFC card</h2>
            <p className="text-sm text-zinc-400">
              Check the profile below first. For a blank card, open the NFC station to write &amp; verify it. For a card from a{' '}
              <Link className="text-emerald-300 underline" href="/owner/cards">pre-written batch</Link>, assign its printed code.
            </p>
            <Link href={`/admin/encode?client=${id}`} className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-zinc-950 hover:bg-emerald-400">
              <Nfc className="h-4 w-4" />Read / Write NFC card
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
        ) : null}

        <section className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="font-bold text-white">Handover record</h2>
          <p className="text-sm text-zinc-400">Record the card model, handover date, and your private notes for this client.</p>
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

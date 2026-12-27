import Link from 'next/link';
import { HelpCircle, ShieldAlert } from 'lucide-react';
import { LostCardRecoveryForm } from '@/components/hardware/LostCardRecoveryForm';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { formatCardCode, normalizeCardCode } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Lost Velox Card Recovery', robots: { index: false } };

export default async function LostCardPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = normalizeCardCode(raw);

  let foundCard = false;
  let lostMessage = 'This Velox NFC card has been reported lost and frozen by its owner for security.';
  let rewardNote: string | null = null;
  let contactHint: string | null = null;

  if (code) {
    const admin = getControlPlaneAdmin();
    const { data: card } = await admin.from('card_codes').select('tenant_id').eq('code', code).maybeSingle();
    if (card) {
      foundCard = true;
      if (card.tenant_id) {
        const { data: hw } = await admin
          .from('card_hardware_profiles')
          .select('lost_message, lost_reward_note, lost_contact_hint')
          .eq('tenant_id', card.tenant_id)
          .maybeSingle();
        if (hw?.lost_message) lostMessage = String(hw.lost_message);
        if (hw?.lost_reward_note) rewardNote = String(hw.lost_reward_note);
        if (hw?.lost_contact_hint) contactHint = String(hw.lost_contact_hint);
      }
    }
  }

  if (!foundCard) {
    return (
      <main className="min-h-screen bg-zinc-950 px-4 py-12 text-zinc-100">
        <div className="mx-auto max-w-md space-y-5 rounded-3xl border border-zinc-800 bg-zinc-900/85 p-7 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-700 bg-zinc-950 text-zinc-400">
            <HelpCircle className="h-7 w-7" />
          </span>
          <h1 className="text-2xl font-extrabold text-white">Card Code Not Found</h1>
          <p className="text-sm text-zinc-400">
            {code ? `We could not find a Velox card matching ${formatCardCode(code)}.` : 'This recovery link does not contain a valid card code.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <Link href="/activate" className="rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400">
              Activate a card
            </Link>
            <Link href="/" className="rounded-xl border border-zinc-700 px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:border-emerald-500/50">
              Velox Home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-10 text-zinc-100">
      <div className="mx-auto max-w-md space-y-5">
        <div className="rounded-3xl border border-amber-500/40 bg-gradient-to-b from-amber-950/30 to-zinc-900/90 p-6 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
            <ShieldAlert className="h-7 w-7" />
          </span>
          <p className="mt-3 font-mono text-xs font-bold tracking-widest text-amber-300">
            {`CARD ${formatCardCode(code!)} · FROZEN`}
          </p>
          <h1 className="mt-2 text-2xl font-extrabold text-white">Card Reported Lost</h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-300">{lostMessage}</p>
          {rewardNote ? (
            <p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200">
              {rewardNote}
            </p>
          ) : null}
          {contactHint ? <p className="mt-2 text-xs text-zinc-400">Owner hint: {contactHint}</p> : null}
        </div>
        <LostCardRecoveryForm cardCode={code!} />
        <p className="text-center text-xs text-zinc-500">
          <Link href="/" className="hover:text-white">Velox Connect · SHREE GROUPS</Link>
        </p>
      </div>
    </main>
  );
}

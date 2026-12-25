import Link from 'next/link';
import type { ReactNode } from 'react';
import { AuthShell, PlatformSetupNotice } from '@/components/ui/AuthShell';
import { getCardCode, type CardCodeWithMember } from '@/lib/platform/card-codes';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { formatCardCode, normalizeCardCode } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Check a Velox card', robots: { index: false, follow: false } };

const primary =
  'inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400';
function CodeForm({ defaultValue, notice }: { defaultValue?: string; notice?: ReactNode }) {
  return (
    <form method="get" action="/activate" className="space-y-3">
      {notice}
      <label className="block text-xs font-semibold text-zinc-300" htmlFor="code">
        Card code (8 letters and numbers on the back of your card)
      </label>
      <input
        id="code"
        name="code"
        defaultValue={defaultValue}
        placeholder="ABCD-2345"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={12}
        className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-3 font-mono text-base uppercase tracking-widest text-white outline-none focus:border-emerald-500"
      />
      <button type="submit" className={primary}>
        Continue
      </button>
    </form>
  );
}

function Problem({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-100">{children}</p>;
}

export default async function ActivatePage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; error?: string }>;
}) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const { code: rawCode, error } = await searchParams;
  const code = normalizeCardCode(rawCode);
  const footer = (
    <Link href="/" className="font-semibold text-emerald-400 hover:text-emerald-300">
      About Velox Connect
    </Link>
  );

  if (!code) {
    return (
      <AuthShell title="Check a Velox card" subtitle="Enter the printed code to see whether your card is ready." footer={footer}>
        <CodeForm
          defaultValue={rawCode}
          notice={rawCode || error === 'code' ? <Problem>That does not look like a card code. It has 8 letters and numbers.</Problem> : null}
        />
      </AuthShell>
    );
  }

  let card: CardCodeWithMember | null = null;
  try {
    card = await getCardCode(code);
  } catch (lookupError) {
    console.error('[velox] activate lookup failed:', lookupError instanceof Error ? lookupError.message : lookupError);
    return (
      <AuthShell title="Check a Velox card" footer={footer}>
        <Problem>We could not check this card just now. Please tap it again in a minute.</Problem>
      </AuthShell>
    );
  }

  const label = formatCardCode(code);
  if (!card) {
    return (
      <AuthShell title="Card not found" subtitle={`There is no Velox card with the code ${label}.`} footer={footer}>
        <CodeForm notice={<Problem>Check the 8 letters and numbers printed on your card and try again.</Problem>} />
      </AuthShell>
    );
  }

  if (card.member_slug && !card.disabled_at) {
    return (
      <AuthShell title="This card is already linked" subtitle={`Card ${label} belongs to ${card.member_name ?? 'a member'}.`} footer={footer}>
        <Link href={`/c/${card.member_slug}`} className={primary}>Open card page</Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={card.disabled_at ? 'This card is switched off' : 'This card is awaiting setup'}
      subtitle={`Only the Velox card administrator can activate this card. Contact us with code ${label} and your order number.`}
      footer={footer}
    >
      <Link href="/contact" className={primary}>Contact Velox</Link>
    </AuthShell>
  );
}

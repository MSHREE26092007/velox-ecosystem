import Link from 'next/link';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { CheckCircle2, CreditCard, ExternalLink } from 'lucide-react';
import { activateCardAction } from '@/app/activate/actions';
import { AuthShell, PlatformSetupNotice } from '@/components/ui/AuthShell';
import { getCardCode, PENDING_CARD_COOKIE, type CardCodeWithMember } from '@/lib/platform/card-codes';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { getMyTenant, getSessionUser } from '@/lib/platform/session';
import { buildVeloxCardUrl, formatCardCode, normalizeCardCode } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Activate your Velox card', robots: { index: false, follow: false } };

const primary =
  'inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400';
const secondary =
  'inline-flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm font-semibold text-zinc-200 hover:bg-zinc-800';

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

function ActionButtons({ code, buttons }: { code: string; buttons: Array<{ intent: string; label: string; primary?: boolean }> }) {
  return (
    <form action={activateCardAction} className="space-y-2.5">
      <input type="hidden" name="code" value={code} />
      {buttons.map((button) => (
        <button key={button.intent} type="submit" name="intent" value={button.intent} className={button.primary ? primary : secondary}>
          {button.label}
        </button>
      ))}
    </form>
  );
}

export default async function ActivatePage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; error?: string }>;
}) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const { code: rawCode, error } = await searchParams;
  const pending = (await cookies()).get(PENDING_CARD_COOKIE)?.value;
  const code = normalizeCardCode(rawCode ?? pending ?? '');
  const footer = (
    <Link href="/" className="font-semibold text-emerald-400 hover:text-emerald-300">
      About Velox Connect
    </Link>
  );

  if (!code) {
    return (
      <AuthShell title="Activate your Velox card" subtitle="Tap your new card on your phone, or type the code printed on it." footer={footer}>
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
      <AuthShell title="Activate your Velox card" footer={footer}>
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

  const [user, tenant] = await Promise.all([getSessionUser(), getMyTenant()]);
  const mine = Boolean(tenant && card.tenant_id === tenant.id);

  if (card.disabled_at) {
    return (
      <AuthShell
        title="This card is switched off"
        subtitle={
          mine
            ? `You switched card ${label} off. Switch it back on under Cards in your dashboard.`
            : `Card ${label} is not active. If it is yours, contact Velox support.`
        }
        footer={footer}
      >
        {mine ? (
          <Link href="/dashboard#my-cards" className={primary}>
            Open my dashboard
          </Link>
        ) : null}
      </AuthShell>
    );
  }

  if (card.tenant_id) {
    return (
      <AuthShell
        title={mine ? 'This card is yours' : 'This card is already linked'}
        subtitle={
          mine
            ? `Card ${label} opens your card page whenever someone taps it.`
            : `Card ${label} belongs to ${card.member_name ?? 'another member'}.`
        }
        footer={footer}
      >
        <div className="space-y-2.5">
          {card.member_slug ? (
            <Link href={`/c/${card.member_slug}`} className={mine ? secondary : primary}>
              <ExternalLink className="h-4 w-4" />
              {mine ? 'Open my card page' : 'Open their card'}
            </Link>
          ) : null}
          {mine ? (
            <Link href="/dashboard" className={primary}>
              Go to my dashboard
            </Link>
          ) : null}
        </div>
      </AuthShell>
    );
  }

  // A new card, ready to link.
  const ready = Boolean(tenant && tenant.provisioning_state === 'active');
  return (
    <AuthShell
      title="Your new Velox card is ready"
      subtitle={
        ready
          ? 'Link it to your card page. After that, anyone who taps it sees your details, catalog and contact buttons.'
          : 'Link it to your own card page: one tap then shares your details, catalog and contact buttons. It takes about a minute.'
      }
      footer={footer}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3.5">
          <CreditCard className="h-5 w-5 shrink-0 text-emerald-400" />
          <div className="min-w-0">
            <p className="text-[11px] text-zinc-400">Card code</p>
            <p className="font-mono text-base font-bold tracking-widest text-white">{label}</p>
          </div>
        </div>
        {error === 'busy' ? <Problem>Too many tries from this device. Please wait a few minutes.</Problem> : null}
        {error === 'failed' ? <Problem>We could not link the card just now. Please try again in a minute.</Problem> : null}
        {ready && tenant ? (
          <>
            <p className="flex items-start gap-2 text-xs text-zinc-400">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span className="break-all">It will open {buildVeloxCardUrl(tenant.slug)}</span>
            </p>
            <ActionButtons code={code} buttons={[{ intent: 'link', label: 'Link this card to my page', primary: true }]} />
          </>
        ) : user ? (
          <ActionButtons code={code} buttons={[{ intent: 'onboarding', label: 'Set up my card page first', primary: true }]} />
        ) : (
          <ActionButtons
            code={code}
            buttons={[
              { intent: 'signup', label: 'Create my free account', primary: true },
              { intent: 'login', label: 'I already have an account' },
            ]}
          />
        )}
      </div>
    </AuthShell>
  );
}

import { VISITOR_MESSAGE_KINDS } from '@/lib/card-activity';
import { evaluateBadges, type AchievementBadge } from '@/lib/experience/gamification';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { alertOwner } from '@/lib/platform/email-alerts';
import { isSharedTenant } from '@/lib/platform/tenant-db';
import type { TenantRecord } from '@/types/platform';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/platform/experience is server-only.');
}

function todayIst(): string {
  return new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
}

export function getTodayIstDay(): string {
  return todayIst();
}

export async function notifyTenant(params: {
  tenantId: string;
  kind: string;
  title: string;
  body?: string;
  href?: string;
}): Promise<void> {
  try {
    const { error } = await getControlPlaneAdmin().from('user_notifications').insert({
      tenant_id: params.tenantId,
      kind: params.kind.slice(0, 40),
      title: params.title.slice(0, 140),
      body: params.body?.slice(0, 400) || null,
      href: params.href?.slice(0, 200) || null,
    });
    if (error) console.error('[velox] notification insert failed:', error.message);
  } catch (err) {
    console.error('[velox] notification insert failed:', err);
  }
  if (VISITOR_MESSAGE_KINDS.includes(params.kind)) {
    alertOwner({ title: params.title, body: params.body, href: params.href ?? '/dashboard' }, params.tenantId);
  }
}

/**
 * Tells a card owner that a visitor left their details or booked a time.
 * A customer with their own database keeps visitors' details there, so the notice names nobody.
 */
export async function notifyVisitorContact(
  tenant: TenantRecord,
  contact: { kind: 'lead' | 'requirement' | 'booking'; name: string; detail?: string | null }
): Promise<void> {
  const text = {
    lead: { title: 'shared their details', href: '/dashboard?tab=leads' },
    requirement: { title: 'sent a requirement', href: '/dashboard?tab=leads' },
    booking: { title: 'asked for a meeting', href: '/dashboard?tab=bookings' },
  }[contact.kind];
  // Bookings are kept by Velox for every member; leads and requirements live in the member's database.
  const named = isSharedTenant(tenant) || contact.kind === 'booking';
  await notifyTenant({
    tenantId: tenant.id,
    kind: contact.kind,
    title: `${named ? contact.name : 'A visitor'} ${text.title}`,
    body: (named && contact.detail) || undefined,
    href: text.href,
  });
}

export async function awardXp(tenantId: string, delta: number, reason: string): Promise<number> {
  const admin = getControlPlaneAdmin();
  const today = todayIst();
  const { data: gp } = await admin
    .from('gamification_profiles')
    .select('xp, streak_days, last_active_day')
    .eq('tenant_id', tenantId)
    .maybeSingle();

  const prevXp = Number(gp?.xp ?? 0);
  const nextXp = Math.max(0, prevXp + delta);
  const prevDay = gp?.last_active_day as string | null;
  let streak = Number(gp?.streak_days ?? 0);
  if (prevDay !== today) {
    const yesterday = new Date(Date.now() + 330 * 60 * 1000 - 86_400_000).toISOString().slice(0, 10);
    streak = prevDay === yesterday ? streak + 1 : 1;
  }

  await admin.from('gamification_profiles').upsert(
    { tenant_id: tenantId, xp: nextXp, streak_days: streak, last_active_day: today, updated_at: new Date().toISOString() },
    { onConflict: 'tenant_id' }
  );
  await admin.from('xp_ledger').insert({ tenant_id: tenantId, delta, reason: reason.slice(0, 120) });
  return nextXp;
}

export async function loadProfileExperienceMeta(tenantId: string) {
  const { data } = await getControlPlaneAdmin()
    .from('profiles')
    .select(
      'welcome_enabled, welcome_message, signature_sound, availability_status, availability_note, availability_until, thank_you_message, founded_on, anniversary_override, signature_text, signature_style, legacy_statement, successor_name, legacy_mode, verification_status'
    )
    .eq('tenant_id', tenantId)
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

export async function loadPublicCardExperience(tenantId: string) {
  const admin = getControlPlaneAdmin();
  const nowIso = new Date().toISOString();
  const [
    meta,
    stories,
    deals,
    milestones,
    votes,
    journey,
    appreciations,
    achievements,
    orgNodes,
    globePins,
  ] = await Promise.all([
    loadProfileExperienceMeta(tenantId),
    admin.from('story_chapters').select('id, sort_order, title, caption, metric_highlight, accent_hex').eq('tenant_id', tenantId).order('sort_order', { ascending: true }).limit(10),
    admin.from('deal_offers').select('id, title, discount_label, cta_label, cta_url, expires_at').eq('tenant_id', tenantId).eq('is_active', true).gt('expires_at', nowIso).order('expires_at', { ascending: true }).limit(1),
    admin.from('company_milestones').select('id, title, description, target_at').eq('tenant_id', tenantId).eq('is_active', true).gt('target_at', nowIso).order('target_at', { ascending: true }).limit(2),
    admin.from('feature_votes').select('id, title, description, vote_count, status').eq('tenant_id', tenantId).order('vote_count', { ascending: false }).limit(8),
    admin.from('journey_milestones').select('id, year_label, title, description, kind').eq('tenant_id', tenantId).order('sort_order', { ascending: true }).limit(15),
    admin.from('appreciation_notes').select('id, author_name, author_company, message, rating, created_at').eq('tenant_id', tenantId).eq('status', 'approved').order('created_at', { ascending: false }).limit(12),
    admin.from('business_achievements').select('id, title, metric_value, year_label, category').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(12),
    admin.from('org_nodes').select('id, parent_id, name, role_title, department, linked_slug').eq('tenant_id', tenantId).order('created_at', { ascending: true }).limit(30),
    admin.from('globe_pins').select('id, label, city, country, lat, lng, kind').eq('tenant_id', tenantId).limit(40),
  ]);

  return {
    meta,
    stories: (stories.data ?? []) as Array<{ id: string; title: string; caption: string; metric_highlight: string | null; accent_hex: string }>,
    activeDeal: (deals.data?.[0] ?? null) as { id: string; title: string; discount_label: string; cta_label: string | null; cta_url: string | null; expires_at: string } | null,
    milestones: (milestones.data ?? []) as Array<{ id: string; title: string; description: string | null; target_at: string }>,
    votes: (votes.data ?? []) as Array<{ id: string; title: string; description: string | null; vote_count: number; status: string }>,
    journey: (journey.data ?? []) as Array<{ id: string; year_label: string; title: string; description: string | null; kind: string }>,
    appreciations: (appreciations.data ?? []) as Array<{ id: string; author_name: string; author_company: string | null; message: string; rating: number; created_at: string }>,
    achievements: (achievements.data ?? []) as Array<{ id: string; title: string; metric_value: string; year_label: string | null; category: string }>,
    orgNodes: (orgNodes.data ?? []) as Array<{ id: string; parent_id: string | null; name: string; role_title: string; department: string | null; linked_slug: string | null }>,
    globePins: (globePins.data ?? []).map((p) => ({
      id: p.id as string,
      label: p.label as string,
      city: p.city as string,
      country: p.country as string,
      lat: Number(p.lat),
      lng: Number(p.lng),
      kind: p.kind as 'hq' | 'client' | 'partner' | 'event',
    })),
  };
}

export async function computeBadgeProgress(tenantId: string): Promise<{
  xp: number;
  streakDays: number;
  optInLeaderboard: boolean;
  badges: AchievementBadge[];
  stats: Record<string, number | boolean>;
}> {
  const admin = getControlPlaneAdmin();
  const [gp, handshakes, leads, stories, prof, acceptedQuotes, appreciations, globePins, milestones, referrals] =
    await Promise.all([
      admin.from('gamification_profiles').select('xp, streak_days, opt_in_leaderboard').eq('tenant_id', tenantId).maybeSingle(),
      admin.from('digital_handshakes').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('owner_confirmed', true),
      admin.from('connections').select('id', { count: 'exact', head: true }),
      admin.from('story_chapters').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId),
      admin.from('profiles').select('verification_status').eq('tenant_id', tenantId).limit(1).maybeSingle(),
      admin.from('sales_documents').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'accepted'),
      admin.from('appreciation_notes').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'approved'),
      admin.from('globe_pins').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId),
      admin.from('journey_milestones').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId),
      admin.from('referral_events').select('id', { count: 'exact', head: true }).eq('referrer_tenant_id', tenantId),
    ]);

  const xp = Number(gp.data?.xp ?? 0);
  const raw = {
    handshakes: handshakes.count ?? 0,
    leads: leads.count ?? 0,
    stories: stories.count ?? 0,
    verifiedBusiness: prof.data?.verification_status === 'verified',
    acceptedQuotes: acceptedQuotes.count ?? 0,
    appreciations: appreciations.count ?? 0,
    globePins: globePins.count ?? 0,
    milestones: milestones.count ?? 0,
    referrals: referrals.count ?? 0,
    xp,
  };
  return {
    xp,
    streakDays: Number(gp.data?.streak_days ?? 0),
    optInLeaderboard: Boolean(gp.data?.opt_in_leaderboard),
    badges: evaluateBadges(raw),
    stats: raw,
  };
}

export async function loadTenantOpsData(tenantId: string) {
  const admin = getControlPlaneAdmin();
  const day = todayIst();
  const [callbacks, waitingRoom, workspaces, commitments, orders, waitlist, blocks, tickets, appointments, notifications] =
    await Promise.all([
      admin.from('callback_requests').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(30),
      admin.from('waiting_room_entries').select('*').eq('tenant_id', tenantId).eq('day_ist', day).order('queue_number', { ascending: true }),
      admin.from('shared_workspaces').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(20),
      admin.from('business_commitments').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(40),
      admin.from('customer_orders').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(30),
      admin.from('product_waitlist').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(30),
      admin.from('availability_blocks').select('*').eq('tenant_id', tenantId).order('block_date', { ascending: true }),
      admin.from('service_requests').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(30),
      admin.from('appointments').select('id, visitor_name, scheduled_start, status').eq('tenant_id', tenantId).order('scheduled_start', { ascending: true }).limit(40),
      admin.from('user_notifications').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(20),
    ]);

  return {
    day,
    callbacks: callbacks.data ?? [],
    waitingRoom: waitingRoom.data ?? [],
    workspaces: workspaces.data ?? [],
    commitments: commitments.data ?? [],
    orders: orders.data ?? [],
    waitlist: waitlist.data ?? [],
    blocks: blocks.data ?? [],
    tickets: tickets.data ?? [],
    appointments: appointments.data ?? [],
    notifications: notifications.data ?? [],
  };
}

export async function loadTenantArcadeData(tenantId: string) {
  const admin = getControlPlaneAdmin();
  const day = todayIst();
  const [badgeInfo, challenges, completions, leaderRows, notices, goals, xpLedger, greetings, handshakes] =
    await Promise.all([
      computeBadgeProgress(tenantId),
      admin.from('daily_challenges').select('*').eq('is_active', true),
      admin.from('challenge_completions').select('challenge_id').eq('tenant_id', tenantId).eq('day_ist', day),
      admin.from('gamification_profiles').select('tenant_id, xp, streak_days, tenants(full_name, business_name, slug)').eq('opt_in_leaderboard', true).order('xp', { ascending: false }).limit(20),
      admin.from('opportunity_notices').select('*, tenants(full_name, slug)').eq('is_active', true).order('created_at', { ascending: false }).limit(25),
      admin.from('collaborative_goals').select('*').order('created_at', { ascending: false }).limit(20),
      admin.from('xp_ledger').select('id, delta, reason, created_at').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(20),
      admin.from('greeting_contacts').select('*').eq('tenant_id', tenantId).order('mm_dd', { ascending: true }),
      admin.from('digital_handshakes').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(25),
    ]);

  const completedIds = new Set((completions.data ?? []).map((c) => c.challenge_id as string));

  return {
    day,
    badgeInfo,
    challenges: (challenges.data ?? []).map((c) => ({
      id: c.id as string,
      title: c.title as string,
      description: c.description as string,
      xp_reward: Number(c.xp_reward),
      done: completedIds.has(c.id as string),
    })),
    leaderboard: (leaderRows.data ?? []).map((r, idx) => {
      const t = (Array.isArray(r.tenants) ? r.tenants[0] : r.tenants) as { full_name?: string; business_name?: string; slug?: string } | null;
      return {
        rank: idx + 1,
        tenant_id: r.tenant_id as string,
        name: t?.full_name ?? 'Member',
        business: t?.business_name ?? null,
        slug: t?.slug ?? '',
        xp: Number(r.xp),
        streak_days: Number(r.streak_days),
      };
    }),
    notices: (notices.data ?? []).map((n) => {
      const t = (Array.isArray(n.tenants) ? n.tenants[0] : n.tenants) as { full_name?: string; slug?: string } | null;
      return { ...n, owner_name: t?.full_name ?? 'Member', owner_slug: t?.slug ?? '' };
    }),
    goals: goals.data ?? [],
    xpLedger: xpLedger.data ?? [],
    greetings: greetings.data ?? [],
    handshakes: handshakes.data ?? [],
  };
}

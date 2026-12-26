import { randomBytes } from 'node:crypto';
import { computeCompatibilityScore } from '@/lib/networking/matching';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { ActionError } from '@/lib/platform/session';
import type { ProfileTemplateId, SmartProfileRule } from '@/lib/profiles/templates';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/platform/growth is server-only.');
}

// ---------------------------------------------------------------------------
// Referrals & Loyalty Rewards
// ---------------------------------------------------------------------------

export async function getOrCreateReferralCode(tenantId: string, slug: string): Promise<{
  code: string;
  commission_pct: number;
  total_clicks: number;
}> {
  const admin = getControlPlaneAdmin();
  const { data: existing } = await admin
    .from('referral_codes')
    .select('code, commission_pct, total_clicks')
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (existing) {
    return {
      code: existing.code as string,
      commission_pct: Number(existing.commission_pct),
      total_clicks: Number(existing.total_clicks),
    };
  }
  const cleanSlug = slug.replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase() || 'VELOX';
  const suffix = randomBytes(2).toString('hex').toUpperCase();
  const code = `VLX-${cleanSlug}-${suffix}`;
  const { data, error } = await admin
    .from('referral_codes')
    .insert({ code, tenant_id: tenantId, commission_pct: 10 })
    .select('code, commission_pct, total_clicks')
    .single();
  if (error) throw new Error(`Could not create referral code: ${error.message}`);
  return {
    code: data.code as string,
    commission_pct: Number(data.commission_pct),
    total_clicks: Number(data.total_clicks),
  };
}

export async function loadGrowthSummary(tenantId: string, slug: string) {
  const admin = getControlPlaneAdmin();
  const [refCode, refEvents, loyalty, discounts, followUps, profileMeta] = await Promise.all([
    getOrCreateReferralCode(tenantId, slug),
    admin.from('referral_events').select('*').eq('referrer_tenant_id', tenantId).order('created_at', { ascending: false }).limit(50),
    admin.from('loyalty_ledger').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(50),
    admin.from('discount_rules').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }),
    admin.from('follow_up_queue').select('*').eq('tenant_id', tenantId).order('scheduled_for', { ascending: true }).limit(50),
    admin.from('profiles').select('profile_template, smart_rules, voice_greeting').eq('tenant_id', tenantId).limit(1).maybeSingle(),
  ]);

  const pointsBalance = (loyalty.data ?? []).reduce((sum, r) => sum + Number(r.delta || 0), 0);
  const commissionEarned = (refEvents.data ?? [])
    .filter((e) => e.status === 'approved' || e.status === 'paid')
    .reduce((sum, e) => sum + Number(e.commission_inr || 0), 0);

  return {
    referral: {
      ...refCode,
      commissionEarned,
      events: (refEvents.data ?? []) as Array<{
        id: string;
        referred_name: string | null;
        order_ref: string | null;
        order_amount_inr: number;
        commission_inr: number;
        status: string;
        created_at: string;
      }>,
    },
    loyalty: {
      balance: pointsBalance,
      ledger: (loyalty.data ?? []) as Array<{ id: string; delta: number; reason: string; created_at: string }>,
    },
    discounts: (discounts.data ?? []) as Array<{
      id: string;
      code: string;
      label: string;
      percent_off: number;
      min_amount_inr: number;
      active: boolean;
    }>,
    followUps: (followUps.data ?? []) as Array<{
      id: string;
      channel: 'whatsapp' | 'email';
      recipient: string;
      subject: string | null;
      body: string;
      scheduled_for: string;
      status: string;
      last_error: string | null;
    }>,
    profileMeta: {
      template: ((profileMeta.data?.profile_template as string | undefined) ?? 'founder') as ProfileTemplateId,
      smartRules: (Array.isArray(profileMeta.data?.smart_rules) ? profileMeta.data!.smart_rules : []) as SmartProfileRule[],
      voiceGreeting: (profileMeta.data?.voice_greeting as string | null) ?? '',
    },
  };
}

// ---------------------------------------------------------------------------
// Discount Rules & Follow-up Queue
// ---------------------------------------------------------------------------

export async function createDiscountRule(params: {
  tenantId: string;
  code: string;
  label: string;
  percentOff: number;
  minAmountInr: number;
}): Promise<void> {
  const code = params.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  if (code.length < 2) throw new ActionError('Discount code must be at least 2 characters.');
  const { error } = await getControlPlaneAdmin().from('discount_rules').insert({
    tenant_id: params.tenantId,
    code,
    label: params.label.trim().slice(0, 80),
    percent_off: Math.min(75, Math.max(1, params.percentOff)),
    min_amount_inr: Math.max(0, params.minAmountInr),
    active: true,
  });
  if (error) throw new ActionError(error.code === '23505' ? 'That discount code already exists.' : `Could not save discount: ${error.message}`);
}

export async function toggleDiscountRule(tenantId: string, id: string, active: boolean): Promise<void> {
  const { error } = await getControlPlaneAdmin()
    .from('discount_rules')
    .update({ active })
    .eq('id', id)
    .eq('tenant_id', tenantId);
  if (error) throw new Error(`Could not update discount: ${error.message}`);
}

export async function scheduleFollowUp(params: {
  tenantId: string;
  channel: 'whatsapp' | 'email';
  recipient: string;
  subject?: string;
  body: string;
  scheduledForIso: string;
}): Promise<void> {
  const dt = new Date(params.scheduledForIso);
  if (Number.isNaN(dt.getTime())) throw new ActionError('Choose a valid follow-up date and time.');
  const { error } = await getControlPlaneAdmin().from('follow_up_queue').insert({
    tenant_id: params.tenantId,
    channel: params.channel,
    recipient: params.recipient.trim().slice(0, 160),
    subject: params.subject?.trim().slice(0, 180) || null,
    body: params.body.trim().slice(0, 2000),
    scheduled_for: dt.toISOString(),
    status: 'pending',
  });
  if (error) throw new Error(`Could not schedule follow-up: ${error.message}`);
}

export async function cancelFollowUp(tenantId: string, id: string): Promise<void> {
  await getControlPlaneAdmin()
    .from('follow_up_queue')
    .update({ status: 'cancelled' })
    .eq('id', id)
    .eq('tenant_id', tenantId);
}

// ---------------------------------------------------------------------------
// Smart Profile Templates & Rules
// ---------------------------------------------------------------------------

export async function saveProfileTemplateAndRules(params: {
  tenantId: string;
  template: ProfileTemplateId;
  voiceGreeting: string;
  smartRules: SmartProfileRule[];
}): Promise<void> {
  const { error } = await getControlPlaneAdmin()
    .from('profiles')
    .update({
      profile_template: params.template,
      voice_greeting: params.voiceGreeting.trim().slice(0, 500) || null,
      smart_rules: params.smartRules.slice(0, 10),
    })
    .eq('tenant_id', params.tenantId);
  if (error) throw new Error(`Could not save smart profile settings: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Networking Events & Compatibility Matchmaking
// ---------------------------------------------------------------------------

export async function listNetworkingEventsWithMatches(myTenantId: string) {
  const admin = getControlPlaneAdmin();
  const [eventsRes, attendeesRes, directoryRes] = await Promise.all([
    admin.from('networking_events').select('*').order('created_at', { ascending: false }).limit(20),
    admin.from('event_attendees').select('event_id, tenant_id, goal, note, tenants(full_name, business_name, slug)'),
    admin.from('directory_listings').select('tenant_id, industry, city, bio, looking_for'),
  ]);

  const dirMap = new Map<string, { industry?: string; city?: string; bio?: string; looking_for?: string }>();
  for (const row of directoryRes.data ?? []) {
    dirMap.set(row.tenant_id as string, {
      industry: row.industry as string | undefined,
      city: row.city as string | undefined,
      bio: row.bio as string | undefined,
      looking_for: row.looking_for as string | undefined,
    });
  }
  const meDir = dirMap.get(myTenantId) ?? {};

  return (eventsRes.data ?? []).map((ev) => {
    const participants = (attendeesRes.data ?? []).filter((a) => a.event_id === ev.id);
    const joined = participants.some((a) => a.tenant_id === myTenantId);
    const matches = participants
      .filter((a) => a.tenant_id !== myTenantId)
      .map((a) => {
        const tenantObj = (Array.isArray(a.tenants) ? a.tenants[0] : a.tenants) as
          | { full_name?: string; business_name?: string; slug?: string }
          | null;
        const otherDir = dirMap.get(a.tenant_id as string) ?? {};
        const toTags = (bio?: string, goal?: string | null) =>
          [...(bio ?? '').split(/\W+/), goal ?? ''].map((w) => w.trim().toLowerCase()).filter((w) => w.length >= 4);
        const scored = computeCompatibilityScore(
          { industry: meDir.industry, city: meDir.city, tags: toTags(meDir.bio, meDir.looking_for) },
          { industry: otherDir.industry, city: otherDir.city, tags: toTags(otherDir.bio, (a.goal as string) ?? otherDir.looking_for) }
        );
        return {
          tenant_id: a.tenant_id as string,
          full_name: tenantObj?.full_name ?? 'Member',
          business_name: tenantObj?.business_name ?? null,
          slug: tenantObj?.slug ?? '',
          goal: (a.goal as string | null) ?? null,
          score: scored.score,
          reasons: scored.reasons,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);

    return {
      id: ev.id as string,
      title: ev.title as string,
      city: (ev.city as string | null) ?? null,
      industry_focus: (ev.industry_focus as string | null) ?? null,
      starts_at: (ev.starts_at as string | null) ?? null,
      attendeeCount: participants.length,
      joined,
      matches,
    };
  });
}

export async function createNetworkingEvent(params: {
  title: string;
  city?: string;
  industryFocus?: string;
  startsAt?: string;
  actorUserId: string;
}): Promise<void> {
  const { error } = await getControlPlaneAdmin().from('networking_events').insert({
    title: params.title.trim().slice(0, 120),
    city: params.city?.trim().slice(0, 60) || null,
    industry_focus: params.industryFocus?.trim().slice(0, 60) || null,
    starts_at: params.startsAt ? new Date(params.startsAt).toISOString() : null,
    created_by: params.actorUserId,
  });
  if (error) throw new Error(`Could not create event: ${error.message}`);
}

export async function joinNetworkingEvent(params: {
  eventId: string;
  tenantId: string;
  goal: string;
  note?: string;
}): Promise<void> {
  const validGoals = ['networking', 'buying', 'selling', 'hiring', 'investing', 'fundraising'];
  const goal = validGoals.includes(params.goal) ? params.goal : 'networking';
  const { error } = await getControlPlaneAdmin().from('event_attendees').upsert(
    {
      event_id: params.eventId,
      tenant_id: params.tenantId,
      goal,
      note: params.note?.trim().slice(0, 240) || null,
    },
    { onConflict: 'event_id,tenant_id' }
  );
  if (error) throw new Error(`Could not join event: ${error.message}`);
}

export async function loadPhase2Metrics() {
  const admin = getControlPlaneAdmin();
  const [aiCount, paymentCount, paidTotal, waCount, importCount, pendingFollowUps] = await Promise.all([
    admin.from('ai_conversations').select('id', { count: 'exact', head: true }),
    admin.from('payment_orders').select('id', { count: 'exact', head: true }),
    admin.from('payment_orders').select('amount_inr').eq('status', 'paid'),
    admin.from('whatsapp_messages').select('id', { count: 'exact', head: true }),
    admin.from('external_lead_imports').select('id', { count: 'exact', head: true }),
    admin.from('follow_up_queue').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
  ]);
  const totalRevenueInr = (paidTotal.data ?? []).reduce((s, r) => s + Number(r.amount_inr || 0), 0);
  return {
    aiTurns: aiCount.count ?? 0,
    paymentOrders: paymentCount.count ?? 0,
    totalRevenueInr,
    whatsappMessages: waCount.count ?? 0,
    externalImports: importCount.count ?? 0,
    pendingFollowUps: pendingFollowUps.count ?? 0,
  };
}

'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { canUnlockTheme, lookupCityCoords } from '@/lib/experience/gamification';
import { runAction } from '@/lib/platform/action-result';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { awardXp, getTodayIstDay, notifyTenant } from '@/lib/platform/experience';
import { ActionError, actionCardOwner, actionTenant } from '@/lib/platform/session';
import type { ActionResult } from '@/types/platform';

const uuidSchema = z.string().uuid();

export async function saveExperienceSettingsAction(input: {
  welcomeEnabled: boolean;
  welcomeMessage?: string;
  signatureSound: string;
  availabilityStatus: 'available' | 'busy' | 'in_meeting' | 'traveling' | 'offline';
  availabilityNote?: string;
  thankYouMessage?: string;
  foundedOn?: string;
  anniversaryOverride: boolean;
  signatureText?: string;
  signatureStyle: 'script' | 'crest' | 'monogram';
  legacyStatement?: string;
  successorName?: string;
  legacyMode: boolean;
  cardTheme?: string;
}): Promise<ActionResult<true>> {
  return runAction('saveExperienceSettings', async () => {
    const { tenant } = await actionTenant();
    const admin = getControlPlaneAdmin();

    const patch: Record<string, unknown> = {
      welcome_enabled: Boolean(input.welcomeEnabled),
      welcome_message: input.welcomeMessage?.trim().slice(0, 220) || null,
      signature_sound: z.enum(['velvet_chime', 'noir_brass', 'prism_pulse', 'minimal_tap', 'anniversary_fanfare', 'none']).parse(input.signatureSound),
      availability_status: z.enum(['available', 'busy', 'in_meeting', 'traveling', 'offline']).parse(input.availabilityStatus),
      availability_note: input.availabilityNote?.trim().slice(0, 140) || null,
      thank_you_message: input.thankYouMessage?.trim().slice(0, 300) || null,
      founded_on: input.foundedOn?.trim() || null,
      anniversary_override: Boolean(input.anniversaryOverride),
      signature_text: input.signatureText?.trim().slice(0, 60) || null,
      signature_style: z.enum(['script', 'crest', 'monogram']).parse(input.signatureStyle),
      legacy_statement: input.legacyStatement?.trim().slice(0, 500) || null,
      successor_name: input.successorName?.trim().slice(0, 120) || null,
      legacy_mode: Boolean(input.legacyMode),
    };

    if (input.cardTheme) {
      const { data: gp } = await admin.from('gamification_profiles').select('xp').eq('tenant_id', tenant.id).maybeSingle();
      const xp = Number(gp?.xp ?? 0);
      if (!canUnlockTheme(input.cardTheme, xp)) {
        throw new ActionError('Earn more Networking XP to unlock this premium theme.');
      }
      patch.card_theme = input.cardTheme;
    }

    const { error } = await admin.from('profiles').update(patch).eq('tenant_id', tenant.id);
    if (error) throw new Error(error.message);
    revalidatePath('/dashboard');
    revalidatePath(`/c/${tenant.slug}`);
    revalidatePath(`/passport/${tenant.slug}`);
    return true as const;
  });
}

export async function confirmHandshakeAction(handshakeId: string): Promise<ActionResult<true>> {
  return runAction('confirmHandshake', async () => {
    const { tenant } = await actionTenant();
    const admin = getControlPlaneAdmin();
    const { data: hs, error } = await admin
      .from('digital_handshakes')
      .update({ owner_confirmed: true, confirmed_at: new Date().toISOString() })
      .eq('id', uuidSchema.parse(handshakeId))
      .eq('tenant_id', tenant.id)
      .select('visitor_name, visitor_phone, visitor_email, visitor_note')
      .single();
    if (error) throw new Error(error.message);

    // Sync confirmed handshake straight into saved_contacts so it appears in Friends/Clients search.
    if (hs?.visitor_name) {
      const cleanName = String(hs.visitor_name).trim();
      const telKey = String(hs.visitor_phone ?? '').replace(/[^\d]/g, '').slice(-4);
      const slug = `hs-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 26)}-${telKey || handshakeId.slice(0, 4)}`;
      await admin
        .from('saved_contacts')
        .upsert(
          {
            tenant_id: tenant.id,
            owner_id: tenant.owner_user_id,
            slug,
            full_name: cleanName.slice(0, 120),
            phone: (hs.visitor_phone as string | null) ?? null,
            email: (hs.visitor_email as string | null) ?? null,
            notes: (hs.visitor_note as string | null) || 'Sealed mutual digital handshake',
            ...(tenant.database_mode === 'shared' ? { category: 'friend' } : {}),
          },
          { onConflict: 'owner_id,slug' }
        )
        .then(() => undefined, () => undefined);
    }

    await awardXp(tenant.id, 30, 'Mutual digital handshake sealed');
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function addGreetingContactAction(input: {
  contactName: string;
  phone?: string;
  email?: string;
  occasion: 'birthday' | 'anniversary' | 'festival';
  mmDd: string;
  customMessage?: string;
}): Promise<ActionResult<true>> {
  return runAction('addGreetingContact', async () => {
    const { tenant } = await actionTenant();
    if (!/^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(input.mmDd.trim())) {
      throw new ActionError('Date must be in MM-DD format (e.g. 08-15).');
    }
    const { error } = await getControlPlaneAdmin().from('greeting_contacts').insert({
      tenant_id: tenant.id,
      contact_name: z.string().trim().min(2).max(100).parse(input.contactName),
      phone: input.phone?.trim() || null,
      email: input.email?.trim() || null,
      occasion: input.occasion,
      mm_dd: input.mmDd.trim(),
      custom_message: input.customMessage?.trim().slice(0, 300) || null,
    });
    if (error) throw new Error(error.message);
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function addStoryChapterAction(input: {
  title: string;
  caption: string;
  metricHighlight?: string;
}): Promise<ActionResult<true>> {
  return runAction('addStoryChapter', async () => {
    const { tenant } = await actionTenant();
    const { count } = await getControlPlaneAdmin().from('story_chapters').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant.id);
    const { error } = await getControlPlaneAdmin().from('story_chapters').insert({
      tenant_id: tenant.id,
      sort_order: count ?? 0,
      title: z.string().trim().min(2).max(80).parse(input.title),
      caption: z.string().trim().min(3).max(320).parse(input.caption),
      metric_highlight: input.metricHighlight?.trim().slice(0, 40) || null,
    });
    if (error) throw new Error(error.message);
    await awardXp(tenant.id, 15, 'Added intro story chapter');
    revalidatePath('/dashboard');
    revalidatePath(`/c/${tenant.slug}`);
    return true as const;
  });
}

export async function updateWaitingRoomAction(id: string, status: 'called' | 'serving' | 'done' | 'cancelled'): Promise<ActionResult<true>> {
  return runAction('updateWaitingRoom', async () => {
    const { tenant } = await actionTenant();
    await getControlPlaneAdmin()
      .from('waiting_room_entries')
      .update({ status, ...(status === 'called' ? { called_at: new Date().toISOString() } : {}) })
      .eq('id', uuidSchema.parse(id))
      .eq('tenant_id', tenant.id);
    revalidatePath('/dashboard');
    revalidatePath(`/room/${tenant.slug}`);
    return true as const;
  });
}

export async function updateCallbackStatusAction(id: string, status: 'pending' | 'scheduled' | 'completed' | 'missed'): Promise<ActionResult<true>> {
  return runAction('updateCallbackStatus', async () => {
    const { tenant } = await actionTenant();
    await getControlPlaneAdmin().from('callback_requests').update({ status }).eq('id', uuidSchema.parse(id)).eq('tenant_id', tenant.id);
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function createSharedWorkspaceAction(title: string, clientName?: string): Promise<ActionResult<{ token: string }>> {
  return runAction('createSharedWorkspace', async () => {
    const { tenant } = await actionTenant();
    const token = randomBytes(10).toString('base64url');
    const { error } = await getControlPlaneAdmin().from('shared_workspaces').insert({
      token,
      tenant_id: tenant.id,
      title: z.string().trim().min(2).max(120).parse(title),
      client_name: clientName?.trim().slice(0, 80) || null,
    });
    if (error) throw new Error(error.message);
    revalidatePath('/dashboard');
    return { token };
  });
}

export async function addWorkspaceItemAction(token: string, title: string, assignee?: string): Promise<ActionResult<true>> {
  return runAction('addWorkspaceItem', async () => {
    const admin = getControlPlaneAdmin();
    const { data: ws } = await admin.from('shared_workspaces').select('id').eq('token', token).single();
    if (!ws) throw new ActionError('Workspace not found.');
    await admin.from('workspace_action_items').insert({
      workspace_id: ws.id,
      title: z.string().trim().min(2).max(180).parse(title),
      assignee: assignee?.trim().slice(0, 60) || null,
    });
    revalidatePath(`/workspace/${token}`);
    return true as const;
  });
}

export async function toggleWorkspaceItemAction(token: string, itemId: string, isDone: boolean): Promise<ActionResult<true>> {
  return runAction('toggleWorkspaceItem', async () => {
    await getControlPlaneAdmin().from('workspace_action_items').update({ is_done: Boolean(isDone) }).eq('id', uuidSchema.parse(itemId));
    revalidatePath(`/workspace/${token}`);
    return true as const;
  });
}

export async function postWorkspaceMessageAction(token: string, authorName: string, body: string): Promise<ActionResult<true>> {
  return runAction('postWorkspaceMessage', async () => {
    const admin = getControlPlaneAdmin();
    const { data: ws } = await admin.from('shared_workspaces').select('id, tenant_id').eq('token', token).single();
    if (!ws) throw new ActionError('Workspace not found.');
    await admin.from('workspace_messages').insert({
      workspace_id: ws.id,
      author_name: z.string().trim().min(1).max(80).parse(authorName),
      body: z.string().trim().min(1).max(1200).parse(body),
    });
    await notifyTenant({ tenantId: ws.tenant_id as string, kind: 'workspace', title: `New workspace message from ${authorName}`, href: `/workspace/${token}` });
    revalidatePath(`/workspace/${token}`);
    return true as const;
  });
}

export async function addCommitmentAction(input: { title: string; counterparty?: string; dueDate?: string }): Promise<ActionResult<true>> {
  return runAction('addCommitment', async () => {
    const { tenant } = await actionTenant();
    await getControlPlaneAdmin().from('business_commitments').insert({
      tenant_id: tenant.id,
      title: z.string().trim().min(2).max(160).parse(input.title),
      counterparty: input.counterparty?.trim().slice(0, 80) || null,
      due_date: input.dueDate || null,
    });
    await awardXp(tenant.id, 10, 'Logged business commitment');
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function updateCommitmentStatusAction(id: string, status: 'open' | 'kept' | 'at_risk' | 'missed'): Promise<ActionResult<true>> {
  return runAction('updateCommitmentStatus', async () => {
    const { tenant } = await actionTenant();
    await getControlPlaneAdmin().from('business_commitments').update({ status }).eq('id', uuidSchema.parse(id)).eq('tenant_id', tenant.id);
    if (status === 'kept') await awardXp(tenant.id, 25, 'Kept business promise');
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function createQuotePublicLinkAction(docId: string): Promise<ActionResult<{ token: string }>> {
  return runAction('createQuotePublicLink', async () => {
    const { tenant } = await actionTenant();
    const admin = getControlPlaneAdmin();
    const { data: doc } = await admin.from('sales_documents').select('public_token').eq('id', uuidSchema.parse(docId)).eq('tenant_id', tenant.id).single();
    if (!doc) throw new ActionError('Document not found.');
    if (doc.public_token) return { token: doc.public_token as string };
    const token = randomBytes(10).toString('base64url');
    await admin.from('sales_documents').update({ public_token: token }).eq('id', docId).eq('tenant_id', tenant.id);
    revalidatePath('/dashboard');
    return { token };
  });
}

export async function createDealOfferAction(input: { title: string; discountLabel: string; expiresAt: string; ctaLabel?: string; ctaUrl?: string }): Promise<ActionResult<true>> {
  return runAction('createDealOffer', async () => {
    const { tenant } = await actionTenant();
    const dt = new Date(input.expiresAt);
    if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) throw new ActionError('Choose a future expiry date.');
    await getControlPlaneAdmin().from('deal_offers').insert({
      tenant_id: tenant.id,
      title: z.string().trim().min(2).max(100).parse(input.title),
      discount_label: z.string().trim().min(2).max(40).parse(input.discountLabel),
      expires_at: dt.toISOString(),
      cta_label: input.ctaLabel?.trim().slice(0, 40) || null,
      cta_url: input.ctaUrl?.trim().startsWith('https://') ? input.ctaUrl.trim() : null,
    });
    revalidatePath('/dashboard');
    revalidatePath(`/c/${tenant.slug}`);
    return true as const;
  });
}

export async function createCustomerOrderAction(input: { customerName: string; itemSummary: string; etaNote?: string }): Promise<ActionResult<{ trackingCode: string }>> {
  return runAction('createCustomerOrder', async () => {
    const { tenant } = await actionTenant();
    const trackingCode = `ORD-${randomBytes(3).toString('hex').toUpperCase()}`;
    await getControlPlaneAdmin().from('customer_orders').insert({
      tracking_code: trackingCode,
      tenant_id: tenant.id,
      customer_name: z.string().trim().min(2).max(100).parse(input.customerName),
      item_summary: z.string().trim().min(2).max(200).parse(input.itemSummary),
      eta_note: input.etaNote?.trim().slice(0, 120) || null,
    });
    revalidatePath('/dashboard');
    return { trackingCode };
  });
}

export async function updateOrderStageAction(id: string, stage: 'received' | 'design' | 'encoding' | 'shipped' | 'delivered'): Promise<ActionResult<true>> {
  return runAction('updateOrderStage', async () => {
    const { tenant } = await actionTenant();
    await getControlPlaneAdmin().from('customer_orders').update({ stage, updated_at: new Date().toISOString() }).eq('id', uuidSchema.parse(id)).eq('tenant_id', tenant.id);
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function toggleBlockedDateAction(blockDate: string, reason?: string): Promise<ActionResult<true>> {
  return runAction('toggleBlockedDate', async () => {
    const { tenant } = await actionTenant();
    const admin = getControlPlaneAdmin();
    const { data: existing } = await admin.from('availability_blocks').select('id').eq('tenant_id', tenant.id).eq('block_date', blockDate).maybeSingle();
    if (existing) await admin.from('availability_blocks').delete().eq('id', existing.id);
    else await admin.from('availability_blocks').insert({ tenant_id: tenant.id, block_date: blockDate, reason: reason?.trim().slice(0, 120) || 'Unavailable' });
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function updateServiceTicketAction(id: string, status: 'open' | 'in_progress' | 'resolved' | 'closed', note?: string): Promise<ActionResult<true>> {
  return runAction('updateServiceTicket', async () => {
    const { tenant } = await actionTenant();
    await getControlPlaneAdmin().from('service_requests').update({ status, resolution_note: note?.trim().slice(0, 300) || null, updated_at: new Date().toISOString() }).eq('id', uuidSchema.parse(id)).eq('tenant_id', tenant.id);
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function addJourneyMilestoneAction(input: { yearLabel: string; title: string; description?: string; kind: 'career' | 'award' | 'launch' | 'milestone' }): Promise<ActionResult<true>> {
  return runAction('addJourneyMilestone', async () => {
    const { tenant } = await actionTenant();
    await getControlPlaneAdmin().from('journey_milestones').insert({
      tenant_id: tenant.id,
      year_label: z.string().trim().min(2).max(20).parse(input.yearLabel),
      title: z.string().trim().min(2).max(120).parse(input.title),
      description: input.description?.trim().slice(0, 300) || null,
      kind: input.kind,
    });
    await awardXp(tenant.id, 15, 'Added journey milestone');
    revalidatePath('/dashboard');
    revalidatePath(`/passport/${tenant.slug}`);
    return true as const;
  });
}

export async function addAchievementAction(input: { title: string; metricValue: string; yearLabel?: string }): Promise<ActionResult<true>> {
  return runAction('addAchievement', async () => {
    const { tenant } = await actionTenant();
    await getControlPlaneAdmin().from('business_achievements').insert({
      tenant_id: tenant.id,
      title: z.string().trim().min(2).max(100).parse(input.title),
      metric_value: z.string().trim().min(1).max(40).parse(input.metricValue),
      year_label: input.yearLabel?.trim().slice(0, 20) || null,
    });
    revalidatePath('/dashboard');
    revalidatePath(`/c/${tenant.slug}`);
    return true as const;
  });
}

export async function addOrgNodeAction(input: { name: string; roleTitle: string; department?: string; parentId?: string; linkedSlug?: string }): Promise<ActionResult<true>> {
  return runAction('addOrgNode', async () => {
    const { tenant } = await actionTenant();
    await getControlPlaneAdmin().from('org_nodes').insert({
      tenant_id: tenant.id,
      name: z.string().trim().min(2).max(80).parse(input.name),
      role_title: z.string().trim().min(2).max(80).parse(input.roleTitle),
      department: input.department?.trim().slice(0, 60) || null,
      parent_id: input.parentId || null,
      linked_slug: input.linkedSlug?.trim().toLowerCase() || null,
    });
    revalidatePath('/dashboard');
    revalidatePath(`/c/${tenant.slug}`);
    return true as const;
  });
}

export async function addCompanyMilestoneAction(input: { title: string; targetAt: string; description?: string }): Promise<ActionResult<true>> {
  return runAction('addCompanyMilestone', async () => {
    const { tenant } = await actionTenant();
    await getControlPlaneAdmin().from('company_milestones').insert({
      tenant_id: tenant.id,
      title: z.string().trim().min(2).max(100).parse(input.title),
      target_at: new Date(input.targetAt).toISOString(),
      description: input.description?.trim().slice(0, 240) || null,
    });
    revalidatePath('/dashboard');
    revalidatePath(`/c/${tenant.slug}`);
    return true as const;
  });
}

export async function moderateAppreciationAction(id: string, status: 'approved' | 'rejected'): Promise<ActionResult<true>> {
  return runAction('moderateAppreciation', async () => {
    const { tenant } = await actionTenant();
    await getControlPlaneAdmin().from('appreciation_notes').update({ status }).eq('id', uuidSchema.parse(id)).eq('tenant_id', tenant.id);
    if (status === 'approved') await awardXp(tenant.id, 20, 'Approved customer appreciation');
    revalidatePath('/dashboard');
    revalidatePath(`/c/${tenant.slug}`);
    return true as const;
  });
}

export async function addGlobePinAction(input: { label: string; city: string; kind: 'hq' | 'client' | 'partner' | 'event' }): Promise<ActionResult<true>> {
  return runAction('addGlobePin', async () => {
    const { tenant } = await actionTenant();
    const coords = lookupCityCoords(input.city);
    if (!coords) throw new ActionError('Try a major city (Chennai, Bengaluru, Mumbai, Delhi, Hyderabad, Pune, Kolkata, Coimbatore, Dubai, Singapore, London, New York, San Francisco, Tokyo, Sydney).');
    await getControlPlaneAdmin().from('globe_pins').insert({
      tenant_id: tenant.id,
      label: z.string().trim().min(2).max(80).parse(input.label),
      city: input.city.trim().slice(0, 60),
      country: coords.country,
      lat: coords.lat,
      lng: coords.lng,
      kind: input.kind,
    });
    await awardXp(tenant.id, 15, 'Added 3D Globe pin');
    revalidatePath('/dashboard');
    revalidatePath(`/passport/${tenant.slug}`);
    return true as const;
  });
}

export async function toggleLeaderboardOptInAction(optIn: boolean): Promise<ActionResult<true>> {
  return runAction('toggleLeaderboardOptIn', async () => {
    const { tenant } = await actionTenant();
    await getControlPlaneAdmin().from('gamification_profiles').upsert(
      { tenant_id: tenant.id, opt_in_leaderboard: Boolean(optIn), updated_at: new Date().toISOString() },
      { onConflict: 'tenant_id' }
    );
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function completeChallengeAction(challengeId: string): Promise<ActionResult<{ xpAwarded: number }>> {
  return runAction('completeChallenge', async () => {
    const { tenant } = await actionTenant();
    const admin = getControlPlaneAdmin();
    const day = getTodayIstDay();
    const { data: ch } = await admin.from('daily_challenges').select('id, xp_reward, title').eq('id', challengeId).single();
    if (!ch) throw new ActionError('Challenge not found.');
    const { error } = await admin.from('challenge_completions').insert({ challenge_id: ch.id, tenant_id: tenant.id, day_ist: day });
    if (error) throw new ActionError('Already completed today!');
    await awardXp(tenant.id, Number(ch.xp_reward), `Challenge: ${ch.title}`);
    revalidatePath('/dashboard');
    return { xpAwarded: Number(ch.xp_reward) };
  });
}

export async function postOpportunityNoticeAction(input: { title: string; category: string; city?: string; valueNote?: string; contactNote?: string }): Promise<ActionResult<true>> {
  return runAction('postOpportunityNotice', async () => {
    const { tenant } = await actionTenant();
    await getControlPlaneAdmin().from('opportunity_notices').insert({
      tenant_id: tenant.id,
      title: z.string().trim().min(3).max(120).parse(input.title),
      category: input.category.trim().slice(0, 40) || 'partnership',
      city: input.city?.trim().slice(0, 60) || null,
      value_note: input.valueNote?.trim().slice(0, 80) || null,
      contact_note: input.contactNote?.trim().slice(0, 140) || null,
    });
    await awardXp(tenant.id, 20, 'Posted opportunity notice');
    revalidatePath('/dashboard');
    revalidatePath('/opportunities');
    return true as const;
  });
}

export async function createCollaborativeGoalAction(input: { title: string; targetCount: number; unitLabel: string; deadline?: string }): Promise<ActionResult<true>> {
  return runAction('createCollaborativeGoal', async () => {
    const { tenant } = await actionTenant();
    await getControlPlaneAdmin().from('collaborative_goals').insert({
      created_by_tenant_id: tenant.id,
      title: z.string().trim().min(3).max(120).parse(input.title),
      target_count: Math.max(1, Math.floor(Number(input.targetCount) || 10)),
      unit_label: input.unitLabel.trim().slice(0, 30) || 'intros',
      deadline: input.deadline || null,
    });
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function contributeCollaborativeGoalAction(goalId: string): Promise<ActionResult<true>> {
  return runAction('contributeCollaborativeGoal', async () => {
    const { tenant } = await actionTenant();
    const admin = getControlPlaneAdmin();
    const { data: g } = await admin.from('collaborative_goals').select('current_count, target_count').eq('id', uuidSchema.parse(goalId)).single();
    if (!g) throw new ActionError('Goal not found.');
    const next = Math.min(Number(g.target_count), Number(g.current_count) + 1);
    await admin.from('collaborative_goals').update({ current_count: next }).eq('id', goalId);
    await awardXp(tenant.id, 10, 'Contributed to collaborative goal');
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function markNotificationsReadAction(): Promise<ActionResult<true>> {
  return runAction('markNotificationsRead', async () => {
    const { tenant } = await actionTenant();
    await getControlPlaneAdmin().from('user_notifications').update({ is_read: true }).eq('tenant_id', tenant.id).eq('is_read', false);
    revalidatePath('/dashboard');
    return true as const;
  });
}

// Founder-only moderation actions (/owner/experience)
export async function ownerModerateAppreciationAction(id: string, status: 'approved' | 'rejected'): Promise<ActionResult<true>> {
  return runAction('ownerModerateAppreciation', async () => {
    await actionCardOwner();
    await getControlPlaneAdmin().from('appreciation_notes').update({ status }).eq('id', uuidSchema.parse(id));
    revalidatePath('/owner/experience');
    return true as const;
  });
}

export async function ownerToggleNoticeAction(id: string, isActive: boolean): Promise<ActionResult<true>> {
  return runAction('ownerToggleNotice', async () => {
    await actionCardOwner();
    await getControlPlaneAdmin().from('opportunity_notices').update({ is_active: Boolean(isActive) }).eq('id', uuidSchema.parse(id));
    revalidatePath('/owner/experience');
    revalidatePath('/opportunities');
    return true as const;
  });
}

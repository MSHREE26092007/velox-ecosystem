'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { parseVCards } from '@/lib/contacts/vcard-parser';
import { runAction } from '@/lib/platform/action-result';
import {
  cancelFollowUp,
  createDiscountRule,
  createNetworkingEvent,
  joinNetworkingEvent,
  saveProfileTemplateAndRules,
  scheduleFollowUp,
  toggleDiscountRule,
} from '@/lib/platform/growth';
import { ActionError, actionTenant } from '@/lib/platform/session';
import { getTenantDb } from '@/lib/platform/tenant-db';
import type { ProfileTemplateId, SmartProfileRule } from '@/lib/profiles/templates';
import type { ActionResult } from '@/types/platform';

const uuidSchema = z.string().uuid();

export async function importVCardContactsAction(vcfText: string): Promise<ActionResult<{ imported: number }>> {
  return runAction('importVCardContacts', async () => {
    const { tenant } = await actionTenant();
    if (!vcfText || vcfText.length > 500_000) throw new ActionError('Upload a valid .vcf file under 500 KB.');
    const cards = parseVCards(vcfText);
    if (cards.length === 0) throw new ActionError('No valid vCard contacts found in that file.');

    const db = getTenantDb(tenant);
    let imported = 0;
    for (const c of cards.slice(0, 50)) {
      const slug = `vcf-${c.full_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${Math.random().toString(36).slice(2, 6)}`;
      const { error } = await db.from('saved_contacts').insert({
        owner_id: tenant.owner_user_id,
        slug,
        full_name: c.full_name.slice(0, 120),
        business_name: c.company,
        job_title: c.role,
        phone: c.phone,
        email: c.email,
        website_url: c.website,
        notes: c.notes,
      });
      if (!error) imported += 1;
    }
    revalidatePath('/dashboard');
    return { imported };
  });
}

export async function createDiscountRuleAction(input: {
  code: string;
  label: string;
  percentOff: number;
  minAmountInr: number;
}): Promise<ActionResult<true>> {
  return runAction('createDiscountRule', async () => {
    const { tenant } = await actionTenant();
    await createDiscountRule({
      tenantId: tenant.id,
      code: z.string().trim().min(2).max(32).parse(input.code),
      label: z.string().trim().min(2).max(80).parse(input.label),
      percentOff: Number(input.percentOff) || 5,
      minAmountInr: Number(input.minAmountInr) || 0,
    });
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function toggleDiscountRuleAction(id: string, active: boolean): Promise<ActionResult<true>> {
  return runAction('toggleDiscountRule', async () => {
    const { tenant } = await actionTenant();
    await toggleDiscountRule(tenant.id, uuidSchema.parse(id), Boolean(active));
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function scheduleFollowUpAction(input: {
  channel: 'whatsapp' | 'email';
  recipient: string;
  subject?: string;
  body: string;
  scheduledForIso: string;
}): Promise<ActionResult<true>> {
  return runAction('scheduleFollowUp', async () => {
    const { tenant } = await actionTenant();
    await scheduleFollowUp({
      tenantId: tenant.id,
      channel: input.channel === 'email' ? 'email' : 'whatsapp',
      recipient: z.string().trim().min(3).max(160).parse(input.recipient),
      subject: input.subject,
      body: z.string().trim().min(2).max(2000).parse(input.body),
      scheduledForIso: input.scheduledForIso,
    });
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function cancelFollowUpAction(id: string): Promise<ActionResult<true>> {
  return runAction('cancelFollowUp', async () => {
    const { tenant } = await actionTenant();
    await cancelFollowUp(tenant.id, uuidSchema.parse(id));
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function saveSmartProfileAction(input: {
  template: ProfileTemplateId;
  voiceGreeting: string;
  smartRules: SmartProfileRule[];
}): Promise<ActionResult<true>> {
  return runAction('saveSmartProfile', async () => {
    const { tenant } = await actionTenant();
    const valid = z
      .enum(['founder', 'sales', 'clinic', 'real_estate', 'agency', 'retail', 'creator'])
      .parse(input.template);
    await saveProfileTemplateAndRules({
      tenantId: tenant.id,
      template: valid,
      voiceGreeting: input.voiceGreeting ?? '',
      smartRules: Array.isArray(input.smartRules) ? input.smartRules : [],
    });
    revalidatePath('/dashboard');
    revalidatePath(`/c/${tenant.slug}`);
    return true as const;
  });
}

export async function createEventAction(input: {
  title: string;
  city?: string;
  industryFocus?: string;
  startsAt?: string;
}): Promise<ActionResult<true>> {
  return runAction('createEvent', async () => {
    const { user } = await actionTenant();
    await createNetworkingEvent({
      title: z.string().trim().min(2).max(120).parse(input.title),
      city: input.city,
      industryFocus: input.industryFocus,
      startsAt: input.startsAt,
      actorUserId: user.id,
    });
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function joinEventAction(input: {
  eventId: string;
  goal: string;
  note?: string;
}): Promise<ActionResult<true>> {
  return runAction('joinEvent', async () => {
    const { tenant } = await actionTenant();
    await joinNetworkingEvent({
      eventId: uuidSchema.parse(input.eventId),
      tenantId: tenant.id,
      goal: input.goal,
      note: input.note,
    });
    revalidatePath('/dashboard');
    return true as const;
  });
}

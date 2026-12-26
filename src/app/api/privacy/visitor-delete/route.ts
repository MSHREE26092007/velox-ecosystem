import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { logAudit } from '@/lib/platform/saas';

export const dynamic = 'force-dynamic';

const schema = z.object({
  email: z.string().trim().email().optional().or(z.literal('')),
  phone: z.string().trim().min(7).max(30).optional().or(z.literal('')),
});

/**
 * Self-service visitor-controlled data erasure endpoint (#46).
 * Purges/anonymizes matching visitor consent rows and marks deletion audit trail.
 */
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || (!parsed.data.email && !parsed.data.phone)) {
    return NextResponse.json({ ok: false, error: 'Provide the email or phone number you shared.' }, { status: 400 });
  }
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  await enforceRateLimit(`visitor-del:${ip}`, 5, 60);

  const admin = getControlPlaneAdmin();
  let removedConsents = 0;
  let anonymizedLeads = 0;

  if (parsed.data.email) {
    const email = parsed.data.email.toLowerCase();
    const { data: delC } = await admin.from('consent_records').delete().ilike('subject_email', email).select('id');
    removedConsents += (delC ?? []).length;
    const { data: updL } = await admin
      .from('connections')
      .update({ customer_name: '[Deleted by visitor]', customer_email: null, customer_phone: '[deleted]', notes: null })
      .ilike('customer_email', email)
      .select('id');
    anonymizedLeads += (updL ?? []).length;
  }

  if (parsed.data.phone) {
    const digits = parsed.data.phone.replace(/[^\d]/g, '');
    if (digits.length >= 10) {
      const last10 = digits.slice(-10);
      const { data: delC } = await admin.from('consent_records').delete().ilike('subject_phone', `%${last10}`).select('id');
      removedConsents += (delC ?? []).length;
      const { data: updL } = await admin
        .from('connections')
        .update({ customer_name: '[Deleted by visitor]', customer_email: null, customer_phone: '[deleted]', notes: null })
        .ilike('customer_phone', `%${last10}`)
        .select('id');
      anonymizedLeads += (updL ?? []).length;
    }
  }

  await logAudit({
    actorLabel: 'visitor-self-service',
    action: 'privacy.visitor_erasure',
    details: { removed_consents: removedConsents, anonymized_leads: anonymizedLeads },
  });

  return NextResponse.json({
    ok: true,
    removedConsents,
    anonymizedLeads,
    message: 'Matching visitor consent and lead records have been anonymized/removed.',
  });
}

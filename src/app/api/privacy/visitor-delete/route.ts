import { NextResponse } from 'next/server';
import { z } from 'zod';
import { IntegrationNotConfiguredError } from '@/lib/integrations/ai';
import { sendResendEmail, sendWhatsAppTextMessage } from '@/lib/integrations/messaging';
import { getControlPlaneAdmin, listDedicatedTenantsWithSecrets } from '@/lib/platform/control-plane';
import { enforceRateLimit, RateLimitError } from '@/lib/platform/rate-limit';
import { logAudit } from '@/lib/platform/saas';
import { getTenantDb } from '@/lib/platform/tenant-db';
import {
  ERASURE_MAX_ATTEMPTS,
  checkErasureChallengeUsable,
  executeVisitorErasureAcrossStores,
  generateErasureChallengeSecrets,
  hashErasureToken,
  normalizePhoneLast10,
  verifyErasureOtp,
  type DedicatedErasureTarget,
  type ErasureStoreAdapter,
  type ErasureTargetKind,
} from '@/lib/security/visitor-erasure';
import { VELOX_SITE_ORIGIN } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';

const requestSchema = z.object({
  action: z.literal('request').optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  phone: z.string().trim().min(7).max(30).optional().or(z.literal('')),
});

const confirmOtpSchema = z.object({
  action: z.literal('confirm'),
  challengeId: z.string().uuid(),
  otp: z.string().trim().min(6).max(12),
});

const confirmTokenSchema = z.object({
  action: z.literal('confirm'),
  token: z.string().trim().min(16).max(128),
});

const bodySchema = z.union([confirmOtpSchema, confirmTokenSchema, requestSchema]);

const ANON_LEAD_PATCH = {
  customer_name: '[Deleted by visitor]',
  customer_email: null,
  customer_phone: '[deleted]',
  notes: null,
};

function rateLimitResponse(err: RateLimitError) {
  return NextResponse.json(
    { ok: false, error: err.message },
    { status: 429, headers: { 'Retry-After': String(err.retryAfterSeconds) } }
  );
}

/**
 * Self-service visitor-controlled data erasure endpoint (#46).
 * Strictly two-step:
 *   1. `request`: issues a 15-minute hashed OTP (+ emailed magic link) for ONE identifier.
 *      Never deletes or anonymizes records directly.
 *   2. `confirm`: validates the OTP or emailed link token, atomically marks it consumed,
 *      and erases matching records across both the shared DB and all dedicated tenant DBs.
 */
export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Provide a valid email/phone to request verification, or a valid OTP/link token to confirm.' },
      { status: 400 }
    );
  }

  const admin = getControlPlaneAdmin();

  if (parsed.data.action === 'confirm') {
    try {
      await enforceRateLimit('visitor-del-confirm', 10, 60_000);
    } catch (err) {
      if (err instanceof RateLimitError) return rateLimitResponse(err);
      throw err;
    }

    const confirmData = parsed.data;
    const query = admin
      .from('visitor_erasure_challenges')
      .select('id, target_kind, target_value, otp_hash, attempts, max_attempts, expires_at, verified_at');

    const { data: challenge, error: lookupErr } =
      'token' in confirmData
        ? await query.eq('token_hash', hashErasureToken(confirmData.token)).maybeSingle()
        : await query.eq('id', confirmData.challengeId).maybeSingle();

    if (lookupErr) {
      console.error('[velox] visitor erasure lookup failed:', lookupErr.message);
      return NextResponse.json({ ok: false, error: 'Could not verify challenge right now.' }, { status: 500 });
    }

    const statusCheck = checkErasureChallengeUsable(
      challenge
        ? {
            expiresAt: challenge.expires_at as string,
            verifiedAt: (challenge.verified_at as string | null) ?? null,
            attempts: Number(challenge.attempts ?? 0),
            maxAttempts: Number(challenge.max_attempts ?? ERASURE_MAX_ATTEMPTS),
          }
        : null
    );
    if (!statusCheck.ok) {
      return NextResponse.json({ ok: false, error: statusCheck.error }, { status: statusCheck.status });
    }

    if (!('token' in confirmData)) {
      const otpValid = verifyErasureOtp(confirmData.otp, String(challenge!.otp_hash));
      if (!otpValid) {
        const nextAttempts = Number(challenge!.attempts ?? 0) + 1;
        await admin
          .from('visitor_erasure_challenges')
          .update({ attempts: nextAttempts })
          .eq('id', challenge!.id)
          .is('verified_at', null);
        return NextResponse.json(
          {
            ok: false,
            error:
              nextAttempts >= Number(challenge!.max_attempts ?? ERASURE_MAX_ATTEMPTS)
                ? 'Too many invalid attempts. Please request a new verification code.'
                : 'Invalid verification code. Please check your message and try again.',
          },
          { status: 401 }
        );
      }
    }

    // Atomically mark challenge consumed before mutating visitor rows (prevents replay).
    const { data: claimed, error: claimErr } = await admin
      .from('visitor_erasure_challenges')
      .update({ verified_at: new Date().toISOString() })
      .eq('id', challenge!.id)
      .is('verified_at', null)
      .select('id, target_kind, target_value')
      .maybeSingle();

    if (claimErr || !claimed) {
      return NextResponse.json({ ok: false, error: 'This verification code or link has already been used.' }, { status: 410 });
    }

    const targetKind = claimed.target_kind as ErasureTargetKind;
    const targetValue = String(claimed.target_value);

    const sharedStore: ErasureStoreAdapter = {
      async eraseByEmail(email: string) {
        const { data: delC } = await admin.from('consent_records').delete().ilike('subject_email', email).select('id');
        const { data: updL } = await admin.from('connections').update(ANON_LEAD_PATCH).ilike('customer_email', email).select('id');
        return { removedConsents: (delC ?? []).length, anonymizedLeads: (updL ?? []).length };
      },
      async eraseByPhoneLast10(last10: string) {
        const { data: delC } = await admin.from('consent_records').delete().ilike('subject_phone', `%${last10}`).select('id');
        const { data: updL } = await admin.from('connections').update(ANON_LEAD_PATCH).ilike('customer_phone', `%${last10}`).select('id');
        return { removedConsents: (delC ?? []).length, anonymizedLeads: (updL ?? []).length };
      },
    };

    const dedicatedTenants = await listDedicatedTenantsWithSecrets().catch((err) => {
      console.error('[velox] could not list dedicated tenants for erasure:', err instanceof Error ? err.message : err);
      return [];
    });

    const dedicatedTargets: DedicatedErasureTarget[] = dedicatedTenants.map((tenant) => ({
      tenantId: tenant.id,
      async eraseByEmail(email: string) {
        const { data, error } = await getTenantDb(tenant)
          .from('connections')
          .update(ANON_LEAD_PATCH)
          .ilike('customer_email', email)
          .select('id');
        if (error) throw error;
        return (data ?? []).length;
      },
      async eraseByPhoneLast10(last10: string) {
        const { data, error } = await getTenantDb(tenant)
          .from('connections')
          .update(ANON_LEAD_PATCH)
          .ilike('customer_phone', `%${last10}`)
          .select('id');
        if (error) throw error;
        return (data ?? []).length;
      },
    }));

    const result = await executeVisitorErasureAcrossStores({
      targetKind,
      targetValue,
      sharedStore,
      dedicatedTargets,
    });

    if (result.dedicatedDatabasesFailed > 0) {
      console.error('[velox] visitor erasure failed on dedicated tenant DB(s):', result.failedTenantIds);
    }

    await logAudit({
      actorLabel: 'visitor-self-service',
      action: 'privacy.visitor_erasure',
      details: {
        target_kind: targetKind,
        removed_consents: result.removedConsents,
        anonymized_leads: result.anonymizedLeads,
        dedicated_databases_checked: result.dedicatedDatabasesChecked,
        dedicated_databases_failed: result.dedicatedDatabasesFailed,
      },
    });

    return NextResponse.json({
      ok: true,
      removedConsents: result.removedConsents,
      anonymizedLeads: result.anonymizedLeads,
      dedicatedDatabasesChecked: result.dedicatedDatabasesChecked,
      dedicatedDatabasesFailed: result.dedicatedDatabasesFailed,
      message:
        result.dedicatedDatabasesFailed > 0
          ? 'Shared records erased. Some dedicated workspaces could not be reached and were logged for completion.'
          : 'Ownership verified. Matching visitor consent and lead records have been anonymized/removed.',
    });
  }

  // Step 1: Request OTP / emailed verification link (never mutates visitor data).
  try {
    await enforceRateLimit('visitor-del-req', 5, 60_000);
  } catch (err) {
    if (err instanceof RateLimitError) return rateLimitResponse(err);
    throw err;
  }

  const email = parsed.data.email?.trim().toLowerCase() || '';
  const phoneRaw = parsed.data.phone?.trim() || '';

  if (email && phoneRaw) {
    return NextResponse.json(
      { ok: false, error: 'Verify one identifier at a time: submit either your email or your phone number.' },
      { status: 400 }
    );
  }

  if (!email && !phoneRaw) {
    return NextResponse.json({ ok: false, error: 'Provide the email or phone number you shared.' }, { status: 400 });
  }

  let targetKind: ErasureTargetKind;
  let targetValue: string;
  let deliveryChannel: 'email' | 'whatsapp';
  let deliveryTarget: string;

  if (email) {
    targetKind = 'email';
    targetValue = email;
    deliveryChannel = 'email';
    deliveryTarget = email;
  } else {
    const last10 = normalizePhoneLast10(phoneRaw);
    if (!last10) {
      return NextResponse.json({ ok: false, error: 'Enter a valid 10-digit phone number.' }, { status: 400 });
    }
    targetKind = 'phone';
    targetValue = last10;
    deliveryChannel = 'whatsapp';
    const digits = phoneRaw.replace(/[^\d]/g, '');
    deliveryTarget = digits.length === 10 ? `91${digits}` : digits;
  }

  const secrets = generateErasureChallengeSecrets();
  const { data: created, error: insertErr } = await admin
    .from('visitor_erasure_challenges')
    .insert({
      target_kind: targetKind,
      target_value: targetValue,
      delivery_channel: deliveryChannel,
      delivery_target: deliveryTarget,
      otp_hash: secrets.otpHash,
      token_hash: secrets.tokenHash,
      max_attempts: ERASURE_MAX_ATTEMPTS,
      expires_at: secrets.expiresAtIso,
    })
    .select('id')
    .single();

  if (insertErr || !created) {
    console.error('[velox] failed to create visitor erasure challenge:', insertErr?.message);
    return NextResponse.json({ ok: false, error: 'Could not start verification right now.' }, { status: 500 });
  }

  try {
    if (deliveryChannel === 'email') {
      const confirmUrl = `${VELOX_SITE_ORIGIN}/privacy/my-data?token=${encodeURIComponent(secrets.token)}`;
      await sendResendEmail({
        to: deliveryTarget,
        subject: 'Confirm your Velox Connect data deletion request',
        text: [
          'We received a request to anonymize/delete records matching this email on Velox Connect.',
          '',
          `Your 6-digit verification code: ${secrets.otp}`,
          '',
          'Or open this secure link to confirm deletion:',
          confirmUrl,
          '',
          'This code and link expire in 15 minutes and can only be used once.',
          'If you did not request this, you can safely ignore this email.',
        ].join('\n'),
      });
    } else {
      await sendWhatsAppTextMessage({
        toPhoneDigits: deliveryTarget,
        body: `Velox Connect data deletion OTP: ${secrets.otp}. It expires in 15 minutes. Ignore if you did not request this.`,
      });
    }
  } catch (err) {
    await admin.from('visitor_erasure_challenges').delete().eq('id', created.id);
    if (err instanceof IntegrationNotConfiguredError) {
      return NextResponse.json(
        {
          ok: false,
          notConfigured: true,
          error:
            deliveryChannel === 'email'
              ? 'Email verification is not configured yet. Please contact support to verify and erase your data.'
              : 'WhatsApp/SMS OTP is not configured yet. Please verify using your email address or contact support.',
        },
        { status: 503 }
      );
    }
    console.error('[velox] visitor erasure delivery failed:', err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, error: 'Could not send verification message. Please try again.' }, { status: 502 });
  }

  return NextResponse.json({
    ok: true,
    step: 'verify',
    challengeId: created.id,
    channel: deliveryChannel,
    message:
      deliveryChannel === 'email'
        ? 'We sent a 6-digit OTP and confirmation link to your email. Enter the code below or click the link to finish deletion.'
        : 'We sent a 6-digit OTP to your WhatsApp number. Enter it below to finish deletion.',
  });
}

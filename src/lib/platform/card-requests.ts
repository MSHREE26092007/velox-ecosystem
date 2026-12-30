import { createHash, randomBytes } from 'node:crypto';
import { readCardLinks } from '@/lib/card-links';
import { getControlPlaneAdmin, isPlatformAdmin, isSlugTaken } from '@/lib/platform/control-plane';
import { alertOwner } from '@/lib/platform/email-alerts';
import { DEFAULT_TENANT_REGION, getProvisioningBase } from '@/lib/platform/env';
import { dispatchWebhookEvent, logAudit } from '@/lib/platform/saas';
import { ActionError } from '@/lib/platform/session';
import { CARD_CODE_ALPHABET } from '@/lib/validators/velox';
import {
  cardRequestSchema,
  type CardRequestInput,
  type CardRequestRecord,
  type CardRequestStatus,
} from '@/lib/validators/card-request';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/platform/card-requests is server-only.');
}

const REQUEST_COLUMNS =
  'id, reference_code, status, full_name, business_name, job_title, phone, whatsapp_number, owner_email, contact_email, bio, location, industry, upi_id, website_url, catalog_pdf_url, linkedin_handle, instagram_handle, links, requested_slug, notes, source, tenant_id, reviewed_by, reviewed_at, review_note, created_at, updated_at';

const MAX_REQUESTS_PER_IP_PER_HOUR = 6;
const MAX_PENDING_PER_EMAIL = 3;

export function hashRequesterIp(rawIp: string): string {
  const salt = process.env.TENANT_SECRETS_KEY?.slice(0, 16) || 'velox-request-salt';
  return createHash('sha256').update(`${salt}:${rawIp.trim()}`).digest('hex').slice(0, 32);
}

function generateReferenceCode(): string {
  const bytes = randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += CARD_CODE_ALPHABET[bytes[i] % CARD_CODE_ALPHABET.length];
  }
  return `VLX-${suffix}`;
}

function mapRow(row: Record<string, unknown>): CardRequestRecord {
  return {
    ...(row as unknown as CardRequestRecord),
    links: readCardLinks(row.links),
  };
}

/** True when a slug is already owned by a tenant OR reserved by a pending customer request. */
export async function isRequestedSlugTaken(slug: string, exceptRequestId?: string): Promise<boolean> {
  const normalized = slug.trim().toLowerCase();
  if (await isSlugTaken(normalized)) return true;
  let query = getControlPlaneAdmin()
    .from('card_requests')
    .select('id')
    .eq('requested_slug', normalized)
    .eq('status', 'pending');
  if (exceptRequestId) query = query.neq('id', exceptRequestId);
  const { data, error } = await query.limit(1);
  if (error) throw new Error(`Could not check card request slug: ${error.message}`);
  return (data ?? []).length > 0;
}

export async function createPublicCardRequest(
  rawInput: unknown,
  meta: { ip: string; source?: string }
): Promise<{ ok: true; referenceCode: string; requestedSlug: string; status: 'pending' } | { ok: false; status: number; error: string }> {
  const parsed = cardRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? 'Please check the form fields and try again.',
    };
  }
  const input = parsed.data;

  // Honeypot triggered: pretend success quietly so bots do not learn to bypass it.
  if (input.company_fax && input.company_fax.trim().length > 0) {
    return {
      ok: true,
      referenceCode: generateReferenceCode(),
      requestedSlug: input.requested_slug,
      status: 'pending',
    };
  }

  const admin = getControlPlaneAdmin();
  const ipHash = hashRequesterIp(meta.ip || 'unknown');
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  // DB-backed rate limits survive serverless cold starts.
  const [{ count: ipCount, error: ipError }, { count: emailPendingCount, error: emailError }, { data: existingTenant }] =
    await Promise.all([
      admin
        .from('card_requests')
        .select('id', { count: 'exact', head: true })
        .eq('ip_hash', ipHash)
        .gte('created_at', oneHourAgo),
      admin
        .from('card_requests')
        .select('id', { count: 'exact', head: true })
        .eq('owner_email', input.owner_email)
        .eq('status', 'pending'),
      admin.from('tenants').select('id').ilike('owner_email', input.owner_email).limit(1).maybeSingle(),
    ]);

  if (ipError || emailError) {
    console.error('[velox] card request rate limit check failed:', ipError?.message || emailError?.message);
    return { ok: false, status: 503, error: 'Unable to submit right now. Please try again in a minute.' };
  }

  if ((ipCount ?? 0) >= MAX_REQUESTS_PER_IP_PER_HOUR) {
    return { ok: false, status: 429, error: 'Too many requests from this device. Please wait an hour and try again.' };
  }

  if (existingTenant) {
    return {
      ok: false,
      status: 409,
      error: 'A Velox card already exists for this email address. Contact the Velox Connect team to update it.',
    };
  }

  if ((emailPendingCount ?? 0) >= MAX_PENDING_PER_EMAIL) {
    return {
      ok: false,
      status: 429,
      error: 'You already have pending card requests under review. Please wait for founder approval or reach out on WhatsApp.',
    };
  }

  if (await isRequestedSlugTaken(input.requested_slug)) {
    return {
      ok: false,
      status: 409,
      error: `The card address /c/${input.requested_slug} is already taken. Please pick another one.`,
    };
  }

  const referenceCode = generateReferenceCode();
  const { error: insertError } = await admin.from('card_requests').insert({
    reference_code: referenceCode,
    status: 'pending',
    full_name: input.full_name,
    business_name: input.business_name || null,
    job_title: input.job_title || null,
    phone: input.phone,
    whatsapp_number: input.whatsapp_number || input.phone,
    owner_email: input.owner_email,
    contact_email: input.contact_email || input.owner_email,
    bio: input.bio || null,
    location: input.location || null,
    industry: input.industry || null,
    upi_id: input.upi_id || null,
    website_url: input.website_url || null,
    catalog_pdf_url: input.catalog_pdf_url || null,
    linkedin_handle: input.linkedin_handle || null,
    instagram_handle: input.instagram_handle || null,
    links: input.links,
    requested_slug: input.requested_slug,
    notes: input.notes || null,
    source: (meta.source || 'request-portal').slice(0, 40),
    ip_hash: ipHash,
  });

  if (insertError) {
    console.error('[velox] inserting card request failed:', insertError.message);
    return { ok: false, status: 500, error: 'Could not save your request. Please try again.' };
  }

  alertOwner({ title: `New card request from ${input.full_name}`, body: input.business_name, href: '/owner/requests' });
  await Promise.all([
    logAudit({
      actorLabel: input.owner_email,
      action: 'card_request.created',
      targetType: 'card_request',
      targetId: referenceCode,
      details: { requested_slug: input.requested_slug, source: meta.source || 'request-portal' },
    }),
    dispatchWebhookEvent('card_request.created', {
      reference_code: referenceCode,
      full_name: input.full_name,
      business_name: input.business_name || null,
      owner_email: input.owner_email,
      requested_slug: input.requested_slug,
    }).catch((err) => console.error('[velox] webhook dispatch failed:', err)),
  ]);

  return {
    ok: true,
    referenceCode,
    requestedSlug: input.requested_slug,
    status: 'pending',
  };
}

export async function listCardRequests(status?: CardRequestStatus, limit = 100): Promise<CardRequestRecord[]> {
  let query = getControlPlaneAdmin()
    .from('card_requests')
    .select(REQUEST_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load customer requests: ${error.message}`);
  return (data ?? []).map((row) => mapRow(row as Record<string, unknown>));
}

export async function countPendingCardRequests(): Promise<number> {
  const { count, error } = await getControlPlaneAdmin()
    .from('card_requests')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending');
  if (error) throw new Error(`Could not count pending customer requests: ${error.message}`);
  return count ?? 0;
}

export async function getCardRequestById(id: string): Promise<CardRequestRecord | null> {
  const { data, error } = await getControlPlaneAdmin()
    .from('card_requests')
    .select(REQUEST_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`Could not load customer request: ${error.message}`);
  return data ? mapRow(data as Record<string, unknown>) : null;
}

export async function updateCardRequest(id: string, input: CardRequestInput): Promise<CardRequestRecord> {
  const existing = await getCardRequestById(id);
  if (!existing) throw new ActionError('Customer request not found.');
  if (existing.status !== 'pending') throw new ActionError('Only pending requests can be edited.');
  if (input.requested_slug !== existing.requested_slug && (await isRequestedSlugTaken(input.requested_slug, id))) {
    throw new ActionError(`The card address /c/${input.requested_slug} is already taken.`);
  }
  const { data, error } = await getControlPlaneAdmin()
    .from('card_requests')
    .update({
      full_name: input.full_name,
      business_name: input.business_name || null,
      job_title: input.job_title || null,
      phone: input.phone,
      whatsapp_number: input.whatsapp_number || input.phone,
      owner_email: input.owner_email,
      contact_email: input.contact_email || input.owner_email,
      bio: input.bio || null,
      location: input.location || null,
      industry: input.industry || null,
      upi_id: input.upi_id || null,
      website_url: input.website_url || null,
      catalog_pdf_url: input.catalog_pdf_url || null,
      linkedin_handle: input.linkedin_handle || null,
      instagram_handle: input.instagram_handle || null,
      links: input.links,
      requested_slug: input.requested_slug,
      notes: input.notes || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select(REQUEST_COLUMNS)
    .single();
  if (error) throw new Error(`Could not update customer request: ${error.message}`);
  return mapRow(data as Record<string, unknown>);
}

async function resolveOrCreateAuthUser(email: string, fullName: string): Promise<string> {
  const admin = getControlPlaneAdmin();
  const normalized = email.trim().toLowerCase();
  const password = randomBytes(24).toString('base64url');
  const created = await admin.auth.admin.createUser({
    email: normalized,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (!created.error && created.data.user?.id) {
    return created.data.user.id;
  }

  // If the customer already has an Auth account (for example from a prior sign-in), locate it safely.
  const msg = created.error?.message?.toLowerCase() ?? '';
  if (!msg.includes('already') && !msg.includes('registered') && !msg.includes('exists')) {
    throw new Error(`Could not create customer account: ${created.error?.message ?? 'unknown error'}`);
  }

  for (let page = 1; page <= 10; page += 1) {
    const listed = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (listed.error) throw new Error(`Could not check existing account: ${listed.error.message}`);
    const match = listed.data.users.find((u) => u.email?.toLowerCase() === normalized);
    if (match) {
      if (await isPlatformAdmin(match.id)) {
        throw new ActionError('That email belongs to a Velox admin account. Use a different customer email.');
      }
      const { data: existingTenant } = await admin
        .from('tenants')
        .select('id')
        .eq('owner_user_id', match.id)
        .maybeSingle();
      if (existingTenant) {
        throw new ActionError('That email already has a Velox card workspace.');
      }
      return match.id;
    }
    if (listed.data.users.length < 200) break;
  }
  throw new ActionError('An account with this email already exists and could not be linked automatically.');
}

/** Founder approval: creates an active shared tenant + full profile with every submitted link, website & Drive catalog. */
export async function approveCardRequest(
  id: string,
  ownerUserId: string,
  reviewNote?: string
): Promise<{ tenantId: string; slug: string }> {
  const admin = getControlPlaneAdmin();
  const req = await getCardRequestById(id);
  if (!req) throw new ActionError('Customer request not found.');
  if (req.status === 'approved' && req.tenant_id) {
    return { tenantId: req.tenant_id, slug: req.requested_slug };
  }
  if (req.status !== 'pending') {
    throw new ActionError('This request has already been rejected.');
  }
  if (await isSlugTaken(req.requested_slug)) {
    throw new ActionError(`The card address /c/${req.requested_slug} is already taken. Change it before approving.`);
  }

  const userId = await resolveOrCreateAuthUser(req.owner_email, req.full_name);
  const now = new Date().toISOString();
  const region = getProvisioningBase()?.region ?? DEFAULT_TENANT_REGION;

  const { data: tenant, error: tenantError } = await admin
    .from('tenants')
    .insert({
      owner_user_id: userId,
      owner_email: req.owner_email,
      slug: req.requested_slug,
      full_name: req.full_name,
      business_name: req.business_name,
      job_title: req.job_title,
      phone: req.phone,
      project_region: region,
      database_mode: 'shared',
      database_owner: 'velox',
      schema_version: 'shared',
      provisioning_state: 'active',
      activated_at: now,
    })
    .select('id, slug')
    .single();

  if (tenantError || !tenant) {
    throw new Error(`Could not activate card workspace: ${tenantError?.message ?? 'unknown error'}`);
  }

  const { error: profileError } = await admin.from('profiles').upsert(
    {
      id: userId,
      tenant_id: tenant.id,
      slug: req.requested_slug,
      full_name: req.full_name,
      business_name: req.business_name,
      job_title: req.job_title,
      phone: req.phone,
      whatsapp_number: req.whatsapp_number || req.phone,
      email: req.contact_email || req.owner_email,
      bio: req.bio,
      location: req.location,
      industry: req.industry,
      upi_id: req.upi_id,
      website_url: req.website_url,
      catalog_pdf_url: req.catalog_pdf_url,
      linkedin_handle: req.linkedin_handle,
      instagram_handle: req.instagram_handle,
      links: req.links,
    },
    { onConflict: 'id' }
  );

  if (profileError) {
    // Roll back the tenant row so approval can be retried cleanly without leaving an empty active tenant.
    await admin.from('tenants').delete().eq('id', tenant.id);
    throw new Error(`Could not create card profile: ${profileError.message}`);
  }

  await admin
    .from('card_requests')
    .update({
      status: 'approved',
      tenant_id: tenant.id,
      reviewed_by: ownerUserId,
      reviewed_at: now,
      review_note: reviewNote?.trim().slice(0, 500) || null,
      updated_at: now,
    })
    .eq('id', id);

  await Promise.all([
    logAudit({
      actorUserId: ownerUserId,
      action: 'card_request.approved',
      targetType: 'tenant',
      targetId: tenant.id as string,
      details: { reference_code: req.reference_code, slug: tenant.slug },
    }),
    dispatchWebhookEvent('card_request.approved', {
      reference_code: req.reference_code,
      tenant_id: tenant.id,
      slug: tenant.slug,
      owner_email: req.owner_email,
    }).catch((err) => console.error('[velox] webhook dispatch failed:', err)),
  ]);

  return { tenantId: tenant.id as string, slug: tenant.slug as string };
}

export async function rejectCardRequest(id: string, ownerUserId: string, reviewNote?: string): Promise<void> {
  const admin = getControlPlaneAdmin();
  const req = await getCardRequestById(id);
  if (!req) throw new ActionError('Customer request not found.');
  if (req.status !== 'pending') throw new ActionError('Only pending requests can be rejected.');
  const now = new Date().toISOString();
  const { error } = await admin
    .from('card_requests')
    .update({
      status: 'rejected',
      reviewed_by: ownerUserId,
      reviewed_at: now,
      review_note: reviewNote?.trim().slice(0, 500) || null,
      updated_at: now,
    })
    .eq('id', id);
  if (error) throw new Error(`Could not reject customer request: ${error.message}`);
}

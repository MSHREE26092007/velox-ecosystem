import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { notifyTenant } from '@/lib/platform/experience';
import {
  getOrCreateConversation,
  listConversationsForTenant,
  loadConversationMessages,
} from '@/lib/platform/messages';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { ActionError, getMyTenant, getSessionUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';

const sendSchema = z.object({
  conversationId: z.string().uuid().optional(),
  targetTenantId: z.string().uuid().optional(),
  targetSlug: z.string().trim().min(1).max(80).optional(),
  body: z.string().trim().min(1, 'Write a message first.').max(2000),
  attachmentType: z.enum(['none', 'card', 'location', 'catalog']).optional().default('none'),
  attachmentUrl: z
    .string()
    .trim()
    .refine(
      (u) => !u || u.startsWith('/') || u.startsWith('https://'),
      'Attachment URL must be https:// or a relative link.',
    )
    .optional()
    .or(z.literal('')),
  attachmentLabel: z.string().trim().max(100).optional().or(z.literal('')),
});

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
  const tenant = await getMyTenant();
  if (!tenant || tenant.provisioning_state !== 'active') {
    return NextResponse.json({ ok: false, error: 'Active workspace required.' }, { status: 403 });
  }

  const url = new URL(req.url);
  const conversationId = url.searchParams.get('conversationId');
  if (conversationId) {
    if (!z.string().uuid().safeParse(conversationId).success) {
      return NextResponse.json({ ok: false, error: 'Invalid conversation ID.' }, { status: 400 });
    }
    const messages = await loadConversationMessages(conversationId, tenant.id);
    if (!messages) {
      return NextResponse.json({ ok: false, error: 'Conversation not found.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, messages });
  }

  const conversations = await listConversationsForTenant(tenant.id);
  const totalUnread = conversations.reduce((s, c) => s + c.unreadCount, 0);
  return NextResponse.json({ ok: true, totalUnread, conversations });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
  const tenant = await getMyTenant();
  if (!tenant || tenant.provisioning_state !== 'active') {
    return NextResponse.json({ ok: false, error: 'Active workspace required.' }, { status: 403 });
  }

  try {
    await enforceRateLimit('dm-send', 40, 60_000);
  } catch (err) {
    if (err instanceof ActionError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 429 });
    }
    throw err;
  }

  const parsed = sendSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid message.' },
      { status: 400 },
    );
  }

  const admin = getControlPlaneAdmin();
  let convId = parsed.data.conversationId ?? null;
  let recipientTenantId: string | null = null;

  if (convId) {
    const { data: conv } = await admin
      .from('network_conversations')
      .select('id, participant_a, participant_b')
      .eq('id', convId)
      .maybeSingle();
    if (!conv || (conv.participant_a !== tenant.id && conv.participant_b !== tenant.id)) {
      return NextResponse.json({ ok: false, error: 'Conversation not found.' }, { status: 404 });
    }
    recipientTenantId = conv.participant_a === tenant.id ? String(conv.participant_b) : String(conv.participant_a);
  } else {
    if (parsed.data.targetTenantId) {
      recipientTenantId = parsed.data.targetTenantId;
    } else if (parsed.data.targetSlug) {
      const { data: t } = await admin
        .from('tenants')
        .select('id')
        .eq('slug', parsed.data.targetSlug.toLowerCase())
        .maybeSingle();
      recipientTenantId = t ? String(t.id) : null;
    }
    if (!recipientTenantId || recipientTenantId === tenant.id) {
      return NextResponse.json({ ok: false, error: 'Choose another member to message.' }, { status: 400 });
    }
    convId = await getOrCreateConversation(tenant.id, recipientTenantId);
  }

  if (!convId || !recipientTenantId) {
    return NextResponse.json({ ok: false, error: 'Could not open conversation.' }, { status: 500 });
  }

  const { data: msg, error } = await admin
    .from('network_messages')
    .insert({
      conversation_id: convId,
      sender_tenant_id: tenant.id,
      body: parsed.data.body,
      attachment_type: parsed.data.attachmentType,
      attachment_url: parsed.data.attachmentUrl || null,
      attachment_label: parsed.data.attachmentLabel || null,
      is_read: false,
    })
    .select('id, conversation_id, sender_tenant_id, body, attachment_type, attachment_url, attachment_label, is_read, created_at')
    .single();

  if (error || !msg) {
    return NextResponse.json({ ok: false, error: 'Could not send message.' }, { status: 500 });
  }

  await admin
    .from('network_conversations')
    .update({ last_message_at: new Date().toISOString() })
    .eq('id', convId);

  await notifyTenant({
    tenantId: recipientTenantId,
    kind: 'dm',
    title: `New message from ${tenant.full_name}`,
    body: parsed.data.body.slice(0, 140),
    href: `/network/messages?c=${convId}`,
  });

  return NextResponse.json({
    ok: true,
    conversationId: convId,
    message: {
      id: String(msg.id),
      conversationId: String(msg.conversation_id),
      senderTenantId: String(msg.sender_tenant_id),
      body: String(msg.body),
      attachmentType: String(msg.attachment_type ?? 'none'),
      attachmentUrl: msg.attachment_url ? String(msg.attachment_url) : null,
      attachmentLabel: msg.attachment_label ? String(msg.attachment_label) : null,
      isRead: Boolean(msg.is_read),
      createdAt: String(msg.created_at),
    },
  });
}

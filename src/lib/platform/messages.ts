import { canonicalConversationPair } from '@/lib/location/geo';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { loadNetworkMemberProfiles, type NetworkMemberSummary } from '@/lib/platform/network';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/platform/messages is server-only.');
}

export interface DmMessageItem {
  id: string;
  conversationId: string;
  senderTenantId: string;
  body: string;
  attachmentType: 'none' | 'card' | 'location' | 'catalog';
  attachmentUrl: string | null;
  attachmentLabel: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface DmConversationSummary {
  id: string;
  peer: NetworkMemberSummary;
  lastMessageAt: string;
  lastMessagePreview: string | null;
  unreadCount: number;
}

export async function getOrCreateConversation(tenantA: string, tenantB: string): Promise<string | null> {
  const pair = canonicalConversationPair(tenantA, tenantB);
  if (!pair) return null;
  const [a, b] = pair;
  const admin = getControlPlaneAdmin();

  const { data: existing } = await admin
    .from('network_conversations')
    .select('id')
    .eq('participant_a', a)
    .eq('participant_b', b)
    .maybeSingle();
  if (existing) return String(existing.id);

  const { data: inserted, error } = await admin
    .from('network_conversations')
    .insert({ participant_a: a, participant_b: b })
    .select('id')
    .single();
  if (error) {
    // Handle concurrent creation race cleanly
    const { data: retry } = await admin
      .from('network_conversations')
      .select('id')
      .eq('participant_a', a)
      .eq('participant_b', b)
      .maybeSingle();
    return retry ? String(retry.id) : null;
  }
  return inserted ? String(inserted.id) : null;
}

export async function listConversationsForTenant(tenantId: string): Promise<DmConversationSummary[]> {
  const admin = getControlPlaneAdmin();
  const { data: convs } = await admin
    .from('network_conversations')
    .select('id, participant_a, participant_b, last_message_at')
    .or(`participant_a.eq.${tenantId},participant_b.eq.${tenantId}`)
    .order('last_message_at', { ascending: false })
    .limit(50);

  const rows = (convs ?? []) as Array<Record<string, unknown>>;
  if (rows.length === 0) return [];

  const convIds = rows.map((r) => String(r.id));
  const peerIds = rows.map((r) =>
    String(r.participant_a) === tenantId ? String(r.participant_b) : String(r.participant_a),
  );

  const [profiles, msgsRes] = await Promise.all([
    loadNetworkMemberProfiles(peerIds),
    admin
      .from('network_messages')
      .select('id, conversation_id, sender_tenant_id, body, is_read, created_at')
      .in('conversation_id', convIds)
      .order('created_at', { ascending: false })
      .limit(400),
  ]);

  const latestByConv = new Map<string, string>();
  const unreadByConv = new Map<string, number>();
  for (const m of (msgsRes.data ?? []) as Array<Record<string, unknown>>) {
    const cid = String(m.conversation_id);
    if (!latestByConv.has(cid)) {
      latestByConv.set(cid, String(m.body));
    }
    if (String(m.sender_tenant_id) !== tenantId && m.is_read === false) {
      unreadByConv.set(cid, (unreadByConv.get(cid) ?? 0) + 1);
    }
  }

  return rows.map((r, idx) => {
    const cid = String(r.id);
    const peerId = peerIds[idx];
    const peer: NetworkMemberSummary = profiles.get(peerId) ?? {
      tenantId: peerId,
      slug: '',
      fullName: 'Velox Member',
      businessName: null,
      jobTitle: null,
      industry: null,
      city: null,
      bio: null,
      avatarUrl: null,
    };
    return {
      id: cid,
      peer,
      lastMessageAt: String(r.last_message_at),
      lastMessagePreview: latestByConv.get(cid) ?? null,
      unreadCount: unreadByConv.get(cid) ?? 0,
    };
  });
}

export async function loadConversationMessages(
  conversationId: string,
  viewerTenantId: string,
): Promise<DmMessageItem[] | null> {
  const admin = getControlPlaneAdmin();
  const { data: conv } = await admin
    .from('network_conversations')
    .select('id, participant_a, participant_b')
    .eq('id', conversationId)
    .maybeSingle();
  if (!conv) return null;
  if (conv.participant_a !== viewerTenantId && conv.participant_b !== viewerTenantId) {
    return null;
  }

  const [{ data: msgs }] = await Promise.all([
    admin
      .from('network_messages')
      .select('id, conversation_id, sender_tenant_id, body, attachment_type, attachment_url, attachment_label, is_read, created_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .limit(150),
    admin
      .from('network_messages')
      .update({ is_read: true })
      .eq('conversation_id', conversationId)
      .neq('sender_tenant_id', viewerTenantId)
      .eq('is_read', false),
  ]);

  return ((msgs ?? []) as Array<Record<string, unknown>>).map((m) => ({
    id: String(m.id),
    conversationId: String(m.conversation_id),
    senderTenantId: String(m.sender_tenant_id),
    body: String(m.body),
    attachmentType: String(m.attachment_type ?? 'none') as DmMessageItem['attachmentType'],
    attachmentUrl: m.attachment_url ? String(m.attachment_url) : null,
    attachmentLabel: m.attachment_label ? String(m.attachment_label) : null,
    isRead: Boolean(m.is_read),
    createdAt: String(m.created_at),
  }));
}

export async function countUnreadDmMessages(tenantId: string): Promise<number> {
  try {
    const convs = await listConversationsForTenant(tenantId);
    return convs.reduce((sum, c) => sum + c.unreadCount, 0);
  } catch {
    return 0;
  }
}

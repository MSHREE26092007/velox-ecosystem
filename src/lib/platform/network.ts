import { isLocationActive, type NetworkPostType } from '@/lib/location/geo';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/platform/network is server-only.');
}

export interface LocationShareRow {
  id: string;
  token: string;
  target_tenant_id: string | null;
  sender_tenant_id: string | null;
  sender_name: string;
  sender_phone: string | null;
  sender_email: string | null;
  label: string;
  note: string | null;
  lat: number;
  lng: number;
  accuracy_m: number | null;
  is_public_on_card: boolean;
  is_active: boolean;
  expires_at: string | null;
  is_live_stream: boolean;
  last_updated_at: string;
  updates_count: number;
  arrived: boolean;
  heading: number | null;
  speed_mps: number | null;
  created_at: string;
}

export interface NetworkMemberSummary {
  tenantId: string;
  slug: string;
  fullName: string;
  businessName: string | null;
  jobTitle: string | null;
  industry: string | null;
  city: string | null;
  bio: string | null;
  avatarUrl: string | null;
  isFollowing?: boolean;
}

export interface NetworkCommentItem {
  id: string;
  postId: string;
  body: string;
  createdAt: string;
  author: NetworkMemberSummary;
}

export interface NetworkPostItem {
  id: string;
  tenantId: string;
  postType: NetworkPostType;
  body: string;
  mediaUrl: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  likesCount: number;
  commentsCount: number;
  createdAt: string;
  likedByMe: boolean;
  followingAuthor: boolean;
  author: NetworkMemberSummary;
  comments: NetworkCommentItem[];
}

export type NetworkFilter = 'all' | 'following' | NetworkPostType;

const LOCATION_COLS =
  'id, token, target_tenant_id, sender_tenant_id, sender_name, sender_phone, sender_email, label, note, lat, lng, accuracy_m, is_public_on_card, is_active, expires_at, is_live_stream, last_updated_at, updates_count, arrived, heading, speed_mps, created_at';

export async function loadLocationSharesForTenant(tenantId: string): Promise<{
  received: LocationShareRow[];
  sent: LocationShareRow[];
}> {
  const admin = getControlPlaneAdmin();
  const [receivedRes, sentRes] = await Promise.all([
    admin
      .from('location_shares')
      .select(LOCATION_COLS)
      .eq('target_tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(50),
    admin
      .from('location_shares')
      .select(LOCATION_COLS)
      .eq('sender_tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  return {
    received: (receivedRes.data ?? []) as LocationShareRow[],
    sent: (sentRes.data ?? []) as LocationShareRow[],
  };
}

export async function loadPublicOwnerLocation(tenantId: string): Promise<LocationShareRow | null> {
  try {
    const admin = getControlPlaneAdmin();
    const { data } = await admin
      .from('location_shares')
      .select(LOCATION_COLS)
      .eq('sender_tenant_id', tenantId)
      .eq('is_public_on_card', true)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(5);
    const rows = (data ?? []) as LocationShareRow[];
    return rows.find((r) => isLocationActive(r)) ?? null;
  } catch (err) {
    console.error('[velox] loadPublicOwnerLocation failed:', err);
    return null;
  }
}

export async function loadLocationShareByToken(token: string): Promise<{
  share: LocationShareRow;
  target: { slug: string; fullName: string; businessName: string | null } | null;
} | null> {
  const clean = token.trim();
  if (!clean || clean.length > 64) return null;
  const admin = getControlPlaneAdmin();
  const { data } = await admin
    .from('location_shares')
    .select(LOCATION_COLS)
    .eq('token', clean)
    .maybeSingle();
  if (!data) return null;
  const share = data as LocationShareRow;

  let target: { slug: string; fullName: string; businessName: string | null } | null = null;
  if (share.target_tenant_id) {
    const { data: tData } = await admin
      .from('tenants')
      .select('slug, full_name, business_name')
      .eq('id', share.target_tenant_id)
      .maybeSingle();
    if (tData) {
      target = {
        slug: String(tData.slug),
        fullName: String(tData.full_name),
        businessName: tData.business_name ? String(tData.business_name) : null,
      };
    }
  }
  return { share, target };
}

export async function loadNetworkMemberProfiles(
  tenantIds: string[],
): Promise<Map<string, NetworkMemberSummary>> {
  const unique = Array.from(new Set(tenantIds.filter(Boolean)));
  const map = new Map<string, NetworkMemberSummary>();
  if (unique.length === 0) return map;

  const admin = getControlPlaneAdmin();
  const [tenantsRes, dirRes] = await Promise.all([
    admin
      .from('tenants')
      .select('id, slug, full_name, business_name, job_title')
      .in('id', unique),
    admin
      .from('directory_listings')
      .select('tenant_id, slug, full_name, business_name, job_title, industry, city, bio, avatar_url')
      .in('tenant_id', unique),
  ]);

  const dirByTenant = new Map<string, Record<string, unknown>>();
  for (const row of (dirRes.data ?? []) as Array<Record<string, unknown>>) {
    dirByTenant.set(String(row.tenant_id), row);
  }

  for (const t of (tenantsRes.data ?? []) as Array<Record<string, unknown>>) {
    const id = String(t.id);
    const d = dirByTenant.get(id);
    map.set(id, {
      tenantId: id,
      slug: String(d?.slug ?? t.slug ?? ''),
      fullName: String(d?.full_name ?? t.full_name ?? 'Velox Member'),
      businessName: (d?.business_name ?? t.business_name ?? null) as string | null,
      jobTitle: (d?.job_title ?? t.job_title ?? null) as string | null,
      industry: (d?.industry ?? null) as string | null,
      city: (d?.city ?? null) as string | null,
      bio: (d?.bio ?? null) as string | null,
      avatarUrl: (d?.avatar_url ?? null) as string | null,
    });
  }
  return map;
}

export async function loadNetworkStats(tenantId: string): Promise<{
  postsCount: number;
  followersCount: number;
  followingCount: number;
}> {
  const admin = getControlPlaneAdmin();
  const [postsRes, followersRes, followingRes] = await Promise.all([
    admin
      .from('network_posts')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)
      .eq('is_hidden', false),
    admin
      .from('network_follows')
      .select('follower_tenant_id', { count: 'exact', head: true })
      .eq('following_tenant_id', tenantId),
    admin
      .from('network_follows')
      .select('following_tenant_id', { count: 'exact', head: true })
      .eq('follower_tenant_id', tenantId),
  ]);
  return {
    postsCount: postsRes.count ?? 0,
    followersCount: followersRes.count ?? 0,
    followingCount: followingRes.count ?? 0,
  };
}

export async function loadNetworkFeed(params: {
  viewerTenantId?: string | null;
  filter?: NetworkFilter;
  authorSlug?: string | null;
  limit?: number;
}): Promise<NetworkPostItem[]> {
  const admin = getControlPlaneAdmin();
  const filter = params.filter ?? 'all';
  const limit = Math.min(Math.max(params.limit ?? 30, 1), 60);

  let followingIds: string[] = [];
  if (params.viewerTenantId) {
    const { data: fRows } = await admin
      .from('network_follows')
      .select('following_tenant_id')
      .eq('follower_tenant_id', params.viewerTenantId);
    followingIds = (fRows ?? []).map((r) => String(r.following_tenant_id));
  }
  const followingSet = new Set(followingIds);

  if (filter === 'following' && followingIds.length === 0) {
    return [];
  }

  let query = admin
    .from('network_posts')
    .select('id, tenant_id, post_type, body, media_url, city, lat, lng, likes_count, comments_count, created_at')
    .eq('is_hidden', false)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (params.authorSlug) {
    const { data: t } = await admin
      .from('tenants')
      .select('id')
      .eq('slug', params.authorSlug.trim().toLowerCase())
      .maybeSingle();
    if (!t) return [];
    query = query.eq('tenant_id', String(t.id));
  } else if (filter === 'following') {
    query = query.in('tenant_id', followingIds);
  } else if (filter !== 'all') {
    query = query.eq('post_type', filter);
  }

  const { data: postRows, error } = await query;
  if (error || !postRows || postRows.length === 0) return [];

  const postIds = postRows.map((p) => String(p.id));
  const [commentsRes, likesRes] = await Promise.all([
    admin
      .from('network_comments')
      .select('id, post_id, tenant_id, body, created_at')
      .in('post_id', postIds)
      .order('created_at', { ascending: true })
      .limit(300),
    params.viewerTenantId
      ? admin
          .from('network_likes')
          .select('post_id')
          .eq('tenant_id', params.viewerTenantId)
          .in('post_id', postIds)
      : Promise.resolve({ data: [] as Array<{ post_id: string }> }),
  ]);

  const likedSet = new Set((likesRes.data ?? []).map((r) => String(r.post_id)));
  const commentRows = (commentsRes.data ?? []) as Array<Record<string, unknown>>;

  const memberIds = new Set<string>();
  for (const p of postRows) memberIds.add(String(p.tenant_id));
  for (const c of commentRows) memberIds.add(String(c.tenant_id));
  const members = await loadNetworkMemberProfiles(Array.from(memberIds));

  const fallbackMember = (tenantId: string): NetworkMemberSummary => ({
    tenantId,
    slug: '',
    fullName: 'Velox Member',
    businessName: null,
    jobTitle: null,
    industry: null,
    city: null,
    bio: null,
    avatarUrl: null,
  });

  const commentsByPost = new Map<string, NetworkCommentItem[]>();
  for (const c of commentRows) {
    const pid = String(c.post_id);
    const tid = String(c.tenant_id);
    const list = commentsByPost.get(pid) ?? [];
    list.push({
      id: String(c.id),
      postId: pid,
      body: String(c.body),
      createdAt: String(c.created_at),
      author: members.get(tid) ?? fallbackMember(tid),
    });
    commentsByPost.set(pid, list);
  }

  return postRows.map((p) => {
    const tid = String(p.tenant_id);
    const pid = String(p.id);
    return {
      id: pid,
      tenantId: tid,
      postType: String(p.post_type) as NetworkPostType,
      body: String(p.body),
      mediaUrl: p.media_url ? String(p.media_url) : null,
      city: p.city ? String(p.city) : null,
      lat: typeof p.lat === 'number' ? p.lat : null,
      lng: typeof p.lng === 'number' ? p.lng : null,
      likesCount: Number(p.likes_count ?? 0),
      commentsCount: Number(p.comments_count ?? 0),
      createdAt: String(p.created_at),
      likedByMe: likedSet.has(pid),
      followingAuthor: followingSet.has(tid),
      author: members.get(tid) ?? fallbackMember(tid),
      comments: commentsByPost.get(pid) ?? [],
    };
  });
}

export async function loadSuggestedMembers(
  viewerTenantId?: string | null,
  limit = 8,
): Promise<NetworkMemberSummary[]> {
  const admin = getControlPlaneAdmin();
  const [dirRes, tenantsRes, followsRes] = await Promise.all([
    admin
      .from('directory_listings')
      .select('tenant_id, slug, full_name, business_name, job_title, industry, city, bio, avatar_url')
      .eq('is_listed', true)
      .order('updated_at', { ascending: false })
      .limit(20),
    admin
      .from('tenants')
      .select('id, slug, full_name, business_name, job_title')
      .eq('provisioning_state', 'active')
      .order('created_at', { ascending: false })
      .limit(20),
    viewerTenantId
      ? admin
          .from('network_follows')
          .select('following_tenant_id')
          .eq('follower_tenant_id', viewerTenantId)
      : Promise.resolve({ data: [] as Array<{ following_tenant_id: string }> }),
  ]);

  const followingSet = new Set((followsRes.data ?? []).map((r) => String(r.following_tenant_id)));
  const seen = new Set<string>();
  const results: NetworkMemberSummary[] = [];

  for (const d of (dirRes.data ?? []) as Array<Record<string, unknown>>) {
    const tid = String(d.tenant_id);
    if (tid === viewerTenantId || seen.has(tid)) continue;
    seen.add(tid);
    results.push({
      tenantId: tid,
      slug: String(d.slug),
      fullName: String(d.full_name),
      businessName: d.business_name ? String(d.business_name) : null,
      jobTitle: d.job_title ? String(d.job_title) : null,
      industry: d.industry ? String(d.industry) : null,
      city: d.city ? String(d.city) : null,
      bio: d.bio ? String(d.bio) : null,
      avatarUrl: d.avatar_url ? String(d.avatar_url) : null,
      isFollowing: followingSet.has(tid),
    });
  }

  for (const t of (tenantsRes.data ?? []) as Array<Record<string, unknown>>) {
    if (results.length >= limit) break;
    const tid = String(t.id);
    if (tid === viewerTenantId || seen.has(tid)) continue;
    seen.add(tid);
    results.push({
      tenantId: tid,
      slug: String(t.slug),
      fullName: String(t.full_name),
      businessName: t.business_name ? String(t.business_name) : null,
      jobTitle: t.job_title ? String(t.job_title) : null,
      industry: null,
      city: null,
      bio: null,
      avatarUrl: null,
      isFollowing: followingSet.has(tid),
    });
  }

  return results.slice(0, limit);
}

'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { isValidCoords, NETWORK_POST_TYPES, roundCoord } from '@/lib/location/geo';
import { runAction } from '@/lib/platform/action-result';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { awardXp, notifyTenant } from '@/lib/platform/experience';
import { loadNetworkMemberProfiles, type NetworkCommentItem } from '@/lib/platform/network';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { ActionError, requireActiveTenant } from '@/lib/platform/session';
import type { ActionResult } from '@/types/platform';

const postSchema = z.object({
  postType: z.enum(NETWORK_POST_TYPES).default('update'),
  body: z.string().trim().min(2, 'Write at least a short update.').max(2000),
  mediaUrl: z
    .string()
    .trim()
    .url('Enter a valid https:// link or image URL.')
    .refine((u) => u.startsWith('https://'), 'Only https:// URLs are allowed.')
    .optional()
    .or(z.literal('')),
  city: z.string().trim().max(80).optional().or(z.literal('')),
  lat: z.number().finite().min(-90).max(90).optional().nullable(),
  lng: z.number().finite().min(-180).max(180).optional().nullable(),
});

const uuidSchema = z.string().uuid();

const commentSchema = z.object({
  postId: z.string().uuid(),
  body: z.string().trim().min(1, 'Write a comment first.').max(600),
});

export async function createNetworkPostAction(input: {
  postType: string;
  body: string;
  mediaUrl?: string;
  city?: string;
  lat?: number | null;
  lng?: number | null;
}): Promise<ActionResult<{ id: string }>> {
  return runAction('create-network-post', async () => {
    const { tenant } = await requireActiveTenant('/network');
    await enforceRateLimit('network-post', 12, 60_000);
    const parsed = postSchema.parse(input);

    const hasLat = typeof parsed.lat === 'number';
    const hasLng = typeof parsed.lng === 'number';
    if (hasLat !== hasLng || (hasLat && hasLng && !isValidCoords(parsed.lat, parsed.lng))) {
      throw new ActionError('Provide valid latitude and longitude together.');
    }

    const admin = getControlPlaneAdmin();
    const { data, error } = await admin
      .from('network_posts')
      .insert({
        tenant_id: tenant.id,
        post_type: parsed.postType,
        body: parsed.body,
        media_url: parsed.mediaUrl || null,
        city: parsed.city || null,
        lat: hasLat && parsed.lat != null ? roundCoord(parsed.lat) : null,
        lng: hasLng && parsed.lng != null ? roundCoord(parsed.lng) : null,
      })
      .select('id')
      .single();

    if (error || !data) {
      throw new ActionError('Could not publish your post.');
    }

    await awardXp(tenant.id, 15, 'network_post').catch(() => undefined);
    revalidatePath('/network');
    return { id: String(data.id) };
  });
}

export async function deleteNetworkPostAction(postId: string): Promise<ActionResult<true>> {
  return runAction('delete-network-post', async () => {
    const { tenant } = await requireActiveTenant('/network');
    const id = uuidSchema.parse(postId);
    const admin = getControlPlaneAdmin();
    const { error } = await admin
      .from('network_posts')
      .delete()
      .eq('id', id)
      .eq('tenant_id', tenant.id);
    if (error) throw new ActionError('Could not delete post.');
    revalidatePath('/network');
    return true as const;
  });
}

export async function togglePostLikeAction(
  postId: string,
): Promise<ActionResult<{ liked: boolean; likesCount: number }>> {
  return runAction('toggle-post-like', async () => {
    const { tenant } = await requireActiveTenant('/network');
    const id = uuidSchema.parse(postId);
    const admin = getControlPlaneAdmin();

    const { data: existing } = await admin
      .from('network_likes')
      .select('post_id')
      .eq('post_id', id)
      .eq('tenant_id', tenant.id)
      .maybeSingle();

    let liked = false;
    if (existing) {
      await admin
        .from('network_likes')
        .delete()
        .eq('post_id', id)
        .eq('tenant_id', tenant.id);
      liked = false;
    } else {
      const { error } = await admin
        .from('network_likes')
        .insert({ post_id: id, tenant_id: tenant.id });
      if (error) throw new ActionError('Could not like post.');
      liked = true;
    }

    const { count } = await admin
      .from('network_likes')
      .select('post_id', { count: 'exact', head: true })
      .eq('post_id', id);
    const likesCount = count ?? 0;
    await admin.from('network_posts').update({ likes_count: likesCount }).eq('id', id);

    if (liked) {
      const { data: post } = await admin
        .from('network_posts')
        .select('tenant_id')
        .eq('id', id)
        .maybeSingle();
      if (post && post.tenant_id !== tenant.id) {
        await notifyTenant({
          tenantId: String(post.tenant_id),
          kind: 'network_like',
          title: `${tenant.full_name} liked your post`,
          href: '/network',
        });
      }
    }

    revalidatePath('/network');
    return { liked, likesCount };
  });
}

export async function addPostCommentAction(input: {
  postId: string;
  body: string;
}): Promise<ActionResult<{ comment: NetworkCommentItem; commentsCount: number }>> {
  return runAction('add-post-comment', async () => {
    const { tenant } = await requireActiveTenant('/network');
    await enforceRateLimit('network-comment', 25, 60_000);
    const parsed = commentSchema.parse(input);
    const admin = getControlPlaneAdmin();

    const { data: post } = await admin
      .from('network_posts')
      .select('id, tenant_id')
      .eq('id', parsed.postId)
      .maybeSingle();
    if (!post) throw new ActionError('Post not found.');

    const { data: inserted, error } = await admin
      .from('network_comments')
      .insert({
        post_id: parsed.postId,
        tenant_id: tenant.id,
        body: parsed.body,
      })
      .select('id, post_id, body, created_at')
      .single();
    if (error || !inserted) throw new ActionError('Could not add comment.');

    const { count } = await admin
      .from('network_comments')
      .select('id', { count: 'exact', head: true })
      .eq('post_id', parsed.postId);
    const commentsCount = count ?? 1;
    await admin.from('network_posts').update({ comments_count: commentsCount }).eq('id', parsed.postId);

    if (post.tenant_id !== tenant.id) {
      await notifyTenant({
        tenantId: String(post.tenant_id),
        kind: 'network_comment',
        title: `${tenant.full_name} commented on your post`,
        body: parsed.body.slice(0, 140),
        href: '/network',
      });
    }

    const profiles = await loadNetworkMemberProfiles([tenant.id]);
    const author = profiles.get(tenant.id) ?? {
      tenantId: tenant.id,
      slug: tenant.slug,
      fullName: tenant.full_name,
      businessName: tenant.business_name ?? null,
      jobTitle: tenant.job_title ?? null,
      industry: null,
      city: null,
      bio: null,
      avatarUrl: null,
    };

    revalidatePath('/network');
    return {
      commentsCount,
      comment: {
        id: String(inserted.id),
        postId: String(inserted.post_id),
        body: String(inserted.body),
        createdAt: String(inserted.created_at),
        author,
      },
    };
  });
}

export async function toggleFollowMemberAction(
  targetTenantId: string,
): Promise<ActionResult<{ following: boolean }>> {
  return runAction('toggle-follow-member', async () => {
    const { tenant } = await requireActiveTenant('/network');
    const targetId = uuidSchema.parse(targetTenantId);
    if (targetId === tenant.id) throw new ActionError('You cannot follow yourself.');

    const admin = getControlPlaneAdmin();
    const { data: existing } = await admin
      .from('network_follows')
      .select('following_tenant_id')
      .eq('follower_tenant_id', tenant.id)
      .eq('following_tenant_id', targetId)
      .maybeSingle();

    let following = false;
    if (existing) {
      await admin
        .from('network_follows')
        .delete()
        .eq('follower_tenant_id', tenant.id)
        .eq('following_tenant_id', targetId);
      following = false;
    } else {
      const { error } = await admin
        .from('network_follows')
        .insert({ follower_tenant_id: tenant.id, following_tenant_id: targetId });
      if (error) throw new ActionError('Could not follow member.');
      following = true;
      await notifyTenant({
        tenantId: targetId,
        kind: 'network_follow',
        title: `${tenant.full_name} started following you`,
        href: '/network',
      });
    }

    revalidatePath('/network');
    return { following };
  });
}

export async function stopLocationShareAction(shareId: string): Promise<ActionResult<true>> {
  return runAction('stop-location-share', async () => {
    const { tenant } = await requireActiveTenant('/dashboard?tab=locations');
    const id = uuidSchema.parse(shareId);
    const admin = getControlPlaneAdmin();

    const { data: existing } = await admin
      .from('location_shares')
      .select('id, sender_tenant_id, target_tenant_id')
      .eq('id', id)
      .maybeSingle();
    if (!existing) throw new ActionError('Location share not found.');
    if (existing.sender_tenant_id !== tenant.id && existing.target_tenant_id !== tenant.id) {
      throw new ActionError('Not allowed to stop this location share.');
    }

    const { error } = await admin
      .from('location_shares')
      .update({ is_active: false })
      .eq('id', id);
    if (error) throw new ActionError('Could not stop location share.');

    revalidatePath('/dashboard');
    revalidatePath(`/c/${tenant.slug}`);
    return true as const;
  });
}

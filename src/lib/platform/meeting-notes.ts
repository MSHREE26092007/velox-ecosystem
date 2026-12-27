import { getControlPlaneAdmin } from '@/lib/platform/control-plane';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/platform/meeting-notes is server-only.');
}

export interface MeetingNoteRecord {
  id: string;
  author_tenant_id: string;
  card_tenant_id: string | null;
  card_slug: string | null;
  contact_name: string;
  event_name: string | null;
  location_label: string | null;
  lat: number | null;
  lng: number | null;
  note_body: string;
  meeting_date: string | null;
  follow_up_date: string | null;
  follow_up_done: boolean;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

export const MEETING_NOTE_COLS =
  'id, author_tenant_id, card_tenant_id, card_slug, contact_name, event_name, location_label, lat, lng, note_body, meeting_date, follow_up_date, follow_up_done, is_pinned, created_at, updated_at';

export async function loadMeetingNotesForTenant(
  tenantId: string,
  options?: { cardSlug?: string; limit?: number },
): Promise<MeetingNoteRecord[]> {
  const admin = getControlPlaneAdmin();
  let query = admin
    .from('meeting_notes')
    .select(MEETING_NOTE_COLS)
    .eq('author_tenant_id', tenantId)
    .order('is_pinned', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(options?.limit ?? 150);

  if (options?.cardSlug) {
    query = query.eq('card_slug', options.cardSlug.trim().toLowerCase());
  }

  const { data, error } = await query;
  if (error) {
    console.error('[velox] loadMeetingNotesForTenant failed:', error);
    return [];
  }
  return (data ?? []) as MeetingNoteRecord[];
}

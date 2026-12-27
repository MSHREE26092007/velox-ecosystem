-- Velox Connect — Auto-Saving Private Meeting & Event Notes (Supabase-backed)
-- Strictly private per author_tenant_id, RLS-locked (service_role only). Zero breaking changes.

CREATE TABLE IF NOT EXISTS public.meeting_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  card_tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  card_slug text,
  contact_name text NOT NULL DEFAULT 'General Meeting' CHECK (char_length(contact_name) BETWEEN 1 AND 120),
  event_name text,
  location_label text,
  lat double precision CHECK (lat IS NULL OR lat BETWEEN -90 AND 90),
  lng double precision CHECK (lng IS NULL OR lng BETWEEN -180 AND 180),
  note_body text NOT NULL DEFAULT '' CHECK (char_length(note_body) <= 8000),
  meeting_date date,
  follow_up_date date,
  follow_up_done boolean NOT NULL DEFAULT false,
  is_pinned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS meeting_notes_author_idx ON public.meeting_notes (author_tenant_id, is_pinned DESC, updated_at DESC);
CREATE INDEX IF NOT EXISTS meeting_notes_card_idx ON public.meeting_notes (author_tenant_id, card_slug, updated_at DESC);

ALTER TABLE public.meeting_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.meeting_notes FROM anon, authenticated;
GRANT ALL ON TABLE public.meeting_notes TO service_role;

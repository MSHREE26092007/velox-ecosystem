-- Velox Connect — Current Location Sharing & Mini LinkedIn (Velox Network Feed)
-- Additive, RLS-locked (service_role only). Zero breaking changes.

CREATE TABLE IF NOT EXISTS public.location_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  target_tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE,
  sender_tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  sender_name text NOT NULL CHECK (char_length(sender_name) BETWEEN 1 AND 120),
  sender_phone text,
  sender_email text,
  label text NOT NULL DEFAULT 'Current Location' CHECK (char_length(label) BETWEEN 1 AND 100),
  note text,
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  accuracy_m double precision,
  is_public_on_card boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS location_shares_target_idx ON public.location_shares (target_tenant_id, is_active, created_at DESC);
CREATE INDEX IF NOT EXISTS location_shares_sender_idx ON public.location_shares (sender_tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.network_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  post_type text NOT NULL DEFAULT 'update' CHECK (post_type IN ('update','milestone','hiring','looking_for','showcase','location_checkin')),
  body text NOT NULL CHECK (char_length(body) BETWEEN 2 AND 2000),
  media_url text,
  city text,
  lat double precision CHECK (lat IS NULL OR lat BETWEEN -90 AND 90),
  lng double precision CHECK (lng IS NULL OR lng BETWEEN -180 AND 180),
  likes_count integer NOT NULL DEFAULT 0,
  comments_count integer NOT NULL DEFAULT 0,
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS network_posts_feed_idx ON public.network_posts (is_hidden, created_at DESC);
CREATE INDEX IF NOT EXISTS network_posts_tenant_idx ON public.network_posts (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.network_likes (
  post_id uuid NOT NULL REFERENCES public.network_posts(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, tenant_id)
);

CREATE TABLE IF NOT EXISTS public.network_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.network_posts(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 600),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS network_comments_post_idx ON public.network_comments (post_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.network_follows (
  follower_tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  following_tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (follower_tenant_id <> following_tenant_id),
  PRIMARY KEY (follower_tenant_id, following_tenant_id)
);

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'location_shares',
    'network_posts',
    'network_likes',
    'network_comments',
    'network_follows'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', t);
  END LOOP;
END $$;

-- Velox Connect — Direct Messaging (Velox Network DMs) & Continuous Live Location Tracking
-- Additive, RLS-locked (service_role only). Zero breaking changes.

ALTER TABLE public.location_shares
  ADD COLUMN IF NOT EXISTS edit_token text,
  ADD COLUMN IF NOT EXISTS is_live_stream boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS last_updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updates_count integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS arrived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS heading double precision,
  ADD COLUMN IF NOT EXISTS speed_mps double precision;

CREATE TABLE IF NOT EXISTS public.network_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_a uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  participant_b uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (participant_a < participant_b),
  UNIQUE (participant_a, participant_b)
);
CREATE INDEX IF NOT EXISTS network_conv_a_idx ON public.network_conversations (participant_a, last_message_at DESC);
CREATE INDEX IF NOT EXISTS network_conv_b_idx ON public.network_conversations (participant_b, last_message_at DESC);

CREATE TABLE IF NOT EXISTS public.network_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.network_conversations(id) ON DELETE CASCADE,
  sender_tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  attachment_type text NOT NULL DEFAULT 'none' CHECK (attachment_type IN ('none','card','location','catalog')),
  attachment_url text,
  attachment_label text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS network_msg_conv_idx ON public.network_messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS network_msg_unread_idx ON public.network_messages (conversation_id, is_read, sender_tenant_id);

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['network_conversations', 'network_messages']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', t);
  END LOOP;
END $$;

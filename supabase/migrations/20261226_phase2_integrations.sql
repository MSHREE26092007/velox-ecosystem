-- Velox Connect Phase 2 SaaS Integrations & Growth Platform
-- Additive, RLS-locked (service_role only). Zero breaking changes.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS profile_template text NOT NULL DEFAULT 'founder',
  ADD COLUMN IF NOT EXISTS smart_rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS voice_greeting text;

CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  session_id text NOT NULL,
  channel text NOT NULL DEFAULT 'web' CHECK (channel IN ('web','voice','whatsapp','assistant')),
  role text NOT NULL CHECK (role IN ('user','assistant')),
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 4000),
  provider text,
  model text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_conversations_tenant_idx ON public.ai_conversations (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_conversations_session_idx ON public.ai_conversations (session_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.referral_codes (
  code text PRIMARY KEY,
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  commission_pct numeric(5,2) NOT NULL DEFAULT 10 CHECK (commission_pct BETWEEN 0 AND 50),
  total_clicks integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.referral_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  referred_name text,
  referred_email text,
  order_ref text,
  order_amount_inr numeric(12,2) NOT NULL DEFAULT 0,
  commission_inr numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','paid','rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS referral_events_referrer_idx ON public.referral_events (referrer_tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.loyalty_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  delta integer NOT NULL,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 200),
  ref_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS loyalty_ledger_tenant_idx ON public.loyalty_ledger (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.networking_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  city text,
  industry_focus text,
  starts_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.event_attendees (
  event_id uuid NOT NULL REFERENCES public.networking_events(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  goal text CHECK (goal IS NULL OR goal IN ('networking','buying','selling','hiring','investing','fundraising')),
  note text,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, tenant_id)
);

CREATE TABLE IF NOT EXISTS public.payment_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('razorpay','stripe')),
  external_order_id text NOT NULL UNIQUE,
  external_payment_id text,
  plan_id text REFERENCES public.saas_plans(id),
  amount_inr numeric(12,2) NOT NULL,
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created','paid','failed','refunded')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);
CREATE INDEX IF NOT EXISTS payment_orders_tenant_idx ON public.payment_orders (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.whatsapp_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  wa_message_id text,
  direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
  peer_phone text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'received',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_messages_peer_idx ON public.whatsapp_messages (peer_phone, created_at DESC);

CREATE TABLE IF NOT EXISTS public.follow_up_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  connection_id uuid REFERENCES public.connections(id) ON DELETE SET NULL,
  channel text NOT NULL CHECK (channel IN ('whatsapp','email')),
  recipient text NOT NULL,
  subject text,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  scheduled_for timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','cancelled')),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);
CREATE INDEX IF NOT EXISTS follow_up_queue_due_idx ON public.follow_up_queue (status, scheduled_for ASC);
CREATE INDEX IF NOT EXISTS follow_up_queue_tenant_idx ON public.follow_up_queue (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.external_lead_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('indiamart','ondc','webhook')),
  external_id text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, external_id)
);

CREATE TABLE IF NOT EXISTS public.discount_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  code text NOT NULL CHECK (char_length(code) BETWEEN 2 AND 32),
  label text NOT NULL CHECK (char_length(label) BETWEEN 2 AND 80),
  percent_off numeric(5,2) NOT NULL CHECK (percent_off > 0 AND percent_off <= 75),
  min_amount_inr numeric(12,2) NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'ai_conversations',
    'referral_codes',
    'referral_events',
    'loyalty_ledger',
    'networking_events',
    'event_attendees',
    'payment_orders',
    'whatsapp_messages',
    'follow_up_queue',
    'external_lead_imports',
    'discount_rules'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', t);
  END LOOP;
END $$;

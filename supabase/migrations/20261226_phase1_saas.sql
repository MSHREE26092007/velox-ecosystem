-- Velox Connect Phase 1 SaaS Foundation (additive, zero breaking changes)
-- Enables: card themes, field-level privacy, GST/MSME verification metadata, inventory,
-- smart revocable/expiring share links, CRM pipeline + relationship timeline,
-- appointment booking, GST quotations/invoices, consent & data deletion requests,
-- SaaS plans/subscriptions, hashed API keys, HMAC outbound webhooks, and audit logs.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS card_theme text NOT NULL DEFAULT 'emerald',
  ADD COLUMN IF NOT EXISTS locale text NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS gst_number text,
  ADD COLUMN IF NOT EXISTS msme_number text,
  ADD COLUMN IF NOT EXISTS verification_status text NOT NULL DEFAULT 'unverified',
  ADD COLUMN IF NOT EXISTS privacy_flags jsonb NOT NULL DEFAULT '{"show_phone":true,"show_email":true,"show_whatsapp":true,"show_upi":true,"show_location":true,"show_catalog":true,"show_links":true}'::jsonb;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS stock_qty integer,
  ADD COLUMN IF NOT EXISTS low_stock_threshold integer DEFAULT 5,
  ADD COLUMN IF NOT EXISTS hsn_code text;

CREATE TABLE IF NOT EXISTS public.smart_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 80),
  greeting text,
  passcode_hash text,
  privacy_flags jsonb NOT NULL DEFAULT '{"show_phone":true,"show_email":true,"show_whatsapp":true,"show_upi":false,"show_location":true,"show_catalog":true,"show_links":true}'::jsonb,
  expires_at timestamptz,
  max_views integer CHECK (max_views IS NULL OR max_views > 0),
  view_count integer NOT NULL DEFAULT 0,
  revoked_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS smart_links_tenant_idx ON public.smart_links (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.connection_pipeline (
  connection_id uuid PRIMARY KEY REFERENCES public.connections(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  stage text NOT NULL DEFAULT 'new' CHECK (stage IN ('new','contacted','qualified','proposal','won','lost')),
  deal_value numeric(12,2) NOT NULL DEFAULT 0,
  follow_up_at date,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.crm_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  connection_id uuid NOT NULL REFERENCES public.connections(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'note' CHECK (kind IN ('note','call','whatsapp','email','meeting','quote','stage')),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crm_activities_conn_idx ON public.crm_activities (connection_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.booking_settings (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  slot_minutes integer NOT NULL DEFAULT 30 CHECK (slot_minutes IN (15, 30, 45, 60)),
  start_hour integer NOT NULL DEFAULT 10 CHECK (start_hour BETWEEN 0 AND 22),
  end_hour integer NOT NULL DEFAULT 18 CHECK (end_hour BETWEEN 1 AND 23),
  weekdays integer[] NOT NULL DEFAULT ARRAY[1,2,3,4,5],
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  meeting_note text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  visitor_name text NOT NULL CHECK (char_length(visitor_name) BETWEEN 2 AND 120),
  visitor_email text,
  visitor_phone text NOT NULL CHECK (char_length(visitor_phone) BETWEEN 7 AND 30),
  topic text,
  scheduled_start timestamptz NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 30,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','completed','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS appointments_unique_active_slot ON public.appointments (tenant_id, scheduled_start) WHERE status <> 'cancelled';
CREATE INDEX IF NOT EXISTS appointments_tenant_idx ON public.appointments (tenant_id, scheduled_start DESC);

CREATE TABLE IF NOT EXISTS public.sales_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  doc_type text NOT NULL CHECK (doc_type IN ('quotation','invoice')),
  doc_number text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','paid','cancelled')),
  customer_name text NOT NULL,
  customer_phone text,
  customer_email text,
  customer_gstin text,
  place_of_supply text,
  inter_state boolean NOT NULL DEFAULT false,
  seller_gstin text,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  discount_total numeric(12,2) NOT NULL DEFAULT 0,
  taxable_total numeric(12,2) NOT NULL DEFAULT 0,
  cgst_total numeric(12,2) NOT NULL DEFAULT 0,
  sgst_total numeric(12,2) NOT NULL DEFAULT 0,
  igst_total numeric(12,2) NOT NULL DEFAULT 0,
  grand_total numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, doc_number)
);
CREATE INDEX IF NOT EXISTS sales_documents_tenant_idx ON public.sales_documents (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.consent_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  subject_email text,
  subject_phone text,
  purpose text NOT NULL,
  policy_version text NOT NULL DEFAULT '2026-12',
  granted boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS consent_records_tenant_idx ON public.consent_records (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.data_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  requested_by uuid,
  reason text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','dismissed')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.verification_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  gst_number text,
  msme_number text,
  business_legal_name text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected')),
  reviewer_note text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.saas_plans (
  id text PRIMARY KEY,
  name text NOT NULL,
  price_inr_monthly integer NOT NULL DEFAULT 0,
  max_cards integer NOT NULL DEFAULT 1,
  max_smart_links integer NOT NULL DEFAULT 5,
  features jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true
);

INSERT INTO public.saas_plans (id, name, price_inr_monthly, max_cards, max_smart_links, features) VALUES
  ('starter', 'Starter', 0, 1, 3, '["Digital card + Dynamic QR","vCard & Lead capture","Read-only customer portal"]'::jsonb),
  ('growth', 'Growth', 499, 5, 25, '["Smart Share Links","Booking & CRM Pipeline","GST Quotes & Invoices"]'::jsonb),
  ('pro', 'Pro', 1499, 25, 100, '["Custom Themes & Privacy Rules","Webhooks & API Access","Priority Verification"]'::jsonb),
  ('enterprise', 'Enterprise', 4999, 250, 1000, '["Multi-tenant org controls","Dedicated DB option","Custom SLA & hardware sync"]'::jsonb)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.tenant_subscriptions (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  plan_id text NOT NULL REFERENCES public.saas_plans(id) DEFAULT 'starter',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','trial','past_due','cancelled')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  key_prefix text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  scope text NOT NULL DEFAULT 'read:clients',
  created_by uuid,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.webhooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  url text NOT NULL,
  events text[] NOT NULL DEFAULT ARRAY['card_request.created','card_request.approved'],
  signing_secret text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.webhook_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id uuid NOT NULL REFERENCES public.webhooks(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  status_code integer,
  ok boolean NOT NULL DEFAULT false,
  error_text text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS webhook_deliveries_hook_idx ON public.webhook_deliveries (webhook_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid,
  actor_label text,
  action text NOT NULL,
  target_type text,
  target_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON public.audit_logs (created_at DESC);

DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'smart_links','connection_pipeline','crm_activities',
    'booking_settings','appointments','sales_documents',
    'consent_records','data_deletion_requests','verification_requests',
    'saas_plans','tenant_subscriptions','api_keys',
    'webhooks','webhook_deliveries','audit_logs'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', tbl);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', tbl);
  END LOOP;
END $$;

-- Velox Connect Phase 4 — Features 51–90 (Smart Interaction, Productivity, Identity, Gamification)
-- Additive, RLS-locked (service_role only). Zero breaking changes to features 1–50.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS welcome_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS welcome_message text,
  ADD COLUMN IF NOT EXISTS signature_sound text NOT NULL DEFAULT 'velvet_chime',
  ADD COLUMN IF NOT EXISTS availability_status text NOT NULL DEFAULT 'available',
  ADD COLUMN IF NOT EXISTS availability_note text,
  ADD COLUMN IF NOT EXISTS availability_until timestamptz,
  ADD COLUMN IF NOT EXISTS thank_you_message text,
  ADD COLUMN IF NOT EXISTS founded_on date,
  ADD COLUMN IF NOT EXISTS anniversary_override boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS signature_text text,
  ADD COLUMN IF NOT EXISTS signature_style text NOT NULL DEFAULT 'script',
  ADD COLUMN IF NOT EXISTS legacy_statement text,
  ADD COLUMN IF NOT EXISTS successor_name text,
  ADD COLUMN IF NOT EXISTS legacy_mode boolean NOT NULL DEFAULT false;

ALTER TABLE public.sales_documents
  ADD COLUMN IF NOT EXISTS public_token text UNIQUE,
  ADD COLUMN IF NOT EXISTS accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS accepted_by_name text;

-- Notifications (shared across features 53, 57, 58, 65, 70, 73, 84)
CREATE TABLE IF NOT EXISTS public.user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kind text NOT NULL,
  title text NOT NULL,
  body text,
  href text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_notif_tenant_idx ON public.user_notifications (tenant_id, is_read, created_at DESC);

-- 53. Mutual Digital Handshake
CREATE TABLE IF NOT EXISTS public.digital_handshakes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  visitor_name text NOT NULL,
  visitor_phone text,
  visitor_email text,
  visitor_note text,
  city text,
  owner_confirmed boolean NOT NULL DEFAULT false,
  visitor_confirmed boolean NOT NULL DEFAULT true,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS handshakes_tenant_idx ON public.digital_handshakes (tenant_id, created_at DESC);

-- 55. Birthday & Festival Greetings
CREATE TABLE IF NOT EXISTS public.greeting_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_name text NOT NULL,
  phone text,
  email text,
  occasion text NOT NULL CHECK (occasion IN ('birthday','anniversary','festival')),
  mm_dd text NOT NULL CHECK (mm_dd ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
  custom_message text,
  last_sent_year integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 57. Visitor Callback Requests
CREATE TABLE IF NOT EXISTS public.callback_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  visitor_name text NOT NULL,
  phone text NOT NULL,
  preferred_time text,
  topic text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','scheduled','completed','missed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS callbacks_tenant_idx ON public.callback_requests (tenant_id, created_at DESC);

-- 58. Digital Waiting Room Queue
CREATE TABLE IF NOT EXISTS public.waiting_room_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  queue_number integer NOT NULL,
  visitor_name text NOT NULL,
  visitor_phone text,
  topic text,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','called','serving','done','cancelled')),
  day_ist text NOT NULL,
  called_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS waiting_room_idx ON public.waiting_room_entries (tenant_id, day_ist, queue_number ASC);

-- 59. Interactive Business Introduction Story
CREATE TABLE IF NOT EXISTS public.story_chapters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0,
  title text NOT NULL,
  caption text NOT NULL,
  metric_highlight text,
  accent_hex text NOT NULL DEFAULT '#f59e0b',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 61, 63. Shared Meeting Action Items & Discussion Workspace
CREATE TABLE IF NOT EXISTS public.shared_workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  client_name text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_action_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.shared_workspaces(id) ON DELETE CASCADE,
  title text NOT NULL,
  assignee text,
  due_date date,
  is_done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.shared_workspaces(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1200),
  is_owner boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 62. Business Promise & Commitment Tracker
CREATE TABLE IF NOT EXISTS public.business_commitments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  counterparty text,
  due_date date,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','kept','at_risk','missed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 64. Customer Requirement Voting
CREATE TABLE IF NOT EXISTS public.feature_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  vote_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','planned','in_progress','shipped')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 66. Business Deal Countdown Timer
CREATE TABLE IF NOT EXISTS public.deal_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  discount_label text NOT NULL,
  cta_label text,
  cta_url text,
  expires_at timestamptz NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 67. Customer Order Progress Tracking
CREATE TABLE IF NOT EXISTS public.customer_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_code text NOT NULL UNIQUE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  customer_name text NOT NULL,
  item_summary text NOT NULL,
  stage text NOT NULL DEFAULT 'received' CHECK (stage IN ('received','design','encoding','shipped','delivered')),
  eta_note text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 68. Digital Product Waiting List
CREATE TABLE IF NOT EXISTS public.product_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_name text NOT NULL,
  visitor_name text NOT NULL,
  email text,
  phone text,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','notified','converted')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 69. Business Availability Calendar Blocks
CREATE TABLE IF NOT EXISTS public.availability_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  block_date date NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, block_date)
);

-- 70. Customer Service Request Portal
CREATE TABLE IF NOT EXISTS public.service_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code text NOT NULL UNIQUE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  requester_name text NOT NULL,
  requester_contact text NOT NULL,
  category text NOT NULL DEFAULT 'general',
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  subject text NOT NULL,
  description text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved','closed')),
  resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 72. Interactive Professional Journey Timeline
CREATE TABLE IF NOT EXISTS public.journey_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  year_label text NOT NULL,
  title text NOT NULL,
  description text,
  kind text NOT NULL DEFAULT 'milestone' CHECK (kind IN ('career','award','launch','milestone')),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 73. Verified Customer Appreciation Wall
CREATE TABLE IF NOT EXISTS public.appreciation_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  author_company text,
  message text NOT NULL CHECK (char_length(message) BETWEEN 4 AND 400),
  rating smallint NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 74. Business Achievement Showcase
CREATE TABLE IF NOT EXISTS public.business_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  metric_value text NOT NULL,
  year_label text,
  category text DEFAULT 'growth',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 75. Interactive Business Family Tree
CREATE TABLE IF NOT EXISTS public.org_nodes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.org_nodes(id) ON DELETE SET NULL,
  name text NOT NULL,
  role_title text NOT NULL,
  department text,
  linked_slug text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 79. Company Milestone Countdown
CREATE TABLE IF NOT EXISTS public.company_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  target_at timestamptz NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 81–85. Gamification, XP, Leaderboard, Challenges
CREATE TABLE IF NOT EXISTS public.gamification_profiles (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  xp integer NOT NULL DEFAULT 0,
  streak_days integer NOT NULL DEFAULT 0,
  last_active_day text,
  opt_in_leaderboard boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.xp_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  delta integer NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS xp_ledger_tenant_idx ON public.xp_ledger (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.daily_challenges (
  id text PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL,
  xp_reward integer NOT NULL DEFAULT 25,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.challenge_completions (
  challenge_id text NOT NULL REFERENCES public.daily_challenges(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  day_ist text NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (challenge_id, tenant_id, day_ist)
);

-- 87. Interactive 3D Personal Business Globe Pins
CREATE TABLE IF NOT EXISTS public.globe_pins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  label text NOT NULL,
  city text NOT NULL,
  country text NOT NULL,
  lat numeric(8,4) NOT NULL,
  lng numeric(8,4) NOT NULL,
  kind text NOT NULL DEFAULT 'client' CHECK (kind IN ('hq','client','partner','event')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 88. Business Opportunity Noticeboard
CREATE TABLE IF NOT EXISTS public.opportunity_notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'partnership',
  city text,
  value_note text,
  contact_note text,
  expires_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 89. Collaborative Networking Goals
CREATE TABLE IF NOT EXISTS public.collaborative_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by_tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  unit_label text NOT NULL DEFAULT 'intros',
  target_count integer NOT NULL CHECK (target_count > 0),
  current_count integer NOT NULL DEFAULT 0,
  deadline date,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Seed real daily networking challenges (idempotent)
INSERT INTO public.daily_challenges (id, title, description, xp_reward) VALUES
  ('share_card', 'Share Your Digital Card', 'Send your Velox card or smart link to 1 new contact today.', 25),
  ('confirm_handshake', 'Seal a Mutual Handshake', 'Confirm a digital handshake or follow up with a recent tap.', 35),
  ('log_story', 'Update Your Brand Story', 'Publish or refine a chapter in your interactive intro story.', 40),
  ('log_commitment', 'Track a Business Promise', 'Log or complete a promise in your commitment tracker.', 30),
  ('post_opportunity', 'Boost the Noticeboard', 'Share 1 real opportunity, requirement, or warm intro.', 45)
ON CONFLICT (id) DO NOTHING;

-- RLS lock every new table (service_role only)
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'user_notifications',
    'digital_handshakes',
    'greeting_contacts',
    'callback_requests',
    'waiting_room_entries',
    'story_chapters',
    'shared_workspaces',
    'workspace_action_items',
    'workspace_messages',
    'business_commitments',
    'feature_votes',
    'deal_offers',
    'customer_orders',
    'product_waitlist',
    'availability_blocks',
    'service_requests',
    'journey_milestones',
    'appreciation_notes',
    'business_achievements',
    'org_nodes',
    'company_milestones',
    'gamification_profiles',
    'xp_ledger',
    'daily_challenges',
    'challenge_completions',
    'globe_pins',
    'opportunity_notices',
    'collaborative_goals'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', t);
  END LOOP;
END $$;

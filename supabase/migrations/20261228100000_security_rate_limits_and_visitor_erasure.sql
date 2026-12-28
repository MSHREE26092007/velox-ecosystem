-- Shared serverless rate limiting + verified visitor erasure challenges.
-- Both tables are service_role only (RLS enabled, no anon/authenticated grants).

CREATE TABLE IF NOT EXISTS public.rate_limit_buckets (
  bucket_key TEXT PRIMARY KEY,
  hit_count INTEGER NOT NULL DEFAULT 0,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS rate_limit_buckets_expires_idx
  ON public.rate_limit_buckets (expires_at);

ALTER TABLE public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rate_limit_buckets FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_bucket_key TEXT,
  p_limit INTEGER,
  p_window_ms INTEGER
)
RETURNS TABLE (allowed BOOLEAN, current_count INTEGER, retry_after_seconds INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_window_ms INTEGER := GREATEST(COALESCE(p_window_ms, 60000), 1000);
  v_window INTERVAL := make_interval(secs => v_window_ms / 1000.0);
  v_count INTEGER;
  v_expires TIMESTAMPTZ;
BEGIN
  IF p_limit <= 0 THEN
    RETURN QUERY SELECT false, 0, GREATEST(CEIL(v_window_ms / 1000.0)::INTEGER, 1);
    RETURN;
  END IF;

  INSERT INTO public.rate_limit_buckets (bucket_key, hit_count, window_started_at, expires_at)
  VALUES (p_bucket_key, 1, v_now, v_now + v_window)
  ON CONFLICT (bucket_key) DO UPDATE SET
    hit_count = CASE
      WHEN rate_limit_buckets.expires_at <= v_now THEN 1
      ELSE rate_limit_buckets.hit_count + 1
    END,
    window_started_at = CASE
      WHEN rate_limit_buckets.expires_at <= v_now THEN v_now
      ELSE rate_limit_buckets.window_started_at
    END,
    expires_at = CASE
      WHEN rate_limit_buckets.expires_at <= v_now THEN v_now + v_window
      ELSE rate_limit_buckets.expires_at
    END
  RETURNING rate_limit_buckets.hit_count, rate_limit_buckets.expires_at
  INTO v_count, v_expires;

  -- Opportunistic bounded cleanup of expired buckets (~2% of requests).
  IF random() < 0.02 THEN
    DELETE FROM public.rate_limit_buckets
    WHERE bucket_key IN (
      SELECT bucket_key
      FROM public.rate_limit_buckets
      WHERE expires_at < v_now
      LIMIT 100
    );
  END IF;

  RETURN QUERY SELECT
    v_count <= p_limit,
    v_count,
    GREATEST(CEIL(EXTRACT(EPOCH FROM (v_expires - v_now)))::INTEGER, 1);
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;

-- One-time OTP / magic-link challenges proving ownership before visitor data erasure.
CREATE TABLE IF NOT EXISTS public.visitor_erasure_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_kind TEXT NOT NULL CHECK (target_kind IN ('email', 'phone')),
  target_value TEXT NOT NULL,
  delivery_channel TEXT NOT NULL CHECK (delivery_channel IN ('email', 'whatsapp')),
  delivery_target TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS visitor_erasure_challenges_expires_idx
  ON public.visitor_erasure_challenges (expires_at);

CREATE INDEX IF NOT EXISTS visitor_erasure_challenges_target_idx
  ON public.visitor_erasure_challenges (target_kind, target_value);

ALTER TABLE public.visitor_erasure_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.visitor_erasure_challenges FROM anon, authenticated;

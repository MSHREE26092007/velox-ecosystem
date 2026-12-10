-- ============================================================================
-- VELOX CONNECT — SMART NFC & CLOUD PLATFORM UPGRADE MIGRATION
-- Organization: SHREE GROUPS
-- File: supabase/migrations/20261210_velox_upgrade.sql
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Profiles Extensions (Tap Modes & Hardware Card UID Linking)
-- ----------------------------------------------------------------------------
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS card_uid TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS tap_mode TEXT NOT NULL DEFAULT 'hub'
  CHECK (tap_mode IN ('hub', 'linkedin', 'whatsapp', 'instagram', 'upi')),
ADD COLUMN IF NOT EXISTS direct_redirect_url TEXT,
ADD COLUMN IF NOT EXISTS upi_id TEXT,
ADD COLUMN IF NOT EXISTS catalog_pdf_url TEXT;

CREATE INDEX IF NOT EXISTS idx_profiles_card_uid ON profiles (card_uid);

-- ----------------------------------------------------------------------------
-- 2. Two-Way Networking & Reverse Catalog Drop (connections)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT,
  company_name TEXT,
  catalog_url TEXT,
  catalog_storage_path TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_connections_vendor_created
  ON connections (vendor_id, created_at DESC);

ALTER TABLE connections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public connection submissions" ON connections;
CREATE POLICY "Allow public connection submissions"
  ON connections
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = vendor_id)
  );

DROP POLICY IF EXISTS "Vendors can view own received connections" ON connections;
CREATE POLICY "Vendors can view own received connections"
  ON connections
  FOR SELECT
  TO authenticated
  USING (auth.uid() = vendor_id);

DROP POLICY IF EXISTS "Vendors can delete own received connections" ON connections;
CREATE POLICY "Vendors can delete own received connections"
  ON connections
  FOR DELETE
  TO authenticated
  USING (auth.uid() = vendor_id);

-- ----------------------------------------------------------------------------
-- 3. Closed-Loop Private NFC Wallet (wallets & wallet_transactions)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  card_uid TEXT UNIQUE NOT NULL,
  holder_name TEXT NOT NULL,
  holder_phone TEXT,
  pin_hash TEXT,
  balance NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (balance >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'frozen')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  merchant_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  type TEXT NOT NULL CHECK (type IN ('TOPUP', 'SPEND', 'REFUND')),
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wallets_card_uid ON wallets (card_uid);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_wallet_created
  ON wallet_transactions (wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_merchant_created
  ON wallet_transactions (merchant_id, created_at DESC);

ALTER TABLE wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated merchants can read wallets" ON wallets;
CREATE POLICY "Authenticated merchants can read wallets"
  ON wallets
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Authenticated admins can insert wallets" ON wallets;
CREATE POLICY "Authenticated admins can insert wallets"
  ON wallets
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated admins can update wallets" ON wallets;
CREATE POLICY "Authenticated admins can update wallets"
  ON wallets
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated merchants can view wallet transactions" ON wallet_transactions;
CREATE POLICY "Authenticated merchants can view wallet transactions"
  ON wallet_transactions
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Authenticated merchants can insert topup or refund transactions" ON wallet_transactions;
CREATE POLICY "Authenticated merchants can insert topup or refund transactions"
  ON wallet_transactions
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = merchant_id);

-- ----------------------------------------------------------------------------
-- 4. Atomic Payment RPC (process_nfc_payment)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION process_nfc_payment(
  p_card_uid TEXT,
  p_merchant_id UUID,
  p_amount NUMERIC,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_wallet RECORD;
  v_new_balance NUMERIC(10, 2);
  v_tx_id UUID;
  v_normalized_uid TEXT;
BEGIN
  v_normalized_uid := upper(trim(coalesce(p_card_uid, '')));

  IF v_normalized_uid = '' THEN
    RAISE EXCEPTION 'Invalid NFC card UID: card_uid cannot be empty.'
      USING ERRCODE = '22023';
  END IF;

  IF p_merchant_id IS NULL THEN
    RAISE EXCEPTION 'Invalid merchant_id: merchant_id is required.'
      USING ERRCODE = '22023';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Invalid payment amount: amount must be greater than zero.'
      USING ERRCODE = '22023';
  END IF;

  -- Lock the wallet row to guarantee serializable balance deduction
  SELECT id, holder_name, balance, status
  INTO v_wallet
  FROM wallets
  WHERE upper(card_uid) = v_normalized_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unregistered NFC card (%). No Velox Pay wallet linked.', v_normalized_uid
      USING ERRCODE = 'P0002';
  END IF;

  IF v_wallet.status <> 'active' THEN
    RAISE EXCEPTION 'Card is FROZEN for %. Payment declined.', v_wallet.holder_name
      USING ERRCODE = 'P0001';
  END IF;

  IF v_wallet.balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient wallet balance for % (Available: ₹%, Required: ₹%).',
      v_wallet.holder_name, to_char(v_wallet.balance, 'FM999999990.00'), to_char(p_amount, 'FM999999990.00')
      USING ERRCODE = 'P0001';
  END IF;

  UPDATE wallets
  SET balance = balance - p_amount
  WHERE id = v_wallet.id
  RETURNING balance INTO v_new_balance;

  INSERT INTO wallet_transactions (wallet_id, merchant_id, type, amount, note)
  VALUES (v_wallet.id, p_merchant_id, 'SPEND', p_amount, nullif(trim(coalesce(p_note, '')), ''))
  RETURNING id INTO v_tx_id;

  RETURN jsonb_build_object(
    'success', true,
    'new_balance', v_new_balance,
    'holder_name', v_wallet.holder_name,
    'transaction_id', v_tx_id
  );
END;
$$;

REVOKE ALL ON FUNCTION process_nfc_payment(TEXT, UUID, NUMERIC, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION process_nfc_payment(TEXT, UUID, NUMERIC, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Supabase Storage Bucket (received-catalogs) & RLS Policies
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'received-catalogs',
  'received-catalogs',
  false,
  15728640, -- 15 MB
  ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public visitors can upload catalogs into vendor folder" ON storage.objects;
CREATE POLICY "Public visitors can upload catalogs into vendor folder"
  ON storage.objects
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    bucket_id = 'received-catalogs'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id::text = (storage.foldername(name))[1]
    )
    AND (storage.filename(name)) ~ '^[0-9]{10,16}-.+$'
  );

DROP POLICY IF EXISTS "Vendors can read own received catalogs" ON storage.objects;
CREATE POLICY "Vendors can read own received catalogs"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'received-catalogs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Vendors can delete own received catalogs" ON storage.objects;
CREATE POLICY "Vendors can delete own received catalogs"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'received-catalogs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

COMMIT;

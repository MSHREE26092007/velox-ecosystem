-- Add contact category (friend, client, customer, founder, other) to saved_contacts
-- for searchable, categorized NFC connections lists.

ALTER TABLE public.saved_contacts
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'client';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'saved_contacts_category_check'
  ) THEN
    ALTER TABLE public.saved_contacts
      ADD CONSTRAINT saved_contacts_category_check
      CHECK (category IN ('friend', 'client', 'customer', 'founder', 'other'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS saved_contacts_owner_cat_idx
  ON public.saved_contacts (owner_id, category, full_name);

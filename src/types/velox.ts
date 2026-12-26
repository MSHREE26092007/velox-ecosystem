import type { CardLink } from '@/lib/card-links';

export type TapMode = 'hub' | 'linkedin' | 'whatsapp' | 'instagram' | 'upi' | 'link';

export type WalletStatus = 'active' | 'frozen';
export type WalletTransactionType = 'TOPUP' | 'SPEND' | 'REFUND';

export interface CatalogProduct {
  id: string;
  vendor_id: string;
  name: string;
  description: string | null;
  price: number;
  unit: string | null;
  image_url: string | null;
  sku: string | null;
  is_active: boolean;
  sort_order?: number;
  stock_qty?: number | null;
  low_stock_threshold?: number | null;
  hsn_code?: string | null;
}

export interface VendorProfile {
  id: string;
  slug: string;
  full_name: string;
  business_name: string | null;
  job_title: string | null;
  bio: string | null;
  avatar_url: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  email: string | null;
  website_url: string | null;
  linkedin_handle: string | null;
  instagram_handle: string | null;
  location: string | null;
  industry?: string | null;
  card_uid: string | null;
  tap_mode: TapMode;
  direct_redirect_url: string | null;
  upi_id: string | null;
  catalog_pdf_url: string | null;
  /** Social media, shop, payment, map and document links, in the member's order. */
  links: CardLink[];
  products?: CatalogProduct[];
  card_theme?: 'emerald' | 'obsidian' | 'gold' | 'ocean' | 'light';
  verification_status?: 'unverified' | 'pending' | 'verified' | 'rejected';
  gst_number?: string | null;
  msme_number?: string | null;
  profile_template?: string | null;
  smart_rules?: Array<{
    id: string;
    label: string;
    banner_message: string;
    cta_label?: string;
    cta_url?: string;
    start_hour?: number;
    end_hour?: number;
    weekdays?: number[];
    active: boolean;
  }> | null;
  voice_greeting?: string | null;
}

export interface ConnectionLead {
  id: string;
  vendor_id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  company_name: string | null;
  catalog_url: string | null;
  catalog_storage_path: string | null;
  notes: string | null;
  visitor_slug?: string | null;
  created_at: string;
}

export interface Wallet {
  id: string;
  card_uid: string;
  holder_name: string;
  holder_phone: string | null;
  pin_hash: string | null;
  balance: number;
  status: WalletStatus;
  created_at: string;
}

export interface WalletTransaction {
  id: string;
  wallet_id: string;
  merchant_id: string;
  type: WalletTransactionType;
  amount: number;
  note: string | null;
  created_at: string;
  wallets?: {
    holder_name: string;
    card_uid: string;
  } | null;
}

export interface NfcPaymentRpcResult {
  success: boolean;
  new_balance: number;
  holder_name: string;
  transaction_id: string;
}

/** A card let in at a member's door (gym, office, club or event). valid_until is a date, YYYY-MM-DD. */
export interface EntryPass {
  id: string;
  card_uid: string;
  holder_name: string;
  holder_phone: string | null;
  plan: string | null;
  valid_until: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** One card tapped at a member's check-in station. */
export interface EntryLog {
  id: string;
  pass_id: string | null;
  card_uid: string;
  holder_name: string | null;
  allowed: boolean;
  reason: 'ok' | 'unknown' | 'paused' | 'expired';
  created_at: string;
}

export interface CheckInResult {
  entry: EntryLog;
  pass: EntryPass | null;
  /** People let in today (India time), this tap included. */
  todayCount: number;
}

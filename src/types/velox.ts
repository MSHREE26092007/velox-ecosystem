export type TapMode = 'hub' | 'linkedin' | 'whatsapp' | 'instagram' | 'upi';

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
  products?: CatalogProduct[];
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

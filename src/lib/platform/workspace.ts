import type { SupabaseClient } from '@supabase/supabase-js';
import { PRODUCT_COLUMNS, PROFILE_COLUMNS } from '@/lib/platform/cards';
import type { CatalogProduct, ConnectionLead, VendorProfile, Wallet, WalletTransaction } from '@/types/velox';

// Reads from one customer's own database (always through that customer's server client).

export const LEAD_COLUMNS =
  'id, vendor_id, customer_name, customer_phone, customer_email, company_name, catalog_url, catalog_storage_path, notes, visitor_slug, created_at';
export const WALLET_COLUMNS = 'id, card_uid, holder_name, holder_phone, balance, status, created_at';
export const TRANSACTION_COLUMNS = 'id, wallet_id, merchant_id, type, amount, note, created_at';
export const SAVED_CONTACT_COLUMNS =
  'id, owner_id, slug, full_name, business_name, job_title, phone, email, website_url, location, notes, created_at';

export interface SavedContact {
  id: string;
  owner_id: string;
  slug: string | null;
  full_name: string;
  business_name: string | null;
  job_title: string | null;
  phone: string | null;
  email: string | null;
  website_url: string | null;
  location: string | null;
  notes: string | null;
  created_at: string;
}

function check<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`Could not load ${what}: ${result.error.message}`);
  return result.data as T;
}

export async function loadProfile(db: SupabaseClient, ownerId: string): Promise<VendorProfile | null> {
  return check(await db.from('profiles').select(PROFILE_COLUMNS).eq('id', ownerId).maybeSingle(), 'your profile') as
    | VendorProfile
    | null;
}

export async function loadLeads(db: SupabaseClient, ownerId: string, limit = 200): Promise<ConnectionLead[]> {
  return (check(
    await db.from('connections').select(LEAD_COLUMNS).eq('vendor_id', ownerId).order('created_at', { ascending: false }).limit(limit),
    'leads'
  ) ?? []) as ConnectionLead[];
}

export async function loadProducts(db: SupabaseClient, ownerId: string): Promise<CatalogProduct[]> {
  const rows = (check(
    await db
      .from('products')
      .select(PRODUCT_COLUMNS)
      .eq('vendor_id', ownerId)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    'products'
  ) ?? []) as CatalogProduct[];
  return rows.map((row) => ({ ...row, price: Number(row.price) }));
}

export async function loadSavedContacts(db: SupabaseClient, ownerId: string): Promise<SavedContact[]> {
  return (check(
    await db
      .from('saved_contacts')
      .select(SAVED_CONTACT_COLUMNS)
      .eq('owner_id', ownerId)
      .order('created_at', { ascending: false })
      .limit(500),
    'saved contacts'
  ) ?? []) as SavedContact[];
}

export async function loadWalletLedger(
  db: SupabaseClient,
  transactionLimit = 40
): Promise<{ wallets: Wallet[]; transactions: WalletTransaction[] }> {
  const [walletResult, transactionResult] = await Promise.all([
    db.from('wallets').select(WALLET_COLUMNS).order('created_at', { ascending: false }).limit(500),
    db.from('wallet_transactions').select(TRANSACTION_COLUMNS).order('created_at', { ascending: false }).limit(transactionLimit),
  ]);
  const wallets = ((check(walletResult, 'wallets') ?? []) as Wallet[]).map((wallet) => ({
    ...wallet,
    pin_hash: null,
    balance: Number(wallet.balance),
  }));
  const byId = new Map(wallets.map((wallet) => [wallet.id, wallet]));
  const transactions = ((check(transactionResult, 'wallet history') ?? []) as WalletTransaction[]).map((tx) => {
    const wallet = byId.get(tx.wallet_id);
    return {
      ...tx,
      amount: Number(tx.amount),
      wallets: wallet ? { holder_name: wallet.holder_name, card_uid: wallet.card_uid } : null,
    };
  });
  return { wallets, transactions };
}

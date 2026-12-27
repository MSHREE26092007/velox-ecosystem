'use server';

import { cardEditTenant } from '@/lib/platform/card-access';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { dbError, runAction } from '@/lib/platform/action-result';
import { ActionError, actionTenant } from '@/lib/platform/session';
import { getTenantDb } from '@/lib/platform/tenant-db';
import { LEAD_COLUMNS, loadLeads, loadProfile, loadWalletLedger, type SavedContact } from '@/lib/platform/workspace';
import { normalizeCardUid } from '@/lib/nfc/web-nfc';
import {
  computeDirectRedirectUrl,
  tapModeSchema,
  walletCreateSchema,
  walletTopupSchema,
} from '@/lib/validators/velox';
import type { ActionResult } from '@/types/platform';
import type { ConnectionLead, TapMode, Wallet, WalletTransaction } from '@/types/velox';

const idSchema = z.string().uuid('Invalid id.');

// ---------------------------------------------------------------------------
// Tap mode
// ---------------------------------------------------------------------------
export async function updateTapModeAction(
  mode: TapMode,
  linkTarget?: string | null,
  clientId?: string
): Promise<ActionResult<{ tapMode: TapMode; directRedirectUrl: string | null }>> {
  return runAction('updateTapMode', async () => {
    const tenant = await cardEditTenant(clientId);
    const tapMode = tapModeSchema.parse(mode);
    const target = tapMode === 'link' ? z.string().max(500).nullish().parse(linkTarget) ?? null : null;
    const db = getTenantDb(tenant);
    const profile = await loadProfile(db, tenant.owner_user_id);
    if (!profile) throw new ActionError('Your card profile is missing.');
    const { url, missingReason } = computeDirectRedirectUrl(tapMode, profile, target);
    if (missingReason) throw new ActionError(missingReason);

    const { error } = await db
      .from('profiles')
      .update({ tap_mode: tapMode, direct_redirect_url: url })
      .eq('id', tenant.owner_user_id);
    if (error) dbError('Failed to switch tap mode', error);
    return { tapMode, directRedirectUrl: url };
  });
}

// ---------------------------------------------------------------------------
// Leads inbox
// ---------------------------------------------------------------------------
export async function listLeadsAction(): Promise<ActionResult<ConnectionLead[]>> {
  return runAction('listLeads', async () => {
    const { tenant } = await actionTenant();
    return loadLeads(getTenantDb(tenant), tenant.owner_user_id);
  });
}

export async function getLeadFileUrlAction(leadId: string): Promise<ActionResult<string>> {
  return runAction('getLeadFileUrl', async () => {
    const { tenant } = await actionTenant();
    const db = getTenantDb(tenant);
    const { data: lead, error } = await db
      .from('connections')
      .select('catalog_storage_path')
      .eq('id', idSchema.parse(leadId))
      .maybeSingle();
    if (error) dbError('Could not find that lead', error);
    if (!lead?.catalog_storage_path) throw new ActionError('This lead has no uploaded file.');
    const { data, error: signError } = await db.storage
      .from('received-catalogs')
      .createSignedUrl(lead.catalog_storage_path, 3600);
    if (signError || !data?.signedUrl) dbError('Could not open the file', signError);
    return data.signedUrl;
  });
}

export async function deleteLeadAction(leadId: string): Promise<ActionResult> {
  return runAction('deleteLead', async () => {
    const { tenant } = await actionTenant();
    const db = getTenantDb(tenant);
    const { data: lead, error } = await db
      .from('connections')
      .delete()
      .eq('id', idSchema.parse(leadId))
      .select(LEAD_COLUMNS)
      .maybeSingle();
    if (error) dbError('Failed to delete lead', error);
    if (lead?.catalog_storage_path) {
      const { error: storageError } = await db.storage.from('received-catalogs').remove([lead.catalog_storage_path]);
      if (storageError) console.error('[velox] lead file cleanup failed:', storageError.message);
    }
    return undefined;
  });
}

// ---------------------------------------------------------------------------
// Wallets (all balance changes happen inside the database functions)
// ---------------------------------------------------------------------------
export async function loadWalletsAction(): Promise<ActionResult<{ wallets: Wallet[]; transactions: WalletTransaction[] }>> {
  return runAction('loadWallets', async () => {
    const { tenant } = await actionTenant();
    return loadWalletLedger(getTenantDb(tenant));
  });
}

export async function registerWalletAction(input: {
  card_uid: string;
  holder_name: string;
  holder_phone?: string;
  initial_balance: number | string;
}): Promise<ActionResult<Wallet>> {
  return runAction('registerWallet', async () => {
    const { tenant } = await actionTenant();
    const values = walletCreateSchema.parse({ ...input, card_uid: normalizeCardUid(input.card_uid ?? '') });
    const { data, error } = await getTenantDb(tenant).rpc('register_wallet', {
      p_card_uid: values.card_uid,
      p_holder_name: values.holder_name,
      p_holder_phone: values.holder_phone || null,
      p_opening_balance: values.initial_balance,
      p_merchant_id: tenant.owner_user_id,
    });
    if (error) {
      if (error.code === '23505') throw new ActionError('That card UID already has a wallet.');
      dbError('Failed to register NFC wallet', error);
    }
    const wallet = (Array.isArray(data) ? data[0] : data) as Wallet;
    return { ...wallet, balance: Number(wallet.balance), pin_hash: null };
  });
}

export async function topupWalletAction(input: {
  walletId: string;
  amount: number | string;
  note?: string;
}): Promise<ActionResult<{ newBalance: number; holderName: string }>> {
  return runAction('topupWallet', async () => {
    const { tenant } = await actionTenant();
    const values = walletTopupSchema.parse({ amount: input.amount, note: input.note ?? '' });
    const { data, error } = await getTenantDb(tenant).rpc('topup_wallet', {
      p_wallet_id: idSchema.parse(input.walletId),
      p_merchant_id: tenant.owner_user_id,
      p_amount: values.amount,
      p_note: values.note || null,
    });
    if (error) dbError('Top-up failed', error);
    const result = data as { new_balance: number; holder_name: string };
    return { newBalance: Number(result.new_balance), holderName: result.holder_name };
  });
}

export async function setWalletStatusAction(input: {
  walletId: string;
  status: 'active' | 'frozen';
}): Promise<ActionResult> {
  return runAction('setWalletStatus', async () => {
    const { tenant } = await actionTenant();
    const status = z.enum(['active', 'frozen']).parse(input.status);
    const { error } = await getTenantDb(tenant)
      .from('wallets')
      .update({ status })
      .eq('id', idSchema.parse(input.walletId));
    if (error) dbError('Failed to update wallet status', error);
    return undefined;
  });
}

// ---------------------------------------------------------------------------
// Workspace search (this customer's own leads, contacts, catalog and payments)
// ---------------------------------------------------------------------------
export interface WorkspaceSearchResult {
  leads: ConnectionLead[];
  saved_contacts: SavedContact[];
  products: Array<{ id: string; name: string; sku: string | null; price: number; is_active: boolean; image_url: string | null }>;
  wallets: Wallet[];
  transactions: WalletTransaction[];
}

export async function searchWorkspaceAction(query: string): Promise<ActionResult<WorkspaceSearchResult>> {
  return runAction('searchWorkspace', async () => {
    const { tenant } = await actionTenant();
    const q = z.string().trim().max(120).parse(query ?? '');
    const { data, error } = await getTenantDb(tenant).rpc('search_workspace', { p_query: q, p_limit: 20 });
    if (error) dbError('Search failed', error);
    return data as WorkspaceSearchResult;
  });
}

// ---------------------------------------------------------------------------
// Saved contacts (other members' cards this customer saved)
// ---------------------------------------------------------------------------
export async function updateSavedContactNotesAction(input: { id: string; notes: string }): Promise<ActionResult> {
  return runAction('updateSavedContactNotes', async () => {
    const { tenant } = await actionTenant();
    const notes = z.string().trim().max(500).parse(input.notes ?? '');
    const { error } = await getTenantDb(tenant)
      .from('saved_contacts')
      .update({ notes: notes || null })
      .eq('id', idSchema.parse(input.id));
    if (error) dbError('Could not save the note', error);
    return undefined;
  });
}

export async function deleteSavedContactAction(id: string): Promise<ActionResult> {
  return runAction('deleteSavedContact', async () => {
    const { tenant } = await actionTenant();
    const { error } = await getTenantDb(tenant).from('saved_contacts').delete().eq('id', idSchema.parse(id));
    if (error) dbError('Could not remove the contact', error);
    revalidatePath('/dashboard');
    return undefined;
  });
}

const categorySchema = z.enum(['friend', 'client', 'customer', 'founder', 'other']);

export async function updateSavedContactCategoryAction(input: {
  id: string;
  category: 'friend' | 'client' | 'customer' | 'founder' | 'other';
}): Promise<ActionResult> {
  return runAction('updateSavedContactCategory', async () => {
    const { tenant } = await actionTenant();
    if (tenant.database_mode !== 'shared') {
      throw new ActionError('Contact categories require the shared workspace database.');
    }
    const category = categorySchema.parse(input.category);
    const { error } = await getTenantDb(tenant)
      .from('saved_contacts')
      .update({ category })
      .eq('id', idSchema.parse(input.id));
    if (error) dbError('Could not update contact category', error);
    revalidatePath('/dashboard');
    return undefined;
  });
}

export async function saveConnectionAsContactAction(input: {
  name: string;
  company?: string | null;
  phone?: string | null;
  email?: string | null;
  slug?: string | null;
  notes?: string | null;
  category: 'friend' | 'client' | 'customer' | 'founder' | 'other';
}): Promise<ActionResult> {
  return runAction('saveConnectionAsContact', async () => {
    const { tenant } = await actionTenant();
    const category = categorySchema.parse(input.category);
    const cleanName = z.string().trim().min(1).max(120).parse(input.name);
    const safeSlug =
      input.slug?.trim().toLowerCase() ||
      `conn-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${(input.phone ?? '').replace(/[^\d]/g, '').slice(-4) || Math.random().toString(36).slice(2, 6)}`;

    const row: Record<string, unknown> = {
      owner_id: tenant.owner_user_id,
      slug: safeSlug,
      full_name: cleanName,
      business_name: input.company?.trim() || null,
      phone: input.phone?.trim() || null,
      email: input.email?.trim() || null,
      notes: input.notes?.trim().slice(0, 500) || null,
    };
    if (tenant.database_mode === 'shared') row.category = category;

    const { error } = await getTenantDb(tenant).from('saved_contacts').upsert(row, { onConflict: 'owner_id,slug' });
    if (error) dbError('Could not save this connection', error);
    revalidatePath('/dashboard');
    return undefined;
  });
}

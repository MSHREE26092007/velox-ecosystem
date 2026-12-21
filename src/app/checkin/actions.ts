'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { dbError, runAction } from '@/lib/platform/action-result';
import {
  countEntriesToday,
  decideEntry,
  ENTRY_LOG_COLUMNS,
  ENTRY_PASS_COLUMNS,
  loadEntryLogs,
  todayInIndia,
} from '@/lib/platform/entry';
import { ActionError, actionTenant } from '@/lib/platform/session';
import { getTenantDb } from '@/lib/platform/tenant-db';
import { chipNumberSchema, entryPassSchema } from '@/lib/validators/entry';
import type { ActionResult } from '@/types/platform';
import type { CheckInResult, EntryLog, EntryPass } from '@/types/velox';

const idSchema = z.string().uuid('That pass no longer exists.');

/** A card tapped (or typed) at the check-in station: decides, records and answers. */
export async function checkInAction(rawCard: string): Promise<ActionResult<CheckInResult>> {
  return runAction('checkIn', async () => {
    const { tenant } = await actionTenant();
    const card = chipNumberSchema.parse(rawCard);
    const db = getTenantDb(tenant);

    const { data: pass, error: passError } = await db
      .from('entry_passes')
      .select(ENTRY_PASS_COLUMNS)
      .eq('card_uid', card)
      .maybeSingle();
    if (passError) dbError('Could not check this card', passError);
    const found = (pass as EntryPass | null) ?? null;
    const reason = decideEntry(found, todayInIndia());

    const { data: entry, error } = await db
      .from('entry_logs')
      .insert({
        pass_id: found?.id ?? null,
        card_uid: card,
        holder_name: found?.holder_name ?? null,
        allowed: reason === 'ok',
        reason,
      })
      .select(ENTRY_LOG_COLUMNS)
      .single();
    if (error) dbError('Could not record this entry', error);

    const todayCount = await countEntriesToday(db).catch(() => 0);
    return { entry: entry as EntryLog, pass: found, todayCount };
  });
}

/** Adds a pass, or changes one (with its id). */
export async function saveEntryPassAction(input: { id?: string | null; values: unknown }): Promise<ActionResult<EntryPass>> {
  return runAction('saveEntryPass', async () => {
    const { tenant } = await actionTenant();
    const values = entryPassSchema.parse(input?.values);
    const id = input?.id ? idSchema.parse(input.id) : null;
    const db = getTenantDb(tenant);

    const { data: sameCard, error: lookupError } = await db
      .from('entry_passes')
      .select('id, holder_name')
      .eq('card_uid', values.card_uid)
      .maybeSingle();
    if (lookupError) dbError('Could not check the card number', lookupError);
    if (sameCard && sameCard.id !== id) {
      throw new ActionError(`This card already has a pass, for ${sameCard.holder_name}.`);
    }

    const query = id
      ? db.from('entry_passes').update(values).eq('id', id)
      : db.from('entry_passes').insert({ ...values, is_active: true });
    const { data, error } = await query.select(ENTRY_PASS_COLUMNS).maybeSingle();
    if (error) dbError('Could not save the pass', error);
    if (!data) throw new ActionError('That pass no longer exists.');
    revalidatePath('/checkin');
    return data as EntryPass;
  });
}

/** Pauses a pass (the card is turned away) or lets it in again. */
export async function setEntryPassActiveAction(id: string, active: boolean): Promise<ActionResult<EntryPass>> {
  return runAction('setEntryPassActive', async () => {
    const { tenant } = await actionTenant();
    const { data, error } = await getTenantDb(tenant)
      .from('entry_passes')
      .update({ is_active: z.boolean().parse(active) })
      .eq('id', idSchema.parse(id))
      .select(ENTRY_PASS_COLUMNS)
      .maybeSingle();
    if (error) dbError('Could not change the pass', error);
    if (!data) throw new ActionError('That pass no longer exists.');
    revalidatePath('/checkin');
    return data as EntryPass;
  });
}

/** Deletes a pass. Its past entries stay in the log, with the name they had. */
export async function deleteEntryPassAction(id: string): Promise<ActionResult> {
  return runAction('deleteEntryPass', async () => {
    const { tenant } = await actionTenant();
    const { error } = await getTenantDb(tenant).from('entry_passes').delete().eq('id', idSchema.parse(id));
    if (error) dbError('Could not delete the pass', error);
    revalidatePath('/checkin');
    return undefined;
  });
}

export async function listEntryLogsAction(): Promise<ActionResult<{ entries: EntryLog[]; todayCount: number }>> {
  return runAction('listEntryLogs', async () => {
    const { tenant } = await actionTenant();
    const db = getTenantDb(tenant);
    const [entries, todayCount] = await Promise.all([loadEntryLogs(db), countEntriesToday(db)]);
    return { entries, todayCount };
  });
}

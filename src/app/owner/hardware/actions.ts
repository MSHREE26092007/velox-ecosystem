'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { actionCardOwner } from '@/lib/platform/session';
import { normalizeCardCode } from '@/lib/validators/velox';

const SaveHardwareSchema = z.object({
  tenantId: z.string().uuid(),
  cardCode: z.string().trim().max(32).optional(),
  singleTapUrl: z.string().trim().max(300).optional(),
  doubleTapUrl: z.string().trim().max(300).optional(),
  longPressUrl: z.string().trim().max(300).optional(),
  ledPattern: z.enum(['emerald_pulse', 'gold_shimmer', 'triple_flash', 'stealth_off']),
  ledColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  einkModel: z.enum(['296x128_bw', '296x128_bwr', '400x300_bw', '400x300_bwr']),
  isLost: z.boolean(),
  lostMessage: z.string().trim().max(400).optional(),
  lostRewardNote: z.string().trim().max(200).optional(),
  lostContactHint: z.string().trim().max(200).optional(),
});

function cleanUrl(value?: string): string | null {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  return null;
}

export async function saveHardwareProfileAction(input: z.input<typeof SaveHardwareSchema>) {
  await actionCardOwner();
  const parsed = SaveHardwareSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Invalid hardware settings.' };
  const d = parsed.data;
  const code = d.cardCode ? normalizeCardCode(d.cardCode) || null : null;

  const { error } = await getControlPlaneAdmin()
    .from('card_hardware_profiles')
    .upsert(
      {
        tenant_id: d.tenantId,
        card_code: code,
        single_tap_url: cleanUrl(d.singleTapUrl),
        double_tap_url: cleanUrl(d.doubleTapUrl),
        long_press_url: cleanUrl(d.longPressUrl),
        led_pattern: d.ledPattern,
        led_color: d.ledColor,
        eink_model: d.einkModel,
        is_lost: d.isLost,
        lost_message: d.lostMessage || null,
        lost_reward_note: d.lostRewardNote || null,
        lost_contact_hint: d.lostContactHint || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'tenant_id' },
    );

  if (error) return { ok: false, error: error.message };
  revalidatePath('/owner/hardware');
  if (code) revalidatePath(`/lost/${code}`);
  return { ok: true };
}

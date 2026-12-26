export interface DiscountRuleInput {
  id: string;
  code: string;
  label: string;
  percent_off: number;
  min_amount_inr: number;
  active: boolean;
}

export function pickBestDiscount(
  rules: DiscountRuleInput[],
  orderAmountInr: number,
  explicitCode?: string
): { rule: DiscountRuleInput | null; savingsInr: number; finalAmountInr: number } {
  const eligible = rules.filter(
    (r) => r.active && orderAmountInr >= Number(r.min_amount_inr || 0)
  );
  let chosen: DiscountRuleInput | null = null;
  if (explicitCode?.trim()) {
    const code = explicitCode.trim().toUpperCase();
    chosen = eligible.find((r) => r.code.toUpperCase() === code) ?? null;
  } else {
    chosen = eligible.sort((a, b) => Number(b.percent_off) - Number(a.percent_off))[0] ?? null;
  }
  const savings = chosen ? Number(((orderAmountInr * Number(chosen.percent_off)) / 100).toFixed(2)) : 0;
  return {
    rule: chosen,
    savingsInr: savings,
    finalAmountInr: Math.max(0, Number((orderAmountInr - savings).toFixed(2))),
  };
}

export type CardMaterial = 'pvc' | 'bamboo' | 'metal' | 'gold_metal';
export type CardFinish = 'matte' | 'gloss' | 'brushed';

export const MATERIAL_PRICES_INR: Record<CardMaterial, { label: string; unitPrice: number }> = {
  pvc: { label: 'Matte PVC NFC Card', unitPrice: 499 },
  bamboo: { label: 'Eco Bamboo NFC Card', unitPrice: 799 },
  metal: { label: 'Laser-Engraved Metal Card', unitPrice: 1499 },
  gold_metal: { label: '24K Gold-Tone Metal Card', unitPrice: 1999 },
};

export function configureNfcOrder(params: {
  material: CardMaterial;
  finish: CardFinish;
  quantity: number;
  customQrPrinted: boolean;
  expressDelivery: boolean;
}) {
  const qty = Math.max(1, Math.min(1000, Math.floor(params.quantity)));
  const unitBase = MATERIAL_PRICES_INR[params.material].unitPrice;
  const finishAdd = params.finish === 'brushed' ? 150 : params.finish === 'gloss' ? 50 : 0;
  const qrAdd = params.customQrPrinted ? 80 : 0;
  const unitPrice = unitBase + finishAdd + qrAdd;
  const rawSubtotal = unitPrice * qty;

  // Real volume discount tiers
  const tierPct = qty >= 100 ? 25 : qty >= 50 ? 20 : qty >= 25 ? 15 : qty >= 10 ? 10 : qty >= 5 ? 5 : 0;
  const discount = Number(((rawSubtotal * tierPct) / 100).toFixed(2));
  const shipping = params.expressDelivery ? 199 : 0;
  const taxable = rawSubtotal - discount + shipping;
  const gst = Number((taxable * 0.18).toFixed(2));
  return {
    unitPrice,
    quantity: qty,
    subtotal: rawSubtotal,
    tierDiscountPct: tierPct,
    discount,
    shipping,
    taxable,
    gst,
    totalInr: Number((taxable + gst).toFixed(2)),
  };
}

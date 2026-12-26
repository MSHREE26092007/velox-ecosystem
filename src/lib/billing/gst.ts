// Pure Indian GST / MSME validation and quotation/invoice tax math.
// Contains zero framework or server imports so both server actions and unit tests use it directly.

export interface GstLineItemInput {
  name: string;
  hsn_code?: string;
  quantity: number;
  unit_price: number;
  discount_pct?: number;
  gst_rate?: number;
}

export interface GstComputedLineItem extends GstLineItemInput {
  gross: number;
  discount: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}

export interface GstDocumentTotals {
  items: GstComputedLineItem[];
  subtotal: number;
  discount_total: number;
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  grand_total: number;
}

export const GST_RATES = [0, 5, 12, 18, 28] as const;

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const UDYAM_REGEX = /^UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}$/;

export function normalizeTaxId(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidGstin(raw: string): boolean {
  return GSTIN_REGEX.test(normalizeTaxId(raw));
}

export function isValidUdyam(raw: string): boolean {
  return UDYAM_REGEX.test(normalizeTaxId(raw));
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Calculates Indian GST line items and document totals.
 * Intra-state splits tax equally into CGST + SGST; inter-state applies full IGST.
 */
export function computeGstDocument(params: {
  items: GstLineItemInput[];
  interState: boolean;
}): GstDocumentTotals {
  let subtotal = 0;
  let discountTotal = 0;
  let taxableTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  const computed: GstComputedLineItem[] = params.items.map((item) => {
    const qty = Math.max(0, Number.isFinite(item.quantity) ? item.quantity : 0);
    const unitPrice = Math.max(0, Number.isFinite(item.unit_price) ? item.unit_price : 0);
    const discountPct = Math.min(100, Math.max(0, Number.isFinite(item.discount_pct) ? item.discount_pct! : 0));
    const gstRate = Math.min(28, Math.max(0, Number.isFinite(item.gst_rate) ? item.gst_rate! : 0));

    const gross = round2(qty * unitPrice);
    const discount = round2((gross * discountPct) / 100);
    const taxable = round2(gross - discount);
    const tax = round2((taxable * gstRate) / 100);

    const cgst = params.interState ? 0 : round2(tax / 2);
    const sgst = params.interState ? 0 : round2(tax - cgst);
    const igst = params.interState ? tax : 0;
    const total = round2(taxable + cgst + sgst + igst);

    subtotal = round2(subtotal + gross);
    discountTotal = round2(discountTotal + discount);
    taxableTotal = round2(taxableTotal + taxable);
    cgstTotal = round2(cgstTotal + cgst);
    sgstTotal = round2(sgstTotal + sgst);
    igstTotal = round2(igstTotal + igst);

    return {
      name: item.name.trim(),
      hsn_code: item.hsn_code?.trim() || undefined,
      quantity: qty,
      unit_price: unitPrice,
      discount_pct: discountPct,
      gst_rate: gstRate,
      gross,
      discount,
      taxable,
      cgst,
      sgst,
      igst,
      total,
    };
  });

  return {
    items: computed,
    subtotal,
    discount_total: discountTotal,
    taxable_total: taxableTotal,
    cgst_total: cgstTotal,
    sgst_total: sgstTotal,
    igst_total: igstTotal,
    grand_total: round2(taxableTotal + cgstTotal + sgstTotal + igstTotal),
  };
}

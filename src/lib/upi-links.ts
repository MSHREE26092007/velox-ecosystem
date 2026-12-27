/**
 * Pure NPCI UPI deep-link builders (zero `@/` or external imports for Node unit tests).
 * Encodes spaces as `%20` (not `+`) so Paytm, GPay, and PhonePe parse payee name & notes reliably.
 */

export interface UpiLinkParams {
  upiId: string;
  payeeName: string;
  amount?: number;
  note?: string;
}

export interface UpiAppLinks {
  upi: string;
  gpay: string;
  phonepe: string;
  paytm: string;
}

export function buildUpiQueryString(params: UpiLinkParams): string {
  const search = new URLSearchParams({
    pa: params.upiId.trim(),
    pn: params.payeeName.trim() || 'Velox Merchant',
    cu: 'INR',
  });
  if (typeof params.amount === 'number' && Number.isFinite(params.amount) && params.amount > 0) {
    search.set('am', params.amount.toFixed(2));
  }
  if (params.note && params.note.trim()) {
    search.set('tn', params.note.trim().slice(0, 60));
  }
  return search.toString().replace(/\+/g, '%20');
}

export function buildUpiDeepLink(params: UpiLinkParams): string {
  return `upi://pay?${buildUpiQueryString(params)}`;
}

export function buildUpiAppLinks(params: UpiLinkParams): UpiAppLinks {
  const qs = buildUpiQueryString(params);
  return {
    upi: `upi://pay?${qs}`,
    gpay: `tez://upi/pay?${qs}`,
    phonepe: `phonepe://pay?${qs}`,
    paytm: `paytmmp://pay?${qs}`,
  };
}

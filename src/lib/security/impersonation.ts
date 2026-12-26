export interface ExistingBusinessIdentity {
  id: string;
  slug: string;
  full_name: string;
  business_name?: string | null;
  phone?: string | null;
  upi_id?: string | null;
  gst_number?: string | null;
}

export interface ImpersonationCandidate {
  slug?: string | null;
  full_name?: string | null;
  business_name?: string | null;
  phone?: string | null;
  upi_id?: string | null;
  gst_number?: string | null;
}

export interface ImpersonationMatch {
  matchedTenantId: string;
  matchedSlug: string;
  riskScore: number;
  reasons: string[];
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const tmp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[b.length];
}

function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  const maxLen = Math.max(a.length, b.length);
  return 1 - levenshtein(a, b) / maxLen;
}

function normalizePhone(phone: string | null | undefined): string {
  const digits = (phone ?? '').replace(/[^\d]/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
}

export function detectImpersonationRisks(
  candidate: ImpersonationCandidate,
  existing: ExistingBusinessIdentity[],
  minRisk = 45
): ImpersonationMatch[] {
  const cSlug = normalizeText(candidate.slug);
  const cBiz = normalizeText(candidate.business_name);
  const cName = normalizeText(candidate.full_name);
  const cPhone = normalizePhone(candidate.phone);
  const cUpi = (candidate.upi_id ?? '').trim().toLowerCase();
  const cGst = (candidate.gst_number ?? '').trim().toUpperCase();

  const matches: ImpersonationMatch[] = [];

  for (const row of existing) {
    let risk = 0;
    const reasons: string[] = [];

    const eSlug = normalizeText(row.slug);
    const eBiz = normalizeText(row.business_name);
    const eName = normalizeText(row.full_name);
    const ePhone = normalizePhone(row.phone);
    const eUpi = (row.upi_id ?? '').trim().toLowerCase();
    const eGst = (row.gst_number ?? '').trim().toUpperCase();

    if (cSlug && eSlug && cSlug !== eSlug) {
      const sim = similarity(cSlug, eSlug);
      if (sim >= 0.8) {
        risk += 45;
        reasons.push(`Lookalike card URL (${Math.round(sim * 100)}% similar to /c/${row.slug})`);
      }
    }

    if (cBiz && eBiz && cBiz.length >= 4 && eBiz.length >= 4) {
      const sim = similarity(cBiz, eBiz);
      if (sim >= 0.85) {
        risk += 45;
        reasons.push(`Duplicate/lookalike business name (${row.business_name})`);
      }
    }

    if (cName && eName && cName.length >= 6 && cName === eName && cBiz !== eBiz) {
      risk += 20;
      reasons.push(`Identical owner name (${row.full_name})`);
    }

    if (cPhone && ePhone && cPhone === ePhone) {
      risk += 40;
      reasons.push('Phone number already registered to another card');
    }

    if (cUpi && eUpi && cUpi === eUpi) {
      risk += 50;
      reasons.push('UPI ID already registered to another card');
    }

    if (cGst && eGst && cGst === eGst) {
      risk += 60;
      reasons.push(`GSTIN (${cGst}) already claimed by /c/${row.slug}`);
    }

    const capped = Math.min(100, risk);
    if (capped >= minRisk && reasons.length > 0) {
      matches.push({ matchedTenantId: row.id, matchedSlug: row.slug, riskScore: capped, reasons });
    }
  }

  return matches.sort((a, b) => b.riskScore - a.riskScore);
}

const CARD_CODE_REGEX = /^[A-HJKMNP-Z2-9]{8}$/;

function normalizeTagCardCode(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/[\s-]+/g, '');
  return CARD_CODE_REGEX.test(cleaned) ? cleaned : null;
}

/** Extracts a Velox card slug (/c/<slug>) or pre-written card code (/t/<code>) from an NDEF record. */
export function parseVeloxTagUrl(record: string): { kind: 'slug'; value: string } | { kind: 'code'; value: string } | null {
  const trimmed = record.trim();
  if (!trimmed) return null;
  let pathname: string;
  try {
    pathname = new URL(trimmed).pathname;
  } catch {
    if (!trimmed.startsWith('/')) return null;
    pathname = trimmed.split(/[?#]/)[0];
  }
  const slugMatch = pathname.match(/^\/c\/([a-z0-9](?:[a-z0-9-]*[a-z0-9])?)\/?$/i);
  if (slugMatch) return { kind: 'slug', value: slugMatch[1].toLowerCase() };
  const codeMatch = pathname.match(/^\/t\/([a-z0-9-]+)\/?$/i);
  if (codeMatch) {
    const normalized = normalizeTagCardCode(codeMatch[1]);
    if (normalized) return { kind: 'code', value: normalized };
  }
  return null;
}

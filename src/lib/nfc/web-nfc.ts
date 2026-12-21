import { getUtf8ByteLength, NTAG213_MAX_URL_BYTES } from '@/lib/validators/velox';

export interface WebNdefRecord {
  recordType: string;
  mediaType?: string;
  id?: string;
  data?: DataView;
  encoding?: string;
  lang?: string;
}

export interface WebNdefMessage {
  records: WebNdefRecord[];
}

export interface WebNdefReadingEvent extends Event {
  serialNumber: string;
  message: WebNdefMessage;
}

export interface WebNdefReader {
  onreading: ((event: WebNdefReadingEvent) => void) | null;
  onreadingerror: ((event: Event) => void) | null;
  scan: (options?: { signal?: AbortSignal }) => Promise<void>;
  write: (
    message: string | { records: Array<{ recordType: string; data: string }> },
    options?: { overwrite?: boolean; signal?: AbortSignal }
  ) => Promise<void>;
}

declare global {
  interface Window {
    NDEFReader?: new () => WebNdefReader;
  }
}

export function isWebNfcSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.NDEFReader === 'function';
}

export function normalizeCardUid(serialNumber: string): string {
  return serialNumber.trim().toUpperCase();
}

export function decodeNdefRecordText(record: WebNdefRecord): string {
  if (!record.data) return '';
  const bytes = new Uint8Array(record.data.buffer, record.data.byteOffset, record.data.byteLength);
  return new TextDecoder(record.encoding || 'utf-8').decode(bytes).trim();
}

export async function scanNfcTagOnce(options?: {
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<{ cardUid: string; records: string[] }> {
  if (!isWebNfcSupported() || !window.NDEFReader) {
    throw new Error('Web NFC (NDEFReader) is unavailable. Use Android Chrome or Samsung Internet over HTTPS.');
  }

  const ndef = new window.NDEFReader();
  const controller = new AbortController();
  const timeoutMs = options?.timeoutMs ?? 45_000;

  const forwardAbort = () => controller.abort(options?.signal?.reason);
  if (options?.signal) {
    if (options.signal.aborted) {
      throw new DOMException('NFC scan aborted.', 'AbortError');
    }
    options.signal.addEventListener('abort', forwardAbort, { once: true });
  }

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      controller.abort();
      reject(new Error('Timed out waiting for NFC card tap. Hold card steadily against the phone back.'));
    }, timeoutMs);

    const cleanup = () => {
      clearTimeout(timer);
      options?.signal?.removeEventListener('abort', forwardAbort);
      ndef.onreading = null;
      ndef.onreadingerror = null;
    };

    ndef.onreadingerror = () => {
      cleanup();
      controller.abort();
      reject(new Error('Failed to read NFC tag. Hold the card still and try again.'));
    };

    ndef.onreading = (event) => {
      const cardUid = normalizeCardUid(event.serialNumber || '');
      const records = (event.message?.records || []).map(decodeNdefRecordText).filter(Boolean);
      cleanup();
      controller.abort();
      if (!cardUid) {
        reject(new Error('NFC tag detected, but hardware serialNumber (card_uid) was empty.'));
        return;
      }
      resolve({ cardUid, records });
    };

    ndef.scan({ signal: controller.signal }).catch((err: unknown) => {
      cleanup();
      reject(err instanceof Error ? err : new Error('Unable to start NFC reader.'));
    });
  });
}

export async function writeAndVerifyNtag213Url(
  url: string,
  options?: { signal?: AbortSignal; onPhase?: (phase: 'writing' | 'verifying') => void }
): Promise<{ cardUid: string; verifiedUrl: string }> {
  const byteLength = getUtf8ByteLength(url);
  if (byteLength > NTAG213_MAX_URL_BYTES) {
    throw new Error(
      `URL exceeds NTAG213 ${NTAG213_MAX_URL_BYTES}-byte budget (${byteLength} bytes). Shorten the vendor slug.`
    );
  }

  // A card written with a localhost link would open nothing on visitors' phones. This only happens when
  // the site address setting is missing from the hosting settings, so refuse instead of writing it.
  const isLocal = (host: string) => host === 'localhost' || host.startsWith('127.') || host === '[::1]';
  if (isLocal(new URL(url).hostname) && !isLocal(window.location.hostname)) {
    throw new Error(
      'This card would get a localhost link that only works on a developer computer. Set NEXT_PUBLIC_SITE_URL in the hosting settings, redeploy, then write the card.'
    );
  }

  if (!isWebNfcSupported() || !window.NDEFReader) {
    throw new Error('Web NFC (NDEFReader) is unavailable on this browser.');
  }

  const ndef = new window.NDEFReader();
  options?.onPhase?.('writing');

  await ndef.write(
    {
      records: [{ recordType: 'url', data: url }],
    },
    { overwrite: true, signal: options?.signal }
  );

  options?.onPhase?.('verifying');
  const { cardUid, records } = await scanNfcTagOnce({
    timeoutMs: 15_000,
    signal: options?.signal,
  });

  const matchedUrl = records.find((r) => r === url || r.replace(/\/$/, '') === url.replace(/\/$/, ''));
  if (!matchedUrl) {
    throw new Error(
      `Write completed for UID ${cardUid}, but read-back verification saw [${records.join(', ') || 'empty'}] instead of ${url}.`
    );
  }

  return { cardUid, verifiedUrl: matchedUrl };
}

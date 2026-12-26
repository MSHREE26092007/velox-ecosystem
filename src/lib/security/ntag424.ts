import { createCipheriv, timingSafeEqual } from 'node:crypto';

const BLOCK_SIZE = 16;
const RB = Buffer.from('00000000000000000000000000000087', 'hex');

function aes128EcbEncrypt(key: Buffer, block: Buffer): Buffer {
  const cipher = createCipheriv('aes-128-ecb', key, null);
  cipher.setAutoPadding(false);
  return Buffer.concat([cipher.update(block), cipher.final()]);
}

function shiftLeft1(buf: Buffer): Buffer {
  const out = Buffer.alloc(BLOCK_SIZE);
  let overflow = 0;
  for (let i = BLOCK_SIZE - 1; i >= 0; i -= 1) {
    out[i] = ((buf[i] << 1) | overflow) & 0xff;
    overflow = (buf[i] & 0x80) ? 1 : 0;
  }
  return out;
}

function xorBlock(a: Buffer, b: Buffer): Buffer {
  const out = Buffer.alloc(BLOCK_SIZE);
  for (let i = 0; i < BLOCK_SIZE; i += 1) out[i] = a[i] ^ b[i];
  return out;
}

function generateSubkeys(key: Buffer): { k1: Buffer; k2: Buffer } {
  const l = aes128EcbEncrypt(key, Buffer.alloc(BLOCK_SIZE));
  let k1 = shiftLeft1(l);
  if (l[0] & 0x80) k1 = xorBlock(k1, RB);
  let k2 = shiftLeft1(k1);
  if (k1[0] & 0x80) k2 = xorBlock(k2, RB);
  return { k1, k2 };
}

/** RFC 4493 AES-128 CMAC over arbitrary-length message bytes. */
export function aes128Cmac(keyHex: string, message: Buffer): Buffer {
  const key = Buffer.from(keyHex.trim(), 'hex');
  if (key.length !== 16) throw new Error('AES-128 key must be exactly 16 bytes (32 hex chars).');

  const { k1, k2 } = generateSubkeys(key);
  const blockCount = message.length === 0 ? 1 : Math.ceil(message.length / BLOCK_SIZE);
  const lastComplete = message.length > 0 && message.length % BLOCK_SIZE === 0;

  const lastBlock = Buffer.alloc(BLOCK_SIZE);
  if (lastComplete) {
    message.subarray((blockCount - 1) * BLOCK_SIZE).copy(lastBlock);
  } else {
    const start = (blockCount - 1) * BLOCK_SIZE;
    const rem = message.subarray(start);
    rem.copy(lastBlock);
    lastBlock[rem.length] = 0x80;
  }
  const mLast = xorBlock(lastBlock, lastComplete ? k1 : k2);

  let x: Buffer = Buffer.alloc(BLOCK_SIZE);
  for (let i = 0; i < blockCount - 1; i += 1) {
    const m = message.subarray(i * BLOCK_SIZE, (i + 1) * BLOCK_SIZE);
    x = aes128EcbEncrypt(key, xorBlock(x, m));
  }
  return aes128EcbEncrypt(key, xorBlock(x, mLast));
}

/**
 * Verifies an NXP NTAG 424 DNA SDM/SUN tap signature (truncated 8-byte CMAC, odd-indexed bytes)
 * and enforces strictly monotonic replay counter checking.
 */
export function verifyNtag424SunTap(params: {
  aesKeyHex: string;
  piccUidHex: string;
  readCounter: number;
  receivedCmacHex: string;
  lastCounter: number;
  customPayload?: Buffer;
}): { authentic: boolean; replay: boolean; expectedCmacHex: string } {
  if (params.readCounter <= params.lastCounter) {
    return { authentic: false, replay: true, expectedCmacHex: '' };
  }
  const uidBytes = Buffer.from(params.piccUidHex.trim(), 'hex');
  if (uidBytes.length !== 7) throw new Error('NTAG 424 DNA UID must be 7 bytes (14 hex chars).');

  // NTAG 424 DNA SV2 session MAC derivation: 3C C3 00 01 00 80 || UID(7) || CtrLE(3)
  const ctr = Buffer.alloc(3);
  ctr.writeUIntLE(params.readCounter, 0, 3);
  const sv2 = Buffer.concat([Buffer.from('3cc300010080', 'hex'), uidBytes, ctr]);
  const sesMacKey = aes128Cmac(params.aesKeyHex, sv2);

  const fullMac = aes128Cmac(sesMacKey.toString('hex'), params.customPayload ?? Buffer.alloc(0));
  // Truncated CMAC per AN12196: odd-indexed bytes [1,3,5,7,9,11,13,15]
  const truncated = Buffer.from([
    fullMac[1], fullMac[3], fullMac[5], fullMac[7],
    fullMac[9], fullMac[11], fullMac[13], fullMac[15],
  ]);
  const expectedHex = truncated.toString('hex').toUpperCase();
  const actualBuf = Buffer.from(params.receivedCmacHex.trim(), 'hex');
  const authentic = actualBuf.length === truncated.length && timingSafeEqual(actualBuf, truncated);
  return { authentic, replay: false, expectedCmacHex: expectedHex };
}

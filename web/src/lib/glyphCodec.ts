import { getAddress, isAddress, parseUnits, type Address, type Hex } from 'viem';

export const GLYPH_PREFIX = 'glyph1:';
export const GLYPH_REQUEST_PREFIX = 'glyphreq1:';
export const GLYPH_VERSION = 1;
export const GLYPH_BYTE_LENGTH = 186;
const ZERO_ADDR = '0x0000000000000000000000000000000000000000';

const MAX_UINT96 = (1n << 96n) - 1n;
const MAX_UINT64 = (1n << 64n) - 1n;
const MAX_UINT48 = (1n << 48n) - 1n;

export interface SignedGlyph {
  version: number;
  from: Address;
  merchant: Address;
  amount: bigint;
  maxRelayerFee: bigint;
  validAfter: bigint;
  validBefore: bigint;
  memoHash: Hex;
  salt: Hex;
  v: number;
  r: Hex;
  s: Hex;
}

export interface GlyphRequest {
  merchant: Address;
  amount: bigint;
  maxRelayerFee: bigint;
  ttlSeconds: number;
  memo: string;
}

export interface GlyphByteSlice {
  offset: string;
  size: number;
  field: string;
  hex: string;
  summary: string;
}

function hexToBytes(hex: string, expectedBytes: number, label: string): Uint8Array {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  if (clean.length !== expectedBytes * 2 || !/^[0-9a-fA-F]+$/.test(clean)) {
    throw new Error(`${label} must be ${expectedBytes} bytes`);
  }
  const out = new Uint8Array(expectedBytes);
  for (let i = 0; i < expectedBytes; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): Hex {
  let out = '0x';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out as Hex;
}

function writeUintBE(buf: Uint8Array, offset: number, size: number, value: bigint, max: bigint, label: string) {
  if (value < 0n || value > max) {
    throw new Error(`${label} out of uint${size * 8} bounds`);
  }
  let v = value;
  for (let i = size - 1; i >= 0; i--) {
    buf[offset + i] = Number(v & 0xffn);
    v >>= 8n;
  }
}

function readUintBE(buf: Uint8Array, offset: number, size: number): bigint {
  let result = 0n;
  for (let i = 0; i < size; i++) {
    result = (result << 8n) | BigInt(buf[offset + i]);
  }
  return result;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): Uint8Array {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

/**
 * Packs a signed Glyph payment authorization into the exact 186-byte binary buffer
 * prefixed with `glyph1:` (~255 characters total).
 */
export function encodeGlyph(glyph: SignedGlyph): string {
  if (glyph.version !== GLYPH_VERSION) {
    throw new Error(`Unsupported glyph version ${glyph.version}`);
  }
  if (glyph.amount <= 0n) {
    throw new Error('Payment amount must be greater than zero');
  }
  const normalizedV = glyph.v < 27 ? glyph.v + 27 : glyph.v;
  if (normalizedV !== 27 && normalizedV !== 28) {
    throw new Error(`Invalid signature recovery byte v=${glyph.v}`);
  }

  const from = getAddress(glyph.from);
  const merchant = getAddress(glyph.merchant);

  const buf = new Uint8Array(GLYPH_BYTE_LENGTH);
  buf[0] = GLYPH_VERSION;
  buf.set(hexToBytes(from, 20, 'from'), 1);
  buf.set(hexToBytes(merchant, 20, 'merchant'), 21);
  writeUintBE(buf, 41, 12, glyph.amount, MAX_UINT96, 'amount');
  writeUintBE(buf, 53, 8, glyph.maxRelayerFee, MAX_UINT64, 'maxRelayerFee');
  writeUintBE(buf, 61, 6, glyph.validAfter, MAX_UINT48, 'validAfter');
  writeUintBE(buf, 67, 6, glyph.validBefore, MAX_UINT48, 'validBefore');
  buf.set(hexToBytes(glyph.memoHash, 32, 'memoHash'), 73);
  buf.set(hexToBytes(glyph.salt, 16, 'salt'), 105);
  buf.set(hexToBytes(glyph.r, 32, 'r'), 121);
  buf.set(hexToBytes(glyph.s, 32, 's'), 153);
  buf[185] = normalizedV;

  return `${GLYPH_PREFIX}${toBase64Url(buf)}`;
}

/**
 * Decodes a `glyph1:` Base64URL string into a validated 186-byte SignedGlyph.
 */
export function decodeGlyph(raw: string): SignedGlyph {
  const trimmed = raw.trim();
  if (!trimmed.startsWith(GLYPH_PREFIX)) {
    throw new Error('Invalid payload: missing glyph1: prefix');
  }
  const body = trimmed.slice(GLYPH_PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(body)) {
    throw new Error('Invalid Base64URL characters in glyph1 payload');
  }

  const buf = fromBase64Url(body);
  if (buf.length !== GLYPH_BYTE_LENGTH) {
    throw new Error(`Invalid binary length: expected ${GLYPH_BYTE_LENGTH} bytes, got ${buf.length}`);
  }

  const version = buf[0];
  if (version !== GLYPH_VERSION) {
    throw new Error(`Unsupported glyph version: ${version}`);
  }

  const v = buf[185];
  if (v !== 27 && v !== 28) {
    throw new Error(`Invalid signature recovery byte v=${v}`);
  }

  const from = getAddress(bytesToHex(buf.subarray(1, 21)));
  const merchant = getAddress(bytesToHex(buf.subarray(21, 41)));
  const amount = readUintBE(buf, 41, 12);
  const maxRelayerFee = readUintBE(buf, 53, 8);
  const validAfter = readUintBE(buf, 61, 6);
  const validBefore = readUintBE(buf, 67, 6);
  const memoHash = bytesToHex(buf.subarray(73, 105));
  const salt = bytesToHex(buf.subarray(105, 121));
  const r = bytesToHex(buf.subarray(121, 153));
  const s = bytesToHex(buf.subarray(153, 185));

  if (amount <= 0n) {
    throw new Error('Decoded glyph amount cannot be zero');
  }

  return {
    version,
    from,
    merchant,
    amount,
    maxRelayerFee,
    validAfter,
    validBefore,
    memoHash,
    salt,
    v,
    r,
    s,
  };
}

/**
 * Returns byte-by-byte inspection metadata for the 186-byte packet inspector UI.
 */
export function inspectGlyphBytes(raw: string): GlyphByteSlice[] {
  const trimmed = raw.trim();
  if (!trimmed.startsWith(GLYPH_PREFIX)) {
    throw new Error('Missing glyph1: prefix');
  }
  const buf = fromBase64Url(trimmed.slice(GLYPH_PREFIX.length));
  if (buf.length !== GLYPH_BYTE_LENGTH) {
    throw new Error(`Expected ${GLYPH_BYTE_LENGTH} bytes`);
  }
  const decoded = decodeGlyph(trimmed);
  return [
    { offset: '0..0', size: 1, field: 'version', hex: bytesToHex(buf.subarray(0, 1)), summary: `v${decoded.version}` },
    { offset: '1..20', size: 20, field: 'from', hex: bytesToHex(buf.subarray(1, 21)), summary: decoded.from },
    { offset: '21..40', size: 20, field: 'merchant', hex: bytesToHex(buf.subarray(21, 41)), summary: decoded.merchant },
    { offset: '41..52', size: 12, field: 'amount', hex: bytesToHex(buf.subarray(41, 53)), summary: decoded.amount.toString() },
    { offset: '53..60', size: 8, field: 'maxRelayerFee', hex: bytesToHex(buf.subarray(53, 61)), summary: decoded.maxRelayerFee.toString() },
    { offset: '61..66', size: 6, field: 'validAfter', hex: bytesToHex(buf.subarray(61, 67)), summary: decoded.validAfter.toString() },
    { offset: '67..72', size: 6, field: 'validBefore', hex: bytesToHex(buf.subarray(67, 73)), summary: decoded.validBefore.toString() },
    { offset: '73..104', size: 32, field: 'memoHash', hex: decoded.memoHash, summary: 'keccak256(memo)' },
    { offset: '105..120', size: 16, field: 'salt', hex: decoded.salt, summary: '128-bit CSPRNG' },
    { offset: '121..185', size: 65, field: 'signature', hex: bytesToHex(buf.subarray(121, 186)), summary: `r + s + v(${decoded.v})` },
  ];
}

/**
 * Encodes a merchant POS payment request into `glyphreq1:<merchant>:<amount>:<maxFee>:<ttlSeconds>:<memo>`.
 */
export function encodeGlyphRequest(req: GlyphRequest): string {
  const merchant = getAddress(req.merchant);
  if (merchant === ZERO_ADDR) throw new Error('Merchant address cannot be the zero address');
  if (req.amount <= 0n) throw new Error('Request amount must be > 0');
  if (req.maxRelayerFee < 0n) throw new Error('Max fee cannot be negative');
  if (req.maxRelayerFee >= req.amount) {
    throw new Error('Max relayer fee must be strictly less than request amount');
  }
  if (!Number.isFinite(req.ttlSeconds) || req.ttlSeconds <= 0) {
    throw new Error('TTL must be > 0 seconds');
  }
  const safeMemo = encodeURIComponent(req.memo.trim());
  return `${GLYPH_REQUEST_PREFIX}${merchant}:${req.amount.toString()}:${req.maxRelayerFee.toString()}:${Math.floor(req.ttlSeconds)}:${safeMemo}`;
}

/**
 * Decodes `glyphreq1:<merchant>:<amount>:<maxFee>:<ttlSeconds>:<memo>`.
 * Accepts integer base units (default) or decimal numbers when `decimals` is provided.
 */
export function decodeGlyphRequest(raw: string, decimals = 6): GlyphRequest {
  const trimmed = raw.trim();
  if (!trimmed.startsWith(GLYPH_REQUEST_PREFIX)) {
    throw new Error('Invalid request QR: missing glyphreq1: prefix');
  }
  const rest = trimmed.slice(GLYPH_REQUEST_PREFIX.length);
  const parts = rest.split(':');
  if (parts.length < 5) {
    throw new Error('Malformed glyphreq1 URI');
  }

  const [merchantRaw, amountRaw, maxFeeRaw, ttlRaw, ...memoParts] = parts;
  if (!isAddress(merchantRaw) || getAddress(merchantRaw) === ZERO_ADDR) {
    throw new Error('Invalid or zero merchant address in request URI');
  }

  const parseTokenField = (val: string, field: string): bigint => {
    if (/^\d+$/.test(val)) return BigInt(val);
    if (/^\d+\.\d+$/.test(val)) return parseUnits(val, decimals);
    throw new Error(`Invalid ${field} in request URI`);
  };

  const amount = parseTokenField(amountRaw, 'amount');
  const maxRelayerFee = parseTokenField(maxFeeRaw, 'maxRelayerFee');
  if (amount <= 0n) {
    throw new Error('Request amount must be greater than zero');
  }
  if (maxRelayerFee < 0n || maxRelayerFee >= amount) {
    throw new Error('Request maxRelayerFee must be non-negative and less than amount');
  }
  const ttlSeconds = Number(ttlRaw);
  if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
    throw new Error('Invalid ttlSeconds in request URI');
  }

  let memo = memoParts.join(':');
  try {
    memo = decodeURIComponent(memo);
  } catch {
    // Keep raw memo if not URI-encoded
  }

  return {
    merchant: getAddress(merchantRaw),
    amount,
    maxRelayerFee,
    ttlSeconds: Math.floor(ttlSeconds),
    memo,
  };
}

import {
  encodeAbiParameters,
  getAddress,
  keccak256,
  parseAbiParameters,
  parseSignature,
  toBytes,
  toHex,
  verifyTypedData,
  type Address,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { decodeGlyph, encodeGlyph, GLYPH_VERSION, type SignedGlyph } from './glyphCodec';
import { ZERO_ADDRESS, type Eip712DomainCache } from './networks';

export const GLYPH_TAG = keccak256(toHex('GLYPH_EIP3009_V1'));
export const CLOCK_SKEW_GRACE_SECONDS = 300; // 5-minute buffer per Section 8

export const RECEIVE_WITH_AUTHORIZATION_TYPES = {
  ReceiveWithAuthorization: [
    { name: 'from', type: 'address' },
    { name: 'to', type: 'address' },
    { name: 'value', type: 'uint256' },
    { name: 'validAfter', type: 'uint256' },
    { name: 'validBefore', type: 'uint256' },
    { name: 'nonce', type: 'bytes32' },
  ],
} as const;

export const CANCEL_AUTHORIZATION_TYPES = {
  CancelAuthorization: [
    { name: 'authorizer', type: 'address' },
    { name: 'nonce', type: 'bytes32' },
  ],
} as const;

export function computeMemoHash(memo: string): Hex {
  return keccak256(toBytes(memo));
}

export function generateSalt16(): Hex {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return toHex(bytes);
}

export function generateNonce32(): Hex {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return toHex(bytes);
}

/**
 * Computes the Deterministic Commitment Nonce:
 * keccak256(abi.encode(GLYPH_TAG, merchant, maxRelayerFee, memoHash, salt))
 * Bit-identical to GlyphRouter.computeCommitmentNonce().
 */
export function computeCommitmentNonce(params: {
  merchant: Address;
  maxRelayerFee: bigint;
  memoHash: Hex;
  salt: Hex;
}): Hex {
  const encoded = encodeAbiParameters(
    parseAbiParameters('bytes32, address, uint256, bytes32, bytes16'),
    [
      GLYPH_TAG,
      getAddress(params.merchant),
      params.maxRelayerFee,
      params.memoHash,
      params.salt,
    ]
  );
  return keccak256(encoded);
}

/**
 * Bit-identical to GlyphRouter.computeReceiptId(from, nonce).
 */
export function computeReceiptId(from: Address, nonce: Hex): Hex {
  const encoded = encodeAbiParameters(parseAbiParameters('address, bytes32'), [
    getAddress(from),
    nonce,
  ]);
  return keccak256(encoded);
}

export interface SignOfflineParams {
  pocketPrivateKey: Hex;
  merchant: Address;
  amount: bigint;
  maxRelayerFee: bigint;
  memo: string;
  ttlSeconds?: number;
  nowSec?: number;
  salt?: Hex;
  routerAddress: Address;
  domain: Eip712DomainCache;
}

export interface SignOfflineResult {
  glyphString: string;
  glyph: SignedGlyph;
  commitmentNonce: Hex;
  receiptId: Hex;
  memo: string;
  signingLatencyMs: number;
}

/**
 * Signs an EIP-3009 ReceiveWithAuthorization in local memory with 0 RPC calls.
 */
export async function signOfflineGlyph(params: SignOfflineParams): Promise<SignOfflineResult> {
  const start = performance.now();
  const account = privateKeyToAccount(params.pocketPrivateKey);
  const merchant = getAddress(params.merchant);
  const routerAddress = getAddress(params.routerAddress);
  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  const ttl = params.ttlSeconds ?? 3600;

  if (merchant === ZERO_ADDRESS) {
    throw new Error('Merchant address cannot be the zero address');
  }
  if (routerAddress === ZERO_ADDRESS) {
    throw new Error('GlyphRouter address cannot be the zero address');
  }
  if (params.amount <= 0n) {
    throw new Error('Amount must be greater than zero');
  }
  if (params.maxRelayerFee < 0n) {
    throw new Error('Max relayer fee cannot be negative');
  }
  if (params.maxRelayerFee >= params.amount) {
    throw new Error('Max relayer fee must be strictly less than payment amount');
  }
  if (!Number.isFinite(ttl)) {
    throw new Error('Invalid validity window TTL');
  }

  const validAfter = BigInt(Math.max(0, nowSec - CLOCK_SKEW_GRACE_SECONDS));
  const validBefore = BigInt(nowSec + ttl);
  const memoHash = computeMemoHash(params.memo);
  const salt = params.salt ?? generateSalt16();

  const commitmentNonce = computeCommitmentNonce({
    merchant,
    maxRelayerFee: params.maxRelayerFee,
    memoHash,
    salt,
  });

  const sigHex = await account.signTypedData({
    domain: {
      name: params.domain.name,
      version: params.domain.version,
      chainId: params.domain.chainId,
      verifyingContract: getAddress(params.domain.verifyingContract),
    },
    types: RECEIVE_WITH_AUTHORIZATION_TYPES,
    primaryType: 'ReceiveWithAuthorization',
    message: {
      from: account.address,
      to: routerAddress,
      value: params.amount,
      validAfter,
      validBefore,
      nonce: commitmentNonce,
    },
  });

  const parsed = parseSignature(sigHex);
  const v = Number(parsed.v ?? (parsed.yParity === 0 ? 27n : 28n));

  const glyph: SignedGlyph = {
    version: GLYPH_VERSION,
    from: account.address,
    merchant,
    amount: params.amount,
    maxRelayerFee: params.maxRelayerFee,
    validAfter,
    validBefore,
    memoHash,
    salt,
    v,
    r: parsed.r,
    s: parsed.s,
  };

  const glyphString = encodeGlyph(glyph);
  const receiptId = computeReceiptId(account.address, commitmentNonce);
  const signingLatencyMs = Math.max(0.1, Number((performance.now() - start).toFixed(2)));

  return {
    glyphString,
    glyph,
    commitmentNonce,
    receiptId,
    memo: params.memo,
    signingLatencyMs,
  };
}

export interface OfflineVerificationResult {
  valid: boolean;
  glyph: SignedGlyph;
  commitmentNonce: Hex;
  receiptId: Hex;
  checks: {
    formatValid: boolean;
    signatureValid: boolean;
    merchantMatch: boolean;
    timeValid: boolean;
    nonceUnique: boolean;
  };
  failureReasons: string[];
  verifiedLatencyMs: number;
}

/**
 * Local Cryptographic Verification Algorithm (Section 6.1) with 0 RPC calls.
 */
export async function verifyGlyphOffline(params: {
  glyphString: string;
  expectedMerchant?: Address;
  requireMerchant?: boolean;
  routerAddress: Address;
  domain: Eip712DomainCache;
  existingNonces: Set<string>;
  nowSec?: number;
}): Promise<OfflineVerificationResult> {
  const start = performance.now();
  const glyph = decodeGlyph(params.glyphString);
  const nowSec = BigInt(params.nowSec ?? Math.floor(Date.now() / 1000));

  const commitmentNonce = computeCommitmentNonce({
    merchant: glyph.merchant,
    maxRelayerFee: glyph.maxRelayerFee,
    memoHash: glyph.memoHash,
    salt: glyph.salt,
  });
  const receiptId = computeReceiptId(glyph.from, commitmentNonce);

  const signatureBytes = (`0x${glyph.r.slice(2)}${glyph.s.slice(2)}${glyph.v
    .toString(16)
    .padStart(2, '0')}`) as Hex;

  // Enforce the exact protocol invariants that GlyphRouter._settle enforces on-chain
  const fromNonZero = getAddress(glyph.from) !== ZERO_ADDRESS;
  const merchantNonZero = getAddress(glyph.merchant) !== ZERO_ADDRESS;
  const amountPositive = glyph.amount > 0n;
  const feeWithinAmount = glyph.maxRelayerFee >= 0n && glyph.maxRelayerFee < glyph.amount;
  const windowOrdered = glyph.validAfter < glyph.validBefore;
  const formatValid =
    fromNonZero && merchantNonZero && amountPositive && feeWithinAmount && windowOrdered;

  let signatureValid = false;
  try {
    signatureValid = await verifyTypedData({
      address: glyph.from,
      domain: {
        name: params.domain.name,
        version: params.domain.version,
        chainId: params.domain.chainId,
        verifyingContract: getAddress(params.domain.verifyingContract),
      },
      types: RECEIVE_WITH_AUTHORIZATION_TYPES,
      primaryType: 'ReceiveWithAuthorization',
      message: {
        from: glyph.from,
        to: getAddress(params.routerAddress),
        value: glyph.amount,
        validAfter: glyph.validAfter,
        validBefore: glyph.validBefore,
        nonce: commitmentNonce,
      },
      signature: signatureBytes,
    });
  } catch {
    signatureValid = false;
  }

  const merchantMatch = params.expectedMerchant
    ? getAddress(glyph.merchant) === getAddress(params.expectedMerchant)
    : !params.requireMerchant;
  const timeValid = glyph.validAfter < nowSec && nowSec < glyph.validBefore;
  const nonceUnique = !params.existingNonces.has(commitmentNonce.toLowerCase());

  const failureReasons: string[] = [];
  if (!fromNonZero) {
    failureReasons.push('Buyer address (from) cannot be the zero address.');
  }
  if (!merchantNonZero) {
    failureReasons.push('Merchant address cannot be the zero address.');
  }
  if (!amountPositive) {
    failureReasons.push('Payment amount must be greater than zero.');
  }
  if (!feeWithinAmount) {
    failureReasons.push('maxRelayerFee must be strictly less than payment amount.');
  }
  if (!windowOrdered) {
    failureReasons.push('Invalid validity window (validAfter >= validBefore).');
  }
  if (!signatureValid) {
    failureReasons.push(
      'EIP-712 signature failed ecrecover against cached tUSD8 domain and GlyphRouter.'
    );
  }
  if (!merchantMatch) {
    if (!params.expectedMerchant && params.requireMerchant) {
      failureReasons.push(
        'POS Receiving Merchant Address is not configured. Set your merchant address before accepting payments.'
      );
    } else {
      failureReasons.push(
        `Merchant mismatch: glyph commits to ${glyph.merchant}, expected ${params.expectedMerchant}.`
      );
    }
  }
  if (!timeValid) {
    if (nowSec <= glyph.validAfter) {
      failureReasons.push('Authorization is not yet valid (validAfter > local clock).');
    } else {
      failureReasons.push('Authorization has expired (validBefore <= local clock).');
    }
  }
  if (!nonceUnique) {
    failureReasons.push('Duplicate commitmentNonce detected in local IndexedDB queue.');
  }

  const valid = formatValid && signatureValid && merchantMatch && timeValid && nonceUnique;
  const verifiedLatencyMs = Math.max(0.1, Number((performance.now() - start).toFixed(2)));

  return {
    valid,
    glyph,
    commitmentNonce,
    receiptId,
    checks: {
      formatValid,
      signatureValid,
      merchantMatch,
      timeValid,
      nonceUnique,
    },
    failureReasons,
    verifiedLatencyMs,
  };
}

/**
 * Signs an EIP-3009 CancelAuthorization(authorizer, nonce) in local memory so any
 * gas-funded wallet/relayer can cancel an unused Pocket Key glyph with 0 gas in the Pocket Key.
 */
export async function signCancelAuthorizationOffline(params: {
  pocketPrivateKey: Hex;
  nonce: Hex;
  domain: Eip712DomainCache;
}): Promise<{ authorizer: Address; nonce: Hex; v: number; r: Hex; s: Hex }> {
  const account = privateKeyToAccount(params.pocketPrivateKey);
  const sigHex = await account.signTypedData({
    domain: {
      name: params.domain.name,
      version: params.domain.version,
      chainId: params.domain.chainId,
      verifyingContract: getAddress(params.domain.verifyingContract),
    },
    types: CANCEL_AUTHORIZATION_TYPES,
    primaryType: 'CancelAuthorization',
    message: {
      authorizer: account.address,
      nonce: params.nonce,
    },
  });

  const parsed = parseSignature(sigHex);
  const v = Number(parsed.v ?? (parsed.yParity === 0 ? 27n : 28n));
  return {
    authorizer: account.address,
    nonce: params.nonce,
    v,
    r: parsed.r,
    s: parsed.s,
  };
}

/**
 * Signs a direct EIP-3009 ReceiveWithAuthorization from Pocket Key to `to` (e.g. connected MetaMask),
 * enabling 0-gas sweep/withdraw from the Pocket Key back to the user's primary wallet.
 */
export async function signDirectReceiveAuthorizationOffline(params: {
  pocketPrivateKey: Hex;
  to: Address;
  amount: bigint;
  domain: Eip712DomainCache;
  ttlSeconds?: number;
  nowSec?: number;
  nonce?: Hex;
}): Promise<{
  from: Address;
  to: Address;
  value: bigint;
  validAfter: bigint;
  validBefore: bigint;
  nonce: Hex;
  v: number;
  r: Hex;
  s: Hex;
}> {
  if (params.amount <= 0n) {
    throw new Error('Withdraw amount must be greater than zero');
  }
  const account = privateKeyToAccount(params.pocketPrivateKey);
  const to = getAddress(params.to);
  if (to === ZERO_ADDRESS) {
    throw new Error('Withdraw recipient address cannot be the zero address');
  }
  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  const validAfter = BigInt(Math.max(0, nowSec - CLOCK_SKEW_GRACE_SECONDS));
  const validBefore = BigInt(nowSec + (params.ttlSeconds ?? 1800));
  const nonce = params.nonce ?? generateNonce32();

  const sigHex = await account.signTypedData({
    domain: {
      name: params.domain.name,
      version: params.domain.version,
      chainId: params.domain.chainId,
      verifyingContract: getAddress(params.domain.verifyingContract),
    },
    types: RECEIVE_WITH_AUTHORIZATION_TYPES,
    primaryType: 'ReceiveWithAuthorization',
    message: {
      from: account.address,
      to,
      value: params.amount,
      validAfter,
      validBefore,
      nonce,
    },
  });

  const parsed = parseSignature(sigHex);
  const v = Number(parsed.v ?? (parsed.yParity === 0 ? 27n : 28n));
  return {
    from: account.address,
    to,
    value: params.amount,
    validAfter,
    validBefore,
    nonce,
    v,
    r: parsed.r,
    s: parsed.s,
  };
}

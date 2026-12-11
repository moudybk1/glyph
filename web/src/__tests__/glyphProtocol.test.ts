import { describe, expect, it } from 'vitest';
import {
  createPublicClient,
  createWalletClient,
  decodeEventLog,
  encodeAbiParameters,
  encodeErrorResult,
  getAddress,
  http,
  keccak256,
  toBytes,
  type Address,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import {
  decodeGlyph,
  decodeGlyphRequest,
  encodeGlyph,
  encodeGlyphRequest,
  GLYPH_BYTE_LENGTH,
  inspectGlyphBytes,
} from '../lib/glyphCodec';
import { formatTimestamp, formatTokenAmount } from '../lib/format';
import {
  buildAppSubdomainUrl,
  buildLandingDomainUrl,
  resolveRoute,
} from '../lib/routing';
import { computeActiveOfflineSpent, type SignedOutboxRecord } from '../lib/pocketKey';
import {
  computeCommitmentNonce,
  signCancelAuthorizationOffline,
  signDirectReceiveAuthorizationOffline,
  signOfflineGlyph,
  verifyGlyphOffline,
} from '../lib/eip3009';
import {
  assertReceiptSucceeded,
  buildLogBlockRanges,
  checkGlyphOnChainPreflight,
  chunkBatchItems,
  decodeBatchFailureReason,
  fetchSettledReceiptsFromRpc,
  MAX_BATCH_SETTLE_SIZE,
  settleBatchOnChain,
} from '../lib/settlement';
import {
  ERC3009_ABI,
  GLYPH_ROUTER_ABI,
  LOCAL_ANVIL_NETWORK,
  ZERO_ADDRESS,
} from '../lib/networks';

const BUYER_PK =
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80' as Hex; // Anvil #0
const MERCHANT_PK =
  '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d' as Hex; // Anvil #1
const RELAYER_PK =
  '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a' as Hex; // Anvil #2

const BUYER_ADDR = privateKeyToAccount(BUYER_PK).address;
const MERCHANT_ADDR = privateKeyToAccount(MERCHANT_PK).address;
const RELAYER_ADDR = privateKeyToAccount(RELAYER_PK).address;

describe('Glyph 186-byte binary codec & local EIP-3009 cryptography', () => {
  it('encodes and decodes a 186-byte glyph1: payload with uint96/uint64/uint48 precision', async () => {
    const domain = {
      name: 'tUSD8',
      version: '2',
      chainId: 44005,
      verifyingContract: '0x456569838f1d43009A91ebA4263147Afd7233483' as Address,
    };
    const routerAddress = '0x1111111111111111111111111111111111111111' as Address;
    const nowSec = 1_790_000_000;

    const signed = await signOfflineGlyph({
      pocketPrivateKey: BUYER_PK,
      merchant: MERCHANT_ADDR,
      amount: 123_456_789_012_345n, // exceeds 32-bit and 48-bit JS bitwise shifts
      maxRelayerFee: 5_000_000_000n,
      memo: 'Flight 787: Seat 12A',
      ttlSeconds: 3600,
      nowSec,
      routerAddress,
      domain,
    });

    expect(signed.glyphString.startsWith('glyph1:')).toBe(true);
    expect(signed.glyphString.length).toBe(255); // 7 ("glyph1:") + 248 (186 B base64url)

    const decoded = decodeGlyph(signed.glyphString);
    expect(decoded.from).toBe(BUYER_ADDR);
    expect(decoded.merchant).toBe(MERCHANT_ADDR);
    expect(decoded.amount).toBe(123_456_789_012_345n);
    expect(decoded.maxRelayerFee).toBe(5_000_000_000n);
    expect(decoded.validAfter).toBe(BigInt(nowSec - 300));
    expect(decoded.validBefore).toBe(BigInt(nowSec + 3600));
    expect(decoded.memoHash).toBe(keccak256(toBytes('Flight 787: Seat 12A')));
    expect([27, 28]).toContain(decoded.v);

    const slices = inspectGlyphBytes(signed.glyphString);
    const totalBytes = slices.reduce((sum, s) => sum + s.size, 0);
    expect(totalBytes).toBe(GLYPH_BYTE_LENGTH);

    // Local 0-RPC verification passes
    const verified = await verifyGlyphOffline({
      glyphString: signed.glyphString,
      expectedMerchant: MERCHANT_ADDR,
      routerAddress,
      domain,
      existingNonces: new Set(),
      nowSec,
    });
    expect(verified.valid).toBe(true);
    expect(verified.checks.signatureValid).toBe(true);
    expect(verified.checks.merchantMatch).toBe(true);
    expect(verified.checks.timeValid).toBe(true);
    expect(verified.checks.nonceUnique).toBe(true);

    // Tampered merchant fails verification
    const tampered = { ...decoded, merchant: BUYER_ADDR };
    const tamperedStr = encodeGlyph(tampered);
    const badVerify = await verifyGlyphOffline({
      glyphString: tamperedStr,
      expectedMerchant: MERCHANT_ADDR,
      routerAddress,
      domain,
      existingNonces: new Set(),
      nowSec,
    });
    expect(badVerify.valid).toBe(false);
    expect(badVerify.checks.signatureValid).toBe(false);
    expect(badVerify.checks.merchantMatch).toBe(false);

    // Duplicate nonce check triggers rejection
    const dupVerify = await verifyGlyphOffline({
      glyphString: signed.glyphString,
      expectedMerchant: MERCHANT_ADDR,
      routerAddress,
      domain,
      existingNonces: new Set([verified.commitmentNonce.toLowerCase()]),
      nowSec,
    });
    expect(dupVerify.valid).toBe(false);
    expect(dupVerify.checks.nonceUnique).toBe(false);
  });

  it('round-trips glyphreq1: URI including colons in memo', () => {
    const uri = encodeGlyphRequest({
      merchant: MERCHANT_ADDR,
      amount: 10_000_000n,
      maxRelayerFee: 250_000n,
      ttlSeconds: 1800,
      memo: 'Order: Latte #42',
    });
    expect(uri.startsWith('glyphreq1:')).toBe(true);
    const parsed = decodeGlyphRequest(uri, 6);
    expect(parsed.merchant).toBe(MERCHANT_ADDR);
    expect(parsed.amount).toBe(10_000_000n);
    expect(parsed.maxRelayerFee).toBe(250_000n);
    expect(parsed.ttlSeconds).toBe(1800);
    expect(parsed.memo).toBe('Order: Latte #42');
  });

  it('chunks eth_getLogs block ranges strictly within QDay RPC 1000-block limit', () => {
    const ranges = buildLogBlockRanges(5_306_999n, 5_304_000n, 900n);
    expect(ranges.length).toBe(4);
    expect(ranges[0]).toEqual({ fromBlock: 5_304_000n, toBlock: 5_304_899n });
    expect(ranges[ranges.length - 1].toBlock).toBe(5_306_999n);
    for (let i = 0; i < ranges.length; i++) {
      const span = ranges[i].toBlock - ranges[i].fromBlock + 1n;
      expect(span).toBeGreaterThan(0n);
      expect(span).toBeLessThanOrEqual(900n);
      if (i > 0) {
        expect(ranges[i].fromBlock).toBe(ranges[i - 1].toBlock + 1n);
      }
    }
    expect(buildLogBlockRanges(100n, 200n, 900n)).toEqual([]);
  });

  it('decodes custom GlyphRouter errors and standard Error(string) batch failure reasons', () => {
    const customErr = encodeErrorResult({
      abi: GLYPH_ROUTER_ABI,
      errorName: 'GlyphAlreadyCancelled',
    });
    expect(decodeBatchFailureReason(customErr)).toBe('GlyphAlreadyCancelled');

    const stdMsg = `0x08c379a0${encodeAbiParameters([{ type: 'string' }], ['Authorization expired']).slice(2)}` as Hex;
    expect(decodeBatchFailureReason(stdMsg)).toBe('Authorization expired');
  });

  it('rejects reverted on-chain transaction receipts (Issue #1 regression)', () => {
    const sampleHash = (`0x${'ab'.repeat(32)}`) as Hex;
    expect(() =>
      assertReceiptSucceeded({ status: 'success' }, sampleHash, 'Single glyph settlement')
    ).not.toThrow();
    expect(() =>
      assertReceiptSucceeded({ status: 'reverted' }, sampleHash, 'Single glyph settlement')
    ).toThrow(/reverted on-chain/i);
  });

  it('rejects ZERO_ADDRESS merchant, fee >= amount, and unset POS merchant lock (Issue #2 regression)', async () => {
    const domain = {
      name: 'tUSD8',
      version: '2',
      chainId: 44005,
      verifyingContract: '0x456569838f1d43009A91ebA4263147Afd7233483' as Address,
    };
    const routerAddress = '0x7cf98d82532e3124c89DFc18eBED7a901D4c98d6' as Address;
    const nowSec = 1_790_000_000;

    // 1. Valid glyph must fail when POS requires merchant address but none is configured
    const validGlyph = await signOfflineGlyph({
      pocketPrivateKey: BUYER_PK,
      merchant: MERCHANT_ADDR,
      amount: 1_000_000n,
      maxRelayerFee: 0n,
      memo: 'Require Merchant Lock',
      ttlSeconds: 3600,
      nowSec,
      routerAddress,
      domain,
    });
    const unsetMerchantRes = await verifyGlyphOffline({
      glyphString: validGlyph.glyphString,
      expectedMerchant: undefined,
      requireMerchant: true,
      routerAddress,
      domain,
      existingNonces: new Set(),
      nowSec,
    });
    expect(unsetMerchantRes.valid).toBe(false);
    expect(unsetMerchantRes.checks.merchantMatch).toBe(false);

    // 2. Crafted valid EIP-712 signature committing to ZERO_ADDRESS merchant and maxRelayerFee == amount
    const account = privateKeyToAccount(BUYER_PK);
    const badAmount = 1_000_000n;
    const badFee = 1_000_000n;
    const salt = '0x00112233445566778899aabbccddeeff' as Hex;
    const memoHash = keccak256(toBytes('evil'));
    const badNonce = computeCommitmentNonce({
      merchant: ZERO_ADDRESS,
      maxRelayerFee: badFee,
      memoHash,
      salt,
    });
    const sig = await account.signTypedData({
      domain,
      types: {
        ReceiveWithAuthorization: [
          { name: 'from', type: 'address' },
          { name: 'to', type: 'address' },
          { name: 'value', type: 'uint256' },
          { name: 'validAfter', type: 'uint256' },
          { name: 'validBefore', type: 'uint256' },
          { name: 'nonce', type: 'bytes32' },
        ],
      },
      primaryType: 'ReceiveWithAuthorization',
      message: {
        from: account.address,
        to: routerAddress,
        value: badAmount,
        validAfter: BigInt(nowSec - 300),
        validBefore: BigInt(nowSec + 3600),
        nonce: badNonce,
      },
    });
    const badEncoded = encodeGlyph({
      version: 1,
      from: account.address,
      merchant: ZERO_ADDRESS,
      amount: badAmount,
      maxRelayerFee: badFee,
      validAfter: BigInt(nowSec - 300),
      validBefore: BigInt(nowSec + 3600),
      memoHash,
      salt,
      v: parseInt(sig.slice(130, 132), 16),
      r: `0x${sig.slice(2, 66)}` as Hex,
      s: `0x${sig.slice(66, 130)}` as Hex,
    });
    const badVerify = await verifyGlyphOffline({
      glyphString: badEncoded,
      routerAddress,
      domain,
      existingNonces: new Set(),
      nowSec,
    });
    expect(badVerify.valid).toBe(false);
    expect(badVerify.checks.formatValid).toBe(false);
    expect(badVerify.failureReasons.some((r) => /zero address/i.test(r))).toBe(true);
    expect(badVerify.failureReasons.some((r) => /maxRelayerFee/i.test(r))).toBe(true);
  });

  it('splits large settleBatch queues into gas-safe chunks (Issue #3 regression)', () => {
    const items = Array.from({ length: 75 }, (_, i) => i);
    const chunks = chunkBatchItems(items);
    expect(MAX_BATCH_SETTLE_SIZE).toBe(30);
    expect(chunks.map((c) => c.length)).toEqual([30, 30, 15]);
    expect(chunks.flat()).toEqual(items);
    expect(() => chunkBatchItems(items, 0)).toThrow();
  });

  it('preserves non-zero micro-amounts in formatTokenAmount without rounding to 0', () => {
    expect(formatTokenAmount(1n, 6)).toBe('0.000001');
    expect(formatTokenAmount(10_006_740_001n, 6)).toBe('10006.740001');
    expect(formatTokenAmount(1n, 8)).toBe('0.00000001');
    expect(formatTokenAmount(2_000_000n, 6)).toBe('2');
    expect(formatTokenAmount(1_250_000n, 6)).toBe('1.25');
    expect(formatTokenAmount(0n, 6)).toBe('0');
  });

  it('formats unix timestamps with compact date and 24-hour time', () => {
    expect(formatTimestamp(0)).toBe('-');
    expect(formatTimestamp(-5)).toBe('-');
    const formatted = formatTimestamp(1_796_900_000);
    expect(formatted).toMatch(/[A-Za-z]{3}\s+\d{1,2},\s+\d{2}:\d{2}/);
  });

  it('computes active offline spend strictly from unsettled, non-cancelled, non-expired outbox glyphs', () => {
    const nowSec = 1_790_000_000;
    const makeOutbox = (
      nonceHex: Hex,
      amount: bigint,
      opts: { from?: Address; validBefore?: bigint; cancelled?: boolean } = {}
    ): SignedOutboxRecord => ({
      commitmentNonce: nonceHex,
      networkKey: 'qday_aevum',
      receiptId: nonceHex,
      rawGlyph: 'glyph1:test',
      memo: 'test',
      createdAt: nowSec * 1000,
      cancelled: opts.cancelled ?? false,
      payload: {
        version: 1,
        from: opts.from ?? BUYER_ADDR,
        merchant: MERCHANT_ADDR,
        amount: amount.toString(),
        maxRelayerFee: '0',
        validAfter: String(nowSec - 300),
        validBefore: String(opts.validBefore ?? BigInt(nowSec + 3600)),
        memoHash: (`0x${'11'.repeat(32)}`) as Hex,
        salt: (`0x${'22'.repeat(16)}`) as Hex,
        v: 27,
        r: (`0x${'33'.repeat(32)}`) as Hex,
        s: (`0x${'44'.repeat(32)}`) as Hex,
      },
    });

    const settledNonce = (`0x${'aa'.repeat(32)}`) as Hex;
    const outbox: SignedOutboxRecord[] = [
      // Active #1 -> counted (+2.50 tUSD8)
      makeOutbox((`0x${'01'.repeat(32)}`) as Hex, 2_500_000n),
      // Active #2 -> counted (+1.25 tUSD8)
      makeOutbox((`0x${'02'.repeat(32)}`) as Hex, 1_250_000n),
      // Cancelled -> excluded
      makeOutbox((`0x${'03'.repeat(32)}`) as Hex, 9_000_000n, { cancelled: true }),
      // Settled on-chain -> excluded (case-insensitive check)
      makeOutbox(settledNonce.toUpperCase().replace('0X', '0x') as Hex, 8_000_000n),
      // Expired -> excluded
      makeOutbox((`0x${'04'.repeat(32)}`) as Hex, 7_000_000n, {
        validBefore: BigInt(nowSec),
      }),
      // Different rotated Pocket Key -> excluded
      makeOutbox((`0x${'05'.repeat(32)}`) as Hex, 6_000_000n, { from: MERCHANT_ADDR }),
    ];

    const spent = computeActiveOfflineSpent({
      outbox,
      pocketAddress: BUYER_ADDR,
      settledNonces: new Set([settledNonce.toLowerCase()]),
      nowSec,
    });
    expect(spent).toBe(3_750_000n);
  });

  it('resolves split-subdomain routing between easyglyph.fun and app.easyglyph.fun', () => {
    // Dedicated app subdomain opens directly into terminal
    expect(
      resolveRoute({ hostname: 'app.easyglyph.fun', pathname: '/', hash: '' })
    ).toEqual({
      viewMode: 'app',
      tab: 'pay',
      redirectToAppUrl: null,
      landingSectionId: null,
    });
    expect(
      resolveRoute({ hostname: 'app.easyglyph.fun', pathname: '/', hash: '#/pos' })
    ).toEqual({
      viewMode: 'app',
      tab: 'pos',
      redirectToAppUrl: null,
      landingSectionId: null,
    });
    expect(
      resolveRoute({ hostname: 'app.easyglyph.fun', pathname: '/receipts', hash: '' })
    ).toEqual({
      viewMode: 'app',
      tab: 'receipts',
      redirectToAppUrl: null,
      landingSectionId: null,
    });

    // Landing apex & www show landing at root, redirect explicit app routes to app.easyglyph.fun
    expect(
      resolveRoute({ hostname: 'easyglyph.fun', pathname: '/', hash: '' })
    ).toEqual({
      viewMode: 'landing',
      tab: 'pay',
      redirectToAppUrl: null,
      landingSectionId: null,
    });
    expect(
      resolveRoute({ hostname: 'easyglyph.fun', pathname: '/', hash: '#protocol' })
    ).toEqual({
      viewMode: 'landing',
      tab: 'pay',
      redirectToAppUrl: null,
      landingSectionId: 'protocol',
    });
    expect(
      resolveRoute({ hostname: 'www.easyglyph.fun', pathname: '/', hash: '#/app/queue' })
    ).toEqual({
      viewMode: 'app',
      tab: 'queue',
      redirectToAppUrl: 'https://app.easyglyph.fun/#/queue',
      landingSectionId: null,
    });

    // Single-origin fallback (localhost / GitHub Pages) stays on same host without redirect
    expect(
      resolveRoute({ hostname: '127.0.0.1', pathname: '/', hash: '#/app/pos' })
    ).toEqual({
      viewMode: 'app',
      tab: 'pos',
      redirectToAppUrl: null,
      landingSectionId: null,
    });
    expect(buildAppSubdomainUrl('pay')).toBe('https://app.easyglyph.fun/');
    expect(buildAppSubdomainUrl('receipts')).toBe('https://app.easyglyph.fun/#/receipts');
    expect(buildLandingDomainUrl('protocol')).toBe('https://easyglyph.fun/#protocol');
  });

  it('rejects ZERO_ADDRESS and invalid fees across glyphreq1 URIs and offline signers', async () => {
    expect(() =>
      encodeGlyphRequest({
        merchant: ZERO_ADDRESS,
        amount: 1_000_000n,
        maxRelayerFee: 0n,
        ttlSeconds: 3600,
        memo: 'bad',
      })
    ).toThrow(/zero address/i);

    expect(() =>
      encodeGlyphRequest({
        merchant: privateKeyToAccount(MERCHANT_PK).address,
        amount: 1_000_000n,
        maxRelayerFee: 1_000_000n,
        ttlSeconds: 3600,
        memo: 'bad fee',
      })
    ).toThrow(/fee/i);

    expect(() =>
      decodeGlyphRequest(`glyphreq1:${ZERO_ADDRESS}:1000000:0:3600:scam`)
    ).toThrow(/zero/i);
    expect(() =>
      decodeGlyphRequest(`glyphreq1:${privateKeyToAccount(MERCHANT_PK).address}:0:0:3600:zero`)
    ).toThrow(/greater than zero/i);
    expect(() =>
      decodeGlyphRequest(
        `glyphreq1:${privateKeyToAccount(MERCHANT_PK).address}:1000000:1000000:3600:badfee`
      )
    ).toThrow(/maxRelayerFee/i);

    const domain = {
      name: 'tUSD8',
      version: '2',
      chainId: 44005,
      verifyingContract: '0x456569838f1d43009A91ebA4263147Afd7233483' as Address,
    };

    await expect(
      signOfflineGlyph({
        pocketPrivateKey: BUYER_PK,
        merchant: ZERO_ADDRESS,
        amount: 1_000_000n,
        maxRelayerFee: 0n,
        memo: 'zero merchant',
        routerAddress: '0x7cf98d82532e3124c89DFc18eBED7a901D4c98d6' as Address,
        domain,
      })
    ).rejects.toThrow(/zero address/i);

    await expect(
      signDirectReceiveAuthorizationOffline({
        pocketPrivateKey: BUYER_PK,
        to: ZERO_ADDRESS,
        amount: 1_000_000n,
        domain,
      })
    ).rejects.toThrow(/zero address/i);
  });

  it('verifies end-to-end TypeScript -> 186B QR -> Solidity GlyphRouter on live Anvil EVM', async () => {
    const rpcUrl = process.env.ANVIL_RPC_URL;
    const tokenAddress = process.env.ANVIL_TOKEN_ADDRESS as Address | undefined;
    const routerAddress = process.env.ANVIL_ROUTER_ADDRESS as Address | undefined;
    if (!rpcUrl || !tokenAddress || !routerAddress) {
      // Skipped unless ANVIL_* env vars are supplied by scripts/test-e2e-anvil.sh
      return;
    }

    const publicClient = createPublicClient({ transport: http(rpcUrl) });
    const merchantWallet = createWalletClient({
      account: privateKeyToAccount(MERCHANT_PK),
      transport: http(rpcUrl),
    });
    const relayerWallet = createWalletClient({
      account: privateKeyToAccount(RELAYER_PK),
      transport: http(rpcUrl),
    });

    const [name, version, chainId, block] = await Promise.all([
      publicClient.readContract({ address: tokenAddress, abi: ERC3009_ABI, functionName: 'name' }),
      publicClient.readContract({ address: tokenAddress, abi: ERC3009_ABI, functionName: 'version' }),
      publicClient.getChainId(),
      publicClient.getBlock(),
    ]);

    const domain = {
      name,
      version,
      chainId,
      verifyingContract: getAddress(tokenAddress),
    };
    const nowSec = Number(block.timestamp);

    // 1. Sign single glyph offline in TS, encode to 186B glyph1:, decode, verify, settle on-chain
    const single = await signOfflineGlyph({
      pocketPrivateKey: BUYER_PK,
      merchant: MERCHANT_ADDR,
      amount: 15_0000_0000n, // 15 tUSD8 (8 decimals on MockTUSD8)
      maxRelayerFee: 50_000000n,
      memo: 'E2E Single Espresso',
      ttlSeconds: 3600,
      nowSec,
      routerAddress,
      domain,
    });

    const verifiedSingle = await verifyGlyphOffline({
      glyphString: single.glyphString,
      expectedMerchant: MERCHANT_ADDR,
      routerAddress,
      domain,
      existingNonces: new Set(),
      nowSec,
    });
    expect(verifiedSingle.valid).toBe(true);

    // Confirm TS commitmentNonce matches Solidity computeCommitmentNonce bit-for-bit
    const solNonce = await publicClient.readContract({
      address: routerAddress,
      abi: GLYPH_ROUTER_ABI,
      functionName: 'computeCommitmentNonce',
      args: [
        verifiedSingle.glyph.merchant,
        verifiedSingle.glyph.maxRelayerFee,
        verifiedSingle.glyph.memoHash,
        verifiedSingle.glyph.salt,
      ],
    });
    expect(solNonce.toLowerCase()).toBe(verifiedSingle.commitmentNonce.toLowerCase());

    const anvilCache = {
      networkKey: 'local_anvil' as const,
      chainId,
      rpcUrl,
      explorerUrl: '',
      tokenAddress,
      routerAddress,
      deployBlock: 0,
      domain,
      decimals: LOCAL_ANVIL_NETWORK.defaultDecimals,
      symbol: 'tUSD8',
      syncedAt: Date.now(),
    };

    // Hybrid online pre-check passes before settlement & blocks RPC when airGapLocked
    await expect(
      checkGlyphOnChainPreflight({
        cache: anvilCache,
        from: verifiedSingle.glyph.from,
        amount: verifiedSingle.glyph.amount,
        commitmentNonce: verifiedSingle.commitmentNonce,
        airGapLocked: true,
      })
    ).rejects.toThrow(/air-gapped offline mode/i);

    const preBefore = await checkGlyphOnChainPreflight({
      cache: anvilCache,
      from: verifiedSingle.glyph.from,
      amount: verifiedSingle.glyph.amount,
      commitmentNonce: verifiedSingle.commitmentNonce,
      airGapLocked: false,
    });
    expect(preBefore.readyToSettle).toBe(true);
    expect(preBefore.sufficientBalance).toBe(true);
    expect(preBefore.authorizationUsed).toBe(false);
    expect(preBefore.routerCancelled).toBe(false);

    // Hybrid pre-check flags insufficient balance cleanly for an unfunded buyer
    const preUnfunded = await checkGlyphOnChainPreflight({
      cache: anvilCache,
      from: '0x000000000000000000000000000000000000dEaD' as Address,
      amount: verifiedSingle.glyph.amount,
      commitmentNonce: verifiedSingle.commitmentNonce,
      airGapLocked: false,
    });
    expect(preUnfunded.sufficientBalance).toBe(false);
    expect(preUnfunded.readyToSettle).toBe(false);

    const settleTx = await merchantWallet.writeContract({
      chain: null,
      address: routerAddress,
      abi: GLYPH_ROUTER_ABI,
      functionName: 'settleGlyph',
      args: [
        {
          from: verifiedSingle.glyph.from,
          merchant: verifiedSingle.glyph.merchant,
          amount: verifiedSingle.glyph.amount,
          maxRelayerFee: verifiedSingle.glyph.maxRelayerFee,
          actualRelayerFee: 0n,
          memoHash: verifiedSingle.glyph.memoHash,
          salt: verifiedSingle.glyph.salt,
          validAfter: verifiedSingle.glyph.validAfter,
          validBefore: verifiedSingle.glyph.validBefore,
          v: verifiedSingle.glyph.v,
          r: verifiedSingle.glyph.r,
          s: verifiedSingle.glyph.s,
        },
      ],
    });
    const settleReceipt = await publicClient.waitForTransactionReceipt({ hash: settleTx });
    expect(settleReceipt.status).toBe('success');

    // Hybrid pre-check detects already-settled nonce immediately after settlement
    const preAfterSettle = await checkGlyphOnChainPreflight({
      cache: anvilCache,
      from: verifiedSingle.glyph.from,
      amount: verifiedSingle.glyph.amount,
      commitmentNonce: verifiedSingle.commitmentNonce,
      airGapLocked: false,
    });
    expect(preAfterSettle.authorizationUsed).toBe(true);
    expect(preAfterSettle.readyToSettle).toBe(false);

    // 2. Test fault-isolated batching (2 valid + 1 gasless EIP-3009 cancelAuthorization)
    const b1 = await signOfflineGlyph({
      pocketPrivateKey: BUYER_PK,
      merchant: MERCHANT_ADDR,
      amount: 5_0000_0000n,
      maxRelayerFee: 10_000000n,
      memo: 'Batch 1',
      nowSec,
      routerAddress,
      domain,
    });
    const b2 = await signOfflineGlyph({
      pocketPrivateKey: BUYER_PK,
      merchant: MERCHANT_ADDR,
      amount: 8_0000_0000n,
      maxRelayerFee: 10_000000n,
      memo: 'Batch 2 Gasless Cancelled',
      nowSec,
      routerAddress,
      domain,
    });
    const b3 = await signOfflineGlyph({
      pocketPrivateKey: BUYER_PK,
      merchant: MERCHANT_ADDR,
      amount: 12_0000_0000n,
      maxRelayerFee: 20_000000n,
      memo: 'Batch 3',
      nowSec,
      routerAddress,
      domain,
    });

    // Buyer signs CancelAuthorization offline; relayer pays gas to cancel b2 on-chain
    const cancelSig = await signCancelAuthorizationOffline({
      pocketPrivateKey: BUYER_PK,
      nonce: b2.commitmentNonce,
      domain,
    });
    const cancelTx = await relayerWallet.writeContract({
      chain: null,
      address: tokenAddress,
      abi: ERC3009_ABI,
      functionName: 'cancelAuthorization',
      args: [cancelSig.authorizer, cancelSig.nonce, cancelSig.v, cancelSig.r, cancelSig.s],
    });
    await publicClient.waitForTransactionReceipt({ hash: cancelTx });

    const preAfterCancel = await checkGlyphOnChainPreflight({
      cache: anvilCache,
      from: b2.glyph.from,
      amount: b2.glyph.amount,
      commitmentNonce: b2.commitmentNonce,
      airGapLocked: false,
    });
    expect(preAfterCancel.authorizationUsed).toBe(true);
    expect(preAfterCancel.readyToSettle).toBe(false);

    const batchPayload = [b1.glyph, b2.glyph, b3.glyph].map((g, idx) => ({
      from: g.from,
      merchant: g.merchant,
      amount: g.amount,
      maxRelayerFee: g.maxRelayerFee,
      actualRelayerFee: idx === 2 ? 10_000000n : 0n,
      memoHash: g.memoHash,
      salt: g.salt,
      validAfter: g.validAfter,
      validBefore: g.validBefore,
      v: g.v,
      r: g.r,
      s: g.s,
    }));

    const batchTx = await relayerWallet.writeContract({
      chain: null,
      address: routerAddress,
      abi: GLYPH_ROUTER_ABI,
      functionName: 'settleBatch',
      args: [batchPayload],
    });
    const batchReceipt = await publicClient.waitForTransactionReceipt({ hash: batchTx });

    let settledCount = 0;
    let failedCount = 0;
    for (const log of batchReceipt.logs) {
      try {
        const ev = decodeEventLog({
          abi: GLYPH_ROUTER_ABI,
          data: log.data,
          topics: log.topics,
        });
        if (ev.eventName === 'GlyphSettled') settledCount++;
        if (ev.eventName === 'GlyphBatchItemFailed') failedCount++;
      } catch {
        // Ignore token logs
      }
    }
    expect(settledCount).toBe(2);
    expect(failedCount).toBe(1);

    // 3. Test 0-gas Pocket Key withdraw/sweep via EIP-3009 receiveWithAuthorization
    const relayerBalBefore = await publicClient.readContract({
      address: tokenAddress,
      abi: ERC3009_ABI,
      functionName: 'balanceOf',
      args: [RELAYER_ADDR],
    });
    const sweepAmt = 25_0000_0000n;
    const sweepAuth = await signDirectReceiveAuthorizationOffline({
      pocketPrivateKey: BUYER_PK,
      to: RELAYER_ADDR,
      amount: sweepAmt,
      domain,
      nowSec,
    });
    const sweepTx = await relayerWallet.writeContract({
      chain: null,
      address: tokenAddress,
      abi: ERC3009_ABI,
      functionName: 'receiveWithAuthorization',
      args: [
        sweepAuth.from,
        sweepAuth.to,
        sweepAuth.value,
        sweepAuth.validAfter,
        sweepAuth.validBefore,
        sweepAuth.nonce,
        sweepAuth.v,
        sweepAuth.r,
        sweepAuth.s,
      ],
    });
    await publicClient.waitForTransactionReceipt({ hash: sweepTx });
    const relayerBalAfter = await publicClient.readContract({
      address: tokenAddress,
      abi: ERC3009_ABI,
      functionName: 'balanceOf',
      args: [RELAYER_ADDR],
    });
    expect(relayerBalAfter - relayerBalBefore).toBe(sweepAmt);

    // 4. Merchant approves & refunds the first single settlement
    const approveTx = await merchantWallet.writeContract({
      chain: null,
      address: tokenAddress,
      abi: ERC3009_ABI,
      functionName: 'approve',
      args: [routerAddress, single.glyph.amount],
    });
    await publicClient.waitForTransactionReceipt({ hash: approveTx });

    const refundTx = await merchantWallet.writeContract({
      chain: null,
      address: routerAddress,
      abi: GLYPH_ROUTER_ABI,
      functionName: 'refundGlyph',
      args: [single.receiptId],
    });
    await publicClient.waitForTransactionReceipt({ hash: refundTx });

    const receiptOnChain = await publicClient.readContract({
      address: routerAddress,
      abi: GLYPH_ROUTER_ABI,
      functionName: 'receipts',
      args: [single.receiptId],
    });
    expect(receiptOnChain[6]).toBe(true); // refunded == true

    // 5. Verify chunked settleBatchOnChain executes multiple sequential txs cleanly on live Anvil
    const chunkedGlyphs = await Promise.all(
      [1, 2, 3, 4, 5].map((n) =>
        signOfflineGlyph({
          pocketPrivateKey: BUYER_PK,
          merchant: MERCHANT_ADDR,
          amount: 1_0000_0000n,
          maxRelayerFee: 0n,
          memo: `Chunked #${n}`,
          nowSec,
          routerAddress,
          domain,
        })
      )
    );
    const chunkProgressLog: number[] = [];
    const chunkedBatchRes = await settleBatchOnChain({
      cache: {
        networkKey: 'local_anvil',
        chainId,
        rpcUrl,
        explorerUrl: '',
        tokenAddress,
        routerAddress,
        deployBlock: 0,
        domain,
        decimals: LOCAL_ANVIL_NETWORK.defaultDecimals,
        symbol: 'tUSD8',
        syncedAt: Date.now(),
      },
      signer: { mode: 'local_key', privateKey: RELAYER_PK },
      items: chunkedGlyphs.map((g) => ({ glyph: g.glyph, actualRelayerFee: 0n })),
      airGapLocked: false,
      maxBatchSize: 2,
      onChunkSettled: (p) => {
        chunkProgressLog.push(p.succeededNonces.length);
      },
    });
    expect(chunkedBatchRes.chunkCount).toBe(3);
    expect(chunkedBatchRes.txHashes.length).toBe(3);
    expect(chunkedBatchRes.succeededNonces.length).toBe(5);
    expect(chunkedBatchRes.failedItems.length).toBe(0);
    expect(chunkProgressLog).toEqual([2, 2, 1]);

    // 6. Verify chunked fetchSettledReceiptsFromRpc returns all 8 settled receipts cleanly
    const fetchedReceipts = await fetchSettledReceiptsFromRpc(
      {
        networkKey: 'local_anvil',
        chainId,
        rpcUrl,
        explorerUrl: '',
        tokenAddress,
        routerAddress,
        deployBlock: 0,
        domain,
        decimals: LOCAL_ANVIL_NETWORK.defaultDecimals,
        symbol: 'tUSD8',
        syncedAt: Date.now(),
      },
      false
    );
    expect(fetchedReceipts.length).toBe(8);
    const refundedRec = fetchedReceipts.find(
      (r) => r.receiptId.toLowerCase() === single.receiptId.toLowerCase()
    );
    expect(refundedRec?.refunded).toBe(true);

    expect(
      computeCommitmentNonce({
        merchant: single.glyph.merchant,
        maxRelayerFee: single.glyph.maxRelayerFee,
        memoHash: single.glyph.memoHash,
        salt: single.glyph.salt,
      })
    ).toBe(single.commitmentNonce);
  }, 20_000);
});

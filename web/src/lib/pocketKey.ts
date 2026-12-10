import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Address, Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import type { SignedGlyph } from './glyphCodec';
import {
  ANVIL_DEMO_MERCHANT_ADDRESS,
  NETWORK_PRESETS,
  QDAY_AEVUM_TESTNET,
  ZERO_ADDRESS,
  type Eip712DomainCache,
  type NetworkProfile,
} from './networks';

export type QueueStatus = 'QUEUED' | 'SETTLED' | 'FAILED' | 'CANCELLED';

export interface StoredGlyphPayload {
  version: number;
  from: Address;
  merchant: Address;
  amount: string; // BigInt decimal string for IndexedDB serialization
  maxRelayerFee: string;
  validAfter: string;
  validBefore: string;
  memoHash: Hex;
  salt: Hex;
  v: number;
  r: Hex;
  s: Hex;
}

export interface QueuedGlyphRecord {
  commitmentNonce: Hex;
  receiptId: Hex;
  rawGlyph: string;
  payload: StoredGlyphPayload;
  memo: string;
  actualRelayerFee: string;
  status: QueueStatus;
  networkKey: NetworkProfile['key'];
  createdAt: number;
  settledAt?: number;
  txHash?: Hex;
  refunded?: boolean;
  refundTxHash?: Hex;
  errorReason?: string;
}

export interface SignedOutboxRecord {
  commitmentNonce: Hex;
  receiptId: Hex;
  rawGlyph: string;
  payload: StoredGlyphPayload;
  memo: string;
  networkKey: NetworkProfile['key'];
  createdAt: number;
  cancelled?: boolean;
  cancelTxHash?: Hex;
}

export interface ChainCacheRecord {
  networkKey: NetworkProfile['key'];
  chainId: number;
  rpcUrl: string;
  explorerUrl: string;
  tokenAddress: Address;
  routerAddress: Address;
  deployBlock?: number;
  domain: Eip712DomainCache;
  decimals: number;
  symbol: string;
  syncedAt: number;
}

interface GlyphDBSchema extends DBSchema {
  glyph_queue: {
    key: Hex;
    value: QueuedGlyphRecord;
    indexes: { 'by-createdAt': number; 'by-status': QueueStatus };
  };
  chain_cache: {
    key: NetworkProfile['key'];
    value: ChainCacheRecord;
  };
  signed_outbox: {
    key: Hex;
    value: SignedOutboxRecord;
    indexes: { 'by-createdAt': number };
  };
}

const DB_NAME = 'glyph_db';
const DB_VERSION = 1;

const STORAGE_KEYS = {
  POCKET_PK: 'glyph.pocket_private_key',
  MERCHANT_ADDR_PREFIX: 'glyph.pos_merchant_address',
  ACTIVE_NETWORK: 'glyph.active_network',
  CACHED_BALANCE_PREFIX: 'glyph.cached_balance',
  OFFLINE_SPENT_PREFIX: 'glyph.offline_spent',
  AIRGAP_LOCK: 'glyph.airgap_lock',
} as const;

let dbPromise: Promise<IDBPDatabase<GlyphDBSchema>> | null = null;

export function getGlyphDB(): Promise<IDBPDatabase<GlyphDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<GlyphDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('glyph_queue')) {
          const queueStore = db.createObjectStore('glyph_queue', { keyPath: 'commitmentNonce' });
          queueStore.createIndex('by-createdAt', 'createdAt');
          queueStore.createIndex('by-status', 'status');
        }
        if (!db.objectStoreNames.contains('chain_cache')) {
          db.createObjectStore('chain_cache', { keyPath: 'networkKey' });
        }
        if (!db.objectStoreNames.contains('signed_outbox')) {
          const outboxStore = db.createObjectStore('signed_outbox', { keyPath: 'commitmentNonce' });
          outboxStore.createIndex('by-createdAt', 'createdAt');
        }
      },
    });
  }
  return dbPromise;
}

export function serializeGlyphPayload(g: SignedGlyph): StoredGlyphPayload {
  return {
    version: g.version,
    from: g.from,
    merchant: g.merchant,
    amount: g.amount.toString(),
    maxRelayerFee: g.maxRelayerFee.toString(),
    validAfter: g.validAfter.toString(),
    validBefore: g.validBefore.toString(),
    memoHash: g.memoHash,
    salt: g.salt,
    v: g.v,
    r: g.r,
    s: g.s,
  };
}

export function deserializeGlyphPayload(p: StoredGlyphPayload): SignedGlyph {
  return {
    version: p.version,
    from: p.from,
    merchant: p.merchant,
    amount: BigInt(p.amount),
    maxRelayerFee: BigInt(p.maxRelayerFee),
    validAfter: BigInt(p.validAfter),
    validBefore: BigInt(p.validBefore),
    memoHash: p.memoHash,
    salt: p.salt,
    v: p.v,
    r: p.r,
    s: p.s,
  };
}

export function getOrCreatePocketKey(): { privateKey: Hex; address: Address } {
  const existing = localStorage.getItem(STORAGE_KEYS.POCKET_PK);
  if (existing && /^0x[0-9a-fA-F]{64}$/.test(existing)) {
    const account = privateKeyToAccount(existing as Hex);
    return { privateKey: existing as Hex, address: account.address };
  }
  const fresh = generatePrivateKey();
  localStorage.setItem(STORAGE_KEYS.POCKET_PK, fresh);
  const account = privateKeyToAccount(fresh);
  return { privateKey: fresh, address: account.address };
}

export function setPocketPrivateKey(privateKey: Hex): { privateKey: Hex; address: Address } {
  if (!/^0x[0-9a-fA-F]{64}$/.test(privateKey)) {
    throw new Error('Private key must be a 0x-prefixed 32-byte hex string');
  }
  const account = privateKeyToAccount(privateKey);
  localStorage.setItem(STORAGE_KEYS.POCKET_PK, privateKey);
  return { privateKey, address: account.address };
}

export function rotatePocketKey(): { privateKey: Hex; address: Address } {
  const fresh = generatePrivateKey();
  localStorage.setItem(STORAGE_KEYS.POCKET_PK, fresh);
  const account = privateKeyToAccount(fresh);
  return { privateKey: fresh, address: account.address };
}

function merchantStorageKey(networkKey: NetworkProfile['key']): string {
  return `${STORAGE_KEYS.MERCHANT_ADDR_PREFIX}.${networkKey}`;
}

export function getPosMerchantAddress(networkKey: NetworkProfile['key']): Address | '' {
  const existing = localStorage.getItem(merchantStorageKey(networkKey));
  if (existing && /^0x[0-9a-fA-F]{40}$/.test(existing)) {
    return existing as Address;
  }
  if (networkKey === 'local_anvil') {
    localStorage.setItem(merchantStorageKey(networkKey), ANVIL_DEMO_MERCHANT_ADDRESS);
    return ANVIL_DEMO_MERCHANT_ADDRESS;
  }
  // Never default QDay Testnet merchant to public Anvil #1 private key address
  return '';
}

export function setPosMerchantAddress(networkKey: NetworkProfile['key'], addr: Address | '') {
  if (!addr) {
    localStorage.removeItem(merchantStorageKey(networkKey));
    return;
  }
  localStorage.setItem(merchantStorageKey(networkKey), addr);
}

export function getActiveNetworkKey(): NetworkProfile['key'] {
  const raw = localStorage.getItem(STORAGE_KEYS.ACTIVE_NETWORK);
  if (raw === 'local_anvil' || raw === 'qday_aevum') return raw;
  // Default to Local Anvil EVM out-of-the-box when QDay router is not yet deployed
  if (QDAY_AEVUM_TESTNET.routerAddress === ZERO_ADDRESS) {
    return 'local_anvil';
  }
  return QDAY_AEVUM_TESTNET.key;
}

export function setActiveNetworkKey(key: NetworkProfile['key']) {
  localStorage.setItem(STORAGE_KEYS.ACTIVE_NETWORK, key);
}

function balanceScopeKey(
  prefix: string,
  networkKey: NetworkProfile['key'],
  pocketAddress: Address
): string {
  return `${prefix}.${networkKey}.${pocketAddress.toLowerCase()}`;
}

export function getCachedPocketBalance(
  networkKey: NetworkProfile['key'],
  pocketAddress: Address
): { cached: bigint; offlineSpent: bigint } {
  const cachedRaw =
    localStorage.getItem(
      balanceScopeKey(STORAGE_KEYS.CACHED_BALANCE_PREFIX, networkKey, pocketAddress)
    ) ?? '0';
  const spentRaw =
    localStorage.getItem(
      balanceScopeKey(STORAGE_KEYS.OFFLINE_SPENT_PREFIX, networkKey, pocketAddress)
    ) ?? '0';
  return {
    cached: /^\d+$/.test(cachedRaw) ? BigInt(cachedRaw) : 0n,
    offlineSpent: /^\d+$/.test(spentRaw) ? BigInt(spentRaw) : 0n,
  };
}

export function setCachedPocketBalance(
  networkKey: NetworkProfile['key'],
  pocketAddress: Address,
  balance: bigint,
  resetOfflineSpent = true
) {
  localStorage.setItem(
    balanceScopeKey(STORAGE_KEYS.CACHED_BALANCE_PREFIX, networkKey, pocketAddress),
    balance.toString()
  );
  if (resetOfflineSpent) {
    localStorage.setItem(
      balanceScopeKey(STORAGE_KEYS.OFFLINE_SPENT_PREFIX, networkKey, pocketAddress),
      '0'
    );
  }
}

export function recordOfflineSpend(
  networkKey: NetworkProfile['key'],
  pocketAddress: Address,
  amount: bigint
) {
  const { offlineSpent } = getCachedPocketBalance(networkKey, pocketAddress);
  localStorage.setItem(
    balanceScopeKey(STORAGE_KEYS.OFFLINE_SPENT_PREFIX, networkKey, pocketAddress),
    (offlineSpent + amount).toString()
  );
}

/**
 * Computes active unsettled offline commitment for a Pocket Key directly from
 * non-cancelled, non-settled, non-expired outbox glyphs.
 */
export function computeActiveOfflineSpent(params: {
  outbox: readonly SignedOutboxRecord[];
  pocketAddress: Address;
  settledNonces: ReadonlySet<string>;
  nowSec?: number;
}): bigint {
  const now = BigInt(params.nowSec ?? Math.floor(Date.now() / 1000));
  const targetPocket = params.pocketAddress.toLowerCase();
  let total = 0n;
  for (const item of params.outbox) {
    if (item.cancelled) continue;
    if (item.payload.from.toLowerCase() !== targetPocket) continue;
    if (params.settledNonces.has(item.commitmentNonce.toLowerCase())) continue;
    if (BigInt(item.payload.validBefore) <= now) continue;
    total += BigInt(item.payload.amount);
  }
  return total;
}

export function getAirGapLock(): boolean {
  return localStorage.getItem(STORAGE_KEYS.AIRGAP_LOCK) === 'true';
}

export function setAirGapLock(locked: boolean) {
  localStorage.setItem(STORAGE_KEYS.AIRGAP_LOCK, locked ? 'true' : 'false');
}

export async function getChainCache(networkKey: NetworkProfile['key']): Promise<ChainCacheRecord> {
  const db = await getGlyphDB();
  const preset = NETWORK_PRESETS[networkKey];
  const cached = await db.get('chain_cache', networkKey);
  if (cached) {
    const needsRouterUpgrade =
      cached.routerAddress === ZERO_ADDRESS && preset.routerAddress !== ZERO_ADDRESS;
    const needsDeployBlockUpgrade = !cached.deployBlock && preset.deployBlock > 0;
    if (needsRouterUpgrade || needsDeployBlockUpgrade) {
      const upgraded: ChainCacheRecord = {
        ...cached,
        routerAddress: needsRouterUpgrade ? preset.routerAddress : cached.routerAddress,
        deployBlock: needsDeployBlockUpgrade ? preset.deployBlock : cached.deployBlock,
      };
      await db.put('chain_cache', upgraded);
      return upgraded;
    }
    return cached;
  }

  const initial: ChainCacheRecord = {
    networkKey: preset.key,
    chainId: preset.chainId,
    rpcUrl: preset.rpcUrl,
    explorerUrl: preset.explorerUrl,
    tokenAddress: preset.tokenAddress,
    routerAddress: preset.routerAddress,
    deployBlock: preset.deployBlock,
    domain: { ...preset.defaultDomain },
    decimals: preset.defaultDecimals,
    symbol: preset.defaultSymbol,
    syncedAt: 0,
  };
  await db.put('chain_cache', initial);
  return initial;
}

export async function saveChainCache(record: ChainCacheRecord): Promise<void> {
  const db = await getGlyphDB();
  await db.put('chain_cache', record);
}

export async function listQueuedGlyphs(
  networkKey?: NetworkProfile['key']
): Promise<QueuedGlyphRecord[]> {
  const db = await getGlyphDB();
  const rows = await db.getAll('glyph_queue');
  const filtered = networkKey ? rows.filter((r) => r.networkKey === networkKey) : rows;
  return filtered.sort((a, b) => b.createdAt - a.createdAt);
}

export async function upsertQueuedGlyph(record: QueuedGlyphRecord): Promise<void> {
  const db = await getGlyphDB();
  await db.put('glyph_queue', record);
}

export async function removeQueuedGlyph(commitmentNonce: Hex): Promise<void> {
  const db = await getGlyphDB();
  await db.delete('glyph_queue', commitmentNonce);
}

export async function listSignedOutbox(
  networkKey?: NetworkProfile['key']
): Promise<SignedOutboxRecord[]> {
  const db = await getGlyphDB();
  const rows = await db.getAll('signed_outbox');
  const filtered = networkKey ? rows.filter((r) => r.networkKey === networkKey) : rows;
  return filtered.sort((a, b) => b.createdAt - a.createdAt);
}

export async function upsertSignedOutbox(record: SignedOutboxRecord): Promise<void> {
  const db = await getGlyphDB();
  await db.put('signed_outbox', record);
}

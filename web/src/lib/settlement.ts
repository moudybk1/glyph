import {
  createPublicClient,
  createWalletClient,
  custom,
  decodeErrorResult,
  decodeEventLog,
  defineChain,
  getAddress,
  http,
  type Address,
  type Chain,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import {
  ANVIL_DEMO_RELAYER_PK,
  ERC3009_ABI,
  GLYPH_ROUTER_ABI,
  NETWORK_PRESETS,
  ZERO_ADDRESS,
} from './networks';
import {
  signCancelAuthorizationOffline,
  signDirectReceiveAuthorizationOffline,
} from './eip3009';
import type { ChainCacheRecord } from './pocketKey';
import type { SignedGlyph } from './glyphCodec';

export class AirGapActiveError extends Error {
  constructor(action: string) {
    super(`Blocked "${action}": Air-Gapped Offline Mode is active (0 RPC policy enforced).`);
    this.name = 'AirGapActiveError';
  }
}

export function assertOnline(airGapLocked: boolean, action: string) {
  if (airGapLocked || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    throw new AirGapActiveError(action);
  }
}

export function buildViemChain(cache: ChainCacheRecord): Chain {
  return defineChain({
    id: cache.chainId,
    name: cache.networkKey === 'qday_aevum' ? 'QDay Aevum Testnet' : 'Local Anvil EVM',
    nativeCurrency: {
      name: cache.networkKey === 'qday_aevum' ? 'tQDAY' : 'Ether',
      symbol: cache.networkKey === 'qday_aevum' ? 'tQDAY' : 'ETH',
      decimals: 18,
    },
    rpcUrls: {
      default: { http: [cache.rpcUrl] },
    },
    blockExplorers: cache.explorerUrl
      ? { default: { name: 'QDay Explorer', url: cache.explorerUrl } }
      : undefined,
  });
}

export function makePublicClient(cache: ChainCacheRecord, airGapLocked: boolean) {
  assertOnline(airGapLocked, 'RPC read');
  return createPublicClient({
    chain: buildViemChain(cache),
    transport: http(cache.rpcUrl, { timeout: 10_000 }),
  });
}

/**
 * Queries live tUSD8 contract EIP-712 domain parameters and decimals from RPC
 * and returns an updated ChainCacheRecord for offline IndexedDB persistence.
 */
export async function syncTokenDomainFromRpc(
  cache: ChainCacheRecord,
  airGapLocked: boolean
): Promise<ChainCacheRecord> {
  const client = makePublicClient(cache, airGapLocked);
  const tokenAddr = getAddress(cache.tokenAddress);

  const [name, symbol, decimals, chainId] = await Promise.all([
    client.readContract({ address: tokenAddr, abi: ERC3009_ABI, functionName: 'name' }),
    client.readContract({ address: tokenAddr, abi: ERC3009_ABI, functionName: 'symbol' }),
    client.readContract({ address: tokenAddr, abi: ERC3009_ABI, functionName: 'decimals' }),
    client.getChainId(),
  ]);

  let version = cache.domain.version || '1';
  try {
    version = await client.readContract({
      address: tokenAddr,
      abi: ERC3009_ABI,
      functionName: 'version',
    });
  } catch {
    // Some EIP-3009 deployments omit version() and default to "1"
  }

  return {
    ...cache,
    chainId,
    symbol,
    decimals: Number(decimals),
    domain: {
      name,
      version,
      chainId,
      verifyingContract: tokenAddr,
    },
    syncedAt: Date.now(),
  };
}

export async function fetchPocketTokenBalance(
  cache: ChainCacheRecord,
  pocketAddress: Address,
  airGapLocked: boolean
): Promise<bigint> {
  const client = makePublicClient(cache, airGapLocked);
  return client.readContract({
    address: getAddress(cache.tokenAddress),
    abi: ERC3009_ABI,
    functionName: 'balanceOf',
    args: [getAddress(pocketAddress)],
  });
}

export interface OnChainPreflightResult {
  authorizationUsed: boolean;
  routerCancelled: boolean;
  buyerBalance: bigint;
  sufficientBalance: boolean;
  readyToSettle: boolean;
  checkedLatencyMs: number;
}

/**
 * Hybrid-mode read-only pre-flight check (runs ONLY when POS is online).
 * Queries tUSD8.authorizationState, GlyphRouter.cancelledNonces, and tUSD8.balanceOf
 * in a single parallel RPC burst so an online merchant immediately detects
 * already-used/cancelled nonces or unfunded Pocket Keys before sending gas.
 */
export async function checkGlyphOnChainPreflight(params: {
  cache: ChainCacheRecord;
  from: Address;
  amount: bigint;
  commitmentNonce: Hex;
  airGapLocked: boolean;
}): Promise<OnChainPreflightResult> {
  assertRouterConfigured(params.cache.routerAddress);
  const start = performance.now();
  const client = makePublicClient(params.cache, params.airGapLocked);
  const tokenAddr = getAddress(params.cache.tokenAddress);
  const routerAddr = getAddress(params.cache.routerAddress);
  const fromAddr = getAddress(params.from);

  const [authorizationUsed, routerCancelled, buyerBalance] = await Promise.all([
    client.readContract({
      address: tokenAddr,
      abi: ERC3009_ABI,
      functionName: 'authorizationState',
      args: [fromAddr, params.commitmentNonce],
    }),
    client.readContract({
      address: routerAddr,
      abi: GLYPH_ROUTER_ABI,
      functionName: 'cancelledNonces',
      args: [fromAddr, params.commitmentNonce],
    }),
    client.readContract({
      address: tokenAddr,
      abi: ERC3009_ABI,
      functionName: 'balanceOf',
      args: [fromAddr],
    }),
  ]);

  const sufficientBalance = buyerBalance >= params.amount;
  const readyToSettle = !authorizationUsed && !routerCancelled && sufficientBalance;
  const checkedLatencyMs = Math.max(1, Math.round(performance.now() - start));

  return {
    authorizationUsed,
    routerCancelled,
    buyerBalance,
    sufficientBalance,
    readyToSettle,
    checkedLatencyMs,
  };
}

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

export interface DiscoveredWallet {
  id: string;
  name: string;
  icon?: string;
  rdns?: string;
  provider: Eip1193Provider;
}

interface Eip6963AnnounceEvent extends Event {
  detail?: {
    info?: { uuid?: string; name?: string; icon?: string; rdns?: string };
    provider?: Eip1193Provider;
  };
}

let activeInjectedProvider: Eip1193Provider | undefined;

function getInjectedProvider(): Eip1193Provider | undefined {
  return activeInjectedProvider ?? (globalThis as unknown as { ethereum?: Eip1193Provider }).ethereum;
}

export function clearActiveWalletProvider(): void {
  activeInjectedProvider = undefined;
}

/**
 * Discovers ALL installed EVM wallets via the EIP-6963 multi-wallet standard
 * (Rabby, OKX, Coinbase, Trust, Phantom, Rainbow, Brave, MetaMask, etc.),
 * falling back to legacy `window.ethereum` when no EIP-6963 providers announce.
 */
export function subscribeDiscoveredWallets(
  onUpdate: (wallets: DiscoveredWallet[]) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined;

  const found = new Map<string, DiscoveredWallet>();

  const emit = () => {
    if (found.size === 0) {
      const legacy = (globalThis as unknown as { ethereum?: Eip1193Provider }).ethereum;
      if (legacy) {
        onUpdate([
          {
            id: 'legacy-ethereum',
            name: 'Browser Web3 Wallet',
            provider: legacy,
          },
        ]);
        return;
      }
    }
    onUpdate(Array.from(found.values()));
  };

  const handleAnnounce = (event: Event) => {
    const detail = (event as Eip6963AnnounceEvent).detail;
    if (!detail?.provider || !detail.info?.name) return;
    const key = detail.info.rdns || detail.info.uuid || detail.info.name;
    found.set(key, {
      id: key,
      name: detail.info.name,
      icon: detail.info.icon,
      rdns: detail.info.rdns,
      provider: detail.provider,
    });
    emit();
  };

  window.addEventListener('eip6963:announceProvider', handleAnnounce);
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  emit();

  return () => {
    window.removeEventListener('eip6963:announceProvider', handleAnnounce);
  };
}

export function subscribeInjectedWalletEvents(handlers: {
  onAccountsChanged: (address: Address | null) => void;
  onChainChanged?: (chainId: number) => void;
}): () => void {
  const ethereum = getInjectedProvider();
  if (!ethereum?.on) return () => undefined;

  const handleAccounts = (accountsRaw: unknown) => {
    const list = Array.isArray(accountsRaw) ? (accountsRaw as string[]) : [];
    if (list.length > 0) {
      try {
        handlers.onAccountsChanged(getAddress(list[0]));
        return;
      } catch {
        // Invalid address format
      }
    }
    handlers.onAccountsChanged(null);
  };

  const handleChain = (chainHexRaw: unknown) => {
    if (!handlers.onChainChanged || typeof chainHexRaw !== 'string') return;
    const parsed = parseInt(chainHexRaw, 16);
    if (Number.isFinite(parsed)) {
      handlers.onChainChanged(parsed);
    }
  };

  ethereum.on('accountsChanged', handleAccounts);
  ethereum.on('chainChanged', handleChain);

  return () => {
    ethereum.removeListener?.('accountsChanged', handleAccounts);
    ethereum.removeListener?.('chainChanged', handleChain);
  };
}

function isUnrecognizedChainError(err: unknown): boolean {
  const anyErr = err as {
    code?: number;
    data?: { originalError?: { code?: number } };
    message?: string;
  };
  return (
    anyErr?.code === 4902 ||
    anyErr?.data?.originalError?.code === 4902 ||
    (typeof anyErr?.message === 'string' && anyErr.message.toLowerCase().includes('unrecognized chain'))
  );
}

async function ensureInjectedChain(ethereum: Eip1193Provider, cache: ChainCacheRecord): Promise<void> {
  const targetHex = `0x${cache.chainId.toString(16)}`;
  const currentHex = (await ethereum.request({ method: 'eth_chainId' }).catch(() => null)) as
    | string
    | null;
  if (currentHex && parseInt(currentHex, 16) === cache.chainId) {
    return;
  }

  try {
    await ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: targetHex }],
    });
  } catch (err: unknown) {
    if (isUnrecognizedChainError(err)) {
      await ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: targetHex,
            chainName: cache.networkKey === 'qday_aevum' ? 'QDay Aevum Testnet' : 'Local Anvil EVM',
            nativeCurrency: {
              name: cache.networkKey === 'qday_aevum' ? 'tQDAY' : 'ETH',
              symbol: cache.networkKey === 'qday_aevum' ? 'tQDAY' : 'ETH',
              decimals: 18,
            },
            rpcUrls: [cache.rpcUrl],
            blockExplorerUrls: cache.explorerUrl ? [cache.explorerUrl] : undefined,
          },
        ],
      });
    } else {
      throw err;
    }
  }
}

export async function connectInjectedWallet(
  cache: ChainCacheRecord,
  airGapLocked: boolean,
  explicitProvider?: Eip1193Provider
): Promise<Address> {
  assertOnline(airGapLocked, 'Connect Web3 Wallet');
  const ethereum = explicitProvider ?? getInjectedProvider();
  if (!ethereum) {
    throw new Error(
      'No browser Web3 wallet detected. Open Glyph inside any mobile Web3 wallet browser (OKX, Trust, Coinbase, Rabby, MetaMask) or fund your Pocket Key directly via QR.'
    );
  }

  const accounts = (await ethereum.request({ method: 'eth_requestAccounts' })) as string[];
  if (!accounts?.length) {
    throw new Error('Wallet returned no accounts');
  }

  await ensureInjectedChain(ethereum, cache);
  // Only bind activeInjectedProvider after both account approval and chain switch succeed
  activeInjectedProvider = ethereum;
  return getAddress(accounts[0]);
}

export type ExecutionSigner =
  | { mode: 'injected'; address: Address }
  | { mode: 'local_key'; privateKey: Hex };

async function getWalletExecutionContext(
  cache: ChainCacheRecord,
  signer: ExecutionSigner,
  airGapLocked: boolean
) {
  assertOnline(airGapLocked, 'On-chain transaction');
  const chain = buildViemChain(cache);
  const publicClient = createPublicClient({ chain, transport: http(cache.rpcUrl, { timeout: 15_000 }) });

  if (signer.mode === 'local_key') {
    const account = privateKeyToAccount(signer.privateKey);
    const walletClient = createWalletClient({
      account,
      chain,
      transport: http(cache.rpcUrl, { timeout: 15_000 }),
    });
    return { publicClient, walletClient, account: account.address, chain };
  }

  const ethereum = getInjectedProvider();
  if (!ethereum) {
    throw new Error('Injected browser wallet unavailable');
  }
  await ensureInjectedChain(ethereum, cache);
  const walletClient = createWalletClient({
    account: getAddress(signer.address),
    chain,
    transport: custom(ethereum),
  });
  return { publicClient, walletClient, account: getAddress(signer.address), chain };
}

function assertRouterConfigured(routerAddress: Address) {
  if (!routerAddress || getAddress(routerAddress) === ZERO_ADDRESS) {
    throw new Error('GlyphRouter address is not configured. Open Network Setup to set or deploy it.');
  }
}

/**
 * Safe per-transaction batch limit calibrated to QDay Aevum's 30,000,000 block gas limit.
 * At ~188k-220k gas per settled glyph, 30 items consume ~6.0M-6.6M gas (~22% of block cap),
 * eliminating out-of-gas reverts on large dual-offline POS queues.
 */
export const MAX_BATCH_SETTLE_SIZE = 30;

export function chunkBatchItems<T>(items: readonly T[], maxBatchSize = MAX_BATCH_SETTLE_SIZE): T[][] {
  if (maxBatchSize <= 0 || !Number.isFinite(maxBatchSize)) {
    throw new Error('maxBatchSize must be a positive integer');
  }
  const size = Math.floor(maxBatchSize);
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export function assertReceiptSucceeded(
  receipt: { status: string },
  hash: Hex,
  action: string
): void {
  if (receipt.status !== 'success') {
    throw new Error(
      `${action} transaction reverted on-chain (tx: ${hash}). Local state was not updated.`
    );
  }
}

async function waitForSuccessfulReceipt(
  publicClient: ReturnType<typeof createPublicClient>,
  hash: Hex,
  action: string
) {
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  assertReceiptSucceeded(receipt, hash, action);
  return receipt;
}

export function toContractPayload(g: SignedGlyph, actualRelayerFee: bigint) {
  return {
    from: getAddress(g.from),
    merchant: getAddress(g.merchant),
    amount: g.amount,
    maxRelayerFee: g.maxRelayerFee,
    actualRelayerFee,
    memoHash: g.memoHash,
    salt: g.salt,
    validAfter: g.validAfter,
    validBefore: g.validBefore,
    v: g.v,
    r: g.r,
    s: g.s,
  };
}

export async function mintDemoTokensOnAnvil(params: {
  cache: ChainCacheRecord;
  pocketAddress: Address;
  amount: bigint;
  airGapLocked: boolean;
}): Promise<Hex> {
  if (params.cache.networkKey !== 'local_anvil') {
    throw new Error('Demo mint faucet is only available on Local Anvil EVM.');
  }
  const { publicClient, walletClient } = await getWalletExecutionContext(
    params.cache,
    { mode: 'local_key', privateKey: ANVIL_DEMO_RELAYER_PK },
    params.airGapLocked
  );
  const pocket = getAddress(params.pocketAddress);

  // Ensure pocketAddress also has small ETH gas so direct cancelGlyph works on Anvil
  const ethBal = await publicClient.getBalance({ address: pocket });
  if (ethBal < 50_000_000_000_000_000n) {
    const gasHash = await walletClient.sendTransaction({
      to: pocket,
      value: 100_000_000_000_000_000n,
    });
    await waitForSuccessfulReceipt(publicClient, gasHash, 'Demo gas funding');
  }

  const mintHash = await walletClient.writeContract({
    address: getAddress(params.cache.tokenAddress),
    abi: ERC3009_ABI,
    functionName: 'mint',
    args: [pocket, params.amount],
  });
  await waitForSuccessfulReceipt(publicClient, mintHash, 'Demo faucet mint');
  return mintHash;
}

export async function topUpPocketKey(params: {
  cache: ChainCacheRecord;
  signer: ExecutionSigner;
  pocketAddress: Address;
  amount: bigint;
  airGapLocked: boolean;
}): Promise<Hex> {
  const { publicClient, walletClient } = await getWalletExecutionContext(
    params.cache,
    params.signer,
    params.airGapLocked
  );
  const hash = await walletClient.writeContract({
    address: getAddress(params.cache.tokenAddress),
    abi: ERC3009_ABI,
    functionName: 'transfer',
    args: [getAddress(params.pocketAddress), params.amount],
  });
  await waitForSuccessfulReceipt(publicClient, hash, 'Pocket Key top-up');
  return hash;
}

/**
 * 0-gas Pocket Key sweep/withdraw back to the connected wallet using EIP-3009
 * `tUSD8.receiveWithAuthorization`. The Pocket Key signs offline in local memory
 * and the receiving wallet submits the transaction (paying gas).
 */
export async function withdrawPocketGaslessOnChain(params: {
  cache: ChainCacheRecord;
  walletSigner: ExecutionSigner;
  pocketPrivateKey: Hex;
  amount: bigint;
  airGapLocked: boolean;
}): Promise<Hex> {
  const { publicClient, walletClient, account } = await getWalletExecutionContext(
    params.cache,
    params.walletSigner,
    params.airGapLocked
  );

  const auth = await signDirectReceiveAuthorizationOffline({
    pocketPrivateKey: params.pocketPrivateKey,
    to: account,
    amount: params.amount,
    domain: params.cache.domain,
  });

  const hash = await walletClient.writeContract({
    address: getAddress(params.cache.tokenAddress),
    abi: ERC3009_ABI,
    functionName: 'receiveWithAuthorization',
    args: [
      auth.from,
      auth.to,
      auth.value,
      auth.validAfter,
      auth.validBefore,
      auth.nonce,
      auth.v,
      auth.r,
      auth.s,
    ],
  });
  await waitForSuccessfulReceipt(publicClient, hash, '0-gas Pocket Key sweep');
  return hash;
}

export async function settleSingleOnChain(params: {
  cache: ChainCacheRecord;
  signer: ExecutionSigner;
  glyph: SignedGlyph;
  actualRelayerFee: bigint;
  airGapLocked: boolean;
}): Promise<{ txHash: Hex; receiptId?: Hex }> {
  assertRouterConfigured(params.cache.routerAddress);
  const { publicClient, walletClient } = await getWalletExecutionContext(
    params.cache,
    params.signer,
    params.airGapLocked
  );
  const hash = await walletClient.writeContract({
    address: getAddress(params.cache.routerAddress),
    abi: GLYPH_ROUTER_ABI,
    functionName: 'settleGlyph',
    args: [toContractPayload(params.glyph, params.actualRelayerFee)],
  });
  const receipt = await waitForSuccessfulReceipt(publicClient, hash, 'Single glyph settlement');

  let receiptId: Hex | undefined;
  for (const log of receipt.logs) {
    try {
      const decoded = decodeEventLog({
        abi: GLYPH_ROUTER_ABI,
        data: log.data,
        topics: log.topics,
      });
      if (decoded.eventName === 'GlyphSettled') {
        receiptId = decoded.args.receiptId;
      }
    } catch {
      // Ignore non-router logs
    }
  }
  return { txHash: hash, receiptId };
}

export interface BatchChunkProgress {
  chunkIndex: number;
  totalChunks: number;
  txHash: Hex;
  succeededNonces: Hex[];
  failedItems: Array<{ nonce: Hex; reason: string }>;
}

export interface BatchSettlementResult {
  txHash: Hex;
  txHashes: Hex[];
  chunkCount: number;
  succeededNonces: Hex[];
  failedItems: Array<{ nonce: Hex; reason: string }>;
}

export function decodeBatchFailureReason(rawReason: Hex): string {
  if (!rawReason || rawReason === '0x') return 'Execution reverted';
  try {
    const err = decodeErrorResult({ abi: GLYPH_ROUTER_ABI, data: rawReason }) as {
      errorName: string;
      args?: readonly unknown[];
    };
    if (err.errorName === 'Error' && typeof err.args?.[0] === 'string') {
      return err.args[0];
    }
    return err.errorName;
  } catch {
    // Check standard Error(string) selector 0x08c379a0
    if (rawReason.startsWith('0x08c379a0') && rawReason.length >= 138) {
      try {
        const lenHex = rawReason.slice(74, 138);
        const len = parseInt(lenHex, 16);
        const msgHex = rawReason.slice(138, 138 + len * 2);
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = parseInt(msgHex.slice(i * 2, i * 2 + 2), 16);
        }
        return new TextDecoder().decode(bytes);
      } catch {
        return rawReason.slice(0, 18);
      }
    }
    return rawReason.slice(0, 18);
  }
}

export async function settleBatchOnChain(params: {
  cache: ChainCacheRecord;
  signer: ExecutionSigner;
  items: Array<{ glyph: SignedGlyph; actualRelayerFee: bigint }>;
  airGapLocked: boolean;
  maxBatchSize?: number;
  onChunkSettled?: (progress: BatchChunkProgress) => Promise<void> | void;
}): Promise<BatchSettlementResult> {
  assertRouterConfigured(params.cache.routerAddress);
  if (params.items.length === 0) {
    throw new Error('Cannot execute settleBatch with an empty queue.');
  }

  const { publicClient, walletClient } = await getWalletExecutionContext(
    params.cache,
    params.signer,
    params.airGapLocked
  );

  const chunks = chunkBatchItems(params.items, params.maxBatchSize ?? MAX_BATCH_SETTLE_SIZE);
  const txHashes: Hex[] = [];
  const succeededNonces: Hex[] = [];
  const failedItems: Array<{ nonce: Hex; reason: string }> = [];

  for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
    const chunk = chunks[chunkIndex];
    const payloads = chunk.map((item) =>
      toContractPayload(item.glyph, item.actualRelayerFee)
    );
    const hash = await walletClient.writeContract({
      address: getAddress(params.cache.routerAddress),
      abi: GLYPH_ROUTER_ABI,
      functionName: 'settleBatch',
      args: [payloads],
    });
    const receipt = await waitForSuccessfulReceipt(
      publicClient,
      hash,
      `Batch settlement (${chunkIndex + 1}/${chunks.length})`
    );

    const chunkSucceeded: Hex[] = [];
    const chunkFailed: Array<{ nonce: Hex; reason: string }> = [];

    for (const log of receipt.logs) {
      try {
        const decoded = decodeEventLog({
          abi: GLYPH_ROUTER_ABI,
          data: log.data,
          topics: log.topics,
        });
        if (decoded.eventName === 'GlyphSettled') {
          chunkSucceeded.push(decoded.args.nonce);
          succeededNonces.push(decoded.args.nonce);
        } else if (decoded.eventName === 'GlyphBatchItemFailed') {
          const failure = {
            nonce: decoded.args.nonce,
            reason: decodeBatchFailureReason(decoded.args.reason),
          };
          chunkFailed.push(failure);
          failedItems.push(failure);
        }
      } catch {
        // Ignore unrelated token Transfer / AuthorizationUsed logs
      }
    }

    txHashes.push(hash);

    if (params.onChunkSettled) {
      await params.onChunkSettled({
        chunkIndex,
        totalChunks: chunks.length,
        txHash: hash,
        succeededNonces: chunkSucceeded,
        failedItems: chunkFailed,
      });
    }
  }

  return {
    txHash: txHashes[txHashes.length - 1],
    txHashes,
    chunkCount: chunks.length,
    succeededNonces,
    failedItems,
  };
}

/**
 * Direct on-chain cancellation on GlyphRouter (caller must be the original `from` address).
 */
export async function cancelGlyphOnChain(params: {
  cache: ChainCacheRecord;
  signer: ExecutionSigner;
  nonce: Hex;
  airGapLocked: boolean;
}): Promise<Hex> {
  assertRouterConfigured(params.cache.routerAddress);
  const { publicClient, walletClient } = await getWalletExecutionContext(
    params.cache,
    params.signer,
    params.airGapLocked
  );
  const hash = await walletClient.writeContract({
    address: getAddress(params.cache.routerAddress),
    abi: GLYPH_ROUTER_ABI,
    functionName: 'cancelGlyph',
    args: [params.nonce],
  });
  await waitForSuccessfulReceipt(publicClient, hash, 'Glyph cancellation');
  return hash;
}

/**
 * 0-gas Pocket Key cancellation via EIP-3009 `tUSD8.cancelAuthorization`.
 * The Pocket Key signs CancelAuthorization(authorizer, nonce) locally, while any
 * gas-funded wallet (connected MetaMask or Anvil relayer) submits the transaction.
 */
export async function cancelAuthorizationGaslessOnChain(params: {
  cache: ChainCacheRecord;
  relayerSigner: ExecutionSigner;
  pocketPrivateKey: Hex;
  nonce: Hex;
  airGapLocked: boolean;
}): Promise<Hex> {
  const { publicClient, walletClient } = await getWalletExecutionContext(
    params.cache,
    params.relayerSigner,
    params.airGapLocked
  );

  const signed = await signCancelAuthorizationOffline({
    pocketPrivateKey: params.pocketPrivateKey,
    nonce: params.nonce,
    domain: params.cache.domain,
  });

  const hash = await walletClient.writeContract({
    address: getAddress(params.cache.tokenAddress),
    abi: ERC3009_ABI,
    functionName: 'cancelAuthorization',
    args: [signed.authorizer, signed.nonce, signed.v, signed.r, signed.s],
  });
  await waitForSuccessfulReceipt(publicClient, hash, '0-gas EIP-3009 cancellation');
  return hash;
}

export async function refundGlyphOnChain(params: {
  cache: ChainCacheRecord;
  signer: ExecutionSigner;
  receiptId: Hex;
  amount: bigint;
  airGapLocked: boolean;
}): Promise<Hex> {
  assertRouterConfigured(params.cache.routerAddress);
  const { publicClient, walletClient, account } = await getWalletExecutionContext(
    params.cache,
    params.signer,
    params.airGapLocked
  );

  const routerAddr = getAddress(params.cache.routerAddress);
  const tokenAddr = getAddress(params.cache.tokenAddress);

  const currentAllowance = await publicClient.readContract({
    address: tokenAddr,
    abi: ERC3009_ABI,
    functionName: 'allowance',
    args: [account, routerAddr],
  });

  if (currentAllowance < params.amount) {
    const approveHash = await walletClient.writeContract({
      address: tokenAddr,
      abi: ERC3009_ABI,
      functionName: 'approve',
      args: [routerAddr, params.amount],
    });
    await waitForSuccessfulReceipt(publicClient, approveHash, 'Refund token approval');
  }

  const refundHash = await walletClient.writeContract({
    address: routerAddr,
    abi: GLYPH_ROUTER_ABI,
    functionName: 'refundGlyph',
    args: [params.receiptId],
  });
  await waitForSuccessfulReceipt(publicClient, refundHash, 'Merchant refund');
  return refundHash;
}

export interface OnChainReceiptItem {
  receiptId: Hex;
  from: Address;
  merchant: Address;
  nonce: Hex;
  amount: bigint;
  relayerFee: bigint;
  relayer: Address;
  memoHash: Hex;
  settledAt: number;
  refunded: boolean;
  txHash: Hex;
  blockNumber: bigint;
}

/**
 * Splits [startBlock..latestBlock] into inclusive chunks where every chunk span
 * (toBlock - fromBlock + 1) is strictly <= maxChunkSize (e.g., 900 for QDay RPC's 1000-block limit).
 */
export function buildLogBlockRanges(
  latestBlock: bigint,
  startBlock: bigint,
  maxChunkSize: bigint
): Array<{ fromBlock: bigint; toBlock: bigint }> {
  if (maxChunkSize <= 0n || latestBlock < startBlock) return [];
  const ranges: Array<{ fromBlock: bigint; toBlock: bigint }> = [];
  let cursor = startBlock;
  while (cursor <= latestBlock) {
    const end = cursor + maxChunkSize - 1n;
    const toBlock = end < latestBlock ? end : latestBlock;
    ranges.push({ fromBlock: cursor, toBlock });
    cursor = toBlock + 1n;
  }
  return ranges;
}

const GLYPH_SETTLED_EVENT = {
  type: 'event',
  name: 'GlyphSettled',
  inputs: [
    { indexed: true, name: 'receiptId', type: 'bytes32' },
    { indexed: true, name: 'from', type: 'address' },
    { indexed: true, name: 'merchant', type: 'address' },
    { indexed: false, name: 'nonce', type: 'bytes32' },
    { indexed: false, name: 'amount', type: 'uint256' },
    { indexed: false, name: 'relayerFee', type: 'uint256' },
    { indexed: false, name: 'relayer', type: 'address' },
    { indexed: false, name: 'memoHash', type: 'bytes32' },
  ],
} as const;

interface DecodedSettledLog {
  receiptId: Hex;
  from: Address;
  merchant: Address;
  nonce: Hex;
  amount: bigint;
  relayerFee: bigint;
  relayer: Address;
  memoHash: Hex;
  txHash: Hex;
  blockNumber: bigint;
}

async function fetchSettledLogsViaExplorer(
  cache: ChainCacheRecord,
  routerAddr: Address
): Promise<DecodedSettledLog[] | null> {
  if (!cache.explorerUrl) return null;
  const fromBlock = cache.deployBlock && cache.deployBlock > 0 ? cache.deployBlock : 0;
  const baseUrl = cache.explorerUrl.replace(/\/$/, '');
  const url = `${baseUrl}/api?module=logs&action=getLogs&fromBlock=${fromBlock}&toBlock=latest&address=${routerAddr}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) return null;

    const json = (await resp.json()) as {
      status?: string;
      result?: Array<{
        data: Hex;
        topics: [Hex, ...Hex[]];
        transactionHash: Hex;
        blockNumber: string;
      }>;
    };
    if (!Array.isArray(json.result)) return null;

    const decodedList: DecodedSettledLog[] = [];
    for (const raw of json.result) {
      if (!raw?.topics?.length || !raw.transactionHash || !raw.blockNumber) continue;
      try {
        const decoded = decodeEventLog({
          abi: GLYPH_ROUTER_ABI,
          data: raw.data,
          topics: raw.topics,
        });
        if (decoded.eventName !== 'GlyphSettled') continue;
        decodedList.push({
          receiptId: decoded.args.receiptId,
          from: decoded.args.from,
          merchant: decoded.args.merchant,
          nonce: decoded.args.nonce,
          amount: decoded.args.amount,
          relayerFee: decoded.args.relayerFee,
          relayer: decoded.args.relayer,
          memoHash: decoded.args.memoHash,
          txHash: raw.transactionHash,
          blockNumber: BigInt(raw.blockNumber),
        });
      } catch {
        // Ignore non-GlyphSettled router events (e.g. GlyphBatchItemFailed, GlyphRefunded)
      }
    }
    return decodedList;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSettledReceiptsFromRpc(
  cache: ChainCacheRecord,
  airGapLocked: boolean
): Promise<OnChainReceiptItem[]> {
  assertRouterConfigured(cache.routerAddress);
  const client = makePublicClient(cache, airGapLocked);
  const routerAddr = getAddress(cache.routerAddress);

  // Fast full-history path on QDay Blockscout Explorer API, with automatic chunked RPC fallback
  let settledLogs = await fetchSettledLogsViaExplorer(cache, routerAddr);

  if (settledLogs === null) {
    const latest = await client.getBlockNumber();
    const preset = NETWORK_PRESETS[cache.networkKey];
    const maxChunk = BigInt(preset.maxLogBlockRange);
    const maxLookback = cache.networkKey === 'qday_aevum' ? maxChunk * 15n : maxChunk;
    const fallbackStart = latest > maxLookback ? latest - maxLookback : 0n;
    const deployStart =
      cache.deployBlock && cache.deployBlock > 0 ? BigInt(cache.deployBlock) : fallbackStart;
    const effectiveStart = deployStart > fallbackStart ? deployStart : fallbackStart;

    const ranges = buildLogBlockRanges(latest, effectiveStart, maxChunk);

    const allLogs: Array<Awaited<ReturnType<typeof client.getLogs>>[number]> = [];
    for (let i = 0; i < ranges.length; i += 3) {
      const slice = ranges.slice(i, i + 3);
      const chunkResults = await Promise.all(
        slice.map((r) =>
          client.getLogs({
            address: routerAddr,
            event: GLYPH_SETTLED_EVENT,
            fromBlock: r.fromBlock,
            toBlock: r.toBlock,
          })
        )
      );
      for (const chunkLogs of chunkResults) {
        allLogs.push(...chunkLogs);
      }
    }

    settledLogs = [];
    for (const log of allLogs) {
      const args = (log as {
        args?: {
          receiptId?: Hex;
          from?: Address;
          merchant?: Address;
          nonce?: Hex;
          amount?: bigint;
          relayerFee?: bigint;
          relayer?: Address;
          memoHash?: Hex;
        };
      }).args;
      if (
        !args?.receiptId ||
        !args.from ||
        !args.merchant ||
        !args.nonce ||
        args.amount === undefined ||
        args.relayerFee === undefined ||
        !args.relayer ||
        !args.memoHash ||
        !log.transactionHash ||
        log.blockNumber === null
      ) {
        continue;
      }
      settledLogs.push({
        receiptId: args.receiptId,
        from: args.from,
        merchant: args.merchant,
        nonce: args.nonce,
        amount: args.amount,
        relayerFee: args.relayerFee,
        relayer: args.relayer,
        memoHash: args.memoHash,
        txHash: log.transactionHash,
        blockNumber: log.blockNumber,
      });
    }
  }

  // Hydrate on-chain refunded status & settledAt timestamp in parallel batches of 6
  const results: OnChainReceiptItem[] = [];
  for (let i = 0; i < settledLogs.length; i += 6) {
    const batch = settledLogs.slice(i, i + 6);
    const hydrated = await Promise.all(
      batch.map(async (item) => {
        const tuple = await client.readContract({
          address: routerAddr,
          abi: GLYPH_ROUTER_ABI,
          functionName: 'receipts',
          args: [item.receiptId],
        });
        return {
          ...item,
          settledAt: Number(tuple[5]),
          refunded: tuple[6],
        };
      })
    );
    results.push(...hydrated);
  }

  return results.sort((a, b) => Number(b.blockNumber - a.blockNumber));
}

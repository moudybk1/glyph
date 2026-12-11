import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Address, Hex } from 'viem';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { CASH_EASE } from './components/MotionPrimitives';
import {
  HeaderBar,
  type HeaderSurfaceTone,
  type TabId,
  type ViewMode,
} from './components/HeaderBar';
import { ConnectWalletModal } from './components/ConnectWalletModal';
import { FlowGuideBar } from './components/FlowGuideBar';
import { LandingPage } from './components/LandingPage';
import { NavigationOverlay } from './components/NavigationOverlay';
import { NetworkConfigModal } from './components/NetworkConfigModal';
import { PayTab } from './components/PayTab';
import { PosTab } from './components/PosTab';
import { QueueTab } from './components/QueueTab';
import { ReceiptsTab } from './components/ReceiptsTab';
import { type SignOfflineResult, type OfflineVerificationResult } from './lib/eip3009';
import {
  ANVIL_DEMO_MERCHANT_PK,
  ANVIL_DEMO_RELAYER_PK,
  NETWORK_PRESETS,
  ZERO_ADDRESS,
  type NetworkProfile,
} from './lib/networks';
import {
  computeActiveOfflineSpent,
  deserializeGlyphPayload,
  getActiveNetworkKey,
  getAirGapLock,
  getCachedPocketBalance,
  getChainCache,
  getOrCreatePocketKey,
  getPosMerchantAddress,
  listQueuedGlyphs,
  listSignedOutbox,
  recordOfflineSpend,
  removeQueuedGlyph,
  rotatePocketKey,
  saveChainCache,
  serializeGlyphPayload,
  setActiveNetworkKey,
  setAirGapLock,
  setCachedPocketBalance,
  setPocketPrivateKey,
  setPosMerchantAddress,
  upsertQueuedGlyph,
  upsertSignedOutbox,
  type ChainCacheRecord,
  type QueuedGlyphRecord,
  type SignedOutboxRecord,
} from './lib/pocketKey';
import {
  cancelAuthorizationGaslessOnChain,
  cancelGlyphOnChain,
  clearActiveWalletProvider,
  connectInjectedWallet,
  fetchPocketTokenBalance,
  fetchSettledReceiptsFromRpc,
  mintDemoTokensOnAnvil,
  refundGlyphOnChain,
  settleBatchOnChain,
  settleSingleOnChain,
  subscribeInjectedWalletEvents,
  syncTokenDomainFromRpc,
  topUpPocketKey,
  withdrawPocketGaslessOnChain,
  type Eip1193Provider,
  type ExecutionSigner,
  type OnChainReceiptItem,
} from './lib/settlement';

import {
  buildAppSubdomainUrl,
  buildLandingDomainUrl,
  isAppSubdomainHost,
  isLandingDomainHost,
  resolveRoute,
} from './lib/routing';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function getCurrentRoute() {
  if (typeof window === 'undefined') {
    return {
      viewMode: 'landing' as ViewMode,
      tab: 'pay' as TabId,
      redirectToAppUrl: null,
      landingSectionId: null,
    };
  }
  return resolveRoute(window.location);
}

export default function App() {
  const initialRoute = useMemo(() => getCurrentRoute(), []);
  const [viewMode, setViewMode] = useState<ViewMode>(initialRoute.viewMode);
  const [activeTab, setActiveTab] = useState<TabId>(initialRoute.tab);
  const [surfaceTone, setSurfaceTone] = useState<HeaderSurfaceTone>('green');
  const [menuOpen, setMenuOpen] = useState(false);

  const [browserOnline, setBrowserOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [airGapLocked, setAirGapLockedState] = useState<boolean>(() => getAirGapLock());
  const [swReady, setSwReady] = useState<boolean>(false);

  const [networkKey, setNetworkKey] = useState<NetworkProfile['key']>(() => getActiveNetworkKey());
  const [chainCache, setChainCache] = useState<ChainCacheRecord>(() => {
    const preset = NETWORK_PRESETS[getActiveNetworkKey()];
    return {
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
  });

  const [pocket, setPocket] = useState<{ privateKey: Hex; address: Address }>(() =>
    getOrCreatePocketKey()
  );
  const [balanceState, setBalanceState] = useState(() =>
    getCachedPocketBalance(networkKey, pocket.address)
  );
  const [posMerchantAddress, setPosMerchantState] = useState<Address | ''>(() =>
    getPosMerchantAddress(getActiveNetworkKey())
  );
  const [walletAddress, setWalletAddress] = useState<Address | null>(null);
  const [walletLabel, setWalletLabel] = useState<string>('');
  const [walletModalOpen, setWalletModalOpen] = useState(false);

  const [queuedItems, setQueuedItems] = useState<QueuedGlyphRecord[]>([]);
  const [signedOutbox, setSignedOutbox] = useState<SignedOutboxRecord[]>([]);
  const [onChainReceipts, setOnChainReceipts] = useState<OnChainReceiptItem[]>([]);
  const [receiptsAutoSyncing, setReceiptsAutoSyncing] = useState(false);
  const [nowSec, setNowSec] = useState<number>(() => Math.floor(Date.now() / 1000));
  const [installPromptEvent, setInstallPromptEvent] = useState<BeforeInstallPromptEvent | null>(
    null
  );

  const [networkModalOpen, setNetworkModalOpen] = useState(false);
  const [pendingPosRequestUri, setPendingPosRequestUri] = useState<string | null>(null);
  const [incomingGlyphFromPay, setIncomingGlyphFromPay] = useState<string | null>(null);

  // Redirect direct app routes opened on easyglyph.fun -> app.easyglyph.fun when online,
  // and scroll to deep-linked landing section anchors (#protocol, #security, etc.).
  useEffect(() => {
    if (initialRoute.redirectToAppUrl && navigator.onLine) {
      window.location.replace(initialRoute.redirectToAppUrl);
      return;
    }
    if (initialRoute.viewMode === 'landing' && initialRoute.landingSectionId) {
      const targetId = initialRoute.landingSectionId;
      window.setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
    }
  }, [initialRoute]);

  // Sync URL hash <-> viewMode/activeTab for seamless Back/Forward & Airplane Mode refresh
  useEffect(() => {
    const onHashChange = () => {
      const parsed = getCurrentRoute();
      if (parsed.redirectToAppUrl && navigator.onLine) {
        window.location.replace(parsed.redirectToAppUrl);
        return;
      }
      setViewMode(parsed.viewMode);
      setActiveTab(parsed.tab);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateToApp = useCallback(
    (tab: TabId = 'pay') => {
      const host = window.location.hostname;
      // From easyglyph.fun / www.easyglyph.fun -> open dedicated app.easyglyph.fun subdomain when online
      if (isLandingDomainHost(host) && browserOnline && !airGapLocked) {
        window.location.assign(buildAppSubdomainUrl(tab));
        return;
      }

      setActiveTab(tab);
      setViewMode('app');
      const targetHash = isAppSubdomainHost(host) ? `#/${tab}` : `#/app/${tab}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [browserOnline, airGapLocked]
  );

  const navigateToLanding = useCallback(
    (sectionId?: string) => {
      const host = window.location.hostname;
      // From app.easyglyph.fun -> return to easyglyph.fun when online; stay inside cached origin if offline
      if (isAppSubdomainHost(host) && browserOnline && !airGapLocked) {
        window.location.assign(buildLandingDomainUrl(sectionId));
        return;
      }

      const wasInApp = viewMode === 'app';
      setViewMode('landing');
      if (!sectionId) {
        setSurfaceTone('green');
      }
      const targetHash = sectionId ? `#${sectionId}` : '#/';
      if (window.location.hash !== targetHash && (sectionId || window.location.hash !== '')) {
        window.location.hash = targetHash;
      }
      if (sectionId) {
        window.setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }, wasInApp ? 240 : 60);
      } else {
        window.scrollTo({ top: 0, behavior: (wasInApp ? 'instant' : 'smooth') as ScrollBehavior });
      }
    },
    [viewMode, browserOnline, airGapLocked]
  );

  // Track OS Airplane Mode / network status
  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Track PWA Service Worker offline-ready status & native install prompt
  useEffect(() => {
    const onSwReady = () => setSwReady(true);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPromptEvent(null);
    };
    window.addEventListener('glyph:sw-ready', onSwReady);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      if (navigator.serviceWorker.controller) {
        setSwReady(true);
      } else {
        navigator.serviceWorker.ready
          .then(() => setSwReady(true))
          .catch(() => undefined);
      }
    }
    return () => {
      window.removeEventListener('glyph:sw-ready', onSwReady);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  // Periodic 15s clock tick so expired outbox glyphs drop cleanly from active offline commitments
  useEffect(() => {
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const handleInstallPwa = useCallback(async () => {
    if (!installPromptEvent) return;
    try {
      await installPromptEvent.prompt();
      await installPromptEvent.userChoice;
    } catch {
      // Ignore user cancellation
    } finally {
      setInstallPromptEvent(null);
    }
  }, [installPromptEvent]);

  // Keep active Web3 wallet (EIP-6963 or injected) account/chain changes synced
  useEffect(() => {
    return subscribeInjectedWalletEvents({
      onAccountsChanged: (addr) => {
        setWalletAddress(addr);
        if (!addr) {
          setWalletLabel('');
          clearActiveWalletProvider();
          return;
        }
        setPosMerchantState((prev) => {
          if (prev) return prev;
          setPosMerchantAddress(getActiveNetworkKey(), addr);
          return addr;
        });
      },
      onChainChanged: (chainId) => {
        if (chainId === NETWORK_PRESETS.qday_aevum.chainId) {
          setActiveNetworkKey('qday_aevum');
          setNetworkKey('qday_aevum');
        } else if (chainId === NETWORK_PRESETS.local_anvil.chainId) {
          setActiveNetworkKey('local_anvil');
          setNetworkKey('local_anvil');
        }
      },
    });
  }, [walletLabel]);

  const reloadSeqRef = useRef(0);
  const autoSyncBalSeqRef = useRef(0);
  const autoSyncedReceiptsNetRef = useRef<string>('');

  // Load network-scoped IndexedDB state on startup and network switch (race-guarded)
  const reloadIndexedDb = useCallback(async (netKey: NetworkProfile['key']) => {
    const seq = ++reloadSeqRef.current;
    const [cache, queue, outbox] = await Promise.all([
      getChainCache(netKey),
      listQueuedGlyphs(netKey),
      listSignedOutbox(netKey),
    ]);
    if (seq !== reloadSeqRef.current) return;
    setChainCache(cache);
    setQueuedItems(queue);
    setSignedOutbox(outbox);
    setOnChainReceipts([]);
    autoSyncedReceiptsNetRef.current = '';
    setPosMerchantState(getPosMerchantAddress(netKey));
    setPendingPosRequestUri(null);
  }, []);

  useEffect(() => {
    reloadIndexedDb(networkKey);
  }, [networkKey, reloadIndexedDb]);

  // Reload per-(network, pocket) cached balance whenever network or pocket key changes
  useEffect(() => {
    setBalanceState(getCachedPocketBalance(networkKey, pocket.address));
  }, [networkKey, pocket.address]);

  const isOffline = !browserOnline || airGapLocked;

  // Silent background Pocket Key balance sync when online & not air-gap locked (0 RPC when offline)
  useEffect(() => {
    if (isOffline) return;
    if (chainCache.networkKey !== networkKey) return;
    if (!chainCache.tokenAddress || chainCache.tokenAddress === ZERO_ADDRESS) return;

    const seq = ++autoSyncBalSeqRef.current;
    let active = true;

    fetchPocketTokenBalance(chainCache, pocket.address, airGapLocked)
      .then((bal) => {
        if (!active || seq !== autoSyncBalSeqRef.current) return;
        setCachedPocketBalance(chainCache.networkKey, pocket.address, bal, false);
        setBalanceState((prev) => ({ ...prev, cached: bal }));
      })
      .catch(() => {
        // Silent fallback to cached IndexedDB/localStorage balance
      });

    return () => {
      active = false;
    };
  }, [isOffline, airGapLocked, networkKey, chainCache, pocket.address]);

  // Silent auto-sync of on-chain GlyphSettled receipts when online in App mode (especially Receipts tab)
  useEffect(() => {
    if (isOffline || viewMode !== 'app') return;
    if (chainCache.networkKey !== networkKey) return;
    if (!chainCache.routerAddress || chainCache.routerAddress === ZERO_ADDRESS) return;
    const syncScope = `${chainCache.networkKey}:${chainCache.routerAddress.toLowerCase()}`;
    if (autoSyncedReceiptsNetRef.current === syncScope) return;
    if (activeTab !== 'receipts' && chainCache.networkKey !== 'qday_aevum') return;

    let active = true;
    autoSyncedReceiptsNetRef.current = syncScope;
    setReceiptsAutoSyncing(true);

    fetchSettledReceiptsFromRpc(chainCache, airGapLocked)
      .then((items) => {
        if (!active) return;
        setOnChainReceipts(items);
      })
      .catch(() => {
        // Allow retry if initial fetch failed (e.g. local Anvil offline)
        if (active && autoSyncedReceiptsNetRef.current === syncScope) {
          autoSyncedReceiptsNetRef.current = '';
        }
      })
      .finally(() => {
        if (active) setReceiptsAutoSyncing(false);
      });

    return () => {
      active = false;
    };
  }, [isOffline, airGapLocked, viewMode, activeTab, networkKey, chainCache]);

  const getExecutionSigner = useCallback(
    (role: 'buyer' | 'relayer' | 'merchant' = 'buyer'): ExecutionSigner => {
      if (walletAddress) {
        return { mode: 'injected', address: walletAddress };
      }
      if (chainCache.networkKey === 'local_anvil') {
        if (role === 'relayer') {
          return { mode: 'local_key', privateKey: ANVIL_DEMO_RELAYER_PK };
        }
        if (role === 'merchant') {
          return { mode: 'local_key', privateKey: ANVIL_DEMO_MERCHANT_PK };
        }
      }
      if (chainCache.networkKey === 'qday_aevum') {
        throw new Error(
          'Connect any EVM Web3 wallet (Rabby, OKX, Trust, Coinbase, MetaMask, etc.) to submit transactions on QDay Aevum Testnet.'
        );
      }
      return { mode: 'local_key', privateKey: pocket.privateKey };
    },
    [walletAddress, chainCache.networkKey, pocket.privateKey]
  );

  const existingNonces = useMemo(() => {
    return new Set(queuedItems.map((i) => i.commitmentNonce.toLowerCase()));
  }, [queuedItems]);

  const queuedCount = useMemo(
    () => queuedItems.filter((i) => i.status === 'QUEUED').length,
    [queuedItems]
  );

  const localSettled = useMemo(
    () => queuedItems.filter((i) => i.status === 'SETTLED'),
    [queuedItems]
  );

  const settledNonces = useMemo(() => {
    const set = new Set<string>();
    for (const r of onChainReceipts) set.add(r.nonce.toLowerCase());
    for (const q of localSettled) set.add(q.commitmentNonce.toLowerCase());
    return set;
  }, [onChainReceipts, localSettled]);

  const activeOfflineSpent = useMemo(
    () =>
      computeActiveOfflineSpent({
        outbox: signedOutbox,
        pocketAddress: pocket.address,
        settledNonces,
        nowSec,
      }),
    [signedOutbox, pocket.address, settledNonces, nowSec]
  );

  const availableBalance =
    balanceState.cached > activeOfflineSpent ? balanceState.cached - activeOfflineSpent : 0n;

  const handleToggleAirGapLock = () => {
    const next = !airGapLocked;
    setAirGapLockedState(next);
    setAirGapLock(next);
  };

  const handleSelectNetwork = (key: NetworkProfile['key']) => {
    setActiveNetworkKey(key);
    setNetworkKey(key);
  };

  const handleSaveAddresses = async (
    routerAddress: Address,
    tokenAddress: Address,
    rpcUrl: string
  ) => {
    const updated: ChainCacheRecord = {
      ...chainCache,
      routerAddress,
      tokenAddress,
      rpcUrl,
      domain: {
        ...chainCache.domain,
        verifyingContract: tokenAddress,
      },
    };
    await saveChainCache(updated);
    setChainCache(updated);
  };

  const handleSyncRpc = async () => {
    const updated = await syncTokenDomainFromRpc(chainCache, airGapLocked);
    await saveChainCache(updated);
    setChainCache(updated);
  };

  const handleConnectWallet = async (provider?: Eip1193Provider, label?: string) => {
    const addr = await connectInjectedWallet(chainCache, airGapLocked, provider);
    setWalletAddress(addr);
    setWalletLabel(label || 'Web3 Wallet');
    if (!posMerchantAddress) {
      setPosMerchantAddress(chainCache.networkKey, addr);
      setPosMerchantState(addr);
    }
  };

  const handleDisconnectWallet = () => {
    clearActiveWalletProvider();
    setWalletAddress(null);
    setWalletLabel('');
  };

  const handleRefreshBalance = async () => {
    const bal = await fetchPocketTokenBalance(chainCache, pocket.address, airGapLocked);
    // Preserve active unsettled offline commitments derived from signedOutbox
    setCachedPocketBalance(chainCache.networkKey, pocket.address, bal, false);
    setBalanceState((prev) => ({ ...prev, cached: bal }));
  };

  const handleTopUpPocket = async (amountRaw: bigint) => {
    const signer = getExecutionSigner('buyer');
    const txHash = await topUpPocketKey({
      cache: chainCache,
      signer,
      pocketAddress: pocket.address,
      amount: amountRaw,
      airGapLocked,
    });
    await handleRefreshBalance();
    return txHash;
  };

  const handleWithdrawFromPocket = async (amountRaw: bigint) => {
    if (!walletAddress) {
      throw new Error('Connect your browser wallet first to receive swept funds.');
    }
    const txHash = await withdrawPocketGaslessOnChain({
      cache: chainCache,
      walletSigner: { mode: 'injected', address: walletAddress },
      pocketPrivateKey: pocket.privateKey,
      amount: amountRaw,
      airGapLocked,
    });
    await handleRefreshBalance();
    return txHash;
  };

  const handleFaucetMint = async () => {
    const amountRaw = 500n * 10n ** BigInt(chainCache.decimals);
    const txHash = await mintDemoTokensOnAnvil({
      cache: chainCache,
      pocketAddress: pocket.address,
      amount: amountRaw,
      airGapLocked,
    });
    await handleRefreshBalance();
    return txHash;
  };

  const handleSignedGlyph = async (res: SignOfflineResult) => {
    recordOfflineSpend(chainCache.networkKey, pocket.address, res.glyph.amount);
    setBalanceState(getCachedPocketBalance(chainCache.networkKey, pocket.address));

    const record: SignedOutboxRecord = {
      commitmentNonce: res.commitmentNonce,
      receiptId: res.receiptId,
      rawGlyph: res.glyphString,
      payload: serializeGlyphPayload(res.glyph),
      memo: res.memo,
      networkKey: chainCache.networkKey,
      createdAt: Date.now(),
    };
    await upsertSignedOutbox(record);
    setSignedOutbox(await listSignedOutbox(chainCache.networkKey));
  };

  const handleQueueForBatch = async (
    verification: OfflineVerificationResult,
    rawGlyph: string,
    actualRelayerFee: bigint,
    memo: string
  ) => {
    const record: QueuedGlyphRecord = {
      commitmentNonce: verification.commitmentNonce,
      receiptId: verification.receiptId,
      rawGlyph,
      payload: serializeGlyphPayload(verification.glyph),
      memo,
      actualRelayerFee: actualRelayerFee.toString(),
      status: 'QUEUED',
      networkKey: chainCache.networkKey,
      createdAt: Date.now(),
    };
    await upsertQueuedGlyph(record);
    setQueuedItems(await listQueuedGlyphs(chainCache.networkKey));
  };

  const handleSettleNow = async (
    verification: OfflineVerificationResult,
    rawGlyph: string,
    actualRelayerFee: bigint,
    memo: string
  ) => {
    const { txHash } = await settleSingleOnChain({
      cache: chainCache,
      signer: getExecutionSigner('relayer'),
      glyph: verification.glyph,
      actualRelayerFee,
      airGapLocked,
    });

    const record: QueuedGlyphRecord = {
      commitmentNonce: verification.commitmentNonce,
      receiptId: verification.receiptId,
      rawGlyph,
      payload: serializeGlyphPayload(verification.glyph),
      memo,
      actualRelayerFee: actualRelayerFee.toString(),
      status: 'SETTLED',
      networkKey: chainCache.networkKey,
      createdAt: Date.now(),
      settledAt: Date.now(),
      txHash,
    };
    await upsertQueuedGlyph(record);
    setQueuedItems(await listQueuedGlyphs(chainCache.networkKey));
    if (verification.glyph.from.toLowerCase() === pocket.address.toLowerCase()) {
      await handleRefreshBalance().catch(() => undefined);
    }
    return txHash;
  };

  const handleSettleBatch = async (
    items: QueuedGlyphRecord[],
    onProgress?: (progress: { chunkIndex: number; totalChunks: number }) => void
  ) => {
    const batchInputs = items.map((item) => ({
      glyph: deserializeGlyphPayload(item.payload),
      actualRelayerFee: BigInt(item.actualRelayerFee),
    }));
    const itemByNonce = new Map(
      items.map((item) => [item.commitmentNonce.toLowerCase(), item])
    );

    let pocketSettled = false;

    const result = await settleBatchOnChain({
      cache: chainCache,
      signer: getExecutionSigner('relayer'),
      items: batchInputs,
      airGapLocked,
      onChunkSettled: async (chunk) => {
        onProgress?.({ chunkIndex: chunk.chunkIndex + 1, totalChunks: chunk.totalChunks });

        for (const nonce of chunk.succeededNonces) {
          const matched = itemByNonce.get(nonce.toLowerCase());
          if (matched) {
            if (matched.payload.from.toLowerCase() === pocket.address.toLowerCase()) {
              pocketSettled = true;
            }
            await upsertQueuedGlyph({
              ...matched,
              status: 'SETTLED',
              settledAt: Date.now(),
              txHash: chunk.txHash,
              errorReason: undefined,
            });
          }
        }
        for (const failed of chunk.failedItems) {
          const matched = itemByNonce.get(failed.nonce.toLowerCase());
          if (matched) {
            await upsertQueuedGlyph({
              ...matched,
              status: 'FAILED',
              txHash: chunk.txHash,
              errorReason: failed.reason,
            });
          }
        }

        // Persist and refresh UI immediately after every chunk so partial multi-tx batches never lose state
        setQueuedItems(await listQueuedGlyphs(chainCache.networkKey));
      },
    });

    if (pocketSettled) {
      await handleRefreshBalance().catch(() => undefined);
    }

    return {
      txHash: result.txHash,
      txHashes: result.txHashes,
      chunkCount: result.chunkCount,
      succeeded: result.succeededNonces.length,
      failed: result.failedItems.length,
    };
  };

  const handleSettleSingleQueued = async (item: QueuedGlyphRecord) => {
    const { txHash } = await settleSingleOnChain({
      cache: chainCache,
      signer: getExecutionSigner('relayer'),
      glyph: deserializeGlyphPayload(item.payload),
      actualRelayerFee: BigInt(item.actualRelayerFee),
      airGapLocked,
    });
    await upsertQueuedGlyph({
      ...item,
      status: 'SETTLED',
      settledAt: Date.now(),
      txHash,
    });
    setQueuedItems(await listQueuedGlyphs(chainCache.networkKey));
    if (item.payload.from.toLowerCase() === pocket.address.toLowerCase()) {
      await handleRefreshBalance().catch(() => undefined);
    }
    return txHash;
  };

  const handleRemoveQueued = async (nonce: Hex) => {
    await removeQueuedGlyph(nonce);
    setQueuedItems(await listQueuedGlyphs(chainCache.networkKey));
  };

  const handleRefreshReceipts = async () => {
    const items = await fetchSettledReceiptsFromRpc(chainCache, airGapLocked);
    setOnChainReceipts(items);
  };

  const handleRefundReceipt = async (receiptId: Hex, amount: bigint) => {
    const txHash = await refundGlyphOnChain({
      cache: chainCache,
      signer: getExecutionSigner('merchant'),
      receiptId,
      amount,
      airGapLocked,
    });

    const localMatch = queuedItems.find(
      (q) => q.receiptId.toLowerCase() === receiptId.toLowerCase()
    );
    if (localMatch) {
      await upsertQueuedGlyph({
        ...localMatch,
        refunded: true,
        refundTxHash: txHash,
      });
      setQueuedItems(await listQueuedGlyphs(chainCache.networkKey));
    }

    await handleRefreshReceipts().catch(() => undefined);
    return txHash;
  };

  const handleCancelNonce = async (nonce: Hex, authorizer?: Address) => {
    const isPocketAuthorizer =
      !authorizer || authorizer.toLowerCase() === pocket.address.toLowerCase();

    let txHash: Hex;
    if (isPocketAuthorizer) {
      txHash = await cancelAuthorizationGaslessOnChain({
        cache: chainCache,
        relayerSigner: getExecutionSigner('relayer'),
        pocketPrivateKey: pocket.privateKey,
        nonce,
        airGapLocked,
      });
    } else {
      txHash = await cancelGlyphOnChain({
        cache: chainCache,
        signer: getExecutionSigner('buyer'),
        nonce,
        airGapLocked,
      });
    }

    const outboxMatch = signedOutbox.find(
      (o) => o.commitmentNonce.toLowerCase() === nonce.toLowerCase()
    );
    if (outboxMatch) {
      await upsertSignedOutbox({
        ...outboxMatch,
        cancelled: true,
        cancelTxHash: txHash,
      });
      setSignedOutbox(await listSignedOutbox(chainCache.networkKey));
    }

    const queuedMatch = queuedItems.find(
      (q) => q.commitmentNonce.toLowerCase() === nonce.toLowerCase() && q.status === 'QUEUED'
    );
    if (queuedMatch) {
      await upsertQueuedGlyph({
        ...queuedMatch,
        status: 'CANCELLED',
        txHash,
        errorReason: 'Cancelled on-chain by buyer prior to settlement',
      });
      setQueuedItems(await listQueuedGlyphs(chainCache.networkKey));
    }

    await handleRefreshBalance().catch(() => undefined);
    return txHash;
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`min-h-[100dvh] flex flex-col ${
          viewMode === 'landing' ? 'bg-white text-black' : 'bg-[#F5F6F7] text-black'
        }`}
      >
        <HeaderBar
          viewMode={viewMode}
          surfaceTone={surfaceTone}
          menuOpen={menuOpen}
          activeTab={activeTab}
          onSelectTab={(tab) => navigateToApp(tab)}
          onGoLanding={() => navigateToLanding()}
          onGoApp={(tab) => navigateToApp(tab ?? 'pay')}
          onOpenMenu={() => setMenuOpen((prev) => !prev)}
          queuedCount={queuedCount}
          browserOnline={browserOnline}
          airGapLocked={airGapLocked}
          swReady={swReady}
          onToggleAirGapLock={handleToggleAirGapLock}
          chainCache={chainCache}
          walletAddress={walletAddress}
          onOpenWalletModal={() => setWalletModalOpen(true)}
          onOpenNetworkModal={() => setNetworkModalOpen(true)}
          canInstallPwa={Boolean(installPromptEvent)}
          onInstallPwa={handleInstallPwa}
        />

        <AnimatePresence mode="wait" initial={false}>
          {viewMode === 'landing' ? (
            <motion.main
              key="view-landing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: CASH_EASE }}
              className="flex-1"
            >
              <LandingPage
                onOpenApp={(tab) => navigateToApp(tab ?? 'pay')}
                onSurfaceToneChange={setSurfaceTone}
                pocketAddress={pocket.address}
                availableBalance={availableBalance}
                offlineSpent={activeOfflineSpent}
                chainCache={chainCache}
                isOffline={isOffline}
                swReady={swReady}
                queuedItems={queuedItems}
                signedOutbox={signedOutbox}
              />
            </motion.main>
          ) : (
            <motion.main
              key="view-app"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: CASH_EASE }}
              className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-14 min-w-0 overflow-x-clip"
            >
              <FlowGuideBar
                activeTab={activeTab}
                onSelectTab={(tab) => navigateToApp(tab)}
                hasFunds={availableBalance > 0n}
                hasSigned={signedOutbox.length > 0}
                hasPosMerchant={Boolean(posMerchantAddress)}
                queuedCount={queuedCount}
                settledCount={localSettled.length + onChainReceipts.length}
              />

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: CASH_EASE }}
                >
                  {activeTab === 'pay' && (
                    <PayTab
                      pocketAddress={pocket.address}
                      pocketPrivateKey={pocket.privateKey}
                      posMerchantAddress={posMerchantAddress}
                      cachedBalance={balanceState.cached}
                      offlineSpent={activeOfflineSpent}
                      chainCache={chainCache}
                      isOffline={isOffline}
                      walletAddress={walletAddress}
                      pendingPosRequestUri={pendingPosRequestUri}
                      onClearPendingPosRequest={() => setPendingPosRequestUri(null)}
                      onRefreshBalance={handleRefreshBalance}
                      onOpenWalletModal={() => setWalletModalOpen(true)}
                      onFaucetMint={handleFaucetMint}
                      onTopUpPocket={handleTopUpPocket}
                      onWithdrawFromPocket={handleWithdrawFromPocket}
                      onImportPocketKey={(pk) => {
                        setPocket(setPocketPrivateKey(pk));
                      }}
                      onRotatePocketKey={() => {
                        setPocket(rotatePocketKey());
                      }}
                      onSignedGlyph={handleSignedGlyph}
                      onPassToPos={(glyphStr) => {
                        setIncomingGlyphFromPay(glyphStr);
                        navigateToApp('pos');
                      }}
                      onOpenNetworkModal={() => setNetworkModalOpen(true)}
                    />
                  )}

                  {activeTab === 'pos' && (
                    <PosTab
                      posMerchantAddress={posMerchantAddress}
                      walletAddress={walletAddress}
                      onOpenWalletModal={() => setWalletModalOpen(true)}
                      onChangePosMerchant={(addr) => {
                        setPosMerchantAddress(chainCache.networkKey, addr);
                        setPosMerchantState(addr);
                      }}
                      chainCache={chainCache}
                      isOffline={isOffline}
                      existingNonces={existingNonces}
                      incomingGlyphFromPay={incomingGlyphFromPay}
                      onConsumeIncomingGlyph={() => setIncomingGlyphFromPay(null)}
                      onPublishRequestUri={(uri) => setPendingPosRequestUri(uri)}
                      onOpenPayWithRequest={(uri) => {
                        setPendingPosRequestUri(uri);
                        navigateToApp('pay');
                      }}
                      onQueueForBatch={handleQueueForBatch}
                      onSettleNow={handleSettleNow}
                    />
                  )}

                  {activeTab === 'queue' && (
                    <QueueTab
                      items={queuedItems}
                      chainCache={chainCache}
                      isOffline={isOffline}
                      onSettleBatch={handleSettleBatch}
                      onSettleSingle={handleSettleSingleQueued}
                      onRemoveItem={handleRemoveQueued}
                    />
                  )}

                  {activeTab === 'receipts' && (
                    <ReceiptsTab
                      chainCache={chainCache}
                      isOffline={isOffline}
                      pocketAddress={pocket.address}
                      walletAddress={walletAddress}
                      onChainReceipts={onChainReceipts}
                      localSettled={localSettled}
                      signedOutbox={signedOutbox}
                      autoSyncing={receiptsAutoSyncing}
                      onRefreshReceipts={handleRefreshReceipts}
                      onRefundReceipt={handleRefundReceipt}
                      onCancelNonce={handleCancelNonce}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </motion.main>
          )}
        </AnimatePresence>

        <NavigationOverlay
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          onGoLanding={(sectionId) => navigateToLanding(sectionId)}
          onGoAppTab={(tab) => navigateToApp(tab)}
          onOpenNetworkModal={() => setNetworkModalOpen(true)}
          onToggleAirGapLock={handleToggleAirGapLock}
          isOffline={isOffline}
          chainCache={chainCache}
          availableBalance={availableBalance}
          queuedCount={queuedCount}
          syncedReceiptCount={onChainReceipts.length}
          canInstallPwa={Boolean(installPromptEvent)}
          onInstallPwa={handleInstallPwa}
        />

        <ConnectWalletModal
          open={walletModalOpen}
          onClose={() => setWalletModalOpen(false)}
          chainCache={chainCache}
          pocketAddress={pocket.address}
          walletAddress={walletAddress}
          walletLabel={walletLabel}
          isOffline={isOffline}
          onSelectProvider={(provider, label) => handleConnectWallet(provider, label)}
          onDisconnect={handleDisconnectWallet}
        />

        <NetworkConfigModal
          open={networkModalOpen}
          networkKey={networkKey}
          chainCache={chainCache}
          walletAddress={walletAddress}
          airGapLocked={isOffline}
          onSelectNetwork={handleSelectNetwork}
          onSaveAddresses={handleSaveAddresses}
          onSyncRpc={handleSyncRpc}
          onConnectWallet={() => {
            setNetworkModalOpen(false);
            setWalletModalOpen(true);
            return Promise.resolve();
          }}
          onClose={() => setNetworkModalOpen(false)}
        />
      </div>
    </MotionConfig>
  );
}

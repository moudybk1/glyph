import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Address, Hex } from 'viem';
import { MotionConfig } from 'motion/react';
import { HeaderBar, type TabId } from './components/HeaderBar';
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
  type NetworkProfile,
} from './lib/networks';
import {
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
  type ExecutionSigner,
  type OnChainReceiptItem,
} from './lib/settlement';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('pay');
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
    getCachedPocketBalance(getActiveNetworkKey(), getOrCreatePocketKey().address)
  );
  const [posMerchantAddress, setPosMerchantState] = useState<Address | ''>(() =>
    getPosMerchantAddress(getActiveNetworkKey())
  );
  const [walletAddress, setWalletAddress] = useState<Address | null>(null);

  const [queuedItems, setQueuedItems] = useState<QueuedGlyphRecord[]>([]);
  const [signedOutbox, setSignedOutbox] = useState<SignedOutboxRecord[]>([]);
  const [onChainReceipts, setOnChainReceipts] = useState<OnChainReceiptItem[]>([]);

  const [networkModalOpen, setNetworkModalOpen] = useState(false);
  const [pendingPosRequestUri, setPendingPosRequestUri] = useState<string | null>(null);
  const [incomingGlyphFromPay, setIncomingGlyphFromPay] = useState<string | null>(null);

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

  // Track PWA Service Worker offline-ready status
  useEffect(() => {
    const onSwReady = () => setSwReady(true);
    window.addEventListener('glyph:sw-ready', onSwReady);
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      if (navigator.serviceWorker.controller) {
        setSwReady(true);
      } else {
        navigator.serviceWorker.ready
          .then(() => setSwReady(true))
          .catch(() => undefined);
      }
    }
    return () => window.removeEventListener('glyph:sw-ready', onSwReady);
  }, []);

  // Keep MetaMask account/chain changes synced
  useEffect(() => {
    return subscribeInjectedWalletEvents({
      onAccountsChanged: (addr) => {
        setWalletAddress(addr);
        if (addr) {
          setPosMerchantState((prev) => {
            if (prev) return prev;
            setPosMerchantAddress(getActiveNetworkKey(), addr);
            return addr;
          });
        }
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
  }, []);

  // Load network-scoped IndexedDB state on startup and network switch
  const reloadIndexedDb = useCallback(async (netKey: NetworkProfile['key']) => {
    const [cache, queue, outbox] = await Promise.all([
      getChainCache(netKey),
      listQueuedGlyphs(netKey),
      listSignedOutbox(netKey),
    ]);
    setChainCache(cache);
    setQueuedItems(queue);
    setSignedOutbox(outbox);
    setOnChainReceipts([]);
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
          'Connect your browser wallet (MetaMask) in Network Setup to submit transactions on QDay Aevum Testnet.'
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

  const handleConnectWallet = async () => {
    const addr = await connectInjectedWallet(chainCache, airGapLocked);
    setWalletAddress(addr);
    if (!posMerchantAddress) {
      setPosMerchantAddress(chainCache.networkKey, addr);
      setPosMerchantState(addr);
    }
  };

  const handleRefreshBalance = async () => {
    const bal = await fetchPocketTokenBalance(chainCache, pocket.address, airGapLocked);
    setCachedPocketBalance(chainCache.networkKey, pocket.address, bal, true);
    setBalanceState({ cached: bal, offlineSpent: 0n });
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
    return txHash;
  };

  const handleSettleBatch = async (items: QueuedGlyphRecord[]) => {
    const batchInputs = items.map((item) => ({
      glyph: deserializeGlyphPayload(item.payload),
      actualRelayerFee: BigInt(item.actualRelayerFee),
    }));

    const result = await settleBatchOnChain({
      cache: chainCache,
      signer: getExecutionSigner('relayer'),
      items: batchInputs,
      airGapLocked,
    });

    const succeededSet = new Set(result.succeededNonces.map((n) => n.toLowerCase()));
    const failedMap = new Map(
      result.failedItems.map((f) => [f.nonce.toLowerCase(), f.reason])
    );

    for (const item of items) {
      const key = item.commitmentNonce.toLowerCase();
      if (succeededSet.has(key)) {
        await upsertQueuedGlyph({
          ...item,
          status: 'SETTLED',
          settledAt: Date.now(),
          txHash: result.txHash,
          errorReason: undefined,
        });
      } else if (failedMap.has(key)) {
        await upsertQueuedGlyph({
          ...item,
          status: 'FAILED',
          txHash: result.txHash,
          errorReason: failedMap.get(key),
        });
      }
    }

    setQueuedItems(await listQueuedGlyphs(chainCache.networkKey));
    return {
      txHash: result.txHash,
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

    // Immediately reflect refund in local IndexedDB record as well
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
      // 0-gas EIP-3009 cancelAuthorization: signed by Pocket Key, submitted by gas-funded wallet/relayer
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
    await handleRefreshBalance().catch(() => undefined);
    return txHash;
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-[100dvh] bg-[#090A0C] text-[#F2F4F7] flex flex-col">
        <HeaderBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          queuedCount={queuedCount}
          browserOnline={browserOnline}
          airGapLocked={airGapLocked}
          swReady={swReady}
          onToggleAirGapLock={handleToggleAirGapLock}
          chainCache={chainCache}
          walletAddress={walletAddress}
          onConnectWallet={handleConnectWallet}
          onOpenNetworkModal={() => setNetworkModalOpen(true)}
        />

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-12">
          {activeTab === 'pay' && (
            <PayTab
              pocketAddress={pocket.address}
              pocketPrivateKey={pocket.privateKey}
              posMerchantAddress={posMerchantAddress}
              cachedBalance={balanceState.cached}
              offlineSpent={balanceState.offlineSpent}
              chainCache={chainCache}
              isOffline={isOffline}
              walletAddress={walletAddress}
              pendingPosRequestUri={pendingPosRequestUri}
              onRefreshBalance={handleRefreshBalance}
              onConnectWallet={handleConnectWallet}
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
                setActiveTab('pos');
              }}
              onOpenNetworkModal={() => setNetworkModalOpen(true)}
            />
          )}

          {activeTab === 'pos' && (
            <PosTab
              posMerchantAddress={posMerchantAddress}
              walletAddress={walletAddress}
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
              onRefreshReceipts={handleRefreshReceipts}
              onRefundReceipt={handleRefundReceipt}
              onCancelNonce={handleCancelNonce}
            />
          )}
        </main>

        <NetworkConfigModal
          open={networkModalOpen}
          networkKey={networkKey}
          chainCache={chainCache}
          walletAddress={walletAddress}
          airGapLocked={isOffline}
          onSelectNetwork={handleSelectNetwork}
          onSaveAddresses={handleSaveAddresses}
          onSyncRpc={handleSyncRpc}
          onConnectWallet={handleConnectWallet}
          onClose={() => setNetworkModalOpen(false)}
        />
      </div>
    </MotionConfig>
  );
}

import { useMemo, useState } from 'react';
import { getAddress, type Address, type Hex } from 'viem';
import {
  ArrowCounterClockwise,
  ArrowSquareOut,
  ArrowsClockwise,
  Prohibit,
  Receipt as ReceiptIcon,
  WarningCircle,
} from '@phosphor-icons/react';
import type {
  ChainCacheRecord,
  QueuedGlyphRecord,
  SignedOutboxRecord,
} from '../lib/pocketKey';
import type { OnChainReceiptItem } from '../lib/settlement';
import {
  extractErrorMessage,
  formatTimestamp,
  formatTokenAmount,
  shortHex,
} from '../lib/format';
import { ANVIL_DEMO_MERCHANT_ADDRESS, explorerTxUrl, ZERO_ADDRESS } from '../lib/networks';

interface ReceiptsTabProps {
  chainCache: ChainCacheRecord;
  isOffline: boolean;
  pocketAddress: Address;
  walletAddress: Address | null;
  onChainReceipts: OnChainReceiptItem[];
  localSettled: QueuedGlyphRecord[];
  signedOutbox: SignedOutboxRecord[];
  onRefreshReceipts: () => Promise<void>;
  onRefundReceipt: (receiptId: Hex, amount: bigint) => Promise<Hex>;
  onCancelNonce: (nonce: Hex, authorizer?: Address) => Promise<Hex>;
}

export function ReceiptsTab({
  chainCache,
  isOffline,
  pocketAddress,
  walletAddress,
  onChainReceipts,
  localSettled,
  signedOutbox,
  onRefreshReceipts,
  onRefundReceipt,
  onCancelNonce,
}: ReceiptsTabProps) {
  const [manualNonce, setManualNonce] = useState('');
  const [busyId, setBusyId] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const routerMissing =
    !chainCache.routerAddress || getAddress(chainCache.routerAddress) === ZERO_ADDRESS;

  const activeMerchantSigner: Address | null =
    walletAddress ??
    (chainCache.networkKey === 'local_anvil' ? ANVIL_DEMO_MERCHANT_ADDRESS : null);

  const settledNonces = useMemo(() => {
    const set = new Set<string>();
    for (const r of onChainReceipts) set.add(r.nonce.toLowerCase());
    for (const q of localSettled) {
      if (q.status === 'SETTLED') set.add(q.commitmentNonce.toLowerCase());
    }
    return set;
  }, [onChainReceipts, localSettled]);

  const handleRefresh = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setBusyId('refresh');
    try {
      await onRefreshReceipts();
      setStatusMsg('Synced GlyphSettled audit logs from chain.');
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  const handleRefund = async (receiptId: Hex, amount: bigint) => {
    setErrorMsg('');
    setStatusMsg('');
    setBusyId(receiptId);
    try {
      const txHash = await onRefundReceipt(receiptId, amount);
      setStatusMsg(`Refund executed on-chain. Tx: ${shortHex(txHash, 8, 6)}`);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  const handleCancel = async (nonce: Hex, authorizer?: Address) => {
    setErrorMsg('');
    setStatusMsg('');
    setBusyId(nonce);
    try {
      const txHash = await onCancelNonce(nonce, authorizer);
      setStatusMsg(`Glyph authorization cancelled on-chain. Tx: ${shortHex(txHash, 8, 6)}`);
      setManualNonce('');
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  // Merge on-chain receipts with any local settled records not yet fetched
  const seenIds = new Set(onChainReceipts.map((r) => r.receiptId.toLowerCase()));
  const mergedReceipts: Array<{
    receiptId: Hex;
    from: string;
    merchant: string;
    amount: bigint;
    relayerFee: bigint;
    settledAt: number;
    refunded: boolean;
    txHash?: Hex;
    source: 'onchain' | 'local';
  }> = [
    ...onChainReceipts.map((r) => ({ ...r, source: 'onchain' as const })),
    ...localSettled
      .filter((q) => q.status === 'SETTLED' && !seenIds.has(q.receiptId.toLowerCase()))
      .map((q) => ({
        receiptId: q.receiptId,
        from: q.payload.from,
        merchant: q.payload.merchant,
        amount: BigInt(q.payload.amount),
        relayerFee: BigInt(q.actualRelayerFee),
        settledAt: q.settledAt ? Math.floor(q.settledAt / 1000) : 0,
        refunded: Boolean(q.refunded),
        txHash: q.txHash,
        source: 'local' as const,
      })),
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 cols: Settled Receipts & Merchant Refunds */}
      <section className="lg:col-span-7 flex flex-col gap-4">
        <div className="hardware-bezel">
          <div className="hardware-core p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#F2F4F7]">
                On-Chain Receipt Audit Log
              </h2>
              <p className="text-xs text-[#8C96A5] mt-0.5">
                Immutable GlyphSettled records with merchant refund capability (chunked RPC sync).
              </p>
            </div>
            <button
              type="button"
              disabled={isOffline || routerMissing || busyId === 'refresh'}
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1C2128] hover:bg-[#232A33] disabled:opacity-40 border border-white/[0.08] px-4 py-2 text-xs font-medium text-[#E8ECF2] cursor-pointer"
            >
              <ArrowsClockwise size={14} />
              <span>{busyId === 'refresh' ? 'Syncing...' : 'Sync Logs'}</span>
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="rounded-lg bg-[#0f766e]/20 border border-[#14b8a6]/35 px-3.5 py-2.5 text-xs text-[#99F6E4] tabular-mono">
            {statusMsg}
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg bg-[#7F1D1D]/25 border border-[#EF4444]/35 px-3.5 py-2.5 text-xs text-[#FCA5A5]">
            <WarningCircle size={15} className="shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {mergedReceipts.length === 0 ? (
          <div className="hardware-bezel">
            <div className="hardware-core p-8 flex flex-col items-center text-center gap-2.5">
              <ReceiptIcon size={28} className="text-[#6B7685]" />
              <div className="text-sm font-medium text-[#F2F4F7]">No Settled Receipts Yet</div>
              <p className="text-xs text-[#8C96A5] max-w-xs">
                Settle a glyph from POS or Queue, or click Sync Logs to pull historical receipts.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {mergedReceipts.map((rec) => {
              const isMerchantSigner =
                activeMerchantSigner !== null &&
                activeMerchantSigner.toLowerCase() === rec.merchant.toLowerCase();

              return (
                <div key={rec.receiptId} className="hardware-bezel">
                  <div className="hardware-core p-4 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-semibold uppercase tracking-wider tabular-mono px-2 py-0.5 rounded border ${
                            rec.refunded
                              ? 'bg-[#78350F]/30 text-[#FCD34D] border-[#F59E0B]/40'
                              : 'bg-[#0f766e]/25 text-[#5EEAD4] border-[#14b8a6]/40'
                          }`}
                        >
                          {rec.refunded ? 'REFUNDED' : 'SETTLED'}
                        </span>
                        <span className="text-sm font-semibold tabular-mono text-[#F2F4F7]">
                          {formatTokenAmount(rec.amount, chainCache.decimals)} {chainCache.symbol}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {rec.txHash && chainCache.explorerUrl && (
                          <a
                            href={explorerTxUrl(chainCache.explorerUrl, rec.txHash)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] tabular-mono text-[#5EEAD4] hover:underline"
                          >
                            <span>{shortHex(rec.txHash, 6, 4)}</span>
                            <ArrowSquareOut size={12} />
                          </a>
                        )}
                        {!rec.refunded && (
                          <button
                            type="button"
                            disabled={
                              isOffline ||
                              routerMissing ||
                              busyId === rec.receiptId ||
                              !isMerchantSigner
                            }
                            title={
                              isMerchantSigner
                                ? 'Approve GlyphRouter and refund buyer'
                                : `Connect merchant wallet (${shortHex(rec.merchant, 6, 4)}) to refund`
                            }
                            onClick={() => handleRefund(rec.receiptId, rec.amount)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#1C2128] hover:bg-[#232A33] disabled:opacity-40 border border-white/[0.08] px-3 py-1.5 text-xs font-medium text-[#E8ECF2] cursor-pointer"
                          >
                            <ArrowCounterClockwise size={13} />
                            <span>
                              {busyId === rec.receiptId
                                ? 'Refunding...'
                                : isMerchantSigner
                                  ? 'Refund Payment'
                                  : 'Merchant Wallet Only'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-mono text-[#8C96A5]">
                      <div>
                        <span className="text-[#6B7685]">Receipt: </span>
                        {shortHex(rec.receiptId, 5, 4)}
                      </div>
                      <div>
                        <span className="text-[#6B7685]">From: </span>
                        {shortHex(rec.from, 5, 4)}
                      </div>
                      <div>
                        <span className="text-[#6B7685]">Fee: </span>
                        {formatTokenAmount(rec.relayerFee, chainCache.decimals)}
                      </div>
                      <div>
                        <span className="text-[#6B7685]">Time: </span>
                        {formatTimestamp(rec.settledAt)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Right 5 cols: Buyer Pre-Settlement Cancellation */}
      <section className="lg:col-span-5 flex flex-col gap-4">
        <div className="hardware-bezel">
          <div className="hardware-core p-4 sm:p-5 flex flex-col gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#F2F4F7]">
                Buyer Pre-Settlement Cancellation
              </h3>
              <p className="text-xs text-[#8C96A5] mt-0.5">
                Invalidate a lost or unused glyph1: QR on-chain before any relayer settles it.
                Pocket Key glyphs use 0-gas EIP-3009 <code className="text-[#99F6E4]">cancelAuthorization</code>.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="cancel-nonce" className="text-xs font-medium text-[#CBD5E1]">
                Commitment Nonce (bytes32)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="cancel-nonce"
                  type="text"
                  value={manualNonce}
                  onChange={(e) => setManualNonce(e.target.value)}
                  placeholder="0x..."
                  className="w-full min-w-0 sm:flex-1 rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-xs tabular-mono text-[#F2F4F7] placeholder:text-[#4B5563]"
                />
                <button
                  type="button"
                  disabled={
                    isOffline ||
                    routerMissing ||
                    !/^0x[0-9a-fA-F]{64}$/.test(manualNonce.trim()) ||
                    busyId === manualNonce.trim()
                  }
                  onClick={() => handleCancel(manualNonce.trim() as Hex, pocketAddress)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#7F1D1D]/40 hover:bg-[#7F1D1D]/60 disabled:opacity-40 border border-[#EF4444]/40 px-4 py-2 text-xs font-medium text-[#FECACA] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Prohibit size={14} />
                  <span>Cancel Nonce</span>
                </button>
              </div>
            </div>

            <div className="border-t border-white/[0.06] pt-3 flex flex-col gap-2.5">
              <div className="text-xs font-medium text-[#9AA4B2]">
                Signed Glyphs on This Device ({signedOutbox.length})
              </div>
              {signedOutbox.length === 0 ? (
                <div className="text-xs text-[#6B7685]">
                  Glyphs signed in the Pay Tab appear here for one-click emergency cancellation.
                </div>
              ) : (
                <div className="flex flex-col gap-2 max-h-96 overflow-y-auto pr-1">
                  {signedOutbox.map((item) => {
                    const isSettled = settledNonces.has(item.commitmentNonce.toLowerCase());
                    const signedByCurrentPocket =
                      item.payload.from.toLowerCase() === pocketAddress.toLowerCase();

                    return (
                      <div
                        key={item.commitmentNonce}
                        className="rounded-xl bg-[#0D0F12] border border-white/[0.06] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold tabular-mono text-[#F2F4F7]">
                            {formatTokenAmount(BigInt(item.payload.amount), chainCache.decimals)}{' '}
                            {chainCache.symbol}
                          </div>
                          <div className="text-[11px] tabular-mono text-[#6B7685] truncate">
                            {item.memo || 'No memo'} / {shortHex(item.commitmentNonce, 5, 4)}
                          </div>
                        </div>

                        {item.cancelled ? (
                          <span className="text-[10px] font-semibold uppercase tabular-mono px-2 py-0.5 rounded bg-[#7F1D1D]/30 text-[#FCA5A5] border border-[#EF4444]/35">
                            CANCELLED
                          </span>
                        ) : isSettled ? (
                          <span className="text-[10px] font-semibold uppercase tabular-mono px-2 py-0.5 rounded bg-[#0f766e]/25 text-[#5EEAD4] border border-[#14b8a6]/40">
                            SETTLED
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={
                              isOffline ||
                              routerMissing ||
                              busyId === item.commitmentNonce ||
                              !signedByCurrentPocket
                            }
                            title={
                              signedByCurrentPocket
                                ? 'Sign 0-gas EIP-3009 cancelAuthorization with Pocket Key'
                                : `Signed by rotated key ${shortHex(item.payload.from, 5, 4)}`
                            }
                            onClick={() =>
                              handleCancel(item.commitmentNonce, item.payload.from)
                            }
                            className="inline-flex items-center gap-1 rounded-full bg-[#1C2128] hover:bg-[#7F1D1D]/40 disabled:opacity-40 border border-white/[0.08] px-3 py-1.5 text-[11px] font-medium text-[#FCA5A5] cursor-pointer whitespace-nowrap"
                          >
                            <Prohibit size={13} />
                            <span>
                              {busyId === item.commitmentNonce
                                ? 'Cancelling...'
                                : signedByCurrentPocket
                                  ? 'Cancel Unused Glyph'
                                  : 'Old Pocket Key'}
                            </span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

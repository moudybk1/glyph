import { useMemo, useState } from 'react';
import { getAddress, type Address, type Hex } from 'viem';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowCounterClockwise,
  ArrowSquareOut,
  ArrowsClockwise,
  Check,
  Copy,
  Prohibit,
  QrCode,
  Receipt as ReceiptIcon,
} from '@phosphor-icons/react';
import { QrPlate } from './QrPlate';
import { GLYPH_BYTE_LENGTH } from '../lib/glyphCodec';
import { AnimatedAlert, AppCard, CASH_EASE, GlyphButton } from './MotionPrimitives';
import type {
  ChainCacheRecord,
  QueuedGlyphRecord,
  SignedOutboxRecord,
} from '../lib/pocketKey';
import type { OnChainReceiptItem } from '../lib/settlement';
import {
  copyToClipboard,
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
  const reduceMotion = useReducedMotion();
  const [manualNonce, setManualNonce] = useState('');
  const [busyId, setBusyId] = useState<string>('');
  const [expandedQrNonce, setExpandedQrNonce] = useState<string | null>(null);
  const [copiedNonce, setCopiedNonce] = useState<string | null>(null);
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
        <AppCard index={0} className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium tracking-tight text-black">
              On-chain receipt audit log
            </h2>
            <p className="text-xs text-[#52525B] mt-0.5">
              Immutable GlyphSettled records with merchant refund capability.
            </p>
          </div>
          <GlyphButton
            variant="obsidian"
            size="sm"
            disabled={isOffline || routerMissing || busyId === 'refresh'}
            onClick={handleRefresh}
          >
            <ArrowsClockwise
              size={14}
              className={`text-[#00E013] ${busyId === 'refresh' ? 'animate-spin' : ''}`}
            />
            <span>{busyId === 'refresh' ? 'Syncing...' : 'Sync Logs'}</span>
          </GlyphButton>
        </AppCard>

        <AnimatePresence>
          {statusMsg && (
            <AnimatedAlert key="rec-status" tone="success">
              <span className="font-medium tabular-mono">{statusMsg}</span>
            </AnimatedAlert>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {errorMsg && (
            <AnimatedAlert key="rec-error" tone="error">
              {errorMsg}
            </AnimatedAlert>
          )}
        </AnimatePresence>

        {mergedReceipts.length === 0 ? (
          <AppCard index={1} className="p-10 flex flex-col items-center text-center gap-2.5">
            <motion.div
              animate={reduceMotion ? undefined : { y: [0, -3, 0] }}
              transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
              className="w-12 h-12 rounded-2xl bg-[#F5F6F7] border border-black/[0.06] flex items-center justify-center text-black/45"
            >
              <ReceiptIcon size={24} />
            </motion.div>
            <div className="text-sm font-medium text-black">No settled receipts loaded</div>
            <p className="text-xs text-[#52525B] max-w-xs">
              Settle a glyph from POS or Queue, or click Sync Logs to pull full on-chain history.
            </p>
          </AppCard>
        ) : (
          <div className="flex flex-col gap-3">
            {mergedReceipts.map((rec, idx) => {
              const isMerchantSigner =
                activeMerchantSigner !== null &&
                activeMerchantSigner.toLowerCase() === rec.merchant.toLowerCase();

              return (
                <motion.div
                  key={rec.receiptId}
                  initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.34,
                    delay: Math.min(idx * 0.05, 0.25),
                    ease: CASH_EASE,
                  }}
                  className="cash-card p-5 flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-wider tabular-mono px-2.5 py-0.5 rounded-full border ${
                          rec.refunded
                            ? 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]/40'
                            : 'bg-[#00E013]/20 text-[#006B0A] border-[#00E013]/50'
                        }`}
                      >
                        {rec.refunded ? 'REFUNDED' : 'SETTLED'}
                      </span>
                      <span className="text-base font-semibold tabular-sans text-black">
                        {formatTokenAmount(rec.amount, chainCache.decimals)}{' '}
                        <span className="text-xs font-medium text-[#52525B]">
                          {chainCache.symbol}
                        </span>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {rec.txHash && chainCache.explorerUrl && (
                        <a
                          href={explorerTxUrl(chainCache.explorerUrl, rec.txHash)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] tabular-mono font-medium text-black hover:text-[#008A0C] underline"
                        >
                          <span>{shortHex(rec.txHash, 6, 4)}</span>
                          <ArrowSquareOut size={12} />
                        </a>
                      )}
                      {!rec.refunded && (
                        <GlyphButton
                          variant="surface"
                          size="xs"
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
                        >
                          <ArrowCounterClockwise size={13} />
                          <span>
                            {busyId === rec.receiptId
                              ? 'Refunding...'
                              : isMerchantSigner
                                ? 'Refund Payment'
                                : 'Merchant Wallet Only'}
                          </span>
                        </GlyphButton>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-mono text-[#52525B] pt-1 border-t border-black/[0.05]">
                    <div>
                      <span className="text-[#71717A]">Receipt: </span>
                      {shortHex(rec.receiptId, 5, 4)}
                    </div>
                    <div>
                      <span className="text-[#71717A]">From: </span>
                      {shortHex(rec.from, 5, 4)}
                    </div>
                    <div>
                      <span className="text-[#71717A]">Fee: </span>
                      {formatTokenAmount(rec.relayerFee, chainCache.decimals)}
                    </div>
                    <div>
                      <span className="text-[#71717A]">Time: </span>
                      {formatTimestamp(rec.settledAt)}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* Right 5 cols: Buyer Pre-Settlement Cancellation */}
      <section className="lg:col-span-5 flex flex-col gap-4">
        <AppCard index={1} className="p-5 sm:p-6 flex flex-col gap-4">
          <div>
            <h3 className="text-base font-medium text-black">Buyer pre-settlement cancellation</h3>
            <p className="text-xs text-[#52525B] mt-0.5 leading-relaxed">
              Invalidate a lost or unused glyph1: QR on-chain before any relayer settles it. Pocket
              Key glyphs use 0-gas EIP-3009{' '}
              <code className="tabular-mono text-black bg-[#F2F3F4] px-1 py-0.5 rounded">
                cancelAuthorization
              </code>
              .
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="cancel-nonce" className="text-xs font-medium text-black">
              Commitment Nonce (bytes32)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="cancel-nonce"
                type="text"
                value={manualNonce}
                onChange={(e) => setManualNonce(e.target.value)}
                placeholder="0x..."
                className="cash-input text-xs tabular-mono min-w-0 sm:flex-1"
              />
              <GlyphButton
                variant="danger"
                size="md"
                disabled={
                  isOffline ||
                  routerMissing ||
                  !/^0x[0-9a-fA-F]{64}$/.test(manualNonce.trim()) ||
                  busyId === manualNonce.trim()
                }
                onClick={() => handleCancel(manualNonce.trim() as Hex, pocketAddress)}
                className="shrink-0"
              >
                <Prohibit size={14} />
                <span>Cancel Nonce</span>
              </GlyphButton>
            </div>
          </div>

          <div className="border-t border-black/[0.06] pt-3.5 flex flex-col gap-2.5">
            <div className="text-xs font-medium text-[#52525B]">
              Signed Glyphs on This Device ({signedOutbox.length})
            </div>
            {signedOutbox.length === 0 ? (
              <div className="text-xs text-[#71717A]">
                Glyphs signed in the Pay Tab appear here for one-click emergency cancellation.
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-[32rem] overflow-y-auto pr-1">
                {signedOutbox.map((item) => {
                  const isSettled = settledNonces.has(item.commitmentNonce.toLowerCase());
                  const signedByCurrentPocket =
                    item.payload.from.toLowerCase() === pocketAddress.toLowerCase();
                  const qrOpen = expandedQrNonce === item.commitmentNonce;

                  return (
                    <div
                      key={item.commitmentNonce}
                      className="rounded-2xl bg-[#F5F6F7] border border-black/[0.05] p-3.5 flex flex-col gap-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold tabular-sans text-black">
                            {formatTokenAmount(BigInt(item.payload.amount), chainCache.decimals)}{' '}
                            {chainCache.symbol}
                          </div>
                          <div className="text-[11px] tabular-mono text-[#71717A] truncate">
                            {item.memo || 'No memo'} · {shortHex(item.commitmentNonce, 5, 4)}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {!item.cancelled && !isSettled && (
                            <>
                              <GlyphButton
                                variant={qrOpen ? 'obsidian' : 'surface'}
                                size="xs"
                                onClick={() =>
                                  setExpandedQrNonce(qrOpen ? null : item.commitmentNonce)
                                }
                              >
                                <QrCode size={13} className={qrOpen ? 'text-[#00E013]' : ''} />
                                <span>{qrOpen ? 'Hide QR' : 'Show QR'}</span>
                              </GlyphButton>

                              <GlyphButton
                                variant="surface"
                                size="xs"
                                onClick={async () => {
                                  const ok = await copyToClipboard(item.rawGlyph);
                                  if (ok) {
                                    setCopiedNonce(item.commitmentNonce);
                                    window.setTimeout(() => setCopiedNonce(null), 1500);
                                  }
                                }}
                              >
                                {copiedNonce === item.commitmentNonce ? (
                                  <Check size={12} weight="bold" className="text-[#00A30E]" />
                                ) : (
                                  <Copy size={12} />
                                )}
                                <span>{copiedNonce === item.commitmentNonce ? 'Copied' : 'Copy'}</span>
                              </GlyphButton>
                            </>
                          )}

                          {item.cancelled ? (
                            <span className="text-[10px] font-semibold uppercase tabular-mono px-2.5 py-0.5 rounded-full bg-[#FEE2E2] text-[#991B1B] border border-[#EF4444]/35">
                              CANCELLED
                            </span>
                          ) : isSettled ? (
                            <span className="text-[10px] font-semibold uppercase tabular-mono px-2.5 py-0.5 rounded-full bg-[#00E013]/20 text-[#006B0A] border border-[#00E013]/50">
                              SETTLED
                            </span>
                          ) : (
                            <GlyphButton
                              variant="danger-soft"
                              size="xs"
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
                              onClick={() => handleCancel(item.commitmentNonce, item.payload.from)}
                            >
                              <Prohibit size={13} />
                              <span>
                                {busyId === item.commitmentNonce
                                  ? 'Cancelling...'
                                  : signedByCurrentPocket
                                    ? 'Cancel'
                                    : 'Old Key'}
                              </span>
                            </GlyphButton>
                          )}
                        </div>
                      </div>

                      <AnimatePresence initial={false}>
                        {qrOpen && !item.cancelled && !isSettled && (
                          <motion.div
                            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                            transition={{ duration: 0.25, ease: CASH_EASE }}
                            className="overflow-hidden"
                          >
                            <QrPlate
                              value={item.rawGlyph}
                              label="Saved Offline Payment QR"
                              sublabel={item.memo || shortHex(item.commitmentNonce, 6, 4)}
                              size={172}
                              byteLength={GLYPH_BYTE_LENGTH}
                              downloadName={`glyph-${item.commitmentNonce.slice(2, 10)}.png`}
                            />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </AppCard>
      </section>
    </div>
  );
}

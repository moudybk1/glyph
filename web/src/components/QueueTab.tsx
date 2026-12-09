import { useEffect, useState } from 'react';
import { getAddress, type Hex } from 'viem';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowSquareOut,
  CheckCircle,
  Clock,
  PaperPlaneTilt,
  Stack,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import type { ChainCacheRecord, QueuedGlyphRecord } from '../lib/pocketKey';
import {
  extractErrorMessage,
  formatCountdown,
  formatTokenAmount,
  shortHex,
} from '../lib/format';
import { explorerTxUrl, ZERO_ADDRESS } from '../lib/networks';
import { CASH_EASE } from './MotionPrimitives';

interface QueueTabProps {
  items: QueuedGlyphRecord[];
  chainCache: ChainCacheRecord;
  isOffline: boolean;
  onSettleBatch: (items: QueuedGlyphRecord[]) => Promise<{
    txHash: Hex;
    succeeded: number;
    failed: number;
  }>;
  onSettleSingle: (item: QueuedGlyphRecord) => Promise<Hex>;
  onRemoveItem: (commitmentNonce: Hex) => Promise<void>;
}

export function QueueTab({
  items,
  chainCache,
  isOffline,
  onSettleBatch,
  onSettleSingle,
  onRemoveItem,
}: QueueTabProps) {
  const reduceMotion = useReducedMotion();
  const [nowSec, setNowSec] = useState<number>(() => Math.floor(Date.now() / 1000));
  const [busy, setBusy] = useState(false);
  const [batchSummary, setBatchSummary] = useState<{
    txHash: Hex;
    succeeded: number;
    failed: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  const pendingItems = items.filter((item) => item.status === 'QUEUED');
  const totalQueuedAmount = pendingItems.reduce(
    (acc, item) => acc + BigInt(item.payload.amount),
    0n
  );
  const routerMissing =
    !chainCache.routerAddress || getAddress(chainCache.routerAddress) === ZERO_ADDRESS;

  const handleBatch = async () => {
    if (pendingItems.length === 0) return;
    setBusy(true);
    setErrorMsg('');
    setBatchSummary(null);
    try {
      const res = await onSettleBatch(pendingItems);
      setBatchSummary(res);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSingle = async (item: QueuedGlyphRecord) => {
    setBusy(true);
    setErrorMsg('');
    try {
      await onSettleSingle(item);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Bold Pitch-Black Batch Telemetry Banner (Cash App high-contrast anchor) */}
      <section className="cash-card-dark p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex flex-wrap items-center gap-8">
          <div>
            <div className="text-xs text-white/55">Pending Queue</div>
            <div className="text-3xl sm:text-4xl font-semibold tabular-sans tracking-tight text-white mt-0.5">
              {pendingItems.length}
            </div>
          </div>
          <div className="border-l border-white/15 pl-8">
            <div className="text-xs text-white/55">Queued Volume</div>
            <div className="text-3xl sm:text-4xl font-semibold tabular-sans tracking-tight text-[#00E013] mt-0.5">
              {formatTokenAmount(totalQueuedAmount, chainCache.decimals)}{' '}
              <span className="text-sm font-medium text-white/65">{chainCache.symbol}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={pendingItems.length === 0 || isOffline || busy || routerMissing}
          onClick={handleBatch}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#00E013] hover:bg-[#00C811] active:scale-[0.985] disabled:opacity-40 px-6 py-3 text-sm font-semibold text-black cursor-pointer whitespace-nowrap transition-all"
        >
          <PaperPlaneTilt size={16} weight="fill" />
          <span>
            {busy ? 'Executing settleBatch...' : `Settle All in 1 Tx (${pendingItems.length})`}
          </span>
        </button>
      </section>

      {batchSummary && (
        <div className="rounded-2xl bg-[#00E013]/15 border border-[#00E013]/45 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-black">
          <div className="flex items-center gap-2.5 font-medium">
            <CheckCircle size={18} weight="fill" className="text-[#00A30E] shrink-0" />
            <span>
              Fault-isolated settleBatch complete:{' '}
              <strong className="tabular-mono">{batchSummary.succeeded}</strong> succeeded,{' '}
              <strong className="tabular-mono">{batchSummary.failed}</strong> failed safely without
              reverting valid items.
            </span>
          </div>
          {chainCache.explorerUrl && (
            <a
              href={explorerTxUrl(chainCache.explorerUrl, batchSummary.txHash)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 tabular-mono font-semibold text-black underline"
            >
              <span>{shortHex(batchSummary.txHash, 8, 6)}</span>
              <ArrowSquareOut size={13} />
            </a>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-2xl bg-[#FEE2E2] border border-[#EF4444]/35 p-4 text-xs text-[#991B1B]">
          <WarningCircle size={16} className="shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Queue List */}
      {items.length === 0 ? (
        <div className="cash-card p-12 flex flex-col items-center text-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-[#F5F6F7] border border-black/[0.06] flex items-center justify-center text-black/40">
            <Stack size={26} />
          </div>
          <div className="text-base font-medium text-black">No queued offline glyphs</div>
          <p className="text-xs text-[#52525B] max-w-sm leading-relaxed">
            In Dual-Offline Mode, verify a buyer&apos;s glyph1: QR in the POS tab and click Queue
            for Batch to store it safely in IndexedDB until connectivity returns.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <AnimatePresence initial={false}>
            {items.map((item, idx) => {
              const countdown = formatCountdown(BigInt(item.payload.validBefore), nowSec);
              const statusTone =
                item.status === 'SETTLED'
                  ? 'bg-[#00E013]/20 text-[#006B0A] border-[#00E013]/50'
                  : item.status === 'FAILED'
                    ? 'bg-[#FEE2E2] text-[#991B1B] border-[#EF4444]/35'
                    : countdown.expired
                      ? 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]/40'
                      : 'bg-[#F2F3F4] text-black border-black/10';

              return (
                <motion.div
                  key={item.commitmentNonce}
                  layout={!reduceMotion}
                  initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, x: -16, scale: 0.97 }}
                  transition={{ duration: 0.3, delay: Math.min(idx * 0.04, 0.2), ease: CASH_EASE }}
                  className="cash-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                <div className="flex flex-col gap-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wider tabular-mono px-2.5 py-0.5 rounded-full border ${statusTone}`}
                    >
                      {item.status === 'QUEUED' && countdown.expired ? 'EXPIRED' : item.status}
                    </span>
                    <span className="text-base font-semibold tabular-sans text-black">
                      {formatTokenAmount(BigInt(item.payload.amount), chainCache.decimals)}{' '}
                      <span className="text-xs font-medium text-[#52525B]">{chainCache.symbol}</span>
                    </span>
                    {item.memo && (
                      <span className="text-xs text-[#52525B] truncate max-w-[200px]">
                        {item.memo}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] tabular-mono text-[#71717A]">
                    <span>From: {shortHex(item.payload.from, 6, 4)}</span>
                    <span>Nonce: {shortHex(item.commitmentNonce, 6, 4)}</span>
                    {item.status === 'QUEUED' && (
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          countdown.expired
                            ? 'text-[#B91C1C]'
                            : countdown.urgent
                              ? 'text-[#B45309]'
                              : 'text-[#008A0C]'
                        }`}
                      >
                        <Clock size={12} />
                        <span>{countdown.label}</span>
                      </span>
                    )}
                  </div>

                  {item.errorReason && (
                    <div className="text-[11px] text-[#991B1B] tabular-mono">
                      Fault isolated: {item.errorReason}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.txHash && chainCache.explorerUrl && (
                    <a
                      href={explorerTxUrl(chainCache.explorerUrl, item.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-black/15 hover:border-black px-3 py-1.5 text-[11px] tabular-mono font-medium text-black"
                    >
                      <span>Tx</span>
                      <ArrowSquareOut size={12} />
                    </a>
                  )}

                  {item.status === 'QUEUED' && (
                    <button
                      type="button"
                      disabled={isOffline || busy || routerMissing || countdown.expired}
                      title={
                        countdown.expired
                          ? 'Authorization expired — use Settle All to demo fault-isolated skipping or remove it'
                          : 'Settle this glyph on-chain'
                      }
                      onClick={() => handleSingle(item)}
                      className="rounded-full bg-black hover:bg-[#1C1C1C] disabled:opacity-40 px-4 py-1.5 text-xs font-medium text-white cursor-pointer"
                    >
                      {countdown.expired ? 'Expired' : 'Settle'}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRemoveItem(item.commitmentNonce)}
                    aria-label="Remove queued glyph"
                    className="w-8 h-8 rounded-full bg-[#F2F3F4] hover:bg-[#FEE2E2] disabled:opacity-40 flex items-center justify-center text-[#52525B] hover:text-[#991B1B] transition-colors cursor-pointer"
                  >
                    <Trash size={14} />
                  </button>
                </div>
              </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

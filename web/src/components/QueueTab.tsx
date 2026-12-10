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
} from '@phosphor-icons/react';
import type { ChainCacheRecord, QueuedGlyphRecord } from '../lib/pocketKey';
import {
  extractErrorMessage,
  formatCountdown,
  formatTokenAmount,
  shortHex,
} from '../lib/format';
import { explorerTxUrl, ZERO_ADDRESS } from '../lib/networks';
import { MAX_BATCH_SETTLE_SIZE } from '../lib/settlement';
import {
  AnimatedAlert,
  AppCard,
  CASH_EASE,
  GlyphButton,
  SpotlightHardwareCard,
  TACTILE_SPRING,
} from './MotionPrimitives';

interface QueueTabProps {
  items: QueuedGlyphRecord[];
  chainCache: ChainCacheRecord;
  isOffline: boolean;
  onSettleBatch: (
    items: QueuedGlyphRecord[],
    onProgress?: (progress: { chunkIndex: number; totalChunks: number }) => void
  ) => Promise<{
    txHash: Hex;
    txHashes: Hex[];
    chunkCount: number;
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
  const [chunkProgress, setChunkProgress] = useState<{
    chunkIndex: number;
    totalChunks: number;
  } | null>(null);
  const [batchSummary, setBatchSummary] = useState<{
    txHash: Hex;
    txHashes: Hex[];
    chunkCount: number;
    succeeded: number;
    failed: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  const pendingItems = items.filter((item) => item.status === 'QUEUED');
  const estimatedTxCount = Math.max(1, Math.ceil(pendingItems.length / MAX_BATCH_SETTLE_SIZE));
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
    setChunkProgress(
      estimatedTxCount > 1 ? { chunkIndex: 0, totalChunks: estimatedTxCount } : null
    );
    try {
      const res = await onSettleBatch(pendingItems, (p) => setChunkProgress(p));
      setBatchSummary(res);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setBusy(false);
      setChunkProgress(null);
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
      {/* Obsidian Machined Batch Telemetry Hardware Banner */}
      <SpotlightHardwareCard index={0} className="p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 sm:gap-6">
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-4 sm:gap-8">
            <div className="min-w-0">
              <div className="text-xs text-[#CBD5E1]/75">Pending Queue</div>
              <motion.div
                key={pendingItems.length}
                initial={reduceMotion ? false : { scale: 0.9, opacity: 0.7 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={TACTILE_SPRING}
                className="font-display text-3xl sm:text-4xl font-semibold tabular-sans tracking-tight text-white mt-0.5"
              >
                {pendingItems.length}
              </motion.div>
            </div>
            <div className="border-l border-[#1E293B] pl-4 sm:pl-8 min-w-0">
              <div className="text-xs text-[#CBD5E1]/75">Queued Volume</div>
              <motion.div
                key={totalQueuedAmount.toString()}
                initial={reduceMotion ? false : { scale: 0.94, opacity: 0.7 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={TACTILE_SPRING}
                className="font-display text-2xl sm:text-4xl font-semibold tabular-sans tracking-tight text-[#14B8A6] mt-0.5 truncate"
              >
                {formatTokenAmount(totalQueuedAmount, chainCache.decimals)}{' '}
                <span className="text-xs sm:text-sm font-medium text-[#CBD5E1]">
                  {chainCache.symbol}
                </span>
              </motion.div>
            </div>
          </div>

          <GlyphButton
            variant="primary"
            size="lg"
            trailingArrow
            className="w-full sm:w-auto shrink-0"
            disabled={pendingItems.length === 0 || isOffline || busy || routerMissing}
            onClick={handleBatch}
          >
            <PaperPlaneTilt size={16} weight="fill" />
            <span>
              {busy
                ? chunkProgress && chunkProgress.totalChunks > 1
                  ? `Settling batch ${Math.min(chunkProgress.chunkIndex + 1, chunkProgress.totalChunks)}/${chunkProgress.totalChunks}...`
                  : 'Executing settleBatch...'
                : estimatedTxCount > 1
                  ? `Settle All in ${estimatedTxCount} Txs (${pendingItems.length})`
                  : `Settle All in 1 Tx (${pendingItems.length})`}
            </span>
          </GlyphButton>
        </div>
      </SpotlightHardwareCard>

      <AnimatePresence>
        {batchSummary && (
          <AnimatedAlert key="queue-summary" tone="success">
            <div className="flex flex-wrap items-center justify-between gap-3 py-1">
              <div className="flex items-center gap-2.5 font-medium">
                <CheckCircle size={18} weight="fill" className="text-[#10B981] shrink-0" />
                <span>
                  Fault-isolated settleBatch complete
                  {batchSummary.chunkCount > 1 ? ` across ${batchSummary.chunkCount} txs` : ''}:{' '}
                  <strong className="tabular-mono text-white">{batchSummary.succeeded}</strong> succeeded,{' '}
                  <strong className="tabular-mono text-white">{batchSummary.failed}</strong> failed safely
                  without reverting valid items.
                </span>
              </div>
              {chainCache.explorerUrl && (
                <div className="flex flex-wrap items-center gap-2">
                  {batchSummary.txHashes.map((hash, i) => (
                    <a
                      key={hash}
                      href={explorerTxUrl(chainCache.explorerUrl, hash)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 tabular-mono font-semibold text-[#14B8A6] hover:text-white underline transition-colors"
                    >
                      <span>
                        {batchSummary.txHashes.length > 1
                          ? `#${i + 1} ${shortHex(hash, 6, 4)}`
                          : shortHex(hash, 8, 6)}
                      </span>
                      <ArrowSquareOut size={13} />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </AnimatedAlert>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {errorMsg && (
          <AnimatedAlert key="queue-err" tone="error">
            {errorMsg}
          </AnimatedAlert>
        )}
      </AnimatePresence>

      {/* Queue List */}
      {items.length === 0 ? (
        <AppCard index={1} className="p-12 flex flex-col items-center text-center gap-3.5">
          <motion.div
            animate={reduceMotion ? undefined : { y: [0, -3, 0] }}
            transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
            className="w-14 h-14 rounded-2xl bg-[#090D16] border border-[#1E293B] flex items-center justify-center text-[#64748B]"
          >
            <Stack size={26} />
          </motion.div>
          <div className="font-display text-base font-semibold text-white">No queued offline glyphs</div>
          <p className="text-xs text-[#CBD5E1]/80 max-w-sm leading-relaxed">
            In Dual-Offline Mode, verify a buyer&apos;s glyph1: QR in the POS tab and click Queue
            for Batch to store it safely in IndexedDB until connectivity returns.
          </p>
        </AppCard>
      ) : (
        <div className="flex flex-col gap-3">
          <AnimatePresence initial={false}>
            {items.map((item, idx) => {
              const countdown = formatCountdown(BigInt(item.payload.validBefore), nowSec);
              const statusTone =
                item.status === 'SETTLED'
                  ? 'bg-[#10B981]/14 text-[#10B981] border-[#10B981]/40'
                  : item.status === 'FAILED' || item.status === 'CANCELLED'
                    ? 'bg-[#EF4444]/14 text-[#FCA5A5] border-[#EF4444]/35'
                    : countdown.expired
                      ? 'bg-[#F59E0B]/14 text-[#FDE68A] border-[#F59E0B]/40'
                      : 'bg-[#090D16] text-[#CBD5E1] border-[#1E293B]';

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
                    <span className="font-display text-base font-semibold tabular-sans text-white">
                      {formatTokenAmount(BigInt(item.payload.amount), chainCache.decimals)}{' '}
                      <span className="text-xs font-medium text-[#CBD5E1]">{chainCache.symbol}</span>
                    </span>
                    {item.memo && (
                      <span className="text-xs text-[#CBD5E1] truncate max-w-[200px]">
                        {item.memo}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] tabular-mono text-[#64748B]">
                    <span>From: {shortHex(item.payload.from, 6, 4)}</span>
                    <span>Nonce: {shortHex(item.commitmentNonce, 6, 4)}</span>
                    {item.status === 'QUEUED' && (
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          countdown.expired
                            ? 'text-[#F87171]'
                            : countdown.urgent
                              ? 'text-[#FBBF24]'
                              : 'text-[#10B981]'
                        }`}
                      >
                        <Clock size={12} />
                        <span>{countdown.label}</span>
                      </span>
                    )}
                  </div>

                  {item.errorReason && (
                    <div className="text-[11px] text-[#FCA5A5] tabular-mono">
                      Fault isolated: {item.errorReason}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 shrink-0 pt-3 border-t border-[#1E293B] sm:pt-0 sm:border-t-0">
                  {item.txHash && chainCache.explorerUrl && (
                    <a
                      href={explorerTxUrl(chainCache.explorerUrl, item.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="glyph-btn glyph-btn-surface px-3 py-1.5 text-[11px] tabular-mono gap-1"
                    >
                      <span>Tx</span>
                      <ArrowSquareOut size={12} />
                    </a>
                  )}

                  {item.status === 'QUEUED' && (
                    <GlyphButton
                      variant="obsidian"
                      size="xs"
                      disabled={isOffline || busy || routerMissing || countdown.expired}
                      title={
                        countdown.expired
                          ? 'Authorization expired — use Settle All to demo fault-isolated skipping or remove it'
                          : 'Settle this glyph on-chain'
                      }
                      onClick={() => handleSingle(item)}
                    >
                      <span>{countdown.expired ? 'Expired' : 'Settle'}</span>
                    </GlyphButton>
                  )}

                  <motion.button
                    type="button"
                    disabled={busy}
                    whileHover={busy || reduceMotion ? undefined : { scale: 1.08, y: -1 }}
                    whileTap={busy || reduceMotion ? undefined : { scale: 0.92 }}
                    transition={TACTILE_SPRING}
                    onClick={() => onRemoveItem(item.commitmentNonce)}
                    aria-label="Remove queued glyph"
                    className="w-8 h-8 rounded-full glyph-btn-danger-soft flex items-center justify-center cursor-pointer disabled:opacity-40"
                  >
                    <Trash size={14} />
                  </motion.button>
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

import { useEffect, useState } from 'react';
import { getAddress, type Hex } from 'viem';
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
      {/* Batch Telemetry & Primary CTA */}
      <section className="hardware-bezel">
        <div className="hardware-core p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#8C96A5]">
                Pending Queue
              </div>
              <div className="text-2xl font-semibold tabular-mono text-[#F2F4F7]">
                {pendingItems.length}
              </div>
            </div>
            <div className="border-l border-white/[0.07] pl-6">
              <div className="text-[11px] uppercase tracking-wider text-[#8C96A5]">
                Queued Volume
              </div>
              <div className="text-2xl font-semibold tabular-mono text-[#14b8a6]">
                {formatTokenAmount(totalQueuedAmount, chainCache.decimals)}{' '}
                <span className="text-xs font-medium">{chainCache.symbol}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={pendingItems.length === 0 || isOffline || busy || routerMissing}
            onClick={handleBatch}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#14b8a6] hover:bg-[#2dd4bf] active:scale-[0.985] disabled:opacity-40 px-6 py-3 text-sm font-semibold text-[#041B19] cursor-pointer whitespace-nowrap"
          >
            <PaperPlaneTilt size={17} weight="fill" />
            <span>
              {busy ? 'Executing settleBatch...' : `Settle All in 1 Tx (${pendingItems.length})`}
            </span>
          </button>
        </div>
      </section>

      {batchSummary && (
        <div className="rounded-xl bg-[#0f766e]/20 border border-[#14b8a6]/45 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-[#99F6E4]">
            <CheckCircle size={18} weight="fill" className="text-[#14b8a6] shrink-0" />
            <span>
              Fault-isolated settleBatch complete: <strong className="tabular-mono">{batchSummary.succeeded}</strong>{' '}
              succeeded, <strong className="tabular-mono">{batchSummary.failed}</strong> failed safely without reverting valid items.
            </span>
          </div>
          {chainCache.explorerUrl && (
            <a
              href={explorerTxUrl(chainCache.explorerUrl, batchSummary.txHash)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 tabular-mono text-[#5EEAD4] underline"
            >
              <span>{shortHex(batchSummary.txHash, 8, 6)}</span>
              <ArrowSquareOut size={13} />
            </a>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl bg-[#7F1D1D]/25 border border-[#EF4444]/35 p-3.5 text-xs text-[#FCA5A5]">
          <WarningCircle size={16} className="shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Queue List */}
      {items.length === 0 ? (
        <div className="hardware-bezel">
          <div className="hardware-core p-10 flex flex-col items-center text-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-[#0D0F12] border border-white/[0.08] flex items-center justify-center text-[#6B7685]">
              <Stack size={26} />
            </div>
            <div className="text-sm font-semibold text-[#F2F4F7]">No Queued Offline Glyphs</div>
            <p className="text-xs text-[#8C96A5] max-w-sm">
              In Dual-Offline Mode, verify a buyer's glyph1: QR in the POS tab and click Queue for
              Batch to store it safely in IndexedDB until connectivity returns.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((item) => {
            const countdown = formatCountdown(BigInt(item.payload.validBefore), nowSec);
            const statusTone =
              item.status === 'SETTLED'
                ? 'bg-[#0f766e]/25 text-[#5EEAD4] border-[#14b8a6]/40'
                : item.status === 'FAILED'
                  ? 'bg-[#7F1D1D]/30 text-[#FCA5A5] border-[#EF4444]/40'
                  : countdown.expired
                    ? 'bg-[#78350F]/30 text-[#FCD34D] border-[#F59E0B]/40'
                    : 'bg-[#1C2128] text-[#CBD5E1] border-white/10';

            return (
              <div key={item.commitmentNonce} className="hardware-bezel">
                <div className="hardware-core p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-wider tabular-mono px-2 py-0.5 rounded border ${statusTone}`}
                      >
                        {item.status === 'QUEUED' && countdown.expired ? 'EXPIRED' : item.status}
                      </span>
                      <span className="text-sm font-semibold tabular-mono text-[#F2F4F7]">
                        {formatTokenAmount(BigInt(item.payload.amount), chainCache.decimals)}{' '}
                        {chainCache.symbol}
                      </span>
                      {item.memo && (
                        <span className="text-xs text-[#9AA4B2] truncate max-w-[200px]">
                          {item.memo}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] tabular-mono text-[#6B7685]">
                      <span>From: {shortHex(item.payload.from, 6, 4)}</span>
                      <span>Nonce: {shortHex(item.commitmentNonce, 6, 4)}</span>
                      {item.status === 'QUEUED' && (
                        <span
                          className={`inline-flex items-center gap-1 ${
                            countdown.expired
                              ? 'text-[#FCA5A5]'
                              : countdown.urgent
                                ? 'text-[#FCD34D]'
                                : 'text-[#14b8a6]'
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

                  <div className="flex items-center gap-2 shrink-0">
                    {item.txHash && chainCache.explorerUrl && (
                      <a
                        href={explorerTxUrl(chainCache.explorerUrl, item.txHash)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-[#0D0F12] border border-white/[0.08] px-3 py-1.5 text-[11px] tabular-mono text-[#5EEAD4]"
                      >
                        <span>Tx</span>
                        <ArrowSquareOut size={12} />
                      </a>
                    )}

                    {item.status === 'QUEUED' && (
                      <button
                        type="button"
                        disabled={isOffline || busy || routerMissing}
                        onClick={() => handleSingle(item)}
                        className="rounded-full bg-[#1C2128] hover:bg-[#232A33] disabled:opacity-40 border border-white/[0.08] px-3.5 py-1.5 text-xs font-medium text-[#E8ECF2] cursor-pointer"
                      >
                        Settle
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.commitmentNonce)}
                      aria-label="Remove queued glyph"
                      className="w-8 h-8 rounded-full bg-[#0D0F12] hover:bg-[#7F1D1D]/40 border border-white/[0.08] flex items-center justify-center text-[#8C96A5] hover:text-[#FCA5A5] transition-colors cursor-pointer"
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

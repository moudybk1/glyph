import { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AirplaneTilt,
  ArrowRight,
  ArrowUpRight,
  CheckCircle,
  DownloadSimple,
  GearSix,
  Prohibit,
  QrCode,
  ShieldCheck,
  Stack,
  Storefront,
  X,
} from '@phosphor-icons/react';
import type { TabId } from './HeaderBar';
import type { ChainCacheRecord } from '../lib/pocketKey';
import { QDAY_AEVUM_TESTNET, explorerAddressUrl } from '../lib/networks';
import { formatTokenAmount } from '../lib/format';
import { MAX_BATCH_SETTLE_SIZE } from '../lib/settlement';
import { GlyphLockup } from './GlyphLogo';
import { CASH_EASE, GlyphButton, TACTILE_SPRING } from './MotionPrimitives';

interface NavigationOverlayProps {
  open: boolean;
  onClose: () => void;
  onGoLanding: (sectionId?: string) => void;
  onGoAppTab: (tab: TabId) => void;
  onOpenNetworkModal: () => void;
  onToggleAirGapLock: () => void;
  isOffline: boolean;
  chainCache: ChainCacheRecord;
  availableBalance: bigint;
  queuedCount: number;
  syncedReceiptCount: number;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
}

export function NavigationOverlay({
  open,
  onClose,
  onGoLanding,
  onGoAppTab,
  onOpenNetworkModal,
  onToggleAirGapLock,
  isOffline,
  chainCache,
  availableBalance,
  queuedCount,
  syncedReceiptCount,
  canInstallPwa = false,
  onInstallPwa,
}: NavigationOverlayProps) {
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  const jumpApp = (tab: TabId) => {
    onGoAppTab(tab);
    onClose();
  };

  const jumpLanding = (sectionId?: string) => {
    onGoLanding(sectionId);
    onClose();
  };

  const isQday = chainCache.networkKey === 'qday_aevum';
  const networkShortLabel = isQday ? 'QDay 44005' : `Anvil ${chainCache.chainId}`;
  const networkFullLabel = isQday ? 'QDay Aevum 44005' : `Local Anvil ${chainCache.chainId}`;
  const estimatedBatchTxs = Math.max(1, Math.ceil(queuedCount / MAX_BATCH_SETTLE_SIZE));

  const bentoCardProps = (idx: number) => ({
    initial: reduceMotion ? false : { opacity: 0, y: 26, scale: 0.94 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: reduceMotion ? undefined : { opacity: 0, y: 10, scale: 0.97 },
    transition: {
      duration: 0.48,
      delay: 0.04 + idx * 0.045,
      ease: CASH_EASE,
    },
    whileHover: reduceMotion ? undefined : { y: -4, scale: 1.015 },
    whileTap: reduceMotion ? undefined : { scale: 0.98 },
  });

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: CASH_EASE }}
          className="fixed inset-0 z-50 bg-[#090D16]/98 backdrop-blur-xl text-white overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="GLYPH navigation menu"
        >
          {/* Overlay Top Bar (mirrors Cash App fullscreen overlay) */}
          <div className="max-w-[1400px] mx-auto px-5 sm:px-8 h-20 flex items-center justify-between">
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              transition={TACTILE_SPRING}
              onClick={() => jumpLanding()}
              className="inline-flex items-center cursor-pointer group"
            >
              <GlyphLockup polarity="dark" iconSize={34} />
            </motion.button>

            <div className="flex items-center gap-2">
              {canInstallPwa && onInstallPwa && (
                <GlyphButton
                  variant="dark-glass"
                  size="sm"
                  onClick={() => {
                    onClose();
                    onInstallPwa();
                  }}
                >
                  <DownloadSimple size={14} weight="bold" className="text-[#14B8A6]" />
                  <span className="hidden sm:inline">Install App</span>
                </GlyphButton>
              )}

              <GlyphButton
                variant="primary"
                size="sm"
                trailingArrow
                onClick={() => jumpApp('pay')}
              >
                <span>Open Terminal</span>
              </GlyphButton>

              <GlyphButton
                variant="dark-glass"
                size="sm"
                onClick={() => {
                  onClose();
                  onOpenNetworkModal();
                }}
                className="hidden sm:inline-flex tabular-mono"
              >
                <span>{networkShortLabel}</span>
              </GlyphButton>

              <motion.button
                type="button"
                whileHover={{ scale: 1.08, rotate: 90 }}
                whileTap={{ scale: 0.92 }}
                transition={TACTILE_SPRING}
                onClick={onClose}
                aria-label="Close navigation menu"
                className="w-9 h-9 rounded-full glyph-btn-white text-[#090D16] flex items-center justify-center cursor-pointer"
              >
                <X size={16} weight="bold" />
              </motion.button>
            </div>
          </div>

          {/* 3-Zone Cash-Style Staggered Bento Menu */}
          <div className="max-w-[1320px] mx-auto px-5 sm:px-8 pt-6 pb-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Left 7 cols: 3x2 Expressive Bento Cards with Individual Cascade */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
              {/* Card 1: Pay offline — shows real device Pocket Balance */}
              <motion.button
                type="button"
                {...bentoCardProps(0)}
                onClick={() => jumpApp('pay')}
                className="group text-left rounded-[22px] bg-[#111827] hover:bg-[#172033] border border-[#1E293B] hover:border-[#14B8A6]/55 p-5 h-52 flex flex-col justify-between overflow-hidden transition-colors duration-300 cursor-pointer"
              >
                <div className="text-[15px] font-normal leading-snug text-white">
                  Pay offline
                  <br />
                  with zero gas
                </div>
                <div className="flex items-baseline gap-1.5 tabular-mono text-2xl sm:text-3xl font-medium text-[#14B8A6] tracking-tight transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1.5">
                  <span>{formatTokenAmount(availableBalance, chainCache.decimals)}</span>
                  <span className="text-xs text-[#CBD5E1]/70">{chainCache.symbol}</span>
                </div>
              </motion.button>

              {/* Card 2: Merchant POS */}
              <motion.button
                type="button"
                {...bentoCardProps(1)}
                onClick={() => jumpApp('pos')}
                className="group text-left rounded-[22px] bg-[#111827] hover:bg-[#172033] border border-[#1E293B] hover:border-[#14B8A6]/55 p-5 h-52 flex flex-col justify-between overflow-hidden transition-colors duration-300 cursor-pointer"
              >
                <div className="text-[15px] font-normal leading-snug text-white">
                  Verify QR in
                  <br />
                  Merchant POS
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="w-11 h-11 rounded-xl bg-[#14B8A6] text-[#090D16] flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110 group-hover:-rotate-6">
                    <QrCode size={22} weight="bold" />
                  </div>
                  <div className="text-[11px] tabular-mono text-[#CBD5E1]/80 leading-tight">
                    <div>186 bytes</div>
                    <div className="text-[#14B8A6]">0 RPC calls</div>
                  </div>
                </div>
              </motion.button>

              {/* Card 3: Batch Queue — shows real device IndexedDB queue count */}
              <motion.button
                type="button"
                {...bentoCardProps(2)}
                onClick={() => jumpApp('queue')}
                className="group text-left rounded-[22px] bg-[#111827] hover:bg-[#172033] border border-[#1E293B] hover:border-[#14B8A6]/55 p-5 h-52 flex flex-col justify-between overflow-hidden transition-colors duration-300 cursor-pointer"
              >
                <div className="text-[15px] font-normal leading-snug text-white">
                  Settle batches
                  <br />
                  in 1 transaction
                </div>
                <div className="rounded-xl bg-[#14B8A6] text-[#090D16] px-3.5 py-2.5 flex items-center justify-between transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1">
                  <span className="text-xs font-semibold tabular-mono">
                    {queuedCount} queued · {estimatedBatchTxs}{' '}
                    {estimatedBatchTxs === 1 ? 'tx' : 'txs'}
                  </span>
                  <Stack size={16} weight="bold" />
                </div>
              </motion.button>

              {/* Card 4: Receipt Audit — real Foundry test count or synced receipts */}
              <motion.button
                type="button"
                {...bentoCardProps(3)}
                onClick={() => jumpApp('receipts')}
                className="group text-left rounded-[22px] bg-[#111827] hover:bg-[#172033] border border-[#1E293B] hover:border-[#14B8A6]/55 p-5 h-52 flex flex-col justify-between overflow-hidden transition-colors duration-300 cursor-pointer"
              >
                <div className="text-[15px] font-normal leading-snug text-white">
                  Audit on-chain
                  <br />
                  receipts &amp; refunds
                </div>
                <div className="w-28 h-16 rounded-t-2xl bg-white text-[#090D16] px-3 pt-2.5 self-center flex flex-col items-center justify-center border-t-4 border-[#10B981] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1.5">
                  <span className="text-[11px] font-semibold tabular-mono">
                    {syncedReceiptCount > 0 ? `${syncedReceiptCount} live` : '13/13'}
                  </span>
                  <span className="text-[9px] text-[#64748B]">
                    {syncedReceiptCount > 0 ? 'on-chain' : 'Foundry pass'}
                  </span>
                </div>
              </motion.button>

              {/* Card 5: Air-gap Lock (with spring layout switch thumb) */}
              <motion.button
                type="button"
                {...bentoCardProps(4)}
                onClick={() => {
                  onToggleAirGapLock();
                  onClose();
                }}
                className="group text-left rounded-[22px] bg-[#111827] hover:bg-[#172033] border border-[#1E293B] hover:border-[#14B8A6]/55 p-5 h-52 flex flex-col justify-between overflow-hidden transition-colors duration-300 cursor-pointer"
              >
                <div className="text-[15px] font-normal leading-snug text-white">
                  {isOffline ? 'Air-gap lock' : 'Test pure'}
                  <br />
                  {isOffline ? 'is active' : 'air-gap mode'}
                </div>
                <div className="flex items-center">
                  <div
                    className={`w-16 h-9 rounded-full p-1 flex items-center transition-colors duration-300 ${
                      isOffline ? 'bg-[#14B8A6] justify-end' : 'bg-white/20 justify-start'
                    }`}
                  >
                    <motion.div
                      layout
                      transition={TACTILE_SPRING}
                      className="w-7 h-7 rounded-full bg-white text-[#090D16] flex items-center justify-center"
                    >
                      <AirplaneTilt size={14} weight="fill" />
                    </motion.div>
                  </div>
                </div>
              </motion.button>

              {/* Card 6: Deterministic Commitment */}
              <motion.button
                type="button"
                {...bentoCardProps(5)}
                onClick={() => jumpLanding('protocol')}
                className="group text-left rounded-[22px] bg-[#111827] hover:bg-[#172033] border border-[#1E293B] hover:border-[#14B8A6]/55 p-5 h-52 flex flex-col justify-between overflow-hidden transition-colors duration-300 cursor-pointer"
              >
                <div className="text-[15px] font-normal leading-snug text-white">
                  Deterministic
                  <br />
                  commitment nonce
                </div>
                <div className="flex items-center gap-2 text-sm tabular-mono">
                  <span className="px-2 py-1 rounded-lg bg-white/10 text-white">Sign</span>
                  <ArrowRight
                    size={14}
                    className="text-[#14B8A6] transition-transform duration-300 group-hover:translate-x-1"
                  />
                  <span className="px-2 py-1 rounded-lg bg-[#14B8A6]/20 text-[#14B8A6]">Settle</span>
                </div>
              </motion.button>
            </div>

            {/* Middle 3 cols: Staggered Feature Shortcuts */}
            <div className="lg:col-span-3 flex flex-col gap-5 lg:pt-2">
              {[
                { icon: QrCode, label: 'Sign 186-byte glyph1: QR', action: () => jumpApp('pay') },
                {
                  icon: Storefront,
                  label: 'Generate glyphreq1: POS invoice',
                  action: () => jumpApp('pos'),
                },
                {
                  icon: Stack,
                  label: 'Fault-isolated batch settlement',
                  action: () => jumpApp('queue'),
                },
                {
                  icon: Prohibit,
                  label: '0-gas EIP-3009 cancellation',
                  action: () => jumpApp('receipts'),
                },
                {
                  icon: ShieldCheck,
                  label: 'How commitment nonces work',
                  action: () => jumpLanding('protocol'),
                },
                {
                  icon: GearSix,
                  label: 'Network & EIP-712 domain cache',
                  action: () => {
                    onClose();
                    onOpenNetworkModal();
                  },
                },
              ].map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.button
                    key={item.label}
                    type="button"
                    initial={reduceMotion ? false : { opacity: 0, x: 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.42, delay: 0.14 + idx * 0.04, ease: CASH_EASE }}
                    whileHover={reduceMotion ? undefined : { x: 4 }}
                    onClick={item.action}
                    className="group flex items-center gap-3.5 text-left text-sm text-[#CBD5E1] hover:text-[#14B8A6] transition-colors cursor-pointer"
                  >
                    <Icon
                      size={18}
                      className="text-[#64748B] group-hover:text-[#14B8A6] transition-colors shrink-0"
                    />
                    <span>{item.label}</span>
                  </motion.button>
                );
              })}
            </div>

            {/* Right 2 cols: Protocol & On-chain Links */}
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.48, delay: 0.22, ease: CASH_EASE }}
              className="lg:col-span-2 flex flex-col gap-8 lg:pt-2"
            >
              <div className="flex flex-col gap-3">
                <div className="text-xs text-[#64748B] font-medium">Learn more</div>
                <button
                  type="button"
                  onClick={() => jumpLanding()}
                  className="text-left text-sm text-[#CBD5E1] hover:text-[#14B8A6] transition-colors cursor-pointer"
                >
                  Overview
                </button>
                <button
                  type="button"
                  onClick={() => jumpLanding('offline-bento')}
                  className="text-left text-sm text-[#CBD5E1] hover:text-[#14B8A6] transition-colors cursor-pointer"
                >
                  Offline Modes
                </button>
                <button
                  type="button"
                  onClick={() => jumpLanding('security')}
                  className="text-left text-sm text-[#CBD5E1] hover:text-[#14B8A6] transition-colors cursor-pointer"
                >
                  Security &amp; QDay
                </button>
                <a
                  href={explorerAddressUrl(
                    QDAY_AEVUM_TESTNET.explorerUrl,
                    QDAY_AEVUM_TESTNET.routerAddress
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="group inline-flex items-center gap-1 text-sm text-[#CBD5E1] hover:text-[#14B8A6] transition-colors"
                >
                  <span>GlyphRouter</span>
                  <ArrowUpRight
                    size={13}
                    className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  />
                </a>
                <a
                  href="https://github.com/moudybk1/glyph"
                  target="_blank"
                  rel="noreferrer"
                  className="group inline-flex items-center gap-1 text-sm text-[#CBD5E1] hover:text-[#14B8A6] transition-colors"
                >
                  <span>GitHub</span>
                  <ArrowUpRight
                    size={13}
                    className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  />
                </a>
              </div>

              <div className="flex flex-col gap-2 text-xs text-[#64748B]">
                <div className="inline-flex items-center gap-1.5 text-[#10B981]">
                  <CheckCircle size={14} weight="fill" />
                  <span>{networkFullLabel}</span>
                </div>
                <span className="tabular-mono">
                  {isQday && chainCache.deployBlock
                    ? `Block ${chainCache.deployBlock}`
                    : 'Local Dev EVM'}
                </span>
                <span className="text-[11px] text-[#CBD5E1]/60 pt-1">
                  Zero Internet. Zero Gas. Zero Doubt.
                </span>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

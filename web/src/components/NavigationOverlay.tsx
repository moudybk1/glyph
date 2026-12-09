import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AirplaneTilt,
  ArrowRight,
  ArrowUpRight,
  CheckCircle,
  GearSix,
  Prohibit,
  QrCode,
  ShieldCheck,
  Stack,
  Storefront,
  X,
} from '@phosphor-icons/react';
import type { TabId } from './HeaderBar';
import { QDAY_AEVUM_TESTNET, explorerAddressUrl } from '../lib/networks';

interface NavigationOverlayProps {
  open: boolean;
  onClose: () => void;
  onGoLanding: (sectionId?: string) => void;
  onGoAppTab: (tab: TabId) => void;
  onOpenNetworkModal: () => void;
  onToggleAirGapLock: () => void;
  isOffline: boolean;
}

export function NavigationOverlay({
  open,
  onClose,
  onGoLanding,
  onGoAppTab,
  onOpenNetworkModal,
  onToggleAirGapLock,
  isOffline,
}: NavigationOverlayProps) {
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

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 bg-black text-white overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Glyph navigation menu"
        >
          {/* Overlay Top Bar (mirrors Cash App fullscreen overlay) */}
          <div className="max-w-[1400px] mx-auto px-5 sm:px-8 h-20 flex items-center justify-between">
            <button
              type="button"
              onClick={() => jumpLanding()}
              className="inline-flex items-center gap-2.5 cursor-pointer group"
            >
              <img
                src={`${import.meta.env.BASE_URL}icons/icon.svg`}
                alt="Glyph"
                className="w-9 h-9 rounded-[10px] transition-transform group-hover:scale-105"
              />
              <span className="text-sm font-medium tracking-tight text-white">Glyph</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => jumpApp('pay')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00E013] hover:bg-[#00C811] text-black px-4 py-2 text-xs font-medium transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
              >
                <span>Open Terminal</span>
                <ArrowRight size={13} weight="bold" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenNetworkModal();
                }}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#141414] hover:bg-[#1E1E1E] border border-white/15 text-white px-4 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>QDay 44005</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close navigation menu"
                className="w-9 h-9 rounded-full bg-white hover:bg-white/90 text-black flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
              >
                <X size={16} weight="bold" />
              </button>
            </div>
          </div>

          {/* 3-Zone Cash-Style Bento Menu */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            className="max-w-[1320px] mx-auto px-5 sm:px-8 pt-6 pb-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start"
          >
            {/* Left 7 cols: 3x2 Expressive Bento Cards */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
              {/* Card 1: Pay offline */}
              <button
                type="button"
                onClick={() => jumpApp('pay')}
                className="group text-left rounded-[20px] bg-[#141414] hover:bg-[#1A1A1A] border border-white/[0.06] hover:border-[#00E013]/40 p-5 h-52 flex flex-col justify-between overflow-hidden transition-all cursor-pointer"
              >
                <div className="text-[15px] font-normal leading-snug text-white">
                  Pay offline
                  <br />
                  with zero gas
                </div>
                <div className="flex items-baseline gap-1 tabular-mono text-3xl font-medium text-[#00E013] tracking-tight group-hover:translate-x-1 transition-transform">
                  <span>10.00</span>
                  <span className="text-xs text-white/60">tUSD8</span>
                </div>
              </button>

              {/* Card 2: Merchant POS */}
              <button
                type="button"
                onClick={() => jumpApp('pos')}
                className="group text-left rounded-[20px] bg-[#141414] hover:bg-[#1A1A1A] border border-white/[0.06] hover:border-[#00E013]/40 p-5 h-52 flex flex-col justify-between overflow-hidden transition-all cursor-pointer"
              >
                <div className="text-[15px] font-normal leading-snug text-white">
                  Verify QR in
                  <br />
                  Merchant POS
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-11 h-11 rounded-xl bg-[#00E013] text-black flex items-center justify-center group-hover:scale-105 transition-transform">
                    <QrCode size={22} weight="bold" />
                  </div>
                  <div className="text-[11px] tabular-mono text-white/70 leading-tight">
                    <div>186 bytes</div>
                    <div className="text-[#00E013]">0 RPC calls</div>
                  </div>
                </div>
              </button>

              {/* Card 3: Batch Queue */}
              <button
                type="button"
                onClick={() => jumpApp('queue')}
                className="group text-left rounded-[20px] bg-[#141414] hover:bg-[#1A1A1A] border border-white/[0.06] hover:border-[#00E013]/40 p-5 h-52 flex flex-col justify-between overflow-hidden transition-all cursor-pointer"
              >
                <div className="text-[15px] font-normal leading-snug text-white">
                  Settle batches
                  <br />
                  in 1 transaction
                </div>
                <div className="rounded-xl bg-[#00E013] text-black px-3.5 py-2.5 flex items-center justify-between group-hover:-translate-y-0.5 transition-transform">
                  <span className="text-xs font-semibold tabular-mono">2 ok · 1 safe</span>
                  <Stack size={16} weight="bold" />
                </div>
              </button>

              {/* Card 4: Receipt Audit */}
              <button
                type="button"
                onClick={() => jumpApp('receipts')}
                className="group text-left rounded-[20px] bg-[#141414] hover:bg-[#1A1A1A] border border-white/[0.06] hover:border-[#00E013]/40 p-5 h-52 flex flex-col justify-between overflow-hidden transition-all cursor-pointer"
              >
                <div className="text-[15px] font-normal leading-snug text-white">
                  Audit on-chain
                  <br />
                  receipts & refunds
                </div>
                <div className="w-24 h-16 rounded-t-2xl bg-white text-black px-3 pt-2.5 self-center flex flex-col items-center justify-center border-t-4 border-[#00E013] group-hover:-translate-y-1 transition-transform">
                  <span className="text-[11px] font-semibold tabular-mono">13/13</span>
                  <span className="text-[9px] text-black/60">verified</span>
                </div>
              </button>

              {/* Card 5: Air-gap Lock */}
              <button
                type="button"
                onClick={() => {
                  onToggleAirGapLock();
                  onClose();
                }}
                className="group text-left rounded-[20px] bg-[#141414] hover:bg-[#1A1A1A] border border-white/[0.06] hover:border-[#00E013]/40 p-5 h-52 flex flex-col justify-between overflow-hidden transition-all cursor-pointer"
              >
                <div className="text-[15px] font-normal leading-snug text-white">
                  {isOffline ? 'Air-gap lock' : 'Test pure'}
                  <br />
                  {isOffline ? 'is active' : 'air-gap mode'}
                </div>
                <div className="flex items-center">
                  <div
                    className={`w-16 h-9 rounded-full p-1 flex items-center transition-colors ${
                      isOffline ? 'bg-[#00E013] justify-end' : 'bg-white/20 justify-start'
                    }`}
                  >
                    <div className="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center">
                      <AirplaneTilt size={14} weight="fill" />
                    </div>
                  </div>
                </div>
              </button>

              {/* Card 6: Deterministic Commitment */}
              <button
                type="button"
                onClick={() => jumpLanding('protocol')}
                className="group text-left rounded-[20px] bg-[#141414] hover:bg-[#1A1A1A] border border-white/[0.06] hover:border-[#00E013]/40 p-5 h-52 flex flex-col justify-between overflow-hidden transition-all cursor-pointer"
              >
                <div className="text-[15px] font-normal leading-snug text-white">
                  Deterministic
                  <br />
                  commitment nonce
                </div>
                <div className="flex items-center gap-2 text-sm tabular-mono">
                  <span className="px-2 py-1 rounded-lg bg-white/10 text-white">Sign</span>
                  <ArrowRight size={14} className="text-[#00E013]" />
                  <span className="px-2 py-1 rounded-lg bg-[#00E013]/20 text-[#00E013]">Settle</span>
                </div>
              </button>
            </div>

            {/* Middle 3 cols: Feature shortcuts */}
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
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.action}
                    className="flex items-center gap-3.5 text-left text-sm text-white/85 hover:text-[#00E013] transition-colors cursor-pointer"
                  >
                    <Icon size={18} className="text-white/60 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Right 2 cols: Protocol & On-chain Links */}
            <div className="lg:col-span-2 flex flex-col gap-8 lg:pt-2">
              <div className="flex flex-col gap-3">
                <div className="text-xs text-white/45 font-medium">Learn more</div>
                <button
                  type="button"
                  onClick={() => jumpLanding()}
                  className="text-left text-sm text-white/85 hover:text-[#00E013] transition-colors cursor-pointer"
                >
                  Overview
                </button>
                <button
                  type="button"
                  onClick={() => jumpLanding('offline-bento')}
                  className="text-left text-sm text-white/85 hover:text-[#00E013] transition-colors cursor-pointer"
                >
                  Offline Modes
                </button>
                <button
                  type="button"
                  onClick={() => jumpLanding('security')}
                  className="text-left text-sm text-white/85 hover:text-[#00E013] transition-colors cursor-pointer"
                >
                  Security & QDay
                </button>
                <a
                  href={explorerAddressUrl(
                    QDAY_AEVUM_TESTNET.explorerUrl,
                    QDAY_AEVUM_TESTNET.routerAddress
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sm text-white/85 hover:text-[#00E013] transition-colors"
                >
                  <span>GlyphRouter</span>
                  <ArrowUpRight size={13} />
                </a>
                <a
                  href="https://github.com/moudybk1/glyph"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sm text-white/85 hover:text-[#00E013] transition-colors"
                >
                  <span>GitHub</span>
                  <ArrowUpRight size={13} />
                </a>
              </div>

              <div className="flex flex-col gap-2 text-xs text-white/45">
                <div className="inline-flex items-center gap-1.5 text-[#00E013]">
                  <CheckCircle size={14} weight="fill" />
                  <span>QDay Aevum 44005</span>
                </div>
                <span className="tabular-mono">Block 5310389</span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

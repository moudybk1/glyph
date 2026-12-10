import { useEffect, useState } from 'react';
import type { Address } from 'viem';
import {
  AirplaneTilt,
  ArrowRight,
  CaretDown,
  PlugsConnected,
  QrCode,
  Receipt,
  Stack,
  Storefront,
} from '@phosphor-icons/react';
import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import type { ChainCacheRecord } from '../lib/pocketKey';
import { shortHex } from '../lib/format';
import { GlyphLockup, GlyphMonogram } from './GlyphLogo';
import { GlyphButton, TACTILE_SPRING } from './MotionPrimitives';

export type TabId = 'pay' | 'pos' | 'queue' | 'receipts';
export type ViewMode = 'landing' | 'app';
export type HeaderSurfaceTone = 'green' | 'light' | 'dark';

interface HeaderBarProps {
  viewMode: ViewMode;
  surfaceTone?: HeaderSurfaceTone;
  menuOpen?: boolean;
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onGoLanding: () => void;
  onGoApp: (tab?: TabId) => void;
  onOpenMenu: () => void;
  queuedCount: number;
  browserOnline: boolean;
  airGapLocked: boolean;
  swReady: boolean;
  onToggleAirGapLock: () => void;
  chainCache: ChainCacheRecord;
  walletAddress: Address | null;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
  onOpenWalletModal: () => void;
  onOpenNetworkModal: () => void;
}

const TABS: Array<{ id: TabId; label: string; icon: typeof QrCode }> = [
  { id: 'pay', label: 'Pay', icon: QrCode },
  { id: 'pos', label: 'POS', icon: Storefront },
  { id: 'queue', label: 'Queue', icon: Stack },
  { id: 'receipts', label: 'Receipts', icon: Receipt },
];

/** Geometric 2-bar Cash App menu trigger that smoothly morphs into an X when open. */
function MorphingMenuBars({ open, barColor }: { open: boolean; barColor: string }) {
  return (
    <span className="relative w-4 h-3 flex items-center justify-center" aria-hidden="true">
      <motion.span
        animate={open ? { y: 0, rotate: 45 } : { y: -3, rotate: 0 }}
        transition={TACTILE_SPRING}
        className={`absolute w-4 h-[1.75px] rounded-full ${barColor}`}
      />
      <motion.span
        animate={open ? { y: 0, rotate: -45 } : { y: 3, rotate: 0 }}
        transition={TACTILE_SPRING}
        className={`absolute w-4 h-[1.75px] rounded-full ${barColor}`}
      />
    </span>
  );
}

export function HeaderBar({
  viewMode,
  surfaceTone = 'green',
  menuOpen = false,
  activeTab,
  onSelectTab,
  onGoLanding,
  onGoApp,
  onOpenMenu,
  queuedCount,
  browserOnline,
  airGapLocked,
  swReady,
  onToggleAirGapLock,
  chainCache,
  walletAddress,
  onOpenWalletModal,
  onOpenNetworkModal,
}: HeaderBarProps) {
  const reduceMotion = useReducedMotion();
  const isOffline = !browserOnline || airGapLocked;
  const [landingScrolled, setLandingScrolled] = useState(false);

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    mass: 0.25,
  });

  useEffect(() => {
    if (viewMode !== 'landing') {
      setLandingScrolled(false);
      return;
    }
    const onScroll = () => setLandingScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [viewMode]);

  // Cash App signature floating minimal header on the Landing Page
  if (viewMode === 'landing') {
    const onGreen = surfaceTone === 'green';
    const onDark = surfaceTone === 'dark';
    const showBackdrop = landingScrolled || !onGreen;

    const headerBackdropClass = !showBackdrop
      ? 'bg-transparent border-b border-transparent'
      : onDark
        ? 'bg-[#090D16]/90 backdrop-blur-md border-b border-white/[0.08]'
        : onGreen
          ? 'bg-[#14B8A6]/92 backdrop-blur-md border-b border-[#090D16]/[0.08]'
          : 'bg-white/94 backdrop-blur-md border-b border-[#090D16]/[0.07]';

    return (
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${headerBackdropClass}`}
      >
        <div
          className={`max-w-[1320px] mx-auto px-5 sm:px-8 flex items-center justify-between gap-3 transition-[height] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            showBackdrop ? 'h-16' : 'h-[72px]'
          }`}
        >
          {/* Polarity-adaptive Official GLYPH Brand Lockup */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            transition={TACTILE_SPRING}
            onClick={onGoLanding}
            aria-label="GLYPH Home"
            className="inline-flex items-center cursor-pointer group shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#090D16] rounded-xl"
          >
            {onGreen ? (
              <GlyphLockup polarity="light" iconSize={36} boxed />
            ) : onDark ? (
              <GlyphLockup polarity="dark" iconSize={34} />
            ) : (
              <GlyphLockup polarity="light" iconSize={34} />
            )}
          </motion.button>

          {/* Minimal Cash-style Top-Right Actions (Open App + Menu) */}
          <div className="flex items-center gap-2 shrink-0">
            <GlyphButton
              variant={onGreen ? 'white' : 'primary'}
              size="sm"
              sheen
              className="h-9 !shadow-none"
              onClick={() => onGoApp('pay')}
            >
              <span>Open App</span>
              <span className="relative overflow-hidden w-3.5 h-3.5 inline-flex items-center justify-center">
                <ArrowRight
                  size={13}
                  weight="bold"
                  className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-4"
                />
                <ArrowRight
                  size={13}
                  weight="bold"
                  className="absolute -translate-x-4 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0"
                />
              </span>
            </GlyphButton>

            <motion.button
              type="button"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.93 }}
              transition={TACTILE_SPRING}
              onClick={onOpenMenu}
              aria-label="Open navigation menu"
              className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer !shadow-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] ${
                onDark ? 'glyph-btn-dark-glass' : 'glyph-btn-obsidian'
              }`}
            >
              <MorphingMenuBars open={menuOpen} barColor="bg-white" />
            </motion.button>
          </div>
        </div>

        {/* Hairline scroll progress indicator */}
        {showBackdrop && !reduceMotion && (
          <motion.div
            aria-hidden="true"
            style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
            className={`h-[2px] w-full ${onGreen ? 'bg-[#090D16]/45' : 'bg-[#14B8A6]'}`}
          />
        )}
      </header>
    );
  }

  // Interactive Terminal App Header — Clean 2-zone balance:
  // Left: Brand + flat underline tabs | Right: unified status pill + single Wallet CTA + ghost menu
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#090D16]/[0.07] bg-white/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-[60px] flex items-center justify-between gap-4">
          {/* Left Zone: Brand Lockup + Clean Editorial Tab Navigation */}
          <div className="flex items-center gap-3 md:gap-4 lg:gap-6 min-w-0">
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              transition={TACTILE_SPRING}
              onClick={onGoLanding}
              title="Back to GLYPH Landing Page"
              aria-label="GLYPH Home"
              className="flex items-center gap-2 cursor-pointer group shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] rounded-xl"
            >
              <GlyphMonogram polarity="light" size={30} boxed />
              <span className="hidden sm:inline font-display text-[15px] font-bold uppercase tracking-[0.14em] leading-none text-[#090D16]">
                GLYPH
              </span>
              {swReady && (
                <span
                  title="Service Worker cached: OFFLINE AIR-GAPPED READY"
                  className="hidden sm:inline-block w-1.5 h-1.5 rounded-full bg-[#10B981]"
                />
              )}
            </motion.button>

            <span aria-hidden="true" className="hidden md:block h-5 w-px bg-[#090D16]/[0.1]" />

            <nav
              aria-label="Primary terminal navigation"
              className="hidden md:flex items-center gap-1 h-[60px]"
            >
              {TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onSelectTab(tab.id)}
                    className={`relative h-full px-3 inline-flex items-center gap-1.5 text-[13px] transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] ${
                      active
                        ? 'text-[#090D16] font-semibold'
                        : 'text-[#64748B] font-medium hover:text-[#090D16]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.id === 'queue' && queuedCount > 0 && (
                      <motion.span
                        key={queuedCount}
                        initial={{ scale: 0.75 }}
                        animate={{ scale: 1 }}
                        transition={TACTILE_SPRING}
                        className={`tabular-mono text-[10px] font-semibold min-w-[18px] h-[18px] px-1 rounded-full inline-flex items-center justify-center ${
                          active
                            ? 'bg-[#090D16] text-[#14B8A6]'
                            : 'bg-[#090D16]/[0.08] text-[#090D16]'
                        }`}
                      >
                        {queuedCount}
                      </motion.span>
                    )}
                    {active && (
                      <motion.span
                        layoutId="glyph-nav-underline"
                        transition={TACTILE_SPRING}
                        className="absolute bottom-0 inset-x-2.5 h-[2px] rounded-full bg-[#090D16]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right Zone: Single Unified Status/Network Control + Primary Wallet CTA + Ghost Menu */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Unified Air-Gap + Network Segmented Pill */}
            <div className="h-8 sm:h-9 rounded-full bg-[#F4F5F7] border border-[#090D16]/[0.07] p-0.5 inline-flex items-center">
              <motion.button
                type="button"
                whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                transition={TACTILE_SPRING}
                onClick={onToggleAirGapLock}
                title={
                  !browserOnline
                    ? 'OS network is offline — OFFLINE AIR-GAPPED READY'
                    : airGapLocked
                      ? 'Click to disengage Air-Gap Lock'
                      : 'Click to engage Air-Gap Lock (blocks all RPC calls)'
                }
                className={`h-7 sm:h-8 px-2 sm:px-2.5 rounded-full inline-flex items-center gap-1.5 text-[11px] font-medium tabular-mono transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] ${
                  isOffline
                    ? 'bg-[#14B8A6] text-[#090D16] font-semibold'
                    : 'text-[#090D16] hover:bg-white/80'
                }`}
              >
                {isOffline ? (
                  <>
                    <AirplaneTilt size={12} weight="fill" />
                    <span>Offline</span>
                  </>
                ) : (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                    <span>Online</span>
                  </>
                )}
              </motion.button>

              <span aria-hidden="true" className="w-px h-3.5 bg-[#090D16]/[0.1]" />

              <motion.button
                type="button"
                whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                transition={TACTILE_SPRING}
                onClick={onOpenNetworkModal}
                aria-label="Network and EIP-712 domain settings"
                title={
                  chainCache.networkKey === 'qday_aevum'
                    ? 'QDay Aevum Testnet (Chain 44005) · Network Settings'
                    : `Local Anvil EVM (Chain ${chainCache.chainId}) · Network Settings`
                }
                className="h-7 sm:h-8 px-2 sm:px-2.5 rounded-full inline-flex items-center gap-1 text-[11px] font-medium text-[#52525B] hover:text-[#090D16] hover:bg-white/80 transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6]"
              >
                <span>{chainCache.networkKey === 'qday_aevum' ? 'QDay' : 'Anvil'}</span>
                <CaretDown size={11} weight="bold" className="opacity-60" />
              </motion.button>
            </div>

            {!isOffline && (
              <motion.button
                type="button"
                whileHover={reduceMotion ? undefined : { y: -0.5 }}
                whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                transition={TACTILE_SPRING}
                onClick={onOpenWalletModal}
                title={
                  walletAddress
                    ? 'Manage connected Web3 wallet or fund Pocket Key'
                    : 'Connect any EVM Web3 wallet or fund Pocket Key via QR'
                }
                className={`h-8 sm:h-9 px-3 sm:px-3.5 rounded-full inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap border focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] ${
                  walletAddress
                    ? 'bg-[#10B981]/14 hover:bg-[#10B981]/22 border-[#10B981]/45 text-[#090D16]'
                    : 'bg-[#090D16] hover:bg-[#111827] border-[#090D16] text-white'
                }`}
              >
                <PlugsConnected
                  size={13}
                  weight="bold"
                  className={walletAddress ? 'text-[#0F766E]' : 'text-[#14B8A6]'}
                />
                {walletAddress ? (
                  <span className="tabular-mono">{shortHex(walletAddress, 4, 3)}</span>
                ) : (
                  <>
                    <span className="hidden sm:inline">Connect Wallet</span>
                    <span className="sm:hidden">Wallet</span>
                  </>
                )}
              </motion.button>
            )}

            <motion.button
              type="button"
              whileTap={reduceMotion ? undefined : { scale: 0.94 }}
              transition={TACTILE_SPRING}
              onClick={onOpenMenu}
              aria-label="Open navigation menu"
              className="h-8 w-8 sm:h-9 sm:w-9 rounded-full hover:bg-[#090D16]/[0.06] text-[#090D16] flex items-center justify-center transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6]"
            >
              <MorphingMenuBars open={menuOpen} barColor="bg-[#090D16]" />
            </motion.button>
          </div>
        </div>
      </header>

      {/* Mobile bottom navigation dock */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#090D16]/[0.08] bg-white/95 backdrop-blur-md shadow-[0_-8px_24px_rgba(9,13,22,0.06)] px-2.5 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 gap-1.5 py-2">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-2xl py-2 text-[11px] font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] ${
                  active ? 'text-white font-semibold' : 'text-[#52525B]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="glyph-mobile-dock-pill"
                    transition={TACTILE_SPRING}
                    className="absolute inset-0 rounded-2xl bg-[#090D16] shadow-[0_6px_16px_-6px_rgba(9,13,22,0.45)]"
                  />
                )}
                <div className="relative z-10">
                  <Icon
                    size={18}
                    weight={active ? 'fill' : 'regular'}
                    className={active ? 'text-[#14B8A6]' : ''}
                  />
                  {tab.id === 'queue' && queuedCount > 0 && (
                    <span
                      className={`absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold tabular-mono flex items-center justify-center ${
                        active ? 'bg-[#14B8A6] text-[#090D16]' : 'bg-[#090D16] text-[#14B8A6]'
                      }`}
                    >
                      {queuedCount}
                    </span>
                  )}
                </div>
                <span className="relative z-10 leading-none mt-0.5">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}

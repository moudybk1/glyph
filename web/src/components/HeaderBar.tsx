import { useEffect, useState } from 'react';
import type { Address } from 'viem';
import {
  AirplaneTilt,
  ArrowRight,
  CellSignalFull,
  GearSix,
  PlugsConnected,
  QrCode,
  Receipt,
  Stack,
  Storefront,
} from '@phosphor-icons/react';
import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import type { ChainCacheRecord } from '../lib/pocketKey';
import { shortHex } from '../lib/format';
import { GlyphLockup } from './GlyphLogo';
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
  onOpenWalletModal: () => void;
  onOpenNetworkModal: () => void;
}

const TABS: Array<{ id: TabId; label: string; icon: typeof QrCode }> = [
  { id: 'pay', label: 'Pay', icon: QrCode },
  { id: 'pos', label: 'POS', icon: Storefront },
  { id: 'queue', label: 'Queue', icon: Stack },
  { id: 'receipts', label: 'Receipts', icon: Receipt },
];

/** Geometric 2-bar menu trigger that smoothly morphs into an X when open. */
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
  surfaceTone = 'dark',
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

  // Polarity-adaptive minimal floating header on the Landing Page
  if (viewMode === 'landing') {
    const onLight = surfaceTone === 'light';
    const onTeal = surfaceTone === 'green';
    const showBackdrop = landingScrolled || onLight;

    const headerBackdropClass = !showBackdrop
      ? 'bg-transparent border-b border-transparent'
      : onLight
        ? 'bg-white/94 backdrop-blur-md border-b border-[#E2E8F0]'
        : onTeal
          ? 'bg-[#14B8A6]/92 backdrop-blur-md border-b border-[#090D16]/10'
          : 'bg-[#090D16]/92 backdrop-blur-md border-b border-[#1E293B]';

    const logoPolarity: 'dark' | 'light' = onLight || onTeal ? 'light' : 'dark';

    return (
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${headerBackdropClass}`}
      >
        <div
          className={`max-w-[1320px] mx-auto px-5 sm:px-8 flex items-center justify-between gap-3 transition-[height] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            showBackdrop ? 'h-16' : 'h-[72px]'
          }`}
        >
          {/* Official GLYPH Polarity-Adaptive Lockup (Zero shadows / glows) */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            transition={TACTILE_SPRING}
            onClick={onGoLanding}
            aria-label="GLYPH Home"
            className="inline-flex items-center cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] rounded-lg"
          >
            <GlyphLockup polarity={logoPolarity} iconSize={32} />
          </motion.button>

          {/* Compact Machined Pill Cluster (uniform 36px height) */}
          <div className="flex items-center gap-2 shrink-0">
            <GlyphButton
              variant={onTeal ? 'white' : 'primary'}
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

            <GlyphButton
              variant={onLight ? 'obsidian' : 'dark-glass'}
              size="sm"
              className="h-9 !shadow-none"
              onClick={() => onGoApp('pos')}
            >
              <span>POS</span>
            </GlyphButton>

            <motion.button
              type="button"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.93 }}
              transition={TACTILE_SPRING}
              onClick={onOpenMenu}
              aria-label="Open navigation menu"
              className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer !shadow-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] ${
                onLight ? 'glyph-btn-obsidian' : 'glyph-btn-dark-glass'
              }`}
            >
              <MorphingMenuBars open={menuOpen} barColor="bg-white" />
            </motion.button>
          </div>
        </div>

        {/* Hairline Pulse Teal scroll progress indicator */}
        {showBackdrop && !reduceMotion && (
          <motion.div
            aria-hidden="true"
            style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
            className="h-[2px] w-full bg-[#14B8A6]"
          />
        )}
      </header>
    );
  }

  // Interactive Terminal App Header (Obsidian Vault #090D16 + Elevated Slate #111827 + Dead-Center 3-col grid)
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#1E293B] bg-[#090D16]/94 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 sm:gap-3">
          {/* Left Column: Official Dark Mode GLYPH Lockup */}
          <div className="flex items-center gap-2 lg:justify-self-start shrink-0">
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              transition={TACTILE_SPRING}
              onClick={onGoLanding}
              title="Back to GLYPH Landing Page"
              className="flex items-center gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] rounded-lg"
            >
              <GlyphLockup polarity="dark" iconSize={30} />
              {swReady && (
                <span
                  title="Service Worker cached: OFFLINE AIR-GAPPED READY"
                  className="hidden sm:inline-block w-1.5 h-1.5 rounded-full bg-[#10B981]"
                />
              )}
            </motion.button>
          </div>

          {/* Center Column: Optically Dead-Center 4-Tab Elevated Slate Capsule */}
          <nav
            aria-label="Primary terminal navigation"
            className="hidden md:flex lg:justify-self-center items-center gap-0.5 rounded-full bg-[#111827] border border-[#1E293B] p-1 h-10"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`relative h-8 inline-flex items-center gap-1.5 rounded-full px-2.5 lg:px-3.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] ${
                    active ? 'text-[#090D16] font-semibold' : 'text-[#CBD5E1] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="glyph-cash-tab-pill"
                      transition={TACTILE_SPRING}
                      className="absolute inset-0 rounded-full bg-[#14B8A6]"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    <Icon size={14} weight={active ? 'fill' : 'regular'} />
                    <span>{tab.label}</span>
                    {tab.id === 'queue' && queuedCount > 0 && (
                      <motion.span
                        key={queuedCount}
                        initial={{ scale: 0.75 }}
                        animate={{ scale: 1 }}
                        transition={TACTILE_SPRING}
                        className={`tabular-mono text-[10px] font-semibold px-1.5 py-0.2 rounded-full ${
                          active ? 'bg-[#090D16] text-[#14B8A6]' : 'bg-[#14B8A6] text-[#090D16]'
                        }`}
                      >
                        {queuedCount}
                      </motion.span>
                    )}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Right Column: Uniform-Height Slate Utility Controls + Single Pulse Teal Wallet CTA */}
          <div className="flex items-center lg:justify-self-end gap-1.5 shrink-0">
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
              className={`h-8 sm:h-9 px-2.5 sm:px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-[11px] font-medium tabular-mono transition-colors cursor-pointer whitespace-nowrap border focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] ${
                isOffline
                  ? 'bg-[#14B8A6] text-[#090D16] border-[#14B8A6] font-semibold'
                  : 'bg-[#111827] hover:bg-[#1E293B] text-[#CBD5E1] border-[#1E293B]'
              }`}
            >
              {isOffline ? (
                <>
                  <AirplaneTilt size={13} weight="fill" />
                  <span>OFFLINE</span>
                </>
              ) : (
                <>
                  <CellSignalFull size={13} className="text-[#10B981]" />
                  <span>ONLINE</span>
                </>
              )}
            </motion.button>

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
              className="group h-8 w-8 sm:h-9 sm:w-9 lg:w-auto lg:px-3 rounded-full bg-[#111827] hover:bg-[#1E293B] border border-[#1E293B] text-[#CBD5E1] hover:text-white inline-flex items-center justify-center gap-1.5 text-[11px] font-medium tabular-mono transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6]"
            >
              <GearSix
                size={14}
                weight="bold"
                className="text-[#14B8A6] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:rotate-90 shrink-0"
              />
              <span className="hidden lg:inline">
                {chainCache.networkKey === 'qday_aevum' ? 'QDay' : 'Anvil'}
              </span>
            </motion.button>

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
                className={`h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-full inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap border focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] ${
                  walletAddress
                    ? 'bg-[#10B981]/14 hover:bg-[#10B981]/22 border-[#10B981]/45 text-[#D1FAE5]'
                    : 'bg-[#14B8A6] hover:bg-[#0F766E] border-[#14B8A6] hover:border-[#0F766E] text-[#090D16] hover:text-white'
                }`}
              >
                <PlugsConnected
                  size={14}
                  weight="bold"
                  className={walletAddress ? 'text-[#10B981]' : ''}
                />
                {walletAddress ? (
                  <>
                    <span className="sm:hidden tabular-mono">
                      {shortHex(walletAddress, 3, 2)}
                    </span>
                    <span className="hidden sm:inline tabular-mono">
                      {shortHex(walletAddress, 4, 3)}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="hidden xl:inline">Connect Wallet</span>
                    <span className="xl:hidden">Wallet</span>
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
              className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-[#111827] hover:bg-[#1E293B] border border-[#1E293B] text-[#CBD5E1] flex items-center justify-center transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6]"
            >
              <MorphingMenuBars open={menuOpen} barColor="bg-[#CBD5E1]" />
            </motion.button>
          </div>
        </div>
      </header>

      {/* Mobile bottom navigation dock (Obsidian Vault + Pulse Teal active capsule) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#1E293B] bg-[#090D16]/96 backdrop-blur-md shadow-[0_-8px_24px_rgba(0,0,0,0.55)] px-2.5 pb-[env(safe-area-inset-bottom)]"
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
                  active ? 'text-[#090D16] font-semibold' : 'text-[#CBD5E1]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="glyph-mobile-dock-pill"
                    transition={TACTILE_SPRING}
                    className="absolute inset-0 rounded-2xl bg-[#14B8A6]"
                  />
                )}
                <div className="relative z-10">
                  <Icon size={18} weight={active ? 'fill' : 'regular'} />
                  {tab.id === 'queue' && queuedCount > 0 && (
                    <span
                      className={`absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold tabular-mono flex items-center justify-center ${
                        active ? 'bg-[#090D16] text-[#14B8A6]' : 'bg-[#14B8A6] text-[#090D16]'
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

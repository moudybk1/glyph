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
        ? 'bg-black/88 backdrop-blur-md border-b border-white/[0.08]'
        : onGreen
          ? 'bg-[#00E013]/90 backdrop-blur-md border-b border-black/[0.06]'
          : 'bg-white/92 backdrop-blur-md border-b border-black/[0.07]';

    return (
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${headerBackdropClass}`}
      >
        <div
          className={`max-w-[1400px] mx-auto px-5 sm:px-8 flex items-center justify-between transition-[height] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            showBackdrop ? 'h-16' : 'h-[72px]'
          }`}
        >
          {/* Polarity-adaptive Brand Tile */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            transition={TACTILE_SPRING}
            onClick={onGoLanding}
            aria-label="Glyph Home"
            className="inline-flex items-center gap-2.5 cursor-pointer group"
          >
            {onGreen ? (
              <span className="w-9 h-9 rounded-[10px] bg-black flex items-center justify-center">
                <QrCode size={20} weight="bold" className="text-[#00E013]" />
              </span>
            ) : (
              <img
                src={`${import.meta.env.BASE_URL}icons/icon.svg`}
                alt="Glyph"
                className="w-9 h-9 rounded-[10px]"
              />
            )}
            <span
              className={`text-sm font-semibold tracking-tight transition-colors duration-200 ${
                onDark ? 'text-white' : 'text-black'
              }`}
            >
              Glyph
            </span>
          </motion.button>

          {/* Compact Machined Cash-style Pill Cluster */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <GlyphButton
              variant={onGreen ? 'white' : 'primary'}
              size="sm"
              sheen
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
              variant={onDark ? 'dark-glass' : 'obsidian'}
              size="sm"
              onClick={() => onGoApp('pos')}
            >
              <span>POS</span>
            </GlyphButton>

            <motion.button
              type="button"
              whileHover={{ scale: 1.07, y: -1 }}
              whileTap={{ scale: 0.92 }}
              transition={TACTILE_SPRING}
              onClick={onOpenMenu}
              aria-label="Open navigation menu"
              className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                onDark ? 'glyph-btn-dark-glass' : 'glyph-btn-obsidian'
              }`}
            >
              <MorphingMenuBars open={menuOpen} barColor="bg-white" />
            </motion.button>
          </div>
        </div>

        {/* Hairline electric-green scroll progress indicator */}
        {showBackdrop && !reduceMotion && (
          <motion.div
            aria-hidden="true"
            style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
            className={`h-[2px] w-full ${onGreen ? 'bg-black/40' : 'bg-[#00E013]'}`}
          />
        )}
      </header>
    );
  }

  // Interactive Terminal App Header (crisp Cash-App white/black/green fintech shell)
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-black/[0.07] bg-white/92 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          {/* Brand -> returns to Landing */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            transition={TACTILE_SPRING}
            onClick={onGoLanding}
            title="Back to Glyph Landing Page"
            className="flex items-center gap-2.5 shrink-0 cursor-pointer group"
          >
            <img
              src={`${import.meta.env.BASE_URL}icons/icon.svg`}
              alt="Glyph"
              className="w-8 h-8 rounded-[9px]"
            />
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-semibold tracking-tight text-black">Glyph</span>
              {swReady && (
                <span
                  title="Service Worker active: PWA assets cached for Airplane Mode"
                  className="hidden xl:inline-flex items-center gap-1 text-[10px] tabular-mono text-black bg-[#00E013]/20 border border-[#00E013]/50 rounded-full px-2 py-0.5 font-medium"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00C811]" />
                  OFFLINE READY
                </span>
              )}
            </div>
          </motion.button>

          {/* Desktop 4-Tab Capsule Rail */}
          <nav
            aria-label="Primary terminal navigation"
            className="hidden md:flex items-center gap-1 rounded-full bg-[#F2F3F4] border border-black/[0.05] p-1"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-3 lg:px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00E013] ${
                    active ? 'text-white' : 'text-[#52525B] hover:text-black'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="glyph-cash-tab-pill"
                      transition={TACTILE_SPRING}
                      className="absolute inset-0 rounded-full bg-black"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    <Icon size={15} weight={active ? 'fill' : 'regular'} />
                    <span>{tab.label}</span>
                    {tab.id === 'queue' && queuedCount > 0 && (
                      <motion.span
                        key={queuedCount}
                        initial={{ scale: 0.75 }}
                        animate={{ scale: 1 }}
                        transition={TACTILE_SPRING}
                        className={`tabular-mono text-[10px] font-semibold px-1.5 py-0.2 rounded-full ${
                          active ? 'bg-[#00E013] text-black' : 'bg-black text-white'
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

          {/* Right Action Cluster */}
          <div className="flex items-center gap-1.5 shrink-0">
            <GlyphButton
              variant={isOffline ? 'primary' : 'surface'}
              size="xs"
              sheen={isOffline}
              onClick={onToggleAirGapLock}
              className="h-8 !px-2.5 sm:!px-3"
              title={
                !browserOnline
                  ? 'OS network is offline'
                  : airGapLocked
                    ? 'Click to disengage Air-Gap Lock'
                    : 'Click to engage Air-Gap Lock (blocks all RPC calls)'
              }
            >
              {isOffline ? (
                <>
                  <AirplaneTilt size={14} weight="fill" />
                  <span className="tabular-mono">OFFLINE</span>
                  <span className="hidden xl:inline border-l border-black/25 pl-1.5">
                    AIR-GAPPED READY
                  </span>
                </>
              ) : (
                <>
                  <CellSignalFull size={14} className="text-[#00B810]" />
                  <span className="tabular-mono">ONLINE</span>
                </>
              )}
            </GlyphButton>

            {!isOffline && (
              <GlyphButton
                variant={walletAddress ? 'surface' : 'primary'}
                size="xs"
                onClick={onOpenWalletModal}
                className="h-8 !px-2.5 sm:!px-3"
                title={
                  walletAddress
                    ? 'Manage connected Web3 wallet or fund Pocket Key'
                    : 'Connect any EVM Web3 wallet or fund Pocket Key via QR'
                }
              >
                <PlugsConnected
                  size={14}
                  weight="bold"
                  className={walletAddress ? 'text-[#00A30E]' : ''}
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
                    <span className="hidden lg:inline">Connect Wallet</span>
                    <span className="lg:hidden">Wallet</span>
                  </>
                )}
              </GlyphButton>
            )}

            <GlyphButton
              variant="obsidian"
              size="xs"
              onClick={onOpenNetworkModal}
              ariaLabel="Network and EIP-712 domain settings"
              title="Network & EIP-712 Domain Settings"
              className="tabular-mono h-8 w-8 !p-0 sm:w-auto sm:!px-3"
            >
              <GearSix
                size={14}
                weight="bold"
                className="text-[#00E013] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:rotate-90"
              />
              <span className="hidden xl:inline">
                {chainCache.networkKey === 'qday_aevum' ? 'QDay 44005' : 'Anvil 31337'}
              </span>
              <span className="hidden sm:inline xl:hidden">
                {chainCache.networkKey === 'qday_aevum' ? 'QDay' : 'Anvil'}
              </span>
            </GlyphButton>

            <motion.button
              type="button"
              whileHover={{ scale: 1.07, y: -1 }}
              whileTap={{ scale: 0.92 }}
              transition={TACTILE_SPRING}
              onClick={onOpenMenu}
              aria-label="Open navigation menu"
              className="w-8 h-8 rounded-full glyph-btn-surface text-black flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00E013]"
            >
              <MorphingMenuBars open={menuOpen} barColor="bg-black" />
            </motion.button>
          </div>
        </div>
      </header>

      {/* Mobile bottom Cash-App navigation dock */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-black/[0.08] bg-white/95 backdrop-blur-md shadow-[0_-8px_24px_rgba(0,0,0,0.06)] px-2.5 pb-[env(safe-area-inset-bottom)]"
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
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-2xl py-2 text-[11px] font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00E013] ${
                  active ? 'text-white font-semibold' : 'text-[#52525B]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="glyph-mobile-dock-pill"
                    transition={TACTILE_SPRING}
                    className="absolute inset-0 rounded-2xl bg-black shadow-[0_6px_16px_-6px_rgba(0,0,0,0.45)]"
                  />
                )}
                <div className="relative z-10">
                  <Icon
                    size={18}
                    weight={active ? 'fill' : 'regular'}
                    className={active ? 'text-[#00E013]' : ''}
                  />
                  {tab.id === 'queue' && queuedCount > 0 && (
                    <span
                      className={`absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold tabular-mono flex items-center justify-center ${
                        active ? 'bg-[#00E013] text-black' : 'bg-black text-[#00E013]'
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

import type { Address } from 'viem';
import {
  AirplaneTilt,
  CellSignalFull,
  GearSix,
  PlugsConnected,
  QrCode,
  Storefront,
  Stack,
  Receipt,
} from '@phosphor-icons/react';
import { motion } from 'motion/react';
import type { ChainCacheRecord } from '../lib/pocketKey';
import { shortHex } from '../lib/format';

export type TabId = 'pay' | 'pos' | 'queue' | 'receipts';

interface HeaderBarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  queuedCount: number;
  browserOnline: boolean;
  airGapLocked: boolean;
  swReady: boolean;
  onToggleAirGapLock: () => void;
  chainCache: ChainCacheRecord;
  walletAddress: Address | null;
  onConnectWallet: () => Promise<void>;
  onOpenNetworkModal: () => void;
}

const TABS: Array<{ id: TabId; label: string; icon: typeof QrCode }> = [
  { id: 'pay', label: 'Pay', icon: QrCode },
  { id: 'pos', label: 'POS', icon: Storefront },
  { id: 'queue', label: 'Queue', icon: Stack },
  { id: 'receipts', label: 'Receipts', icon: Receipt },
];

export function HeaderBar({
  activeTab,
  onSelectTab,
  queuedCount,
  browserOnline,
  airGapLocked,
  swReady,
  onToggleAirGapLock,
  chainCache,
  walletAddress,
  onConnectWallet,
  onOpenNetworkModal,
}: HeaderBarProps) {
  const isOffline = !browserOnline || airGapLocked;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#090A0C]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-3 shrink-0">
            <img
              src={`${import.meta.env.BASE_URL}icons/icon.svg`}
              alt="Glyph"
              className="w-8 h-8 rounded-lg border border-white/10"
            />
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-semibold tracking-tight text-[#F2F4F7]">GLYPH</span>
              <span className="hidden xl:inline text-[11px] tabular-mono text-[#6B7685] border border-white/[0.07] rounded px-1.5 py-0.5 bg-[#0D0F12]">
                EIP-3009
              </span>
              {swReady && (
                <span
                  title="Service Worker active: PWA assets cached for Airplane Mode"
                  className="hidden xl:inline-flex items-center gap-1 text-[10px] tabular-mono text-[#5EEAD4] border border-[#14b8a6]/30 rounded px-1.5 py-0.5 bg-[#0f766e]/15"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#14b8a6]" />
                  PWA CACHED
                </span>
              )}
            </div>
          </div>

          {/* Desktop 4-tab rail */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1 rounded-full bg-[#0D0F12] border border-white/[0.06] p-1"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`relative inline-flex items-center gap-2 rounded-full px-3 lg:px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'text-[#041B19]' : 'text-[#9AA4B2] hover:text-[#F2F4F7]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="glyph-desktop-tab-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#14b8a6]"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    <Icon size={15} weight={active ? 'fill' : 'regular'} />
                    <span>{tab.label}</span>
                    {tab.id === 'queue' && queuedCount > 0 && (
                      <span
                        className={`tabular-mono text-[10px] px-1.5 py-0.2 rounded-full ${
                          active
                            ? 'bg-[#041B19]/20 text-[#041B19]'
                            : 'bg-[#14b8a6]/15 text-[#14b8a6]'
                        }`}
                      >
                        {queuedCount}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Connectivity + Network */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleAirGapLock}
              title={
                !browserOnline
                  ? 'OS network is offline'
                  : airGapLocked
                    ? 'Click to disengage Air-Gap Lock'
                    : 'Click to engage Air-Gap Lock (blocks all RPC calls)'
              }
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium border transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap ${
                isOffline
                  ? 'bg-[#0f766e]/25 border-[#14b8a6]/60 text-[#5EEAD4]'
                  : 'bg-[#14181D] border-white/[0.08] text-[#CBD5E1] hover:border-white/20'
              }`}
            >
              {isOffline ? (
                <>
                  <AirplaneTilt size={14} weight="fill" className="text-[#14b8a6]" />
                  <span className="tabular-mono">OFFLINE</span>
                  <span className="hidden sm:inline text-[#99F6E4]/80 border-l border-[#14b8a6]/30 pl-2">
                    AIR-GAPPED READY
                  </span>
                </>
              ) : (
                <>
                  <CellSignalFull size={14} className="text-[#14b8a6]" />
                  <span className="tabular-mono">ONLINE</span>
                  <span className="hidden lg:inline text-[#6B7685] border-l border-white/10 pl-2">
                    LOCK AIR-GAP
                  </span>
                </>
              )}
            </button>

            {!walletAddress && !isOffline && (
              <button
                type="button"
                onClick={() => {
                  onConnectWallet().catch(() => onOpenNetworkModal());
                }}
                title="Connect Browser Wallet (MetaMask)"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0f766e]/25 hover:bg-[#0f766e]/40 border border-[#14b8a6]/45 px-2.5 lg:px-3 py-1.5 text-[11px] font-medium text-[#5EEAD4] transition-colors cursor-pointer whitespace-nowrap"
              >
                <PlugsConnected size={14} className="text-[#14b8a6]" />
                <span className="hidden lg:inline">Connect Wallet</span>
                <span className="hidden sm:inline lg:hidden">Connect</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenNetworkModal}
              title="Network & EIP-712 Domain Settings"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#14181D] hover:bg-[#1C2128] border border-white/[0.08] px-2.5 lg:px-3 py-1.5 text-[11px] tabular-mono text-[#CBD5E1] transition-colors cursor-pointer whitespace-nowrap"
            >
              <GearSix size={14} className="text-[#14b8a6]" />
              <span className="hidden xl:inline">
                {chainCache.networkKey === 'qday_aevum' ? 'QDay 44005' : 'Anvil 31337'}
              </span>
              <span className="hidden sm:inline xl:hidden">
                {chainCache.networkKey === 'qday_aevum' ? 'QDay' : 'Anvil'}
              </span>
              {walletAddress && (
                <span className="hidden md:inline text-[#6B7685] border-l border-white/10 pl-1.5">
                  {shortHex(walletAddress, 4, 3)}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile bottom hardware dock */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-white/[0.08] bg-[#0D0F12]/95 backdrop-blur-md px-2 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 gap-1 py-1.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-[#14b8a6] bg-[#14b8a6]/10' : 'text-[#8C96A5]'
                }`}
              >
                <div className="relative">
                  <Icon size={19} weight={active ? 'fill' : 'regular'} />
                  {tab.id === 'queue' && queuedCount > 0 && (
                    <span className="absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#14b8a6] text-[#041B19] text-[10px] font-bold tabular-mono flex items-center justify-center">
                      {queuedCount}
                    </span>
                  )}
                </div>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}

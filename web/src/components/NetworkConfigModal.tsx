import { useState, useEffect } from 'react';
import { getAddress, isAddress, type Address } from 'viem';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowsClockwise,
  CheckCircle,
  PlugsConnected,
  X,
} from '@phosphor-icons/react';
import { NETWORK_PRESETS, ZERO_ADDRESS, type NetworkProfile } from '../lib/networks';
import type { ChainCacheRecord } from '../lib/pocketKey';
import { shortHex, formatTimestamp } from '../lib/format';
import {
  AnimatedAlert,
  CASH_EASE,
  GlyphButton,
  HEAVY_SPRING,
  TACTILE_SPRING,
} from './MotionPrimitives';

interface NetworkConfigModalProps {
  open: boolean;
  networkKey: NetworkProfile['key'];
  chainCache: ChainCacheRecord;
  walletAddress: Address | null;
  airGapLocked: boolean;
  onSelectNetwork: (key: NetworkProfile['key']) => void;
  onSaveAddresses: (routerAddress: Address, tokenAddress: Address, rpcUrl: string) => Promise<void>;
  onSyncRpc: () => Promise<void>;
  onConnectWallet: () => Promise<void>;
  onClose: () => void;
}

export function NetworkConfigModal({
  open,
  networkKey,
  chainCache,
  walletAddress,
  airGapLocked,
  onSelectNetwork,
  onSaveAddresses,
  onSyncRpc,
  onConnectWallet,
  onClose,
}: NetworkConfigModalProps) {
  const reduceMotion = useReducedMotion();
  const [routerInput, setRouterInput] = useState<string>(chainCache.routerAddress);
  const [tokenInput, setTokenInput] = useState<string>(chainCache.tokenAddress);
  const [rpcInput, setRpcInput] = useState<string>(chainCache.rpcUrl);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    setRouterInput(chainCache.routerAddress);
    setTokenInput(chainCache.tokenAddress);
    setRpcInput(chainCache.rpcUrl);
    setStatusMsg('');
    setErrorMsg('');
  }, [chainCache, open]);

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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    const cleanRouter = routerInput.trim();
    const cleanToken = tokenInput.trim();
    const cleanRpc = rpcInput.trim();

    if (!cleanRpc || !/^https?:\/\/\S+$/i.test(cleanRpc)) {
      setErrorMsg('RPC endpoint must be a valid http:// or https:// URL.');
      return;
    }
    if (!isAddress(cleanRouter) || getAddress(cleanRouter) === ZERO_ADDRESS) {
      setErrorMsg('Invalid or zero GlyphRouter contract address.');
      return;
    }
    if (!isAddress(cleanToken) || getAddress(cleanToken) === ZERO_ADDRESS) {
      setErrorMsg('Invalid or zero tUSD8 token contract address.');
      return;
    }
    setBusy(true);
    try {
      await onSaveAddresses(getAddress(cleanRouter), getAddress(cleanToken), cleanRpc);
      setStatusMsg('Saved configuration to IndexedDB chain_cache.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save config');
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      await onSyncRpc();
      setStatusMsg('Synced live EIP-712 domain and decimals into IndexedDB.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'RPC sync failed');
    } finally {
      setBusy(false);
    }
  };

  const handleConnect = async () => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      await onConnectWallet();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Wallet connection failed');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: CASH_EASE }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Chain and EIP-712 domain cache configuration"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 12, scale: 0.97 }}
            transition={HEAVY_SPRING}
            className="w-full max-w-lg rounded-[28px] bg-[#111827] border border-[#1E293B] text-white max-h-[90dvh] overflow-y-auto shadow-[0_28px_72px_rgba(0,0,0,0.68)]"
          >
        <div className="p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-semibold tracking-tight text-white">
                Chain &amp; EIP-712 Domain Cache
              </h3>
              <p className="text-xs text-[#CBD5E1]/75 mt-0.5">
                Sync once while online so offline signing requires zero RPC lookups.
              </p>
            </div>
            <motion.button
              type="button"
              whileHover={{ scale: 1.08, rotate: 90 }}
              whileTap={{ scale: 0.92 }}
              transition={TACTILE_SPRING}
              onClick={onClose}
              aria-label="Close network modal"
              className="w-8 h-8 rounded-full glyph-btn-surface flex items-center justify-center text-[#CBD5E1] cursor-pointer shrink-0"
            >
              <X size={15} weight="bold" />
            </motion.button>
          </div>

          {/* Network preset switcher */}
          <div className="grid grid-cols-2 gap-2.5">
            {(Object.values(NETWORK_PRESETS) as NetworkProfile[]).map((preset) => {
              const active = preset.key === networkKey;
              return (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => onSelectNetwork(preset.key)}
                  className={`rounded-2xl px-4 py-3 text-left border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#14B8A6] border-[#14B8A6] text-[#090D16]'
                      : 'bg-[#090D16] border-[#1E293B] text-white hover:border-[#14B8A6]/45'
                  }`}
                >
                  <div className="text-xs font-semibold">{preset.name}</div>
                  <div
                    className={`text-[11px] tabular-mono mt-0.5 ${
                      active ? 'text-[#090D16]/75 font-medium' : 'text-[#64748B]'
                    }`}
                  >
                    Chain {preset.chainId} · {preset.nativeSymbol}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Cached EIP-712 domain readout */}
          <div className="rounded-2xl bg-[#090D16] border border-[#1E293B] p-4 flex flex-col gap-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-white">Cached EIP-712 Domain</span>
              <span className="tabular-mono text-[#10B981] font-medium">
                {chainCache.syncedAt > 0
                  ? `Synced ${formatTimestamp(Math.floor(chainCache.syncedAt / 1000))}`
                  : 'Pre-seeded Profile'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1 tabular-mono text-[11px]">
              <div>
                <span className="text-[#64748B]">name:</span>{' '}
                <span className="text-white font-medium">{chainCache.domain.name}</span>
              </div>
              <div>
                <span className="text-[#64748B]">version:</span>{' '}
                <span className="text-white font-medium">{chainCache.domain.version}</span>
              </div>
              <div>
                <span className="text-[#64748B]">decimals:</span>{' '}
                <span className="text-white font-medium">{chainCache.decimals}</span>
              </div>
              <div>
                <span className="text-[#64748B]">chainId:</span>{' '}
                <span className="text-white font-medium">{chainCache.domain.chainId}</span>
              </div>
            </div>
          </div>

          {/* Contract addresses form */}
          <form onSubmit={handleSave} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="cfg-rpc" className="text-xs font-medium text-[#CBD5E1]">
                RPC Endpoint
              </label>
              <input
                id="cfg-rpc"
                type="text"
                value={rpcInput}
                onChange={(e) => setRpcInput(e.target.value)}
                className="cash-input text-xs tabular-mono"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="cfg-token" className="text-xs font-medium text-[#CBD5E1]">
                tUSD8 Token Address (EIP-3009)
              </label>
              <input
                id="cfg-token"
                type="text"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                className="cash-input text-xs tabular-mono"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="cfg-router" className="text-xs font-medium text-[#CBD5E1]">
                GlyphRouter Contract Address
              </label>
              <input
                id="cfg-router"
                type="text"
                value={routerInput}
                onChange={(e) => setRouterInput(e.target.value)}
                className="cash-input text-xs tabular-mono"
              />
              <span className="text-[11px] text-[#64748B]">
                Live verified QDay Aevum router is pre-configured out of the box.
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <GlyphButton type="submit" variant="obsidian" size="md" disabled={busy}>
                <span>Save Config</span>
              </GlyphButton>

              <GlyphButton
                variant="surface"
                size="md"
                disabled={busy || airGapLocked}
                onClick={handleSync}
              >
                <ArrowsClockwise size={14} className={busy ? 'animate-spin' : ''} />
                <span>Sync tUSD8 Domain</span>
              </GlyphButton>

              <GlyphButton
                variant="primary"
                size="md"
                disabled={busy || airGapLocked}
                onClick={handleConnect}
              >
                <PlugsConnected size={14} weight="bold" />
                <span>{walletAddress ? shortHex(walletAddress) : 'Connect Wallet'}</span>
              </GlyphButton>
            </div>
          </form>

          <AnimatePresence>
            {statusMsg && (
              <AnimatedAlert key="net-status" tone="success">
                <div className="flex items-center gap-2 font-medium">
                  <CheckCircle size={15} weight="fill" className="text-[#10B981] shrink-0" />
                  <span>{statusMsg}</span>
                </div>
              </AnimatedAlert>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {errorMsg && (
              <AnimatedAlert key="net-error" tone="error">
                {errorMsg}
              </AnimatedAlert>
            )}
          </AnimatePresence>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

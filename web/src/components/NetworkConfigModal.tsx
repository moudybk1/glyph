import { useState, useEffect } from 'react';
import { getAddress, isAddress, type Address } from 'viem';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowsClockwise,
  CheckCircle,
  PlugsConnected,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { NETWORK_PRESETS, type NetworkProfile } from '../lib/networks';
import type { ChainCacheRecord } from '../lib/pocketKey';
import { shortHex, formatTimestamp } from '../lib/format';
import { CASH_EASE, HEAVY_SPRING } from './MotionPrimitives';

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
    if (!isAddress(routerInput)) {
      setErrorMsg('Invalid GlyphRouter contract address');
      return;
    }
    if (!isAddress(tokenInput)) {
      setErrorMsg('Invalid tUSD8 token contract address');
      return;
    }
    setBusy(true);
    try {
      await onSaveAddresses(getAddress(routerInput), getAddress(tokenInput), rpcInput.trim());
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
    setBusy(true);
    try {
      await onConnectWallet();
      setStatusMsg('Browser wallet connected.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Wallet connection failed');
    } finally {
      setBusy(false);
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
            className="w-full max-w-lg rounded-[28px] bg-white text-black max-h-[90dvh] overflow-y-auto shadow-[0_28px_72px_rgba(0,0,0,0.38)]"
          >
        <div className="p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-medium tracking-tight text-black">
                Chain &amp; EIP-712 Domain Cache
              </h3>
              <p className="text-xs text-[#52525B] mt-0.5">
                Sync once while online so offline signing requires zero RPC lookups.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close network modal"
              className="w-8 h-8 rounded-full bg-[#F2F3F4] hover:bg-[#E5E7EB] flex items-center justify-center text-black cursor-pointer"
            >
              <X size={15} weight="bold" />
            </button>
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
                      ? 'bg-black border-black text-white'
                      : 'bg-[#F5F6F7] border-black/[0.06] text-black hover:border-black/30'
                  }`}
                >
                  <div className="text-xs font-semibold">{preset.name}</div>
                  <div
                    className={`text-[11px] tabular-mono mt-0.5 ${
                      active ? 'text-[#00E013]' : 'text-[#52525B]'
                    }`}
                  >
                    Chain {preset.chainId} · {preset.nativeSymbol}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Cached EIP-712 domain readout */}
          <div className="rounded-2xl bg-[#F5F6F7] border border-black/[0.05] p-4 flex flex-col gap-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-black">Cached EIP-712 Domain</span>
              <span className="tabular-mono text-[#008A0C] font-medium">
                {chainCache.syncedAt > 0
                  ? `Synced ${formatTimestamp(Math.floor(chainCache.syncedAt / 1000))}`
                  : 'Pre-seeded Profile'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1 tabular-mono text-[11px]">
              <div>
                <span className="text-[#71717A]">name:</span>{' '}
                <span className="text-black font-medium">{chainCache.domain.name}</span>
              </div>
              <div>
                <span className="text-[#71717A]">version:</span>{' '}
                <span className="text-black font-medium">{chainCache.domain.version}</span>
              </div>
              <div>
                <span className="text-[#71717A]">decimals:</span>{' '}
                <span className="text-black font-medium">{chainCache.decimals}</span>
              </div>
              <div>
                <span className="text-[#71717A]">chainId:</span>{' '}
                <span className="text-black font-medium">{chainCache.domain.chainId}</span>
              </div>
            </div>
          </div>

          {/* Contract addresses form */}
          <form onSubmit={handleSave} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="cfg-rpc" className="text-xs font-medium text-black">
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
              <label htmlFor="cfg-token" className="text-xs font-medium text-black">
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
              <label htmlFor="cfg-router" className="text-xs font-medium text-black">
                GlyphRouter Contract Address
              </label>
              <input
                id="cfg-router"
                type="text"
                value={routerInput}
                onChange={(e) => setRouterInput(e.target.value)}
                className="cash-input text-xs tabular-mono"
              />
              <span className="text-[11px] text-[#71717A]">
                Live verified QDay Aevum router is pre-configured out of the box.
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="submit"
                disabled={busy}
                className="rounded-full bg-black hover:bg-[#1C1C1C] active:scale-[0.98] px-5 py-2.5 text-xs font-medium text-white transition-all cursor-pointer"
              >
                Save Config
              </button>

              <button
                type="button"
                disabled={busy || airGapLocked}
                onClick={handleSync}
                className="inline-flex items-center gap-1.5 rounded-full border border-black/20 hover:border-black disabled:opacity-40 px-4 py-2.5 text-xs font-medium text-black cursor-pointer"
              >
                <ArrowsClockwise size={14} />
                <span>Sync tUSD8 Domain</span>
              </button>

              <button
                type="button"
                disabled={busy || airGapLocked}
                onClick={handleConnect}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00E013] hover:bg-[#00C811] disabled:opacity-40 px-4 py-2.5 text-xs font-semibold text-black cursor-pointer"
              >
                <PlugsConnected size={14} weight="bold" />
                <span>{walletAddress ? shortHex(walletAddress) : 'Connect Wallet'}</span>
              </button>
            </div>
          </form>

          {statusMsg && (
            <div className="flex items-center gap-2 rounded-2xl bg-[#00E013]/15 border border-[#00E013]/40 px-3.5 py-2.5 text-xs text-black font-medium">
              <CheckCircle size={15} weight="fill" className="text-[#00A30E] shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-2xl bg-[#FEE2E2] border border-[#EF4444]/35 px-3.5 py-2.5 text-xs text-[#991B1B]">
              <WarningCircle size={15} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

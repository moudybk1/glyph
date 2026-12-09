import { useState, useEffect } from 'react';
import { getAddress, isAddress, type Address } from 'viem';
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

  if (!open) return null;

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090A0C]/85 backdrop-blur-md p-4">
      <div className="w-full max-w-lg hardware-bezel max-h-[90dvh] overflow-y-auto">
        <div className="hardware-core p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-[#F2F4F7]">
                Chain & EIP-712 Domain Cache
              </h3>
              <p className="text-xs text-[#8C96A5] mt-0.5">
                Sync once while online so offline signing requires zero RPC lookups.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close network modal"
              className="w-8 h-8 rounded-full bg-[#1C2128] hover:bg-[#262C36] border border-white/[0.08] flex items-center justify-center text-[#9AA4B2] hover:text-[#F2F4F7] cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>

          {/* Network preset switcher */}
          <div className="grid grid-cols-2 gap-2">
            {(Object.values(NETWORK_PRESETS) as NetworkProfile[]).map((preset) => {
              const active = preset.key === networkKey;
              return (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => onSelectNetwork(preset.key)}
                  className={`rounded-xl px-3.5 py-2.5 text-left border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#0f766e]/25 border-[#14b8a6]/60 text-[#F0FDFA]'
                      : 'bg-[#0D0F12] border-white/[0.06] text-[#9AA4B2] hover:text-[#F2F4F7]'
                  }`}
                >
                  <div className="text-xs font-semibold">{preset.name}</div>
                  <div className="text-[11px] tabular-mono text-[#8C96A5] mt-0.5">
                    Chain ID {preset.chainId} / {preset.nativeSymbol}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Cached EIP-712 domain readout */}
          <div className="rounded-xl bg-[#0D0F12] border border-white/[0.06] p-3.5 flex flex-col gap-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#8C96A5]">Cached EIP-712 Domain</span>
              <span className="tabular-mono text-[#14b8a6]">
                {chainCache.syncedAt > 0
                  ? `Synced ${formatTimestamp(Math.floor(chainCache.syncedAt / 1000))}`
                  : 'Pre-seeded Offline Profile'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1 tabular-mono text-[11px]">
              <div>
                <span className="text-[#6B7685]">name:</span>{' '}
                <span className="text-[#E8ECF2]">{chainCache.domain.name}</span>
              </div>
              <div>
                <span className="text-[#6B7685]">version:</span>{' '}
                <span className="text-[#E8ECF2]">{chainCache.domain.version}</span>
              </div>
              <div>
                <span className="text-[#6B7685]">decimals:</span>{' '}
                <span className="text-[#E8ECF2]">{chainCache.decimals}</span>
              </div>
              <div>
                <span className="text-[#6B7685]">chainId:</span>{' '}
                <span className="text-[#E8ECF2]">{chainCache.domain.chainId}</span>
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
                className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-xs tabular-mono text-[#F2F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14b8a6]/60"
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
                className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-xs tabular-mono text-[#F2F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14b8a6]/60"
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
                className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-xs tabular-mono text-[#F2F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14b8a6]/60"
              />
              <span className="text-[11px] text-[#6B7685]">
                Deploy via contracts/script/DeployGlyphRouter.s.sol and paste the deployed address here.
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="rounded-full bg-[#14b8a6] hover:bg-[#0d9488] active:scale-[0.98] px-4 py-2 text-xs font-semibold text-[#041B19] transition-all cursor-pointer"
              >
                Save Config
              </button>

              <button
                type="button"
                disabled={busy || airGapLocked}
                onClick={handleSync}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1C2128] hover:bg-[#232A33] disabled:opacity-40 border border-white/[0.08] px-4 py-2 text-xs font-medium text-[#E8ECF2] cursor-pointer"
              >
                <ArrowsClockwise size={14} />
                <span>Sync tUSD8 Domain</span>
              </button>

              <button
                type="button"
                disabled={busy || airGapLocked}
                onClick={handleConnect}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1C2128] hover:bg-[#232A33] disabled:opacity-40 border border-white/[0.08] px-4 py-2 text-xs font-medium text-[#E8ECF2] cursor-pointer"
              >
                <PlugsConnected size={14} />
                <span>{walletAddress ? shortHex(walletAddress) : 'Connect Wallet'}</span>
              </button>
            </div>
          </form>

          {statusMsg && (
            <div className="flex items-center gap-2 rounded-lg bg-[#0f766e]/20 border border-[#14b8a6]/35 px-3 py-2 text-xs text-[#99F6E4]">
              <CheckCircle size={15} className="shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-lg bg-[#7F1D1D]/25 border border-[#EF4444]/35 px-3 py-2 text-xs text-[#FCA5A5]">
              <WarningCircle size={15} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

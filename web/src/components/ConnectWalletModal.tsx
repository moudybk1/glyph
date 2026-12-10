import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { Address } from 'viem';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowUpRight,
  Check,
  Copy,
  DeviceMobile,
  PlugsConnected,
  QrCode,
  SignOut,
  Wallet,
  X,
} from '@phosphor-icons/react';
import {
  subscribeDiscoveredWallets,
  type DiscoveredWallet,
  type Eip1193Provider,
} from '../lib/settlement';
import type { ChainCacheRecord } from '../lib/pocketKey';
import { copyToClipboard, extractErrorMessage, shortHex } from '../lib/format';
import {
  AnimatedAlert,
  CASH_EASE,
  GlyphButton,
  HEAVY_SPRING,
  TACTILE_SPRING,
} from './MotionPrimitives';

interface ConnectWalletModalProps {
  open: boolean;
  onClose: () => void;
  chainCache: ChainCacheRecord;
  pocketAddress: Address;
  walletAddress: Address | null;
  walletLabel: string;
  isOffline: boolean;
  onSelectProvider: (provider: Eip1193Provider, label: string) => Promise<void>;
  onDisconnect: () => void;
}

const LIVE_DAPP_URL = 'https://moudybk1.github.io/glyph/';

function getCurrentDappHostPath(): string {
  if (typeof window === 'undefined') return 'moudybk1.github.io/glyph/';
  const isLocal =
    window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
  if (isLocal) return 'moudybk1.github.io/glyph/';
  return `${window.location.host}${window.location.pathname}`;
}

export function ConnectWalletModal({
  open,
  onClose,
  chainCache,
  pocketAddress,
  walletAddress,
  walletLabel,
  isOffline,
  onSelectProvider,
  onDisconnect,
}: ConnectWalletModalProps) {
  const reduceMotion = useReducedMotion();
  const [wallets, setWallets] = useState<DiscoveredWallet[]>([]);
  const [busyId, setBusyId] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [showDepositQr, setShowDepositQr] = useState(false);
  const [pocketQrUrl, setPocketQrUrl] = useState('');
  const [copiedKey, setCopiedKey] = useState<'pocket' | 'url' | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    const unsub = subscribeDiscoveredWallets((list) => setWallets(list));
    return unsub;
  }, [open]);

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

  useEffect(() => {
    if (!open || !showDepositQr) return;
    let active = true;
    QRCode.toDataURL(pocketAddress, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 240,
      color: { dark: '#000000', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setPocketQrUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [open, showDepositQr, pocketAddress]);

  const handleConnect = async (wallet: DiscoveredWallet) => {
    setErrorMsg('');
    setBusyId(wallet.id);
    try {
      await onSelectProvider(wallet.provider, wallet.name);
      onClose();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  const handleCopy = async (text: string, which: 'pocket' | 'url') => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(which);
      window.setTimeout(() => setCopiedKey(null), 1600);
    }
  };

  const dappHostPath = getCurrentDappHostPath();
  const fullDappUrl = `https://${dappHostPath}`;

  const mobileWalletLinks = [
    {
      name: 'OKX Wallet',
      href: `https://www.okx.com/download?deeplink=${encodeURIComponent(
        `okx://wallet/dapp/url?dappUrl=${encodeURIComponent(fullDappUrl)}`
      )}`,
    },
    {
      name: 'Trust Wallet',
      href: `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(fullDappUrl)}`,
    },
    {
      name: 'Coinbase Wallet',
      href: `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(fullDappUrl)}`,
    },
    {
      name: 'MetaMask',
      href: `https://metamask.app.link/dapp/${dappHostPath}`,
    },
  ];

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
          aria-label="Connect any EVM wallet or fund Pocket Key"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 12, scale: 0.97 }}
            transition={HEAVY_SPRING}
            className="w-full max-w-md rounded-[28px] bg-[#111827] border border-[#1E293B] text-white max-h-[90dvh] overflow-y-auto shadow-[0_28px_72px_rgba(0,0,0,0.68)]"
          >
            <div className="p-5 sm:p-6 flex flex-col gap-5">
              {/* Header */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-semibold tracking-tight text-white">
                    Connect Any EVM Wallet
                  </h3>
                  <p className="text-xs text-[#CBD5E1]/75 mt-0.5">
                    Works with Rabby, OKX, Trust, Coinbase, Phantom, Brave, MetaMask, or any
                    EIP-6963 wallet.
                  </p>
                </div>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.08, rotate: 90 }}
                  whileTap={{ scale: 0.92 }}
                  transition={TACTILE_SPRING}
                  onClick={onClose}
                  aria-label="Close wallet modal"
                  className="w-8 h-8 rounded-full glyph-btn-surface flex items-center justify-center text-[#CBD5E1] cursor-pointer shrink-0"
                >
                  <X size={15} weight="bold" />
                </motion.button>
              </div>

              {/* Active Connected Wallet Pill */}
              {walletAddress && (
                <div className="rounded-2xl bg-[#10B981]/14 border border-[#10B981]/40 p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#10B981]">
                      Connected via {walletLabel || 'Web3 Wallet'}
                    </div>
                    <div className="text-xs tabular-mono font-medium text-white truncate mt-0.5">
                      {shortHex(walletAddress, 8, 6)} · Chain {chainCache.chainId}
                    </div>
                  </div>
                  <GlyphButton
                    variant="surface"
                    size="xs"
                    onClick={() => {
                      onDisconnect();
                      onClose();
                    }}
                  >
                    <SignOut size={13} />
                    <span>Disconnect</span>
                  </GlyphButton>
                </div>
              )}

              {/* Detected EIP-6963 / Browser Wallets */}
              <div className="flex flex-col gap-2">
                <div className="text-xs font-medium text-[#CBD5E1]">
                  Detected in This Browser ({wallets.length})
                </div>

                {wallets.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {wallets.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        disabled={isOffline || busyId === w.id}
                        onClick={() => handleConnect(w)}
                        className="group w-full rounded-2xl glyph-btn-surface px-4 py-3 flex items-center justify-between gap-3 cursor-pointer disabled:opacity-45"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {w.icon ? (
                            <img
                              src={w.icon}
                              alt={w.name}
                              className="w-7 h-7 rounded-lg object-contain shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-lg bg-[#090D16] border border-[#1E293B] text-[#14B8A6] flex items-center justify-center shrink-0">
                              <PlugsConnected size={15} weight="bold" />
                            </div>
                          )}
                          <span className="text-xs font-semibold text-white truncate">
                            {w.name}
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-[#14B8A6] shrink-0">
                          {busyId === w.id ? 'Connecting...' : 'Connect'}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#090D16] border border-[#1E293B] p-4 flex flex-col gap-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-white">
                      <DeviceMobile size={16} weight="bold" className="text-[#14B8A6]" />
                      <span>No browser extension here? No problem.</span>
                    </div>
                    <p className="text-[11px] text-[#CBD5E1]/80 leading-relaxed">
                      <strong className="text-white">Paying offline?</strong> You don&apos;t need to
                      connect any wallet on this phone — just transfer {chainCache.symbol} from any
                      wallet app to your Pocket Key below, then turn on Airplane Mode.
                    </p>
                  </div>
                )}
              </div>

              {/* Universal Zero-Wallet-Required Option: Pocket Deposit QR */}
              <div className="rounded-2xl bg-[#090D16] border border-[#1E293B] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Wallet size={16} weight="bold" className="text-[#14B8A6] shrink-0" />
                    <span className="text-xs font-semibold text-white truncate">
                      Fund Pocket Key
                    </span>
                  </div>
                  <GlyphButton
                    variant={showDepositQr ? 'primary' : 'surface'}
                    size="xs"
                    className="shrink-0"
                    onClick={() => setShowDepositQr((v) => !v)}
                  >
                    <QrCode size={13} />
                    <span>{showDepositQr ? 'Hide QR' : 'Show QR'}</span>
                  </GlyphButton>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#111827] border border-[#1E293B] px-3 py-2">
                  <span className="text-[11px] tabular-mono text-[#CBD5E1] truncate">
                    {pocketAddress}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(pocketAddress, 'pocket')}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#14B8A6] hover:underline shrink-0 cursor-pointer"
                  >
                    {copiedKey === 'pocket' ? <Check size={13} weight="bold" /> : <Copy size={13} />}
                    <span>{copiedKey === 'pocket' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <AnimatePresence initial={false}>
                  {showDepositQr && (
                    <motion.div
                      initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                      transition={{ duration: 0.24, ease: CASH_EASE }}
                      className="overflow-hidden"
                    >
                      <div className="pt-1 flex flex-col items-center gap-2.5">
                        {/* Solid White Quiet Zone >= 16px (p-4) */}
                        <div className="bg-white p-4 rounded-2xl">
                          {pocketQrUrl ? (
                            <img
                              src={pocketQrUrl}
                              alt="Pocket Key Deposit Address QR"
                              width={168}
                              height={168}
                              className="w-[168px] h-[168px] block"
                              style={{ imageRendering: 'pixelated' }}
                            />
                          ) : (
                            <div className="w-[168px] h-[168px] bg-[#F8FAFC] rounded" />
                          )}
                        </div>
                        <span className="text-[11px] text-[#CBD5E1]/75 text-center leading-relaxed">
                          Scan from OKX, Trust, Coinbase, Rabby, MetaMask, or any EVM wallet on{' '}
                          <strong className="text-white">QDay Aevum (44005)</strong>. No gas (
                          {chainCache.networkKey === 'qday_aevum' ? 'tQDAY' : 'ETH'}) needed in
                          Pocket Key.
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Open Inside Any Mobile Wallet dApp Browser (for Mobile Merchant Settlement) */}
              <div className="border-t border-[#1E293B] pt-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#CBD5E1] truncate">
                    Open in Mobile Wallet Browser
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(LIVE_DAPP_URL, 'url')}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#14B8A6] hover:text-white cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    {copiedKey === 'url' ? <Check size={12} weight="bold" /> : <Copy size={12} />}
                    <span>{copiedKey === 'url' ? 'Copied URL' : 'Copy URL'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {mobileWalletLinks.map((item) => (
                    <a
                      key={item.name}
                      href={item.href}
                      target="_blank"
                      rel="noreferrer"
                      className="glyph-btn glyph-btn-surface px-3 py-2 text-[11px] justify-between"
                    >
                      <span>{item.name}</span>
                      <ArrowUpRight size={12} className="text-[#14B8A6]" />
                    </a>
                  ))}
                </div>
              </div>

              <AnimatePresence>
                {errorMsg && (
                  <AnimatedAlert key="wallet-err" tone="error">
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

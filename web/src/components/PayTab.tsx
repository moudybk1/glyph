import { lazy, Suspense, useEffect, useState } from 'react';
import { getAddress, isAddress, type Address, type Hex } from 'viem';
import {
  ArrowRight,
  ArrowsClockwise,
  ArrowUpRight,
  Check,
  Coins,
  Copy,
  Eye,
  EyeSlash,
  Key,
  PaperPlaneTilt,
  QrCode,
  ShieldCheck,
  UploadSimple,
  Wallet,
  WarningCircle,
} from '@phosphor-icons/react';
import { QrPlate } from './QrPlate';
import {
  decodeGlyphRequest,
  GLYPH_BYTE_LENGTH,
  type GlyphRequest,
} from '../lib/glyphCodec';
import { signOfflineGlyph, type SignOfflineResult } from '../lib/eip3009';
import type { ChainCacheRecord } from '../lib/pocketKey';
import {
  copyToClipboard,
  extractErrorMessage,
  formatCountdown,
  formatTokenAmount,
  shortHex,
  tryParseTokenAmount,
} from '../lib/format';
import { ANVIL_DEMO_MERCHANT_ADDRESS, ZERO_ADDRESS } from '../lib/networks';

const QrScannerModal = lazy(() => import('./QrScannerModal'));

const PRESET_TTLS = [900, 3600, 86400] as const;

interface PayTabProps {
  pocketAddress: Address;
  pocketPrivateKey: Hex;
  posMerchantAddress: Address | '';
  cachedBalance: bigint;
  offlineSpent: bigint;
  chainCache: ChainCacheRecord;
  isOffline: boolean;
  walletAddress: Address | null;
  pendingPosRequestUri: string | null;
  onRefreshBalance: () => Promise<void>;
  onConnectWallet: () => Promise<void>;
  onFaucetMint: () => Promise<string>;
  onTopUpPocket: (amountRaw: bigint) => Promise<string>;
  onWithdrawFromPocket: (amountRaw: bigint) => Promise<string>;
  onImportPocketKey: (pk: Hex) => void;
  onRotatePocketKey: () => void;
  onSignedGlyph: (res: SignOfflineResult) => Promise<void>;
  onPassToPos: (glyphString: string) => void;
  onOpenNetworkModal: () => void;
}

export function PayTab({
  pocketAddress,
  pocketPrivateKey,
  posMerchantAddress,
  cachedBalance,
  offlineSpent,
  chainCache,
  isOffline,
  walletAddress,
  pendingPosRequestUri,
  onRefreshBalance,
  onConnectWallet,
  onFaucetMint,
  onTopUpPocket,
  onWithdrawFromPocket,
  onImportPocketKey,
  onRotatePocketKey,
  onSignedGlyph,
  onPassToPos,
  onOpenNetworkModal,
}: PayTabProps) {
  const [merchantInput, setMerchantInput] = useState<string>(
    () =>
      posMerchantAddress ||
      (chainCache.networkKey === 'local_anvil' ? ANVIL_DEMO_MERCHANT_ADDRESS : '')
  );
  const [amountInput, setAmountInput] = useState<string>('10');
  const [maxFeeInput, setMaxFeeInput] = useState<string>('0.25');
  const [ttlSeconds, setTtlSeconds] = useState<number>(3600);
  const [memoInput, setMemoInput] = useState<string>('Coffee #42');

  const [requestUriInput, setRequestUriInput] = useState<string>('');
  const [scannerOpen, setScannerOpen] = useState(false);

  const [keyDrawerOpen, setKeyDrawerOpen] = useState(false);
  const [revealKey, setRevealKey] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [importKeyInput, setImportKeyInput] = useState('');
  const [topUpInput, setTopUpInput] = useState('25');
  const [withdrawInput, setWithdrawInput] = useState('10');

  const [signing, setSigning] = useState(false);
  const [txBusy, setTxBusy] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [signedResult, setSignedResult] = useState<SignOfflineResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [nowSec, setNowSec] = useState<number>(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Avoid keeping Anvil's public test merchant address when switching to QDay Aevum Testnet
  useEffect(() => {
    if (
      chainCache.networkKey === 'qday_aevum' &&
      merchantInput.toLowerCase() === ANVIL_DEMO_MERCHANT_ADDRESS.toLowerCase()
    ) {
      setMerchantInput(posMerchantAddress || '');
    } else if (chainCache.networkKey === 'local_anvil' && !merchantInput) {
      setMerchantInput(posMerchantAddress || ANVIL_DEMO_MERCHANT_ADDRESS);
    }
    setSignedResult(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chainCache.networkKey]);

  const availableBalance = cachedBalance > offlineSpent ? cachedBalance - offlineSpent : 0n;
  const routerMissing =
    !chainCache.routerAddress || getAddress(chainCache.routerAddress) === ZERO_ADDRESS;

  const parsedAmountPreview = tryParseTokenAmount(amountInput, chainCache.decimals);
  const exceedsLocalBalance =
    parsedAmountPreview !== null && parsedAmountPreview > availableBalance;
  const isAnvilMerchantOnQday =
    chainCache.networkKey === 'qday_aevum' &&
    merchantInput.trim().toLowerCase() === ANVIL_DEMO_MERCHANT_ADDRESS.toLowerCase();

  const applyParsedRequest = (req: GlyphRequest) => {
    setMerchantInput(req.merchant);
    setAmountInput(formatTokenAmount(req.amount, chainCache.decimals, chainCache.decimals));
    setMaxFeeInput(formatTokenAmount(req.maxRelayerFee, chainCache.decimals, chainCache.decimals));
    setTtlSeconds(req.ttlSeconds);
    setMemoInput(req.memo);
    setErrorMsg('');
    setStatusMsg('Loaded merchant payment request parameters.');
  };

  const handleLoadRequestUri = (rawUri: string) => {
    setErrorMsg('');
    try {
      const req = decodeGlyphRequest(rawUri, chainCache.decimals);
      setRequestUriInput(rawUri.trim());
      applyParsedRequest(req);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    }
  };

  const handleSignOffline = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');

    if (routerMissing) {
      setErrorMsg(
        'GlyphRouter address is not configured for this network. Open Network Setup first so the EIP-712 signature binds to a real router.'
      );
      return;
    }

    if (!isAddress(merchantInput.trim())) {
      setErrorMsg('Enter a valid 20-byte merchant EVM address.');
      return;
    }

    const amountRaw = tryParseTokenAmount(amountInput, chainCache.decimals);
    const maxFeeRaw = tryParseTokenAmount(maxFeeInput || '0', chainCache.decimals);
    if (!amountRaw || amountRaw <= 0n) {
      setErrorMsg('Payment amount must be greater than zero.');
      return;
    }
    if (maxFeeRaw === null || maxFeeRaw < 0n) {
      setErrorMsg('Invalid max relayer fee.');
      return;
    }
    if (maxFeeRaw >= amountRaw) {
      setErrorMsg('Max relayer fee must be less than the payment amount.');
      return;
    }

    setSigning(true);
    try {
      const res = await signOfflineGlyph({
        pocketPrivateKey,
        merchant: getAddress(merchantInput.trim()),
        amount: amountRaw,
        maxRelayerFee: maxFeeRaw,
        memo: memoInput.trim(),
        ttlSeconds,
        routerAddress: chainCache.routerAddress,
        domain: chainCache.domain,
      });
      await onSignedGlyph(res);
      setSignedResult(res);
      setStatusMsg(
        `Signed EIP-712 authorization in ${res.signingLatencyMs} ms with 0 RPC calls.`
      );
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setSigning(false);
    }
  };

  const handleTopUp = async () => {
    setErrorMsg('');
    setStatusMsg('');
    const amt = tryParseTokenAmount(topUpInput, chainCache.decimals);
    if (!amt || amt <= 0n) {
      setErrorMsg('Enter a valid top-up amount.');
      return;
    }
    setTxBusy(true);
    try {
      const txHash = await onTopUpPocket(amt);
      setStatusMsg(`Pocket Key funded. Tx: ${shortHex(txHash, 8, 6)}`);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setTxBusy(false);
    }
  };

  const handleWithdraw = async () => {
    setErrorMsg('');
    setStatusMsg('');
    const amt = tryParseTokenAmount(withdrawInput, chainCache.decimals);
    if (!amt || amt <= 0n) {
      setErrorMsg('Enter a valid withdraw amount.');
      return;
    }
    setTxBusy(true);
    try {
      const txHash = await onWithdrawFromPocket(amt);
      setStatusMsg(
        `Swept ${formatTokenAmount(amt, chainCache.decimals)} ${chainCache.symbol} to connected wallet (0 gas in Pocket Key). Tx: ${shortHex(txHash, 8, 6)}`
      );
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setTxBusy(false);
    }
  };

  const handleRefresh = async () => {
    setErrorMsg('');
    setTxBusy(true);
    try {
      await onRefreshBalance();
      setStatusMsg('Synced Pocket Key balance from chain.');
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setTxBusy(false);
    }
  };

  const handleDemoFaucet = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setTxBusy(true);
    try {
      const txHash = await onFaucetMint();
      setStatusMsg(`Minted 500 ${chainCache.symbol} + gas to Pocket Key. Tx: ${shortHex(txHash, 8, 6)}`);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setTxBusy(false);
    }
  };

  const handleCopyAddress = async () => {
    const ok = await copyToClipboard(pocketAddress);
    if (ok) {
      setCopiedAddr(true);
      window.setTimeout(() => setCopiedAddr(false), 1500);
    }
  };

  const handleConnectFromDrawer = async () => {
    setErrorMsg('');
    setTxBusy(true);
    try {
      await onConnectWallet();
      setStatusMsg('Connected browser wallet.');
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setTxBusy(false);
    }
  };

  const countdown = signedResult
    ? formatCountdown(signedResult.glyph.validBefore, nowSec)
    : null;
  const isCustomTtl = !(PRESET_TTLS as readonly number[]).includes(ttlSeconds);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 cols: Pocket Vault + Payment Composer */}
      <div className="lg:col-span-7 flex flex-col gap-5">
        {/* Pocket Key Vault */}
        <section className="hardware-bezel">
          <div className="hardware-core p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#0f766e]/20 border border-[#14b8a6]/35 flex items-center justify-center text-[#14b8a6]">
                  <Wallet size={18} />
                </div>
                <div>
                  <div className="text-xs font-medium uppercase tracking-wider text-[#9AA4B2]">
                    Air-Gapped Pocket Key
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyAddress}
                    className="inline-flex items-center gap-1.5 text-xs tabular-mono text-[#E8ECF2] hover:text-[#14b8a6] transition-colors cursor-pointer mt-0.5"
                  >
                    <span>{shortHex(pocketAddress, 8, 6)}</span>
                    {copiedAddr ? <Check size={13} className="text-[#14b8a6]" /> : <Copy size={13} />}
                  </button>
                </div>
              </div>

              <div className="text-right">
                <div className="text-xl sm:text-2xl font-semibold tabular-mono text-[#F2F4F7] tracking-tight">
                  {formatTokenAmount(availableBalance, chainCache.decimals)}{' '}
                  <span className="text-xs font-medium text-[#14b8a6]">{chainCache.symbol}</span>
                </div>
                <div className="text-[11px] tabular-mono text-[#6B7685]">
                  {offlineSpent > 0n
                    ? `${formatTokenAmount(offlineSpent, chainCache.decimals)} ${chainCache.symbol} committed offline`
                    : 'Local cached spendable balance'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/[0.06]">
              <button
                type="button"
                disabled={isOffline || txBusy}
                onClick={handleRefresh}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1C2128] hover:bg-[#232A33] disabled:opacity-40 border border-white/[0.08] px-3.5 py-1.5 text-xs font-medium text-[#E8ECF2] cursor-pointer"
              >
                <ArrowsClockwise size={14} />
                <span>Sync Balance</span>
              </button>

              {chainCache.networkKey === 'local_anvil' && (
                <button
                  type="button"
                  disabled={isOffline || txBusy}
                  onClick={handleDemoFaucet}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0f766e]/25 hover:bg-[#0f766e]/40 disabled:opacity-40 border border-[#14b8a6]/45 px-3.5 py-1.5 text-xs font-medium text-[#5EEAD4] cursor-pointer"
                >
                  <Coins size={14} />
                  <span>Faucet +500 {chainCache.symbol}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setKeyDrawerOpen((v) => !v);
                  setConfirmRotate(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1C2128] hover:bg-[#232A33] border border-white/[0.08] px-3.5 py-1.5 text-xs font-medium text-[#CBD5E1] cursor-pointer"
              >
                <Key size={14} />
                <span>{keyDrawerOpen ? 'Hide Key & Top-Up' : 'Top-Up, Withdraw & Key'}</span>
              </button>

              {routerMissing && (
                <button
                  type="button"
                  onClick={onOpenNetworkModal}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#78350F]/30 border border-[#F59E0B]/40 px-3 py-1.5 text-[11px] font-medium text-[#FCD34D] cursor-pointer"
                >
                  <WarningCircle size={14} />
                  <span>Set GlyphRouter Address</span>
                </button>
              )}
            </div>

            {keyDrawerOpen && (
              <div className="rounded-xl bg-[#0D0F12] border border-white/[0.06] p-4 flex flex-col gap-4">
                <div className="text-[11px] text-[#8C96A5] leading-relaxed">
                  Keep only small spending funds in the Pocket Key hot wallet (like cash in a
                  physical pocket). Both Top-Up and 0-Gas EIP-3009 Withdraw require no gas inside
                  the Pocket Key.
                </div>

                {/* Top Up */}
                <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                  <div className="flex-1 flex flex-col gap-1.5">
                    <label htmlFor="topup-amt" className="text-xs font-medium text-[#CBD5E1]">
                      Top Up Pocket Key from Connected Wallet ({chainCache.symbol})
                    </label>
                    <input
                      id="topup-amt"
                      type="text"
                      value={topUpInput}
                      onChange={(e) => setTopUpInput(e.target.value)}
                      className="w-full rounded-lg bg-[#14181D] border border-white/[0.08] px-3 py-2 text-xs tabular-mono text-[#F2F4F7]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isOffline || txBusy}
                    onClick={walletAddress ? handleTopUp : handleConnectFromDrawer}
                    className="rounded-full bg-[#0f766e] hover:bg-[#0d9488] disabled:opacity-40 px-4 py-2 text-xs font-semibold text-[#F0FDFA] cursor-pointer whitespace-nowrap"
                  >
                    {walletAddress ? 'Transfer to Pocket' : 'Connect Wallet'}
                  </button>
                </div>

                {/* 0-Gas Withdraw / Sweep back to Connected Wallet */}
                <div className="flex flex-col sm:flex-row sm:items-end gap-2 border-t border-white/[0.06] pt-3">
                  <div className="flex-1 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="withdraw-amt" className="text-xs font-medium text-[#CBD5E1]">
                        0-Gas Sweep Back to Connected Wallet ({chainCache.symbol})
                      </label>
                      {availableBalance > 0n && (
                        <button
                          type="button"
                          onClick={() =>
                            setWithdrawInput(
                              formatTokenAmount(
                                availableBalance,
                                chainCache.decimals,
                                chainCache.decimals
                              )
                            )
                          }
                          className="text-[11px] tabular-mono text-[#14b8a6] hover:underline cursor-pointer"
                        >
                          Max
                        </button>
                      )}
                    </div>
                    <input
                      id="withdraw-amt"
                      type="text"
                      value={withdrawInput}
                      onChange={(e) => setWithdrawInput(e.target.value)}
                      className="w-full rounded-lg bg-[#14181D] border border-white/[0.08] px-3 py-2 text-xs tabular-mono text-[#F2F4F7]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isOffline || txBusy}
                    onClick={walletAddress ? handleWithdraw : handleConnectFromDrawer}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1C2128] hover:bg-[#232A33] disabled:opacity-40 border border-white/[0.08] px-4 py-2 text-xs font-medium text-[#E8ECF2] cursor-pointer whitespace-nowrap"
                  >
                    <ArrowUpRight size={13} className="text-[#14b8a6]" />
                    <span>{walletAddress ? 'Withdraw to Wallet' : 'Connect Wallet'}</span>
                  </button>
                </div>

                {/* Key Management */}
                <div className="border-t border-white/[0.06] pt-3 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#CBD5E1]">
                      Local Signer Private Key
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setRevealKey((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#9AA4B2] hover:text-[#F2F4F7] cursor-pointer"
                      >
                        {revealKey ? <EyeSlash size={13} /> : <Eye size={13} />}
                        <span>{revealKey ? 'Mask' : 'Reveal'}</span>
                      </button>

                      {!confirmRotate ? (
                        <button
                          type="button"
                          onClick={() => setConfirmRotate(true)}
                          className="text-[11px] text-[#FCA5A5] hover:underline cursor-pointer"
                        >
                          Rotate Fresh Key
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onRotatePocketKey();
                              setConfirmRotate(false);
                              setRevealKey(false);
                              setSignedResult(null);
                              setStatusMsg('Generated fresh Air-Gapped Pocket Key.');
                            }}
                            className="rounded-full bg-[#7F1D1D]/70 hover:bg-[#991B1B] border border-[#EF4444]/50 px-2.5 py-0.5 text-[10px] font-semibold text-[#FECACA] cursor-pointer"
                          >
                            Confirm Overwrite
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRotate(false)}
                            className="text-[11px] text-[#9AA4B2] hover:text-[#F2F4F7] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {confirmRotate && (
                    <div className="rounded-lg bg-[#78350F]/30 border border-[#F59E0B]/40 px-3 py-2 text-[11px] text-[#FCD34D]">
                      Warning: Rotating permanently overwrites the stored Pocket Key in this
                      browser. Sweep remaining {chainCache.symbol} or back up the key first.
                    </div>
                  )}

                  <div className="rounded-lg bg-[#14181D] border border-white/[0.06] px-3 py-2 text-[11px] tabular-mono text-[#9AA4B2] break-all">
                    {revealKey
                      ? pocketPrivateKey
                      : '0x••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••'}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="password"
                      value={importKeyInput}
                      onChange={(e) => setImportKeyInput(e.target.value)}
                      placeholder="Import 0x... 32-byte private key"
                      aria-label="Import private key"
                      className="flex-1 rounded-lg bg-[#14181D] border border-white/[0.08] px-3 py-1.5 text-xs tabular-mono text-[#F2F4F7] placeholder:text-[#6B7685]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          onImportPocketKey(importKeyInput.trim() as Hex);
                          setImportKeyInput('');
                          setSignedResult(null);
                          setStatusMsg('Imported Pocket Key into local signer.');
                          setErrorMsg('');
                        } catch (err) {
                          setErrorMsg(extractErrorMessage(err));
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1C2128] hover:bg-[#232A33] border border-white/[0.08] px-3.5 py-1.5 text-xs font-medium text-[#E8ECF2] cursor-pointer"
                    >
                      <UploadSimple size={13} />
                      <span>Import Key</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Payment Authorization Composer */}
        <section className="hardware-bezel">
          <div className="hardware-core p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#F2F4F7]">
                  Offline Payment Authorization
                </h2>
                <p className="text-xs text-[#8C96A5] mt-0.5">
                  Binds merchant, fee cap, memo hash, and salt into one EIP-712 signature.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-2 rounded-full bg-[#1C2128] hover:bg-[#232A33] active:scale-[0.98] border border-white/[0.08] px-4 py-2 text-xs font-medium text-[#E8ECF2] cursor-pointer"
              >
                <QrCode size={15} className="text-[#14b8a6]" />
                <span>Scan Request QR</span>
              </button>
            </div>

            {routerMissing && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#78350F]/25 border border-[#F59E0B]/40 px-3.5 py-2.5 text-xs text-[#FCD34D]">
                <span>
                  GlyphRouter is not configured for {chainCache.networkKey === 'qday_aevum' ? 'QDay Aevum' : 'this network'}. Configure it before signing.
                </span>
                <button
                  type="button"
                  onClick={onOpenNetworkModal}
                  className="font-semibold underline cursor-pointer"
                >
                  Open Network Setup
                </button>
              </div>
            )}

            {pendingPosRequestUri && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0f766e]/15 border border-[#14b8a6]/35 px-3.5 py-2.5 text-xs">
                <span className="text-[#99F6E4]">
                  Active POS payment request ready on this device.
                </span>
                <button
                  type="button"
                  onClick={() => handleLoadRequestUri(pendingPosRequestUri)}
                  className="inline-flex items-center gap-1 font-semibold text-[#14b8a6] hover:underline cursor-pointer"
                >
                  <span>Load Request</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            )}

            {/* Quick URI Paste */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1 flex flex-col gap-1.5">
                <label htmlFor="pay-req-uri" className="text-xs font-medium text-[#CBD5E1]">
                  Merchant Request URI (glyphreq1:)
                </label>
                <input
                  id="pay-req-uri"
                  type="text"
                  value={requestUriInput}
                  onChange={(e) => setRequestUriInput(e.target.value)}
                  placeholder="glyphreq1:0x...:10000000:250000:3600:Coffee"
                  className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-xs tabular-mono text-[#F2F4F7] placeholder:text-[#4B5563] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14b8a6]/60"
                />
              </div>
              <button
                type="button"
                onClick={() => handleLoadRequestUri(requestUriInput)}
                disabled={!requestUriInput.trim()}
                className="sm:self-end rounded-full bg-[#1C2128] hover:bg-[#232A33] disabled:opacity-40 border border-white/[0.08] px-4 py-2 text-xs font-medium text-[#E8ECF2] cursor-pointer"
              >
                Parse URI
              </button>
            </div>

            <form
              onSubmit={handleSignOffline}
              className="flex flex-col gap-3.5 pt-2 border-t border-white/[0.06]"
            >
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="pay-merchant" className="text-xs font-medium text-[#CBD5E1]">
                    Merchant Address
                  </label>
                  {posMerchantAddress &&
                    merchantInput.toLowerCase() !== posMerchantAddress.toLowerCase() && (
                      <button
                        type="button"
                        onClick={() => setMerchantInput(posMerchantAddress)}
                        className="text-[11px] text-[#14b8a6] hover:underline cursor-pointer"
                      >
                        Use POS Address ({shortHex(posMerchantAddress, 5, 4)})
                      </button>
                    )}
                </div>
                <input
                  id="pay-merchant"
                  type="text"
                  value={merchantInput}
                  onChange={(e) => setMerchantInput(e.target.value)}
                  placeholder="0x... merchant recipient address"
                  className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-xs tabular-mono text-[#F2F4F7] placeholder:text-[#4B5563] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14b8a6]/60"
                />
                {isAnvilMerchantOnQday && (
                  <span className="text-[11px] text-[#FCD34D]">
                    Warning: This is Anvil&apos;s public test account #1. Replace it with your own
                    merchant address on QDay Aevum Testnet.
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pay-amount" className="text-xs font-medium text-[#CBD5E1]">
                    Amount ({chainCache.symbol})
                  </label>
                  <input
                    id="pay-amount"
                    type="text"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-sm font-semibold tabular-mono text-[#F2F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14b8a6]/60"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pay-maxfee" className="text-xs font-medium text-[#CBD5E1]">
                    Max Relayer Fee ({chainCache.symbol})
                  </label>
                  <input
                    id="pay-maxfee"
                    type="text"
                    value={maxFeeInput}
                    onChange={(e) => setMaxFeeInput(e.target.value)}
                    className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-sm tabular-mono text-[#F2F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14b8a6]/60"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pay-ttl" className="text-xs font-medium text-[#CBD5E1]">
                    Validity Window
                  </label>
                  <select
                    id="pay-ttl"
                    value={ttlSeconds}
                    onChange={(e) => setTtlSeconds(Number(e.target.value))}
                    className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-xs tabular-mono text-[#F2F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14b8a6]/60"
                  >
                    {isCustomTtl && (
                      <option value={ttlSeconds}>Custom ({ttlSeconds}s)</option>
                    )}
                    <option value={900}>15 Minutes (900s)</option>
                    <option value={3600}>1 Hour (3600s)</option>
                    <option value={86400}>24 Hours (86400s)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="pay-memo" className="text-xs font-medium text-[#CBD5E1]">
                  Payment Memo (hashed into Commitment Nonce)
                </label>
                <input
                  id="pay-memo"
                  type="text"
                  value={memoInput}
                  onChange={(e) => setMemoInput(e.target.value)}
                  className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-xs text-[#F2F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14b8a6]/60"
                />
              </div>

              {exceedsLocalBalance && (
                <div className="flex items-start gap-2 rounded-lg bg-[#78350F]/25 border border-[#F59E0B]/35 px-3 py-2 text-[11px] text-[#FCD34D]">
                  <WarningCircle size={14} className="shrink-0 mt-0.5" />
                  <span>
                    Amount exceeds locally cached Pocket Key balance (
                    {formatTokenAmount(availableBalance, chainCache.decimals)} {chainCache.symbol}
                    ). Offline signing is still allowed, but on-chain settlement will fail unless
                    the Pocket Key holds sufficient {chainCache.symbol}.
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={signing || routerMissing}
                className="mt-1 w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#14b8a6] hover:bg-[#2dd4bf] active:scale-[0.985] disabled:opacity-45 px-6 py-3 text-sm font-semibold text-[#041B19] transition-all duration-200 cursor-pointer"
              >
                <ShieldCheck size={18} weight="fill" />
                <span>{signing ? 'Signing in Local Memory...' : 'Sign Offline Glyph'}</span>
              </button>
            </form>

            {statusMsg && (
              <div className="rounded-lg bg-[#0f766e]/20 border border-[#14b8a6]/35 px-3 py-2 text-xs text-[#99F6E4] tabular-mono">
                {statusMsg}
              </div>
            )}

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-lg bg-[#7F1D1D]/25 border border-[#EF4444]/35 px-3 py-2 text-xs text-[#FCA5A5]">
                <WarningCircle size={15} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Right 5 cols: Optical QR Plate + Byte Inspector */}
      <div className="lg:col-span-5 flex flex-col gap-4">
        {signedResult ? (
          <QrPlate
            value={signedResult.glyphString}
            label="Signed Payment QR (glyph1:)"
            sublabel={`${signedResult.signingLatencyMs} ms / 0 RPC / TTL ${countdown?.label ?? ''}`}
            byteLength={GLYPH_BYTE_LENGTH}
            downloadName={`glyph-${signedResult.commitmentNonce.slice(2, 10)}.png`}
            showPacketInspector
            actionSlot={
              <button
                type="button"
                onClick={() => onPassToPos(signedResult.glyphString)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0f766e] hover:bg-[#0d9488] active:scale-[0.98] px-3.5 py-2 text-xs font-semibold text-[#F0FDFA] cursor-pointer"
              >
                <PaperPlaneTilt size={14} />
                <span>Verify in POS</span>
              </button>
            }
          />
        ) : (
          <div className="hardware-bezel">
            <div className="hardware-core p-6 sm:p-8 flex flex-col items-center text-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-[#0D0F12] border border-white/[0.08] flex items-center justify-center text-[#14b8a6]">
                <QrCode size={32} />
              </div>
              <div className="max-w-xs">
                <h3 className="text-sm font-semibold text-[#F2F4F7]">
                  Optical 186-Byte Output Standby
                </h3>
                <p className="text-xs text-[#8C96A5] mt-1.5 leading-relaxed">
                  Sign a payment on the left to generate a compact 255-character glyph1: QR code
                  ready for camera scanning in Airplane Mode.
                </p>
              </div>
              <div className="w-full grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.06] text-[11px] tabular-mono text-[#6B7685]">
                <div>186 B binary</div>
                <div>EC Level M</div>
                <div>0 RPC calls</div>
              </div>
            </div>
          </div>
        )}
      </div>

      {scannerOpen && (
        <Suspense fallback={null}>
          <QrScannerModal
            open={scannerOpen}
            title="Scan Merchant Request QR"
            hint="Point camera at a glyphreq1: request code or upload an image."
            onScan={handleLoadRequestUri}
            onClose={() => setScannerOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

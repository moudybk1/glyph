import { lazy, Suspense, useEffect, useState } from 'react';
import { getAddress, isAddress, type Address, type Hex } from 'viem';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CASH_EASE } from './MotionPrimitives';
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
  const reduceMotion = useReducedMotion();
  const [merchantInput, setMerchantInput] = useState<string>(
    () =>
      posMerchantAddress ||
      (chainCache.networkKey === 'local_anvil' ? ANVIL_DEMO_MERCHANT_ADDRESS : '')
  );
  const [amountInput, setAmountInput] = useState<string>('');
  const [maxFeeInput, setMaxFeeInput] = useState<string>('0');
  const [ttlSeconds, setTtlSeconds] = useState<number>(3600);
  const [memoInput, setMemoInput] = useState<string>('');

  const [requestUriInput, setRequestUriInput] = useState<string>('');
  const [scannerOpen, setScannerOpen] = useState(false);

  const [keyDrawerOpen, setKeyDrawerOpen] = useState(false);
  const [revealKey, setRevealKey] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [importKeyInput, setImportKeyInput] = useState('');
  const [topUpInput, setTopUpInput] = useState('');
  const [withdrawInput, setWithdrawInput] = useState('');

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

  // Auto-populate empty merchant address once POS merchant or connected wallet sets it
  useEffect(() => {
    if (!merchantInput && posMerchantAddress) {
      setMerchantInput(posMerchantAddress);
    }
  }, [posMerchantAddress, merchantInput]);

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
      setStatusMsg(
        `Minted 500 ${chainCache.symbol} + gas to Pocket Key. Tx: ${shortHex(txHash, 8, 6)}`
      );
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
      {/* Left 7 cols: Cash-Style Money Hub + Payment Composer */}
      <div className="lg:col-span-7 flex flex-col gap-5">
        {/* Pocket Key Balance Hub (Cash App Money Card Aesthetic) */}
        <section className="cash-card p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#00E013] text-black flex items-center justify-center shrink-0">
                <Wallet size={21} weight="bold" />
              </div>
              <div>
                <div className="text-xs font-medium text-[#52525B]">Air-Gapped Pocket Key</div>
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="inline-flex items-center gap-1.5 text-xs tabular-mono font-medium text-black hover:text-[#00990D] transition-colors cursor-pointer mt-0.5"
                >
                  <span>{shortHex(pocketAddress, 8, 6)}</span>
                  {copiedAddr ? (
                    <Check size={13} weight="bold" className="text-[#00B810]" />
                  ) : (
                    <Copy size={13} className="text-black/45" />
                  )}
                </button>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <div className="text-3xl sm:text-4xl font-semibold tabular-sans tracking-tight text-black">
                {formatTokenAmount(availableBalance, chainCache.decimals)}{' '}
                <span className="text-sm font-medium text-[#52525B]">{chainCache.symbol}</span>
              </div>
              <div className="text-[11px] tabular-mono text-[#71717A] mt-0.5">
                {offlineSpent > 0n
                  ? `${formatTokenAmount(offlineSpent, chainCache.decimals)} ${chainCache.symbol} committed offline`
                  : 'Local cached spendable balance'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-black/[0.06]">
            <button
              type="button"
              disabled={isOffline || txBusy}
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F2F3F4] hover:bg-[#E7E9EB] disabled:opacity-40 px-4 py-2 text-xs font-medium text-black cursor-pointer transition-colors"
            >
              <ArrowsClockwise size={14} />
              <span>Sync Balance</span>
            </button>

            {chainCache.networkKey === 'local_anvil' && (
              <button
                type="button"
                disabled={isOffline || txBusy}
                onClick={handleDemoFaucet}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00E013] hover:bg-[#00C811] disabled:opacity-40 px-4 py-2 text-xs font-semibold text-black cursor-pointer transition-colors"
              >
                <Coins size={14} weight="bold" />
                <span>Faucet +500 {chainCache.symbol}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setKeyDrawerOpen((v) => !v);
                setConfirmRotate(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/15 hover:border-black px-4 py-2 text-xs font-medium text-black cursor-pointer transition-colors"
            >
              <Key size={14} />
              <span>{keyDrawerOpen ? 'Hide Key & Top-Up' : 'Top-Up, Sweep & Key'}</span>
            </button>

            {routerMissing && (
              <button
                type="button"
                onClick={onOpenNetworkModal}
                className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] border border-[#F59E0B]/40 px-3.5 py-1.5 text-[11px] font-medium text-[#92400E] cursor-pointer"
              >
                <WarningCircle size={14} />
                <span>Set GlyphRouter</span>
              </button>
            )}
          </div>

          <AnimatePresence initial={false}>
            {keyDrawerOpen && (
              <motion.div
                initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                transition={{ duration: 0.3, ease: CASH_EASE }}
                className="overflow-hidden"
              >
                <div className="rounded-2xl bg-[#F5F6F7] border border-black/[0.06] p-4 flex flex-col gap-4">
              <div className="text-[11px] text-[#52525B] leading-relaxed">
                Keep only small spending funds in the Pocket Key hot wallet. Both Top-Up and 0-Gas
                EIP-3009 Sweep require zero gas inside the Pocket Key.
              </div>

              {/* Top Up */}
              <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                <div className="flex-1 flex flex-col gap-1.5">
                  <label htmlFor="topup-amt" className="text-xs font-medium text-black">
                    Top Up Pocket Key ({chainCache.symbol})
                  </label>
                  <input
                    id="topup-amt"
                    type="text"
                    value={topUpInput}
                    onChange={(e) => setTopUpInput(e.target.value)}
                    placeholder="0.00"
                    className="cash-input bg-white text-xs tabular-mono"
                  />
                </div>
                <button
                  type="button"
                  disabled={isOffline || txBusy}
                  onClick={walletAddress ? handleTopUp : handleConnectFromDrawer}
                  className="rounded-full bg-[#00E013] hover:bg-[#00C811] disabled:opacity-40 px-5 py-2.5 text-xs font-semibold text-black cursor-pointer whitespace-nowrap"
                >
                  {walletAddress ? 'Transfer to Pocket' : 'Connect Wallet'}
                </button>
              </div>

              {/* 0-Gas Sweep Back */}
              <div className="flex flex-col sm:flex-row sm:items-end gap-2 border-t border-black/[0.07] pt-3.5">
                <div className="flex-1 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="withdraw-amt" className="text-xs font-medium text-black">
                      0-Gas Sweep Back to Wallet ({chainCache.symbol})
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
                        className="text-[11px] tabular-mono font-semibold text-[#008A0C] hover:underline cursor-pointer"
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
                    placeholder="0.00"
                    className="cash-input bg-white text-xs tabular-mono"
                  />
                </div>
                <button
                  type="button"
                  disabled={isOffline || txBusy}
                  onClick={walletAddress ? handleWithdraw : handleConnectFromDrawer}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-black hover:bg-[#1C1C1C] disabled:opacity-40 px-5 py-2.5 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                >
                  <ArrowUpRight size={13} className="text-[#00E013]" />
                  <span>{walletAddress ? 'Withdraw to Wallet' : 'Connect Wallet'}</span>
                </button>
              </div>

              {/* Key Management */}
              <div className="border-t border-black/[0.07] pt-3.5 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-black">Local Signer Private Key</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setRevealKey((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] text-[#52525B] hover:text-black cursor-pointer"
                    >
                      {revealKey ? <EyeSlash size={13} /> : <Eye size={13} />}
                      <span>{revealKey ? 'Mask' : 'Reveal'}</span>
                    </button>

                    {!confirmRotate ? (
                      <button
                        type="button"
                        onClick={() => setConfirmRotate(true)}
                        className="text-[11px] font-medium text-[#B91C1C] hover:underline cursor-pointer"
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
                          className="rounded-full bg-[#B91C1C] hover:bg-[#991B1B] px-2.5 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
                        >
                          Confirm Overwrite
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRotate(false)}
                          className="text-[11px] text-[#52525B] hover:text-black cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {confirmRotate && (
                  <div className="rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 px-3 py-2 text-[11px] text-[#92400E]">
                    Warning: Rotating permanently overwrites the stored Pocket Key in this browser.
                    Sweep remaining {chainCache.symbol} or back up the key first.
                  </div>
                )}

                <div className="rounded-xl bg-white border border-black/[0.07] px-3 py-2 text-[11px] tabular-mono text-[#52525B] break-all">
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
                    className="cash-input bg-white text-xs tabular-mono"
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
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-black/20 hover:border-black bg-white px-4 py-2 text-xs font-medium text-black cursor-pointer whitespace-nowrap"
                  >
                    <UploadSimple size={13} />
                    <span>Import Key</span>
                  </button>
                </div>
              </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Payment Authorization Composer */}
        <section className="cash-card p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium tracking-tight text-black">
                Offline payment authorization
              </h2>
              <p className="text-xs text-[#52525B] mt-0.5">
                Binds merchant, fee cap, memo hash, and salt into one EIP-712 signature.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-black hover:bg-[#1C1C1C] active:scale-[0.98] px-4 py-2 text-xs font-medium text-white cursor-pointer"
            >
              <QrCode size={15} className="text-[#00E013]" />
              <span>Scan Request QR</span>
            </button>
          </div>

          {routerMissing && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FEF3C7] border border-[#F59E0B]/40 px-4 py-3 text-xs text-[#92400E]">
              <span>
                GlyphRouter is not configured for{' '}
                {chainCache.networkKey === 'qday_aevum' ? 'QDay Aevum' : 'this network'}. Configure
                it before signing.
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
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#00E013]/15 border border-[#00E013]/45 px-4 py-2.5 text-xs text-black">
              <span className="font-medium">Active POS payment request ready on this device.</span>
              <button
                type="button"
                onClick={() => handleLoadRequestUri(pendingPosRequestUri)}
                className="inline-flex items-center gap-1 font-semibold text-[#007A0B] hover:underline cursor-pointer"
              >
                <span>Load Request</span>
                <ArrowRight size={13} />
              </button>
            </div>
          )}

          {/* Quick URI Paste */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex-1 flex flex-col gap-1.5">
              <label htmlFor="pay-req-uri" className="text-xs font-medium text-black">
                Merchant Request URI (glyphreq1:)
              </label>
              <input
                id="pay-req-uri"
                type="text"
                value={requestUriInput}
                onChange={(e) => setRequestUriInput(e.target.value)}
                placeholder="glyphreq1:0x..."
                className="cash-input text-xs tabular-mono"
              />
            </div>
            <button
              type="button"
              onClick={() => handleLoadRequestUri(requestUriInput)}
              disabled={!requestUriInput.trim()}
              className="sm:self-end rounded-full border border-black/15 hover:border-black disabled:opacity-40 px-4 py-2.5 text-xs font-medium text-black cursor-pointer"
            >
              Parse URI
            </button>
          </div>

          <form
            onSubmit={handleSignOffline}
            className="flex flex-col gap-3.5 pt-3 border-t border-black/[0.06]"
          >
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="pay-merchant" className="text-xs font-medium text-black">
                  Merchant Address
                </label>
                {posMerchantAddress &&
                  merchantInput.toLowerCase() !== posMerchantAddress.toLowerCase() && (
                    <button
                      type="button"
                      onClick={() => setMerchantInput(posMerchantAddress)}
                      className="text-[11px] font-medium text-[#008A0C] hover:underline cursor-pointer"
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
                className="cash-input text-xs tabular-mono"
              />
              {isAnvilMerchantOnQday && (
                <span className="text-[11px] text-[#92400E]">
                  Warning: This is Anvil&apos;s public test account #1. Replace it with your own
                  merchant address on QDay Aevum Testnet.
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pay-amount" className="text-xs font-medium text-black">
                  Amount ({chainCache.symbol})
                </label>
                <input
                  id="pay-amount"
                  type="text"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="0.00"
                  className="cash-input text-base font-semibold tabular-mono"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="pay-maxfee" className="text-xs font-medium text-black">
                  Max Relayer Fee ({chainCache.symbol})
                </label>
                <input
                  id="pay-maxfee"
                  type="text"
                  value={maxFeeInput}
                  onChange={(e) => setMaxFeeInput(e.target.value)}
                  placeholder="0"
                  className="cash-input text-sm tabular-mono"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="pay-ttl" className="text-xs font-medium text-black">
                  Validity Window
                </label>
                <select
                  id="pay-ttl"
                  value={ttlSeconds}
                  onChange={(e) => setTtlSeconds(Number(e.target.value))}
                  className="cash-input text-xs tabular-mono"
                >
                  {isCustomTtl && <option value={ttlSeconds}>Custom ({ttlSeconds}s)</option>}
                  <option value={900}>15 Minutes (900s)</option>
                  <option value={3600}>1 Hour (3600s)</option>
                  <option value={86400}>24 Hours (86400s)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="pay-memo" className="text-xs font-medium text-black">
                Payment Memo (hashed into Commitment Nonce)
              </label>
              <input
                id="pay-memo"
                type="text"
                value={memoInput}
                onChange={(e) => setMemoInput(e.target.value)}
                placeholder="Optional order or invoice reference"
                className="cash-input text-xs"
              />
            </div>

            {exceedsLocalBalance && (
              <div className="flex items-start gap-2 rounded-2xl bg-[#FEF3C7] border border-[#F59E0B]/40 px-3.5 py-2.5 text-[11px] text-[#92400E]">
                <WarningCircle size={15} className="shrink-0 mt-0.5" />
                <span>
                  Amount exceeds locally cached Pocket Key balance (
                  {formatTokenAmount(availableBalance, chainCache.decimals)} {chainCache.symbol}).
                  Offline signing is still allowed, but settlement requires sufficient{' '}
                  {chainCache.symbol}.
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={signing || routerMissing}
              className="mt-1 w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#00E013] hover:bg-[#00C811] active:scale-[0.985] disabled:opacity-45 px-6 py-3.5 text-sm font-semibold text-black transition-all cursor-pointer"
            >
              <ShieldCheck size={18} weight="fill" />
              <span>{signing ? 'Signing in Local Memory...' : 'Sign Offline Glyph'}</span>
            </button>
          </form>

          {statusMsg && (
            <div className="rounded-2xl bg-[#00E013]/15 border border-[#00E013]/45 px-3.5 py-2.5 text-xs text-black font-medium tabular-mono">
              {statusMsg}
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-2xl bg-[#FEE2E2] border border-[#EF4444]/35 px-3.5 py-2.5 text-xs text-[#991B1B]">
              <WarningCircle size={15} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </section>
      </div>

      {/* Right 5 cols: Pitch-Black Optical QR Plate + Byte Inspector */}
      <div className="lg:col-span-5 flex flex-col gap-4">
        {signedResult ? (
          <QrPlate
            value={signedResult.glyphString}
            label="Signed Payment QR (glyph1:)"
            sublabel={`${signedResult.signingLatencyMs} ms · 0 RPC · TTL ${countdown?.label ?? ''}`}
            byteLength={GLYPH_BYTE_LENGTH}
            downloadName={`glyph-${signedResult.commitmentNonce.slice(2, 10)}.png`}
            showPacketInspector
            actionSlot={
              <button
                type="button"
                onClick={() => onPassToPos(signedResult.glyphString)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00E013] hover:bg-[#00C811] active:scale-[0.98] px-4 py-2 text-xs font-semibold text-black cursor-pointer"
              >
                <PaperPlaneTilt size={14} weight="fill" />
                <span>Verify in POS</span>
              </button>
            }
          />
        ) : (
          <div className="cash-card-dark p-8 flex flex-col items-center text-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-[#00E013] text-black flex items-center justify-center">
              <QrCode size={32} weight="bold" />
            </div>
            <div className="max-w-xs">
              <h3 className="text-base font-medium text-white">Optical 186-byte output standby</h3>
              <p className="text-xs text-white/60 mt-1.5 leading-relaxed">
                Sign a payment on the left to generate a compact 255-character glyph1: QR code ready
                for camera scanning in Airplane Mode.
              </p>
            </div>
            <div className="w-full grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-[11px] tabular-mono text-white/55">
              <div>186 B binary</div>
              <div>EC Level M</div>
              <div>0 RPC calls</div>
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

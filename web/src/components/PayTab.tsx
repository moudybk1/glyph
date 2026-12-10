import { lazy, Suspense, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { getAddress, isAddress, type Address, type Hex } from 'viem';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowsClockwise,
  ArrowUpRight,
  CaretDown,
  CaretUp,
  Check,
  Coins,
  Copy,
  Eye,
  EyeSlash,
  Key,
  PaperPlaneTilt,
  QrCode,
  ShieldCheck,
  SlidersHorizontal,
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
import {
  AnimatedAlert,
  AppCard,
  CASH_EASE,
  GlyphButton,
  StandbyOpticalBay,
  TACTILE_SPRING,
} from './MotionPrimitives';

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
  onClearPendingPosRequest: () => void;
  onRefreshBalance: () => Promise<void>;
  onOpenWalletModal: () => void;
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
  onClearPendingPosRequest,
  onRefreshBalance,
  onOpenWalletModal,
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

  const [activePocketDrawer, setActivePocketDrawer] = useState<'none' | 'deposit' | 'key'>('none');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [depositQrUrl, setDepositQrUrl] = useState('');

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

  // Render scannable Pocket Key deposit QR whenever deposit drawer opens
  useEffect(() => {
    if (activePocketDrawer !== 'deposit') return;
    let active = true;
    QRCode.toDataURL(pocketAddress, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 220,
      color: { dark: '#090D16', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setDepositQrUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [activePocketDrawer, pocketAddress]);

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
    setStatusMsg('Loaded merchant invoice parameters — review and click Sign Offline Glyph.');
  };

  const handleLoadRequestUri = (rawUri: string) => {
    setErrorMsg('');
    try {
      const req = decodeGlyphRequest(rawUri, chainCache.decimals);
      setRequestUriInput(rawUri.trim());
      applyParsedRequest(req);
      if (pendingPosRequestUri && rawUri.trim() === pendingPosRequestUri.trim()) {
        onClearPendingPosRequest();
      }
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
        'GlyphRouter address is not configured for this network. Open Network Setup first.'
      );
      return;
    }

    const trimmedMerchant = merchantInput.trim();
    if (!isAddress(trimmedMerchant) || getAddress(trimmedMerchant) === ZERO_ADDRESS) {
      setErrorMsg('Enter a valid non-zero 20-byte merchant EVM address.');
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
      setTopUpInput('');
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
      setWithdrawInput('');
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

  const countdown = signedResult
    ? formatCountdown(signedResult.glyph.validBefore, nowSec)
    : null;
  const isCustomTtl = !(PRESET_TTLS as readonly number[]).includes(ttlSeconds);
  const ttlSummary =
    ttlSeconds === 900 ? '15m' : ttlSeconds === 3600 ? '1h' : ttlSeconds === 86400 ? '24h' : `${ttlSeconds}s`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 cols: Step 1 Pocket Hub + Step 2 Clean Payment Composer */}
      <div className="lg:col-span-7 flex flex-col gap-4 sm:gap-5">
        {/* Step 1: Pocket Key Balance Hub */}
        <AppCard index={0} className="p-4 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <motion.div
                whileHover={reduceMotion ? undefined : { rotate: -6, scale: 1.06 }}
                transition={TACTILE_SPRING}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#14B8A6] text-[#090D16] flex items-center justify-center shrink-0 shadow-[0_8px_20px_-6px_rgba(20,184,166,0.5)]"
              >
                <Wallet size={20} weight="bold" />
              </motion.div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-display text-xs font-semibold text-white">
                    Offline Spending Pocket
                  </span>
                  <span className="text-[10px] tabular-mono px-2 py-0.5 rounded-full bg-[#090D16] border border-[#1E293B] text-[#CBD5E1] whitespace-nowrap">
                    0 gas needed
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="inline-flex items-center gap-1.5 text-xs tabular-mono font-medium text-[#CBD5E1] hover:text-white transition-colors cursor-pointer mt-0.5"
                >
                  <span>{shortHex(pocketAddress, 7, 5)}</span>
                  {copiedAddr ? (
                    <Check size={13} weight="bold" className="text-[#10B981]" />
                  ) : (
                    <Copy size={13} className="text-[#64748B]" />
                  )}
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-[#090D16] border border-[#1E293B] px-4 py-3 flex items-baseline justify-between gap-3 sm:bg-transparent sm:border-0 sm:p-0 sm:block sm:text-right shrink-0">
              <div className="sm:hidden text-[11px] font-medium text-[#CBD5E1]">
                <div>Pocket Balance</div>
                <div className="text-[10px] tabular-mono text-[#64748B] mt-0.5">
                  {offlineSpent > 0n
                    ? `${formatTokenAmount(offlineSpent, chainCache.decimals)} committed`
                    : 'OFFLINE AIR-GAPPED READY'}
                </div>
              </div>
              <div className="text-right">
                <motion.div
                  key={availableBalance.toString()}
                  initial={reduceMotion ? false : { scale: 0.96, opacity: 0.7 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={TACTILE_SPRING}
                  className="font-display text-2xl sm:text-4xl font-semibold tabular-sans tracking-tight text-white"
                >
                  {formatTokenAmount(availableBalance, chainCache.decimals)}{' '}
                  <span className="text-xs sm:text-sm font-medium text-[#CBD5E1]">
                    {chainCache.symbol}
                  </span>
                </motion.div>
                <div className="hidden sm:block text-[11px] tabular-mono text-[#64748B] mt-0.5">
                  {offlineSpent > 0n
                    ? `${formatTokenAmount(offlineSpent, chainCache.decimals)} ${chainCache.symbol} committed offline`
                    : 'OFFLINE AIR-GAPPED READY'}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-3 border-t border-[#1E293B]">
            <GlyphButton
              variant={
                activePocketDrawer === 'deposit'
                  ? 'obsidian'
                  : availableBalance === 0n
                    ? 'primary'
                    : 'surface'
              }
              size="sm"
              className="col-span-2 w-full sm:w-auto"
              onClick={() =>
                setActivePocketDrawer((prev) => (prev === 'deposit' ? 'none' : 'deposit'))
              }
            >
              <ArrowDownLeft
                size={14}
                weight="bold"
                className={activePocketDrawer === 'deposit' ? 'text-[#14B8A6]' : ''}
              />
              <span>{activePocketDrawer === 'deposit' ? 'Hide Deposit' : 'Deposit / Receive QR'}</span>
            </GlyphButton>

            <GlyphButton
              variant="surface"
              size="sm"
              className="w-full sm:w-auto"
              disabled={isOffline || txBusy}
              onClick={handleRefresh}
            >
              <ArrowsClockwise size={14} className={txBusy ? 'animate-spin' : ''} />
              <span>Sync Balance</span>
            </GlyphButton>

            {chainCache.networkKey === 'local_anvil' && (
              <GlyphButton
                variant="primary"
                size="sm"
                className="col-span-2 w-full sm:w-auto"
                disabled={isOffline || txBusy}
                onClick={handleDemoFaucet}
              >
                <Coins size={14} weight="bold" />
                <span>Faucet +500 {chainCache.symbol}</span>
              </GlyphButton>
            )}

            <GlyphButton
              variant={activePocketDrawer === 'key' ? 'obsidian' : 'surface'}
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => {
                setActivePocketDrawer((prev) => (prev === 'key' ? 'none' : 'key'));
                setConfirmRotate(false);
              }}
            >
              <Key size={14} className={activePocketDrawer === 'key' ? 'text-[#14B8A6]' : ''} />
              <span>{activePocketDrawer === 'key' ? 'Hide Sweep & Key' : 'Sweep & Key'}</span>
            </GlyphButton>

            {routerMissing && (
              <button
                type="button"
                onClick={onOpenNetworkModal}
                className="col-span-2 sm:col-span-1 sm:ml-auto inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F59E0B]/14 border border-[#F59E0B]/40 px-3.5 py-2 text-[11px] font-medium text-[#FDE68A] cursor-pointer"
              >
                <WarningCircle size={14} />
                <span>Set GlyphRouter</span>
              </button>
            )}
          </div>

          {/* Drawer A: Universal Deposit / Receive QR (Works with ANY wallet!) */}
          <AnimatePresence initial={false}>
            {activePocketDrawer === 'deposit' && (
              <motion.div
                initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                transition={{ duration: 0.28, ease: CASH_EASE }}
                className="overflow-hidden"
              >
                <div className="rounded-2xl bg-[#090D16] border border-[#1E293B] p-4 flex flex-col gap-4">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-5 flex justify-center">
                      <div className="bg-white p-4 rounded-2xl border border-[#CBD5E1]/20 shadow-sm">
                        {depositQrUrl ? (
                          <img
                            src={depositQrUrl}
                            alt="Pocket Key Deposit Address QR"
                            width={148}
                            height={148}
                            className="w-[148px] h-[148px] block"
                            style={{ imageRendering: 'pixelated' }}
                          />
                        ) : (
                          <div className="w-[148px] h-[148px] bg-[#F1F5F9] rounded" />
                        )}
                      </div>
                    </div>

                    <div className="sm:col-span-7 flex flex-col gap-2.5">
                      <div className="font-display text-xs font-semibold text-white">
                        Send {chainCache.symbol} from any EVM wallet
                      </div>
                      <p className="text-[11px] text-[#CBD5E1] leading-relaxed">
                        Scan this QR from OKX, Trust, Coinbase, Rabby, MetaMask, or another device on{' '}
                        <strong className="text-white">
                          {chainCache.networkKey === 'qday_aevum'
                            ? 'QDay Aevum (44005)'
                            : `Chain ${chainCache.chainId}`}
                        </strong>
                        . Keep only small spending cash here — no native gas needed!
                      </p>
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-[#111827] border border-[#1E293B] px-3 py-2">
                        <span className="text-[11px] tabular-mono text-white truncate">
                          {pocketAddress}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyAddress}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#14B8A6] hover:text-white hover:underline shrink-0 cursor-pointer transition-colors"
                        >
                          {copiedAddr ? <Check size={12} weight="bold" className="text-[#10B981]" /> : <Copy size={12} />}
                          <span>{copiedAddr ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Direct Transfer from Connected Browser Wallet */}
                  <div className="flex flex-col sm:flex-row sm:items-end gap-2 border-t border-[#1E293B] pt-3.5">
                    <div className="flex-1 flex flex-col gap-1.5">
                      <label htmlFor="topup-amt" className="text-xs font-medium text-white">
                        Or Quick Top-Up from Connected Wallet ({chainCache.symbol})
                      </label>
                      <input
                        id="topup-amt"
                        type="text"
                        value={topUpInput}
                        onChange={(e) => setTopUpInput(e.target.value)}
                        placeholder="0.00"
                        className="cash-input !bg-[#111827] text-xs tabular-mono"
                      />
                    </div>
                    <GlyphButton
                      variant="primary"
                      size="md"
                      disabled={isOffline || txBusy}
                      onClick={walletAddress ? handleTopUp : onOpenWalletModal}
                    >
                      <span>{walletAddress ? 'Transfer to Pocket' : 'Connect Any Wallet'}</span>
                    </GlyphButton>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Drawer B: 0-Gas Sweep Back & Pocket Key Backup/Import/Rotate */}
          <AnimatePresence initial={false}>
            {activePocketDrawer === 'key' && (
              <motion.div
                initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                transition={{ duration: 0.28, ease: CASH_EASE }}
                className="overflow-hidden"
              >
                <div className="rounded-2xl bg-[#090D16] border border-[#1E293B] p-4 flex flex-col gap-4">
                  {/* 0-Gas Sweep Back */}
                  <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                    <div className="flex-1 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <label htmlFor="withdraw-amt" className="text-xs font-medium text-white">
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
                            className="text-[11px] tabular-mono font-semibold text-[#14B8A6] hover:text-white hover:underline cursor-pointer transition-colors"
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
                        className="cash-input !bg-[#111827] text-xs tabular-mono"
                      />
                    </div>
                    <GlyphButton
                      variant="obsidian"
                      size="md"
                      disabled={isOffline || txBusy}
                      onClick={walletAddress ? handleWithdraw : onOpenWalletModal}
                    >
                      <ArrowUpRight size={13} className="text-[#14B8A6]" />
                      <span>{walletAddress ? 'Withdraw to Wallet' : 'Connect Any Wallet'}</span>
                    </GlyphButton>
                  </div>

                  {/* Key Management */}
                  <div className="border-t border-[#1E293B] pt-3.5 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-white">Local Signer Private Key</span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setRevealKey((v) => !v)}
                          className="inline-flex items-center gap-1 text-[11px] text-[#CBD5E1] hover:text-white cursor-pointer transition-colors"
                        >
                          {revealKey ? <EyeSlash size={13} /> : <Eye size={13} />}
                          <span>{revealKey ? 'Mask' : 'Reveal'}</span>
                        </button>

                        {!confirmRotate ? (
                          <button
                            type="button"
                            onClick={() => setConfirmRotate(true)}
                            className="text-[11px] font-medium text-[#FCA5A5] hover:text-white hover:underline cursor-pointer transition-colors"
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
                              className="rounded-full bg-[#DC2626] hover:bg-[#B91C1C] px-2.5 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
                            >
                              Confirm Overwrite
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRotate(false)}
                              className="text-[11px] text-[#CBD5E1] hover:text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {confirmRotate && (
                      <div className="rounded-xl bg-[#F59E0B]/14 border border-[#F59E0B]/40 px-3 py-2 text-[11px] text-[#FDE68A]">
                        Warning: Rotating permanently overwrites the stored Pocket Key in this
                        browser. Sweep remaining {chainCache.symbol} or back up the key first.
                      </div>
                    )}

                    <div className="rounded-xl bg-[#111827] border border-[#1E293B] px-3 py-2 text-[11px] tabular-mono text-[#CBD5E1] break-all">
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
                        className="cash-input !bg-[#111827] text-xs tabular-mono"
                      />
                      <GlyphButton
                        variant="surface"
                        size="sm"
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
                      >
                        <UploadSimple size={13} />
                        <span>Import Key</span>
                      </GlyphButton>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </AppCard>

        {/* Step 2: Clean 3-Field Offline Payment Composer */}
        <AppCard index={1} className="p-4 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-semibold tracking-tight text-white">
                Send offline payment
              </h2>
              <p className="text-xs text-[#CBD5E1]/80 mt-0.5">
                Scan a merchant invoice QR or enter recipient &amp; amount to sign locally.
              </p>
            </div>
            <GlyphButton
              variant="obsidian"
              size="sm"
              className="w-full sm:w-auto shrink-0"
              onClick={() => setScannerOpen(true)}
            >
              <QrCode size={15} className="text-[#14B8A6]" />
              <span>Scan Invoice QR</span>
            </GlyphButton>
          </div>

          {routerMissing && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F59E0B]/14 border border-[#F59E0B]/40 px-4 py-3 text-xs text-[#FDE68A]">
              <span>
                GlyphRouter is not configured for{' '}
                {chainCache.networkKey === 'qday_aevum' ? 'QDay Aevum' : 'this network'}. Configure
                it before signing.
              </span>
              <button
                type="button"
                onClick={onOpenNetworkModal}
                className="font-semibold text-white underline cursor-pointer"
              >
                Open Network Setup
              </button>
            </div>
          )}

          {pendingPosRequestUri && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#14B8A6]/14 border border-[#14B8A6]/45 px-4 py-2.5 text-xs text-white">
              <span className="font-medium">Invoice QR from Merchant POS ready to pay.</span>
              <button
                type="button"
                onClick={() => handleLoadRequestUri(pendingPosRequestUri)}
                className="inline-flex items-center gap-1 font-semibold text-[#14B8A6] hover:text-white hover:underline cursor-pointer transition-colors"
              >
                <span>Fill Invoice Details</span>
                <ArrowRight size={13} />
              </button>
            </div>
          )}

          <form onSubmit={handleSignOffline} className="flex flex-col gap-3.5">
            {/* Core Field 1: Recipient / Merchant Address */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="pay-merchant" className="text-xs font-medium text-white">
                  Pay To (Merchant Address)
                </label>
                {posMerchantAddress &&
                  merchantInput.toLowerCase() !== posMerchantAddress.toLowerCase() && (
                    <button
                      type="button"
                      onClick={() => setMerchantInput(posMerchantAddress)}
                      className="text-[11px] font-medium text-[#14B8A6] hover:text-white hover:underline cursor-pointer transition-colors"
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
                placeholder="0x... recipient merchant address"
                className="cash-input text-xs tabular-mono"
              />
              {isAnvilMerchantOnQday && (
                <span className="text-[11px] text-[#FDE68A]">
                  Warning: This is Anvil&apos;s public test account #1. Replace it with your own
                  merchant address on QDay Aevum Testnet.
                </span>
              )}
            </div>

            {/* Core Field 2 & 3: Amount + Memo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between min-h-[20px]">
                  <label htmlFor="pay-amount" className="text-xs font-medium text-white">
                    Amount ({chainCache.symbol})
                  </label>
                  {availableBalance > 0n && (
                    <button
                      type="button"
                      onClick={() =>
                        setAmountInput(
                          formatTokenAmount(
                            availableBalance,
                            chainCache.decimals,
                            chainCache.decimals
                          )
                        )
                      }
                      className="text-[11px] tabular-mono font-semibold text-[#14B8A6] hover:text-white hover:underline cursor-pointer transition-colors"
                    >
                      Max
                    </button>
                  )}
                </div>
                <input
                  id="pay-amount"
                  type="text"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="0.00"
                  className="cash-input h-11 text-sm font-semibold tabular-mono"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between min-h-[20px]">
                  <label htmlFor="pay-memo" className="text-xs font-medium text-white">
                    Note / Memo <span className="text-[#64748B] font-normal">(optional)</span>
                  </label>
                </div>
                <input
                  id="pay-memo"
                  type="text"
                  value={memoInput}
                  onChange={(e) => setMemoInput(e.target.value)}
                  placeholder="Order or invoice reference"
                  className="cash-input h-11 text-sm"
                />
              </div>
            </div>

            {/* Collapsible Advanced Options (Max Fee, Expiry, Paste glyphreq1 URI) */}
            <div className="border-t border-[#1E293B] pt-2.5">
              <button
                type="button"
                onClick={() => setAdvancedOpen((v) => !v)}
                className="w-full flex items-center justify-between text-xs text-[#CBD5E1] hover:text-white transition-colors cursor-pointer py-1"
              >
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <SlidersHorizontal size={14} className="text-[#14B8A6]" />
                  <span>
                    Advanced &amp; Paste Invoice URI (Fee Cap: {maxFeeInput || '0'} · TTL:{' '}
                    {ttlSummary})
                  </span>
                </span>
                {advancedOpen ? <CaretUp size={14} /> : <CaretDown size={14} />}
              </button>

              <AnimatePresence initial={false}>
                {advancedOpen && (
                  <motion.div
                    initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                    transition={{ duration: 0.25, ease: CASH_EASE }}
                    className="overflow-hidden"
                  >
                    <div className="pt-3 flex flex-col gap-3">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="flex-1 flex flex-col gap-1.5">
                          <label htmlFor="pay-req-uri" className="text-xs font-medium text-white">
                            Paste Merchant Invoice URI (glyphreq1:)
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
                        <GlyphButton
                          variant="surface"
                          size="md"
                          onClick={() => handleLoadRequestUri(requestUriInput)}
                          disabled={!requestUriInput.trim()}
                          className="sm:self-end"
                        >
                          <span>Parse URI</span>
                        </GlyphButton>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="pay-maxfee" className="text-xs font-medium text-white">
                            Max Relayer Fee ({chainCache.symbol})
                          </label>
                          <input
                            id="pay-maxfee"
                            type="text"
                            value={maxFeeInput}
                            onChange={(e) => setMaxFeeInput(e.target.value)}
                            placeholder="0"
                            className="cash-input text-xs tabular-mono"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="pay-ttl" className="text-xs font-medium text-white">
                            Validity Window
                          </label>
                          <select
                            id="pay-ttl"
                            value={ttlSeconds}
                            onChange={(e) => setTtlSeconds(Number(e.target.value))}
                            className="cash-input text-xs tabular-mono"
                          >
                            {isCustomTtl && (
                              <option value={ttlSeconds} className="bg-[#090D16] text-white">
                                Custom ({ttlSeconds}s)
                              </option>
                            )}
                            <option value={900} className="bg-[#090D16] text-white">
                              15 Minutes (900s)
                            </option>
                            <option value={3600} className="bg-[#090D16] text-white">
                              1 Hour (3600s)
                            </option>
                            <option value={86400} className="bg-[#090D16] text-white">
                              24 Hours (86400s)
                            </option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {exceedsLocalBalance && (
              <div className="flex items-start gap-2 rounded-2xl bg-[#F59E0B]/14 border border-[#F59E0B]/40 px-3.5 py-2.5 text-[11px] text-[#FDE68A]">
                <WarningCircle size={15} className="shrink-0 mt-0.5" />
                <span>
                  Amount exceeds locally cached Pocket balance (
                  {formatTokenAmount(availableBalance, chainCache.decimals)} {chainCache.symbol}).
                  Offline signing still works, or click Deposit above to fund first.
                </span>
              </div>
            )}

            <GlyphButton
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              trailingArrow
              disabled={signing || routerMissing}
              className="mt-1"
            >
              <ShieldCheck size={18} weight="fill" />
              <span>{signing ? 'Signing in Local Memory...' : 'Sign Offline Glyph'}</span>
            </GlyphButton>
          </form>

          <AnimatePresence>
            {statusMsg && (
              <AnimatedAlert key="pay-status" tone="success">
                <span className="font-medium tabular-mono">{statusMsg}</span>
              </AnimatedAlert>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {errorMsg && (
              <AnimatedAlert key="pay-error" tone="error">
                {errorMsg}
              </AnimatedAlert>
            )}
          </AnimatePresence>
        </AppCard>
      </div>

      {/* Right 5 cols: Pitch-Black Optical QR Plate + Next Step CTA */}
      <div className="lg:col-span-5 lg:sticky lg:top-20 flex flex-col gap-4">
        {signedResult ? (
          <QrPlate
            value={signedResult.glyphString}
            label="Signed Payment QR (glyph1:)"
            sublabel={`${signedResult.signingLatencyMs} ms · 0 RPC · TTL ${countdown?.label ?? ''}`}
            byteLength={GLYPH_BYTE_LENGTH}
            downloadName={`glyph-${signedResult.commitmentNonce.slice(2, 10)}.png`}
            showPacketInspector
            actionSlot={
              <GlyphButton
                variant="primary"
                size="sm"
                trailingArrow
                onClick={() => onPassToPos(signedResult.glyphString)}
              >
                <PaperPlaneTilt size={14} weight="fill" />
                <span>Verify in POS</span>
              </GlyphButton>
            }
          />
        ) : (
          <StandbyOpticalBay />
        )}
      </div>

      {scannerOpen && (
        <Suspense fallback={null}>
          <QrScannerModal
            open={scannerOpen}
            title="Scan Merchant Invoice QR"
            hint="Point camera at a merchant's glyphreq1: invoice QR or upload an image."
            onScan={handleLoadRequestUri}
            onClose={() => setScannerOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

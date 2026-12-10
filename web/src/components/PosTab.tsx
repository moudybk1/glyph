import { lazy, Suspense, useEffect, useState } from 'react';
import { getAddress, isAddress, type Address } from 'viem';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AirplaneTilt,
  ArrowRight,
  ArrowsClockwise,
  Camera,
  CheckCircle,
  PaperPlaneTilt,
  PlugsConnected,
  QrCode,
  ShieldCheck,
  ShieldWarning,
  StackPlus,
  Storefront,
  WarningCircle,
} from '@phosphor-icons/react';
import { QrPlate } from './QrPlate';
import { encodeGlyphRequest } from '../lib/glyphCodec';
import {
  computeMemoHash,
  verifyGlyphOffline,
  type OfflineVerificationResult,
} from '../lib/eip3009';
import type { ChainCacheRecord } from '../lib/pocketKey';
import {
  checkGlyphOnChainPreflight,
  type OnChainPreflightResult,
} from '../lib/settlement';
import {
  extractErrorMessage,
  formatCountdown,
  formatTokenAmount,
  shortHex,
  tryParseTokenAmount,
} from '../lib/format';
import { ANVIL_DEMO_MERCHANT_ADDRESS, explorerTxUrl, ZERO_ADDRESS } from '../lib/networks';
import {
  AnimatedAlert,
  AppCard,
  CASH_EASE,
  GlyphButton,
  HEAVY_SPRING,
  StandbyVerificationBay,
  TACTILE_SPRING,
} from './MotionPrimitives';

const QrScannerModal = lazy(() => import('./QrScannerModal'));

interface PosTabProps {
  posMerchantAddress: Address | '';
  walletAddress: Address | null;
  onOpenWalletModal: () => void;
  onChangePosMerchant: (addr: Address | '') => void;
  chainCache: ChainCacheRecord;
  isOffline: boolean;
  existingNonces: Set<string>;
  incomingGlyphFromPay: string | null;
  onConsumeIncomingGlyph: () => void;
  onPublishRequestUri: (uri: string) => void;
  onOpenPayWithRequest: (uri: string) => void;
  onQueueForBatch: (
    verification: OfflineVerificationResult,
    rawGlyph: string,
    actualRelayerFee: bigint,
    memo: string
  ) => Promise<void>;
  onSettleNow: (
    verification: OfflineVerificationResult,
    rawGlyph: string,
    actualRelayerFee: bigint,
    memo: string
  ) => Promise<string>;
}

export function PosTab({
  posMerchantAddress,
  walletAddress,
  onOpenWalletModal,
  onChangePosMerchant,
  chainCache,
  isOffline,
  existingNonces,
  incomingGlyphFromPay,
  onConsumeIncomingGlyph,
  onPublishRequestUri,
  onOpenPayWithRequest,
  onQueueForBatch,
  onSettleNow,
}: PosTabProps) {
  const reduceMotion = useReducedMotion();
  const [posMode, setPosMode] = useState<'verify' | 'invoice'>('verify');

  const [merchantDraft, setMerchantDraft] = useState<string>(posMerchantAddress);
  const [reqAmountInput, setReqAmountInput] = useState<string>('');
  const [reqMaxFeeInput, setReqMaxFeeInput] = useState<string>('0');
  const [reqTtlInput, setReqTtlInput] = useState<string>('3600');
  const [reqMemoInput, setReqMemoInput] = useState<string>('');
  const [generatedReqUri, setGeneratedReqUri] = useState<string>('');

  const [rawGlyphInput, setRawGlyphInput] = useState<string>('');
  const [actualFeeInput, setActualFeeInput] = useState<string>('0');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [verification, setVerification] = useState<OfflineVerificationResult | null>(null);
  const [decodeError, setDecodeError] = useState<string>('');
  const [invoiceError, setInvoiceError] = useState<string>('');
  const [actionStatus, setActionStatus] = useState<{ text: string; txHash?: string } | null>(null);
  const [actionError, setActionError] = useState<string>('');
  const [settling, setSettling] = useState(false);
  const [nowSec, setNowSec] = useState<number>(() => Math.floor(Date.now() / 1000));
  const [preflight, setPreflight] = useState<OnChainPreflightResult | null>(null);
  const [preflightLoading, setPreflightLoading] = useState(false);
  const [preflightError, setPreflightError] = useState('');

  useEffect(() => {
    setMerchantDraft(posMerchantAddress);
  }, [posMerchantAddress]);

  useEffect(() => {
    setVerification(null);
    setPreflight(null);
    setPreflightLoading(false);
    setPreflightError('');
    setGeneratedReqUri('');
    setInvoiceError('');
    setActionStatus(null);
    setActionError('');
  }, [chainCache.networkKey]);

  useEffect(() => {
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  const runVerify = async (payload: string) => {
    setDecodeError('');
    setActionStatus(null);
    setActionError('');
    setPreflight(null);
    setPreflightError('');
    const trimmed = payload.trim();
    if (!trimmed) {
      setVerification(null);
      return;
    }

    const expectedMerchant =
      posMerchantAddress && isAddress(posMerchantAddress)
        ? getAddress(posMerchantAddress)
        : undefined;

    try {
      const res = await verifyGlyphOffline({
        glyphString: trimmed,
        expectedMerchant,
        requireMerchant: true,
        routerAddress: chainCache.routerAddress,
        domain: chainCache.domain,
        existingNonces,
      });
      setVerification(res);
      setRawGlyphInput(trimmed);
      setActualFeeInput('0');
      setPosMode('verify');
    } catch (err) {
      setVerification(null);
      setDecodeError(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    if (incomingGlyphFromPay) {
      setPosMode('verify');
      runVerify(incomingGlyphFromPay);
      onConsumeIncomingGlyph();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingGlyphFromPay]);

  const handleApplyMerchantAddress = (addr: Address) => {
    const checksum = getAddress(addr);
    setMerchantDraft(checksum);
    onChangePosMerchant(checksum);
  };

  const handleGenerateRequest = (e: React.FormEvent) => {
    e.preventDefault();
    setInvoiceError('');
    const trimmedMerchant = merchantDraft.trim();
    if (!isAddress(trimmedMerchant) || getAddress(trimmedMerchant) === ZERO_ADDRESS) {
      setInvoiceError('Set a valid non-zero Receiving Merchant Address in Step 1 first.');
      return;
    }
    const cleanMerchant = getAddress(trimmedMerchant);
    onChangePosMerchant(cleanMerchant);

    const amountRaw = tryParseTokenAmount(reqAmountInput, chainCache.decimals);
    const feeRaw = tryParseTokenAmount(reqMaxFeeInput || '0', chainCache.decimals);
    const ttlNum = Number(reqTtlInput);
    if (
      !amountRaw ||
      amountRaw <= 0n ||
      feeRaw === null ||
      !Number.isFinite(ttlNum) ||
      ttlNum <= 0
    ) {
      setInvoiceError('Enter a valid amount, fee ceiling, and TTL.');
      return;
    }
    if (feeRaw >= amountRaw) {
      setInvoiceError('Max relayer fee must be less than the payment amount.');
      return;
    }

    const uri = encodeGlyphRequest({
      merchant: cleanMerchant,
      amount: amountRaw,
      maxRelayerFee: feeRaw,
      ttlSeconds: ttlNum,
      memo: reqMemoInput,
    });
    setGeneratedReqUri(uri);
    onPublishRequestUri(uri);
  };

  const getValidatedActualFee = (): bigint | null => {
    if (!verification) return null;
    const fee = tryParseTokenAmount(actualFeeInput || '0', chainCache.decimals);
    if (fee === null || fee < 0n) {
      setActionError('Invalid actual relayer fee.');
      return null;
    }
    if (fee > verification.glyph.maxRelayerFee) {
      setActionError('Actual relayer fee cannot exceed buyer maxRelayerFee.');
      return null;
    }
    if (fee >= verification.glyph.amount) {
      setActionError('Actual relayer fee must be less than payment amount.');
      return null;
    }
    return fee;
  };

  const resolveVerifiedMemo = (res: OfflineVerificationResult): string => {
    const candidate = reqMemoInput.trim();
    if (
      candidate &&
      computeMemoHash(candidate).toLowerCase() === res.glyph.memoHash.toLowerCase()
    ) {
      return candidate;
    }
    return '';
  };

  const merchantConfigured = Boolean(posMerchantAddress && isAddress(posMerchantAddress));
  const countdown = verification
    ? formatCountdown(verification.glyph.validBefore, nowSec)
    : null;
  const alreadyRecorded = verification
    ? existingNonces.has(verification.commitmentNonce.toLowerCase())
    : false;
  const liveTimeValid = Boolean(verification?.checks.timeValid && !countdown?.expired);
  const liveMerchantMatch = Boolean(
    verification &&
      merchantConfigured &&
      getAddress(verification.glyph.merchant) === getAddress(posMerchantAddress as Address)
  );
  const liveValid = Boolean(
    verification &&
      verification.checks.formatValid &&
      verification.checks.signatureValid &&
      liveMerchantMatch &&
      liveTimeValid &&
      verification.checks.nonceUnique
  );
  const canExecuteVerification = Boolean(liveValid && !alreadyRecorded);

  const liveFailureReasons: string[] = [];
  if (verification) {
    for (const r of verification.failureReasons) {
      if (
        liveMerchantMatch &&
        (r.startsWith('Merchant mismatch:') || r.startsWith('POS Receiving Merchant'))
      ) {
        continue;
      }
      liveFailureReasons.push(r);
    }
    if (
      !merchantConfigured &&
      !liveFailureReasons.some((r) => r.startsWith('POS Receiving Merchant'))
    ) {
      liveFailureReasons.push(
        'POS Receiving Merchant Address is not configured. Set your merchant address in Step 1 before accepting payments.'
      );
    } else if (
      merchantConfigured &&
      !liveMerchantMatch &&
      !liveFailureReasons.some((r) => r.startsWith('Merchant mismatch:'))
    ) {
      liveFailureReasons.push(
        `Merchant mismatch: glyph commits to ${verification.glyph.merchant}, expected ${getAddress(posMerchantAddress as Address)}.`
      );
    }
    if (countdown?.expired && verification.checks.timeValid) {
      liveFailureReasons.push('Authorization TTL has elapsed (validBefore <= current time).');
    }
  }

  const handleQueue = async () => {
    if (!verification || !canExecuteVerification) return;
    setActionError('');
    setActionStatus(null);
    const fee = getValidatedActualFee();
    if (fee === null) return;
    try {
      await onQueueForBatch(verification, rawGlyphInput, fee, resolveVerifiedMemo(verification));
      setActionStatus({
        text: 'Queued in IndexedDB glyph_queue for batched settlement.',
      });
    } catch (err) {
      setActionError(extractErrorMessage(err));
    }
  };

  const handleSettleNow = async () => {
    if (!verification || !canExecuteVerification) return;
    setActionError('');
    setActionStatus(null);
    const fee = getValidatedActualFee();
    if (fee === null) return;
    setSettling(true);
    try {
      const txHash = await onSettleNow(
        verification,
        rawGlyphInput,
        fee,
        resolveVerifiedMemo(verification)
      );
      setActionStatus({
        text: 'Settled atomically on-chain.',
        txHash,
      });
    } catch (err) {
      setActionError(extractErrorMessage(err));
    } finally {
      setSettling(false);
    }
  };

  const routerMissing =
    !chainCache.routerAddress || getAddress(chainCache.routerAddress) === ZERO_ADDRESS;

  // Hybrid Online Pre-Check: when POS is online & local EIP-712 verification passed,
  // verify buyer balance and on-chain nonce status before handing over goods.
  // Strictly skipped when offline / Air-Gap Locked (0 RPC).
  useEffect(() => {
    if (isOffline || !liveValid || routerMissing || !verification) {
      setPreflight(null);
      setPreflightLoading(false);
      setPreflightError('');
      return;
    }

    let active = true;
    setPreflight(null);
    setPreflightError('');
    setPreflightLoading(true);

    checkGlyphOnChainPreflight({
      cache: chainCache,
      from: verification.glyph.from,
      amount: verification.glyph.amount,
      commitmentNonce: verification.commitmentNonce,
      airGapLocked: false,
    })
      .then((res) => {
        if (!active) return;
        setPreflight(res);
      })
      .catch((err) => {
        if (!active) return;
        setPreflightError(extractErrorMessage(err));
      })
      .finally(() => {
        if (active) setPreflightLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    isOffline,
    liveValid,
    routerMissing,
    verification,
    chainCache.networkKey,
    chainCache.rpcUrl,
    chainCache.tokenAddress,
    chainCache.routerAddress,
  ]);

  const onChainBlocked = Boolean(
    preflight && (preflight.authorizationUsed || preflight.routerCancelled)
  );
  const feeRawPreview = tryParseTokenAmount(actualFeeInput || '0', chainCache.decimals) ?? 0n;
  const merchantNetPreview =
    verification && verification.glyph.amount > feeRawPreview
      ? verification.glyph.amount - feeRawPreview
      : 0n;
  const memoMatched = verification
    ? computeMemoHash(reqMemoInput.trim()).toLowerCase() ===
      verification.glyph.memoHash.toLowerCase()
    : false;
  const isAnvilMerchantOnQday =
    chainCache.networkKey === 'qday_aevum' &&
    merchantDraft.trim().toLowerCase() === ANVIL_DEMO_MERCHANT_ADDRESS.toLowerCase();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 cols: Step 1 Merchant Identity Lock + Step 2 Clean Mode Switcher */}
      <div className="lg:col-span-7 flex flex-col gap-4 sm:gap-5">
        {/* Step 1: Merchant Receiving Address Lock */}
        <AppCard index={0} className="p-4 sm:p-6 flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-xl bg-[#090D16] text-[#14B8A6] flex items-center justify-center shrink-0 mt-0.5">
                <Storefront size={18} weight="bold" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[#090D16] leading-snug">
                  Step 1 · Merchant Address
                </h2>
                <p className="text-[11px] text-[#52525B] mt-0.5 leading-snug">
                  Locks this POS so only QR payments addressed to you are accepted.
                </p>
              </div>
            </div>
            <span
              className={`tabular-mono text-[10px] sm:text-[11px] font-medium px-2.5 py-1 rounded-full border shrink-0 whitespace-nowrap ${
                merchantConfigured
                  ? 'bg-[#10B981]/14 border-[#10B981]/45 text-[#0F766E]'
                  : 'bg-[#FEF3C7] border-[#F59E0B]/40 text-[#92400E]'
              }`}
            >
              {merchantConfigured
                ? `POS: ${shortHex(posMerchantAddress as Address, 4, 3)}`
                : 'POS: Unset'}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="pos-merchant"
              type="text"
              value={merchantDraft}
              onChange={(e) => {
                const next = e.target.value;
                setMerchantDraft(next);
                const trimmed = next.trim();
                if (!trimmed) {
                  onChangePosMerchant('');
                } else if (isAddress(trimmed) && getAddress(trimmed) !== ZERO_ADDRESS) {
                  onChangePosMerchant(getAddress(trimmed));
                }
              }}
              placeholder="0x... merchant receiving address (required)"
              aria-label="Receiving Merchant Address"
              className="cash-input h-11 text-xs tabular-mono flex-1"
            />
            {walletAddress ? (
              <GlyphButton
                variant="surface"
                size="sm"
                className="h-11 w-full sm:w-auto shrink-0"
                onClick={() => handleApplyMerchantAddress(walletAddress)}
              >
                <span>Use Wallet ({shortHex(walletAddress, 4, 3)})</span>
              </GlyphButton>
            ) : (
              !isOffline && (
                <GlyphButton
                  variant="surface"
                  size="sm"
                  className="h-11 w-full sm:w-auto shrink-0"
                  onClick={onOpenWalletModal}
                >
                  <PlugsConnected size={14} />
                  <span>Connect Wallet</span>
                </GlyphButton>
              )
            )}
          </div>

          {!merchantConfigured && (
            <span className="text-[11px] text-[#92400E]">
              Enter your address (or connect any Web3 wallet) before scanning buyer QRs.
            </span>
          )}
          {isAnvilMerchantOnQday && (
            <span className="text-[11px] text-[#92400E]">
              Warning: Avoid using Anvil&apos;s public test account #1 on QDay Aevum Testnet.
            </span>
          )}
        </AppCard>

        {/* Step 2: Clean 2-Mode POS Counter (Scan & Verify OR Create Invoice) */}
        <AppCard index={1} className="p-4 sm:p-6 flex flex-col gap-4">
          {/* Spring Sliding Mode Switcher */}
          <div className="grid grid-cols-2 gap-1 rounded-full bg-[#F2F3F4] border border-black/[0.05] p-1">
            {(
              [
                { id: 'verify' as const, label: 'Scan & Verify', icon: Camera },
                { id: 'invoice' as const, label: 'Create Invoice', icon: QrCode },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = posMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPosMode(opt.id)}
                  className={`relative rounded-full py-2 px-2.5 sm:px-3 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer flex items-center justify-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] ${
                    active ? 'text-white' : 'text-[#52525B] hover:text-[#090D16]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="pos-counter-mode-pill"
                      transition={TACTILE_SPRING}
                      className="absolute inset-0 rounded-full bg-[#090D16]"
                    />
                  )}
                  <Icon size={14} weight={active ? 'fill' : 'regular'} className="relative z-10 shrink-0" />
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {posMode === 'verify' ? (
              <motion.div
                key="pos-mode-verify"
                initial={reduceMotion ? false : { opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, x: 10 }}
                transition={{ duration: 0.2, ease: CASH_EASE }}
                className="flex flex-col gap-3.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-medium text-black">
                      Accept &amp; verify buyer QR
                    </h3>
                    <p className="text-xs text-[#52525B] mt-0.5">
                      Verifies EIP-712 signature, merchant binding, TTL &amp; nonce locally with 0
                      RPC.
                    </p>
                  </div>
                  <GlyphButton
                    variant="primary"
                    size="sm"
                    className="w-full sm:w-auto shrink-0"
                    onClick={() => setScannerOpen(true)}
                  >
                    <Camera size={15} weight="fill" />
                    <span>Scan glyph1: QR</span>
                  </GlyphButton>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pos-glyph-paste" className="text-xs font-medium text-black">
                    Or Paste Incoming glyph1: Code
                  </label>
                  <textarea
                    id="pos-glyph-paste"
                    rows={3}
                    value={rawGlyphInput}
                    onChange={(e) => setRawGlyphInput(e.target.value)}
                    placeholder="glyph1:..."
                    className="cash-input text-xs tabular-mono"
                  />
                </div>

                <GlyphButton
                  variant="surface"
                  size="md"
                  fullWidth
                  onClick={() => runVerify(rawGlyphInput)}
                  disabled={!rawGlyphInput.trim()}
                >
                  <ShieldCheck size={15} className="text-[#0F766E]" />
                  <span>Run Local EIP-712 Verification (0 RPC)</span>
                </GlyphButton>

                <AnimatePresence>
                  {decodeError && (
                    <AnimatedAlert key="pos-decode-err" tone="error">
                      {decodeError}
                    </AnimatedAlert>
                  )}
                </AnimatePresence>
              </motion.div>
            ) : (
              <motion.div
                key="pos-mode-invoice"
                initial={reduceMotion ? false : { opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, x: -10 }}
                transition={{ duration: 0.2, ease: CASH_EASE }}
                className="flex flex-col gap-4"
              >
                <div>
                  <h3 className="text-base font-medium text-black">
                    Create merchant invoice QR (optional)
                  </h3>
                  <p className="text-xs text-[#52525B] mt-0.5">
                    Buyer scans this QR in their Pay tab so amount &amp; merchant auto-fill.
                  </p>
                </div>

                <form onSubmit={handleGenerateRequest} className="flex flex-col gap-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="pos-amt" className="text-xs font-medium text-black min-h-[20px] flex items-center">
                        Amount ({chainCache.symbol})
                      </label>
                      <input
                        id="pos-amt"
                        type="text"
                        value={reqAmountInput}
                        onChange={(e) => setReqAmountInput(e.target.value)}
                        placeholder="0.00"
                        className="cash-input h-11 text-sm tabular-mono font-semibold"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="pos-memo" className="text-xs font-medium text-black min-h-[20px] flex items-center gap-1">
                        <span>Memo</span>
                        <span className="text-[#71717A] font-normal">(optional)</span>
                      </label>
                      <input
                        id="pos-memo"
                        type="text"
                        value={reqMemoInput}
                        onChange={(e) => setReqMemoInput(e.target.value)}
                        placeholder="Order # or item"
                        className="cash-input h-11 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="pos-fee" className="text-xs font-medium text-black">
                        Max Relayer Fee
                      </label>
                      <input
                        id="pos-fee"
                        type="text"
                        value={reqMaxFeeInput}
                        onChange={(e) => setReqMaxFeeInput(e.target.value)}
                        placeholder="0"
                        className="cash-input h-11 text-xs tabular-mono"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="pos-ttl" className="text-xs font-medium text-black">
                        TTL (seconds)
                      </label>
                      <input
                        id="pos-ttl"
                        type="text"
                        value={reqTtlInput}
                        onChange={(e) => setReqTtlInput(e.target.value)}
                        className="cash-input h-11 text-xs tabular-mono"
                      />
                    </div>
                  </div>

                  <GlyphButton type="submit" variant="obsidian" size="md" fullWidth>
                    <QrCode size={15} className="text-[#14B8A6]" />
                    <span>Generate Invoice QR (glyphreq1:)</span>
                  </GlyphButton>
                </form>

                <AnimatePresence>
                  {invoiceError && (
                    <AnimatedAlert key="pos-invoice-err" tone="error">
                      {invoiceError}
                    </AnimatedAlert>
                  )}
                </AnimatePresence>

                {generatedReqUri && (
                  <div className="pt-1">
                    <QrPlate
                      value={generatedReqUri}
                      label="Merchant Invoice QR (glyphreq1:)"
                      sublabel="Buyer scans this in Pay Tab"
                      size={172}
                      downloadName="glyph-invoice-qr.png"
                      actionSlot={
                        <GlyphButton
                          variant="primary"
                          size="sm"
                          trailingArrow
                          onClick={() => onOpenPayWithRequest(generatedReqUri)}
                        >
                          <span>Pay on This Device</span>
                        </GlyphButton>
                      }
                    />
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </AppCard>
      </div>

      {/* Right 5 cols: Local Cryptographic Verification Bay */}
      <div className="lg:col-span-5 lg:sticky lg:top-20 flex flex-col gap-4">
        {verification ? (
          <motion.div
            key={verification.commitmentNonce}
            initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={HEAVY_SPRING}
            className="cash-card p-5 sm:p-6 flex flex-col gap-4 shadow-[0_18px_48px_rgba(0,0,0,0.06)]"
          >
            {/* Verification Seal Banner — Verified Emerald (#10B981) strictly reserved */}
            {liveValid ? (
              <div className="relative overflow-hidden rounded-2xl bg-[#10B981] text-[#090D16] px-4 py-3.5 flex items-center gap-2.5">
                <ShieldCheck size={22} weight="fill" className="shrink-0" />
                <div>
                  <div className="font-display text-xs font-bold tracking-wide">
                    CRYPTOGRAPHICALLY VERIFIED (OFFLINE)
                  </div>
                  <div className="text-[11px] tabular-mono text-[#090D16]/75">
                    Verified in {verification.verifiedLatencyMs} ms · 0 RPC calls
                  </div>
                </div>
                {!reduceMotion && (
                  <motion.span
                    aria-hidden="true"
                    initial={{ x: '-120%' }}
                    animate={{ x: '220%' }}
                    transition={{ duration: 0.95, ease: CASH_EASE, delay: 0.12 }}
                    className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/55 to-transparent"
                  />
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#FEE2E2] border border-[#EF4444]/40 px-4 py-3.5 flex flex-col gap-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#991B1B]">
                  <ShieldWarning size={19} weight="fill" className="shrink-0" />
                  <span>
                    {!merchantConfigured
                      ? 'MERCHANT ADDRESS REQUIRED'
                      : countdown?.expired && verification.checks.timeValid
                        ? 'AUTHORIZATION EXPIRED'
                        : 'VERIFICATION REJECTED'}
                  </span>
                </div>
                <ul className="text-[11px] text-[#991B1B] space-y-1 pl-5 list-disc">
                  {liveFailureReasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Hybrid Online On-Chain Pre-Check Strip (0 RPC when offline) */}
            {liveValid && (
              <div
                className={`rounded-xl px-3.5 py-2.5 border text-[11px] leading-snug flex items-start gap-2 ${
                  isOffline || routerMissing || preflightLoading || preflightError
                    ? 'bg-[#F5F6F7] border-black/[0.06] text-[#52525B]'
                    : preflight?.readyToSettle
                      ? 'bg-[#10B981]/12 border-[#10B981]/40 text-[#0F766E]'
                      : onChainBlocked
                        ? 'bg-[#FEE2E2] border-[#EF4444]/40 text-[#991B1B]'
                        : 'bg-[#FEF3C7] border-[#F59E0B]/40 text-[#92400E]'
                }`}
              >
                {isOffline ? (
                  <>
                    <AirplaneTilt size={14} weight="fill" className="text-[#0F766E] shrink-0 mt-0.5" />
                    <span>
                      <strong className="font-semibold text-[#090D16]">
                        OFFLINE AIR-GAPPED READY
                      </strong>{' '}
                      · On-chain pre-check skipped (0 RPC). Queue safely for batch settlement.
                    </span>
                  </>
                ) : routerMissing ? (
                  <>
                    <WarningCircle size={14} weight="fill" className="text-[#B45309] shrink-0 mt-0.5" />
                    <span>Router address not configured — on-chain pre-check skipped.</span>
                  </>
                ) : preflightLoading ? (
                  <>
                    <ArrowsClockwise
                      size={14}
                      className="text-[#0F766E] animate-spin shrink-0 mt-0.5"
                    />
                    <span>
                      Hybrid Pre-Check · Verifying buyer {chainCache.symbol} balance &amp; nonce
                      on-chain...
                    </span>
                  </>
                ) : preflight ? (
                  preflight.readyToSettle ? (
                    <>
                      <CheckCircle size={14} weight="fill" className="text-[#10B981] shrink-0 mt-0.5" />
                      <span className="tabular-mono">
                        <strong className="font-sans font-semibold text-[#090D16]">
                          ON-CHAIN READY
                        </strong>{' '}
                        · Buyer holds{' '}
                        {formatTokenAmount(preflight.buyerBalance, chainCache.decimals)}{' '}
                        {chainCache.symbol} · Nonce unused ({preflight.checkedLatencyMs} ms)
                      </span>
                    </>
                  ) : onChainBlocked ? (
                    <>
                      <ShieldWarning size={14} weight="fill" className="text-[#DC2626] shrink-0 mt-0.5" />
                      <span className="tabular-mono">
                        <strong className="font-sans font-semibold">ON-CHAIN REJECT</strong> · Nonce
                        already{' '}
                        {preflight.routerCancelled ? 'cancelled' : 'settled / cancelled'} on-chain (
                        {preflight.checkedLatencyMs} ms)
                      </span>
                    </>
                  ) : (
                    <>
                      <WarningCircle size={14} weight="fill" className="text-[#D97706] shrink-0 mt-0.5" />
                      <span className="tabular-mono">
                        <strong className="font-sans font-semibold">LOW BUYER BALANCE</strong> ·
                        Pocket holds{' '}
                        {formatTokenAmount(preflight.buyerBalance, chainCache.decimals)}{' '}
                        {chainCache.symbol} (needs{' '}
                        {formatTokenAmount(verification.glyph.amount, chainCache.decimals)}{' '}
                        {chainCache.symbol})
                      </span>
                    </>
                  )
                ) : preflightError ? (
                  <>
                    <WarningCircle size={14} className="text-[#71717A] shrink-0 mt-0.5" />
                    <span>
                      Hybrid pre-check unreachable ({preflightError.slice(0, 72)}) · Local
                      cryptographic proof remains valid.
                    </span>
                  </>
                ) : null}
              </div>
            )}

            {/* 4 Cryptographic Check Pills */}
            <div className="grid grid-cols-2 gap-2 text-[11px] tabular-mono">
              {[
                {
                  label: 'ecrecover + Bounds',
                  ok: verification.checks.signatureValid && verification.checks.formatValid,
                },
                {
                  label: merchantConfigured ? 'Merchant Match' : 'POS Merchant Unset',
                  ok: liveMerchantMatch,
                },
                { label: 'TTL Window', ok: liveTimeValid },
                {
                  label: 'Local Nonce Unique',
                  ok: verification.checks.nonceUnique && !alreadyRecorded,
                },
              ].map((item, idx) => (
                <motion.div
                  key={item.label}
                  initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    type: 'spring',
                    stiffness: 380,
                    damping: 26,
                    delay: 0.05 + idx * 0.05,
                  }}
                  className={`flex items-center gap-1.5 rounded-xl px-2.5 py-2 border ${
                    item.ok
                      ? 'bg-[#F5F6F7] border-black/[0.06] text-black'
                      : 'bg-[#FEE2E2] border-[#EF4444]/35 text-[#991B1B]'
                  }`}
                >
                  {item.ok ? (
                    <CheckCircle size={14} weight="fill" className="text-[#10B981] shrink-0" />
                  ) : (
                    <WarningCircle size={14} weight="fill" className="text-[#DC2626] shrink-0" />
                  )}
                  <span className="truncate">{item.label}</span>
                </motion.div>
              ))}
            </div>

            {/* Payment Breakdown */}
            <div className="rounded-2xl bg-[#F5F6F7] border border-black/[0.05] p-4 flex flex-col gap-2 text-xs tabular-mono">
              <div className="flex justify-between">
                <span className="text-[#71717A]">From Buyer</span>
                <span className="text-black font-medium">
                  {shortHex(verification.glyph.from, 7, 5)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A]">To Merchant</span>
                <span className="text-black font-medium">
                  {shortHex(verification.glyph.merchant, 7, 5)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A]">Gross Amount</span>
                <span className="text-black font-semibold">
                  {formatTokenAmount(verification.glyph.amount, chainCache.decimals)}{' '}
                  {chainCache.symbol}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A]">Max Relayer Fee</span>
                <span className="text-[#52525B]">
                  {formatTokenAmount(verification.glyph.maxRelayerFee, chainCache.decimals)}{' '}
                  {chainCache.symbol}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#71717A]">Memo</span>
                <span
                  className="text-[#52525B] truncate max-w-[180px]"
                  title={verification.glyph.memoHash}
                >
                  {memoMatched
                    ? reqMemoInput.trim()
                    : `Hash ${shortHex(verification.glyph.memoHash, 6, 4)}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A]">Expires In</span>
                <span
                  className={
                    countdown?.expired ? 'text-[#B91C1C] font-medium' : 'text-[#0F766E] font-medium'
                  }
                >
                  {countdown?.label}
                </span>
              </div>
              <div className="flex justify-between border-t border-black/[0.08] pt-2.5">
                <span className="text-[#52525B] font-medium">Net Merchant Payout</span>
                <span className="text-black font-bold">
                  {formatTokenAmount(merchantNetPreview, chainCache.decimals)} {chainCache.symbol}
                </span>
              </div>
            </div>

            {/* Relayer Fee Override */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pos-actual-fee" className="text-xs font-medium text-black">
                Actual Relayer Fee (0 for merchant self-relay)
              </label>
              <input
                id="pos-actual-fee"
                type="text"
                value={actualFeeInput}
                onChange={(e) => setActualFeeInput(e.target.value)}
                className="cash-input text-xs tabular-mono"
              />
            </div>

            {/* Settlement Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <GlyphButton
                variant="primary"
                size="md"
                fullWidth
                disabled={
                  !canExecuteVerification || isOffline || settling || routerMissing || onChainBlocked
                }
                onClick={handleSettleNow}
              >
                <PaperPlaneTilt size={15} weight="fill" />
                <span>
                  {settling
                    ? 'Settling...'
                    : onChainBlocked
                      ? 'Already Used'
                      : alreadyRecorded
                        ? 'Already Recorded'
                        : 'Settle Now'}
                </span>
              </GlyphButton>

              <GlyphButton
                variant="obsidian"
                size="md"
                fullWidth
                disabled={!canExecuteVerification}
                onClick={handleQueue}
              >
                <StackPlus size={15} className="text-[#14B8A6]" />
                <span>{alreadyRecorded ? 'In Local Queue' : 'Queue for Batch'}</span>
              </GlyphButton>
            </div>

            <AnimatePresence>
              {actionStatus && (
                <AnimatedAlert key="pos-action-ok" tone="success">
                  <div className="flex flex-col gap-1">
                    <span className="font-medium">{actionStatus.text}</span>
                    {actionStatus.txHash && chainCache.explorerUrl && (
                      <a
                        href={explorerTxUrl(chainCache.explorerUrl, actionStatus.txHash)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 underline tabular-mono font-semibold text-black"
                      >
                        <span>View on Explorer: {shortHex(actionStatus.txHash, 8, 6)}</span>
                        <ArrowRight size={12} />
                      </a>
                    )}
                  </div>
                </AnimatedAlert>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {actionError && (
                <AnimatedAlert key="pos-action-err" tone="error">
                  {actionError}
                </AnimatedAlert>
              )}
            </AnimatePresence>
          </motion.div>
        ) : (
          <StandbyVerificationBay />
        )}
      </div>

      {scannerOpen && (
        <Suspense fallback={null}>
          <QrScannerModal
            open={scannerOpen}
            title="Scan Buyer Payment QR"
            hint="Point camera at the buyer's glyph1: QR code or upload a QR image."
            onScan={(txt) => runVerify(txt)}
            onClose={() => setScannerOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

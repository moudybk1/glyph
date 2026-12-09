import { lazy, Suspense, useEffect, useState } from 'react';
import { getAddress, isAddress, type Address } from 'viem';
import { motion, useReducedMotion } from 'motion/react';
import { CASH_EASE, HEAVY_SPRING } from './MotionPrimitives';
import {
  Camera,
  CheckCircle,
  PaperPlaneTilt,
  QrCode,
  ShieldCheck,
  ShieldWarning,
  StackPlus,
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
  extractErrorMessage,
  formatCountdown,
  formatTokenAmount,
  shortHex,
  tryParseTokenAmount,
} from '../lib/format';
import { ANVIL_DEMO_MERCHANT_ADDRESS, explorerTxUrl, ZERO_ADDRESS } from '../lib/networks';

const QrScannerModal = lazy(() => import('./QrScannerModal'));

interface PosTabProps {
  posMerchantAddress: Address | '';
  walletAddress: Address | null;
  onChangePosMerchant: (addr: Address) => void;
  chainCache: ChainCacheRecord;
  isOffline: boolean;
  existingNonces: Set<string>;
  incomingGlyphFromPay: string | null;
  onConsumeIncomingGlyph: () => void;
  onPublishRequestUri: (uri: string) => void;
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
  onChangePosMerchant,
  chainCache,
  isOffline,
  existingNonces,
  incomingGlyphFromPay,
  onConsumeIncomingGlyph,
  onPublishRequestUri,
  onQueueForBatch,
  onSettleNow,
}: PosTabProps) {
  const reduceMotion = useReducedMotion();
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
  const [actionStatus, setActionStatus] = useState<{ text: string; txHash?: string } | null>(null);
  const [actionError, setActionError] = useState<string>('');
  const [settling, setSettling] = useState(false);
  const [nowSec, setNowSec] = useState<number>(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    setMerchantDraft(posMerchantAddress);
  }, [posMerchantAddress]);

  useEffect(() => {
    setVerification(null);
    setGeneratedReqUri('');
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
        routerAddress: chainCache.routerAddress,
        domain: chainCache.domain,
        existingNonces,
      });
      setVerification(res);
      setRawGlyphInput(trimmed);
      setActualFeeInput('0');
    } catch (err) {
      setVerification(null);
      setDecodeError(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    if (incomingGlyphFromPay) {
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
    setActionError('');
    if (!isAddress(merchantDraft.trim())) {
      setActionError('Enter a valid POS merchant address.');
      return;
    }
    const cleanMerchant = getAddress(merchantDraft.trim());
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
      setActionError('Check request amount, fee, and TTL values.');
      return;
    }
    if (feeRaw >= amountRaw) {
      setActionError('Max relayer fee must be less than the payment amount.');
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

  const countdown = verification
    ? formatCountdown(verification.glyph.validBefore, nowSec)
    : null;
  const alreadyRecorded = verification
    ? existingNonces.has(verification.commitmentNonce.toLowerCase())
    : false;
  const liveTimeValid = Boolean(verification?.checks.timeValid && !countdown?.expired);
  const liveValid = Boolean(verification?.valid && liveTimeValid);
  const canExecuteVerification = Boolean(liveValid && !alreadyRecorded);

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
      {/* Left 7 cols: Request QR Generator + Incoming Scanner */}
      <div className="lg:col-span-7 flex flex-col gap-5">
        {/* Request QR Generator */}
        <section className="cash-card p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-medium tracking-tight text-black">
                Merchant POS terminal
              </h2>
              <p className="text-xs text-[#52525B] mt-0.5">
                Generate a compact glyphreq1: invoice QR or scan an incoming glyph1: payment.
              </p>
            </div>
            <span className="tabular-mono text-[11px] px-2.5 py-1 rounded-full bg-[#F2F3F4] border border-black/[0.06] text-black">
              {posMerchantAddress ? `POS: ${shortHex(posMerchantAddress, 5, 4)}` : 'POS: Unset'}
            </span>
          </div>

          <form onSubmit={handleGenerateRequest} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="pos-merchant" className="text-xs font-medium text-black">
                  Receiving Merchant Address
                </label>
                {walletAddress && (
                  <button
                    type="button"
                    onClick={() => handleApplyMerchantAddress(walletAddress)}
                    className="text-[11px] font-medium text-[#008A0C] hover:underline cursor-pointer"
                  >
                    Use Connected Wallet ({shortHex(walletAddress, 5, 4)})
                  </button>
                )}
              </div>
              <input
                id="pos-merchant"
                type="text"
                value={merchantDraft}
                onChange={(e) => setMerchantDraft(e.target.value)}
                placeholder="0x... merchant receiving address"
                className="cash-input text-xs tabular-mono"
              />
              {isAnvilMerchantOnQday && (
                <span className="text-[11px] text-[#92400E]">
                  Warning: Avoid using Anvil&apos;s public test account #1 on QDay Aevum Testnet.
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pos-amt" className="text-xs font-medium text-black">
                  Amount ({chainCache.symbol})
                </label>
                <input
                  id="pos-amt"
                  type="text"
                  value={reqAmountInput}
                  onChange={(e) => setReqAmountInput(e.target.value)}
                  placeholder="0.00"
                  className="cash-input text-xs tabular-mono font-medium"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pos-fee" className="text-xs font-medium text-black">
                  Max Fee
                </label>
                <input
                  id="pos-fee"
                  type="text"
                  value={reqMaxFeeInput}
                  onChange={(e) => setReqMaxFeeInput(e.target.value)}
                  placeholder="0"
                  className="cash-input text-xs tabular-mono"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pos-ttl" className="text-xs font-medium text-black">
                  TTL (sec)
                </label>
                <input
                  id="pos-ttl"
                  type="text"
                  value={reqTtlInput}
                  onChange={(e) => setReqTtlInput(e.target.value)}
                  className="cash-input text-xs tabular-mono"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pos-memo" className="text-xs font-medium text-black">
                  Memo
                </label>
                <input
                  id="pos-memo"
                  type="text"
                  value={reqMemoInput}
                  onChange={(e) => setReqMemoInput(e.target.value)}
                  placeholder="Optional"
                  className="cash-input text-xs"
                />
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-black hover:bg-[#1C1C1C] active:scale-[0.985] px-5 py-2.5 text-xs font-medium text-white cursor-pointer transition-all"
            >
              <QrCode size={15} className="text-[#00E013]" />
              <span>Generate Request QR (glyphreq1:)</span>
            </button>
          </form>

          {generatedReqUri && (
            <div className="pt-2">
              <QrPlate
                value={generatedReqUri}
                label="Merchant Request QR (glyphreq1:)"
                sublabel="Scan on Buyer Pay Tab"
                size={172}
                downloadName="glyph-request-qr.png"
              />
            </div>
          )}
        </section>

        {/* Incoming Payment QR Scanner & Paste */}
        <section className="cash-card p-5 sm:p-6 flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-medium text-black">Accept &amp; verify payment QR</h3>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-2 rounded-full bg-[#00E013] hover:bg-[#00C811] active:scale-[0.98] px-4 py-2 text-xs font-semibold text-black cursor-pointer transition-all"
            >
              <Camera size={15} weight="fill" />
              <span>Scan glyph1: QR</span>
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="pos-glyph-paste" className="text-xs font-medium text-black">
              Paste or Decode Incoming glyph1: Payload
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

          <button
            type="button"
            onClick={() => runVerify(rawGlyphInput)}
            disabled={!rawGlyphInput.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-black/20 hover:border-black disabled:opacity-40 px-4 py-2.5 text-xs font-medium text-black cursor-pointer transition-colors"
          >
            <ShieldCheck size={15} className="text-[#00A30E]" />
            <span>Run Local EIP-712 Verification (0 RPC)</span>
          </button>

          {decodeError && (
            <div className="flex items-start gap-2 rounded-2xl bg-[#FEE2E2] border border-[#EF4444]/35 px-3.5 py-2.5 text-xs text-[#991B1B]">
              <WarningCircle size={15} className="shrink-0 mt-0.5" />
              <span>{decodeError}</span>
            </div>
          )}
        </section>
      </div>

      {/* Right 5 cols: Local Cryptographic Verification Bay */}
      <div className="lg:col-span-5 flex flex-col gap-4">
        {verification ? (
          <motion.div
            key={verification.commitmentNonce}
            initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={HEAVY_SPRING}
            className="cash-card p-5 sm:p-6 flex flex-col gap-4 shadow-[0_18px_48px_rgba(0,0,0,0.06)]"
          >
            {/* Verification Seal Banner */}
            {liveValid ? (
              <div className="relative overflow-hidden rounded-2xl bg-[#00E013] text-black px-4 py-3.5 flex items-center gap-2.5">
                <ShieldCheck size={22} weight="fill" className="shrink-0" />
                <div>
                  <div className="text-xs font-bold tracking-wide">
                    CRYPTOGRAPHICALLY VERIFIED (OFFLINE)
                  </div>
                  <div className="text-[11px] tabular-mono text-black/75">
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
                  <span>{countdown?.expired && verification.valid ? 'AUTHORIZATION EXPIRED' : 'VERIFICATION REJECTED'}</span>
                </div>
                <ul className="text-[11px] text-[#991B1B] space-y-1 pl-5 list-disc">
                  {verification.failureReasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                  {countdown?.expired && verification.valid && (
                    <li>Authorization TTL has elapsed (validBefore &lt;= current time).</li>
                  )}
                </ul>
              </div>
            )}

            {/* 4 Cryptographic Check Pills with Spring Cascade */}
            <div className="grid grid-cols-2 gap-2 text-[11px] tabular-mono">
              {[
                { label: 'ecrecover == from', ok: verification.checks.signatureValid },
                {
                  label: posMerchantAddress ? 'Merchant Match' : 'Merchant (Any)',
                  ok: verification.checks.merchantMatch,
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
                    <CheckCircle size={14} weight="fill" className="text-[#00B810] shrink-0" />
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
                    countdown?.expired ? 'text-[#B91C1C] font-medium' : 'text-[#008A0C] font-medium'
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

            {/* Relayer Fee Override Input */}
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
              <button
                type="button"
                disabled={!canExecuteVerification || isOffline || settling || routerMissing}
                onClick={handleSettleNow}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#00E013] hover:bg-[#00C811] active:scale-[0.98] disabled:opacity-40 px-4 py-3 text-xs font-semibold text-black cursor-pointer transition-all"
              >
                <PaperPlaneTilt size={15} weight="fill" />
                <span>
                  {settling
                    ? 'Settling...'
                    : alreadyRecorded
                      ? 'Already Recorded'
                      : 'Settle Now'}
                </span>
              </button>

              <button
                type="button"
                disabled={!canExecuteVerification}
                onClick={handleQueue}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-black hover:bg-[#1C1C1C] active:scale-[0.98] disabled:opacity-40 px-4 py-3 text-xs font-medium text-white cursor-pointer transition-all"
              >
                <StackPlus size={15} />
                <span>{alreadyRecorded ? 'In Local Queue' : 'Queue for Batch'}</span>
              </button>
            </div>

            {actionStatus && (
              <div className="rounded-2xl bg-[#00E013]/15 border border-[#00E013]/45 px-3.5 py-2.5 text-xs text-black flex flex-col gap-1">
                <span className="font-medium">{actionStatus.text}</span>
                {actionStatus.txHash && chainCache.explorerUrl && (
                  <a
                    href={explorerTxUrl(chainCache.explorerUrl, actionStatus.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="underline tabular-mono font-semibold text-black"
                  >
                    View on Explorer: {shortHex(actionStatus.txHash, 8, 6)}
                  </a>
                )}
              </div>
            )}

            {actionError && (
              <div className="flex items-start gap-2 rounded-2xl bg-[#FEE2E2] border border-[#EF4444]/35 px-3.5 py-2.5 text-xs text-[#991B1B]">
                <WarningCircle size={15} className="shrink-0 mt-0.5" />
                <span>{actionError}</span>
              </div>
            )}
          </motion.div>
        ) : (
          <div className="cash-card-dark p-8 flex flex-col items-center text-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-[#00E013] text-black flex items-center justify-center">
              <ShieldCheck size={32} weight="bold" />
            </div>
            <div className="max-w-xs">
              <h3 className="text-base font-medium text-white">Local verification bay ready</h3>
              <p className="text-xs text-white/60 mt-1.5 leading-relaxed">
                Scan or paste a buyer&apos;s glyph1: QR code to verify EIP-712 signature integrity,
                commitmentNonce binding, and TTL locally with zero RPC traffic.
              </p>
            </div>
          </div>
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

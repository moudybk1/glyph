import { lazy, Suspense, useEffect, useState } from 'react';
import { getAddress, isAddress, type Address } from 'viem';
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
  // Request QR generator state
  const [merchantDraft, setMerchantDraft] = useState<string>(posMerchantAddress);
  const [reqAmountInput, setReqAmountInput] = useState<string>('10');
  const [reqMaxFeeInput, setReqMaxFeeInput] = useState<string>('0.25');
  const [reqTtlInput, setReqTtlInput] = useState<string>('3600');
  const [reqMemoInput, setReqMemoInput] = useState<string>('Coffee #42');
  const [generatedReqUri, setGeneratedReqUri] = useState<string>('');

  // Incoming Payment QR verification state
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

  // Only attribute reqMemoInput if its keccak256 matches the cryptographically committed memoHash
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

  const alreadyRecorded = verification
    ? existingNonces.has(verification.commitmentNonce.toLowerCase())
    : false;
  const canExecuteVerification = Boolean(verification?.valid && !alreadyRecorded);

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
  const countdown = verification
    ? formatCountdown(verification.glyph.validBefore, nowSec)
    : null;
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
        <section className="hardware-bezel">
          <div className="hardware-core p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#F2F4F7]">
                  Merchant POS Terminal
                </h2>
                <p className="text-xs text-[#8C96A5] mt-0.5">
                  Generate a compact glyphreq1: invoice QR or scan an incoming glyph1: payment.
                </p>
              </div>
              <span className="tabular-mono text-[11px] px-2 py-1 rounded bg-[#0D0F12] border border-white/[0.06] text-[#9AA4B2]">
                {posMerchantAddress ? `POS: ${shortHex(posMerchantAddress, 5, 4)}` : 'POS: Unset'}
              </span>
            </div>

            <form onSubmit={handleGenerateRequest} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="pos-merchant" className="text-xs font-medium text-[#CBD5E1]">
                    Receiving Merchant Address
                  </label>
                  {walletAddress && (
                    <button
                      type="button"
                      onClick={() => handleApplyMerchantAddress(walletAddress)}
                      className="text-[11px] text-[#14b8a6] hover:underline cursor-pointer"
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
                  className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-xs tabular-mono text-[#F2F4F7] placeholder:text-[#4B5563] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14b8a6]/60"
                />
                {isAnvilMerchantOnQday && (
                  <span className="text-[11px] text-[#FCD34D]">
                    Warning: Avoid using Anvil&apos;s public test account #1 on QDay Aevum Testnet.
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pos-amt" className="text-xs font-medium text-[#CBD5E1]">
                    Amount ({chainCache.symbol})
                  </label>
                  <input
                    id="pos-amt"
                    type="text"
                    value={reqAmountInput}
                    onChange={(e) => setReqAmountInput(e.target.value)}
                    className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-xs tabular-mono text-[#F2F4F7]"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pos-fee" className="text-xs font-medium text-[#CBD5E1]">
                    Max Fee
                  </label>
                  <input
                    id="pos-fee"
                    type="text"
                    value={reqMaxFeeInput}
                    onChange={(e) => setReqMaxFeeInput(e.target.value)}
                    className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-xs tabular-mono text-[#F2F4F7]"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pos-ttl" className="text-xs font-medium text-[#CBD5E1]">
                    TTL (sec)
                  </label>
                  <input
                    id="pos-ttl"
                    type="text"
                    value={reqTtlInput}
                    onChange={(e) => setReqTtlInput(e.target.value)}
                    className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-xs tabular-mono text-[#F2F4F7]"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pos-memo" className="text-xs font-medium text-[#CBD5E1]">
                    Memo
                  </label>
                  <input
                    id="pos-memo"
                    type="text"
                    value={reqMemoInput}
                    onChange={(e) => setReqMemoInput(e.target.value)}
                    className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-xs text-[#F2F4F7]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1C2128] hover:bg-[#232A33] active:scale-[0.985] border border-white/[0.08] px-4 py-2.5 text-xs font-semibold text-[#F2F4F7] cursor-pointer"
              >
                <QrCode size={15} className="text-[#14b8a6]" />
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
          </div>
        </section>

        {/* Incoming Payment QR Scanner & Paste */}
        <section className="hardware-bezel">
          <div className="hardware-core p-4 sm:p-5 flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#F2F4F7]">
                Accept & Verify Payment QR
              </h3>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-2 rounded-full bg-[#14b8a6] hover:bg-[#2dd4bf] active:scale-[0.98] px-4 py-2 text-xs font-semibold text-[#041B19] cursor-pointer"
              >
                <Camera size={15} weight="fill" />
                <span>Scan glyph1: QR</span>
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="pos-glyph-paste" className="text-xs font-medium text-[#CBD5E1]">
                Paste or Decode Incoming glyph1: Payload
              </label>
              <textarea
                id="pos-glyph-paste"
                rows={3}
                value={rawGlyphInput}
                onChange={(e) => setRawGlyphInput(e.target.value)}
                placeholder="glyph1:..."
                className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-xs tabular-mono text-[#F2F4F7] placeholder:text-[#4B5563] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14b8a6]/60"
              />
            </div>

            <button
              type="button"
              onClick={() => runVerify(rawGlyphInput)}
              disabled={!rawGlyphInput.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1C2128] hover:bg-[#232A33] disabled:opacity-40 border border-white/[0.08] px-4 py-2 text-xs font-medium text-[#E8ECF2] cursor-pointer"
            >
              <ShieldCheck size={15} className="text-[#14b8a6]" />
              <span>Run Local EIP-712 Verification (0 RPC)</span>
            </button>

            {decodeError && (
              <div className="flex items-start gap-2 rounded-lg bg-[#7F1D1D]/25 border border-[#EF4444]/35 px-3 py-2 text-xs text-[#FCA5A5]">
                <WarningCircle size={15} className="shrink-0 mt-0.5" />
                <span>{decodeError}</span>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Right 5 cols: Local Cryptographic Verification Card */}
      <div className="lg:col-span-5 flex flex-col gap-4">
        {verification ? (
          <div className="hardware-bezel">
            <div className="hardware-core p-5 flex flex-col gap-4">
              {/* Verification Seal Banner */}
              {verification.valid ? (
                <div className="rounded-xl bg-[#0f766e]/20 border border-[#14b8a6]/50 px-3.5 py-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={20} weight="fill" className="text-[#14b8a6] shrink-0" />
                    <div>
                      <div className="text-xs font-bold tracking-wide text-[#5EEAD4]">
                        CRYPTOGRAPHICALLY VERIFIED (OFFLINE)
                      </div>
                      <div className="text-[11px] tabular-mono text-[#99F6E4]/80">
                        Verified in {verification.verifiedLatencyMs} ms / 0 RPC calls
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-[#7F1D1D]/30 border border-[#EF4444]/50 px-3.5 py-3 flex flex-col gap-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#FCA5A5]">
                    <ShieldWarning size={19} weight="fill" className="shrink-0" />
                    <span>VERIFICATION REJECTED</span>
                  </div>
                  <ul className="text-[11px] text-[#FECACA] space-y-1 pl-6 list-disc">
                    {verification.failureReasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 4 Cryptographic Check Pills */}
              <div className="grid grid-cols-2 gap-2 text-[11px] tabular-mono">
                {[
                  { label: 'ecrecover == from', ok: verification.checks.signatureValid },
                  {
                    label: posMerchantAddress ? 'Merchant Match' : 'Merchant (Any)',
                    ok: verification.checks.merchantMatch,
                  },
                  { label: 'TTL Window', ok: verification.checks.timeValid },
                  {
                    label: 'Local Nonce Unique',
                    ok: verification.checks.nonceUnique && !alreadyRecorded,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 border ${
                      item.ok
                        ? 'bg-[#0D0F12] border-[#14b8a6]/25 text-[#99F6E4]'
                        : 'bg-[#450A0A]/40 border-[#EF4444]/35 text-[#FCA5A5]'
                    }`}
                  >
                    {item.ok ? (
                      <CheckCircle size={13} weight="fill" className="text-[#14b8a6] shrink-0" />
                    ) : (
                      <WarningCircle size={13} weight="fill" className="text-[#EF4444] shrink-0" />
                    )}
                    <span className="truncate">{item.label}</span>
                  </div>
                ))}
              </div>

              {/* Payment breakdown */}
              <div className="rounded-xl bg-[#0D0F12] border border-white/[0.06] p-3.5 flex flex-col gap-2 text-xs tabular-mono">
                <div className="flex justify-between">
                  <span className="text-[#6B7685]">From Buyer</span>
                  <span className="text-[#E8ECF2]">{shortHex(verification.glyph.from, 7, 5)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B7685]">To Merchant</span>
                  <span className="text-[#E8ECF2]">
                    {shortHex(verification.glyph.merchant, 7, 5)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B7685]">Gross Amount</span>
                  <span className="text-[#F2F4F7] font-semibold">
                    {formatTokenAmount(verification.glyph.amount, chainCache.decimals)}{' '}
                    {chainCache.symbol}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B7685]">Max Relayer Fee</span>
                  <span className="text-[#9AA4B2]">
                    {formatTokenAmount(verification.glyph.maxRelayerFee, chainCache.decimals)}{' '}
                    {chainCache.symbol}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B7685]">Memo</span>
                  <span className="text-[#9AA4B2] truncate max-w-[180px]" title={verification.glyph.memoHash}>
                    {memoMatched
                      ? reqMemoInput.trim()
                      : `Hash ${shortHex(verification.glyph.memoHash, 6, 4)}`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B7685]">Expires In</span>
                  <span className={countdown?.expired ? 'text-[#FCA5A5]' : 'text-[#14b8a6]'}>
                    {countdown?.label}
                  </span>
                </div>
                <div className="flex justify-between border-t border-white/[0.06] pt-2">
                  <span className="text-[#6B7685]">Net Merchant Payout</span>
                  <span className="text-[#5EEAD4] font-semibold">
                    {formatTokenAmount(merchantNetPreview, chainCache.decimals)} {chainCache.symbol}
                  </span>
                </div>
              </div>

              {/* Relayer fee override input */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="pos-actual-fee" className="text-xs font-medium text-[#CBD5E1]">
                  Actual Relayer Fee (0 for merchant self-relay)
                </label>
                <input
                  id="pos-actual-fee"
                  type="text"
                  value={actualFeeInput}
                  onChange={(e) => setActualFeeInput(e.target.value)}
                  className="w-full rounded-lg bg-[#0D0F12] border border-white/[0.08] px-3 py-2 text-xs tabular-mono text-[#F2F4F7]"
                />
              </div>

              {/* Settlement actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={!canExecuteVerification || isOffline || settling || routerMissing}
                  onClick={handleSettleNow}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#14b8a6] hover:bg-[#2dd4bf] active:scale-[0.98] disabled:opacity-40 px-4 py-2.5 text-xs font-semibold text-[#041B19] cursor-pointer"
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
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1C2128] hover:bg-[#232A33] active:scale-[0.98] disabled:opacity-40 border border-white/[0.08] px-4 py-2.5 text-xs font-medium text-[#E8ECF2] cursor-pointer"
                >
                  <StackPlus size={15} />
                  <span>{alreadyRecorded ? 'In Local Queue' : 'Queue for Batch'}</span>
                </button>
              </div>

              {actionStatus && (
                <div className="rounded-lg bg-[#0f766e]/20 border border-[#14b8a6]/35 px-3 py-2 text-xs text-[#99F6E4] flex flex-col gap-1">
                  <span>{actionStatus.text}</span>
                  {actionStatus.txHash && chainCache.explorerUrl && (
                    <a
                      href={explorerTxUrl(chainCache.explorerUrl, actionStatus.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="underline tabular-mono text-[#5EEAD4]"
                    >
                      View on Explorer: {shortHex(actionStatus.txHash, 8, 6)}
                    </a>
                  )}
                </div>
              )}

              {actionError && (
                <div className="flex items-start gap-2 rounded-lg bg-[#7F1D1D]/25 border border-[#EF4444]/35 px-3 py-2 text-xs text-[#FCA5A5]">
                  <WarningCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{actionError}</span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="hardware-bezel">
            <div className="hardware-core p-6 sm:p-8 flex flex-col items-center text-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-[#0D0F12] border border-white/[0.08] flex items-center justify-center text-[#14b8a6]">
                <ShieldCheck size={32} />
              </div>
              <div className="max-w-xs">
                <h3 className="text-sm font-semibold text-[#F2F4F7]">
                  Local Verification Bay Ready
                </h3>
                <p className="text-xs text-[#8C96A5] mt-1.5 leading-relaxed">
                  Scan or paste a buyer&apos;s glyph1: QR code to verify EIP-712 signature
                  integrity, commitmentNonce binding, and TTL locally with zero RPC traffic.
                </p>
              </div>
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

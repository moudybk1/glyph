import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { motion, useReducedMotion } from 'motion/react';
import {
  AirplaneTilt,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle,
  Clock,
  Fingerprint,
  LockSimple,
  Pause,
  Play,
  QrCode,
  ShieldCheck,
  Stack,
} from '@phosphor-icons/react';
import type { HeaderSurfaceTone, TabId } from './HeaderBar';
import { QDAY_AEVUM_TESTNET, explorerAddressUrl, explorerTxUrl } from '../lib/networks';

interface LandingPageProps {
  onOpenApp: (tab?: TabId) => void;
  onSurfaceToneChange: (tone: HeaderSurfaceTone) => void;
}

const LIVE_PWA_URL = 'https://moudybk1.github.io/glyph/';
const SAMPLE_GLYPH_QR =
  'glyph1:AV92R4ZIvyWaixhP5gcGQqkYlOs2G3K0k5M8x1C4bA0AAAB9e0AAJxAAZxm9qGZrG8m0rV2o8E0v5n2Y1W4Q8x9P3K6L2M7N4R5T8V1X3Z6B9D2F5H8J1L4N7P0R3T6V9X2Z5B8D1F4H7J0L3N6P9R2T5V8X1Z4B7D0F3H6J9L2N5P8R1T4V7X0Z3B6D9F2H5J8L1N4P7R0T3V6X9Z2B5D8F1H4J7L0N3P6R9T2V5X8Z1B';

const LIVE_PROOF_TXS = [
  {
    label: 'Single settleGlyph',
    detail: '0.20 tUSD8 · 0 fee',
    tx: '0x7791c1a661493c69f278ca184c31ed4e62f65c4a5663d850a9234571f42cabcc',
  },
  {
    label: 'Fault-isolated settleBatch',
    detail: '2 settled · 1 isolated',
    tx: '0x62b91609232c86ead5c59b8e2a9757a2065a33454bb1651c74cae81628c35d46',
  },
  {
    label: '0-Gas cancelAuthorization',
    detail: 'EIP-3009 Pocket cancel',
    tx: '0x9843b3c4de2507edbafa0c7af2696d1edbbe468b82df873cae2f951b46b8b445',
  },
  {
    label: 'Merchant refundGlyph',
    detail: '0.20 tUSD8 refunded',
    tx: '0x38cdd6c2c8c8614fccd45acdc10fd4528a245385d984515a3c5f1eaeb13189e',
  },
] as const;

/**
 * Pixelated dot-matrix "0x0" sculptural graphic echoing Cash App's monochrome "$$$" bento tile.
 */
function PixelZeroGasMatrix() {
  // 3 clean 5x7 dot-matrix glyphs spelling "0 $ 0" (zero gas / zero approve)
  const glyphs = [
    [
      '01110',
      '10001',
      '10011',
      '10101',
      '11001',
      '10001',
      '01110',
    ],
    [
      '00100',
      '01111',
      '10100',
      '01110',
      '00101',
      '11110',
      '00100',
    ],
    [
      '01110',
      '10001',
      '10011',
      '10101',
      '11001',
      '10001',
      '01110',
    ],
  ];

  return (
    <div className="w-full h-full flex items-center justify-center gap-4 px-6" aria-hidden="true">
      {glyphs.map((rows, gIdx) => (
        <div key={gIdx} className="grid grid-cols-5 gap-1.5">
          {rows.flatMap((row, rIdx) =>
            row.split('').map((bit, cIdx) => (
              <span
                key={`${rIdx}-${cIdx}`}
                className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-[2px] ${
                  bit === '1' ? 'bg-black' : 'bg-transparent'
                }`}
              />
            ))
          )}
        </div>
      ))}
    </div>
  );
}

export function LandingPage({ onOpenApp, onSurfaceToneChange }: LandingPageProps) {
  const reduceMotion = useReducedMotion();
  const [heroMotionPlaying, setHeroMotionPlaying] = useState(true);
  const [heroScreen, setHeroScreen] = useState<0 | 1>(0);
  const [sampleQrDataUrl, setSampleQrDataUrl] = useState<string>('');
  const [footerQrDataUrl, setFooterQrDataUrl] = useState<string>('');
  const sectionRefs = useRef<Array<{ el: HTMLElement | null; tone: HeaderSurfaceTone }>>([]);

  // Render real compact QR codes for Hero Phone & Sculptural Footer
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(SAMPLE_GLYPH_QR, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 220,
      color: { dark: '#000000', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setSampleQrDataUrl(url);
      })
      .catch(() => undefined);

    QRCode.toDataURL(LIVE_PWA_URL, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 480,
      color: { dark: '#FFFFFF', light: '#000000' },
    })
      .then((url) => {
        if (active) setFooterQrDataUrl(url);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  // Subtle ambient hero phone screen alternation (pausable via Cash App's || control)
  useEffect(() => {
    if (!heroMotionPlaying || reduceMotion) return;
    const id = window.setInterval(() => {
      setHeroScreen((prev) => (prev === 0 ? 1 : 0));
    }, 3600);
    return () => window.clearInterval(id);
  }, [heroMotionPlaying, reduceMotion]);

  // Dynamically flip floating HeaderBar polarity based on section behind the 64px header midpoint
  useEffect(() => {
    const updateTone = () => {
      const probeY = 32;
      for (const entry of sectionRefs.current) {
        if (!entry.el) continue;
        const rect = entry.el.getBoundingClientRect();
        if (rect.top <= probeY && rect.bottom > probeY) {
          onSurfaceToneChange(entry.tone);
          return;
        }
      }
      onSurfaceToneChange('green');
    };

    updateTone();
    window.addEventListener('scroll', updateTone, { passive: true });
    window.addEventListener('resize', updateTone);
    return () => {
      window.removeEventListener('scroll', updateTone);
      window.removeEventListener('resize', updateTone);
    };
  }, [onSurfaceToneChange]);

  const registerSection = (index: number, tone: HeaderSurfaceTone) => (el: HTMLElement | null) => {
    sectionRefs.current[index] = { el, tone };
  };

  const base = import.meta.env.BASE_URL;

  return (
    <div className="w-full overflow-x-clip">
      {/* =========================================================================
          SECTION 1: FULL-BLEED ELECTRIC GREEN HERO (Cash App signature composition)
         ========================================================================= */}
      <section
        ref={registerSection(0, 'green')}
        className="relative min-h-[100dvh] bg-[#00E013] text-black pt-20 pb-10 px-5 sm:px-8 flex items-center"
      >
        <div className="w-full max-w-[1320px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-8 items-center">
          {/* Left Column: Short Display Headline */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 130, damping: 22 }}
            className="md:col-span-4 order-1 text-left"
          >
            <h1 className="cash-display text-[40px] md:text-[38px] lg:text-[50px] xl:text-[56px] text-black">
              The way offline
              <br />
              money should work
            </h1>
          </motion.div>

          {/* Center Column: Interactive Live Glyph iPhone Centerpiece */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 120, damping: 22, delay: 0.06 }}
            className="md:col-span-4 order-3 md:order-2 flex justify-center"
          >
            <div className="relative w-full max-w-[280px] lg:max-w-[308px] rounded-[40px] bg-white p-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.16)] border border-black/10">
              {/* Status Bar */}
              <div className="flex items-center justify-between px-3 pt-1 pb-3 text-[11px] font-semibold text-black">
                <span>9:41</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-black text-[#00E013] px-2 py-0.5 text-[10px] font-medium">
                  <AirplaneTilt size={11} weight="fill" />
                  <span>Airplane Mode</span>
                </span>
              </div>

              {/* Quick Action Pills (mirrors Cash App Add money / Withdraw) */}
              <div className="grid grid-cols-2 gap-2 px-1 mb-2.5">
                <button
                  type="button"
                  onClick={() => setHeroScreen(0)}
                  className={`rounded-full py-2 text-xs font-medium transition-colors cursor-pointer ${
                    heroScreen === 0
                      ? 'bg-black text-white'
                      : 'bg-[#F2F3F4] text-black hover:bg-[#E7E9EB]'
                  }`}
                >
                  Pocket Key
                </button>
                <button
                  type="button"
                  onClick={() => setHeroScreen(1)}
                  className={`rounded-full py-2 text-xs font-medium transition-colors cursor-pointer ${
                    heroScreen === 1
                      ? 'bg-black text-white'
                      : 'bg-[#F2F3F4] text-black hover:bg-[#E7E9EB]'
                  }`}
                >
                  186 B QR
                </button>
              </div>

              {/* Dynamic In-Phone Live Cards */}
              {heroScreen === 0 ? (
                <div className="flex flex-col gap-2.5">
                  {/* Air-Gap Status Bar Card */}
                  <div className="rounded-2xl bg-[#F5F6F7] px-3.5 py-2.5">
                    <div className="flex items-center justify-between text-[11px] mb-1.5">
                      <span className="inline-flex items-center gap-1 font-medium text-black">
                        <span className="w-2 h-2 rounded-full bg-[#00E013]" />
                        Air-Gapped Ready
                      </span>
                      <span className="tabular-mono text-black/55">0 RPC</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-black/10 overflow-hidden">
                      <div className="h-full w-4/5 rounded-full bg-[#00E013]" />
                    </div>
                  </div>

                  {/* Pocket Balance Card */}
                  <div className="rounded-2xl bg-[#F5F6F7] p-3.5 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-black/55 font-medium">Pocket Balance</div>
                      <div className="text-2xl font-semibold tabular-sans tracking-tight text-black mt-0.5">
                        250.00
                      </div>
                      <div className="text-[11px] text-black/55 mt-0.5">tUSD8 · QDay 44005</div>
                    </div>
                    <div className="w-11 h-11 rounded-full border-2 border-[#00E013] flex items-center justify-center text-black font-semibold text-xs tabular-mono">
                      $8
                    </div>
                  </div>

                  {/* Recent Offline Auth Card */}
                  <div className="rounded-2xl bg-[#F5F6F7] p-3.5 flex flex-col gap-2">
                    <div className="text-[11px] font-medium text-black/55">Offline Queue</div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-black">
                        <CheckCircle size={15} weight="fill" className="text-[#00C811]" />
                        Espresso #42
                      </span>
                      <span className="tabular-mono font-medium">10.00</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-black">
                        <CheckCircle size={15} weight="fill" className="text-[#00C811]" />
                        Flight Wi-Fi
                      </span>
                      <span className="tabular-mono font-medium">15.00</span>
                    </div>
                  </div>

                  {/* Signing Latency Card */}
                  <div className="rounded-2xl bg-black text-white p-3.5 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-white/60">Local EIP-712 Sign</div>
                      <div className="text-lg font-medium tabular-mono text-[#00E013]">18 ms</div>
                    </div>
                    <span className="text-[11px] tabular-mono px-2.5 py-1 rounded-full bg-white/10 text-white">
                      186 bytes
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  <div className="rounded-2xl bg-black text-white p-3.5 flex flex-col items-center gap-2.5">
                    <div className="w-full flex items-center justify-between text-[11px]">
                      <span className="text-white/70 font-medium">glyph1: Payment QR</span>
                      <span className="tabular-mono text-[#00E013]">EC Level M</span>
                    </div>
                    <div className="bg-white p-2.5 rounded-xl">
                      {sampleQrDataUrl ? (
                        <img
                          src={sampleQrDataUrl}
                          alt="Sample 186-byte glyph1 QR code"
                          width={168}
                          height={168}
                          className="w-[168px] h-[168px] block"
                          style={{ imageRendering: 'pixelated' }}
                        />
                      ) : (
                        <div className="w-[168px] h-[168px] bg-[#F5F6F7] rounded" />
                      )}
                    </div>
                    <div className="w-full flex items-center justify-between text-[11px] tabular-mono text-white/75 pt-0.5">
                      <span>10.00 tUSD8</span>
                      <span className="text-[#00E013]">0 gas · 0 approve</span>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#F5F6F7] px-3.5 py-3 flex items-center justify-between">
                    <div className="text-xs font-medium text-black">Commitment Nonce</div>
                    <span className="text-[11px] tabular-mono text-black/65">0x293b...403b</span>
                  </div>
                </div>
              )}

              {/* Subtle Cash App circular pause/play motion toggle */}
              <button
                type="button"
                onClick={() => setHeroMotionPlaying((v) => !v)}
                aria-label={heroMotionPlaying ? 'Pause hero preview' : 'Play hero preview'}
                className="absolute -bottom-3 -right-3 w-8 h-8 rounded-full bg-white border border-black/15 text-black shadow-sm flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
              >
                {heroMotionPlaying ? <Pause size={12} weight="fill" /> : <Play size={12} weight="fill" />}
              </button>
            </div>
          </motion.div>

          {/* Right Column: Concise Subtext + Primary White Capsule CTA */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 130, damping: 22, delay: 0.12 }}
            className="md:col-span-4 order-2 md:order-3 flex flex-col items-start gap-5 max-w-[320px] md:justify-self-end"
          >
            <p className="text-[15px] leading-relaxed text-black/85">
              Sign tUSD8 payments in full Airplane Mode with zero gas and zero approve, then settle
              instantly on QDay Aevum.
            </p>
            <button
              type="button"
              onClick={() => onOpenApp('pay')}
              className="inline-flex items-center gap-2 rounded-full bg-white hover:bg-white/90 active:scale-[0.98] text-black px-5 py-2.5 text-sm font-medium transition-all cursor-pointer whitespace-nowrap"
            >
              <span>Open App</span>
              <ArrowRight size={15} weight="bold" />
            </button>
          </motion.div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 2: PURE WHITE CENTERPIECE STOP (Cash App Green rhythm)
         ========================================================================= */}
      <section
        id="protocol"
        ref={registerSection(1, 'light')}
        className="relative min-h-[86dvh] bg-white text-black py-24 px-5 sm:px-8 flex flex-col justify-center"
      >
        <div className="w-full max-w-[1320px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          {/* Left Headline */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0.01, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.04 }}
            transition={{ duration: 0.35 }}
            className="md:col-span-4"
          >
            <h2 className="cash-display text-[36px] md:text-[36px] lg:text-[46px] text-black">
              Sign, scan, and
              <br />
              verify with zero
              <br />
              internet
            </h2>
          </motion.div>

          {/* Center Floating Verification Device */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0.01, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.04 }}
            transition={{ duration: 0.4, delay: 0.04 }}
            className="md:col-span-4 flex justify-center relative"
          >
            {/* Soft Cash-style ambient radial halo */}
            <div
              className="pointer-events-none absolute -inset-8 rounded-full opacity-80"
              style={{
                background:
                  'radial-gradient(circle, rgba(0,224,19,0.14) 0%, rgba(242,244,245,0.85) 48%, rgba(255,255,255,0) 74%)',
              }}
            />

            <div className="relative w-full max-w-[300px] rounded-[40px] bg-white border border-black/[0.08] shadow-[0_24px_56px_rgba(0,0,0,0.10)] overflow-hidden">
              {/* Deep dark top header inside phone (mirrors screenshot 2/6) */}
              <div className="bg-gradient-to-b from-[#07260B] via-[#0B3B12] to-[#0A0A0A] text-white px-5 pt-5 pb-7">
                <div className="flex items-center justify-between text-[11px] text-white/75 mb-4">
                  <span className="font-semibold">POS Verify</span>
                  <span className="tabular-mono text-[#00E013]">0 RPC</span>
                </div>
                <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 px-3.5 py-2.5 flex items-center justify-between">
                  <span className="text-xs font-medium">Deterministic Nonce</span>
                  <span className="tabular-mono text-[11px] text-[#00E013]">EIP-3009</span>
                </div>
              </div>

              {/* White bottom verification sheet */}
              <div className="-mt-4 rounded-t-[24px] bg-white px-5 pt-5 pb-6 flex flex-col gap-3.5">
                <div>
                  <div className="text-[11px] text-black/50">Incoming payment</div>
                  <div className="text-3xl font-semibold tabular-sans tracking-tight text-black">
                    25.00 <span className="text-sm font-medium text-black/50">tUSD8</span>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#00E013]/15 border border-[#00E013]/40 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-black">
                  <ShieldCheck size={17} weight="fill" className="text-[#00B810] shrink-0" />
                  <span>CRYPTOGRAPHICALLY VERIFIED</span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] tabular-mono">
                  <div className="rounded-xl bg-[#F5F6F7] px-2.5 py-2 flex items-center gap-1.5">
                    <Check size={12} weight="bold" className="text-[#00B810]" />
                    <span>ecrecover OK</span>
                  </div>
                  <div className="rounded-xl bg-[#F5F6F7] px-2.5 py-2 flex items-center gap-1.5">
                    <Check size={12} weight="bold" className="text-[#00B810]" />
                    <span>Merchant OK</span>
                  </div>
                  <div className="rounded-xl bg-[#F5F6F7] px-2.5 py-2 flex items-center gap-1.5">
                    <Check size={12} weight="bold" className="text-[#00B810]" />
                    <span>TTL Valid</span>
                  </div>
                  <div className="rounded-xl bg-[#F5F6F7] px-2.5 py-2 flex items-center gap-1.5">
                    <Check size={12} weight="bold" className="text-[#00B810]" />
                    <span>Nonce Unique</span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Right Copy + Outlined Pill CTA */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0.01, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.04 }}
            transition={{ duration: 0.35, delay: 0.08 }}
            className="md:col-span-4 flex flex-col items-start gap-5 max-w-[330px] md:justify-self-end"
          >
            <p className="text-[15px] leading-relaxed text-[#4B5563]">
              Every payment binds merchant address, relayer fee ceiling, memo hash, and 128-bit salt
              into one EIP-3009 commitment nonce. No relayer can tamper with terms.
            </p>
            <button
              type="button"
              onClick={() => onOpenApp('pay')}
              className="inline-flex items-center gap-2 rounded-full border border-black/25 hover:border-black hover:bg-black hover:text-white active:scale-[0.98] text-black px-5 py-2.5 text-sm font-medium transition-all cursor-pointer whitespace-nowrap"
            >
              <span>Try Pay Terminal</span>
            </button>
          </motion.div>
        </div>

        <div className="w-full max-w-[1320px] mx-auto mt-14">
          <a
            href={explorerAddressUrl(
              QDAY_AEVUM_TESTNET.explorerUrl,
              QDAY_AEVUM_TESTNET.routerAddress
            )}
            target="_blank"
            rel="noreferrer"
            className="text-[11px] text-black/45 hover:text-black underline underline-offset-2"
          >
            *Verified live on QDay Aevum Block 5310389
          </a>
        </div>
      </section>

      {/* =========================================================================
          SECTION 3: PURE BLACK FANNED CARDS CENTERPIECE (Cash App Card rhythm)
         ========================================================================= */}
      <section
        ref={registerSection(2, 'dark')}
        className="relative min-h-[86dvh] bg-black text-white py-24 px-5 sm:px-8 flex items-center"
      >
        <div className="w-full max-w-[1320px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          {/* Left Headline */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0.01, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.04 }}
            transition={{ duration: 0.35 }}
            className="md:col-span-4"
          >
            <h2 className="cash-display text-[36px] md:text-[36px] lg:text-[46px] text-white">
              Air-gapped keys
              <br />
              built for real-world
              <br />
              POS rails
            </h2>
          </motion.div>

          {/* Center Studio Fanned Cards Image */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0.01, scale: 0.96 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.04 }}
            transition={{ type: 'spring', stiffness: 120, damping: 22 }}
            className="md:col-span-4 flex justify-center"
          >
            <img
              src={`${base}images/glyph-cards-fan.jpg`}
              alt="Fanned stack of Glyph air-gapped payment cards"
              className="w-full max-w-[340px] lg:max-w-[380px] aspect-square object-contain select-none hover:scale-[1.03] transition-transform duration-500"
            />
          </motion.div>

          {/* Right 4 Bullets + Outlined Pill CTA */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0.01, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.04 }}
            transition={{ duration: 0.35, delay: 0.08 }}
            className="md:col-span-4 flex flex-col items-start gap-6 max-w-[330px] md:justify-self-end"
          >
            <ul className="space-y-2.5 text-sm text-white/75 list-disc pl-5">
              <li>Zero gas and zero approve required for buyers</li>
              <li>Compact 186-byte binary QR scans on any camera</li>
              <li>0-gas Pocket Key sweep &amp; cancellation via EIP-3009</li>
              <li>Instant hybrid settle or dual-offline batching</li>
            </ul>
            <button
              type="button"
              onClick={() => onOpenApp('pos')}
              className="inline-flex items-center gap-2 rounded-full border border-white/30 hover:border-[#00E013] hover:bg-[#00E013] hover:text-black active:scale-[0.98] text-white px-5 py-2.5 text-sm font-medium transition-all cursor-pointer whitespace-nowrap"
            >
              <span>Open Merchant POS</span>
            </button>
          </motion.div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 4: PURE BLACK 4-COLUMN EXPRESSIVE BENTO (Access Cash rhythm)
         ========================================================================= */}
      <section
        id="offline-bento"
        ref={registerSection(3, 'dark')}
        className="bg-black text-white py-24 px-5 sm:px-8 border-t border-white/[0.06]"
      >
        <div className="w-full max-w-[1320px] mx-auto flex flex-col gap-12">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div className="max-w-lg">
              <h2 className="cash-display text-[36px] sm:text-[46px] text-white">
                Pay anywhere connectivity fails
              </h2>
              <p className="text-sm sm:text-[15px] text-white/65 mt-3 leading-relaxed">
                Online merchants settle in seconds. Dual-offline terminals queue locally in
                IndexedDB and batch settle in one transaction.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenApp('queue')}
              className="self-start sm:self-end inline-flex items-center gap-2 rounded-full border border-white/30 hover:border-white hover:bg-white hover:text-black active:scale-[0.98] text-white px-5 py-2.5 text-sm font-medium transition-all cursor-pointer whitespace-nowrap"
            >
              <span>Inspect Queue</span>
            </button>
          </div>

          {/* 4 Visually Diverse Squircle Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 min-[840px]:grid-cols-4 gap-5">
            {/* Tile 1: Electric Green with crisp white pill */}
            <motion.div
              initial={reduceMotion ? false : { opacity: 0.01, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.04 }}
              transition={{ duration: 0.35 }}
              className="flex flex-col gap-3.5"
            >
              <div className="aspect-square rounded-[28px] bg-[#00E013] p-5 flex items-center justify-center relative overflow-hidden">
                <div className="rounded-full bg-white text-black px-6 py-3 text-2xl lg:text-4xl font-semibold tabular-mono tracking-tight shadow-sm whitespace-nowrap">
                  186 B
                </div>
                <span className="absolute bottom-4 right-4 w-7 h-7 rounded-full border border-black/25 text-black/70 flex items-center justify-center">
                  <QrCode size={14} weight="bold" />
                </span>
              </div>
              <p className="text-sm text-white/80 leading-snug max-w-[240px]">
                Fixed 186-byte binary packet keeps QR density clean under dim lighting
              </p>
            </motion.div>

            {/* Tile 2: Pure White with Pixelated Dot-Matrix Graphic */}
            <motion.div
              initial={reduceMotion ? false : { opacity: 0.01, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.04 }}
              transition={{ duration: 0.35, delay: 0.05 }}
              className="flex flex-col gap-3.5"
            >
              <div className="aspect-square rounded-[28px] bg-white flex items-center justify-center overflow-hidden">
                <PixelZeroGasMatrix />
              </div>
              <p className="text-sm text-white/80 leading-snug max-w-[240px]">
                Zero gas tokens and zero ERC-20 approve steps for offline buyers
              </p>
            </motion.div>

            {/* Tile 3: Editorial Studio Canvas Tote Photograph */}
            <motion.div
              initial={reduceMotion ? false : { opacity: 0.01, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.04 }}
              transition={{ duration: 0.35, delay: 0.1 }}
              className="flex flex-col gap-3.5"
            >
              <div className="aspect-square rounded-[28px] overflow-hidden bg-[#161616]">
                <img
                  src={`${base}images/glyph-offline-studio.jpg`}
                  alt="Electric green canvas tote printed with PAY OFFLINE ZERO GAS 186 BYTES"
                  className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                />
              </div>
              <p className="text-sm text-white/80 leading-snug max-w-[240px]">
                Works in full Airplane Mode across flights, festivals, and rural markets
              </p>
            </motion.div>

            {/* Tile 4: Kinetic Blurred Green + Crisp Floating Notification Toast */}
            <motion.div
              initial={reduceMotion ? false : { opacity: 0.01, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.04 }}
              transition={{ duration: 0.35, delay: 0.15 }}
              className="flex flex-col gap-3.5"
            >
              <div
                className="aspect-square rounded-[28px] p-5 flex items-center justify-center relative overflow-hidden"
                style={{
                  background:
                    'radial-gradient(circle at 20% 20%, #00E013 0%, #9BF9A2 42%, #00C811 85%)',
                }}
              >
                <div className="w-full rounded-2xl bg-white text-black px-4 py-3.5 shadow-[0_14px_36px_rgba(0,0,0,0.18)] flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#00E013] text-black flex items-center justify-center shrink-0">
                    <Stack size={18} weight="bold" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-black truncate">
                      Batch settled · 2 ok
                    </div>
                    <div className="text-[11px] text-black/55 truncate">
                      1 cancelled isolated · 1s ago
                    </div>
                  </div>
                </div>
              </div>
              <p className="text-sm text-white/80 leading-snug max-w-[240px]">
                Fault-isolated <code className="tabular-mono text-[#00E013]">settleBatch</code>{' '}
                never reverts valid payments
              </p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 5: PURE WHITE TRUST CONTAINER & LIVE QDAY ON-CHAIN PROOF
         ========================================================================= */}
      <section
        id="security"
        ref={registerSection(4, 'light')}
        className="bg-white text-black py-24 px-5 sm:px-8"
      >
        <div className="w-full max-w-[1320px] mx-auto flex flex-col gap-16">
          {/* Light Rounded Security/Trust Container (mirrors Cash App banking trust card) */}
          <div className="rounded-[32px] bg-[#F5F6F7] border border-black/[0.05] p-8 sm:p-12">
            <h2 className="cash-display text-[32px] sm:text-[42px] text-black mb-10">
              Built natively for QDay Aevum
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-7">
              {[
                {
                  icon: Fingerprint,
                  text: 'Deterministic Commitment Nonce cryptographically locks merchant, max fee, memo hash, and salt into one signature.',
                },
                {
                  icon: ShieldCheck,
                  text: 'On-chain replay protection via tUSD8 authorizationState, router cancelledNonces, and local POS deduplication.',
                },
                {
                  icon: Clock,
                  text: '5-minute offline clock-skew grace window (validAfter = now - 300s) prevents mobile clock drift from breaking settlement.',
                },
                {
                  icon: LockSimple,
                  text: 'Isolated low-balance Pocket Keys with 0-gas EIP-3009 sweep and pre-settlement cancelAuthorization.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.text} className="flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-[#00E013]/20 text-[#00990D] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon size={19} weight="bold" />
                    </div>
                    <p className="text-sm sm:text-[15px] text-black/80 leading-relaxed max-w-[46ch]">
                      {item.text}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Testnet Proof Split (mirrors Cash App Savings circular progress ring) */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 items-center">
            <div className="md:col-span-6 flex flex-col items-start gap-5">
              <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-black/50">
                LIVE ON QDAY AEVUM TESTNET · CHAIN 44005
              </div>
              <h3 className="cash-display text-[34px] sm:text-[44px] text-black">
                Verified on-chain,
                <br />
                ready to inspect
              </h3>
              <p className="text-[15px] text-[#4B5563] leading-relaxed max-w-[48ch]">
                <code className="tabular-mono text-black bg-[#F2F3F4] px-1.5 py-0.5 rounded">
                  GlyphRouter.sol
                </code>{' '}
                is deployed and source-verified on QDay Aevum Explorer with live single settlement,
                fault-isolated batching, 0-gas cancellation, and refund transactions.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenApp('receipts')}
                  className="inline-flex items-center gap-2 rounded-full bg-black hover:bg-[#1C1C1C] active:scale-[0.98] text-white px-5 py-2.5 text-sm font-medium transition-all cursor-pointer whitespace-nowrap"
                >
                  <span>Inspect Live Receipts</span>
                  <ArrowRight size={14} weight="bold" />
                </button>
                <a
                  href={explorerAddressUrl(
                    QDAY_AEVUM_TESTNET.explorerUrl,
                    QDAY_AEVUM_TESTNET.routerAddress
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/20 hover:border-black text-black px-5 py-2.5 text-sm font-medium transition-all whitespace-nowrap"
                >
                  <span>Verified Contract</span>
                  <ArrowUpRight size={14} weight="bold" />
                </a>
              </div>
            </div>

            {/* Dark Circular Ring Card (mirrors Cash App Savings phone screen) */}
            <div className="md:col-span-6 flex justify-center md:justify-end">
              <div className="w-full max-w-[420px] rounded-[34px] bg-black text-white p-6 sm:p-7 border border-black/10 shadow-[0_24px_60px_rgba(0,0,0,0.14)] flex flex-col gap-6">
                <div className="flex items-center justify-between text-xs text-white/60">
                  <span className="font-medium text-white">Verification Matrix</span>
                  <span className="tabular-mono text-[#00E013]">Block 5310389</span>
                </div>

                {/* Circular Verification Ring */}
                <div className="flex items-center justify-center py-2">
                  <div className="relative w-44 h-44 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                      <circle
                        cx="60"
                        cy="60"
                        r="50"
                        fill="none"
                        stroke="rgba(255,255,255,0.12)"
                        strokeWidth="6"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r="50"
                        fill="none"
                        stroke="#00E013"
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray="314"
                        strokeDashoffset="0"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-3xl font-semibold tabular-sans text-white">13 / 13</span>
                      <span className="text-[11px] text-white/60 mt-0.5">Foundry + QDay Fork</span>
                    </div>
                  </div>
                </div>

                {/* Live Tx Rows */}
                <div className="flex flex-col divide-y divide-white/[0.08]">
                  {LIVE_PROOF_TXS.map((item) => (
                    <a
                      key={item.tx}
                      href={explorerTxUrl(QDAY_AEVUM_TESTNET.explorerUrl, item.tx)}
                      target="_blank"
                      rel="noreferrer"
                      className="py-2.5 flex items-center justify-between gap-3 group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-[#00E013] shrink-0" />
                        <span className="text-xs font-medium text-white group-hover:text-[#00E013] transition-colors truncate">
                          {item.label}
                        </span>
                      </div>
                      <div className="inline-flex items-center gap-1.5 text-[11px] tabular-mono text-white/55 shrink-0">
                        <span>{item.detail}</span>
                        <ArrowUpRight size={12} className="group-hover:text-[#00E013]" />
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 6: PURE BLACK SCULPTURAL QR FOOTER (Cash App iconic footer)
         ========================================================================= */}
      <footer
        ref={registerSection(5, 'dark')}
        className="bg-black text-white pt-16 pb-14 px-5 sm:px-8 border-t border-white/[0.08]"
      >
        <div className="w-full max-w-[1320px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-12 items-start">
          {/* Left 6 cols: Massive Sculptural Live-Scannable PWA QR */}
          <div className="md:col-span-6 flex flex-col sm:flex-row items-start sm:items-end gap-6">
            <div className="rounded-[24px] border border-white/15 bg-black p-4 shrink-0">
              {footerQrDataUrl ? (
                <img
                  src={footerQrDataUrl}
                  alt="Scan to open Glyph Offline-First PWA on mobile"
                  width={216}
                  height={216}
                  className="w-[180px] h-[180px] sm:w-[216px] sm:h-[216px] block"
                  style={{ imageRendering: 'pixelated' }}
                />
              ) : (
                <div className="w-[180px] h-[180px] bg-white/10 rounded-xl" />
              )}
            </div>
            <div className="flex flex-col gap-2 max-w-[240px]">
              <div className="inline-flex items-center gap-2">
                <img
                  src={`${base}icons/icon.svg`}
                  alt="Glyph"
                  className="w-7 h-7 rounded-lg"
                />
                <span className="text-sm font-medium text-white">Glyph Protocol v1.0</span>
              </div>
              <p className="text-xs text-white/55 leading-relaxed">
                Scan with your phone camera to open the HTTPS PWA, cache assets, and sign payments
                in Airplane Mode.
              </p>
            </div>
          </div>

          {/* Right 6 cols: Clean 2-Column Navigation + Network Metadata */}
          <div className="md:col-span-6 grid grid-cols-2 sm:grid-cols-3 gap-8 text-xs">
            <div className="flex flex-col gap-3">
              <div className="text-white/40 font-medium">Terminal</div>
              <button
                type="button"
                onClick={() => onOpenApp('pay')}
                className="text-left text-white/80 hover:text-[#00E013] transition-colors cursor-pointer"
              >
                Pay Offline
              </button>
              <button
                type="button"
                onClick={() => onOpenApp('pos')}
                className="text-left text-white/80 hover:text-[#00E013] transition-colors cursor-pointer"
              >
                Merchant POS
              </button>
              <button
                type="button"
                onClick={() => onOpenApp('queue')}
                className="text-left text-white/80 hover:text-[#00E013] transition-colors cursor-pointer"
              >
                Batch Queue
              </button>
              <button
                type="button"
                onClick={() => onOpenApp('receipts')}
                className="text-left text-white/80 hover:text-[#00E013] transition-colors cursor-pointer"
              >
                Receipt Audit
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div className="text-white/40 font-medium">Resources</div>
              <a
                href={explorerAddressUrl(
                  QDAY_AEVUM_TESTNET.explorerUrl,
                  QDAY_AEVUM_TESTNET.routerAddress
                )}
                target="_blank"
                rel="noreferrer"
                className="text-white/80 hover:text-[#00E013] transition-colors"
              >
                Verified GlyphRouter
              </a>
              <a
                href={explorerAddressUrl(
                  QDAY_AEVUM_TESTNET.explorerUrl,
                  QDAY_AEVUM_TESTNET.tokenAddress
                )}
                target="_blank"
                rel="noreferrer"
                className="text-white/80 hover:text-[#00E013] transition-colors"
              >
                tUSD8 Proxy
              </a>
              <a
                href="https://github.com/moudybk1/glyph"
                target="_blank"
                rel="noreferrer"
                className="text-white/80 hover:text-[#00E013] transition-colors"
              >
                GitHub Source
              </a>
              <a
                href="https://explorer-test.qday.info"
                target="_blank"
                rel="noreferrer"
                className="text-white/80 hover:text-[#00E013] transition-colors"
              >
                QDay Explorer
              </a>
            </div>

            <div className="col-span-2 sm:col-span-1 flex flex-col gap-2 text-white/50">
              <div className="text-white/40 font-medium">Network</div>
              <div className="tabular-mono text-white/80">QDay Aevum 44005</div>
              <div className="tabular-mono break-all text-[11px]">
                0x7cf9...98d6
              </div>
              <div className="text-[11px] pt-2 text-white/40">
                MIT Open Source · Aevum Builder Challenge #1
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

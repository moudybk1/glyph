import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  AirplaneTilt,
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
import {
  AnimatedCounter,
  CASH_EASE,
  HEAVY_SPRING,
  InteractiveTiltStage,
  KineticPillButton,
  MaskedHeadline,
  TACTILE_SPRING,
} from './MotionPrimitives';

interface LandingPageProps {
  onOpenApp: (tab?: TabId) => void;
  onSurfaceToneChange: (tone: HeaderSurfaceTone) => void;
}

const LIVE_PWA_URL = 'https://moudybk1.github.io/glyph/';

/**
 * Exact 255-character (7-char prefix + 248-char base64url = 186 raw bytes) sample glyph1: QR payload
 * matching the true optical density of a real offline EIP-3009 authorization.
 */
const SAMPLE_GLYPH_QR =
  'glyph1:AV92R4ZIvyWaixhP5gcGQqkYlOs2G3K0k5M8x1C4bA0AAAB9e0AAJxAAZxm9qGZrG8m0rV2o8E0v5n2Y1W4Q8x9P3K6L2M7N4R5T8V1X3Z6B9D2F5H8J1L4N7P0R3T6V9X2Z5B8D1F4H7J0L3N6P9R2T5V8X1Z4B7D0F3H6J9L2N5P8R1T4V7X0Z3B6D9F2H5J8L1N4P7R0T3V6X9Z2B5D8F1H4J7L0N3P6R9T2V5X8Z1B4D7F0H3J6L9';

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
 * Choreographed dot-matrix "0 $ 0" sculptural graphic echoing Cash App's monochrome "$$$" tile.
 * Each pixel pops in along a diagonal wave when scrolled into view and pulses cleanly on hover.
 */
function PixelZeroGasMatrix() {
  const reduceMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const inView = useInView(containerRef, { once: true, amount: 0.25 });

  const glyphs = [
    ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
    ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
    ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  ];

  return (
    <div
      ref={containerRef}
      className="w-full h-full flex items-center justify-center gap-4 px-6"
      aria-hidden="true"
    >
      {glyphs.map((rows, gIdx) => (
        <div key={gIdx} className="grid grid-cols-5 gap-1.5">
          {rows.flatMap((row, rIdx) =>
            row.split('').map((bit, cIdx) => {
              const lit = bit === '1';
              const waveDelay = (gIdx * 5 + rIdx + cIdx) * 0.018;
              return lit ? (
                <motion.span
                  key={`${rIdx}-${cIdx}`}
                  initial={reduceMotion ? false : { scale: 0, opacity: 0 }}
                  animate={inView || reduceMotion ? { scale: 1, opacity: 1 } : undefined}
                  transition={{
                    type: 'spring',
                    stiffness: 420,
                    damping: 22,
                    delay: waveDelay,
                  }}
                  className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-[2.5px] bg-black group-hover:bg-[#00B810] transition-colors duration-300"
                />
              ) : (
                <span key={`${rIdx}-${cIdx}`} className="w-2 h-2 sm:w-2.5 sm:h-2.5" />
              );
            })
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * Animated SVG verification ring that physically draws 0% -> 100% when scrolled into view,
 * synchronized with the rolling 0 -> 13 numeric counter.
 */
function AnimatedVerificationRing() {
  const reduceMotion = useReducedMotion();
  const ringRef = useRef<HTMLDivElement>(null);
  const inView = useInView(ringRef, { once: true, amount: 0.3 });

  return (
    <div ref={ringRef} className="flex items-center justify-center py-2">
      <div className="relative w-44 h-44 flex items-center justify-center">
        {/* Subtle ambient emerald halo behind the ring */}
        <motion.div
          aria-hidden="true"
          initial={reduceMotion ? false : { opacity: 0, scale: 0.8 }}
          animate={inView || reduceMotion ? { opacity: 1, scale: 1 } : undefined}
          transition={{ duration: 0.9, ease: CASH_EASE }}
          className="pointer-events-none absolute inset-4 rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(0,224,19,0.22) 0%, rgba(0,224,19,0) 70%)',
          }}
        />
        <svg className="w-full h-full -rotate-90 relative z-10" viewBox="0 0 120 120">
          <circle
            cx="60"
            cy="60"
            r="50"
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="6"
          />
          <motion.circle
            cx="60"
            cy="60"
            r="50"
            fill="none"
            stroke="#00E013"
            strokeWidth="6"
            strokeLinecap="round"
            initial={reduceMotion ? false : { pathLength: 0, opacity: 0.25 }}
            animate={inView || reduceMotion ? { pathLength: 1, opacity: 1 } : undefined}
            transition={{ duration: 1.25, ease: CASH_EASE, delay: 0.12 }}
          />
        </svg>
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center text-center">
          <span className="text-3xl font-semibold tabular-sans text-white">
            <AnimatedCounter to={13} duration={1.15} /> / 13
          </span>
          <span className="text-[11px] text-white/60 mt-0.5">Foundry + QDay Fork</span>
        </div>
      </div>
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
  const heroSectionRef = useRef<HTMLElement>(null);
  const verifySectionRef = useRef<HTMLElement>(null);
  const cardsSectionRef = useRef<HTMLElement>(null);
  const bentoSectionRef = useRef<HTMLElement>(null);

  // Scroll-scrubbed parallax physics for each flagship chapter (GPU transforms only)
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroSectionRef,
    offset: ['start start', 'end start'],
  });
  const smoothHeroScroll = useSpring(heroScroll, { stiffness: 120, damping: 24, mass: 0.35 });
  const heroPhoneY = useTransform(smoothHeroScroll, [0, 1], [0, -54]);
  const heroPhoneScale = useTransform(smoothHeroScroll, [0, 1], [1, 0.95]);
  const heroTextY = useTransform(smoothHeroScroll, [0, 1], [0, -24]);

  const { scrollYProgress: verifyScroll } = useScroll({
    target: verifySectionRef,
    offset: ['start end', 'end start'],
  });
  const smoothVerifyScroll = useSpring(verifyScroll, { stiffness: 110, damping: 24, mass: 0.4 });
  const verifyPhoneY = useTransform(smoothVerifyScroll, [0, 0.5, 1], [48, 0, -40]);
  const verifyPhoneScale = useTransform(smoothVerifyScroll, [0, 0.48, 1], [0.94, 1.02, 0.97]);
  const verifyHaloScale = useTransform(smoothVerifyScroll, [0, 0.5, 1], [0.82, 1.12, 0.92]);

  const { scrollYProgress: cardsScroll } = useScroll({
    target: cardsSectionRef,
    offset: ['start end', 'end start'],
  });
  const smoothCardsScroll = useSpring(cardsScroll, { stiffness: 105, damping: 24, mass: 0.4 });
  const cardsY = useTransform(smoothCardsScroll, [0, 0.5, 1], [46, 0, -34]);
  const cardsScale = useTransform(smoothCardsScroll, [0, 0.5, 1], [0.85, 1.04, 0.97]);
  const cardsRotate = useTransform(smoothCardsScroll, [0, 0.5, 1], [-5, 1.5, 5]);

  const { scrollYProgress: bentoScroll } = useScroll({
    target: bentoSectionRef,
    offset: ['start end', 'end start'],
  });
  const smoothBentoScroll = useSpring(bentoScroll, { stiffness: 115, damping: 24, mass: 0.4 });
  const toteScale = useTransform(smoothBentoScroll, [0, 0.55, 1], [1.14, 1.02, 1.08]);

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
    }, 4000);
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

  const registerSection = (
    index: number,
    tone: HeaderSurfaceTone,
    extraRef?: React.MutableRefObject<HTMLElement | null>
  ) => (el: HTMLElement | null) => {
    sectionRefs.current[index] = { el, tone };
    if (extraRef) {
      extraRef.current = el;
    }
  };

  const base = import.meta.env.BASE_URL;

  return (
    <div className="w-full overflow-x-clip">
      {/* =========================================================================
          SECTION 1: FULL-BLEED ELECTRIC GREEN HERO (Cash App 3-col + Scroll Depth)
         ========================================================================= */}
      <section
        ref={registerSection(0, 'green', heroSectionRef)}
        className="relative min-h-[100dvh] bg-[#00E013] text-black pt-20 pb-10 px-5 sm:px-8 flex items-center"
      >
        <div className="w-full max-w-[1320px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-8 items-center">
          {/* Left Column: Masked Line-by-Line Display Headline */}
          <motion.div
            style={reduceMotion ? undefined : { y: heroTextY }}
            className="md:col-span-4 order-1 text-left will-change-transform"
          >
            <MaskedHeadline
              as="h1"
              immediate
              delay={0.04}
              lines={['The way offline', 'money should work']}
              className="cash-display text-[40px] md:text-[38px] lg:text-[50px] xl:text-[56px] text-black"
            />
          </motion.div>

          {/* Center Column: Interactive 3D-Tilt Live Glyph iPhone Centerpiece */}
          <motion.div
            style={reduceMotion ? undefined : { y: heroPhoneY, scale: heroPhoneScale }}
            initial={reduceMotion ? false : { opacity: 0, y: 34, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.85, ease: CASH_EASE, delay: 0.08 }}
            className="md:col-span-4 order-3 md:order-2 flex justify-center will-change-transform"
          >
            <InteractiveTiltStage
              maxTilt={6}
              glareTone="light"
              className="w-full max-w-[280px] lg:max-w-[308px]"
            >
              {/* Double-Bezel machined device casing */}
              <div className="relative rounded-[42px] bg-black/[0.06] p-1.5 ring-1 ring-black/10 shadow-[0_30px_70px_rgba(0,0,0,0.18)]">
                <div className="relative rounded-[36px] bg-white p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                  {/* Status Bar */}
                  <div className="flex items-center justify-between px-3 pt-1 pb-3 text-[11px] font-semibold text-black">
                    <span>9:41</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-black text-[#00E013] px-2 py-0.5 text-[10px] font-medium">
                      <AirplaneTilt size={11} weight="fill" />
                      <span>Airplane Mode</span>
                    </span>
                  </div>

                  {/* Spring Sliding Capsule Pill Toggle (Pocket Key <-> 186 B QR) */}
                  <div className="grid grid-cols-2 gap-1.5 rounded-full bg-[#F2F3F4] p-1 mb-2.5">
                    {(
                      [
                        { idx: 0 as const, label: 'Pocket Key' },
                        { idx: 1 as const, label: '186 B QR' },
                      ] as const
                    ).map((opt) => {
                      const active = heroScreen === opt.idx;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => setHeroScreen(opt.idx)}
                          className={`relative rounded-full py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            active ? 'text-white' : 'text-black/75 hover:text-black'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="hero-phone-mode-pill"
                              transition={TACTILE_SPRING}
                              className="absolute inset-0 rounded-full bg-black"
                            />
                          )}
                          <span className="relative z-10">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Animated In-Phone Screen Switcher */}
                  <div className="overflow-hidden min-h-[304px]">
                    <AnimatePresence mode="wait" initial={false}>
                      {heroScreen === 0 ? (
                        <motion.div
                          key="screen-pocket"
                          initial={reduceMotion ? false : { opacity: 0, x: -18, scale: 0.98 }}
                          animate={{ opacity: 1, x: 0, scale: 1 }}
                          exit={reduceMotion ? undefined : { opacity: 0, x: 18, scale: 0.98 }}
                          transition={{ duration: 0.34, ease: CASH_EASE }}
                          className="flex flex-col gap-2.5"
                        >
                          {/* Air-Gap Status Bar Card */}
                          <div className="rounded-2xl bg-[#F5F6F7] px-3.5 py-2.5">
                            <div className="flex items-center justify-between text-[11px] mb-1.5">
                              <span className="inline-flex items-center gap-1.5 font-medium text-black">
                                <span className="relative flex h-2 w-2">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00E013] opacity-75" />
                                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00C811]" />
                                </span>
                                Air-Gapped Ready
                              </span>
                              <span className="tabular-mono text-black/55">0 RPC</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-black/10 overflow-hidden">
                              <motion.div
                                initial={reduceMotion ? false : { scaleX: 0 }}
                                animate={{ scaleX: 1 }}
                                transition={{ duration: 0.85, ease: CASH_EASE, delay: 0.12 }}
                                style={{ transformOrigin: 'left center' }}
                                className="h-full w-4/5 rounded-full bg-[#00E013]"
                              />
                            </div>
                          </div>

                          {/* Pocket Balance Card */}
                          <div className="rounded-2xl bg-[#F5F6F7] p-3.5 flex items-center justify-between">
                            <div>
                              <div className="text-[11px] text-black/55 font-medium">
                                Pocket Balance
                              </div>
                              <div className="text-2xl font-semibold tabular-sans tracking-tight text-black mt-0.5">
                                250.00
                              </div>
                              <div className="text-[11px] text-black/55 mt-0.5">
                                tUSD8 · QDay 44005
                              </div>
                            </div>
                            <motion.div
                              whileHover={reduceMotion ? undefined : { rotate: 12, scale: 1.06 }}
                              transition={TACTILE_SPRING}
                              className="w-11 h-11 rounded-full border-2 border-[#00E013] flex items-center justify-center text-black font-semibold text-xs tabular-mono"
                            >
                              $8
                            </motion.div>
                          </div>

                          {/* Recent Offline Auth Card */}
                          <div className="rounded-2xl bg-[#F5F6F7] p-3.5 flex flex-col gap-2">
                            <div className="text-[11px] font-medium text-black/55">
                              Offline Queue
                            </div>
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
                              <div className="text-lg font-medium tabular-mono text-[#00E013]">
                                18 ms
                              </div>
                            </div>
                            <span className="text-[11px] tabular-mono px-2.5 py-1 rounded-full bg-white/10 text-white">
                              186 bytes
                            </span>
                          </div>
                        </motion.div>
                      ) : (
                        <motion.div
                          key="screen-qr"
                          initial={reduceMotion ? false : { opacity: 0, x: 18, scale: 0.98 }}
                          animate={{ opacity: 1, x: 0, scale: 1 }}
                          exit={reduceMotion ? undefined : { opacity: 0, x: -18, scale: 0.98 }}
                          transition={{ duration: 0.34, ease: CASH_EASE }}
                          className="flex flex-col gap-2.5"
                        >
                          <div className="rounded-2xl bg-black text-white p-3.5 flex flex-col items-center gap-2.5">
                            <div className="w-full flex items-center justify-between text-[11px]">
                              <span className="text-white/70 font-medium">glyph1: Payment QR</span>
                              <span className="tabular-mono text-[#00E013]">EC Level M</span>
                            </div>
                            <div className="relative bg-white p-2.5 rounded-xl overflow-hidden">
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
                              {/* Optical laser sweep animation across the live QR matrix */}
                              {heroMotionPlaying && !reduceMotion && (
                                <motion.div
                                  aria-hidden="true"
                                  initial={{ y: -8 }}
                                  animate={{ y: 180 }}
                                  transition={{
                                    duration: 2.1,
                                    repeat: Infinity,
                                    repeatType: 'reverse',
                                    ease: 'easeInOut',
                                  }}
                                  className="pointer-events-none absolute inset-x-1 top-0 h-[2px] bg-[#00E013] shadow-[0_0_12px_2px_rgba(0,224,19,0.85)]"
                                />
                              )}
                            </div>
                            <div className="w-full flex items-center justify-between text-[11px] tabular-mono text-white/75 pt-0.5">
                              <span>10.00 tUSD8</span>
                              <span className="text-[#00E013]">186 B · 0 gas</span>
                            </div>
                          </div>

                          <div className="rounded-2xl bg-[#F5F6F7] px-3.5 py-3 flex items-center justify-between">
                            <div className="text-xs font-medium text-black">Commitment Nonce</div>
                            <span className="text-[11px] tabular-mono text-black/65">
                              0x293b...403b
                            </span>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Cash App circular pause/play motion toggle */}
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.92 }}
                    transition={TACTILE_SPRING}
                    onClick={() => setHeroMotionPlaying((v) => !v)}
                    aria-label={heroMotionPlaying ? 'Pause hero preview' : 'Play hero preview'}
                    className="absolute -bottom-3 -right-3 z-30 w-8 h-8 rounded-full bg-white border border-black/15 text-black shadow-md flex items-center justify-center cursor-pointer"
                  >
                    {heroMotionPlaying ? (
                      <Pause size={12} weight="fill" />
                    ) : (
                      <Play size={12} weight="fill" />
                    )}
                  </motion.button>
                </div>
              </div>
            </InteractiveTiltStage>
          </motion.div>

          {/* Right Column: Concise Subtext + Kinetic Button-in-Button CTA */}
          <motion.div
            style={reduceMotion ? undefined : { y: heroTextY }}
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.72, ease: CASH_EASE, delay: 0.18 }}
            className="md:col-span-4 order-2 md:order-3 flex flex-col items-start gap-5 max-w-[320px] md:justify-self-end will-change-transform"
          >
            <p className="text-[15px] leading-relaxed text-black/85">
              Sign tUSD8 payments in full Airplane Mode with zero gas and zero approve, then settle
              instantly on QDay Aevum.
            </p>
            <KineticPillButton variant="white" onClick={() => onOpenApp('pay')}>
              Open App
            </KineticPillButton>
          </motion.div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 2: PURE WHITE CENTERPIECE STOP (Scroll-Scrubbed POS Verify)
         ========================================================================= */}
      <section
        id="protocol"
        ref={registerSection(1, 'light', verifySectionRef)}
        className="relative min-h-[88dvh] scroll-mt-16 bg-white text-black py-24 md:py-32 px-5 sm:px-8 flex flex-col justify-center"
      >
        <div className="w-full max-w-[1320px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          {/* Left Masked Display Headline */}
          <div className="md:col-span-4 relative z-10">
            <MaskedHeadline
              as="h2"
              lines={['Sign, scan, and', 'verify with zero', 'internet']}
              className="cash-display text-[36px] md:text-[36px] lg:text-[46px] text-black"
            />
          </div>

          {/* Center Scroll-Scrubbed Floating Verification Device */}
          <motion.div
            style={reduceMotion ? undefined : { y: verifyPhoneY, scale: verifyPhoneScale }}
            className="md:col-span-4 flex justify-center relative z-0 will-change-transform"
          >
            {/* Breathing Cash-style ambient radial halo */}
            <motion.div
              style={reduceMotion ? undefined : { scale: verifyHaloScale }}
              className="pointer-events-none absolute -inset-6 rounded-full opacity-90 will-change-transform"
              aria-hidden="true"
            >
              <div
                className="w-full h-full rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, rgba(0,224,19,0.16) 0%, rgba(0,224,19,0.05) 46%, rgba(255,255,255,0) 70%)',
                }}
              />
            </motion.div>

            <InteractiveTiltStage
              maxTilt={5}
              glareTone="green"
              className="w-full max-w-[300px]"
            >
              <div className="relative rounded-[42px] bg-black/[0.04] p-1.5 ring-1 ring-black/[0.07] shadow-[0_28px_64px_rgba(0,0,0,0.10)]">
                <div className="relative rounded-[36px] bg-white overflow-hidden">
                  {/* Deep dark top header inside phone */}
                  <div className="bg-gradient-to-b from-[#07260B] via-[#0B3B12] to-[#0A0A0A] text-white px-5 pt-5 pb-7">
                    <div className="flex items-center justify-between text-[11px] text-white/75 mb-4">
                      <span className="font-semibold">POS Verify</span>
                      <span className="tabular-mono text-[#00E013]">0 RPC</span>
                    </div>
                    <div className="rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2.5 flex items-center justify-between">
                      <span className="text-xs font-medium">Deterministic Nonce</span>
                      <span className="tabular-mono text-[11px] text-[#00E013]">EIP-3009</span>
                    </div>
                  </div>

                  {/* White bottom verification sheet with staggered cryptographic checks */}
                  <div className="-mt-4 rounded-t-[24px] bg-white px-5 pt-5 pb-6 flex flex-col gap-3.5">
                    <div>
                      <div className="text-[11px] text-black/50">Incoming payment</div>
                      <div className="text-3xl font-semibold tabular-sans tracking-tight text-black">
                        25.00 <span className="text-sm font-medium text-black/50">tUSD8</span>
                      </div>
                    </div>

                    <motion.div
                      initial={reduceMotion ? false : { scale: 0.92, opacity: 0 }}
                      whileInView={{ scale: 1, opacity: 1 }}
                      viewport={{ once: true, amount: 0.25 }}
                      transition={HEAVY_SPRING}
                      className="relative overflow-hidden rounded-2xl bg-[#00E013]/15 border border-[#00E013]/45 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-black"
                    >
                      <ShieldCheck size={17} weight="fill" className="text-[#00B810] shrink-0" />
                      <span>CRYPTOGRAPHICALLY VERIFIED</span>
                      {!reduceMotion && (
                        <motion.span
                          aria-hidden="true"
                          initial={{ x: '-120%' }}
                          whileInView={{ x: '220%' }}
                          viewport={{ once: true, amount: 0.3 }}
                          transition={{ duration: 1.1, ease: CASH_EASE, delay: 0.35 }}
                          className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                        />
                      )}
                    </motion.div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] tabular-mono">
                      {['ecrecover OK', 'Merchant OK', 'TTL Valid', 'Nonce Unique'].map(
                        (label, idx) => (
                          <motion.div
                            key={label}
                            initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.92 }}
                            whileInView={{ opacity: 1, y: 0, scale: 1 }}
                            viewport={{ once: true, amount: 0.2 }}
                            transition={{
                              type: 'spring',
                              stiffness: 360,
                              damping: 24,
                              delay: 0.14 + idx * 0.075,
                            }}
                            className="rounded-xl bg-[#F5F6F7] px-2.5 py-2 flex items-center gap-1.5"
                          >
                            <Check size={12} weight="bold" className="text-[#00B810]" />
                            <span>{label}</span>
                          </motion.div>
                        )
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </InteractiveTiltStage>
          </motion.div>

          {/* Right Copy + Kinetic Outlined Pill CTA */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.65, ease: CASH_EASE, delay: 0.1 }}
            className="md:col-span-4 relative z-10 flex flex-col items-start gap-5 max-w-[330px] md:justify-self-end"
          >
            <p className="text-[15px] leading-relaxed text-[#4B5563]">
              Every payment binds merchant address, relayer fee ceiling, memo hash, and 128-bit salt
              into one EIP-3009 commitment nonce. No relayer can tamper with terms.
            </p>
            <KineticPillButton variant="outline-dark" onClick={() => onOpenApp('pay')}>
              Try Pay Terminal
            </KineticPillButton>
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
            className="text-[11px] text-black/45 hover:text-black underline underline-offset-2 transition-colors"
          >
            *Verified live on QDay Aevum Block 5310389
          </a>
        </div>
      </section>

      {/* =========================================================================
          SECTION 3: PURE BLACK FANNED CARDS (Scroll-Scrubbed 3D Bloom & Rotate)
         ========================================================================= */}
      <section
        ref={registerSection(2, 'dark', cardsSectionRef)}
        className="relative min-h-[88dvh] bg-black text-white py-24 md:py-32 px-5 sm:px-8 flex items-center"
      >
        <div className="w-full max-w-[1320px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          {/* Left Masked Display Headline */}
          <div className="md:col-span-4">
            <MaskedHeadline
              as="h2"
              lines={['Air-gapped keys', 'built for real-world', 'POS rails']}
              className="cash-display text-[36px] md:text-[36px] lg:text-[46px] text-white"
            />
          </div>

          {/* Center Scroll-Scrubbed Fanned Cards Studio Image */}
          <motion.div
            style={
              reduceMotion ? undefined : { y: cardsY, scale: cardsScale, rotate: cardsRotate }
            }
            className="md:col-span-4 flex justify-center will-change-transform"
          >
            <img
              src={`${base}images/glyph-cards-fan.jpg`}
              alt="Fanned stack of Glyph air-gapped payment cards"
              className="w-full max-w-[340px] lg:max-w-[390px] aspect-square object-contain select-none transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04]"
            />
          </motion.div>

          {/* Right Staggered 4 Bullets + Kinetic Outlined Pill CTA */}
          <div className="md:col-span-4 flex flex-col items-start gap-6 max-w-[330px] md:justify-self-end">
            <ul className="space-y-3 text-sm text-white/80">
              {[
                'Zero gas and zero approve required for buyers',
                'Compact 186-byte binary QR scans on any camera',
                '0-gas Pocket Key sweep & cancellation via EIP-3009',
                'Instant hybrid settle or dual-offline batching',
              ].map((bullet, idx) => (
                <motion.li
                  key={bullet}
                  initial={reduceMotion ? false : { opacity: 0, x: 16 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.55, ease: CASH_EASE, delay: 0.08 + idx * 0.07 }}
                  className="flex items-start gap-2.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00E013] mt-2 shrink-0" />
                  <span>{bullet}</span>
                </motion.li>
              ))}
            </ul>
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.55, ease: CASH_EASE, delay: 0.34 }}
            >
              <KineticPillButton variant="outline-light" onClick={() => onOpenApp('pos')}>
                Open Merchant POS
              </KineticPillButton>
            </motion.div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 4: PURE BLACK 4-COLUMN EXPRESSIVE BENTO (Bespoke Per-Tile Motion)
         ========================================================================= */}
      <section
        id="offline-bento"
        ref={registerSection(3, 'dark', bentoSectionRef)}
        className="relative scroll-mt-16 bg-black text-white py-24 md:py-32 px-5 sm:px-8 border-t border-white/[0.06]"
      >
        <div className="w-full max-w-[1320px] mx-auto flex flex-col gap-12">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div className="max-w-lg">
              <MaskedHeadline
                as="h2"
                lines={['Pay anywhere', 'connectivity fails']}
                className="cash-display text-[36px] sm:text-[46px] text-white"
              />
              <motion.p
                initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.6, ease: CASH_EASE, delay: 0.12 }}
                className="text-sm sm:text-[15px] text-white/65 mt-3 leading-relaxed"
              >
                Online merchants settle in seconds. Dual-offline terminals queue locally in
                IndexedDB and batch settle in one transaction.
              </motion.p>
            </div>
            <KineticPillButton
              variant="outline-light"
              onClick={() => onOpenApp('queue')}
              className="self-start sm:self-end"
            >
              Inspect Queue
            </KineticPillButton>
          </div>

          {/* 4 Visually Diverse Squircle Tiles (Deterministic Tailwind responsive cascade) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* Tile 1: Electric Green with Kinetic White Capsule & Ambient Sonar */}
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 26, scale: 0.96 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.12 }}
              transition={{ duration: 0.65, ease: CASH_EASE }}
              whileHover={reduceMotion ? undefined : { y: -6 }}
              className="group flex flex-col gap-3.5"
            >
              <div className="aspect-square rounded-[28px] bg-[#00E013] p-5 flex items-center justify-center relative overflow-hidden">
                {!reduceMotion && (
                  <motion.div
                    aria-hidden="true"
                    animate={{ scale: [0.85, 1.45], opacity: [0.35, 0] }}
                    transition={{ duration: 2.8, repeat: Infinity, ease: 'easeOut' }}
                    className="pointer-events-none absolute w-36 h-36 rounded-full border-2 border-black/25"
                  />
                )}
                <motion.div
                  whileHover={reduceMotion ? undefined : { scale: 1.07, rotate: -2 }}
                  transition={TACTILE_SPRING}
                  className="relative z-10 rounded-full bg-white text-black px-6 py-3 text-2xl xl:text-4xl font-semibold tabular-mono tracking-tight shadow-[0_12px_28px_rgba(0,0,0,0.12)] whitespace-nowrap"
                >
                  186 B
                </motion.div>
                <span className="absolute bottom-4 right-4 w-7 h-7 rounded-full border border-black/25 text-black/75 flex items-center justify-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:rotate-90">
                  <QrCode size={14} weight="bold" />
                </span>
              </div>
              <p className="text-sm text-white/80 leading-snug max-w-[240px]">
                Fixed 186-byte binary packet keeps QR density clean under dim lighting
              </p>
            </motion.div>

            {/* Tile 2: Pure White with Diagonal Wave Dot-Matrix Graphic */}
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 26, scale: 0.96 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.12 }}
              transition={{ duration: 0.65, ease: CASH_EASE, delay: 0.08 }}
              whileHover={reduceMotion ? undefined : { y: -6 }}
              className="group flex flex-col gap-3.5"
            >
              <div className="aspect-square rounded-[28px] bg-white flex items-center justify-center overflow-hidden">
                <PixelZeroGasMatrix />
              </div>
              <p className="text-sm text-white/80 leading-snug max-w-[240px]">
                Zero gas tokens and zero ERC-20 approve steps for offline buyers
              </p>
            </motion.div>

            {/* Tile 3: Editorial Studio Canvas Tote Photo with Scroll-Scrubbed Scale */}
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 26, scale: 0.96 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.12 }}
              transition={{ duration: 0.65, ease: CASH_EASE, delay: 0.16 }}
              whileHover={reduceMotion ? undefined : { y: -6 }}
              className="group flex flex-col gap-3.5"
            >
              <div className="aspect-square rounded-[28px] overflow-hidden bg-[#161616]">
                <motion.img
                  style={reduceMotion ? undefined : { scale: toteScale }}
                  src={`${base}images/glyph-offline-studio.jpg`}
                  alt="Electric green canvas tote printed with PAY OFFLINE ZERO GAS 186 BYTES"
                  className="w-full h-full object-cover will-change-transform transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
                />
              </div>
              <p className="text-sm text-white/80 leading-snug max-w-[240px]">
                Works in full Airplane Mode across flights, festivals, and rural markets
              </p>
            </motion.div>

            {/* Tile 4: Kinetic Blurred Green + Buoyant Floating Notification Toast */}
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 26, scale: 0.96 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.12 }}
              transition={{ duration: 0.65, ease: CASH_EASE, delay: 0.24 }}
              whileHover={reduceMotion ? undefined : { y: -6 }}
              className="group flex flex-col gap-3.5"
            >
              <div
                className="aspect-square rounded-[28px] p-5 flex items-center justify-center relative overflow-hidden"
                style={{
                  background:
                    'radial-gradient(circle at 20% 20%, #00E013 0%, #9BF9A2 42%, #00C811 85%)',
                }}
              >
                <motion.div
                  animate={reduceMotion ? undefined : { y: [0, -5, 0] }}
                  transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                  whileHover={reduceMotion ? undefined : { scale: 1.04, y: -6 }}
                  className="w-full rounded-2xl bg-white text-black px-4 py-3.5 shadow-[0_18px_40px_rgba(0,0,0,0.20)] flex items-center gap-3 will-change-transform"
                >
                  <div className="relative w-9 h-9 rounded-full bg-[#00E013] text-black flex items-center justify-center shrink-0">
                    <Stack size={18} weight="bold" />
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-black ring-2 ring-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-black truncate">
                      Batch settled · 2 ok
                    </div>
                    <div className="text-[11px] text-black/55 truncate">
                      1 cancelled isolated · 1s ago
                    </div>
                  </div>
                </motion.div>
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
          SECTION 5: PURE WHITE TRUST CONTAINER & ANIMATED LIVE QDAY ON-CHAIN PROOF
         ========================================================================= */}
      <section
        id="security"
        ref={registerSection(4, 'light')}
        className="scroll-mt-16 bg-white text-black py-24 md:py-32 px-5 sm:px-8"
      >
        <div className="w-full max-w-[1320px] mx-auto flex flex-col gap-20">
          {/* Double-Bezel Light Security/Trust Container */}
          <div className="rounded-[36px] bg-black/[0.03] p-2 ring-1 ring-black/[0.05]">
            <div className="rounded-[28px] bg-[#F5F6F7] p-8 sm:p-12">
              <MaskedHeadline
                as="h2"
                lines={['Built natively for QDay Aevum']}
                className="cash-display text-[32px] sm:text-[42px] text-black mb-10"
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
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
                ].map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <motion.div
                      key={item.text}
                      initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.15 }}
                      transition={{ duration: 0.55, ease: CASH_EASE, delay: idx * 0.08 }}
                      className="group flex items-start gap-3.5"
                    >
                      <motion.div
                        whileHover={reduceMotion ? undefined : { scale: 1.1, rotate: -4 }}
                        transition={TACTILE_SPRING}
                        className="w-10 h-10 rounded-xl bg-[#00E013]/20 text-[#008A0C] flex items-center justify-center shrink-0 mt-0.5"
                      >
                        <Icon size={20} weight="bold" />
                      </motion.div>
                      <p className="text-sm sm:text-[15px] text-black/80 leading-relaxed max-w-[46ch]">
                        {item.text}
                      </p>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Testnet Proof Split (Synchronized SVG Ring Draw + Counter) */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 items-center">
            <div className="md:col-span-6 flex flex-col items-start gap-5">
              <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-black/50">
                LIVE ON QDAY AEVUM TESTNET · CHAIN 44005
              </div>
              <MaskedHeadline
                as="h3"
                lines={['Verified on-chain,', 'ready to inspect']}
                className="cash-display text-[34px] sm:text-[44px] text-black"
              />
              <motion.p
                initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.6, ease: CASH_EASE, delay: 0.12 }}
                className="text-[15px] text-[#4B5563] leading-relaxed max-w-[48ch]"
              >
                <code className="tabular-mono text-black bg-[#F2F3F4] px-1.5 py-0.5 rounded">
                  GlyphRouter.sol
                </code>{' '}
                is deployed and source-verified on QDay Aevum Explorer with live single settlement,
                fault-isolated batching, 0-gas cancellation, and refund transactions.
              </motion.p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <KineticPillButton variant="black" onClick={() => onOpenApp('receipts')}>
                  Inspect Live Receipts
                </KineticPillButton>
                <motion.a
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  transition={TACTILE_SPRING}
                  href={explorerAddressUrl(
                    QDAY_AEVUM_TESTNET.explorerUrl,
                    QDAY_AEVUM_TESTNET.routerAddress
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="group inline-flex items-center gap-1.5 rounded-full border border-black/20 hover:border-black text-black px-5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap"
                >
                  <span>Verified Contract</span>
                  <ArrowUpRight
                    size={14}
                    weight="bold"
                    className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  />
                </motion.a>
              </div>
            </div>

            {/* Double-Bezel Dark Circular Verification Matrix Card */}
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 26, scale: 0.96 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.72, ease: CASH_EASE }}
              className="md:col-span-6 flex justify-center md:justify-end"
            >
              <div className="w-full max-w-[428px] rounded-[38px] bg-black/[0.06] p-1.5 ring-1 ring-black/10 shadow-[0_28px_70px_rgba(0,0,0,0.14)]">
                <div className="rounded-[32px] bg-black text-white p-6 sm:p-7 flex flex-col gap-6">
                  <div className="flex items-center justify-between text-xs text-white/60">
                    <span className="font-medium text-white">Verification Matrix</span>
                    <span className="tabular-mono text-[#00E013]">Block 5310389</span>
                  </div>

                  {/* Synchronized Drawing SVG Ring + Rolling 13 / 13 Counter */}
                  <AnimatedVerificationRing />

                  {/* Staggered Live Proof Tx Rows */}
                  <div className="flex flex-col divide-y divide-white/[0.08]">
                    {LIVE_PROOF_TXS.map((item, idx) => (
                      <motion.a
                        key={item.tx}
                        initial={reduceMotion ? false : { opacity: 0, x: -10 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true, amount: 0.1 }}
                        transition={{ duration: 0.45, ease: CASH_EASE, delay: 0.12 + idx * 0.06 }}
                        href={explorerTxUrl(QDAY_AEVUM_TESTNET.explorerUrl, item.tx)}
                        target="_blank"
                        rel="noreferrer"
                        className="py-2.5 flex items-center justify-between gap-3 group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-2 h-2 rounded-full bg-[#00E013] shrink-0 transition-transform duration-300 group-hover:scale-125" />
                          <span className="text-xs font-medium text-white group-hover:text-[#00E013] transition-colors truncate">
                            {item.label}
                          </span>
                        </div>
                        <div className="inline-flex items-center gap-1.5 text-[11px] tabular-mono text-white/55 shrink-0">
                          <span>{item.detail}</span>
                          <ArrowUpRight
                            size={12}
                            className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#00E013]"
                          />
                        </div>
                      </motion.a>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 6: PURE BLACK SCULPTURAL QR FOOTER (Optical Corner Reticle)
         ========================================================================= */}
      <footer
        ref={registerSection(5, 'dark')}
        className="bg-black text-white pt-16 pb-14 px-5 sm:px-8 border-t border-white/[0.08]"
      >
        <div className="w-full max-w-[1320px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-12 items-start">
          {/* Left 6 cols: Massive Sculptural Live-Scannable PWA QR with Corner Reticle */}
          <div className="md:col-span-6 flex flex-col sm:flex-row items-start sm:items-end gap-6">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, scale: 0.92 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.65, ease: CASH_EASE }}
              whileHover={reduceMotion ? undefined : { scale: 1.03 }}
              className="group relative rounded-[26px] border border-white/15 hover:border-[#00E013]/60 bg-black p-4 shrink-0 transition-colors duration-300"
            >
              {/* Optical viewfinder green corner ticks */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-[#00E013]/0 group-hover:border-[#00E013] rounded-tl transition-all duration-300"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-[#00E013]/0 group-hover:border-[#00E013] rounded-tr transition-all duration-300"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-[#00E013]/0 group-hover:border-[#00E013] rounded-bl transition-all duration-300"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-[#00E013]/0 group-hover:border-[#00E013] rounded-br transition-all duration-300"
              />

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
            </motion.div>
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

          {/* Right 6 cols: Clean Navigation + Network Metadata */}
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
              <div className="tabular-mono break-all text-[11px]">0x7cf9...98d6</div>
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

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  animate,
  AnimatePresence,
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react';
import { ArrowRight, QrCode, ShieldCheck, WarningCircle } from '@phosphor-icons/react';

/** Signature Cash App / Apple expo-out deceleration curve — crisp, zero slush. */
export const CASH_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** Snappy tactile spring for buttons, pills, tab capsules, and icon switches. */
export const TACTILE_SPRING = {
  type: 'spring' as const,
  stiffness: 430,
  damping: 30,
  mass: 0.72,
};

/** Weighted physical spring for phone mockups, modal sheets, and bento cards. */
export const HEAVY_SPRING = {
  type: 'spring' as const,
  stiffness: 210,
  damping: 26,
  mass: 0.92,
};

export type GlyphButtonVariant =
  | 'primary'
  | 'obsidian'
  | 'surface'
  | 'white'
  | 'dark-glass'
  | 'danger'
  | 'danger-soft';

export type GlyphButtonSize = 'xs' | 'sm' | 'md' | 'lg';

interface GlyphButtonProps {
  children: ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  type?: 'button' | 'submit' | 'reset';
  variant?: GlyphButtonVariant;
  size?: GlyphButtonSize;
  disabled?: boolean;
  fullWidth?: boolean;
  sheen?: boolean;
  trailingArrow?: boolean;
  title?: string;
  ariaLabel?: string;
  className?: string;
}

const VARIANT_MAP: Record<GlyphButtonVariant, string> = {
  primary: 'glyph-btn-primary',
  obsidian: 'glyph-btn-obsidian',
  surface: 'glyph-btn-surface',
  white: 'glyph-btn-white',
  'dark-glass': 'glyph-btn-dark-glass',
  danger: 'glyph-btn-danger',
  'danger-soft': 'glyph-btn-danger-soft',
};

const SIZE_MAP: Record<GlyphButtonSize, string> = {
  xs: 'px-3 py-1.5 text-[11px] gap-1.5',
  sm: 'px-4 py-2 text-xs gap-1.5',
  md: 'px-5 py-2.5 text-xs gap-2',
  lg: 'px-6 py-3.5 text-sm gap-2.5',
};

const INNER_GAP_MAP: Record<GlyphButtonSize, string> = {
  xs: 'gap-1.5',
  sm: 'gap-1.5',
  md: 'gap-2',
  lg: 'gap-2.5',
};

/**
 * Flagship machined GlyphButton used across the entire Terminal App & Header.
 * Multi-layer tonal gradient, specular top bevel, hover light sheen, and physical spring detent.
 */
export function GlyphButton({
  children,
  onClick,
  type = 'button',
  variant = 'surface',
  size = 'sm',
  disabled = false,
  fullWidth = false,
  sheen,
  trailingArrow = false,
  title,
  ariaLabel,
  className = '',
}: GlyphButtonProps) {
  const reduceMotion = useReducedMotion();
  const enableSheen =
    sheen ?? (variant === 'primary' || variant === 'obsidian' || variant === 'danger');

  const arrowWellClass = disabled
    ? 'bg-current/10 text-current'
    : variant === 'primary'
      ? 'bg-[#090D16]/15 text-[#090D16] group-hover:bg-white/20 group-hover:text-white'
      : variant === 'obsidian'
        ? 'bg-white/10 text-[#14B8A6] group-hover:bg-[#14B8A6] group-hover:text-[#090D16]'
        : 'bg-white/10 text-[#CBD5E1] group-hover:bg-[#14B8A6] group-hover:text-[#090D16]';

  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      title={title}
      aria-label={ariaLabel}
      whileHover={disabled || reduceMotion ? undefined : { y: -1.5, scale: 1.015 }}
      whileTap={disabled || reduceMotion ? undefined : { y: 0.5, scale: 0.972 }}
      transition={TACTILE_SPRING}
      className={`group glyph-btn ${VARIANT_MAP[variant]} ${SIZE_MAP[size]} ${
        enableSheen ? 'glyph-btn-sheen' : ''
      } ${fullWidth ? 'w-full' : ''} ${trailingArrow ? 'pr-2' : ''} ${className}`}
    >
      <span className={`relative z-10 inline-flex items-center justify-center min-w-0 ${INNER_GAP_MAP[size]}`}>
        {children}
      </span>
      {trailingArrow && (
        <span
          className={`relative z-10 overflow-hidden rounded-full w-6 h-6 flex items-center justify-center shrink-0 transition-colors duration-300 ${arrowWellClass}`}
        >
          <ArrowRight
            size={12}
            weight="bold"
            className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-5"
          />
          <ArrowRight
            size={12}
            weight="bold"
            className="absolute -translate-x-5 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0"
          />
        </span>
      )}
    </motion.button>
  );
}

/**
 * Masked line-by-line display headline reveal.
 * Observes the un-translated outer heading box with `amount: 'some'` so headings never
 * stay clipped/invisible on tall mobile viewports or fast scrolling.
 */
export function MaskedHeadline({
  lines,
  as = 'h2',
  className = '',
  delay = 0,
  immediate = false,
}: {
  lines: string[];
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
  delay?: number;
  immediate?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const containerRef = useRef<HTMLHeadingElement>(null);
  const inView = useInView(containerRef, { once: true, amount: 'some' });
  const visible = immediate || reduceMotion || inView;
  const Tag = as;

  return (
    <Tag ref={containerRef} className={className}>
      {lines.map((line, i) => (
        <span key={line} className="block overflow-hidden pb-[0.06em] -mb-[0.06em]">
          <motion.span
            className="block will-change-transform"
            initial={reduceMotion ? false : { y: '104%', opacity: 0.01 }}
            animate={visible ? { y: '0%', opacity: 1 } : { y: '104%', opacity: 0.01 }}
            transition={{
              duration: 0.68,
              delay: delay + i * 0.08,
              ease: CASH_EASE,
            }}
          >
            {line}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}

/**
 * Tactile Cash-style capsule CTA with nested circular arrow badge
 * featuring dual-arrow kinetic glide, machined surface bevel, and hover sheen.
 */
export function KineticPillButton({
  children,
  onClick,
  variant = 'white',
  size = 'md',
  className = '',
}: {
  children: ReactNode;
  onClick: () => void;
  variant?: 'white' | 'green' | 'black' | 'outline-dark' | 'outline-light';
  size?: 'sm' | 'md';
  className?: string;
}) {
  const reduceMotion = useReducedMotion();

  const variantClasses: Record<typeof variant, string> = {
    white: 'glyph-btn-white glyph-btn-sheen',
    green: 'glyph-btn-primary glyph-btn-sheen',
    black: 'glyph-btn-obsidian glyph-btn-sheen',
    'outline-dark':
      'bg-white text-[#090D16] border border-[#CBD5E1] shadow-[inset_0_1px_0_#fff,0_4px_14px_-6px_rgba(9,13,22,0.12)] hover:bg-[#090D16] hover:text-white hover:border-[#090D16]',
    'outline-light':
      'bg-[#111827]/80 text-white border border-[#1E293B] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-[#14B8A6] hover:text-[#090D16] hover:border-[#14B8A6]',
  };

  const badgeClasses: Record<typeof variant, string> = {
    white: 'bg-[#090D16]/[0.08] text-[#090D16] group-hover:bg-[#090D16] group-hover:text-[#14B8A6]',
    green: 'bg-[#090D16]/15 text-[#090D16] group-hover:bg-white/20 group-hover:text-white',
    black: 'bg-white/12 text-[#14B8A6] group-hover:bg-[#14B8A6] group-hover:text-[#090D16]',
    'outline-dark':
      'bg-[#090D16]/[0.07] text-[#090D16] group-hover:bg-[#14B8A6] group-hover:text-[#090D16]',
    'outline-light':
      'bg-white/12 text-[#14B8A6] group-hover:bg-[#090D16] group-hover:text-[#14B8A6]',
  };

  const paddingClass =
    size === 'sm' ? 'pl-4 pr-1.5 py-1.5 text-xs gap-2' : 'pl-5 pr-2 py-2 text-sm gap-2.5';
  const badgeSizeClass = size === 'sm' ? 'w-6 h-6' : 'w-7 h-7';

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={reduceMotion ? undefined : { y: -1.5, scale: 1.02 }}
      whileTap={reduceMotion ? undefined : { y: 0.5, scale: 0.97 }}
      transition={TACTILE_SPRING}
      className={`group glyph-btn ${paddingClass} ${variantClasses[variant]} ${className}`}
    >
      <span className="relative z-10">{children}</span>
      <span
        className={`relative z-10 overflow-hidden rounded-full flex items-center justify-center transition-colors duration-300 ${badgeSizeClass} ${badgeClasses[variant]}`}
      >
        <ArrowRight
          size={size === 'sm' ? 12 : 13}
          weight="bold"
          className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-5"
        />
        <ArrowRight
          size={size === 'sm' ? 12 : 13}
          weight="bold"
          className="absolute -translate-x-5 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0"
        />
      </span>
    </motion.button>
  );
}

/**
 * Staggered tactile container card for Terminal App modules (Pay, POS, Queue, Receipts).
 */
export function AppCard({
  children,
  index = 0,
  className = '',
}: {
  children: ReactNode;
  index?: number;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, delay: index * 0.065, ease: CASH_EASE }}
      className={`cash-card ${className}`}
    >
      {children}
    </motion.section>
  );
}

/**
 * Pitch-black hardware card with subtle pointer-tracking emerald rim spotlight.
 * Used for QrPlate, Queue Telemetry Banner, and Optical/Verification Standby Bays.
 */
export function SpotlightHardwareCard({
  children,
  className = '',
  index = 0,
}: {
  children: ReactNode;
  className?: string;
  index?: number;
}) {
  const reduceMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const mouseX = useMotionValue(50);
  const mouseY = useMotionValue(50);
  const opacity = useMotionValue(0);

  const smoothX = useSpring(mouseX, { stiffness: 200, damping: 28 });
  const smoothY = useSpring(mouseY, { stiffness: 200, damping: 28 });
  const smoothOpacity = useSpring(opacity, { stiffness: 220, damping: 30 });

  const spotlight = useMotionTemplate`radial-gradient(280px circle at ${smoothX}% ${smoothY}%, rgba(20, 184, 166, 0.14), transparent 72%)`;

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduceMotion || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    mouseX.set(((e.clientX - rect.left) / rect.width) * 100);
    mouseY.set(((e.clientY - rect.top) / rect.height) * 100);
    opacity.set(1);
  };

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={() => opacity.set(0)}
      initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, delay: index * 0.07, ease: CASH_EASE }}
      className={`relative overflow-hidden cash-card-dark ${className}`}
    >
      {!reduceMotion && (
        <motion.div
          aria-hidden="true"
          style={{ background: spotlight, opacity: smoothOpacity }}
          className="pointer-events-none absolute inset-0 z-0"
        />
      )}
      <div className="relative z-10 w-full">{children}</div>
    </motion.div>
  );
}

/**
 * Animated toast/feedback alert banner for Terminal App actions.
 */
export function AnimatedAlert({
  tone,
  children,
}: {
  tone: 'success' | 'error' | 'warning';
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const styles =
    tone === 'success'
      ? 'bg-[#10B981]/14 border-[#10B981]/40 text-[#D1FAE5]'
      : tone === 'warning'
        ? 'bg-[#F59E0B]/14 border-[#F59E0B]/35 text-[#FDE68A]'
        : 'bg-[#EF4444]/14 border-[#EF4444]/40 text-[#FECACA]';

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduceMotion ? undefined : { opacity: 0, y: -6, scale: 0.98 }}
      transition={{ duration: 0.26, ease: CASH_EASE }}
      className={`rounded-2xl border px-3.5 py-2.5 text-xs ${styles}`}
    >
      {tone === 'error' ? (
        <div className="flex items-start gap-2">
          <WarningCircle size={15} className="shrink-0 mt-0.5" />
          <span>{children}</span>
        </div>
      ) : (
        children
      )}
    </motion.div>
  );
}

/**
 * Ambient animated optical QR viewfinder standby card for PayTab.
 */
export function StandbyOpticalBay() {
  const reduceMotion = useReducedMotion();
  return (
    <SpotlightHardwareCard index={1} className="p-6 sm:p-8">
      <div className="flex flex-col items-center text-center gap-5">
        <div className="relative w-24 h-24 rounded-3xl bg-[#111827] border border-[#1E293B] flex items-center justify-center overflow-hidden">
          {/* Pulse Teal viewfinder corner brackets (Section 6.1) */}
          <span className="absolute top-2.5 left-2.5 w-3 h-3 border-t-2 border-l-2 border-[#14B8A6] rounded-tl" />
          <span className="absolute top-2.5 right-2.5 w-3 h-3 border-t-2 border-r-2 border-[#14B8A6] rounded-tr" />
          <span className="absolute bottom-2.5 left-2.5 w-3 h-3 border-b-2 border-l-2 border-[#14B8A6] rounded-bl" />
          <span className="absolute bottom-2.5 right-2.5 w-3 h-3 border-b-2 border-r-2 border-[#14B8A6] rounded-br" />

          <motion.div
            animate={reduceMotion ? undefined : { scale: [1, 1.05, 1] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
            className="w-14 h-14 rounded-2xl bg-[#14B8A6] text-[#090D16] flex items-center justify-center shadow-[0_0_24px_rgba(20,184,166,0.4)]"
          >
            <QrCode size={30} weight="bold" />
          </motion.div>

          {!reduceMotion && (
            <motion.div
              aria-hidden="true"
              initial={{ y: -36 }}
              animate={{ y: 36 }}
              transition={{
                duration: 2.2,
                repeat: Infinity,
                repeatType: 'reverse',
                ease: 'easeInOut',
              }}
              className="pointer-events-none absolute inset-x-3 h-[2px] bg-[#14B8A6] shadow-[0_0_12px_2px_rgba(20,184,166,0.75)]"
            />
          )}
        </div>

        <div className="max-w-xs">
          <h3 className="font-display text-base font-semibold text-white">
            Optical 186-byte output standby
          </h3>
          <p className="text-xs text-[#CBD5E1]/75 mt-1.5 leading-relaxed">
            Sign a payment on the left to generate a compact 255-character glyph1: QR code ready for
            camera scanning in Airplane Mode.
          </p>
        </div>

        <div className="w-full grid grid-cols-3 gap-2 pt-4 border-t border-[#1E293B] text-[11px] tabular-mono text-[#CBD5E1]">
          <div className="rounded-xl bg-[#111827] border border-[#1E293B] py-1.5 px-1">186 B binary</div>
          <div className="rounded-xl bg-[#111827] border border-[#1E293B] py-1.5 px-1">EC Level M</div>
          <div className="rounded-xl bg-[#111827] border border-[#1E293B] py-1.5 px-1 text-[#14B8A6]">0 RPC calls</div>
        </div>

        <div className="hidden lg:flex flex-col gap-2 w-full text-left pt-4 border-t border-[#1E293B] text-[11px] text-[#CBD5E1]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
            What happens when you sign
          </div>
          <div className="flex items-center justify-between rounded-xl bg-[#111827] border border-[#1E293B] px-3 py-2">
            <span>Signature scheme</span>
            <span className="tabular-mono text-white">EIP-712 / EIP-3009</span>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-[#111827] border border-[#1E293B] px-3 py-2">
            <span>Buyer gas required</span>
            <span className="tabular-mono text-[#14B8A6]">0 tQDAY</span>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-[#111827] border border-[#1E293B] px-3 py-2">
            <span>Encoded URI size</span>
            <span className="tabular-mono text-white">255 chars exact</span>
          </div>
        </div>
      </div>
    </SpotlightHardwareCard>
  );
}

/**
 * Ambient animated cryptographic verification radar bay for PosTab.
 */
export function StandbyVerificationBay() {
  const reduceMotion = useReducedMotion();
  return (
    <SpotlightHardwareCard index={1} className="p-6 sm:p-8">
      <div className="flex flex-col items-center text-center gap-5">
        <div className="relative w-24 h-24 flex items-center justify-center">
          {!reduceMotion && (
            <>
              <motion.span
                aria-hidden="true"
                animate={{ scale: [0.85, 1.45], opacity: [0.45, 0] }}
                transition={{ duration: 2.6, repeat: Infinity, ease: 'easeOut' }}
                className="pointer-events-none absolute w-16 h-16 rounded-full border border-[#14B8A6]"
              />
              <motion.span
                aria-hidden="true"
                animate={{ scale: [0.85, 1.45], opacity: [0.35, 0] }}
                transition={{ duration: 2.6, repeat: Infinity, ease: 'easeOut', delay: 1.3 }}
                className="pointer-events-none absolute w-16 h-16 rounded-full border border-[#10B981]"
              />
            </>
          )}
          <div className="relative z-10 w-16 h-16 rounded-2xl bg-[#14B8A6] text-[#090D16] flex items-center justify-center shadow-[0_0_28px_rgba(20,184,166,0.4)]">
            <ShieldCheck size={32} weight="bold" />
          </div>
        </div>

        <div className="max-w-xs">
          <h3 className="font-display text-base font-semibold text-white">
            Local verification bay ready
          </h3>
          <p className="text-xs text-[#CBD5E1]/75 mt-1.5 leading-relaxed">
            Scan or paste a buyer&apos;s glyph1: QR code to verify EIP-712 signature integrity,
            commitmentNonce binding, and TTL locally with zero RPC traffic.
          </p>
        </div>

        <div className="w-full grid grid-cols-3 gap-2 pt-4 border-t border-[#1E293B] text-[11px] tabular-mono text-[#CBD5E1]">
          <div className="rounded-xl bg-[#111827] border border-[#1E293B] py-1.5 px-1">ecrecover</div>
          <div className="rounded-xl bg-[#111827] border border-[#1E293B] py-1.5 px-1">Nonce Lock</div>
          <div className="rounded-xl bg-[#111827] border border-[#1E293B] py-1.5 px-1 text-[#14B8A6]">0 RPC</div>
        </div>

        <div className="hidden lg:flex flex-col gap-2 w-full text-left pt-4 border-t border-[#1E293B] text-[11px] text-[#CBD5E1]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
            Local verification checks
          </div>
          <div className="flex items-center justify-between rounded-xl bg-[#111827] border border-[#1E293B] px-3 py-2">
            <span>1. Signature recovery</span>
            <span className="tabular-mono text-white">secp256k1</span>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-[#111827] border border-[#1E293B] px-3 py-2">
            <span>2. Merchant lock match</span>
            <span className="tabular-mono text-[#10B981]">Enforced</span>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-[#111827] border border-[#1E293B] px-3 py-2">
            <span>3. Replay &amp; TTL guard</span>
            <span className="tabular-mono text-white">IndexedDB</span>
          </div>
        </div>
      </div>
    </SpotlightHardwareCard>
  );
}

/**
 * Pointer-reactive 3D perspective hardware container with subtle moving specular highlight.
 */
export function InteractiveTiltStage({
  children,
  className = '',
  maxTilt = 6,
  glareTone = 'light',
}: {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  glareTone?: 'light' | 'green';
}) {
  const reduceMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const glareX = useMotionValue(50);
  const glareY = useMotionValue(30);
  const glareOpacity = useMotionValue(0);

  const rotateX = useSpring(rawRotateX, { stiffness: 220, damping: 24, mass: 0.6 });
  const rotateY = useSpring(rawRotateY, { stiffness: 220, damping: 24, mass: 0.6 });
  const smoothGlareOpacity = useSpring(glareOpacity, { stiffness: 220, damping: 28 });

  const glareBg = useMotionTemplate`radial-gradient(240px circle at ${glareX}% ${glareY}%, ${
    glareTone === 'green' ? 'rgba(20,184,166,0.22)' : 'rgba(255,255,255,0.28)'
  }, transparent 72%)`;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduceMotion || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    rawRotateY.set((px - 0.5) * maxTilt * 2);
    rawRotateX.set((0.5 - py) * maxTilt * 2);
    glareX.set(px * 100);
    glareY.set(py * 100);
    glareOpacity.set(1);
  };

  const handleMouseLeave = () => {
    rawRotateX.set(0);
    rawRotateY.set(0);
    glareOpacity.set(0);
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ perspective: 1100 }}
      className={className}
    >
      <motion.div
        style={reduceMotion ? undefined : { rotateX, rotateY, transformStyle: 'preserve-3d' }}
        className="relative will-change-transform"
      >
        {children}
        {!reduceMotion && (
          <motion.div
            aria-hidden="true"
            style={{ background: glareBg, opacity: smoothGlareOpacity }}
            className="pointer-events-none absolute inset-0 rounded-[40px] z-20"
          />
        )}
      </motion.div>
    </div>
  );
}

/**
 * Animated numeric counter that smoothly rolls up when scrolled into view.
 */
export function AnimatedCounter({
  to,
  duration = 1.15,
  className = '',
}: {
  to: number;
  duration?: number;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.35 });
  const [display, setDisplay] = useState(reduceMotion ? to : 0);

  useEffect(() => {
    if (reduceMotion) {
      setDisplay(to);
      return;
    }
    if (!inView) return;
    const controls = animate(0, to, {
      duration,
      ease: CASH_EASE,
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [inView, to, duration, reduceMotion]);

  return (
    <span ref={ref} className={className}>
      {display}
    </span>
  );
}

export { AnimatePresence };

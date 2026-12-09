import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  animate,
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react';
import { ArrowRight } from '@phosphor-icons/react';

/** Signature Cash App / Apple expo-out deceleration curve — crisp, zero slush. */
export const CASH_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** Snappy tactile spring for buttons, pills, tab capsules, and icon switches. */
export const TACTILE_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.78,
};

/** Weighted physical spring for phone mockups, modal sheets, and bento cards. */
export const HEAVY_SPRING = {
  type: 'spring' as const,
  stiffness: 200,
  damping: 26,
  mass: 0.95,
};

/**
 * Masked line-by-line display headline reveal.
 * Each line glides up cleanly out of its own overflow mask rather than a generic opacity fade.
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
  const Tag = as;

  return (
    <Tag className={className}>
      {lines.map((line, i) => (
        <span key={line} className="block overflow-hidden pb-[0.06em] -mb-[0.06em]">
          <motion.span
            className="block will-change-transform"
            initial={reduceMotion ? false : { y: '108%', opacity: 0.01 }}
            {...(immediate
              ? { animate: { y: '0%', opacity: 1 } }
              : {
                  whileInView: { y: '0%', opacity: 1 },
                  viewport: { once: true, amount: 0.1 },
                })}
            transition={{
              duration: 0.72,
              delay: delay + i * 0.085,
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
 * featuring dual-arrow kinetic glide on hover.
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
  const variantClasses: Record<typeof variant, string> = {
    white: 'bg-white text-black hover:shadow-[0_10px_28px_rgba(0,0,0,0.14)]',
    green: 'bg-[#00E013] text-black hover:bg-[#00CF11] hover:shadow-[0_10px_28px_rgba(0,224,19,0.28)]',
    black: 'bg-black text-white hover:bg-[#141414] hover:shadow-[0_10px_28px_rgba(0,0,0,0.22)]',
    'outline-dark':
      'bg-transparent border border-black/25 text-black hover:border-black hover:bg-black hover:text-white',
    'outline-light':
      'bg-transparent border border-white/30 text-white hover:border-[#00E013] hover:bg-[#00E013] hover:text-black',
  };

  const badgeClasses: Record<typeof variant, string> = {
    white: 'bg-black/[0.07] text-black group-hover:bg-black group-hover:text-[#00E013]',
    green: 'bg-black/10 text-black group-hover:bg-black group-hover:text-[#00E013]',
    black: 'bg-white/15 text-[#00E013] group-hover:bg-[#00E013] group-hover:text-black',
    'outline-dark':
      'bg-black/[0.06] text-black group-hover:bg-[#00E013] group-hover:text-black',
    'outline-light':
      'bg-white/12 text-white group-hover:bg-black group-hover:text-[#00E013]',
  };

  const paddingClass =
    size === 'sm' ? 'pl-4 pr-1.5 py-1.5 text-xs gap-2' : 'pl-5 pr-2 py-2 text-sm gap-2.5';
  const badgeSizeClass = size === 'sm' ? 'w-6 h-6' : 'w-7 h-7';

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.97 }}
      transition={TACTILE_SPRING}
      className={`group inline-flex items-center rounded-full font-medium transition-colors duration-300 cursor-pointer whitespace-nowrap select-none ${paddingClass} ${variantClasses[variant]} ${className}`}
    >
      <span>{children}</span>
      <span
        className={`relative overflow-hidden rounded-full flex items-center justify-center transition-colors duration-300 ${badgeSizeClass} ${badgeClasses[variant]}`}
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
 * Pointer-reactive 3D perspective hardware container with subtle moving specular highlight.
 * Gives floating device mockups physical weight without janky CSS keyframes.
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
    glareTone === 'green' ? 'rgba(0,224,19,0.22)' : 'rgba(255,255,255,0.45)'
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

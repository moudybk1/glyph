import { useId } from 'react';

interface GlyphMonogramProps {
  /** 'dark' = on Obsidian Vault (#090D16); 'light' = on Pure White (#FFFFFF) */
  polarity?: 'dark' | 'light';
  /** Pixel width & height of the square monogram */
  size?: number;
  /** Render inside a solid Obsidian Vault (#090D16) tile (like PWA icon) */
  boxed?: boolean;
  className?: string;
}

/**
 * Official GLYPH Monogram (Brand Identity Guidelines v1.0, Section 2.1):
 * - Outer QR-Grid "G" Frame (Platinum Silver #CBD5E1 / Slate Structure #64748B)
 * - Dual Diagonal 45° Air-Gap Cuts in the outer perimeter
 * - Inner Geometric Core forming the "G" chamber (Pure White #FFFFFF / Obsidian Vault #090D16)
 * - Pulse Teal Focal Square (#14B8A6) at exact optical center
 * Zero drop shadows, zero neon glows, zero 3D bevels, zero gradients (Section 2.3).
 */
export function GlyphMonogram({
  polarity = 'dark',
  size = 32,
  boxed = false,
  className = '',
}: GlyphMonogramProps) {
  const uid = useId().replace(/:/g, '');
  const maskId = `glyph-airgap-mask-${uid}`;

  const effectivePolarity = boxed ? 'dark' : polarity;
  const outerColor = effectivePolarity === 'dark' ? '#CBD5E1' : '#64748B';
  const innerColor = effectivePolarity === 'dark' ? '#FFFFFF' : '#090D16';
  const focalColor = '#14B8A6';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        {/* Dual 45-degree diagonal air-gap cuts slicing cleanly across top-right & bottom-left outer frame */}
        <mask id={maskId}>
          <rect x="0" y="0" width="64" height="64" fill="white" />
          {/* Top-right 45° air-gap cut (clean break along top bar -> right bar, zero corner specks) */}
          <polygon points="36,0 44,0 64,20 64,28" fill="black" />
          {/* Bottom-left 45° air-gap cut (clean break along left bar -> bottom bar, zero corner specks) */}
          <polygon points="0,36 0,44 20,64 28,64" fill="black" />
        </mask>
      </defs>

      {boxed && <rect x="0" y="0" width="64" height="64" rx="14" fill="#090D16" />}

      <g transform={boxed ? 'translate(8 8) scale(0.75)' : undefined}>
        {/* 1. Outer QR-Grid "G" Frame with Dual Diagonal Air-Gap Cuts */}
        <path
          mask={`url(#${maskId})`}
          d="M6 6 H58 V20 H52 V12 H12 V52 H52 V36 H58 V58 H6 Z"
          fill={outerColor}
        />

        {/* 2. Inner Geometric "G" Core Chamber (clear optical gap around focal square) */}
        <path
          d="M17 17 H47 V22 H22 V42 H42 V34 H39 V29 H47 V47 H17 Z"
          fill={innerColor}
        />

        {/* 3. Pulse Teal Focal Square at exact optical center */}
        <rect x="27" y="27" width="10" height="10" fill={focalColor} />
      </g>
    </svg>
  );
}

interface GlyphLockupProps {
  polarity?: 'dark' | 'light';
  iconSize?: number;
  boxed?: boolean;
  showWordmark?: boolean;
  className?: string;
}

/**
 * Official GLYPH Horizontal Logo Lockup (Monogram + Uppercase Geometric Space Grotesk Wordmark).
 */
export function GlyphLockup({
  polarity = 'dark',
  iconSize = 32,
  boxed = false,
  showWordmark = true,
  className = '',
}: GlyphLockupProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <GlyphMonogram polarity={polarity} size={iconSize} boxed={boxed} />
      {showWordmark && (
        <span
          className={`font-display text-sm sm:text-[15px] font-bold uppercase tracking-[0.14em] leading-none ${
            polarity === 'dark' ? 'text-white' : 'text-[#090D16]'
          }`}
        >
          GLYPH
        </span>
      )}
    </span>
  );
}

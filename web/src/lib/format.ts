import { formatUnits, parseUnits } from 'viem';

export function formatTokenAmount(raw: bigint, decimals: number, maxFraction = 6): string {
  const formatted = formatUnits(raw, decimals);
  const [whole, frac = ''] = formatted.split('.');
  if (!frac) return whole;
  const fullTrimmed = frac.replace(/0+$/, '');
  if (!fullTrimmed) return whole;
  const sliced = frac.slice(0, maxFraction).replace(/0+$/, '');
  // Never falsely display a non-zero micro-amount (e.g. 1 wei on 8-dec tokens) as "0"
  if (!sliced && whole === '0' && raw !== 0n) {
    return `0.${fullTrimmed}`;
  }
  return sliced ? `${whole}.${sliced}` : whole;
}

export function tryParseTokenAmount(input: string, decimals: number): bigint | null {
  const cleaned = input.trim();
  if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) return null;
  try {
    return parseUnits(cleaned, decimals);
  } catch {
    return null;
  }
}

export function shortHex(hex: string, head = 6, tail = 4): string {
  if (!hex || hex.length <= head + tail + 2) return hex;
  return `${hex.slice(0, head + 2)}...${hex.slice(-tail)}`;
}

export function formatCountdown(validBefore: bigint, nowSec: number): {
  label: string;
  expired: boolean;
  urgent: boolean;
} {
  const diff = Number(validBefore) - nowSec;
  if (diff <= 0) {
    return { label: 'EXPIRED', expired: true, urgent: false };
  }
  const hrs = Math.floor(diff / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  const secs = diff % 60;
  const urgent = diff < 300;
  if (hrs > 0) {
    return {
      label: `${hrs}h ${mins.toString().padStart(2, '0')}m`,
      expired: false,
      urgent,
    };
  }
  return {
    label: `${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`,
    expired: false,
    urgent,
  };
}

export function formatTimestamp(unixSec: number): string {
  if (!Number.isFinite(unixSec) || unixSec <= 0) return '-';
  const d = new Date(unixSec * 1000);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    const anyErr = err as { shortMessage?: string; details?: string };
    return anyErr.shortMessage || anyErr.details || err.message;
  }
  return String(err);
}

/**
 * Copies text to clipboard safely across HTTPS browsers and restricted mobile WebViews.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below for restricted WebViews / iOS Safari edge cases
  }

  try {
    if (typeof document === 'undefined') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

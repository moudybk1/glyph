import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Copy, DownloadSimple, CaretDown, CaretUp } from '@phosphor-icons/react';
import { inspectGlyphBytes, type GlyphByteSlice } from '../lib/glyphCodec';
import { copyToClipboard } from '../lib/format';
import {
  CASH_EASE,
  GlyphButton,
  HEAVY_SPRING,
  SpotlightHardwareCard,
} from './MotionPrimitives';

interface QrPlateProps {
  value: string;
  label: string;
  sublabel?: string;
  size?: number;
  byteLength?: number;
  downloadName?: string;
  showPacketInspector?: boolean;
  actionSlot?: React.ReactNode;
}

export function QrPlate({
  value,
  label,
  sublabel,
  size = 248,
  byteLength,
  downloadName = 'glyph-qr.png',
  showPacketInspector = false,
  actionSlot,
}: QrPlateProps) {
  const reduceMotion = useReducedMotion();
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [slices, setSlices] = useState<GlyphByteSlice[]>([]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: size * 2,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });

    if (showPacketInspector && value.startsWith('glyph1:')) {
      try {
        setSlices(inspectGlyphBytes(value));
      } catch {
        setSlices([]);
      }
    } else {
      setSlices([]);
    }

    return () => {
      active = false;
    };
  }, [value, size, showPacketInspector]);

  const handleCopy = async () => {
    const ok = await copyToClipboard(value);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = downloadName;
    link.click();
  };

  return (
    <motion.div
      key={value}
      initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={HEAVY_SPRING}
    >
      <SpotlightHardwareCard className="p-5 sm:p-6">
        <div className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-display text-xs font-semibold tracking-wide text-white">
                {label}
              </div>
              {sublabel && (
                <div className="text-[11px] text-[#CBD5E1]/70 mt-0.5 tabular-mono">{sublabel}</div>
              )}
            </div>
            <div className="flex items-center gap-1.5 tabular-mono text-[11px] px-2.5 py-1 rounded-full bg-[#14B8A6]/15 border border-[#14B8A6]/40 text-[#14B8A6] shrink-0">
              {byteLength !== undefined ? <span>{byteLength} B ·</span> : null}
              <span>{value.length} chars</span>
            </div>
          </div>

          {/* Solid Pure White (#FFFFFF) Quiet Zone with minimum 16px (p-4) internal padding (Section 6.2) */}
          <div className="relative mx-auto bg-white p-4 rounded-2xl overflow-hidden shadow-[0_14px_36px_rgba(0,0,0,0.5)] max-w-full">
            {dataUrl ? (
              <img
                src={dataUrl}
                alt={label}
                width={size}
                height={size}
                className="block rounded-sm max-w-full h-auto"
                style={{ width: size, maxWidth: '100%', height: 'auto', imageRendering: 'pixelated' }}
              />
            ) : (
              <div
                className="flex items-center justify-center bg-[#F8FAFC] text-[#64748B] text-xs font-mono rounded max-w-full"
                style={{ width: size, height: size }}
              >
                Generating optical matrix...
              </div>
            )}
            {/* One-shot Pulse Teal optical confirmation sweep when QR renders */}
            {dataUrl && !reduceMotion && (
              <motion.div
                aria-hidden="true"
                initial={{ y: -12, opacity: 0.95 }}
                animate={{ y: size + 36, opacity: 0 }}
                transition={{ duration: 0.95, ease: CASH_EASE }}
                className="pointer-events-none absolute inset-x-2 top-0 h-[3px] bg-[#14B8A6] shadow-[0_0_16px_3px_rgba(20,184,166,0.75)]"
              />
            )}
          </div>

          {/* Raw code preview */}
          <div className="rounded-2xl bg-[#111827] border border-[#1E293B] px-3.5 py-2.5 text-[11px] tabular-mono text-[#CBD5E1] break-all max-h-20 overflow-y-auto leading-relaxed">
            {value}
          </div>

          {/* Machined Action Row */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <GlyphButton
              variant="dark-glass"
              size="sm"
              onClick={handleCopy}
              className="w-full sm:w-auto sm:flex-1 sm:min-w-[120px]"
            >
              {copied ? (
                <>
                  <Check size={14} weight="bold" className="text-[#10B981]" />
                  <span className="text-[#10B981]">Copied</span>
                </>
              ) : (
                <>
                  <Copy size={14} />
                  <span>Copy Glyph Code</span>
                </>
              )}
            </GlyphButton>

            <GlyphButton
              variant="dark-glass"
              size="sm"
              className="w-full sm:w-auto"
              onClick={handleDownload}
              disabled={!dataUrl}
            >
              <DownloadSimple size={14} />
              <span>PNG</span>
            </GlyphButton>

            {actionSlot && <div className="col-span-2 sm:col-span-1 flex [&>*]:w-full sm:[&>*]:w-auto">{actionSlot}</div>}
          </div>

          {showPacketInspector && slices.length > 0 && (
            <div className="border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => setInspectorOpen((v) => !v)}
                className="w-full flex items-center justify-between text-xs text-white/70 hover:text-white transition-colors cursor-pointer"
              >
                <span className="tabular-mono">186-Byte Binary Packet Layout (EC Level M)</span>
                {inspectorOpen ? <CaretUp size={14} /> : <CaretDown size={14} />}
              </button>

              <AnimatePresence initial={false}>
                {inspectorOpen && (
                  <motion.div
                    initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                    transition={{ duration: 0.28, ease: CASH_EASE }}
                    className="overflow-hidden"
                  >
                    <div className="mt-2.5 overflow-x-auto rounded-2xl border border-[#1E293B] bg-[#111827]">
                      <table className="w-full text-left text-[11px] tabular-mono">
                        <thead>
                          <tr className="border-b border-[#1E293B] text-[#64748B]">
                            <th className="px-2.5 py-1.5 font-medium">Offset</th>
                            <th className="px-2.5 py-1.5 font-medium">Field</th>
                            <th className="px-2.5 py-1.5 font-medium">Bytes</th>
                            <th className="px-2.5 py-1.5 font-medium">Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1E293B]/70">
                          {slices.map((s) => (
                            <tr key={s.offset} className="text-[#CBD5E1]">
                              <td className="px-2.5 py-1.5 text-[#14B8A6] whitespace-nowrap">
                                {s.offset}
                              </td>
                              <td className="px-2.5 py-1.5 whitespace-nowrap text-white">{s.field}</td>
                              <td className="px-2.5 py-1.5 text-[#64748B]">{s.size}</td>
                              <td
                                className="px-2.5 py-1.5 text-[#CBD5E1]/80 max-w-[160px] truncate"
                                title={s.hex}
                              >
                                {s.summary}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </SpotlightHardwareCard>
    </motion.div>
  );
}

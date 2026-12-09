import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, DownloadSimple, CaretDown, CaretUp } from '@phosphor-icons/react';
import { inspectGlyphBytes, type GlyphByteSlice } from '../lib/glyphCodec';
import { copyToClipboard } from '../lib/format';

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
        dark: '#090A0C',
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
    <div className="hardware-bezel">
      <div className="hardware-core p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-medium tracking-wider uppercase text-[#9AA4B2]">
              {label}
            </div>
            {sublabel && (
              <div className="text-xs text-[#6B7685] mt-0.5 tabular-mono">{sublabel}</div>
            )}
          </div>
          <div className="flex items-center gap-1.5 tabular-mono text-[11px] px-2 py-1 rounded-md bg-[#0D0F12] border border-white/[0.06] text-[#14b8a6]">
            {byteLength !== undefined ? <span>{byteLength} B /</span> : null}
            <span>{value.length} chars</span>
          </div>
        </div>

        {/* High-contrast white-bordered optical QR plate for reliable webcam/mobile scanning */}
        <div className="mx-auto bg-white p-3.5 rounded-xl shadow-[0_0_0_1px_rgba(255,255,255,0.12)]">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt={label}
              width={size}
              height={size}
              className="block rounded-sm"
              style={{ width: size, height: size, imageRendering: 'pixelated' }}
            />
          ) : (
            <div
              className="flex items-center justify-center bg-[#F1F5F9] text-[#475569] text-xs font-mono"
              style={{ width: size, height: size }}
            >
              Generating optical matrix...
            </div>
          )}
        </div>

        {/* Raw code preview */}
        <div className="rounded-lg bg-[#0D0F12] border border-white/[0.06] px-3 py-2 text-[11px] tabular-mono text-[#9AA4B2] break-all max-h-20 overflow-y-auto leading-relaxed">
          {value}
        </div>

        {/* Action row */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 rounded-full bg-[#1C2128] hover:bg-[#232A33] active:scale-[0.98] border border-white/[0.08] px-4 py-2 text-xs font-medium text-[#E8ECF2] transition-all duration-200 cursor-pointer"
          >
            {copied ? (
              <>
                <Check size={15} className="text-[#14b8a6]" />
                <span>Copied Code</span>
              </>
            ) : (
              <>
                <Copy size={15} />
                <span>Copy Glyph Code</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!dataUrl}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1C2128] hover:bg-[#232A33] active:scale-[0.98] disabled:opacity-40 border border-white/[0.08] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] transition-all duration-200 cursor-pointer"
          >
            <DownloadSimple size={15} />
            <span>PNG</span>
          </button>

          {actionSlot}
        </div>

        {showPacketInspector && slices.length > 0 && (
          <div className="border-t border-white/[0.06] pt-3">
            <button
              type="button"
              onClick={() => setInspectorOpen((v) => !v)}
              className="w-full flex items-center justify-between text-xs text-[#9AA4B2] hover:text-[#F2F4F7] transition-colors cursor-pointer"
            >
              <span className="tabular-mono">186-Byte Binary Packet Layout (EC Level M)</span>
              {inspectorOpen ? <CaretUp size={14} /> : <CaretDown size={14} />}
            </button>

            {inspectorOpen && (
              <div className="mt-2.5 overflow-x-auto rounded-lg border border-white/[0.06] bg-[#0D0F12]">
                <table className="w-full text-left text-[11px] tabular-mono">
                  <thead>
                    <tr className="border-b border-white/[0.06] text-[#6B7685]">
                      <th className="px-2.5 py-1.5 font-medium">Offset</th>
                      <th className="px-2.5 py-1.5 font-medium">Field</th>
                      <th className="px-2.5 py-1.5 font-medium">Bytes</th>
                      <th className="px-2.5 py-1.5 font-medium">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {slices.map((s) => (
                      <tr key={s.offset} className="text-[#CBD5E1]">
                        <td className="px-2.5 py-1.5 text-[#14b8a6] whitespace-nowrap">{s.offset}</td>
                        <td className="px-2.5 py-1.5 whitespace-nowrap">{s.field}</td>
                        <td className="px-2.5 py-1.5 text-[#6B7685]">{s.size}</td>
                        <td className="px-2.5 py-1.5 text-[#9AA4B2] max-w-[160px] truncate" title={s.hex}>
                          {s.summary}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

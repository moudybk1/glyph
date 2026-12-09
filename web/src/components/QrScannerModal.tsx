import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, Image, X, WarningCircle } from '@phosphor-icons/react';

interface QrScannerModalProps {
  open: boolean;
  title: string;
  hint: string;
  onScan: (decodedText: string) => void;
  onClose: () => void;
}

export function QrScannerModal({ open, title, hint, onScan, onClose }: QrScannerModalProps) {
  const rawId = useId().replace(/:/g, '');
  const regionId = `glyph-qr-reader-${rawId}`;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const onScanRef = useRef(onScan);
  const onCloseRef = useRef(onClose);
  const [cameraError, setCameraError] = useState<string>('');
  const [cameraActive, setCameraActive] = useState(false);

  // Keep latest callbacks in refs so parent re-renders (e.g. 1s countdown timers) never restart the camera
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setCameraError('');
    setCameraActive(false);

    const scanner = new Html5Qrcode(regionId, { verbose: false });
    scannerRef.current = scanner;

    const scanConfig = { fps: 12, qrbox: { width: 240, height: 240 } };
    const onDecoded = (decodedText: string) => {
      if (cancelled) return;
      cancelled = true;
      scanner
        .stop()
        .catch(() => undefined)
        .finally(() => {
          onScanRef.current(decodedText);
          onCloseRef.current();
        });
    };
    const onFrameMiss = () => {
      // Ignore per-frame decode misses
    };

    const startCameraWithFallback = async () => {
      const candidates: Array<string | { facingMode: string }> = [
        { facingMode: 'environment' },
        { facingMode: 'user' },
      ];
      try {
        const cameras = await Html5Qrcode.getCameras();
        if (cameras?.length) {
          const preferred =
            cameras.find((c) => /back|rear|environment/i.test(c.label)) ?? cameras[0];
          candidates.push(preferred.id);
        }
      } catch {
        // Ignore enumeration failures; facingMode fallbacks still run
      }

      let lastErr: unknown;
      for (const candidate of candidates) {
        if (cancelled) return;
        try {
          await scanner.start(candidate, scanConfig, onDecoded, onFrameMiss);
          if (!cancelled) setCameraActive(true);
          return;
        } catch (err) {
          lastErr = err;
          if (scanner.isScanning) {
            await scanner.stop().catch(() => undefined);
          }
        }
      }

      if (!cancelled) {
        setCameraActive(false);
        setCameraError(
          lastErr instanceof Error
            ? `Camera unavailable (${lastErr.message}). Upload a QR image file instead.`
            : 'Camera unavailable. Upload a QR image file instead.'
        );
      }
    };

    const startPromise = startCameraWithFallback();

    return () => {
      cancelled = true;
      setCameraActive(false);
      const s = scannerRef.current;
      scannerRef.current = null;
      if (s) {
        startPromise.finally(() => {
          if (s.isScanning) {
            s.stop().catch(() => undefined);
          }
        });
      }
    };
  }, [open, regionId]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError('');
    try {
      const s = scannerRef.current ?? new Html5Qrcode(regionId, { verbose: false });
      if (s.isScanning) {
        await s.stop().catch(() => undefined);
      }
      const decoded = await s.scanFile(file, true);
      onScanRef.current(decoded);
      onCloseRef.current();
    } catch (err) {
      setCameraError(
        err instanceof Error ? `Could not decode QR from image: ${err.message}` : 'QR decode failed.'
      );
    } finally {
      e.target.value = '';
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090A0C]/85 backdrop-blur-md p-4">
      <div className="w-full max-w-md hardware-bezel">
        <div className="hardware-core p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#14b8a6]/15 border border-[#14b8a6]/30 flex items-center justify-center text-[#14b8a6]">
                <Camera size={17} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#F2F4F7]">{title}</h3>
                <p className="text-xs text-[#8C96A5]">{hint}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close QR scanner"
              className="w-8 h-8 rounded-full bg-[#1C2128] hover:bg-[#262C36] border border-white/[0.08] flex items-center justify-center text-[#9AA4B2] hover:text-[#F2F4F7] transition-colors cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>

          <div className="rounded-xl overflow-hidden border border-white/[0.08] bg-[#090A0C] min-h-[260px] flex flex-col items-center justify-center relative">
            <div id={regionId} className="w-full" />
            {!cameraActive && !cameraError && (
              <div className="p-6 text-xs tabular-mono text-[#8C96A5]">
                Initializing local optical sensor...
              </div>
            )}
          </div>

          {cameraError && (
            <div className="flex items-start gap-2 rounded-lg bg-[#7F1D1D]/25 border border-[#EF4444]/35 px-3 py-2.5 text-xs text-[#FCA5A5]">
              <WarningCircle size={16} className="shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#1C2128] hover:bg-[#232A33] active:scale-[0.98] border border-white/[0.08] px-4 py-2.5 text-xs font-medium text-[#E8ECF2] transition-all cursor-pointer"
            >
              <Image size={16} />
              <span>Decode from QR Image File</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-[#14181D] hover:bg-[#1C2128] border border-white/[0.08] px-4 py-2.5 text-xs font-medium text-[#9AA4B2] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default QrScannerModal;

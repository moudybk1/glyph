import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Camera, Image, X, WarningCircle } from '@phosphor-icons/react';
import { CASH_EASE, HEAVY_SPRING } from './MotionPrimitives';

interface QrScannerModalProps {
  open: boolean;
  title: string;
  hint: string;
  onScan: (decodedText: string) => void;
  onClose: () => void;
}

export function QrScannerModal({ open, title, hint, onScan, onClose }: QrScannerModalProps) {
  const reduceMotion = useReducedMotion();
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

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: CASH_EASE }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 12, scale: 0.97 }}
            transition={HEAVY_SPRING}
            className="w-full max-w-md rounded-[28px] bg-white text-black p-5 sm:p-6 shadow-[0_28px_72px_rgba(0,0,0,0.38)] flex flex-col gap-4"
          >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#00E013] text-black flex items-center justify-center shrink-0">
              <Camera size={18} weight="bold" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-black">{title}</h3>
              <p className="text-xs text-[#52525B]">{hint}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR scanner"
            className="w-8 h-8 rounded-full bg-[#F2F3F4] hover:bg-[#E5E7EB] flex items-center justify-center text-black transition-colors cursor-pointer"
          >
            <X size={15} weight="bold" />
          </button>
        </div>

        <div className="rounded-2xl overflow-hidden border border-black/10 bg-black min-h-[260px] flex flex-col items-center justify-center relative">
          <div id={regionId} className="w-full" />
          {!cameraActive && !cameraError && (
            <div className="p-6 text-xs tabular-mono text-white/70">
              Initializing local optical sensor...
            </div>
          )}
        </div>

        {cameraError && (
          <div className="flex items-start gap-2 rounded-2xl bg-[#FEE2E2] border border-[#EF4444]/30 px-3.5 py-2.5 text-xs text-[#991B1B]">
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
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-black hover:bg-[#1C1C1C] active:scale-[0.98] px-4 py-2.5 text-xs font-medium text-white transition-all cursor-pointer"
          >
            <Image size={16} />
            <span>Decode from QR Image File</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-black/15 hover:border-black px-4 py-2.5 text-xs font-medium text-black cursor-pointer"
          >
            Cancel
          </button>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default QrScannerModal;

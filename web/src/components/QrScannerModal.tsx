import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Camera, Image, X } from '@phosphor-icons/react';
import {
  AnimatedAlert,
  CASH_EASE,
  GlyphButton,
  HEAVY_SPRING,
  TACTILE_SPRING,
} from './MotionPrimitives';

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
  const cancelledRef = useRef(false);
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
    cancelledRef.current = false;
    setCameraError('');
    setCameraActive(false);

    const scanner = new Html5Qrcode(regionId, { verbose: false });
    scannerRef.current = scanner;

    const scanConfig = { fps: 12, qrbox: { width: 240, height: 240 } };
    const onDecoded = (decodedText: string) => {
      if (cancelledRef.current) return;
      cancelledRef.current = true;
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
        if (cancelledRef.current) return;
        try {
          await scanner.start(candidate, scanConfig, onDecoded, onFrameMiss);
          if (cancelledRef.current) {
            if (scanner.isScanning) {
              await scanner.stop().catch(() => undefined);
            }
            return;
          }
          setCameraActive(true);
          return;
        } catch (err) {
          lastErr = err;
          if (scanner.isScanning) {
            await scanner.stop().catch(() => undefined);
          }
        }
      }

      if (!cancelledRef.current) {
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
      cancelledRef.current = true;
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
    // Halt any in-flight camera startup loop so it cannot collide with scanFile
    cancelledRef.current = true;
    setCameraActive(false);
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
            className="w-full max-w-md rounded-[28px] bg-[#111827] border border-[#1E293B] text-white p-5 sm:p-6 shadow-[0_28px_72px_rgba(0,0,0,0.68)] flex flex-col gap-4"
          >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#14B8A6] text-[#090D16] flex items-center justify-center shrink-0">
              <Camera size={18} weight="bold" />
            </div>
            <div>
              <h3 className="font-display text-sm font-semibold text-white">{title}</h3>
              <p className="text-xs text-[#CBD5E1]/75">{hint}</p>
            </div>
          </div>
          <motion.button
            type="button"
            whileHover={{ scale: 1.08, rotate: 90 }}
            whileTap={{ scale: 0.92 }}
            transition={TACTILE_SPRING}
            onClick={onClose}
            aria-label="Close QR scanner"
            className="w-8 h-8 rounded-full glyph-btn-surface flex items-center justify-center text-[#CBD5E1] cursor-pointer shrink-0"
          >
            <X size={15} weight="bold" />
          </motion.button>
        </div>

        {/* Camera scanner frame with official Pulse Teal corner brackets (Section 6.1) */}
        <div className="rounded-2xl overflow-hidden border border-[#1E293B] bg-[#090D16] min-h-[260px] flex flex-col items-center justify-center relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 left-3 z-20 w-4 h-4 border-t-2 border-l-2 border-[#14B8A6] rounded-tl"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 right-3 z-20 w-4 h-4 border-t-2 border-r-2 border-[#14B8A6] rounded-tr"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 left-3 z-20 w-4 h-4 border-b-2 border-l-2 border-[#14B8A6] rounded-bl"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 right-3 z-20 w-4 h-4 border-b-2 border-r-2 border-[#14B8A6] rounded-br"
          />
          <div id={regionId} className="w-full" />
          {!cameraActive && !cameraError && (
            <div className="p-6 text-xs tabular-mono text-[#CBD5E1]/75">
              Initializing local optical sensor...
            </div>
          )}
        </div>

        <AnimatePresence>
          {cameraError && (
            <AnimatedAlert key="scan-err" tone="error">
              {cameraError}
            </AnimatedAlert>
          )}
        </AnimatePresence>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
          <GlyphButton
            variant="primary"
            size="md"
            onClick={() => fileInputRef.current?.click()}
            className="flex-1"
          >
            <Image size={16} weight="bold" />
            <span>Decode from QR Image File</span>
          </GlyphButton>
          <GlyphButton variant="surface" size="md" onClick={onClose}>
            <span>Cancel</span>
          </GlyphButton>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default QrScannerModal;

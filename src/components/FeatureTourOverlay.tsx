import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

export const FEATURE_TOUR_STORAGE_KEY = 'oyi_feature_tour_seen_v1';

interface TourStep {
  id: string;
  target: string;
  title: string;
  bodyTouch: string;
  bodyDesktop: string;
  round?: boolean;
  pad?: number;
}

const TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'move',
    target: 'joystick',
    title: 'Jalan & Lihat Sekitar',
    bodyTouch:
      'Geser joystick di kiri bawah untuk berjalan. Seret layar untuk memutar kamera dan cubit untuk zoom.',
    bodyDesktop:
      'Pakai WASD atau tombol panah untuk jalan, Shift untuk lari, serta seret atau scroll mouse untuk memutar dan zoom kamera.',
    round: true,
    pad: 8,
  },
  {
    id: 'map',
    target: 'radar',
    title: 'Peta Asli & Bangun Kampung',
    bodyTouch:
      'Ketuk radar peta untuk membuka OpenStreetMap: lihat lokasi sekitar, buat gang baru, atau bangun rumah & warung.',
    bodyDesktop:
      'Klik radar peta (atau tekan M) untuk membuka OpenStreetMap: lihat lokasi sekitar, buat gang baru, atau bangun rumah & warung.',
    round: true,
    pad: 8,
  },
  {
    id: 'phone',
    target: 'phone',
    title: 'HP Warga & Chat Pak RT',
    bodyTouch:
      'Ketuk HP untuk membaca pesan WA warga, mengecek misi harian, dan mengikuti kabar terbaru dari RT.',
    bodyDesktop:
      'Klik HP (atau tekan P) untuk membaca pesan WA warga, mengecek misi harian, dan mengikuti kabar terbaru dari RT.',
    round: false,
    pad: 6,
  },
  {
    id: 'actions',
    target: 'actions',
    title: 'Aksi, Ngobrol & Ronda',
    bodyTouch:
      'Saat dekat warga, pintu, atau benda, tombol Aksi aktif otomatis. Pakai Lari, Pukul, atau Sleding untuk ronda.',
    bodyDesktop:
      'Tekan E atau Spasi saat dekat warga, pintu, atau benda. Gunakan J (Pukul) dan K (Sleding) saat ronda.',
    round: false,
    pad: 8,
  },
  {
    id: 'labels',
    target: 'labels',
    title: 'Tampilan Bersih Tanpa Label',
    bodyTouch:
      'Ketuk untuk menyembunyikan atau menampilkan label melayang. Papan nama fisik bangunan tetap terlihat.',
    bodyDesktop:
      'Klik untuk menyembunyikan atau menampilkan label melayang. Papan nama fisik bangunan tetap terlihat.',
    round: false,
    pad: 6,
  },
  {
    id: 'menu',
    target: 'menu',
    title: 'Menu Lengkap & Mode Syuting',
    bodyTouch:
      'Buka Menu untuk Edit/Hancurkan, Mode Syuting (drone & rekam video), Kualitas Grafis, Radio, atau mengulang panduan ini.',
    bodyDesktop:
      'Buka Menu untuk Edit/Hancurkan, Mode Syuting (drone & rekam video), Kualitas Grafis, Radio, atau mengulang panduan ini.',
    round: false,
    pad: 6,
  },
];

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface FeatureTourOverlayProps {
  open: boolean;
  onFinish: () => void;
}

export function FeatureTourOverlay({ open, onFinish }: FeatureTourOverlayProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<Rect | null>(null);
  const [viewport, setViewport] = useState({ w: 1024, h: 768 });
  const [isDesktopPointer, setIsDesktopPointer] = useState(false);

  const step = TOUR_STEPS[stepIdx] ?? TOUR_STEPS[0];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  useEffect(() => {
    if (open) {
      setStepIdx(0);
    }
  }, [open]);

  const measureTarget = useCallback(() => {
    if (!open) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    setViewport({ w, h });
    const finePointer =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    setIsDesktopPointer(finePointer);

    const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
    if (!el) {
      setTargetRect(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    const isVisible = rect.width > 4 && rect.height > 4 && rect.bottom > 0 && rect.right > 0;
    if (!isVisible) {
      setTargetRect(null);
      return;
    }
    const pad = step.pad ?? 6;
    setTargetRect({
      left: Math.max(4, rect.left - pad),
      top: Math.max(4, rect.top - pad),
      width: Math.min(w - 8, rect.width + pad * 2),
      height: Math.min(h - 8, rect.height + pad * 2),
    });
  }, [open, step.target, step.pad]);

  useLayoutEffect(() => {
    if (!open) return;
    measureTarget();
    const raf = requestAnimationFrame(measureTarget);
    const timer = window.setTimeout(measureTarget, 180);
    window.addEventListener('resize', measureTarget);
    window.addEventListener('orientationchange', measureTarget);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('orientationchange', measureTarget);
    };
  }, [open, measureTarget]);

  const handleNext = useCallback(() => {
    if (isLast) {
      onFinish();
    } else {
      setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
    }
  }, [isLast, onFinish]);

  const handlePrev = useCallback(() => {
    setStepIdx((i) => Math.max(0, i - 1));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onFinish();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onFinish, handleNext, handlePrev]);

  if (!open) return null;

  const cardWidth = Math.min(340, Math.max(240, viewport.w - 32));
  const estCardHeight = 196;
  const margin = 16;

  let cardStyle: React.CSSProperties;
  if (!targetRect) {
    cardStyle = {
      width: cardWidth,
      left: Math.round((viewport.w - cardWidth) / 2),
      top: Math.round(Math.max(margin, (viewport.h - estCardHeight) / 2)),
    };
  } else {
    const spaceBelow = viewport.h - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;
    const placeBelow = spaceBelow >= estCardHeight + 18 || spaceBelow >= spaceAbove;
    const targetCenterX = targetRect.left + targetRect.width / 2;
    const left = Math.round(
      Math.max(margin, Math.min(viewport.w - cardWidth - margin, targetCenterX - cardWidth / 2))
    );
    const rawTop = placeBelow
      ? targetRect.top + targetRect.height + 14
      : targetRect.top - estCardHeight - 14;
    const top = Math.round(Math.max(margin, Math.min(viewport.h - estCardHeight - margin, rawTop)));
    cardStyle = { width: cardWidth, left, top };
  }

  const rx = targetRect
    ? step.round
      ? Math.max(targetRect.width, targetRect.height) / 2
      : 16
    : 0;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-[70] select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Panduan fitur: ${step.title}`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Dimmed scrim with live spotlight cutout (SVG mask keeps WebGL crisp with zero backdrop-blur cost) */}
      <svg
        className="absolute inset-0 h-full w-full"
        width={viewport.w}
        height={viewport.h}
        viewBox={`0 0 ${viewport.w} ${viewport.h}`}
        aria-hidden="true"
      >
        <defs>
          <mask id="oyi-tour-cutout">
            <rect x="0" y="0" width={viewport.w} height={viewport.h} fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx={rx}
                ry={rx}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width={viewport.w}
          height={viewport.h}
          fill="rgba(7, 10, 15, 0.72)"
          mask="url(#oyi-tour-cutout)"
        />
      </svg>

      {/* Crisp amber spotlight ring */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed border-2 border-[#f2b705] shadow-[0_0_0_4px_rgba(242,183,5,0.22)] transition-opacity duration-200"
          style={{
            left: targetRect.left,
            top: targetRect.top,
            width: targetRect.width,
            height: targetRect.height,
            borderRadius: step.round ? 9999 : 16,
          }}
        />
      )}

      {/* Compact onboarding card */}
      <div
        className="fixed rounded-2xl border border-white/15 bg-[#151b23] p-4 text-[#f4f6f8] shadow-2xl transition-opacity duration-200"
        style={cardStyle}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold text-[#fcd34d] tabular-nums">
            {stepIdx + 1} / {TOUR_STEPS.length}
          </span>
          <button
            type="button"
            onClick={onFinish}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 text-xs font-medium text-white/65 hover:bg-white/10 hover:text-white active:scale-95 whitespace-nowrap shrink-0"
          >
            <span>Lewati</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <h2 className="mt-1.5 text-[15px] font-bold leading-snug text-white">
          {step.title}
        </h2>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/80">
          {isDesktopPointer ? step.bodyDesktop : step.bodyTouch}
        </p>

        <div className="mt-4 flex items-center justify-between gap-2">
          {!isFirst ? (
            <button
              type="button"
              onClick={handlePrev}
              className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white/90 hover:bg-white/10 active:scale-95 whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Kembali</span>
            </button>
          ) : (
            <span className="text-[11px] text-white/45">Bisa diulang dari Menu</span>
          )}

          <button
            type="button"
            onClick={handleNext}
            className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-[#f2b705] px-4 text-xs font-bold text-[#12161c] hover:bg-[#fbbf24] active:scale-95 whitespace-nowrap shrink-0"
          >
            <span>{isLast ? 'Mulai Main' : 'Lanjut'}</span>
            {!isLast && <ChevronRight className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}

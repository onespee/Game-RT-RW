import React from 'react';
import { RotateCw, SlidersHorizontal, AlertTriangle } from 'lucide-react';

export const LOADING_TEXT = 'Sek loading, woles...';

export function HardRefreshGuide({ className = '' }: { className?: string }) {
  return (
    <div
      className={`rounded-xl border border-white/12 bg-black/30 p-3 text-left text-[10.5px] leading-relaxed text-white/75 ${className}`}
    >
      <p className="mb-1.5 text-[10.5px] font-bold text-[#fde047]">
        Cara Hard Refresh (Bersihkan Cache):
      </p>
      <ul className="space-y-1">
        <li>
          <span className="font-semibold text-white">PC Windows:</span> tekan{' '}
          <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[9.5px] text-white">
            Ctrl + Shift + R
          </kbd>{' '}
          (atau Ctrl + F5)
        </li>
        <li>
          <span className="font-semibold text-white">PC Mac:</span> tekan{' '}
          <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[9.5px] text-white">
            Cmd + Shift + R
          </kbd>
        </li>
        <li>
          <span className="font-semibold text-white">HP Android (Chrome):</span> ketuk{' '}
          <span className="font-semibold text-white">⋮</span> →{' '}
          <span className="text-white/90">Hapus data penjelajahan</span> → centang{' '}
          <span className="text-white/90">Gambar &amp; file dalam cache</span>
        </li>
        <li>
          <span className="font-semibold text-white">HP iPhone (Safari):</span>{' '}
          <span className="text-white/90">Pengaturan → Safari → Bersihkan Riwayat &amp; Data</span>{' '}
          (atau tutup paksa tab lalu buka ulang)
        </li>
      </ul>
    </div>
  );
}

interface LoadingOverlayProps {
  compact?: boolean;
  subtitle?: string;
  slow?: boolean;
  errorMessage?: string | null;
  onForceReload?: () => void;
  onLowGraphics?: () => void;
}

export function LoadingOverlay({
  compact = false,
  subtitle,
  slow = false,
  errorMessage = null,
  onForceReload,
  onLowGraphics,
}: LoadingOverlayProps) {
  const showHelp = Boolean(errorMessage || slow);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-auto flex flex-col items-center justify-center text-center ${
        compact
          ? 'fixed inset-0 z-[75] bg-[#12161c]/70 backdrop-blur-[2px] p-4'
          : 'absolute inset-0 z-[75] bg-[#12161c]/95 p-6'
      }`}
    >
      <div className="flex w-full max-w-[340px] flex-col items-center gap-3 rounded-2xl border border-white/10 bg-[#18202c]/95 px-5 py-5 shadow-2xl">
        {errorMessage ? (
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/20 text-amber-300">
            <AlertTriangle className="h-5 w-5" />
          </div>
        ) : (
          <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-white/15 border-t-[#f2b705]" />
        )}
        <p className="font-display text-sm font-bold tracking-wide text-[#fcd34d]">
          {errorMessage ? 'Gagal memuat dunia 3D' : LOADING_TEXT}
        </p>
        {(errorMessage || subtitle) && (
          <p className="max-w-[270px] text-[11px] leading-snug text-white/65">
            {errorMessage || subtitle}
          </p>
        )}

        {showHelp && (
          <>
            <HardRefreshGuide className="w-full" />
            <div className="flex w-full flex-wrap items-center justify-center gap-2 pt-0.5">
              {onForceReload && (
                <button
                  type="button"
                  onClick={onForceReload}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#f2b705] px-3 py-2 text-[11px] font-extrabold text-[#12161c] hover:bg-[#fcd34d] active:scale-95"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>Muat Ulang Paksa</span>
                </button>
              )}
              {onLowGraphics && (
                <button
                  type="button"
                  onClick={onLowGraphics}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-[11px] font-bold text-white hover:bg-white/20 active:scale-95"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Mode Ringan</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

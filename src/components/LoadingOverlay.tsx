import React from 'react';

export const LOADING_TEXT = 'Sek loading, woles...';

interface LoadingOverlayProps {
  compact?: boolean;
  subtitle?: string;
}

export function LoadingOverlay({ compact = false, subtitle }: LoadingOverlayProps) {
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
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-[#18202c]/95 px-6 py-5 shadow-2xl">
        <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-white/15 border-t-[#f2b705]" />
        <p className="font-display text-sm font-bold tracking-wide text-[#fcd34d]">
          {LOADING_TEXT}
        </p>
        {subtitle && (
          <p className="max-w-[240px] text-[11px] leading-snug text-white/65">{subtitle}</p>
        )}
      </div>
    </div>
  );
}

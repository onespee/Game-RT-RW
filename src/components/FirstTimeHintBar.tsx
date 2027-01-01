import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { X } from 'lucide-react';

export type HintFeatureKey = 'phone' | 'radar' | 'menu' | 'labels';

const TRIED_STORAGE_KEY = 'oyi_tried_features_v1';
const DISMISSED_STORAGE_KEY = 'oyi_hints_dismissed_v1';

export type TriedFeaturesMap = Partial<Record<HintFeatureKey, boolean>>;

export function loadTriedFeatures(): TriedFeaturesMap {
  try {
    const raw = localStorage.getItem(TRIED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as TriedFeaturesMap) : {};
  } catch {
    return {};
  }
}

export function saveTriedFeatures(map: TriedFeaturesMap): void {
  try {
    localStorage.setItem(TRIED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function loadHintsDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveHintsDismissed(val: boolean): void {
  try {
    localStorage.setItem(DISMISSED_STORAGE_KEY, val ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

interface HintConfig {
  key: HintFeatureKey;
  target: string;
  text: string;
  round?: boolean;
}

const HINT_SEQUENCE: readonly HintConfig[] = [
  {
    key: 'phone',
    target: 'phone',
    text: 'Ketuk HP untuk cek pesan baru Pak RT',
    round: true,
  },
  {
    key: 'radar',
    target: 'radar',
    text: 'Ketuk Peta Asli untuk lihat area & bangun kampung',
    round: true,
  },
  {
    key: 'menu',
    target: 'menu',
    text: 'Ketuk Menu untuk Edit, Radio & Mode Syuting',
    round: false,
  },
  {
    key: 'labels',
    target: 'labels',
    text: 'Ketuk Sembunyikan Label untuk layar lebih bersih',
    round: false,
  },
];

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
  radius: number;
}

interface FirstTimeHintBarProps {
  visible: boolean;
  unreadWa: number;
  tried: TriedFeaturesMap;
  dismissed: boolean;
  onTrigger: (key: HintFeatureKey) => void;
  onDismiss: () => void;
}

export function pickNextHint(
  tried: TriedFeaturesMap,
  unreadWa: number
): HintConfig | null {
  for (const h of HINT_SEQUENCE) {
    if (tried[h.key]) continue;
    // Prioritize phone hint only when there's an unread message; otherwise keep moving
    if (h.key === 'phone' && unreadWa <= 0) continue;
    return h;
  }
  // If no unread messages remained earlier, still offer phone hint if never tried
  if (!tried.phone) return HINT_SEQUENCE[0];
  return null;
}

export function FirstTimeHintBar({
  visible,
  unreadWa,
  tried,
  dismissed,
  onTrigger,
  onDismiss,
}: FirstTimeHintBarProps) {
  const hint = visible && !dismissed ? pickNextHint(tried, unreadWa) : null;
  const [rect, setRect] = useState<Rect | null>(null);

  const measure = useCallback(() => {
    if (!hint) {
      setRect(null);
      return;
    }
    const el = document.querySelector<HTMLElement>(`[data-tour="${hint.target}"]`);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.bottom <= 0 || r.right <= 0) {
      setRect(null);
      return;
    }
    const pad = 4;
    const computedRadius = Number.parseFloat(window.getComputedStyle(el).borderTopLeftRadius);
    const radius = Number.isFinite(computedRadius)
      ? Math.min(9999, computedRadius + pad)
      : hint.round
        ? 9999
        : 14;
    setRect({
      left: r.left - pad,
      top: r.top - pad,
      width: r.width + pad * 2,
      height: r.height + pad * 2,
      radius,
    });
  }, [hint]);

  useLayoutEffect(() => {
    if (!hint) {
      setRect(null);
      return;
    }
    measure();
    const raf = requestAnimationFrame(measure);
    const timer = window.setTimeout(measure, 220);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, [hint, measure]);

  if (!hint) return null;

  return (
    <>
      {/* Subtle static one-time amber highlight ring around the single next untried feature */}
      {rect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[19] border-2 border-[#f2b705]/90 shadow-[0_0_0_3px_rgba(242,183,5,0.22)] transition-opacity duration-200"
          style={{
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
            borderRadius: rect.radius,
          }}
        />
      )}

      {/* Compact single-line contextual hint strip */}
      <div
        className="pointer-events-auto flex max-w-[320px] sm:max-w-[420px] items-center gap-1 rounded-xl border border-[#f2b705]/45 bg-[#151b23]/92 pl-3 pr-1 py-1 text-[11px] font-medium text-[#fef3c7] shadow-lg"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => onTrigger(hint.key)}
          className="min-w-0 flex-1 text-left leading-snug hover:text-white active:opacity-80"
        >
          {hint.text}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup petunjuk"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/55 hover:bg-white/10 hover:text-white active:scale-95"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </>
  );
}

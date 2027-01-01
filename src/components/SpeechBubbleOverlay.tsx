import React, { useEffect, useRef } from 'react';
import type {
  KampungEngine,
  SpeechBubbleAnchor,
  SpeechBubbleProjection,
} from '../game/KampungEngine';

export interface ActiveSpeechBubble {
  id: string;
  anchor: SpeechBubbleAnchor;
  speakerName: string;
  text: string;
  variant: 'npc' | 'player' | 'peer';
  accentColor?: string;
  expiresAt?: number;
}

interface SpeechBubbleOverlayProps {
  engineRef: React.MutableRefObject<KampungEngine | null>;
  bubbles: ActiveSpeechBubble[];
  hidden?: boolean;
  onExpire?: (id: string) => void;
}

export function SpeechBubbleOverlay({
  engineRef,
  bubbles,
  hidden = false,
  onExpire,
}: SpeechBubbleOverlayProps) {
  const elMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const bubblesRef = useRef(bubbles);
  const hiddenRef = useRef(hidden);
  const onExpireRef = useRef(onExpire);
  bubblesRef.current = bubbles;
  hiddenRef.current = hidden;
  onExpireRef.current = onExpire;

  useEffect(() => {
    const expiredSent = new Set<string>();
    const proj: SpeechBubbleProjection = { x: 0, y: 0, visible: false };

    const updatePositions = () => {
      const eng = engineRef.current;
      const list = bubblesRef.current;
      const isHidden = hiddenRef.current;
      const now = Date.now();
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      for (const b of list) {
        const el = elMapRef.current.get(b.id);
        if (!el) continue;

        if (b.expiresAt && now >= b.expiresAt) {
          el.style.opacity = '0';
          if (!expiredSent.has(b.id)) {
            expiredSent.add(b.id);
            onExpireRef.current?.(b.id);
          }
          continue;
        }

        if (isHidden || !eng) {
          el.style.opacity = '0';
          continue;
        }

        eng.projectHeadToScreen(b.anchor, proj);
        if (!proj.visible) {
          el.style.opacity = '0';
          continue;
        }

        const clampedX = Math.max(108, Math.min(vw - 108, proj.x));
        const clampedY = Math.max(58, Math.min(vh - 150, proj.y));
        el.style.transform = `translate3d(${Math.round(clampedX)}px, ${Math.round(clampedY)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = '1';
      }
    };

    const eng = engineRef.current;
    if (eng) {
      eng.setSpeechUpdateCallback(updatePositions);
      updatePositions();
    }

    // Fallback polling in case engine mounts slightly after overlay
    const checkTimer = window.setInterval(() => {
      const currentEng = engineRef.current;
      if (currentEng) {
        currentEng.setSpeechUpdateCallback(updatePositions);
        updatePositions();
      }
    }, 300);

    return () => {
      window.clearInterval(checkTimer);
      engineRef.current?.setSpeechUpdateCallback(null);
    };
  }, [engineRef]);

  // Also trigger immediate expiry timers so bubbles cleanly unmount when idle
  useEffect(() => {
    const timers: number[] = [];
    const now = Date.now();
    for (const b of bubbles) {
      if (!b.expiresAt) continue;
      const delay = Math.max(50, b.expiresAt - now);
      const id = b.id;
      timers.push(
        window.setTimeout(() => {
          onExpireRef.current?.(id);
        }, delay)
      );
    }
    return () => {
      for (const t of timers) window.clearTimeout(t);
    };
  }, [bubbles]);

  if (bubbles.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[24] overflow-hidden"
      aria-live="polite"
    >
      {bubbles.map((b) => {
        const isNpc = b.variant === 'npc';
        const isPeer = b.variant === 'peer';
        const boxClass = isNpc
          ? 'border-white/20 bg-[#151b23]/95 text-[#f4f6f8]'
          : isPeer
            ? 'border-[#38bdf8]/55 bg-[#0f2938]/95 text-[#f0f9ff]'
            : 'border-[#6ee7b7]/50 bg-[#164e38]/95 text-white';
        const tailColor = isNpc ? '#151b23' : isPeer ? '#0f2938' : '#164e38';

        return (
          <div
            key={b.id}
            ref={(node) => {
              if (node) elMapRef.current.set(b.id, node);
              else elMapRef.current.delete(b.id);
            }}
            style={{ opacity: 0, willChange: 'transform, opacity' }}
            className="absolute left-0 top-0 max-w-[232px] sm:max-w-[264px] transition-opacity duration-150"
          >
            <div
              className={`relative rounded-2xl border px-3 py-2 text-[12px] leading-snug shadow-xl ${boxClass}`}
            >
              <div className="mb-0.5 flex items-center gap-1.5 text-[9.5px] font-bold tracking-wide">
                <span
                  className="truncate"
                  style={isNpc && b.accentColor ? { color: b.accentColor } : undefined}
                >
                  {b.speakerName}
                </span>
                {isPeer && (
                  <span className="shrink-0 font-medium text-[#7dd3fc]/85">· Privat</span>
                )}
              </div>
              <p className="break-words">{b.text}</p>
              <span
                aria-hidden="true"
                className="absolute -bottom-[6px] left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b border-r border-white/20"
                style={{ backgroundColor: tailColor }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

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

        const clampedX = Math.max(114, Math.min(vw - 114, proj.x));
        const clampedY = Math.max(58, Math.min(vh - 126, proj.y));
        el.style.transform = `translate3d(${Math.round(clampedX)}px, ${Math.round(clampedY)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = '1';
      }
    };

    const eng = engineRef.current;
    if (eng) {
      eng.setSpeechUpdateCallback(updatePositions);
      updatePositions();
    }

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

        const fill = isNpc ? '#fffdf4' : isPeer ? '#e0f2fe' : '#fef08a';
        const ink = isPeer ? '#0c4a6e' : '#111827';
        const speakerColor = isNpc
          ? '#b45309'
          : isPeer
            ? '#0369a1'
            : '#854d0e';

        return (
          <div
            key={b.id}
            ref={(node) => {
              if (node) elMapRef.current.set(b.id, node);
              else elMapRef.current.delete(b.id);
            }}
            style={{ opacity: 0, willChange: 'transform, opacity' }}
            className="absolute left-0 top-0 max-w-[238px] sm:max-w-[276px] transition-opacity duration-150"
          >
            <div
              className="font-comic relative rounded-[22px] px-3.5 py-2.5 text-[13px] sm:text-[13.5px] font-bold leading-snug tracking-[0.01em]"
              style={{
                backgroundColor: fill,
                color: ink,
                border: `2.5px solid ${ink}`,
                boxShadow: `4px 4px 0 ${ink}`,
              }}
            >
              <div
                className="mb-0.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider"
                style={{ color: speakerColor }}
              >
                <span className="truncate">{b.speakerName}</span>
                {isPeer && <span className="shrink-0 opacity-80">· Privat</span>}
              </div>
              <p className="break-words">{b.text}</p>

              {/* Seamless ink-outlined comic speech bubble tail */}
              <svg
                aria-hidden="true"
                width="22"
                height="14"
                viewBox="0 0 22 14"
                className="pointer-events-none absolute -bottom-[12px] left-1/2 -translate-x-1/2 overflow-visible"
              >
                <path
                  d="M2,0 L11,12 L20,0 Z"
                  fill={fill}
                  stroke={ink}
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                {/* Cover the bubble bottom border where the tail attaches */}
                <rect x="3" y="-3" width="16" height="5" fill={fill} />
              </svg>
            </div>
          </div>
        );
      })}
    </div>
  );
}

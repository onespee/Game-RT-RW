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
      const topSafe = 54;
      const bottomSafe = 116;
      const sidePad = 10;
      const gapY = 16;
      const gapX = 10;

      interface PlacedBubble {
        id: string;
        el: HTMLDivElement;
        variant: ActiveSpeechBubble['variant'];
        order: number;
        x: number;
        bottomY: number;
        w: number;
        h: number;
      }

      const visible: PlacedBubble[] = [];

      for (let i = 0; i < list.length; i++) {
        const b = list[i];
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

        const w = el.offsetWidth || Math.min(238, vw - sidePad * 2);
        const h = el.offsetHeight || 64;
        const halfW = w * 0.5;
        const x = Math.max(halfW + sidePad, Math.min(vw - halfW - sidePad, proj.x));
        const bottomY = Math.max(h + topSafe, Math.min(vh - bottomSafe, proj.y));

        visible.push({ id: b.id, el, variant: b.variant, order: i, x, bottomY, w, h });
      }

      // Prioritize reply (player) bubbles closest to head; push initial NPC/older bubbles up cleanly above them
      const placed: PlacedBubble[] = [];
      const sorted = [...visible].sort((a, b) => {
        const aPri = a.variant === 'player' ? 0 : 1;
        const bPri = b.variant === 'player' ? 0 : 1;
        if (aPri !== bPri) return aPri - bPri;
        return b.order - a.order;
      });

      for (const cur of sorted) {
        for (let pass = 0; pass < 3; pass++) {
          let moved = false;
          for (const other of placed) {
            const minDistX = (cur.w + other.w) * 0.5 + gapX;
            const dx = Math.abs(cur.x - other.x);
            if (dx >= minDistX) continue;

            const curTop = cur.bottomY - cur.h;
            const otherTop = other.bottomY - other.h;
            const overlapsY = cur.bottomY + gapY > otherTop && curTop < other.bottomY + gapY;
            if (!overlapsY) continue;

            // Preferred: stack cur cleanly above other
            const nextBottom = otherTop - gapY;
            if (nextBottom - cur.h >= topSafe) {
              cur.bottomY = nextBottom;
              moved = true;
            } else {
              // Short viewport fallback: nudge horizontally side-by-side
              const shiftDir = cur.x < other.x ? -1 : 1;
              const halfW = cur.w * 0.5;
              const candidateX = other.x + shiftDir * minDistX;
              const altX = other.x - shiftDir * minDistX;
              if (candidateX >= halfW + sidePad && candidateX <= vw - halfW - sidePad) {
                cur.x = candidateX;
              } else if (altX >= halfW + sidePad && altX <= vw - halfW - sidePad) {
                cur.x = altX;
              } else {
                cur.bottomY = Math.max(cur.h + topSafe, nextBottom);
              }
              moved = true;
            }
          }
          if (!moved) break;
        }
        placed.push(cur);
      }

      for (let idx = 0; idx < placed.length; idx++) {
        const p = placed[idx];
        // Reply bubble (idx 0) always renders with higher z-index than pushed-back bubbles
        p.el.style.zIndex = String(placed.length - idx + 1);
        p.el.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.bottomY)}px, 0) translate(-50%, -100%)`;
        p.el.style.opacity = '1';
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

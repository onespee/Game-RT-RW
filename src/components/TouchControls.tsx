import React, { useEffect, useRef, useState } from 'react';
import { Footprints, Hand, Smartphone, Swords, Zap } from 'lucide-react';
import { InteractionPrompt } from '../game/types';

interface TouchControlsProps {
  onJoystick: (x: number, y: number) => void;
  onSprint: (active: boolean) => void;
  onAction: () => void;
  onPunch: () => void;
  onSlide: () => void;
  onOpenPhone: () => void;
  activePrompt: InteractionPrompt | null;
  unreadWa: number;
  phoneAlertPulse: boolean;
}

export function TouchControls({
  onJoystick,
  onSprint,
  onAction,
  onPunch,
  onSlide,
  onOpenPhone,
  activePrompt,
  unreadWa,
  phoneAlertPulse,
}: TouchControlsProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const onJoystickRef = useRef(onJoystick);
  const onSprintRef = useRef(onSprint);
  onJoystickRef.current = onJoystick;
  onSprintRef.current = onSprint;

  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [sprinting, setSprinting] = useState(false);
  const [punchCd, setPunchCd] = useState(false);
  const [slideCd, setSlideCd] = useState(false);

  useEffect(() => {
    return () => {
      onJoystickRef.current(0, 0);
      onSprintRef.current(false);
    };
  }, []);

  const resetStick = () => {
    pointerIdRef.current = null;
    setDragging(false);
    setKnob({ x: 0, y: 0 });
    onJoystick(0, 0);
  };

  const updateStick = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const radius = Math.max(26, Math.round(rect.width * 0.34));
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) {
      dx = (dx / dist) * radius;
      dy = (dy / dist) * radius;
    }
    setKnob({ x: dx, y: dy });
    onJoystick(dx / radius, dy / radius);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Some Android WebViews/browsers throw if pointer capture is unsupported
    }
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
    resetStick();
  };

  const handleLostPointerCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    resetStick();
  };

  const triggerPunch = (e: React.PointerEvent | React.MouseEvent) => {
    e.stopPropagation();
    if (punchCd) return;
    onPunch();
    setPunchCd(true);
    window.setTimeout(() => setPunchCd(false), 380);
  };

  const triggerSlide = (e: React.PointerEvent | React.MouseEvent) => {
    e.stopPropagation();
    if (slideCd) return;
    onSlide();
    setSlideCd(true);
    window.setTimeout(() => setSlideCd(false), 1050);
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between pl-safe pr-safe pb-safe px-4 pb-5 landscape-short:pb-2.5">
      {/* Left Thumb: Virtual Joystick (hidden on fine-pointer desktop PCs) */}
      <div
        ref={baseRef}
        data-tour="joystick"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onLostPointerCapture={handleLostPointerCapture}
        className="pointer-events-auto relative flex h-[112px] w-[112px] landscape-short:h-[86px] landscape-short:w-[86px] desktop-fine:hidden select-none items-center justify-center rounded-full border border-white/20 bg-[#161b22]/70 touch-none"
        aria-label="Joystick gerak"
      >
        <div className="pointer-events-none h-14 w-14 landscape-short:h-11 landscape-short:w-11 rounded-full border border-white/10" />
        <div
          style={{ transform: `translate3d(${knob.x}px, ${knob.y}px, 0)` }}
          className={`pointer-events-none absolute h-12 w-12 landscape-short:h-9 landscape-short:w-9 rounded-full border border-white/30 bg-[#f4f6f8]/90 shadow-md ${
            dragging ? '' : 'transition-transform duration-75'
          }`}
        />
      </div>

      {/* Desktop spacer so right cluster stays pinned to bottom-right */}
      <div className="hidden desktop-fine:block" aria-hidden="true" />

      {/* Right Thumb Arc (mobile/touch) / Desktop Horizontal Quick Action Bar */}
      <div
        data-tour="actions"
        className="pointer-events-auto relative h-[198px] w-[144px] landscape-short:origin-bottom-right landscape-short:scale-[0.84] desktop-fine:flex desktop-fine:h-auto desktop-fine:w-auto desktop-fine:items-end desktop-fine:gap-2 desktop-fine:scale-100"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* HP Warga (arc tip above right thumb) */}
        <button
          type="button"
          data-tour="phone"
          onClick={onOpenPhone}
          className={`absolute right-0 bottom-[150px] desktop-fine:static desktop-fine:h-12 desktop-fine:w-auto desktop-fine:flex-row desktop-fine:gap-1.5 desktop-fine:px-3.5 desktop-fine:rounded-xl flex h-[48px] w-[48px] flex-col items-center justify-center rounded-full border text-[9px] desktop-fine:text-xs font-bold shadow-md transition-transform active:scale-90 touch-none ${
            phoneAlertPulse
              ? 'border-[#25a366] bg-[#163626] text-[#86efac]'
              : 'border-white/20 bg-[#161b22]/90 text-white/90 hover:bg-[#1e2733]'
          }`}
          aria-label="Buka Handphone"
          title="Handphone Warga (P)"
        >
          <Smartphone className="h-4 w-4 text-[#4ade80]" />
          <span className="leading-none mt-0.5 desktop-fine:mt-0">HP</span>
          <span className="hidden desktop-fine:inline rounded bg-white/10 px-1 py-0.5 font-mono text-[9px] text-white/75">
            P
          </span>
          {unreadWa > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#25a366] px-1 text-[9.5px] font-bold text-white tabular-nums">
              {unreadWa}
            </span>
          )}
        </button>

        {/* Sleding (arc 100°) */}
        <button
          type="button"
          onPointerDown={triggerSlide}
          disabled={slideCd}
          className={`absolute right-[23px] bottom-[93px] desktop-fine:static desktop-fine:h-12 desktop-fine:w-auto desktop-fine:flex-row desktop-fine:gap-1.5 desktop-fine:px-3 desktop-fine:rounded-xl flex h-[48px] w-[48px] select-none flex-col items-center justify-center rounded-full border text-[9px] desktop-fine:text-xs font-bold shadow-md transition-transform active:scale-90 touch-none ${
            slideCd
              ? 'border-white/10 bg-[#161b22]/60 text-white/40'
              : 'border-white/20 bg-[#161b22]/90 text-white/90 hover:bg-[#1e2733]'
          }`}
          aria-label="Sleding"
          title="Sleding (K / G)"
        >
          <Zap className="h-4 w-4 text-[#38bdf8]" />
          <span className="leading-none mt-0.5 desktop-fine:mt-0">Sleding</span>
          <span className="hidden desktop-fine:inline rounded bg-white/10 px-1 py-0.5 font-mono text-[9px] text-white/75">
            K
          </span>
        </button>

        {/* Pukul (arc 140°) */}
        <button
          type="button"
          onPointerDown={triggerPunch}
          disabled={punchCd}
          className={`absolute right-[74px] bottom-[63px] desktop-fine:static desktop-fine:h-12 desktop-fine:w-auto desktop-fine:flex-row desktop-fine:gap-1.5 desktop-fine:px-3 desktop-fine:rounded-xl flex h-[48px] w-[48px] select-none flex-col items-center justify-center rounded-full border text-[9px] desktop-fine:text-xs font-bold shadow-md transition-transform active:scale-90 touch-none ${
            punchCd
              ? 'border-white/10 bg-[#161b22]/60 text-white/40'
              : 'border-white/20 bg-[#161b22]/90 text-white/90 hover:bg-[#1e2733]'
          }`}
          aria-label="Pukul"
          title="Pukul (J / F)"
        >
          <Swords className="h-4 w-4 text-[#f87171]" />
          <span className="leading-none mt-0.5 desktop-fine:mt-0">Pukul</span>
          <span className="hidden desktop-fine:inline rounded bg-white/10 px-1 py-0.5 font-mono text-[9px] text-white/75">
            J
          </span>
        </button>

        {/* Lari (arc 180°) */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            setSprinting(true);
            onSprint(true);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            setSprinting(false);
            onSprint(false);
          }}
          onPointerCancel={() => {
            setSprinting(false);
            onSprint(false);
          }}
          onPointerLeave={() => {
            setSprinting(false);
            onSprint(false);
          }}
          className={`absolute right-[94px] bottom-[8px] desktop-fine:static desktop-fine:h-12 desktop-fine:w-auto desktop-fine:flex-row desktop-fine:gap-1.5 desktop-fine:px-3 desktop-fine:rounded-xl flex h-[48px] w-[48px] select-none flex-col items-center justify-center rounded-full border text-[9px] desktop-fine:text-xs font-bold shadow-md transition-transform active:scale-90 touch-none ${
            sprinting
              ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
              : 'border-white/20 bg-[#161b22]/90 text-white/90 hover:bg-[#1e2733]'
          }`}
          aria-label="Lari"
          title="Lari cepat (Shift)"
        >
          <Footprints className={`h-4 w-4 ${sprinting ? 'text-[#12161c]' : 'text-[#fcd34d]'}`} />
          <span className="leading-none mt-0.5 desktop-fine:mt-0">Lari</span>
        </button>

        {/* Primary Aksi anchor (bottom-right center of arc) */}
        <button
          type="button"
          onClick={onAction}
          disabled={!activePrompt}
          className={`absolute right-0 bottom-0 desktop-fine:static desktop-fine:h-12 desktop-fine:min-w-[104px] desktop-fine:w-auto desktop-fine:flex-row desktop-fine:gap-1.5 desktop-fine:px-4 desktop-fine:rounded-xl flex h-[64px] w-[64px] flex-col items-center justify-center rounded-full border px-1.5 text-center shadow-lg transition-transform active:scale-95 ${
            activePrompt
              ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
              : 'border-white/15 bg-[#161b22]/80 text-white/40'
          }`}
          aria-label={activePrompt ? activePrompt.actionText : 'Aksi'}
          title="Aksi kontekstual (E / Spasi)"
        >
          <Hand className="h-5 w-5 desktop-fine:h-4 desktop-fine:w-4 shrink-0" />
          <span className="mt-0.5 desktop-fine:mt-0 max-w-full truncate text-[10px] desktop-fine:text-xs font-bold leading-tight">
            {activePrompt ? activePrompt.actionText : 'Aksi'}
          </span>
          <span className="hidden desktop-fine:inline rounded bg-black/15 px-1 py-0.5 font-mono text-[9px]">
            E
          </span>
        </button>
      </div>
    </div>
  );
}

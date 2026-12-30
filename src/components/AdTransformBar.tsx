import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Check,
  Move,
  RotateCcw,
  RotateCw,
  User,
  X,
} from 'lucide-react';
import { audio } from '../game/audio';
import type { AdSlot } from '../game/types';

export interface TransformingAdState {
  slot: AdSlot;
  isDraft: boolean;
  x: number;
  z: number;
  y: number;
  rotDeg: number;
  width: number;
  height: number;
  dragMode: 'move' | 'camera';
  step: number;
  saving: boolean;
}

interface AdTransformBarProps {
  state: TransformingAdState;
  onChangeDragMode: (mode: 'move' | 'camera') => void;
  onToggleStep: () => void;
  onNudge: (rightDir: number, fwdDir: number) => void;
  onFacePlayer: () => void;
  onUpdate: (patch: Partial<Pick<TransformingAdState, 'x' | 'z' | 'y' | 'rotDeg' | 'width' | 'height'>>) => void;
  onCancel: () => void;
  onSave: () => void;
}

export function AdTransformBar({
  state,
  onChangeDragMode,
  onToggleStep,
  onNudge,
  onFacePlayer,
  onUpdate,
  onCancel,
  onSave,
}: AdTransformBarProps) {
  return (
    <div
      className="pointer-events-auto absolute bottom-3 left-1/2 z-40 w-[calc(100%-24px)] max-w-[420px] -translate-x-1/2 rounded-2xl border border-[#fcd34d]/55 bg-[#12161c]/95 p-3 text-[#f4f6f8] shadow-2xl"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Header + Drag/Camera toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-bold leading-tight text-[#fde047]">
            {state.slot.title || 'Iklan Baru'}
          </p>
          <p className="text-[10px] leading-tight text-white/65">
            {state.dragMode === 'move'
              ? 'Seret layar untuk menggeser · Panah biru = arah depan'
              : 'Seret layar untuk memutar kamera'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1 rounded-xl border border-white/12 bg-black/40 p-0.5">
          <button
            type="button"
            onClick={() => {
              audio.playTap();
              onChangeDragMode('move');
            }}
            className={`flex h-7 items-center gap-1 rounded-lg px-2 text-[10px] font-bold transition-colors ${
              state.dragMode === 'move'
                ? 'bg-[#fcd34d] text-[#12161c]'
                : 'text-white/75 hover:text-white'
            }`}
          >
            <Move className="h-3 w-3" />
            Geser 3D
          </button>
          <button
            type="button"
            onClick={() => {
              audio.playTap();
              onChangeDragMode('camera');
            }}
            className={`flex h-7 items-center gap-1 rounded-lg px-2 text-[10px] font-bold transition-colors ${
              state.dragMode === 'camera'
                ? 'bg-[#38bdf8] text-[#0c1520]'
                : 'text-white/75 hover:text-white'
            }`}
          >
            <Camera className="h-3 w-3" />
            Kamera
          </button>
        </div>
      </div>

      {/* Directional nudge + Step + Face Player */}
      <div className="mt-2 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onNudge(-1, 0)}
            aria-label="Geser Kiri"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white active:scale-95 hover:bg-white/15"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNudge(0, 1)}
            aria-label="Geser Maju"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white active:scale-95 hover:bg-white/15"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNudge(0, -1)}
            aria-label="Geser Mundur"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white active:scale-95 hover:bg-white/15"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNudge(1, 0)}
            aria-label="Geser Kanan"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white active:scale-95 hover:bg-white/15"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              audio.playTap();
              onFacePlayer();
            }}
            className="flex h-7 items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2 text-[10px] font-bold text-sky-200 hover:bg-sky-500/25"
            title="Putar arah depan iklan menghadap ke posisi karakter"
          >
            <User className="h-3 w-3" />
            Hadap Saya
          </button>
          <button
            type="button"
            onClick={() => {
              audio.playTap();
              onToggleStep();
            }}
            className="h-7 rounded-lg border border-white/15 bg-white/5 px-2 text-[10px] font-bold text-white/85 hover:bg-white/12"
          >
            {state.step}m
          </button>
        </div>
      </div>

      {/* Rotation controls */}
      <div className="mt-2 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            audio.playTap();
            onUpdate({ rotDeg: state.rotDeg - 15 });
          }}
          aria-label="Putar Kiri 15 Derajat"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white hover:bg-white/15"
        >
          <RotateCcw className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() => {
            audio.playTap();
            onUpdate({ rotDeg: state.rotDeg - 45 });
          }}
          className="h-7 shrink-0 rounded-lg border border-white/15 bg-white/5 px-1.5 text-[10px] font-bold text-white/80 hover:bg-white/12"
        >
          -45°
        </button>
        <div className="flex min-w-0 flex-1 flex-col">
          <input
            type="range"
            min={0}
            max={360}
            step={1}
            value={Math.round(((state.rotDeg % 360) + 360) % 360)}
            onChange={(e) => onUpdate({ rotDeg: Number(e.target.value) })}
            aria-label="Sudut Putar Iklan"
            className="h-1.5 w-full cursor-pointer accent-[#fcd34d]"
          />
          <span className="mt-0.5 text-center font-mono text-[9px] text-white/65">
            Arah {Math.round(((state.rotDeg % 360) + 360) % 360)}° · ({state.x.toFixed(1)}, {state.z.toFixed(1)})
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            audio.playTap();
            onUpdate({ rotDeg: state.rotDeg + 45 });
          }}
          className="h-7 shrink-0 rounded-lg border border-white/15 bg-white/5 px-1.5 text-[10px] font-bold text-white/80 hover:bg-white/12"
        >
          +45°
        </button>
        <button
          type="button"
          onClick={() => {
            audio.playTap();
            onUpdate({ rotDeg: state.rotDeg + 15 });
          }}
          aria-label="Putar Kanan 15 Derajat"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white hover:bg-white/15"
        >
          <RotateCw className="h-3 w-3" />
        </button>
      </div>

      {/* Height (Y) + Width + Height sliders */}
      <div className="mt-2 grid grid-cols-3 gap-2">
        <label className="space-y-0.5">
          <div className="flex justify-between text-[9px] text-white/70">
            <span>Ketinggian</span>
            <span className="font-mono text-[#fde047]">{state.y.toFixed(1)}m</span>
          </div>
          <input
            type="range"
            min={0.8}
            max={12}
            step={0.2}
            value={state.y}
            onChange={(e) => onUpdate({ y: Number(e.target.value) })}
            className="h-1.5 w-full cursor-pointer accent-[#fcd34d]"
          />
        </label>
        <label className="space-y-0.5">
          <div className="flex justify-between text-[9px] text-white/70">
            <span>Lebar</span>
            <span className="font-mono text-[#fde047]">{state.width.toFixed(1)}m</span>
          </div>
          <input
            type="range"
            min={0.8}
            max={16}
            step={0.2}
            value={state.width}
            onChange={(e) => onUpdate({ width: Number(e.target.value) })}
            className="h-1.5 w-full cursor-pointer accent-[#fcd34d]"
          />
        </label>
        <label className="space-y-0.5">
          <div className="flex justify-between text-[9px] text-white/70">
            <span>Tinggi</span>
            <span className="font-mono text-[#fde047]">{state.height.toFixed(1)}m</span>
          </div>
          <input
            type="range"
            min={0.6}
            max={9}
            step={0.2}
            value={state.height}
            onChange={(e) => onUpdate({ height: Number(e.target.value) })}
            className="h-1.5 w-full cursor-pointer accent-[#fcd34d]"
          />
        </label>
      </div>

      {/* Cancel & Save */}
      <div className="mt-2.5 flex items-center gap-2">
        <button
          type="button"
          disabled={state.saving}
          onClick={onCancel}
          className="flex h-9 items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/8 px-3.5 text-xs font-bold text-white/90 hover:bg-white/15 disabled:opacity-60"
        >
          <X className="h-3.5 w-3.5" />
          Batal
        </button>
        <button
          type="button"
          disabled={state.saving}
          onClick={onSave}
          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#4ade80] text-xs font-bold text-[#0e1f14] active:scale-[0.98] disabled:opacity-60"
        >
          <Check className="h-4 w-4" />
          {state.saving
            ? 'Sek loading, woles...'
            : state.isDraft
              ? 'Pakai Posisi & Ukuran Ini'
              : 'Simpan Posisi Iklan'}
        </button>
      </div>
    </div>
  );
}

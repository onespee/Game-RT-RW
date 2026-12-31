import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Crosshair,
  Eye,
  EyeOff,
  Film,
  Lock,
  MoveHorizontal,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Unlock,
  Video,
  X,
} from 'lucide-react';
import type { CinematicShotConfig, CinematicShotId, KampungEngine } from '../game/KampungEngine';

interface FilmingStudioBarProps {
  open: boolean;
  engineRef: React.MutableRefObject<KampungEngine | null>;
  hudHidden: boolean;
  onHudHiddenChange: (hidden: boolean) => void;
  cleanLabels?: boolean;
  onCleanLabelsChange?: (clean: boolean) => void;
  onClose: () => void;
  onNotify?: (title: string, body: string, tone?: 'good' | 'info' | 'warn') => void;
}

const SHOT_PRESETS: Array<{
  id: CinematicShotId;
  label: string;
  keyHint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'drone_orbit', label: 'Drone Orbit', keyHint: '1', icon: Orbit },
  { id: 'drone_flyover', label: 'Flyover', keyHint: '2', icon: Film },
  { id: 'pan_horizontal', label: 'Panning', keyHint: '3', icon: MoveHorizontal },
  { id: 'hero_push_in', label: 'Hero Push', keyHint: '4', icon: Crosshair },
  { id: 'pull_back_reveal', label: 'Pull-Back', keyHint: '5', icon: Video },
  { id: 'follow_side', label: 'Side Track', keyHint: '6', icon: Clapperboard },
];

const SPEED_OPTIONS = [0.5, 1, 1.5] as const;
const AUTO_DURATIONS = [15, 30, 45] as const;
type AutoDuration = (typeof AUTO_DURATIONS)[number];

interface AutoCutSpec {
  shot: CinematicShotId;
  label: string;
  weight: number; // proportional duration weight
  distance: number;
  heightOffset: number;
  speed: number;
  yawOffset: number;
}

// Curated 6-cut cinematic teaser storyboard (default 30s -> 5s, 5s, 6s, 5s, 4s, 5s)
const AUTO_DIRECTOR_CUTS: AutoCutSpec[] = [
  {
    shot: 'drone_flyover',
    label: 'Wide Reveal',
    weight: 5,
    distance: 1.45,
    heightOffset: 8,
    speed: 1.75,
    yawOffset: 0.35,
  },
  {
    shot: 'hero_push_in',
    label: 'Low Hero',
    weight: 5,
    distance: 0.85,
    heightOffset: -0.6,
    speed: 1.55,
    yawOffset: -0.55,
  },
  {
    shot: 'drone_orbit',
    label: '3/4 Orbit',
    weight: 6,
    distance: 1.15,
    heightOffset: 3.5,
    speed: 1.2,
    yawOffset: 1.25,
  },
  {
    shot: 'follow_side',
    label: 'Side Track',
    weight: 5,
    distance: 0.9,
    heightOffset: -0.2,
    speed: 1.1,
    yawOffset: 0.0,
  },
  {
    shot: 'pan_horizontal',
    label: 'Horizon Pan',
    weight: 4,
    distance: 1.25,
    heightOffset: 2.2,
    speed: 1.1,
    yawOffset: -1.1,
  },
  {
    shot: 'pull_back_reveal',
    label: 'Grand Finale',
    weight: 5,
    distance: 1.5,
    heightOffset: 10,
    speed: 1.85,
    yawOffset: 0.2,
  },
];
const AUTO_TOTAL_WEIGHT = AUTO_DIRECTOR_CUTS.reduce((acc, c) => acc + c.weight, 0);

function formatRecTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function makeTimestamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export const FilmingStudioBar: React.FC<FilmingStudioBarProps> = ({
  open,
  engineRef,
  hudHidden,
  onHudHiddenChange,
  cleanLabels = false,
  onCleanLabelsChange,
  onClose,
  onNotify,
}) => {
  const [shot, setShot] = useState<CinematicShotId>('drone_orbit');
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [distance, setDistance] = useState<number>(1);
  const [heightOffset, setHeightOffset] = useState<number>(0);
  const [lockAnchor, setLockAnchor] = useState(false);
  const [letterbox, setLetterbox] = useState(true);
  const [minimized, setMinimized] = useState(false);

  const [autoDuration, setAutoDuration] = useState<AutoDuration>(30);
  const [autoActive, setAutoActive] = useState(false);
  const [autoCutIdx, setAutoCutIdx] = useState(0);
  const [autoElapsed, setAutoElapsed] = useState(0);
  const autoTimerRef = useRef<number>(0);
  const autoStartMsRef = useRef<number>(0);
  const autoLastCutRef = useRef<number>(-1);
  const autoRecordingRef = useRef(false);
  const cleanLabelsRef = useRef(Boolean(cleanLabels));
  const autoPrevCleanRef = useRef(false);

  useEffect(() => {
    cleanLabelsRef.current = Boolean(cleanLabels);
  }, [cleanLabels]);

  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const compRafRef = useRef<number>(0);
  const recTimerRef = useRef<number>(0);
  const mimeRef = useRef<string>('');

  const syncEngine = useCallback(
    (overrides?: Partial<CinematicShotConfig> & { active?: boolean }) => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.setCinematicMode({
        active: overrides?.active ?? open,
        shot: overrides?.shot ?? shot,
        paused: overrides?.paused ?? paused,
        speed: overrides?.speed ?? speed,
        distance: overrides?.distance ?? distance,
        heightOffset: overrides?.heightOffset ?? heightOffset,
        lockAnchor: overrides?.lockAnchor ?? lockAnchor,
      });
    },
    [distance, engineRef, heightOffset, lockAnchor, open, paused, shot, speed]
  );

  // Push cinematic config whenever panel opens/closes or manual settings change
  useEffect(() => {
    if (!open) {
      engineRef.current?.setCinematicMode({ active: false });
      return;
    }
    if (autoActive) return;
    syncEngine({ active: true });
  }, [open, autoActive, shot, paused, speed, distance, heightOffset, lockAnchor, syncEngine, engineRef]);

  const stopAutoDirector = useCallback(
    (restoreLabels = true) => {
      if (autoTimerRef.current) {
        window.clearInterval(autoTimerRef.current);
        autoTimerRef.current = 0;
      }
      autoLastCutRef.current = -1;
      autoRecordingRef.current = false;
      setAutoActive(false);
      setAutoCutIdx(0);
      setAutoElapsed(0);
      if (restoreLabels) {
        onCleanLabelsChange?.(autoPrevCleanRef.current);
      }
    },
    [onCleanLabelsChange]
  );

  const stopRecording = useCallback(() => {
    if (compRafRef.current) {
      cancelAnimationFrame(compRafRef.current);
      compRafRef.current = 0;
    }
    if (recTimerRef.current) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = 0;
    }
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore stop race
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setRecording(false);
    setRecSeconds(0);
  }, []);

  const stopAllAuto = useCallback(() => {
    const wasRec = autoRecordingRef.current;
    stopAutoDirector(true);
    if (wasRec) stopRecording();
    setMinimized(false);
  }, [stopAutoDirector, stopRecording]);

  // Ensure cleanup on close or unmount
  useEffect(() => {
    if (!open) {
      stopAutoDirector(true);
      stopRecording();
      setMinimized(false);
    }
  }, [open, stopAutoDirector, stopRecording]);

  useEffect(() => {
    return () => {
      stopAutoDirector(true);
      stopRecording();
      engineRef.current?.setCinematicMode({ active: false });
    };
  }, [engineRef, stopAutoDirector, stopRecording]);

  const startRecording = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (typeof MediaRecorder === 'undefined') {
      onNotify?.('Browser Tidak Mendukung', 'Perekaman video langsung membutuhkan browser modern (Chrome/Edge/Firefox).', 'warn');
      return;
    }

    const srcCanvas = eng.getCanvasElement();
    if (!srcCanvas) return;

    stopRecording();
    chunksRef.current = [];

    let stream: MediaStream;
    if (letterbox) {
      // Composite WebGL canvas with true baked-in 21:9 cinema letterbox bars
      const compCanvas = document.createElement('canvas');
      compCanvas.width = Math.max(640, srcCanvas.width);
      compCanvas.height = Math.max(360, srcCanvas.height);
      const ctx = compCanvas.getContext('2d');
      const drawFrame = () => {
        if (!ctx) return;
        const w = compCanvas.width;
        const h = compCanvas.height;
        if (w !== srcCanvas.width || h !== srcCanvas.height) {
          compCanvas.width = Math.max(640, srcCanvas.width);
          compCanvas.height = Math.max(360, srcCanvas.height);
        }
        ctx.drawImage(srcCanvas, 0, 0, compCanvas.width, compCanvas.height);
        const targetH = compCanvas.width / (21 / 9);
        if (targetH < compCanvas.height) {
          const bar = Math.round((compCanvas.height - targetH) / 2);
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, compCanvas.width, bar);
          ctx.fillRect(0, compCanvas.height - bar, compCanvas.width, bar);
        }
        compRafRef.current = requestAnimationFrame(drawFrame);
      };
      drawFrame();
      stream = compCanvas.captureStream(30);
    } else {
      stream = srcCanvas.captureStream(30);
    }

    streamRef.current = stream;
    const mimeType = pickRecorderMimeType();
    mimeRef.current = mimeType;

    try {
      const rec = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 8_000_000,
      });
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };
      rec.onstop = () => {
        const type = mimeRef.current || 'video/webm';
        const ext = type.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `ngalam-teaser-${makeTimestamp()}.${ext}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 4000);
          onNotify?.('Teaser Tersimpan', `Video berhasil diunduh (.${ext}).`, 'good');
        }
      };
      rec.start(250);
      recorderRef.current = rec;
      setRecording(true);
      setRecSeconds(0);
      recTimerRef.current = window.setInterval(() => {
        setRecSeconds((s) => s + 1);
      }, 1000);
      onHudHiddenChange(true);
      onNotify?.('Mulai Syuting', 'Rekaman bersih tanpa tombol UI sedang berjalan.', 'info');
      return true;
    } catch {
      stopRecording();
      onNotify?.('Gagal Merekam', 'Perangkat tidak mengizinkan perekaman canvas WebGL ini.', 'warn');
      return false;
    }
  }, [engineRef, letterbox, onHudHiddenChange, onNotify, stopRecording]);

  const applyAutoCut = useCallback(
    (idx: number, snap: boolean) => {
      const spec = AUTO_DIRECTOR_CUTS[idx];
      if (!spec) return;
      setShot(spec.shot);
      setAutoCutIdx(idx);
      engineRef.current?.setCinematicMode({
        active: true,
        shot: spec.shot,
        paused: false,
        speed: spec.speed,
        distance: spec.distance,
        heightOffset: spec.heightOffset,
        yawOffset: spec.yawOffset,
        lockAnchor,
        resetTime: true,
        snap,
      });
    },
    [engineRef, lockAnchor]
  );

  const startAutoDirector = useCallback(
    (withRecord: boolean) => {
      if (!engineRef.current) return;
      stopAutoDirector(false);
      stopRecording();

      // Hide HUD & force-hide all building/road/damage/character labels cleanly (without changing saved prefs)
      autoPrevCleanRef.current = cleanLabelsRef.current;
      onHudHiddenChange(true);
      onCleanLabelsChange?.(true);

      if (withRecord) {
        const ok = startRecording();
        if (!ok) {
          onCleanLabelsChange?.(autoPrevCleanRef.current);
          return;
        }
        autoRecordingRef.current = true;
      } else {
        autoRecordingRef.current = false;
      }

      setPaused(false);
      setMinimized(true);
      setAutoActive(true);
      setAutoElapsed(0);
      autoStartMsRef.current = performance.now();
      autoLastCutRef.current = 0;
      applyAutoCut(0, true);

      if (!withRecord) {
        onNotify?.(
          'Auto-Director Aktif',
          `Preview ${autoDuration} detik tanpa label bangunan & karakter.`,
          'info'
        );
      }

      const cutEnds: number[] = [];
      let acc = 0;
      for (const cut of AUTO_DIRECTOR_CUTS) {
        acc += (cut.weight / AUTO_TOTAL_WEIGHT) * autoDuration;
        cutEnds.push(acc);
      }

      autoTimerRef.current = window.setInterval(() => {
        const elapsedSec = (performance.now() - autoStartMsRef.current) / 1000;
        if (elapsedSec >= autoDuration) {
          const wasRec = autoRecordingRef.current;
          stopAutoDirector(true);
          if (wasRec) stopRecording();
          setMinimized(false);
          if (!wasRec) {
            onNotify?.('Auto-Director Selesai', `Rangkaian ${autoDuration} detik selesai diputar.`, 'good');
          }
          return;
        }
        setAutoElapsed(elapsedSec);
        const nextIdx = cutEnds.findIndex((end) => elapsedSec < end);
        const resolvedIdx = nextIdx === -1 ? AUTO_DIRECTOR_CUTS.length - 1 : nextIdx;
        if (resolvedIdx !== autoLastCutRef.current) {
          autoLastCutRef.current = resolvedIdx;
          applyAutoCut(resolvedIdx, true);
        }
      }, 100);
    },
    [
      applyAutoCut,
      autoDuration,
      engineRef,
      onCleanLabelsChange,
      onHudHiddenChange,
      onNotify,
      startRecording,
      stopAutoDirector,
      stopRecording,
    ]
  );

  const takeSnapshot = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    const srcCanvas = eng.getCanvasElement();
    const out = document.createElement('canvas');
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(srcCanvas, 0, 0, out.width, out.height);
    if (letterbox) {
      const targetH = out.width / (21 / 9);
      if (targetH < out.height) {
        const bar = Math.round((out.height - targetH) / 2);
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, out.width, bar);
        ctx.fillRect(0, out.height - bar, out.width, bar);
      }
    }
    const url = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `ngalam-poster-${makeTimestamp()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    onNotify?.('Foto Tersimpan', 'Poster PNG bersih berhasil diunduh.', 'good');
  }, [engineRef, letterbox, onNotify]);

  // Keyboard shortcuts while Filming Studio is active
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        stopRecording();
        onClose();
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        if (recording) stopRecording();
        else startRecording();
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setMinimized((prev) => !prev);
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        setPaused((prev) => !prev);
        return;
      }
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < SHOT_PRESETS.length) {
        setShot(SHOT_PRESETS[idx].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open, recording, startRecording, stopRecording]);

  if (!open) return null;

  return (
    <>
      {/* Live 21:9 letterbox preview bars (non-blocking pointer events) */}
      {letterbox && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between" aria-hidden="true">
          <div className="w-full bg-black/95" style={{ height: 'max(0px, calc((100vh - 100vw * 9 / 21) / 2))' }} />
          <div className="w-full bg-black/95" style={{ height: 'max(0px, calc((100vh - 100vw * 9 / 21) / 2))' }} />
        </div>
      )}

      {minimized ? (
        <div
          className="pointer-events-auto fixed right-3 top-3 z-50 flex items-center gap-1.5 rounded-xl border border-white/20 bg-[#12171f]/88 px-2.5 py-1.5 text-white shadow-2xl"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {autoActive ? (
            <>
              <div className="flex flex-col min-w-[116px]">
                <div className="flex items-center justify-between gap-2 text-[9.5px] font-bold">
                  <span className="flex items-center gap-1 text-[#fde047]">
                    <Sparkles className="h-3 w-3 shrink-0" />
                    <span>
                      Cut {autoCutIdx + 1}/{AUTO_DIRECTOR_CUTS.length} ·{' '}
                      {AUTO_DIRECTOR_CUTS[autoCutIdx]?.label}
                    </span>
                  </span>
                  <span className="font-mono text-white/85 tabular-nums">
                    {Math.max(0, Math.ceil(autoDuration - autoElapsed))}s
                  </span>
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full transition-[width] duration-100 ${
                      recording ? 'bg-red-500' : 'bg-[#f2b705]'
                    }`}
                    style={{
                      width: `${Math.min(100, (autoElapsed / autoDuration) * 100)}%`,
                    }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={stopAllAuto}
                className="flex h-7 items-center gap-1 rounded-lg bg-red-600 px-2 text-[10px] font-bold text-white hover:bg-red-500 active:scale-95"
                title="Hentikan Auto-Director"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Stop</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => (recording ? stopRecording() : startRecording())}
              className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-[10.5px] font-bold active:scale-95 ${
                recording ? 'bg-red-600 text-white' : 'bg-[#f2b705] text-[#12161c]'
              }`}
            >
              {recording ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                  <span className="font-mono tabular-nums">{formatRecTime(recSeconds)}</span>
                  <Square className="h-3 w-3 fill-current" />
                </>
              ) : (
                <>
                  <Video className="h-3.5 w-3.5" />
                  <span>REC</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white hover:bg-white/20"
            title="Buka panel syuting (H)"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div
          className="pointer-events-auto fixed inset-x-0 bottom-3 z-50 flex justify-center px-3"
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
        >
          <div className="w-full max-w-[680px] rounded-2xl border border-white/18 bg-[#12171f]/90 p-2.5 text-[#f4f6f8] shadow-2xl backdrop-blur-md">
            {/* Header row */}
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#f2b705]/20 text-[#fde047]">
                  <Clapperboard className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11.5px] font-bold tracking-wide text-white">
                      Mode Syuting
                    </span>
                    {recording && (
                      <span className="flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-white tabular-nums">
                        <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                        REC {formatRecTime(recSeconds)}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[9.5px] text-white/55">
                    Video direkam bersih tanpa tombol UI · Seret layar untuk atur sudut drone
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const next = !cleanLabels;
                    autoPrevCleanRef.current = next;
                    onCleanLabelsChange?.(next);
                  }}
                  aria-pressed={cleanLabels}
                  className={`flex h-7 items-center gap-1 rounded-lg border px-2 text-[10px] font-semibold active:scale-95 ${
                    cleanLabels
                      ? 'border-rose-400/55 bg-rose-500/20 text-rose-200'
                      : 'border-white/15 bg-white/5 text-white/80 hover:bg-white/10'
                  }`}
                  title="Sembunyikan/tampilkan semua label bangunan, jalan, kerusakan, & karakter"
                >
                  {cleanLabels ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  <span>{cleanLabels ? 'Label Off' : 'Label On'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onHudHiddenChange(!hudHidden)}
                  className={`flex h-7 items-center gap-1 rounded-lg border px-2 text-[10px] font-semibold active:scale-95 ${
                    hudHidden
                      ? 'border-[#38bdf8]/55 bg-[#38bdf8]/20 text-[#7dd3fc]'
                      : 'border-white/15 bg-white/5 text-white/80 hover:bg-white/10'
                  }`}
                  title="Sembunyikan/tampilkan HUD game"
                >
                  {hudHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  <span className="hidden sm:inline">{hudHidden ? 'HUD Off' : 'HUD On'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white/80 hover:bg-white/10 active:scale-95"
                  title="Kecilkan panel (H)"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopRecording();
                    onClose();
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white/80 hover:bg-red-500/30 hover:text-red-200 active:scale-95"
                  title="Keluar Mode Syuting (Esc)"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Auto-Director multi-angle teaser bar */}
            <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-[#f2b705]/35 bg-[#f2b705]/10 px-2 py-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#fde047]" />
                <div className="min-w-0">
                  <p className="text-[10.5px] font-bold leading-tight text-[#fef08a]">
                    Auto-Director · 6 Angle Tanpa Label
                  </p>
                  <p className="truncate text-[9px] text-white/65">
                    Otomatis sembunyikan label bangunan &amp; karakter saat diputar/direkam
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <div className="flex items-center gap-0.5 rounded-lg border border-white/15 bg-black/30 p-0.5">
                  {AUTO_DURATIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      disabled={autoActive}
                      onClick={() => setAutoDuration(d)}
                      className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold disabled:opacity-50 ${
                        autoDuration === d
                          ? 'bg-[#f2b705] text-[#12161c]'
                          : 'text-white/65 hover:text-white'
                      }`}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
                {autoActive ? (
                  <button
                    type="button"
                    onClick={stopAllAuto}
                    className="flex h-7 items-center gap-1 rounded-lg bg-red-600 px-2.5 text-[10px] font-bold text-white hover:bg-red-500 active:scale-95"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => startAutoDirector(false)}
                      className="flex h-7 items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2 text-[10px] font-bold text-white hover:bg-white/20 active:scale-95"
                      title="Putar preview 6 angle otomatis tanpa merekam"
                    >
                      <Play className="h-3 w-3" />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startAutoDirector(true)}
                      className="flex h-7 items-center gap-1 rounded-lg bg-[#f2b705] px-2.5 text-[10px] font-extrabold text-[#12161c] hover:bg-[#fcd34d] active:scale-95"
                      title="Rekam teaser otomatis 6 angle tanpa label lalu simpan video"
                    >
                      <Video className="h-3 w-3" />
                      <span>Rekam Auto</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Shot presets */}
            <div className="grid grid-cols-3 gap-1 sm:grid-cols-6">
              {SHOT_PRESETS.map((preset) => {
                const Icon = preset.icon;
                const active = shot === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      if (autoActive) stopAllAuto();
                      setShot(preset.id);
                    }}
                    className={`flex items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 text-[10px] font-semibold transition active:scale-95 ${
                      active
                        ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                        : 'border-white/12 bg-white/5 text-white/80 hover:bg-white/12'
                    }`}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span className="truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Playback & framing controls */}
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  className="flex h-7 items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2 text-[10px] font-semibold text-white hover:bg-white/15 active:scale-95"
                  title="Play / Jeda gerak kamera (Space)"
                >
                  {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                  <span>{paused ? 'Jalan' : 'Jeda'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.restartCinematicShot()}
                  className="flex h-7 items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2 text-[10px] font-semibold text-white hover:bg-white/15 active:scale-95"
                  title="Ulang shot dari awal"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Ulang</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !lockAnchor;
                    setLockAnchor(next);
                    if (next) engineRef.current?.lockCinematicAnchorToPlayer();
                  }}
                  className={`flex h-7 items-center gap-1 rounded-lg border px-2 text-[10px] font-semibold active:scale-95 ${
                    lockAnchor
                      ? 'border-[#fcd34d]/60 bg-[#fcd34d]/20 text-[#fde047]'
                      : 'border-white/15 bg-white/8 text-white/80 hover:bg-white/15'
                  }`}
                  title="Kunci kamera ke lokasi ini atau ikuti karakter"
                >
                  {lockAnchor ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                  <span>{lockAnchor ? 'Kunci Lokasi' : 'Ikut Karakter'}</span>
                </button>
                <div className="ml-auto flex items-center gap-0.5 rounded-lg border border-white/12 bg-black/25 p-0.5">
                  {SPEED_OPTIONS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeed(sp)}
                      className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                        speed === sp ? 'bg-white/20 text-[#fde047]' : 'text-white/55 hover:text-white'
                      }`}
                    >
                      {sp}×
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 text-[9.5px] text-white/75">
                <label className="flex flex-1 items-center gap-1.5 min-w-0">
                  <span className="shrink-0 font-semibold">Jarak</span>
                  <input
                    type="range"
                    min={0.5}
                    max={3.0}
                    step={0.1}
                    value={distance}
                    onChange={(e) => setDistance(Number(e.target.value))}
                    className="h-1.5 flex-1 min-w-0 accent-[#f2b705]"
                  />
                </label>
                <label className="flex flex-1 items-center gap-1.5 min-w-0">
                  <span className="shrink-0 font-semibold">Tinggi</span>
                  <input
                    type="range"
                    min={-1.5}
                    max={35}
                    step={0.5}
                    value={heightOffset}
                    onChange={(e) => setHeightOffset(Number(e.target.value))}
                    className="h-1.5 flex-1 min-w-0 accent-[#f2b705]"
                  />
                </label>
              </div>
            </div>

            {/* Primary Record / Snapshot actions */}
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
              <button
                type="button"
                onClick={() => setLetterbox((v) => !v)}
                className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[10px] font-semibold active:scale-95 ${
                  letterbox
                    ? 'border-white/35 bg-black/70 text-white'
                    : 'border-white/12 bg-white/5 text-white/65 hover:bg-white/10'
                }`}
              >
                <Film className="h-3.5 w-3.5" />
                <span>21:9</span>
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={takeSnapshot}
                  className="flex h-8 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 text-[10.5px] font-bold text-white hover:bg-white/20 active:scale-95"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Foto PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => (recording ? stopRecording() : startRecording())}
                  className={`flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-[10.5px] font-extrabold shadow-lg active:scale-95 ${
                    recording
                      ? 'bg-red-600 text-white hover:bg-red-500'
                      : 'bg-[#f2b705] text-[#12161c] hover:bg-[#fcd34d]'
                  }`}
                >
                  {recording ? (
                    <>
                      <Square className="h-3 w-3 fill-current" />
                      <span>Stop & Simpan</span>
                    </>
                  ) : (
                    <>
                      <Video className="h-3.5 w-3.5" />
                      <span>Mulai Rekam</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

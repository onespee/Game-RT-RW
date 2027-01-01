import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  Film,
  Lock,
  MoveHorizontal,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Share2,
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

interface SavedVideo {
  url: string;
  blob: Blob;
  filename: string;
  ext: string;
  sizeMb: string;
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
  // Prefer broadly-supported hardware-accelerated codecs (especially on mobile Android/iOS)
  const candidates = [
    'video/webm;codecs=vp8',
    'video/webm;codecs=vp9',
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // ignore unsupported query
    }
  }
  return '';
}

function computeEvenDimensions(srcW: number, srcH: number, maxW: number): { w: number; h: number } {
  const safeW = Math.max(320, srcW || 640);
  const safeH = Math.max(240, srcH || 360);
  const scale = safeW > maxW ? maxW / safeW : 1;
  // Hardware video encoders require even pixel dimensions
  const w = Math.max(320, Math.round(safeW * scale) & ~1);
  const h = Math.max(240, Math.round(safeH * scale) & ~1);
  return { w, h };
}

function triggerDownload(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => a.remove(), 500);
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
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [saving, setSaving] = useState(false);
  const [savedVideo, setSavedVideo] = useState<SavedVideo | null>(null);

  // Keep parent callbacks in refs so inline arrow functions from App.tsx never restart effects
  // or kill active drone shots / MediaRecorder sessions on unrelated re-renders.
  const onHudHiddenChangeRef = useRef(onHudHiddenChange);
  const onCleanLabelsChangeRef = useRef(onCleanLabelsChange);
  const onCloseRef = useRef(onClose);
  const onNotifyRef = useRef(onNotify);
  const cleanLabelsRef = useRef(Boolean(cleanLabels));
  useEffect(() => {
    onHudHiddenChangeRef.current = onHudHiddenChange;
  }, [onHudHiddenChange]);
  useEffect(() => {
    onCleanLabelsChangeRef.current = onCleanLabelsChange;
  }, [onCleanLabelsChange]);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);
  useEffect(() => {
    cleanLabelsRef.current = Boolean(cleanLabels);
  }, [cleanLabels]);

  const autoTimerRef = useRef<number>(0);
  const autoStartMsRef = useRef<number>(0);
  const autoLastCutRef = useRef<number>(-1);
  const autoActiveRef = useRef(false);
  const autoRecordingRef = useRef(false);
  const autoPrevCleanRef = useRef(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const recTimerRef = useRef<number>(0);
  const stopSafetyTimerRef = useRef<number>(0);
  const mimeRef = useRef<string>('');
  const savedVideoUrlRef = useRef<string | null>(null);
  const compCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastCaptureMsRef = useRef<number>(0);
  const isMountedRef = useRef(true);

  const revokeSavedVideo = useCallback(() => {
    if (savedVideoUrlRef.current) {
      URL.revokeObjectURL(savedVideoUrlRef.current);
      savedVideoUrlRef.current = null;
    }
    setSavedVideo(null);
  }, []);

  const cleanupStreamTracks = useCallback((stream: MediaStream | null) => {
    if (stream) {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore track stop errors
        }
      });
    }
    if (streamRef.current === stream) {
      streamRef.current = null;
    }
  }, []);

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
    if (autoActiveRef.current || autoActive) return;
    syncEngine({ active: true });
  }, [open, autoActive, shot, paused, speed, distance, heightOffset, lockAnchor, syncEngine, engineRef]);

  const stopAutoDirector = useCallback((restoreLabels = true) => {
    if (autoTimerRef.current) {
      window.clearInterval(autoTimerRef.current);
      autoTimerRef.current = 0;
    }
    autoActiveRef.current = false;
    autoLastCutRef.current = -1;
    autoRecordingRef.current = false;
    if (isMountedRef.current) {
      setAutoActive(false);
      setAutoCutIdx(0);
      setAutoElapsed(0);
    }
    if (restoreLabels) {
      onCleanLabelsChangeRef.current?.(autoPrevCleanRef.current);
    }
  }, []);

  const stopRecording = useCallback(
    (immediateAbort = false) => {
      if (recTimerRef.current) {
        window.clearInterval(recTimerRef.current);
        recTimerRef.current = 0;
      }
      if (stopSafetyTimerRef.current) {
        window.clearTimeout(stopSafetyTimerRef.current);
        stopSafetyTimerRef.current = 0;
      }
      engineRef.current?.setFrameCaptureCallback(null);
      const rec = recorderRef.current;
      const activeStream = streamRef.current;
      recorderRef.current = null;

      if (rec && rec.state !== 'inactive') {
        if (immediateAbort) {
          try {
            rec.onstop = null;
            rec.ondataavailable = null;
            rec.onerror = null;
            rec.stop();
          } catch {
            // ignore abort errors
          }
          chunksRef.current = [];
          cleanupStreamTracks(activeStream);
          if (isMountedRef.current) {
            setRecording(false);
            setRecSeconds(0);
            setSaving(false);
          }
          return;
        }

        // Let MediaRecorder finalize remaining chunks BEFORE stopping stream tracks!
        if (isMountedRef.current) {
          setRecording(false);
          setSaving(true);
        }
        try {
          if (typeof rec.requestData === 'function') {
            rec.requestData();
          }
        } catch {
          // ignore if unsupported in current state
        }
        try {
          rec.stop();
        } catch {
          cleanupStreamTracks(activeStream);
          if (isMountedRef.current) {
            setSaving(false);
            setRecSeconds(0);
          }
          return;
        }
        // Fallback safety cleanup in case browser never fires onstop
        stopSafetyTimerRef.current = window.setTimeout(() => {
          stopSafetyTimerRef.current = 0;
          cleanupStreamTracks(activeStream);
          if (isMountedRef.current) {
            setSaving(false);
            setRecSeconds(0);
          }
        }, 5000);
        return;
      }

      cleanupStreamTracks(activeStream);
      if (isMountedRef.current) {
        setRecording(false);
        setRecSeconds(0);
        setSaving(false);
      }
    },
    [cleanupStreamTracks, engineRef]
  );

  const stopAllAuto = useCallback(() => {
    const wasRec = autoRecordingRef.current;
    stopAutoDirector(true);
    if (wasRec) stopRecording(false);
    setMinimized(false);
  }, [stopAutoDirector, stopRecording]);

  // Ensure cleanup ONLY when panel actually closes
  useEffect(() => {
    if (!open) {
      stopAutoDirector(true);
      stopRecording(true);
      revokeSavedVideo();
      setMinimized(false);
    }
  }, [open, revokeSavedVideo, stopAutoDirector, stopRecording]);

  // True unmount-only cleanup (never triggered by parent re-renders!)
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (autoTimerRef.current) {
        window.clearInterval(autoTimerRef.current);
        autoTimerRef.current = 0;
      }
      if (recTimerRef.current) {
        window.clearInterval(recTimerRef.current);
        recTimerRef.current = 0;
      }
      if (stopSafetyTimerRef.current) {
        window.clearTimeout(stopSafetyTimerRef.current);
        stopSafetyTimerRef.current = 0;
      }
      engineRef.current?.setFrameCaptureCallback(null);
      const rec = recorderRef.current;
      recorderRef.current = null;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.onstop = null;
          rec.ondataavailable = null;
          rec.stop();
        } catch {
          // ignore
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
        streamRef.current = null;
      }
      if (savedVideoUrlRef.current) {
        URL.revokeObjectURL(savedVideoUrlRef.current);
        savedVideoUrlRef.current = null;
      }
      engineRef.current?.setCinematicMode({ active: false });
    };
  }, [engineRef]);

  const startRecording = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return false;
    if (typeof MediaRecorder === 'undefined') {
      onNotifyRef.current?.(
        'Browser Tidak Mendukung',
        'Perekaman video langsung membutuhkan browser modern (Chrome/Edge/Firefox).',
        'warn'
      );
      return false;
    }

    const srcCanvas = eng.getCanvasElement();
    if (!srcCanvas) return false;

    stopRecording(true);
    revokeSavedVideo();
    chunksRef.current = [];
    lastCaptureMsRef.current = 0;

    // Always composite synchronously right after WebGL render (fixes black/blank frames when
    // preserveDrawingBuffer is false, ensures even dimensions for mobile H.264/VP8 encoders,
    // and bakes in 21:9 cinema bars cleanly when letterbox is enabled).
    const isSmallScreen = typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 768;
    const maxWidth = isSmallScreen ? 1280 : 1920;
    const { w: initW, h: initH } = computeEvenDimensions(srcCanvas.width, srcCanvas.height, maxWidth);
    const compCanvas = document.createElement('canvas');
    compCanvas.width = initW;
    compCanvas.height = initH;
    compCanvasRef.current = compCanvas;
    const ctx = compCanvas.getContext('2d', { alpha: false });
    if (!ctx) {
      onNotifyRef.current?.('Gagal Merekam', 'Canvas perekam tidak tersedia di perangkat ini.', 'warn');
      return false;
    }

    const drawFromWebGL = (glCanvas: HTMLCanvasElement) => {
      const now = performance.now();
      if (now - lastCaptureMsRef.current < 28) return; // cap cleanly ~30-35fps
      lastCaptureMsRef.current = now;
      const { w, h } = computeEvenDimensions(glCanvas.width, glCanvas.height, maxWidth);
      if (compCanvas.width !== w || compCanvas.height !== h) {
        compCanvas.width = w;
        compCanvas.height = h;
      }
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(glCanvas, 0, 0, w, h);
      if (letterbox) {
        const targetH = w / (21 / 9);
        if (targetH < h) {
          const bar = Math.round((h - targetH) / 2);
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, w, bar);
          ctx.fillRect(0, h - bar, w, bar);
        }
      }
    };

    // Draw initial frame immediately if available, then hook into engine post-render
    try {
      drawFromWebGL(srcCanvas);
    } catch {
      // will capture on next WebGL render
    }
    eng.setFrameCaptureCallback(drawFromWebGL);

    let stream: MediaStream;
    try {
      stream = compCanvas.captureStream(30);
    } catch {
      eng.setFrameCaptureCallback(null);
      onNotifyRef.current?.('Gagal Merekam', 'Browser memblokir captureStream pada canvas ini.', 'warn');
      return false;
    }
    streamRef.current = stream;

    const mimeType = pickRecorderMimeType();
    mimeRef.current = mimeType;
    const videoBitsPerSecond = isSmallScreen ? 4_000_000 : 6_000_000;

    try {
      const recOptions: MediaRecorderOptions = { videoBitsPerSecond };
      if (mimeType) recOptions.mimeType = mimeType;
      const rec = new MediaRecorder(stream, recOptions);
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };
      rec.onerror = () => {
        eng.setFrameCaptureCallback(null);
        cleanupStreamTracks(stream);
        if (stopSafetyTimerRef.current) {
          window.clearTimeout(stopSafetyTimerRef.current);
          stopSafetyTimerRef.current = 0;
        }
        if (isMountedRef.current) {
          setRecording(false);
          setSaving(false);
          setRecSeconds(0);
          onNotifyRef.current?.('Gagal Merekam', 'Encoder video berhenti tiba-tiba. Coba ulangi.', 'warn');
        }
      };
      rec.onstop = () => {
        if (stopSafetyTimerRef.current) {
          window.clearTimeout(stopSafetyTimerRef.current);
          stopSafetyTimerRef.current = 0;
        }
        cleanupStreamTracks(stream);
        const rawType = rec.mimeType || mimeRef.current || 'video/webm';
        const baseType = rawType.split(';')[0] || 'video/webm';
        const ext = baseType.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunksRef.current, { type: rawType });
        chunksRef.current = [];
        if (isMountedRef.current) {
          setSaving(false);
          setRecSeconds(0);
        }
        if (blob.size > 1024) {
          const url = URL.createObjectURL(blob);
          const filename = `ngalam-teaser-${makeTimestamp()}.${ext}`;
          const sizeMb = (blob.size / (1024 * 1024)).toFixed(1);
          if (savedVideoUrlRef.current) {
            URL.revokeObjectURL(savedVideoUrlRef.current);
          }
          savedVideoUrlRef.current = url;
          if (isMountedRef.current) {
            setSavedVideo({ url, blob, filename, ext, sizeMb });
            setMinimized(false);
          }
          // Try automatic download immediately; mobile browsers that block async downloads
          // still get a direct one-tap "Unduh Video" & "Bagikan / Simpan" button right on screen.
          try {
            triggerDownload(url, filename);
          } catch {
            // user can tap manual download button in Ready card
          }
          onNotifyRef.current?.(
            'Video Siap Disimpan',
            `${sizeMb} MB (.${ext}) — jika belum terunduh otomatis, ketuk tombol Unduh Video.`,
            'good'
          );
        } else {
          onNotifyRef.current?.(
            'Rekaman Kosong',
            'Durasi terlalu singkat atau perangkat gagal meng-encode video. Coba rekam minimal 3 detik.',
            'warn'
          );
        }
      };
      rec.start(250);
      recorderRef.current = rec;
      setRecording(true);
      setRecSeconds(0);
      recTimerRef.current = window.setInterval(() => {
        setRecSeconds((s) => s + 1);
      }, 1000);
      onHudHiddenChangeRef.current(true);
      onNotifyRef.current?.('Mulai Syuting', 'Rekaman bersih tanpa tombol UI sedang berjalan.', 'info');
      return true;
    } catch {
      eng.setFrameCaptureCallback(null);
      cleanupStreamTracks(stream);
      onNotifyRef.current?.('Gagal Merekam', 'Perangkat tidak mengizinkan perekaman canvas WebGL ini.', 'warn');
      return false;
    }
  }, [cleanupStreamTracks, engineRef, letterbox, revokeSavedVideo, stopRecording]);

  const shareSavedVideo = useCallback(async () => {
    if (!savedVideo) return;
    try {
      const file = new File([savedVideo.blob], savedVideo.filename, {
        type: savedVideo.blob.type || `video/${savedVideo.ext}`,
      });
      if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'Teaser Ngalam Suantai Sayang',
        });
        return;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
    }
    triggerDownload(savedVideo.url, savedVideo.filename);
  }, [savedVideo]);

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
      stopRecording(true);
      revokeSavedVideo();

      // Hide HUD & force-hide all building/road/damage/character labels cleanly (without changing saved prefs)
      autoPrevCleanRef.current = cleanLabelsRef.current;
      autoActiveRef.current = true;
      onHudHiddenChangeRef.current(true);
      onCleanLabelsChangeRef.current?.(true);

      // Position camera on Cut 1 BEFORE starting recording so frame 0 is already framed cleanly!
      setPaused(false);
      setMinimized(true);
      setAutoActive(true);
      setAutoElapsed(0);
      autoStartMsRef.current = performance.now();
      autoLastCutRef.current = 0;
      applyAutoCut(0, true);

      if (withRecord) {
        const ok = startRecording();
        if (!ok) {
          stopAutoDirector(true);
          setMinimized(false);
          return;
        }
        autoRecordingRef.current = true;
      } else {
        autoRecordingRef.current = false;
        onNotifyRef.current?.(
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
          if (wasRec) stopRecording(false);
          setMinimized(false);
          if (!wasRec) {
            onNotifyRef.current?.(
              'Auto-Director Selesai',
              `Rangkaian ${autoDuration} detik selesai diputar.`,
              'good'
            );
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
    [applyAutoCut, autoDuration, engineRef, revokeSavedVideo, startRecording, stopAutoDirector, stopRecording]
  );

  const takeSnapshot = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    // Capture synchronously right after the next WebGL render so snapshot is never blank/black
    eng.captureNextFrame((srcCanvas) => {
      const out = document.createElement('canvas');
      out.width = Math.max(320, srcCanvas.width);
      out.height = Math.max(240, srcCanvas.height);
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
      triggerDownload(url, `ngalam-poster-${makeTimestamp()}.png`);
      onNotifyRef.current?.('Foto Tersimpan', 'Poster PNG bersih berhasil diunduh.', 'good');
    });
  }, [engineRef, letterbox]);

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
        stopRecording(false);
        onCloseRef.current();
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        if (recording) stopRecording(false);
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
  }, [open, recording, startRecording, stopRecording]);

  if (!open) return null;

  const canShareFiles =
    typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';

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
              onClick={() => (recording ? stopRecording(false) : startRecording())}
              disabled={saving}
              className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-[10.5px] font-bold active:scale-95 disabled:opacity-60 ${
                recording ? 'bg-red-600 text-white' : 'bg-[#f2b705] text-[#12161c]'
              }`}
            >
              {recording ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                  <span className="font-mono tabular-nums">{formatRecTime(recSeconds)}</span>
                  <Square className="h-3 w-3 fill-current" />
                </>
              ) : saving ? (
                <span>Menyimpan...</span>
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
          <div className="w-full max-w-[680px] max-h-[82vh] overflow-y-auto rounded-2xl border border-white/18 bg-[#12171f]/90 p-2.5 text-[#f4f6f8] shadow-2xl backdrop-blur-md">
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
                    {saving && (
                      <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[9.5px] font-bold text-[#fde047]">
                        Menyimpan...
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
                    onCleanLabelsChangeRef.current?.(next);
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
                  onClick={() => onHudHiddenChangeRef.current(!hudHidden)}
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
                    stopAutoDirector(true);
                    stopRecording(true);
                    revokeSavedVideo();
                    onCloseRef.current();
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white/80 hover:bg-red-500/30 hover:text-red-200 active:scale-95"
                  title="Keluar Mode Syuting (Esc)"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Recorded video ready card (direct user-tap download + share fixes mobile auto-download blocks) */}
            {savedVideo && (
              <div className="mb-2 flex flex-col gap-2 rounded-xl border border-emerald-400/45 bg-emerald-950/55 p-2 sm:flex-row sm:items-center">
                <video
                  src={savedVideo.url}
                  controls
                  playsInline
                  muted
                  className="h-24 w-full shrink-0 rounded-lg bg-black object-contain sm:h-20 sm:w-36"
                />
                <div className="flex flex-1 flex-col gap-1.5 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-emerald-200">
                        Video Siap Disimpan ({savedVideo.sizeMb} MB · .{savedVideo.ext})
                      </p>
                      <p className="truncate text-[9.5px] text-white/65">{savedVideo.filename}</p>
                    </div>
                    <button
                      type="button"
                      onClick={revokeSavedVideo}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10 text-white/75 hover:bg-white/20"
                      title="Tutup pratinjau"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <a
                      href={savedVideo.url}
                      download={savedVideo.filename}
                      className="flex h-7 items-center gap-1 rounded-lg bg-emerald-400 px-2.5 text-[10px] font-extrabold text-[#0b1f15] hover:bg-emerald-300 active:scale-95"
                    >
                      <Download className="h-3 w-3" />
                      <span>Unduh Video</span>
                    </a>
                    {canShareFiles && (
                      <button
                        type="button"
                        onClick={shareSavedVideo}
                        className="flex h-7 items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 text-[10px] font-bold text-white hover:bg-white/20 active:scale-95"
                      >
                        <Share2 className="h-3 w-3" />
                        <span>Bagikan / Simpan</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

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
                      disabled={saving}
                      className="flex h-7 items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2 text-[10px] font-bold text-white hover:bg-white/20 active:scale-95 disabled:opacity-50"
                      title="Putar preview 6 angle otomatis tanpa merekam"
                    >
                      <Play className="h-3 w-3" />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startAutoDirector(true)}
                      disabled={saving}
                      className="flex h-7 items-center gap-1 rounded-lg bg-[#f2b705] px-2.5 text-[10px] font-extrabold text-[#12161c] hover:bg-[#fcd34d] active:scale-95 disabled:opacity-50"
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
                  disabled={saving}
                  onClick={() => (recording ? stopRecording(false) : startRecording())}
                  className={`flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-[10.5px] font-extrabold shadow-lg active:scale-95 disabled:opacity-60 ${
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
                  ) : saving ? (
                    <span>Menyimpan...</span>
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

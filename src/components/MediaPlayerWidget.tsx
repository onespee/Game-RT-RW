import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Music,
  Radio,
  Volume2,
  VolumeX,
  Play,
  Square,
  Search,
  X,
  Minimize2,
  Maximize2,
  Trash2,
  Plus,
} from 'lucide-react';
import { audio } from '../game/audio';

interface RadioStation {
  id: string;
  name: string;
  url: string;
  subtitle?: string;
}

interface SavedYoutubeItem {
  id: string;
  label: string;
  rawUrl: string;
  embedUrl: string;
}

const DEFAULT_STATIONS: RadioStation[] = [
  {
    id: 'masfm-malang',
    name: 'Radio Mas FM Malang',
    url: 'https://svara-stream.radioddns.net/malang_masfm_',
    subtitle: 'Malang · Hits & Santai',
  },
  {
    id: 'prambors',
    name: 'Prambors FM',
    url: 'https://stream.rcs.revma.com/h77wwp48kxcwv',
    subtitle: 'Nasional · Pop & Hits',
  },
  {
    id: 'mettaswara-koplo',
    name: 'Mettaswara Koplo',
    url: 'https://mettaswara.com:8700//koplo',
    subtitle: 'Dangdut & Koplo 24 Jam',
  },
];

const QUICK_RADIO_QUERIES = ['malang', 'jawa', 'dangdut', 'pop', 'jazz', 'lofi'];
const SAVED_YT_KEY = 'oyiker_saved_youtube_v1';
const RADIO_VOL_KEY = 'oyiker_radio_volume_v1';
const GAME_VOL_KEY = 'oyiker_game_volume_v1';
const YT_VOL_KEY = 'oyiker_yt_volume_v1';
const YT_EMBED_ORIGIN = 'https://www.youtube-nocookie.com';

const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YT_LIST_RE = /^[A-Za-z0-9_-]{10,64}$/;

function ensureYoutubeJsApi(embedUrl: string): string {
  try {
    const parsed = new URL(embedUrl);
    if (parsed.origin !== YT_EMBED_ORIGIN || !parsed.pathname.startsWith('/embed/')) {
      return embedUrl;
    }
    parsed.searchParams.set('enablejsapi', '1');
    if (typeof window !== 'undefined' && window.location.origin.startsWith('http')) {
      parsed.searchParams.set('origin', window.location.origin);
    }
    return parsed.toString();
  } catch {
    return embedUrl;
  }
}

function isSafeHttpsUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function parseYouTubeEmbed(raw: string): { embedUrl: string; key: string; defaultLabel: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Bare 11-char video ID
  if (YT_ID_RE.test(trimmed)) {
    return {
      key: trimmed,
      defaultLabel: `YouTube (${trimmed})`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${trimmed}?autoplay=1&rel=0&playsinline=1`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  const isYtHost =
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be' ||
    host === 'youtube-nocookie.com';
  if (!isYtHost) return null;

  let videoId = '';
  const listId = parsed.searchParams.get('list') ?? '';

  if (host === 'youtu.be') {
    videoId = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
  } else {
    videoId = parsed.searchParams.get('v') ?? '';
    if (!videoId) {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') {
        videoId = parts[1] ?? '';
      }
    }
  }

  if (videoId && YT_ID_RE.test(videoId)) {
    const extraList =
      listId && YT_LIST_RE.test(listId) ? `&list=${encodeURIComponent(listId)}` : '';
    return {
      key: `${videoId}_${listId}`,
      defaultLabel: listId ? `Playlist / Lagu (${videoId})` : `Lagu (${videoId})`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1${extraList}`,
    };
  }

  if (listId && YT_LIST_RE.test(listId)) {
    return {
      key: `list_${listId}`,
      defaultLabel: `Playlist YouTube`,
      embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(listId)}&autoplay=1&rel=0&playsinline=1`,
    };
  }

  return null;
}

interface RadioBrowserStation {
  stationuuid: string;
  name: string;
  url_resolved: string;
  state: string;
  tags: string;
  codec: string;
}

interface MediaPlayerWidgetProps {
  open: boolean;
  onOpen?: () => void;
  onClose: () => void;
  gameMuted: boolean;
  onToggleGameMute: () => void;
  onPlayingChange?: (label: string | null) => void;
}

export function MediaPlayerWidget({
  open,
  onOpen,
  onClose,
  gameMuted,
  onToggleGameMute,
  onPlayingChange,
}: MediaPlayerWidgetProps) {
  const [tab, setTab] = useState<'radio' | 'youtube' | 'suara'>('radio');

  // Radio state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [stations, setStations] = useState<RadioStation[]>(DEFAULT_STATIONS);
  const [activeStation, setActiveStation] = useState<RadioStation | null>(null);
  const [radioBusy, setRadioBusy] = useState(false);
  const [radioError, setRadioError] = useState<string | null>(null);
  const [radioQuery, setRadioQuery] = useState('');
  const [searchingRadio, setSearchingRadio] = useState(false);
  const [customStreamUrl, setCustomStreamUrl] = useState('');
  const [radioVolume, setRadioVolume] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(RADIO_VOL_KEY));
      if (Number.isFinite(saved) && saved >= 0 && saved <= 1) return saved;
    } catch {
      // ignore storage errors
    }
    return 0.65;
  });

  // Game SFX & ambience volume
  const [gameVolume, setGameVolume] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(GAME_VOL_KEY));
      if (Number.isFinite(saved) && saved >= 0 && saved <= 1) return saved;
    } catch {
      // ignore storage errors
    }
    return audio.getVolume();
  });

  // YouTube state
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const ytSyncTimersRef = useRef<number[]>([]);
  const [ytInput, setYtInput] = useState('');
  const [ytTitleInput, setYtTitleInput] = useState('');
  const [ytError, setYtError] = useState<string | null>(null);
  const [activeYt, setActiveYt] = useState<SavedYoutubeItem | null>(null);
  const [ytMinimized, setYtMinimized] = useState(false);
  const [ytVolume, setYtVolume] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(YT_VOL_KEY));
      if (Number.isFinite(saved) && saved >= 0 && saved <= 1) return saved;
    } catch {
      // ignore storage errors
    }
    return 0.7;
  });
  const ytVolumeRef = useRef(ytVolume);
  ytVolumeRef.current = ytVolume;
  const [savedYt, setSavedYt] = useState<SavedYoutubeItem[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_YT_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter(
            (item) =>
              item &&
              typeof item.embedUrl === 'string' &&
              item.embedUrl.startsWith('https://www.youtube-nocookie.com/embed/')
          )
        : [];
    } catch {
      return [];
    }
  });

  const postYtCommand = (func: string, args: unknown[] = []) => {
    const win = ytIframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(JSON.stringify({ event: 'command', func, args }), YT_EMBED_ORIGIN);
  };

  const applyYtVolume = (vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    postYtCommand('setVolume', [Math.round(clamped * 100)]);
    postYtCommand(clamped <= 0 ? 'mute' : 'unMute');
  };

  const clearYtSyncTimers = () => {
    for (const id of ytSyncTimersRef.current) {
      window.clearTimeout(id);
    }
    ytSyncTimersRef.current = [];
  };

  const handleYtIframeLoad = () => {
    clearYtSyncTimers();
    const win = ytIframeRef.current?.contentWindow;
    if (win) {
      win.postMessage(
        JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
        YT_EMBED_ORIGIN
      );
    }
    // Retry briefly so volume applies even if YouTube player initializes after iframe load
    ytSyncTimersRef.current = [
      window.setTimeout(() => applyYtVolume(ytVolumeRef.current), 350),
      window.setTimeout(() => applyYtVolume(ytVolumeRef.current), 1100),
      window.setTimeout(() => applyYtVolume(ytVolumeRef.current), 2200),
    ];
  };

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== YT_EMBED_ORIGIN) return;
      if (!ytIframeRef.current || e.source !== ytIframeRef.current.contentWindow) return;
      if (typeof e.data !== 'string') return;
      try {
        const msg = JSON.parse(e.data) as { event?: string };
        if (msg.event === 'onReady') {
          applyYtVolume(ytVolumeRef.current);
        }
      } catch {
        // ignore non-JSON messages
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      clearYtSyncTimers();
      window.removeEventListener('message', onMessage);
    };
  }, []);

  // Apply persisted game volume on mount
  useEffect(() => {
    audio.setVolume(gameVolume);
  }, [gameVolume]);

  // Apply radio volume to audio element
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = radioVolume;
    }
    try {
      localStorage.setItem(RADIO_VOL_KEY, String(radioVolume));
    } catch {
      // ignore
    }
  }, [radioVolume]);

  // Apply and persist YouTube volume
  useEffect(() => {
    applyYtVolume(ytVolume);
    try {
      localStorage.setItem(YT_VOL_KEY, String(ytVolume));
    } catch {
      // ignore
    }
  }, [ytVolume]);

  // Report current playing label to HUD button
  useEffect(() => {
    const label = activeStation ? activeStation.name : activeYt ? activeYt.label : null;
    onPlayingChange?.(label);
  }, [activeStation, activeYt, onPlayingChange]);

  const stopRadio = () => {
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
    setActiveStation(null);
    setRadioBusy(false);
    setRadioError(null);
  };

  const playStation = async (station: RadioStation) => {
    const safeUrl = isSafeHttpsUrl(station.url);
    if (!safeUrl) {
      setRadioError('Gunakan tautan streaming HTTPS yang valid.');
      return;
    }
    // Pause YouTube if switching to Radio so audio doesn't clash
    if (activeYt) setActiveYt(null);
    setRadioError(null);
    setRadioBusy(true);
    setActiveStation({ ...station, url: safeUrl });

    const el = audioRef.current;
    if (!el) return;
    try {
      el.src = safeUrl;
      el.volume = radioVolume;
      await el.play();
      setRadioBusy(false);
    } catch {
      setRadioBusy(false);
      setRadioError(`Gagal memutar ${station.name}. Coba stasiun lain.`);
    }
  };

  const searchRadio = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? radioQuery).trim();
    if (overrideQuery !== undefined) setRadioQuery(overrideQuery);
    setSearchingRadio(true);
    setRadioError(null);
    try {
      const params = new URLSearchParams({
        countrycode: 'ID',
        hidebroken: 'true',
        order: 'clickcount',
        reverse: 'true',
        limit: '18',
      });
      if (q) params.set('name', q);
      const res = await fetch(
        `https://de1.api.radio-browser.info/json/stations/search?${params.toString()}`
      );
      if (!res.ok) throw new Error('Gagal mencari stasiun');
      const data = (await res.json()) as RadioBrowserStation[];
      const filtered: RadioStation[] = [];
      const seen = new Set<string>();
      for (const s of data) {
        const url = isSafeHttpsUrl(s.url_resolved);
        // Skip HLS .m3u8 playlists (unsupported on native Chrome <audio>)
        if (!url || /\.m3u8(\?|$)/i.test(url) || seen.has(url)) continue;
        seen.add(url);
        filtered.push({
          id: s.stationuuid,
          name: s.name.trim() || 'Radio Indonesia',
          url,
          subtitle: [s.state?.trim(), s.codec?.trim()].filter(Boolean).join(' · ') || 'Live HTTPS',
        });
        if (filtered.length >= 10) break;
      }
      if (filtered.length === 0) {
        // Fallback to tag search if name search returned nothing
        const tagParams = new URLSearchParams({
          countrycode: 'ID',
          hidebroken: 'true',
          order: 'clickcount',
          reverse: 'true',
          limit: '18',
          tag: q.toLowerCase(),
        });
        const tagRes = await fetch(
          `https://de1.api.radio-browser.info/json/stations/search?${tagParams.toString()}`
        );
        if (tagRes.ok) {
          const tagData = (await tagRes.json()) as RadioBrowserStation[];
          for (const s of tagData) {
            const url = isSafeHttpsUrl(s.url_resolved);
            if (!url || /\.m3u8(\?|$)/i.test(url) || seen.has(url)) continue;
            seen.add(url);
            filtered.push({
              id: s.stationuuid,
              name: s.name.trim() || 'Radio Indonesia',
              url,
              subtitle:
                [s.state?.trim(), s.codec?.trim()].filter(Boolean).join(' · ') || 'Live HTTPS',
            });
            if (filtered.length >= 10) break;
          }
        }
      }

      if (filtered.length > 0) {
        setStations(filtered);
      } else {
        setRadioError(`Tidak ada stasiun HTTPS untuk "${q}".`);
      }
    } catch {
      setRadioError('Gagal mengambil daftar radio online.');
    } finally {
      setSearchingRadio(false);
    }
  };

  const handleCustomStream = (e: React.FormEvent) => {
    e.preventDefault();
    const safeUrl = isSafeHttpsUrl(customStreamUrl);
    if (!safeUrl) {
      setRadioError('Masukkan URL stream radio diawali https://');
      return;
    }
    const label = (() => {
      try {
        return new URL(safeUrl).hostname.replace(/^www\./, '');
      } catch {
        return 'Radio Kustom';
      }
    })();
    void playStation({
      id: `custom-${Date.now()}`,
      name: `Stream: ${label}`,
      url: safeUrl,
      subtitle: 'Tautan Kustom',
    });
  };

  const persistSavedYt = (list: SavedYoutubeItem[]) => {
    setSavedYt(list);
    try {
      localStorage.setItem(SAVED_YT_KEY, JSON.stringify(list.slice(0, 12)));
    } catch {
      // ignore
    }
  };

  const handleLoadYoutube = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseYouTubeEmbed(ytInput);
    if (!parsed) {
      setYtError('Masukkan link video atau playlist YouTube yang valid.');
      return;
    }
    setYtError(null);
    stopRadio();
    const item: SavedYoutubeItem = {
      id: `${parsed.key}_${Date.now()}`,
      label: ytTitleInput.trim() || parsed.defaultLabel,
      rawUrl: ytInput.trim(),
      embedUrl: parsed.embedUrl,
    };
    setActiveYt(item);
    setYtMinimized(false);
    const deduped = [item, ...savedYt.filter((s) => s.embedUrl !== item.embedUrl)].slice(0, 10);
    persistSavedYt(deduped);
    setYtInput('');
    setYtTitleInput('');
  };

  const handleGameVolumeChange = (v: number) => {
    setGameVolume(v);
    audio.unlock();
    audio.setVolume(v);
    if (v > 0 && gameMuted) onToggleGameMute();
    try {
      localStorage.setItem(GAME_VOL_KEY, String(v));
    } catch {
      // ignore
    }
  };

  const showFloatingYt = useMemo(
    () => Boolean(activeYt) && (!open || ytMinimized || tab !== 'youtube'),
    [activeYt, open, ytMinimized, tab]
  );
  const activeYtEmbedUrl = useMemo(
    () => (activeYt ? ensureYoutubeJsApi(activeYt.embedUrl) : ''),
    [activeYt]
  );

  return (
    <>
      {/* Persistent hidden <audio> keeps live radio playing even when panel closes */}
      <audio
        ref={audioRef}
        preload="none"
        onPlaying={() => setRadioBusy(false)}
        onWaiting={() => setRadioBusy(true)}
        onError={() => {
          if (activeStation) {
            setRadioBusy(false);
            setRadioError(`Koneksi ke ${activeStation.name} terputus. Coba stasiun lain.`);
          }
        }}
      />

      {/* Compact YouTube player tucked neatly below the minimap so it never covers mobile buttons */}
      {showFloatingYt && activeYt && (
        <div
          className="pointer-events-auto absolute left-[max(0.75rem,env(safe-area-inset-left))] top-[calc(max(0.5rem,env(safe-area-inset-top))+88px)] sm:top-[calc(max(0.75rem,env(safe-area-inset-top))+96px)] landscape-short:top-[calc(max(0.5rem,env(safe-area-inset-top))+72px)] lg:left-[max(1.25rem,env(safe-area-inset-left))] lg:top-[calc(max(1rem,env(safe-area-inset-top))+114px)] z-[25] w-[144px] sm:w-[164px] landscape-short:w-[132px] lg:w-[200px] overflow-hidden rounded-xl border border-white/20 bg-[#151b23]/95 shadow-xl"
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-1 bg-black/55 px-1.5 py-0.5 text-[9px] text-white/90">
            <span className="truncate font-semibold">{activeYt.label}</span>
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={() => {
                  setTab('youtube');
                  setYtMinimized(false);
                  if (!open) onOpen?.();
                }}
                className="rounded p-0.5 text-white/75 hover:bg-white/10"
                aria-label="Perbesar YouTube"
              >
                <Maximize2 className="h-2.5 w-2.5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveYt(null)}
                className="rounded p-0.5 text-white/75 hover:bg-white/10"
                aria-label="Tutup YouTube"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          </div>
          <div className="aspect-video w-full bg-black">
            <iframe
              ref={ytIframeRef}
              key={activeYtEmbedUrl}
              src={activeYtEmbedUrl}
              title={activeYt.label}
              onLoad={handleYtIframeLoad}
              className="h-full w-full border-0"
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        </div>
      )}

      {/* Main collapsible Radio / YouTube / Suara panel */}
      {open && (
        <div
          className="pointer-events-auto absolute right-3 top-[calc(max(0.75rem,env(safe-area-inset-top))+56px)] z-40 w-[min(328px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-white/15 bg-[#151b23]/95 text-[#f4f6f8] shadow-2xl backdrop-blur-md"
          onClick={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <Music className="h-3.5 w-3.5 text-[#fcd34d]" />
              <span className="text-xs font-bold tracking-tight">Radio & Musik</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-6 w-6 items-center justify-center rounded-lg text-white/70 hover:bg-white/10"
              aria-label="Tutup pemutar"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Tabs */}
          <div className="grid grid-cols-3 gap-1 border-b border-white/10 p-1.5 text-[11px] font-semibold">
            {(
              [
                { id: 'radio', label: 'Radio' },
                { id: 'youtube', label: 'YouTube' },
                { id: 'suara', label: 'Suara' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  audio.unlock();
                  audio.playTap();
                  setTab(t.id);
                }}
                className={`rounded-lg py-1.5 transition ${
                  tab === t.id
                    ? 'bg-[#fcd34d] text-[#151b23]'
                    : 'bg-white/5 text-white/75 hover:bg-white/10'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="max-h-[340px] overflow-y-auto p-2.5 space-y-2.5">
            {tab === 'radio' && (
              <>
                {activeStation && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#6ee7b7]/35 bg-[#0f2920] px-2.5 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-bold text-[#6ee7b7]">
                        {activeStation.name}
                      </p>
                      <p className="text-[10px] text-white/65">
                        {radioBusy ? 'Sek loading, woles...' : 'Sedang diputar'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={stopRadio}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
                      aria-label="Hentikan radio"
                    >
                      <Square className="h-3 w-3 fill-current" />
                    </button>
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void searchRadio();
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={radioQuery}
                    onChange={(e) => setRadioQuery(e.target.value)}
                    placeholder="Cari radio (Malang, dangdut, jazz...)"
                    className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/35 px-2.5 py-1.5 text-[11px] text-white placeholder:text-white/40 focus:border-[#fcd34d]/60 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={searchingRadio}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 disabled:opacity-50"
                    aria-label="Cari radio"
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                </form>

                <div className="flex flex-wrap gap-1">
                  {QUICK_RADIO_QUERIES.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => void searchRadio(tag)}
                      className="rounded-md border border-white/12 bg-white/5 px-2 py-0.5 text-[10px] capitalize text-white/75 hover:bg-white/15"
                    >
                      {tag}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setStations(DEFAULT_STATIONS);
                      setRadioError(null);
                    }}
                    className="rounded-md border border-[#fcd34d]/35 bg-[#fcd34d]/10 px-2 py-0.5 text-[10px] text-[#fcd34d] hover:bg-[#fcd34d]/20"
                  >
                    Pilihan
                  </button>
                </div>

                {radioError && (
                  <p className="rounded-lg border border-rose-400/30 bg-rose-950/60 px-2 py-1 text-[10px] text-rose-200">
                    {radioError}
                  </p>
                )}

                <div className="space-y-1">
                  {stations.map((s) => {
                    const isActive = activeStation?.url === s.url;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => (isActive ? stopRadio() : void playStation(s))}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                          isActive
                            ? 'border-[#6ee7b7]/50 bg-[#0f2920]'
                            : 'border-white/10 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <Radio
                            className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-[#6ee7b7]' : 'text-white/55'}`}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-[11px] font-semibold">{s.name}</p>
                            {s.subtitle && (
                              <p className="truncate text-[9px] text-white/50">{s.subtitle}</p>
                            )}
                          </div>
                        </div>
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10 text-white">
                          {isActive ? (
                            <Square className="h-2.5 w-2.5 fill-current" />
                          ) : (
                            <Play className="h-2.5 w-2.5 fill-current" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <form onSubmit={handleCustomStream} className="border-t border-white/10 pt-2 space-y-1.5">
                  <p className="text-[10px] font-medium text-white/60">Tautan radio HTTPS lain</p>
                  <div className="flex gap-1.5">
                    <input
                      type="url"
                      value={customStreamUrl}
                      onChange={(e) => setCustomStreamUrl(e.target.value)}
                      placeholder="https://.../stream.mp3"
                      className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/35 px-2.5 py-1.5 text-[11px] text-white placeholder:text-white/35 focus:border-[#fcd34d]/60 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="shrink-0 rounded-lg bg-[#fcd34d] px-2.5 py-1.5 text-[10px] font-bold text-[#151b23] hover:bg-[#fde047]"
                    >
                      Putar
                    </button>
                  </div>
                </form>

                <label className="flex items-center gap-2 pt-1 text-[10px] text-white/70">
                  <span className="w-16 shrink-0">Vol Radio</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={radioVolume}
                    onChange={(e) => setRadioVolume(Number(e.target.value))}
                    className="h-1.5 flex-1 accent-[#fcd34d]"
                  />
                  <span className="w-7 text-right font-mono tabular-nums">
                    {Math.round(radioVolume * 100)}%
                  </span>
                </label>
              </>
            )}

            {tab === 'youtube' && (
              <>
                <form onSubmit={handleLoadYoutube} className="space-y-1.5">
                  <input
                    type="text"
                    value={ytInput}
                    onChange={(e) => setYtInput(e.target.value)}
                    placeholder="Tempel link video / playlist YouTube..."
                    className="w-full rounded-lg border border-white/15 bg-black/35 px-2.5 py-1.5 text-[11px] text-white placeholder:text-white/40 focus:border-[#fcd34d]/60 focus:outline-none"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={ytTitleInput}
                      onChange={(e) => setYtTitleInput(e.target.value)}
                      placeholder="Judul opsional (mis. Lagu Santai)"
                      className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/35 px-2.5 py-1.5 text-[11px] text-white placeholder:text-white/35 focus:border-[#fcd34d]/60 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="flex shrink-0 items-center gap-1 rounded-lg bg-[#fcd34d] px-2.5 py-1.5 text-[10px] font-bold text-[#151b23] hover:bg-[#fde047]"
                    >
                      <Plus className="h-3 w-3" />
                      Putar
                    </button>
                  </div>
                </form>

                {ytError && (
                  <p className="rounded-lg border border-rose-400/30 bg-rose-950/60 px-2 py-1 text-[10px] text-rose-200">
                    {ytError}
                  </p>
                )}

                {activeYt && !ytMinimized && (
                  <div className="overflow-hidden rounded-xl border border-white/15 bg-black">
                    <div className="flex items-center justify-between gap-2 bg-white/5 px-2 py-1 text-[10px]">
                      <span className="truncate font-semibold text-[#fcd34d]">{activeYt.label}</span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setYtMinimized(true)}
                          className="rounded p-0.5 text-white/75 hover:bg-white/10"
                          title="Perkecil ke sudut layar"
                        >
                          <Minimize2 className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveYt(null)}
                          className="rounded p-0.5 text-white/75 hover:bg-white/10"
                          title="Hentikan"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <div className="aspect-video w-full">
                      <iframe
                        ref={ytIframeRef}
                        key={activeYtEmbedUrl}
                        src={activeYtEmbedUrl}
                        title={activeYt.label}
                        onLoad={handleYtIframeLoad}
                        className="h-full w-full border-0"
                        allow="autoplay; encrypted-media; picture-in-picture"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                      />
                    </div>
                  </div>
                )}

                {savedYt.length > 0 && (
                  <div className="space-y-1 border-t border-white/10 pt-2">
                    <p className="text-[10px] font-medium text-white/60">Tersimpan</p>
                    {savedYt.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            stopRadio();
                            setActiveYt(item);
                            setYtMinimized(false);
                          }}
                          className="min-w-0 flex-1 truncate text-left text-[11px] font-medium hover:text-[#fcd34d]"
                        >
                          {item.label}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            persistSavedYt(savedYt.filter((s) => s.id !== item.id))
                          }
                          className="rounded p-1 text-white/50 hover:bg-white/10 hover:text-rose-300"
                          aria-label="Hapus simpanan"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <label className="flex items-center gap-2 pt-1 text-[10px] text-white/70">
                  <span className="w-16 shrink-0">Vol YouTube</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={ytVolume}
                    onChange={(e) => setYtVolume(Number(e.target.value))}
                    className="h-1.5 flex-1 accent-rose-400"
                  />
                  <span className="w-7 text-right font-mono tabular-nums">
                    {Math.round(ytVolume * 100)}%
                  </span>
                </label>

                <p className="text-[9px] leading-relaxed text-white/45">
                  Tutup panel ini untuk lanjut main — video YouTube otomatis mengecil di bawah peta
                  dan tetap berputar.
                </p>
              </>
            )}

            {tab === 'suara' && (
              <div className="space-y-3 py-1">
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                  <div>
                    <p className="text-[11px] font-semibold">Suara Kampung & Efek</p>
                    <p className="text-[9px] text-white/55">
                      Motor, burung, hujan, sungai, tapak jalan & jangkrik
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleGameMute}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition ${
                      gameMuted
                        ? 'border-rose-400/40 bg-rose-950/60 text-rose-200'
                        : 'border-[#6ee7b7]/40 bg-[#0f2920] text-[#6ee7b7]'
                    }`}
                    aria-label={gameMuted ? 'Nyalakan suara game' : 'Bisukan suara game'}
                  >
                    {gameMuted ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <label className="block space-y-1 text-[10px] text-white/75">
                  <div className="flex justify-between">
                    <span>Volume Alam & Efek Game</span>
                    <span className="font-mono tabular-nums">
                      {gameMuted ? '0%' : `${Math.round(gameVolume * 100)}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={gameMuted ? 0 : gameVolume}
                    onChange={(e) => handleGameVolumeChange(Number(e.target.value))}
                    className="h-1.5 w-full accent-[#6ee7b7]"
                  />
                </label>

                <label className="block space-y-1 text-[10px] text-white/75">
                  <div className="flex justify-between">
                    <span>Volume Radio</span>
                    <span className="font-mono tabular-nums">{Math.round(radioVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={radioVolume}
                    onChange={(e) => setRadioVolume(Number(e.target.value))}
                    className="h-1.5 w-full accent-[#fcd34d]"
                  />
                </label>

                <label className="block space-y-1 text-[10px] text-white/75">
                  <div className="flex justify-between">
                    <span>Volume YouTube</span>
                    <span className="font-mono tabular-nums">{Math.round(ytVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={ytVolume}
                    onChange={(e) => setYtVolume(Number(e.target.value))}
                    className="h-1.5 w-full accent-rose-400"
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

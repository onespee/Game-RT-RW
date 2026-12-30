import { Compass, MapPin, Mountain, X } from 'lucide-react';
import {
  HORIZON_CREDIT,
  HorizonDebugFrame,
  MALANG_DEBUG_COORDS,
} from '../game/horizonTerrain';
import { WeatherInfo, formatClock } from '../game/types';

interface HorizonDebugOverlayProps {
  frame: HorizonDebugFrame | null;
  weather: WeatherInfo;
  minutes: number;
  tzLabel: string;
  isTestingMalang: boolean;
  onToggleTestMalang: () => void;
  onClose: () => void;
}

export function HorizonDebugOverlay({
  frame,
  weather,
  minutes,
  tzLabel,
  isTestingMalang,
  onToggleTestMalang,
  onClose,
}: HorizonDebugOverlayProps) {
  const sunriseStr =
    weather.sunriseMinutes !== undefined ? formatClock(weather.sunriseMinutes) : '--:--';
  const sunsetStr =
    weather.sunsetMinutes !== undefined ? formatClock(weather.sunsetMinutes) : '--:--';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden select-none">
      {/* Projected Compass Directions */}
      {frame?.compass.map((cp) => (
        <div
          key={cp.id}
          style={{ left: `${cp.x}px`, top: `${cp.y}px` }}
          className="absolute -translate-x-1/2 translate-y-1 flex flex-col items-center"
        >
          <span className="h-2.5 w-px bg-amber-300/80 shadow" />
          <span
            className={`mt-0.5 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold shadow ${
              cp.label === 'U'
                ? 'bg-rose-600/90 text-white'
                : 'bg-[#0f172a]/80 text-amber-200 border border-amber-300/40'
            }`}
          >
            {cp.label}
          </span>
        </div>
      ))}

      {/* Projected Peak Labels directly above silhouette crests */}
      {frame?.peaks.map((pk) => (
        <div
          key={pk.id}
          style={{ left: `${pk.x}px`, top: `${pk.y}px` }}
          className="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center"
        >
          <div className="whitespace-nowrap rounded-md border border-sky-300/60 bg-[#0b1220]/88 px-1.5 py-0.5 text-center shadow-lg">
            <span className="block text-[10.5px] font-bold leading-tight text-sky-200">
              {pk.label}
            </span>
            <span className="block font-mono text-[9px] leading-tight text-white/75 tabular-nums">
              {pk.distKm} km · {pk.bearingDeg}°
            </span>
          </div>
          <span className="h-4 w-px bg-sky-300/90" />
          <span className="h-1.5 w-1.5 rounded-full bg-sky-300 ring-2 ring-[#0b1220]" />
        </div>
      ))}

      {/* Compact Debug Control Panel */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="pointer-events-auto absolute bottom-20 left-3 z-20 w-[268px] max-w-[calc(100vw-24px)] rounded-xl border border-sky-300/35 bg-[#0f172a]/90 p-2.5 text-[10px] text-white shadow-xl backdrop-blur-sm"
      >
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
          <div className="flex items-center gap-1.5 font-bold text-sky-200">
            <Mountain className="h-3.5 w-3.5" />
            <span>Debug Langit & Gunung</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Matikan mode debug"
            className="flex h-5 w-5 items-center justify-center rounded bg-white/10 text-white/80 hover:bg-white/20"
          >
            <X className="h-3 w-3" />
          </button>
        </div>

        <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono text-[9.5px] text-white/85 tabular-nums">
          <span>
            Lat/Lon: {frame ? `${frame.lat.toFixed(2)}, ${frame.lon.toFixed(2)}` : '--'}
          </span>
          <span>
            Jam: {formatClock(minutes)} {tzLabel}
          </span>
          <span>
            WMO: {weather.weatherCode} ({weather.condition})
          </span>
          <span>
            Awan: {weather.cloudCover}% · {weather.windKmh} km/j
          </span>
          <span>
            Terbit/Benam: {sunriseStr}/{sunsetStr}
          </span>
          <span>
            Mth: {frame ? `${frame.sunAltDeg}° / ${frame.sunAzDeg}°` : '--'}
          </span>
          <span>
            Bln: {frame ? `${frame.moonAltDeg}° / ${frame.moonAzDeg}°` : '--'}
          </span>
          <span>
            Tile:{' '}
            {frame
              ? frame.status === 'loading'
                ? 'Sek loading, woles...'
                : frame.status === 'error'
                  ? 'Gagal'
                  : `${frame.tilesLoaded}/${frame.tilesTotal} (${frame.maxElevDeg}°)`
              : '--'}
          </span>
        </div>

        <div className="mt-2 flex gap-1.5">
          <button
            type="button"
            onClick={onToggleTestMalang}
            className={`flex flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold transition active:scale-95 ${
              isTestingMalang
                ? 'border-amber-300 bg-amber-300 text-[#12161c]'
                : 'border-sky-300/40 bg-sky-500/15 text-sky-100 hover:bg-sky-500/25'
            }`}
          >
            {isTestingMalang ? (
              <>
                <MapPin className="h-3 w-3" />
                <span>Lokasi Asli</span>
              </>
            ) : (
              <>
                <Compass className="h-3 w-3" />
                <span>Tes Malang ({MALANG_DEBUG_COORDS.lat}, {MALANG_DEBUG_COORDS.lon})</span>
              </>
            )}
          </button>
        </div>

        <p className="mt-1.5 text-[8.5px] leading-snug text-white/55">{HORIZON_CREDIT}</p>
      </div>
    </div>
  );
}

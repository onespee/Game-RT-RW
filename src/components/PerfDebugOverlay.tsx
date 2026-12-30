import { Activity, X } from 'lucide-react';
import { PerfDebugStats } from '../game/KampungEngine';

interface PerfDebugOverlayProps {
  stats: PerfDebugStats | null;
  onClose: () => void;
}

function formatTriangles(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)} jt`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)} rb`;
  return String(Math.round(n));
}

export function PerfDebugOverlay({ stats, onClose }: PerfDebugOverlayProps) {
  const fps = stats?.fps ?? null;
  const fpsClass =
    fps === null
      ? 'text-white/70'
      : fps >= 45
        ? 'text-emerald-300'
        : fps >= 30
          ? 'text-amber-300'
          : 'text-rose-300';

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="pointer-events-auto fixed left-3 top-[92px] z-30 w-[190px] rounded-xl border border-emerald-400/35 bg-[#0f172a]/92 px-2.5 py-2 text-[10px] text-white shadow-xl lg:left-5 lg:top-[132px]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1">
        <div className="flex items-center gap-1.5 font-bold text-emerald-200">
          <Activity className="h-3.5 w-3.5 shrink-0" />
          <span>Debug Performa</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Matikan debug performa"
          className="flex h-4.5 w-4.5 items-center justify-center rounded bg-white/10 text-white/80 hover:bg-white/20"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      <div className="mt-1.5 space-y-1 font-mono tabular-nums">
        <div className="flex items-baseline justify-between">
          <span className="text-white/65">FPS</span>
          <span className={`text-[12px] font-bold ${fpsClass}`}>
            {stats ? `${stats.fps} (${stats.frameMs.toFixed(1)} ms)` : '--'}
          </span>
        </div>
        <div className="flex items-baseline justify-between">
          <span className="text-white/65">Draw call</span>
          <span className="font-bold text-white">{stats ? stats.calls.toLocaleString('id-ID') : '--'}</span>
        </div>
        <div className="flex items-baseline justify-between">
          <span className="text-white/65">Segitiga</span>
          <span className="font-bold text-white" title={stats ? String(stats.triangles) : undefined}>
            {stats ? formatTriangles(stats.triangles) : '--'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-x-2 border-t border-white/10 pt-1 text-[9px] text-white/65">
          <span>Geo: {stats ? stats.geometries : '--'}</span>
          <span>Tex: {stats ? stats.textures : '--'}</span>
          <span>PR: {stats ? stats.pixelRatio.toFixed(2) : '--'}</span>
          <span>{stats ? (stats.usingComposer ? 'Composer' : 'Direct') : '--'}</span>
        </div>
      </div>
    </div>
  );
}

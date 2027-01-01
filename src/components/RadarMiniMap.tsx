import { useEffect, useRef, useState } from 'react';
import { MapDataset } from '../game/types';
import { NPC_PROFILES } from '../game/dialogues';

interface ActiveThreatPos {
  kind: 'maling' | 'preman';
  x: number;
  z: number;
}

interface RadarMiniMapProps {
  map: MapDataset;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  beaconTarget: { x: number; z: number; label: string } | null;
  activeThreat?: ActiveThreatPos | null;
  gotCleaned: boolean[];
  rondaVisited: boolean[];
  onOpenFullMap: () => void;
}

const TILE_ZOOM = 18;
const TILE_SIZE = 256;
const tileCache = new Map<string, HTMLImageElement | 'error'>();

function localToLatLon(x: number, z: number, center: { lat: number; lon: number }) {
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((center.lat * Math.PI) / 180);
  return { lat: center.lat - z / latScale, lon: center.lon + x / lonScale };
}

function latLonToWorldPx(lat: number, lon: number, zoom: number) {
  const n = 2 ** zoom;
  const x = ((lon + 180) / 360) * n * TILE_SIZE;
  const rad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n * TILE_SIZE;
  return { x, y };
}

export function RadarMiniMap({
  map,
  playerX,
  playerZ,
  playerYaw,
  beaconTarget,
  activeThreat = null,
  gotCleaned,
  rondaVisited,
  onOpenFullMap,
}: RadarMiniMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tileTick, setTileTick] = useState(0);
  const [pulsePhase, setPulsePhase] = useState(0);

  // Smooth pulsing ring only while a maling/preman is active (throttled ~16fps to stay light on mobile)
  useEffect(() => {
    if (!activeThreat) return;
    let raf = 0;
    const start = performance.now();
    let lastEmit = 0;
    const step = (now: number) => {
      if (now - lastEmit >= 60) {
        lastEmit = now;
        setPulsePhase(((now - start) / 900) % 1);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [activeThreat !== null]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 80;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2 - 2;
    const scale = 1.05; // px per meter on radar

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // Base fallback tint while OSM tiles load
    ctx.fillStyle = '#1f2823';
    ctx.fillRect(0, 0, size, size);

    // Draw real OpenStreetMap raster tiles behind vector overlays
    const playerGeo = localToLatLon(playerX, playerZ, map.center);
    const centerPx = latLonToWorldPx(playerGeo.lat, playerGeo.lon, TILE_ZOOM);
    const metersPerTilePx =
      (156543.03392 * Math.cos((map.center.lat * Math.PI) / 180)) / 2 ** TILE_ZOOM;
    const drawTileScale = metersPerTilePx * scale;
    const tileDrawSize = TILE_SIZE * drawTileScale;

    const centerTileX = Math.floor(centerPx.x / TILE_SIZE);
    const centerTileY = Math.floor(centerPx.y / TILE_SIZE);

    let drewRealTile = false;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const tx = centerTileX + dx;
        const ty = centerTileY + dy;
        const key = `${TILE_ZOOM}/${tx}/${ty}`;
        const cached = tileCache.get(key);
        if (!cached) {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            tileCache.set(key, img);
            setTileTick((t) => t + 1);
          };
          img.onerror = () => {
            tileCache.set(key, 'error');
          };
          img.src = `https://tile.openstreetmap.org/${key}.png`;
          tileCache.set(key, img);
        } else if (cached !== 'error' && cached.complete && cached.naturalWidth > 0) {
          const screenX = cx + (tx * TILE_SIZE - centerPx.x) * drawTileScale;
          const screenY = cy + (ty * TILE_SIZE - centerPx.y) * drawTileScale;
          ctx.drawImage(cached, screenX, screenY, tileDrawSize, tileDrawSize);
          drewRealTile = true;
        }
      }
    }

    const toX = (wx: number) => cx + (wx - playerX) * scale;
    const toY = (wz: number) => cy + (wz - playerZ) * scale;

    if (!drewRealTile) {
      // Vector fallback roads & buildings while tiles load
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const road of map.roads) {
        if (road.points.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(toX(road.points[0].x), toY(road.points[0].z));
        for (let i = 1; i < road.points.length; i++) {
          ctx.lineTo(toX(road.points[i].x), toY(road.points[i].z));
        }
        ctx.strokeStyle = '#505966';
        ctx.lineWidth = Math.max(2.5, road.width * scale * 0.72);
        ctx.stroke();
      }
      ctx.fillStyle = '#333b45';
      for (const b of map.buildings) {
        if (b.polygon.length < 3) continue;
        ctx.beginPath();
        ctx.moveTo(toX(b.polygon[0].x), toY(b.polygon[0].z));
        for (let i = 1; i < b.polygon.length; i++) {
          ctx.lineTo(toX(b.polygon[i].x), toY(b.polygon[i].z));
        }
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Very subtle contrast veil so pins and GPS line stay crisp over bright street map tiles
      ctx.fillStyle = 'rgba(18, 22, 28, 0.22)';
      ctx.fillRect(0, 0, size, size);
    }

    const A = map.anchors;
    const drawPin = (wx: number, wz: number, color: string, label: string) => {
      const px = toX(wx);
      const py = toY(wz);
      ctx.beginPath();
      ctx.arc(px, py, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#12161c';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#12161c';
      ctx.font = 'bold 6.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px, py + 0.3);
    };

    // Show ALL remaining Got kerja bakti pins in cyan/blue
    (['got_1', 'got_2', 'got_3'] as const).forEach((gid, idx) => {
      if (!gotCleaned[idx]) {
        drawPin(A[gid].x, A[gid].z, '#38bdf8', 'G');
      }
    });

    // Show unvisited ronda pins
    (['ronda_1', 'ronda_2'] as const).forEach((rid, idx) => {
      if (!rondaVisited[idx]) {
        const px = toX(A[rid].x);
        const py = toY(A[rid].z);
        ctx.beginPath();
        ctx.arc(px, py, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = '#c084fc';
        ctx.fill();
      }
    });

    // Key landmark letter pins: Rumah (R), Warung (W), Poskamling (P)
    drawPin(A.rumah_pemain.x, A.rumah_pemain.z, '#4ade80', 'R');
    drawPin(A.warung_sri.x, A.warung_sri.z, '#fb923c', 'W');
    drawPin(A.poskamling.x, A.poskamling.z, '#a3e635', 'P');

    // NPC dots (Pak RT rendered as crisp gold RT pin)
    for (const npc of NPC_PROFILES) {
      if (npc.id === 'mba_sri') continue;
      if (npc.id === 'pak_rt') {
        drawPin(npc.x, npc.z, '#f2b705', 'RT');
        continue;
      }
      ctx.beginPath();
      ctx.arc(toX(npc.x), toY(npc.z), 2.3, 0, Math.PI * 2);
      ctx.fillStyle = npc.accentColor;
      ctx.fill();
    }

    // Active mission dashed GPS line + target marker (clamped to rim)
    if (beaconTarget) {
      let bx = (beaconTarget.x - playerX) * scale;
      let by = (beaconTarget.z - playerZ) * scale;
      const d = Math.hypot(bx, by);
      const maxD = r - 7;
      if (d > maxD && d > 0.01) {
        bx = (bx / d) * maxD;
        by = (by / d) * maxD;
      }

      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([3, 3]);
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + bx, cy + by);
      ctx.strokeStyle = '#f2b705';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(cx + bx, cy + by, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = '#f2b705';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#12161c';
      ctx.stroke();
    }

    // Active Maling / Preman glowing pulsing danger beacon (clamped to radar rim so direction is always clear!)
    if (activeThreat) {
      const isMaling = activeThreat.kind === 'maling';
      const baseHex = isMaling ? '#ef4444' : '#f97316';
      const glowRgba = isMaling ? 'rgba(239,68,68,' : 'rgba(249,115,22,';
      let tx = (activeThreat.x - playerX) * scale;
      let ty = (activeThreat.z - playerZ) * scale;
      const distPx = Math.hypot(tx, ty);
      const maxD = r - 7.5;
      if (distPx > maxD && distPx > 0.01) {
        tx = (tx / distPx) * maxD;
        ty = (ty / distPx) * maxD;
      }
      const px = cx + tx;
      const py = cy + ty;

      // Dashed tracking line from player to threat
      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([2.5, 2.5]);
      ctx.moveTo(cx, cy);
      ctx.lineTo(px, py);
      ctx.strokeStyle = `${glowRgba}0.82)`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // Expanding glowing ping ring
      const pingR = 5.5 + pulsePhase * 12;
      const pingAlpha = Math.max(0, 1 - pulsePhase) * 0.9;
      ctx.beginPath();
      ctx.arc(px, py, pingR, 0, Math.PI * 2);
      ctx.strokeStyle = `${glowRgba}${pingAlpha.toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Secondary soft halo
      ctx.beginPath();
      ctx.arc(px, py, 8.2, 0, Math.PI * 2);
      ctx.fillStyle = `${glowRgba}0.32)`;
      ctx.fill();

      // Core threat marker dot
      ctx.beginPath();
      ctx.arc(px, py, 5.6, 0, Math.PI * 2);
      ctx.fillStyle = baseHex;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#fef2f2';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 7.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isMaling ? 'M' : '!', px, py + 0.4);
    }

    // Player heading arrow
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI - playerYaw);
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fillStyle = '#12161c';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -5.2);
    ctx.lineTo(3.4, 4);
    ctx.lineTo(0, 1.8);
    ctx.lineTo(-3.4, 4);
    ctx.closePath();
    ctx.fillStyle = '#f4f6f8';
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // Outer rim (glows red/orange while threat is active)
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    if (activeThreat) {
      const pulse = 0.55 + 0.45 * Math.sin(pulsePhase * Math.PI * 2);
      ctx.strokeStyle =
        activeThreat.kind === 'maling'
          ? `rgba(239,68,68,${pulse.toFixed(2)})`
          : `rgba(249,115,22,${pulse.toFixed(2)})`;
      ctx.lineWidth = 2.8;
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
    }
    ctx.stroke();
  }, [map, playerX, playerZ, playerYaw, beaconTarget, activeThreat, gotCleaned, rondaVisited, tileTick, pulsePhase]);

  const threatDist = activeThreat
    ? Math.max(0, Math.round(Math.hypot(activeThreat.x - playerX, activeThreat.z - playerZ)))
    : null;
  const isMaling = activeThreat?.kind === 'maling';

  return (
    <button
      type="button"
      data-tour="radar"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onOpenFullMap();
      }}
      className="pointer-events-auto relative h-[68px] w-[68px] sm:h-[80px] sm:w-[80px] landscape-short:h-[60px] landscape-short:w-[60px] lg:h-[104px] lg:w-[104px] shrink-0 rounded-full touch-manipulation cursor-pointer active:scale-95 transition-transform"
      aria-label={
        activeThreat
          ? `Peringatan ${isMaling ? 'Maling' : 'Preman'} ${threatDist} meter - Buka Peta Lengkap`
          : 'Buka Peta Lengkap'
      }
      title={
        activeThreat
          ? `${isMaling ? 'Maling' : 'Preman'} terdeteksi ${threatDist}m! Ketuk untuk buka peta`
          : 'Ketuk untuk buka Peta Lengkap'
      }
    >
      {activeThreat && (
        <span
          className={`pointer-events-none absolute -inset-1 rounded-full animate-ping opacity-55 ${
            isMaling ? 'bg-red-500/45' : 'bg-orange-500/45'
          }`}
          aria-hidden="true"
        />
      )}
      <canvas ref={canvasRef} className="pointer-events-none relative block h-full w-full rounded-full" />
      <span
        className={`pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 whitespace-nowrap rounded border px-1.5 text-[8.5px] sm:text-[9px] font-bold tracking-wide ${
          activeThreat
            ? isMaling
              ? 'border-red-300/60 bg-red-600 text-white shadow-[0_0_8px_rgba(239,68,68,0.8)]'
              : 'border-orange-300/60 bg-orange-600 text-white shadow-[0_0_8px_rgba(249,115,22,0.8)]'
            : 'border-white/20 bg-[#161b22] text-[#fcd34d]'
        }`}
      >
        {activeThreat ? `${isMaling ? 'MALING' : 'PREMAN'} ${threatDist}m` : 'Peta Asli'}
      </span>
    </button>
  );
}

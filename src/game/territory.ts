import type { TerritoryPoint } from './types';

export const MIN_BOUNDARY_POINTS = 3;
export const MAX_BOUNDARY_POINTS = 40;
export const DEFAULT_BOUNDARY_HALF_METERS = 75;
export const FOUNDER_STARTER_BONUS_RP = 250000;
export const FOUNDER_COMMISSION_RATE = 0.1;
export const EXPANDED_AREA_UNLOCK_BUILDINGS = 5;
export const STARTER_MAX_AREA_M2 = 50000; // ~224x224m
export const EXPANDED_MAX_AREA_M2 = 160000; // ~400x400m

export function getTerritoryTierInfo(buildingCount: number): {
  unlocked: boolean;
  maxAreaM2: number;
  currentBuildings: number;
  targetBuildings: number;
  autoHalfMeters: number;
} {
  const safeCount = Math.max(0, Math.floor(buildingCount || 0));
  const unlocked = safeCount >= EXPANDED_AREA_UNLOCK_BUILDINGS;
  return {
    unlocked,
    maxAreaM2: unlocked ? EXPANDED_MAX_AREA_M2 : STARTER_MAX_AREA_M2,
    currentBuildings: safeCount,
    targetBuildings: EXPANDED_AREA_UNLOCK_BUILDINGS,
    autoHalfMeters: unlocked ? 120 : DEFAULT_BOUNDARY_HALF_METERS,
  };
}

export function sanitizeBoundary(raw: unknown): TerritoryPoint[] | undefined {
  if (!Array.isArray(raw) || raw.length < MIN_BOUNDARY_POINTS) return undefined;
  const out: TerritoryPoint[] = [];
  for (const pt of raw.slice(0, MAX_BOUNDARY_POINTS)) {
    if (!pt || typeof pt !== 'object') return undefined;
    const p = pt as { lat?: unknown; lon?: unknown };
    const lat = Number(p.lat);
    const lon = Number(p.lon);
    if (
      !Number.isFinite(lat) ||
      lat < -85 ||
      lat > 85 ||
      !Number.isFinite(lon) ||
      lon < -180 ||
      lon > 180
    ) {
      return undefined;
    }
    out.push({
      lat: Math.round(lat * 1000000) / 1000000,
      lon: Math.round(lon * 1000000) / 1000000,
    });
  }
  return out.length >= MIN_BOUNDARY_POINTS ? out : undefined;
}

export function createDefaultBoundaryAround(
  lat: number,
  lon: number,
  halfMeters = DEFAULT_BOUNDARY_HALF_METERS
): TerritoryPoint[] {
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((lat * Math.PI) / 180);
  const dLat = halfMeters / latScale;
  const dLon = halfMeters / Math.max(10000, lonScale);
  const round = (v: number) => Math.round(v * 1000000) / 1000000;
  return [
    { lat: round(lat + dLat), lon: round(lon - dLon) },
    { lat: round(lat + dLat), lon: round(lon + dLon) },
    { lat: round(lat - dLat), lon: round(lon + dLon) },
    { lat: round(lat - dLat), lon: round(lon - dLon) },
  ];
}

export function latLonToLocalMeters(
  pt: TerritoryPoint,
  origin: TerritoryPoint
): { x: number; z: number } {
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((origin.lat * Math.PI) / 180);
  return {
    x: (pt.lon - origin.lon) * lonScale,
    z: -(pt.lat - origin.lat) * latScale,
  };
}

export function isPointInsideBoundary(
  pt: TerritoryPoint,
  boundary?: TerritoryPoint[]
): boolean {
  if (!boundary || boundary.length < MIN_BOUNDARY_POINTS) return true;
  const origin = boundary[0];
  const p = latLonToLocalMeters(pt, origin);
  const poly = boundary.map((b) => latLonToLocalMeters(b, origin));

  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect =
      zi > p.z !== zj > p.z && p.x < ((xj - xi) * (p.z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function arePointsInsideBoundary(
  points: TerritoryPoint[],
  boundary?: TerritoryPoint[]
): boolean {
  if (!boundary || boundary.length < MIN_BOUNDARY_POINTS) return true;
  return points.every((pt) => isPointInsideBoundary(pt, boundary));
}

export function computeBoundaryAreaM2(boundary?: TerritoryPoint[]): number {
  if (!boundary || boundary.length < MIN_BOUNDARY_POINTS) return 0;
  const origin = boundary[0];
  const poly = boundary.map((b) => latLonToLocalMeters(b, origin));
  let area = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    area += poly[j].x * poly[i].z - poly[i].x * poly[j].z;
  }
  return Math.round(Math.abs(area) * 0.5);
}

export function formatAreaLabel(areaM2: number): string {
  if (areaM2 <= 0) return 'Bebas';
  if (areaM2 >= 10000) {
    return `${(areaM2 / 10000).toFixed(2).replace('.', ',')} ha`;
  }
  return `${areaM2.toLocaleString('id-ID')} m²`;
}

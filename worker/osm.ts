import { BBOX_HALF_LAT, BBOX_HALF_LON } from './shared';

interface OsmElement {
  type: 'node' | 'way';
  id: number;
  geometry?: Array<{ lat: number; lon: number }>;
  tags?: Record<string, string>;
}

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.openstreetmap.fr/api/interpreter',
];

const HIGHWAY_FILTER_RE =
  /^(primary|secondary|tertiary|residential|living_street|service|unclassified|footway|path|pedestrian|track|alley|steps)$/;

function projectToLocalMeters(
  lat: number,
  lon: number,
  center: { lat: number; lon: number }
): { x: number; z: number } {
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((center.lat * Math.PI) / 180);
  const x = (lon - center.lon) * lonScale;
  const z = -(lat - center.lat) * latScale;
  return { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100 };
}

function polyAreaMeters(pts: Array<{ x: number; z: number }>): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    a += pts[i].x * pts[j].z - pts[j].x * pts[i].z;
  }
  return Math.abs(a) * 0.5;
}

function classifyMajorLandmark(
  tags: Record<string, string>,
  area: number
): { landmarkType: string; suggestedKind?: string; height: number } | null {
  if (tags.highway) return null;
  const nameRaw = (tags.name ?? '').trim();
  if (!nameRaw) return null;
  const b = (tags.building ?? '').toLowerCase();
  const a = (tags.amenity ?? '').toLowerCase();
  const s = (tags.shop ?? '').toLowerCase();
  const nm = nameRaw.toLowerCase();

  if (
    b === 'mosque' ||
    nm.includes('masjid') ||
    nm.includes('musala') ||
    nm.includes('mushola') ||
    nm.includes('majsid')
  ) {
    return { landmarkType: 'masjid', suggestedKind: 'musala', height: 6.5 };
  }
  if (nm.includes('dome') && (nm.includes('unisma') || area > 1500)) {
    return { landmarkType: 'dome', height: 16.0 };
  }
  if (s === 'mall' || a === 'mall' || nm.includes('mall dinoyo') || nm.startsWith('mall ')) {
    return { landmarkType: 'mall', height: 13.5 };
  }
  if (a === 'marketplace' || nm.includes('pasar terpadu')) {
    return { landmarkType: 'pasar', height: 8.5 };
  }
  if (
    a === 'university' ||
    a === 'college' ||
    b === 'university' ||
    nm.includes('unisma') ||
    nm.includes('universitas')
  ) {
    return { landmarkType: 'kampus', height: area > 8000 ? 0.25 : 11.0 };
  }
  if (a === 'hospital' || nm.includes('rumah sakit') || nm.startsWith('rs ')) {
    return { landmarkType: 'kampus', height: 10.5 };
  }
  if (
    a === 'school' ||
    nm.includes('sd negeri') ||
    nm.includes('sma ') ||
    nm.includes('smp ') ||
    nm.includes('pesantren') ||
    nm.includes('madrasah') ||
    nm.includes('wahid hasyim')
  ) {
    return { landmarkType: 'sekolah', height: !b ? 0.25 : 7.5 };
  }
  if (a === 'place_of_worship') {
    return { landmarkType: 'ibadah', height: 7.0 };
  }
  return null;
}

async function queryOverpassMirrors(query: string, timeoutMs = 8000): Promise<OsmElement[]> {
  let lastErr: Error | null = null;
  for (const endpoint of OVERPASS_MIRRORS) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'OyiKerDinoyo/1.2',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      if (!res.ok) {
        lastErr = new Error(`Overpass HTTP ${res.status}`);
        continue;
      }
      const json = (await res.json()) as { elements?: OsmElement[] };
      if (Array.isArray(json.elements) && json.elements.length > 0) {
        return json.elements;
      }
      lastErr = new Error('Empty Overpass response');
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error('Overpass error');
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastErr ?? new Error('All Overpass mirrors failed');
}

export async function fetchOverpassRoadsOnly(center: { lat: number; lon: number }) {
  const south = (center.lat - BBOX_HALF_LAT).toFixed(6);
  const west = (center.lon - BBOX_HALF_LON).toFixed(6);
  const north = (center.lat + BBOX_HALF_LAT).toFixed(6);
  const east = (center.lon + BBOX_HALF_LON).toFixed(6);

  const query = `[out:json][timeout:10];way["highway"](${south},${west},${north},${east});out geom;`;
  const elements = await queryOverpassMirrors(query, 7500);

  const roads: Array<{
    id: string;
    name: string;
    kind: string;
    width: number;
    points: Array<{ x: number; z: number }>;
  }> = [];

  for (const el of elements) {
    if (el.type !== 'way' || !el.geometry || el.geometry.length < 2) continue;
    const tags = el.tags ?? {};
    const hw = tags.highway ?? '';
    if (!HIGHWAY_FILTER_RE.test(hw)) continue;
    const rawPts = el.geometry.map((g) => projectToLocalMeters(g.lat, g.lon, center));
    if (!rawPts.some((p) => Math.abs(p.x) <= 170 && Math.abs(p.z) <= 170)) continue;
    const pts = rawPts.filter((p) => Math.abs(p.x) <= 240 && Math.abs(p.z) <= 240);
    if (pts.length < 2) continue;

    const width =
      hw === 'primary' || hw === 'secondary'
        ? 8.0
        : hw === 'tertiary' || hw === 'residential'
          ? 5.2
          : hw === 'service' || hw === 'living_street'
            ? 3.8
            : 2.8;
    roads.push({
      id: `osm_r_${el.id}`,
      name: tags.name ?? (hw === 'footway' || hw === 'path' ? 'Gang Dinoyo' : 'Jalan Dinoyo'),
      kind: hw,
      width,
      points: pts,
    });
  }

  if (roads.length < 1) {
    throw new Error('No roads found in box');
  }

  const roadDistSq = (r: { points: Array<{ x: number; z: number }> }) => {
    let best = Infinity;
    for (const p of r.points) {
      const d = p.x * p.x + p.z * p.z;
      if (d < best) best = d;
    }
    return best;
  };
  roads.sort((a, b) => roadDistSq(a) - roadDistSq(b));

  return {
    source: 'osm_live' as const,
    attribution: '© OpenStreetMap contributors',
    center,
    radius: 145,
    roads: roads.slice(0, 90),
    buildings: [],
    fetchedAt: Date.now(),
  };
}

export async function fetchOverpassDinoyo(center: { lat: number; lon: number }) {
  const roadSouth = (center.lat - BBOX_HALF_LAT).toFixed(6);
  const roadWest = (center.lon - BBOX_HALF_LON).toFixed(6);
  const roadNorth = (center.lat + BBOX_HALF_LAT).toFixed(6);
  const roadEast = (center.lon + BBOX_HALF_LON).toFixed(6);

  const lmLat = 0.0029;
  const lmLon = 0.0033;
  const lmSouth = (center.lat - lmLat).toFixed(6);
  const lmWest = (center.lon - lmLon).toFixed(6);
  const lmNorth = (center.lat + lmLat).toFixed(6);
  const lmEast = (center.lon + lmLon).toFixed(6);

  const query = `[out:json][timeout:14];(way["highway"](${roadSouth},${roadWest},${roadNorth},${roadEast});way["amenity"~"^(place_of_worship|university|college|school|hospital|mall|marketplace)$"](${lmSouth},${lmWest},${lmNorth},${lmEast});way["shop"="mall"](${lmSouth},${lmWest},${lmNorth},${lmEast});way["building"="mosque"](${lmSouth},${lmWest},${lmNorth},${lmEast});way["building"="university"](${lmSouth},${lmWest},${lmNorth},${lmEast});way["name"~"masjid|musala|mushola|majsid|unisma|universitas|mall dinoyo|pasar terpadu|sd negeri|pondok pesantren|sma islam|wahid hasyim",i](${lmSouth},${lmWest},${lmNorth},${lmEast}););out geom;`;

  const elements = await queryOverpassMirrors(query, 9500);

  const roads: Array<{
    id: string;
    name: string;
    kind: string;
    width: number;
    points: Array<{ x: number; z: number }>;
  }> = [];

  const buildings: Array<{
    id: string;
    name?: string;
    height: number;
    polygon: Array<{ x: number; z: number }>;
    cx: number;
    cz: number;
    suggestedKind?: string;
    landmarkType?: string;
  }> = [];
  const seenNames = new Set<string>();

  for (const el of elements) {
    if (el.type !== 'way' || !el.geometry || el.geometry.length < 2) continue;
    const tags = el.tags ?? {};
    if (tags.highway) {
      const hw = tags.highway;
      if (!HIGHWAY_FILTER_RE.test(hw)) continue;
      const rawPts = el.geometry.map((g) => projectToLocalMeters(g.lat, g.lon, center));
      if (!rawPts.some((p) => Math.abs(p.x) <= 210 && Math.abs(p.z) <= 210)) continue;
      const pts = rawPts.filter((p) => Math.abs(p.x) <= 280 && Math.abs(p.z) <= 280);
      if (pts.length < 2) continue;
      const width =
        hw === 'primary' || hw === 'secondary'
          ? 8.0
          : hw === 'tertiary' || hw === 'residential'
            ? 5.2
            : hw === 'service' || hw === 'living_street'
              ? 3.8
              : 2.8;
      roads.push({
        id: `osm_r_${el.id}`,
        name: tags.name ?? (hw === 'footway' || hw === 'path' ? 'Gang Dinoyo' : 'Jalan Dinoyo'),
        kind: hw,
        width,
        points: pts,
      });
    } else if (el.geometry.length >= 4) {
      const poly = el.geometry.map((g) => projectToLocalMeters(g.lat, g.lon, center));
      const first = poly[0];
      const last = poly[poly.length - 1];
      if (Math.abs(first.x - last.x) < 0.05 && Math.abs(first.z - last.z) < 0.05) {
        poly.pop();
      }
      if (poly.length < 3) continue;
      const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length;
      const cz = poly.reduce((s, p) => s + p.z, 0) / poly.length;
      if (Math.hypot(cx, cz) > 330) continue;

      const area = polyAreaMeters(poly);
      const cls = classifyMajorLandmark(tags, area);
      if (!cls) continue;
      const cleanName = (tags.name ?? '').trim();
      const key = cleanName.toLowerCase();
      if (seenNames.has(key)) continue;
      seenNames.add(key);

      buildings.push({
        id: `osm_b_${el.id}`,
        name: cleanName,
        height: cls.height,
        polygon: poly,
        cx: Math.round(cx * 100) / 100,
        cz: Math.round(cz * 100) / 100,
        landmarkType: cls.landmarkType,
        ...(cls.suggestedKind ? { suggestedKind: cls.suggestedKind } : {}),
      });
    }
  }

  if (roads.length < 1 && buildings.length < 1) {
    throw new Error('Insufficient OSM detail in box');
  }

  const roadDistSq = (r: { points: Array<{ x: number; z: number }> }) => {
    let best = Infinity;
    for (const p of r.points) {
      const d = p.x * p.x + p.z * p.z;
      if (d < best) best = d;
    }
    return best;
  };
  roads.sort((a, b) => roadDistSq(a) - roadDistSq(b));

  buildings.sort((a, b) => {
    const za = a.height < 1 ? 0 : 1;
    const zb = b.height < 1 ? 0 : 1;
    if (za !== zb) return za - zb;
    return a.cx * a.cx + a.cz * a.cz - (b.cx * b.cx + b.cz * b.cz);
  });

  return {
    source: 'osm_live' as const,
    attribution: '© OpenStreetMap contributors',
    center,
    radius: 290,
    roads: roads.slice(0, 100),
    buildings,
    fetchedAt: Date.now(),
  };
}

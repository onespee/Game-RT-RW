import express from 'express';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { WebSocketServer, WebSocket } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Gang Masjid & Gang 18 (Gg. 14A / Gang Majsid) corridor, RT 01 / RW 05 Kelurahan Dinoyo, Lowokwaru, Kota Malang
const DEFAULT_DINOYO_CENTER = { lat: -7.93765, lon: 112.60615 };
const BBOX_HALF_LAT = 0.0020; // ~222m north/south
const BBOX_HALF_LON = 0.0020; // ~221m east/west

const DATA_DIR = path.resolve(__dirname, 'data');
function safeDataFile(filename: string): string {
  const resolved = path.resolve(DATA_DIR, filename);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid data path');
  }
  return resolved;
}
const OVERRIDES_FILE = safeDataFile('building_overrides.json');
const PROPOSALS_FILE = safeDataFile('building_proposals.json');
const ADMIN_AUTH_FILE = safeDataFile('admin_auth.json');
const CUSTOM_ROADS_FILE = safeDataFile('custom_roads.json');
const CUSTOM_BUILDINGS_FILE = safeDataFile('custom_buildings.json');
const ROOMS_DIR = safeDataFile('rooms');
const UPLOADS_DIR = safeDataFile('uploads');
const USER_PROFILES_FILE = safeDataFile('user_profiles.json');
const ROOM_DELETE_REQUESTS_FILE = safeDataFile('room_delete_requests.json');
const ANNOUNCEMENTS_FILE = safeDataFile('announcements.json');
const ADS_FILE = safeDataFile('ad_slots.json');
const CUSTOM_MODELS_FILE = safeDataFile('custom_models.json');
const DEFAULT_ROOM_CODE = 'DINOYO-RT01';

const ALLOWED_KINDS = new Set([
  'house',
  'poskamling',
  'warung',
  'warung_madura',
  'musala',
  'balai_rt',
  'rumah_pemain',
  'ruko',
  'resto',
  'cafe',
  'depot',
  'toko_komputer',
  'distro',
  'apotek',
  'laundry',
  'barbershop',
  'bakery',
  'bengkel',
  'fotokopi',
  'alfamart',
  'superindo',
  'ramayana',
  'mall',
  'toko_bangunan',
  'pegadaian',
  'warung_bahari',
  'warung_padang',
  'warung_tenda',
  'gerobak_jualan',
  'unisma',
  'gapura',
  'minimarket',
  'billboard',
  'jembatan',
  'jembatan_penyeberangan',
  'tanaman_sayur',
  'tanaman_hias',
  'pju',
  'keramba_ikan',
  'aset_3d',
]);

const ALLOWED_ROAD_KINDS = new Set([
  'jalan_raya',
  'gang_sedang',
  'gang_kecil',
  'trotoar',
  'sungai',
  'saluran_air',
]);

const ALLOWED_ROLES = new Set([
  'pemuda',
  'bapak',
  'ibu',
  'mbak',
  'anak',
  'pak_rt',
  'hansip',
  'marbot',
  'kurir',
  'mahasiswa',
]);

type StoredOverride = {
  buildingId: string;
  label: string;
  kind: string;
  style?: string;
  color?: string;
  demolished?: boolean;
};
type StoredProposal = {
  id: string;
  buildingId: string;
  actionType?: 'modify' | 'demolish';
  roomCode?: string;
  currentLabel?: string;
  currentKind?: string;
  proposedLabel: string;
  proposedKind: string;
  reason?: string;
  submittedBy: string;
  submittedById?: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt: number;
  reviewedAt?: number;
};
type StoredAdminAuth = { salt: string; hash: string; createdAt: number };
type StoredCustomRoad = {
  id: string;
  name: string;
  kind?: string;
  width: number;
  style?: string;
  color?: string;
  points: Array<{ lat: number; lon: number }>;
  createdAt: number;
};
type StoredCustomBuilding = {
  id: string;
  label: string;
  kind: string;
  lat: number;
  lon: number;
  width: number;
  depth: number;
  height: number;
  rotDeg: number;
  polygon?: Array<{ lat: number; lon: number }>;
  imageUrl?: string;
  style?: string;
  color?: string;
  createdById?: string;
  createdByName?: string;
  createdAt: number;
};
type FacilityLevels = {
  musala: number;
  poskamling: number;
  jalan: number;
  penerangan: number;
  gapura: number;
};

const DEFAULT_FACILITY_LEVELS: FacilityLevels = {
  musala: 1,
  poskamling: 1,
  jalan: 1,
  penerangan: 1,
  gapura: 1,
};

function sanitizeFacilityLevels(raw: unknown): FacilityLevels {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof FacilityLevels, unknown>>;
  const clampLvl = (v: unknown) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 1;
    return Math.min(3, Math.max(1, Math.round(n)));
  };
  return {
    musala: clampLvl(src.musala),
    poskamling: clampLvl(src.poskamling),
    jalan: clampLvl(src.jalan),
    penerangan: clampLvl(src.penerangan),
    gapura: clampLvl(src.gapura),
  };
}

function sanitizeRoadWidths(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 300) break;
    const key = String(k ?? '').trim();
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(key)) continue;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0.8 || n > 14) continue;
    out[key] = Math.round(n * 10) / 10;
    count++;
  }
  return out;
}

type TerritoryPoint = {
  lat: number;
  lon: number;
};

type RoomLocalAnnouncement = {
  id: string;
  text: string;
  senderName: string;
  createdAt: number;
};

type RoomData = {
  displayName?: string;
  createdBy?: string;
  createdById?: string;
  center: { lat: number; lon: number };
  boundary?: TerritoryPoint[];
  roads: StoredCustomRoad[];
  buildings: StoredCustomBuilding[];
  facilityLevels?: FacilityLevels;
  roadWidths?: Record<string, number>;
  founderEarnings?: number;
  localAnnouncement?: RoomLocalAnnouncement;
  updatedAt: number;
};

function sanitizeBoundaryServer(raw: unknown): TerritoryPoint[] | undefined {
  if (!Array.isArray(raw) || raw.length < 3) return undefined;
  const out: TerritoryPoint[] = [];
  for (const pt of raw.slice(0, 40)) {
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
  return out.length >= 3 ? out : undefined;
}

function isPointInsideBoundaryServer(pt: TerritoryPoint, boundary?: TerritoryPoint[]): boolean {
  if (!boundary || boundary.length < 3) return true;
  const origin = boundary[0];
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((origin.lat * Math.PI) / 180);
  const toLocal = (p: TerritoryPoint) => ({
    x: (p.lon - origin.lon) * lonScale,
    z: -(p.lat - origin.lat) * latScale,
  });
  const target = toLocal(pt);
  const poly = boundary.map(toLocal);
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect =
      zi > target.z !== zj > target.z &&
      target.x < ((xj - xi) * (target.z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function arePointsInsideBoundaryServer(
  points: TerritoryPoint[],
  boundary?: TerritoryPoint[]
): boolean {
  if (!boundary || boundary.length < 3) return true;
  return points.every((pt) => isPointInsideBoundaryServer(pt, boundary));
}

function computeBoundaryAreaM2Server(boundary?: TerritoryPoint[]): number {
  if (!boundary || boundary.length < 3) return 0;
  const origin = boundary[0];
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((origin.lat * Math.PI) / 180);
  const poly = boundary.map((b) => ({
    x: (b.lon - origin.lon) * lonScale,
    z: -(b.lat - origin.lat) * latScale,
  }));
  let area = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    area += poly[j].x * poly[i].z - poly[i].x * poly[j].z;
  }
  return Math.round(Math.abs(area) * 0.5);
}

const EXPANDED_AREA_UNLOCK_BUILDINGS_SERVER = 5;
const STARTER_MAX_AREA_M2_SERVER = 50000;
const EXPANDED_MAX_AREA_M2_SERVER = 160000;

function getMaxAreaForBuildingsServer(buildingCount: number): number {
  return buildingCount >= EXPANDED_AREA_UNLOCK_BUILDINGS_SERVER
    ? EXPANDED_MAX_AREA_M2_SERVER
    : STARTER_MAX_AREA_M2_SERVER;
}

function sanitizeActorIdServer(raw: unknown): string {
  const s = String(raw ?? '').trim();
  return /^[a-zA-Z0-9_-]{4,64}$/.test(s) ? s : '';
}

function extractActorId(req: express.Request): string {
  const body = (req.body ?? {}) as Record<string, unknown>;
  return (
    sanitizeActorIdServer(req.headers['x-client-id']) ||
    sanitizeActorIdServer(body.actorId) ||
    sanitizeActorIdServer(req.query.actorId)
  );
}

function canManageRoomServer(
  data: Pick<RoomData, 'createdById'>,
  actorId: string,
  isAdmin: boolean
): boolean {
  if (isAdmin) return true;
  if (!data.createdById) return true;
  return Boolean(actorId) && actorId === data.createdById;
}

function canDeleteCustomBuildingServer(
  building: Pick<StoredCustomBuilding, 'createdById'>,
  opts: { isAdmin: boolean; verifiedUserId: string; clientId: string }
): boolean {
  if (opts.isAdmin) return true;
  const ownerId = typeof building.createdById === 'string' ? building.createdById.trim() : '';
  if (!ownerId || ownerId === 'admin') return false;
  if (ownerId.startsWith('g:')) {
    return Boolean(opts.verifiedUserId && ownerId === opts.verifiedUserId);
  }
  return Boolean(opts.clientId && ownerId === opts.clientId);
}

const BUILDING_REWARD_SERVER: Record<string, number> = {
  house: 15000,
  rumah_pemain: 20000,
  warung: 25000,
  warung_madura: 35000,
  poskamling: 25000,
  musala: 40000,
  balai_rt: 50000,
  minimarket: 45000,
  gapura: 30000,
  billboard: 20000,
  ruko: 75000,
  resto: 55000,
  cafe: 50000,
  depot: 38000,
  toko_komputer: 50000,
  distro: 45000,
  apotek: 45000,
  laundry: 32000,
  barbershop: 35000,
  bakery: 42000,
  bengkel: 38000,
  fotokopi: 30000,
  alfamart: 45000,
  superindo: 85000,
  ramayana: 110000,
  mall: 150000,
  toko_bangunan: 55000,
  pegadaian: 48000,
  warung_bahari: 34000,
  warung_padang: 42000,
  warung_tenda: 18000,
  gerobak_jualan: 12000,
  unisma: 80000,
  jembatan: 35000,
  jembatan_penyeberangan: 45000,
  keramba_ikan: 30000,
  tanaman_sayur: 15000,
  tanaman_hias: 12000,
  pju: 18000,
  aset_3d: 25000,
};

const ROAD_REWARD_SERVER: Record<string, number> = {
  jalan_raya: 25000,
  gang_sedang: 15000,
  gang_kecil: 12000,
  trotoar: 12000,
  sungai: 20000,
  saluran_air: 14000,
};

function getBuildingCommissionServer(kind: string): number {
  const base = BUILDING_REWARD_SERVER[kind] ?? 15000;
  return Math.max(500, Math.round((base * 0.1) / 100) * 100);
}

function getRoadCommissionServer(kind: string): number {
  const base = ROAD_REWARD_SERVER[kind] ?? 15000;
  return Math.max(500, Math.round((base * 0.1) / 100) * 100);
}

type StoredRoomDeleteRequest = {
  id: string;
  roomCode: string;
  roomName: string;
  reason: string;
  submittedBy: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt: number;
  reviewedAt?: number;
};
type AnnouncementPriority = 'info' | 'penting' | 'darurat';
type StoredAnnouncement = {
  id: string;
  title: string;
  body: string;
  priority: AnnouncementPriority;
  createdAt: number;
  createdBy: string;
};
function sanitizeAnnouncementPriorityServer(raw: unknown): AnnouncementPriority {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v === 'darurat') return 'darurat';
  if (v === 'penting') return 'penting';
  return 'info';
}
type StoredAppearance = {
  gender: 'pria' | 'wanita';
  skin: number;
  topStyle: string;
  shirtColor: number;
  bottomStyle: string;
  bottomColor: number;
  hairStyle: string;
  hairColor: number;
  hijabStyle: string;
  hijabColor: number;
  accessories: string[];
  accentColor: number;
  footwearColor: number;
  modelPreset?: string;
  customGlbId?: string;
  customGlbRev?: number;
  customParts?: {
    hair?: string;
    top?: string;
    bottom?: string;
    headwear?: string;
    shoes?: string;
    accessories?: string[];
    mustache?: boolean;
    hairColor?: string;
    hijabColor?: string;
    shirtColor?: string;
    pantsColor?: string;
    shoeColor?: string;
    blangkonColor?: string;
    surjanColor?: string;
    sarungColor?: string;
    janggutColor?: string;
    tongkatColor?: string;
  };
};

type PeerPlayer = {
  id: string;
  name: string;
  role: string;
  appearance?: StoredAppearance;
  x: number;
  z: number;
  yaw: number;
  moving: boolean;
  updatedAt: number;
};
type ChatMessage = {
  id: string;
  room: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  text: string;
  createdAt: number;
};

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const adminSessions = new Map<string, { expiresAt: number }>();

type StoredAuthUser = {
  id: string;
  email: string;
  name: string;
  picture: string | null;
};
type StoredSavedProgress = {
  playerName: string;
  role: string;
  appearance?: StoredAppearance;
  day: number;
  guyub: number;
  ghibah: number;
  dompet: number;
  kasRT01: number;
  totalMissionsDone: number;
  totalJulidSurvived: number;
  duesPaidMonth?: number;
};
type StoredUserRecord = StoredAuthUser & {
  progress: StoredSavedProgress | null;
  createdAt: number;
  updatedAt: number;
};

const USER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const userSessions = new Map<string, { userId: string; expiresAt: number }>();
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_JWKS_TTL_MS = 6 * 60 * 60 * 1000;
let cachedGoogleJwks: { fetchedAt: number; keys: Array<JsonWebKey & { kid?: string }> } | null = null;

interface OsmNode {
  type: 'node';
  id: number;
  lat: number;
  lon: number;
  tags?: Record<string, string>;
}

interface OsmWay {
  type: 'way';
  id: number;
  nodes?: number[];
  geometry?: Array<{ lat: number; lon: number }>;
  tags?: Record<string, string>;
}

type OsmElement = OsmNode | OsmWay;

interface CachedMap {
  key: string;
  fetchedAt: number;
  payload: unknown;
}

const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const osmCache = new Map<string, CachedMap>();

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

function normalizeOverpassData(
  elements: OsmElement[],
  center: { lat: number; lon: number }
) {
  const nodes = new Map<number, { lat: number; lon: number }>();
  for (const el of elements) {
    if (el.type === 'node') {
      nodes.set(el.id, { lat: el.lat, lon: el.lon });
    }
  }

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
  }> = [];

  for (const el of elements) {
    if (el.type !== 'way' || !el.nodes || el.nodes.length < 2) continue;
    const tags = el.tags ?? {};

    if (tags.highway) {
      const pts: Array<{ x: number; z: number }> = [];
      for (const nid of el.nodes) {
        const n = nodes.get(nid);
        if (!n) continue;
        const p = projectToLocalMeters(n.lat, n.lon, center);
        if (Math.abs(p.x) <= 190 && Math.abs(p.z) <= 190) {
          pts.push(p);
        }
      }
      if (pts.length >= 2) {
        const hw = tags.highway;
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
    } else if (tags.building && el.nodes.length >= 4) {
      const poly: Array<{ x: number; z: number }> = [];
      for (const nid of el.nodes) {
        const n = nodes.get(nid);
        if (!n) continue;
        poly.push(projectToLocalMeters(n.lat, n.lon, center));
      }
      if (poly.length >= 4) {
        const first = poly[0];
        const last = poly[poly.length - 1];
        if (Math.abs(first.x - last.x) < 0.05 && Math.abs(first.z - last.z) < 0.05) {
          poly.pop();
        }
        if (poly.length < 3) continue;
        const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length;
        const cz = poly.reduce((s, p) => s + p.z, 0) / poly.length;
        if (Math.abs(cx) > 150 || Math.abs(cz) > 150) continue;

        let height = 3.8;
        const rawHeight = Number.parseFloat(tags.height ?? '');
        const rawLevels = Number.parseFloat(tags['building:levels'] ?? '');
        if (!Number.isNaN(rawHeight) && rawHeight > 2 && rawHeight < 20) {
          height = rawHeight;
        } else if (!Number.isNaN(rawLevels) && rawLevels >= 1 && rawLevels <= 5) {
          height = rawLevels * 3.1 + 0.5;
        } else {
          height = 3.4 + (el.id % 3) * 1.1;
        }

        buildings.push({
          id: `osm_b_${el.id}`,
          name: tags.name,
          height: Math.round(height * 10) / 10,
          polygon: poly,
          cx: Math.round(cx * 100) / 100,
          cz: Math.round(cz * 100) / 100,
        });
      }
    }
  }

  return { roads, buildings };
}

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.openstreetmap.fr/api/interpreter',
];

const HIGHWAY_FILTER_RE =
  /^(primary|secondary|tertiary|residential|living_street|service|unclassified|footway|path|pedestrian|track|alley|steps)$/;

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
          'User-Agent': 'WargaTeladanDinoyo/1.2',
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

async function fetchOverpassRoadsOnly(center: { lat: number; lon: number }) {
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
  if (a === 'university' || a === 'college' || b === 'university' || nm.includes('unisma') || nm.includes('universitas')) {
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

async function fetchOverpassDinoyo(center: { lat: number; lon: number }) {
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

  // Fast `out geom;` query: real roads + ONLY major reference landmarks (masjid, kampus, mall, pasar, sekolah)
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

  // Walkable compound zones first so dome/building landmarks render cleanly on top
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

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as T;
    }
  } catch {
    // ignore read errors
  }
  return fallback;
}

function writeJsonFile(filePath: string, data: unknown) {
  try {
    ensureDataDir();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch {
    // ignore write errors
  }
}

function readOverrides(): Record<string, StoredOverride> {
  const data = readJsonFile<Record<string, StoredOverride>>(OVERRIDES_FILE, {});
  return Array.isArray(data) ? {} : data;
}

function writeOverrides(data: Record<string, StoredOverride>) {
  writeJsonFile(OVERRIDES_FILE, data);
}

function readProposals(): StoredProposal[] {
  const data = readJsonFile<StoredProposal[]>(PROPOSALS_FILE, []);
  return Array.isArray(data) ? data : [];
}

function writeProposals(list: StoredProposal[]) {
  writeJsonFile(PROPOSALS_FILE, list.slice(0, 200));
}

function readCustomRoads(): StoredCustomRoad[] {
  const data = readJsonFile<StoredCustomRoad[]>(CUSTOM_ROADS_FILE, []);
  return Array.isArray(data) ? data : [];
}

function readCustomBuildings(): StoredCustomBuilding[] {
  const data = readJsonFile<StoredCustomBuilding[]>(CUSTOM_BUILDINGS_FILE, []);
  return Array.isArray(data) ? data : [];
}

function sanitizeRoomCode(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9_-]/g, '');
  if (cleaned.length < 3 || cleaned.length > 24) return DEFAULT_ROOM_CODE;
  return cleaned;
}

function sanitizeRole(raw: unknown): string {
  const role = String(raw ?? 'bapak').trim();
  return ALLOWED_ROLES.has(role) ? role : 'bapak';
}

function sanitizeName(raw: unknown, fallback = 'Warga Dinoyo'): string {
  const name = String(raw ?? '').trim().slice(0, 24);
  return name || fallback;
}

const ALLOWED_TOPS = new Set(['kaos', 'kemeja', 'koko', 'hoodie', 'batik', 'daster', 'blus']);
const ALLOWED_BOTTOMS = new Set(['celana_panjang', 'celana_pendek', 'sarung', 'rok']);
const ALLOWED_HAIRS = new Set(['pendek', 'cepak', 'belah', 'gondrong', 'bob', 'kuncir', 'cepol']);
const ALLOWED_HIJABS = new Set(['none', 'segiempat', 'pashmina', 'syari']);
const ALLOWED_ACCESSORIES = new Set([
  'peci',
  'topi_balik',
  'topi_depan',
  'kacamata',
  'kumis',
  'ransel',
  'tote_bag',
  'tas_belanja',
]);
const ALLOWED_MODEL_PRESETS = new Set(['custom_glb']);
const LEGACY_REMOVED_MODEL_PRESETS = new Set([
  'bapak_warga',
  'ibu_warga',
  'pemuda_warga',
  'pemudi_warga',
  'kakek_asia',
  'nenek_asia',
  'bapak_asia',
  'ibu_asia',
  'pemuda_asia',
  'pemudi_asia',
  'anak_laki_rb',
  'anak_perempuan_rb',
]);

function clampHexColor(val: unknown, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(0xffffff, Math.floor(n)));
}

function sanitizeAppearance(raw: unknown): StoredAppearance | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const gender: 'pria' | 'wanita' = src.gender === 'wanita' ? 'wanita' : 'pria';
  const topStyle = ALLOWED_TOPS.has(String(src.topStyle)) ? String(src.topStyle) : 'kaos';
  const bottomStyle = ALLOWED_BOTTOMS.has(String(src.bottomStyle))
    ? String(src.bottomStyle)
    : 'celana_panjang';
  const hairStyle = ALLOWED_HAIRS.has(String(src.hairStyle)) ? String(src.hairStyle) : 'pendek';
  const hijabStyle =
    gender === 'wanita' && ALLOWED_HIJABS.has(String(src.hijabStyle))
      ? String(src.hijabStyle)
      : 'none';
  const rawAcc = Array.isArray(src.accessories) ? src.accessories : [];
  const accessories = Array.from(
    new Set(
      rawAcc
        .map((a) => String(a))
        .filter((a) => ALLOWED_ACCESSORIES.has(a) && !(gender === 'wanita' && a === 'kumis'))
    )
  ).slice(0, 6);

  const rawPreset = typeof src.modelPreset === 'string' ? src.modelPreset.trim() : '';
  const migratedFromLegacy = LEGACY_REMOVED_MODEL_PRESETS.has(rawPreset);
  const modelPreset =
    migratedFromLegacy || ALLOWED_MODEL_PRESETS.has(rawPreset) ? 'custom_glb' : undefined;
  const rawGlbId = typeof src.customGlbId === 'string' ? src.customGlbId.trim() : '';
  const customGlbId =
    modelPreset === 'custom_glb' && /^[a-zA-Z0-9_-]{2,48}$/.test(rawGlbId) ? rawGlbId : undefined;
  const rawRev = Number(src.customGlbRev);
  const customGlbRev =
    modelPreset === 'custom_glb' && Number.isFinite(rawRev) && rawRev > 0
      ? Math.floor(rawRev)
      : undefined;
  let customParts: StoredAppearance['customParts'];
  if (modelPreset === 'custom_glb' && src.customParts && typeof src.customParts === 'object') {
    const cp = src.customParts as Record<string, unknown>;
    const cleanNode = (v: unknown) =>
      typeof v === 'string' && /^[A-Za-z0-9_]{1,48}$/.test(v.trim()) ? v.trim() : undefined;
    const cleanHex = (v: unknown) =>
      typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim().toLowerCase() : undefined;
    const nextParts: NonNullable<StoredAppearance['customParts']> = {};
    const hair = cleanNode(cp.hair);
    const top = cleanNode(cp.top);
    const bottom = cleanNode(cp.bottom);
    const headwear = cleanNode(cp.headwear);
    const shoes = cleanNode(cp.shoes);
    const accessories = Array.isArray(cp.accessories)
      ? Array.from(
          new Set(
            cp.accessories
              .filter((x): x is string => typeof x === 'string' && /^[a-z0-9_]{1,24}$/.test(x.trim()))
              .map((x) => x.trim())
          )
        ).slice(0, 8)
      : undefined;
    const mustache = typeof cp.mustache === 'boolean' ? cp.mustache : undefined;
    const hairColor = cleanHex(cp.hairColor);
    const hijabColor = cleanHex(cp.hijabColor);
    const shirtColor = cleanHex(cp.shirtColor);
    const pantsColor = cleanHex(cp.pantsColor);
    const shoeColor = cleanHex(cp.shoeColor);
    const blangkonColor = cleanHex(cp.blangkonColor);
    const surjanColor = cleanHex(cp.surjanColor);
    const sarungColor = cleanHex(cp.sarungColor);
    const janggutColor = cleanHex(cp.janggutColor);
    const tongkatColor = cleanHex(cp.tongkatColor);
    if (hair) nextParts.hair = hair;
    if (top) nextParts.top = top;
    if (bottom) nextParts.bottom = bottom;
    if (headwear) nextParts.headwear = headwear;
    if (shoes) nextParts.shoes = shoes;
    if (accessories && accessories.length > 0) nextParts.accessories = accessories;
    if (mustache !== undefined) nextParts.mustache = mustache;
    if (hairColor) nextParts.hairColor = hairColor;
    if (hijabColor) nextParts.hijabColor = hijabColor;
    if (shirtColor) nextParts.shirtColor = shirtColor;
    if (pantsColor) nextParts.pantsColor = pantsColor;
    if (shoeColor) nextParts.shoeColor = shoeColor;
    if (blangkonColor) nextParts.blangkonColor = blangkonColor;
    if (surjanColor) nextParts.surjanColor = surjanColor;
    if (sarungColor) nextParts.sarungColor = sarungColor;
    if (janggutColor) nextParts.janggutColor = janggutColor;
    if (tongkatColor) nextParts.tongkatColor = tongkatColor;
    if (Object.keys(nextParts).length > 0) {
      customParts = nextParts;
    }
  }

  return {
    gender,
    skin: clampHexColor(src.skin, 0xd9a679),
    topStyle,
    shirtColor: clampHexColor(src.shirtColor, 0xeef1f5),
    bottomStyle,
    bottomColor: clampHexColor(src.bottomColor, 0x2b3440),
    hairStyle,
    hairColor: clampHexColor(src.hairColor, 0x1b1b20),
    hijabStyle,
    hijabColor: clampHexColor(src.hijabColor, 0xf7e7ce),
    accessories,
    accentColor: clampHexColor(src.accentColor, 0xf2b705),
    footwearColor: clampHexColor(src.footwearColor, 0x3b2f2f),
    ...(modelPreset ? { modelPreset } : {}),
    ...(customGlbId ? { customGlbId } : {}),
    ...(customGlbRev ? { customGlbRev } : {}),
    ...(customParts ? { customParts } : {}),
  };
}

const BILLBOARD_URL_RE = /^\/api\/uploads\/billboard\/([a-f0-9-]{36}\.(?:png|jpg|webp))$/;

function sanitizeBillboardImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return BILLBOARD_URL_RE.test(trimmed) ? trimmed : undefined;
}

const ALLOWED_BRIDGE_STYLES = new Set([
  'klasik',
  'lengkung_cantik',
  'bambu_taman',
  'modern_led',
  'standar',
  'teras',
  'taman',
  'lengkap',
  'kampung_pelana',
  'minimalis',
  'joglo_limasan',
  'dua_lantai_balkon',
  'kontrakan_berderet',
  'ruko_2_etalase',
  'ruko_2_rolling',
  'ruko_3_etalase',
  'ruko_3_rolling',
]);

const GLB_CATALOG_STYLE_RE = /^glb:[a-z0-9_]{2,40}$/;

function sanitizeBridgeStyle(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (GLB_CATALOG_STYLE_RE.test(trimmed)) return trimmed;
  return ALLOWED_BRIDGE_STYLES.has(trimmed) ? trimmed : undefined;
}

const ALLOWED_ROAD_STYLES = new Set([
  'standar',
  'bunga',
  'lampu_bangku',
  'lengkap',
]);

function sanitizeRoadStyle(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return ALLOWED_ROAD_STYLES.has(trimmed) ? trimmed : undefined;
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizeHexColor(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().toLowerCase();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : undefined;
}

function safeUploadFile(filename: string): string {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload path');
  }
  return resolved;
}

function detectImageExtension(buf: Buffer): { ext: 'png' | 'jpg' | 'webp'; mime: string } | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

function safeRoomFile(roomCode: string): string {
  if (!fs.existsSync(ROOMS_DIR)) {
    fs.mkdirSync(ROOMS_DIR, { recursive: true });
  }
  const resolved = path.resolve(ROOMS_DIR, `${roomCode}.json`);
  if (!resolved.startsWith(ROOMS_DIR + path.sep)) {
    throw new Error('Invalid room path');
  }
  return resolved;
}

function readRoomData(rawCode?: unknown): { code: string; data: RoomData } {
  const code = sanitizeRoomCode(rawCode);
  const filePath = safeRoomFile(code);
  if (fs.existsSync(filePath)) {
    const parsed = readJsonFile<Partial<RoomData>>(filePath, {});
    const center =
      parsed.center &&
      typeof parsed.center.lat === 'number' &&
      typeof parsed.center.lon === 'number' &&
      Number.isFinite(parsed.center.lat) &&
      Number.isFinite(parsed.center.lon)
        ? { lat: parsed.center.lat, lon: parsed.center.lon }
        : { ...DEFAULT_DINOYO_CENTER };
    const boundary = sanitizeBoundaryServer(parsed.boundary);
    const localAnn =
      parsed.localAnnouncement &&
      typeof parsed.localAnnouncement === 'object' &&
      typeof parsed.localAnnouncement.text === 'string' &&
      parsed.localAnnouncement.text.trim()
        ? {
            id: String(parsed.localAnnouncement.id ?? `la_${Date.now()}`),
            text: parsed.localAnnouncement.text.trim().slice(0, 140),
            senderName: String(parsed.localAnnouncement.senderName ?? 'Pendiri').slice(0, 32),
            createdAt: Number(parsed.localAnnouncement.createdAt) || Date.now(),
          }
        : undefined;
    const founderEarnings =
      Number.isFinite(Number(parsed.founderEarnings)) && Number(parsed.founderEarnings) > 0
        ? Math.floor(Number(parsed.founderEarnings))
        : 0;
    const roadWidths = sanitizeRoadWidths(parsed.roadWidths);
    return {
      code,
      data: {
        displayName: typeof parsed.displayName === 'string' ? parsed.displayName : undefined,
        createdBy: typeof parsed.createdBy === 'string' ? parsed.createdBy : undefined,
        createdById: typeof parsed.createdById === 'string' ? parsed.createdById : undefined,
        center,
        ...(boundary ? { boundary } : {}),
        roads: Array.isArray(parsed.roads) ? parsed.roads : [],
        buildings: Array.isArray(parsed.buildings) ? parsed.buildings : [],
        facilityLevels: sanitizeFacilityLevels(parsed.facilityLevels),
        ...(Object.keys(roadWidths).length > 0 ? { roadWidths } : {}),
        ...(founderEarnings > 0 ? { founderEarnings } : {}),
        ...(localAnn ? { localAnnouncement: localAnn } : {}),
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      },
    };
  }
  
    return {
      code,
      data: {
        center: { ...DEFAULT_DINOYO_CENTER },
        roads: [],
        buildings: [],
        facilityLevels: { ...DEFAULT_FACILITY_LEVELS },
        updatedAt: Date.now(),
      },
    };
  }
  
  function writeRoomData(rawCode: unknown, data: RoomData): string {
    const code = sanitizeRoomCode(rawCode);
    const filePath = safeRoomFile(code);
    const boundary = sanitizeBoundaryServer(data.boundary);
    const founderEarnings =
      Number.isFinite(Number(data.founderEarnings)) && Number(data.founderEarnings) > 0
        ? Math.floor(Number(data.founderEarnings))
        : 0;
    const roadWidths = sanitizeRoadWidths(data.roadWidths);
    const sanitized: RoomData = {
      ...(data.displayName ? { displayName: data.displayName } : {}),
      ...(data.createdBy ? { createdBy: data.createdBy } : {}),
      ...(data.createdById ? { createdById: data.createdById } : {}),
      center: data.center,
      ...(boundary ? { boundary } : {}),
      roads: Array.isArray(data.roads) ? data.roads.slice(0, 200) : [],
      buildings: Array.isArray(data.buildings) ? data.buildings.slice(0, 300) : [],
      facilityLevels: sanitizeFacilityLevels(data.facilityLevels),
      ...(Object.keys(roadWidths).length > 0 ? { roadWidths } : {}),
      ...(founderEarnings > 0 ? { founderEarnings } : {}),
      ...(data.localAnnouncement ? { localAnnouncement: data.localAnnouncement } : {}),
      updatedAt: Date.now(),
    };
    writeJsonFile(filePath, sanitized);
    return code;
  }

type LiveRoomState = {
  clients: Map<string, { ws: WebSocket; peer: PeerPlayer }>;
  chat: ChatMessage[];
};
const liveRooms = new Map<string, LiveRoomState>();

function getLiveRoom(roomCode: string): LiveRoomState {
  let state = liveRooms.get(roomCode);
  if (!state) {
    state = { clients: new Map(), chat: [] };
    liveRooms.set(roomCode, state);
  }
  return state;
}

function broadcastRoom(roomCode: string, payload: unknown, excludeClientId?: string) {
  const state = liveRooms.get(roomCode);
  if (!state) return;
  const serialized = JSON.stringify(payload);
  for (const [cid, entry] of state.clients.entries()) {
    if (excludeClientId && cid === excludeClientId) continue;
    if (entry.ws.readyState === WebSocket.OPEN) {
      entry.ws.send(serialized);
    }
  }
}

function broadcastAll(payload: unknown) {
  const serialized = JSON.stringify(payload);
  for (const state of liveRooms.values()) {
    for (const entry of state.clients.values()) {
      if (entry.ws.readyState === WebSocket.OPEN) {
        entry.ws.send(serialized);
      }
    }
  }
}

function readAdminAuth(): StoredAdminAuth | null {
  try {
    if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
    const raw = fs.readFileSync(ADMIN_AUTH_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminAuth>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
      };
    }
  } catch {
    // ignore
  }
  return null;
}

function hashPasscode(passcode: string, saltHex: string): Buffer {
  return crypto.scryptSync(passcode, Buffer.from(saltHex, 'hex'), 64);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ah = crypto.createHash('sha256').update(a, 'utf8').digest();
  const bh = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ah, bh);
}

function getEnvAdminPasscode(): string {
  return String(process.env.ADMIN_PASSCODE ?? '').trim();
}

function getAdminAuthSource(): 'env' | 'claimed' | 'unclaimed' {
  if (getEnvAdminPasscode().length > 0) return 'env';
  if (readAdminAuth()) return 'claimed';
  return 'unclaimed';
}

function verifyAdminPasscode(passcode: string): boolean {
  const candidate = String(passcode ?? '');
  if (!candidate) return false;
  const envPass = getEnvAdminPasscode();
  if (envPass.length > 0) {
    return timingSafeEqualStr(candidate, envPass);
  }
  const stored = readAdminAuth();
  if (!stored) return false;
  try {
    const derived = hashPasscode(candidate, stored.salt);
    const expected = Buffer.from(stored.hash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function extractBearerToken(req: express.Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const tok = auth.slice(7).trim();
  return tok.length > 0 ? tok : null;
}

function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  const session = adminSessions.get(token);
  if (!session) return false;
  if (Date.now() > session.expiresAt) {
    adminSessions.delete(token);
    return false;
  }
  return true;
}

function issueAdminToken(): string {
  const now = Date.now();
  for (const [k, v] of adminSessions.entries()) {
    if (now > v.expiresAt) adminSessions.delete(k);
  }
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, { expiresAt: now + ADMIN_SESSION_TTL_MS });
  return token;
}

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = extractBearerToken(req);
  if (!isTokenValid(token)) {
    res.status(401).json({ error: 'Akses Admin diperlukan. Silakan masuk sebagai Admin.' });
    return;
  }
  next();
}

function requireGoogleOrAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const token = extractBearerToken(req);
  if (isTokenValid(token) || getAuthenticatedUserProfile(token)) {
    next();
    return;
  }
  res.status(401).json({
    error:
      'Mode Tamu hanya bisa berkeliling & mengobrol. Silakan masuk dengan akun Google untuk membangun atau menghancurkan bangunan.',
  });
}

function sortProposals(list: StoredProposal[]): StoredProposal[] {
  const rank = { pending: 0, approved: 1, rejected: 2 };
  return [...list].sort((a, b) => {
    const r = rank[a.status] - rank[b.status];
    if (r !== 0) return r;
    return b.createdAt - a.createdAt;
  });
}

function getGoogleClientId(): string {
  return String(process.env.GOOGLE_CLIENT_ID ?? '').trim();
}

function sanitizeGooglePictureUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase();
    if (host === 'googleusercontent.com' || host.endsWith('.googleusercontent.com')) {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function sanitizeSavedProgress(raw: unknown): StoredSavedProgress | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  };
  const roleRaw = sanitizeRole(src.role);
  const role = roleRaw === 'pak_rt' ? 'bapak' : roleRaw;
  const appearance = sanitizeAppearance(src.appearance);
  const playerName = String(src.playerName ?? '').trim().slice(0, 24);
  const duesPaidMonth =
    src.duesPaidMonth !== undefined ? clampInt(src.duesPaidMonth, 0, 10000, 0) : undefined;

  return {
    playerName,
    role,
    ...(appearance ? { appearance } : {}),
    day: clampInt(src.day, 1, 99999, 1),
    guyub: clampInt(src.guyub, 0, 100, 55),
    ghibah: clampInt(src.ghibah, 0, 100, 15),
    dompet: clampInt(src.dompet, 0, 999_999_999, 0),
    kasRT01: clampInt(src.kasRT01, 0, 999_999_999, 85000),
    totalMissionsDone: clampInt(src.totalMissionsDone, 0, 999_999, 0),
    totalJulidSurvived: clampInt(src.totalJulidSurvived, 0, 999_999, 0),
    ...(duesPaidMonth !== undefined ? { duesPaidMonth } : {}),
  };
}

function readUserProfiles(): Record<string, StoredUserRecord> {
  const data = readJsonFile<Record<string, StoredUserRecord>>(USER_PROFILES_FILE, {});
  return Array.isArray(data) ? {} : data;
}

function writeUserProfiles(profiles: Record<string, StoredUserRecord>) {
  writeJsonFile(USER_PROFILES_FILE, profiles);
}

function issueUserToken(userId: string): string {
  const now = Date.now();
  for (const [k, v] of userSessions.entries()) {
    if (now > v.expiresAt) userSessions.delete(k);
  }
  const token = crypto.randomBytes(32).toString('hex');
  userSessions.set(token, { userId, expiresAt: now + USER_SESSION_TTL_MS });
  return token;
}

function getAuthenticatedUserProfile(
  token: string | null
): { user: StoredAuthUser; progress: StoredSavedProgress | null } | null {
  if (!token) return null;
  const session = userSessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    userSessions.delete(token);
    return null;
  }
  const profiles = readUserProfiles();
  const record = profiles[session.userId];
  if (!record) return null;
  return {
    user: {
      id: record.id,
      email: record.email,
      name: record.name,
      picture: sanitizeGooglePictureUrl(record.picture),
    },
    progress: sanitizeSavedProgress(record.progress),
  };
}

function decodeBase64UrlNode(input: string): Uint8Array<ArrayBuffer> {
  const buf = Buffer.from(input, 'base64url');
  const out = new Uint8Array(new ArrayBuffer(buf.length));
  out.set(buf);
  return out;
}

async function fetchGoogleJwks(forceRefresh = false): Promise<Array<JsonWebKey & { kid?: string }>> {
  if (
    !forceRefresh &&
    cachedGoogleJwks &&
    Date.now() - cachedGoogleJwks.fetchedAt < GOOGLE_JWKS_TTL_MS
  ) {
    return cachedGoogleJwks.keys;
  }
  const res = await fetch(GOOGLE_JWKS_URL);
  if (!res.ok) throw new Error('Gagal mengambil sertifikat publik Google.');
  const json = (await res.json()) as { keys?: unknown };
  if (!Array.isArray(json.keys)) throw new Error('Format sertifikat Google tidak valid.');
  const keys = json.keys.filter(
    (k): k is JsonWebKey & { kid?: string } =>
      Boolean(k && typeof k === 'object' && (k as JsonWebKey).kty === 'RSA')
  );
  cachedGoogleJwks = { fetchedAt: Date.now(), keys };
  return keys;
}

async function verifyGoogleIdToken(
  idToken: string,
  expectedClientId: string
): Promise<{ sub: string; email: string; name: string; picture: string | null } | null> {
  const token = idToken.trim();
  if (!token || token.length > 4096 || !expectedClientId) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as Record<string, unknown>;
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!header || !payload || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }
  let keys: Array<JsonWebKey & { kid?: string }>;
  try {
    keys = await fetchGoogleJwks(false);
  } catch {
    return null;
  }
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    try {
      keys = await fetchGoogleJwks(true);
    } catch {
      return null;
    }
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) return null;

  try {
    const key = await globalThis.crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const sig = decodeBase64UrlNode(sigB64);
    const ok = await globalThis.crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, data);
    if (!ok) return null;
  } catch {
    return null;
  }

  const iss = String(payload.iss ?? '');
  if (iss !== 'https://accounts.google.com' && iss !== 'accounts.google.com') return null;
  if (payload.aud !== expectedClientId) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = Number(payload.exp);
  if (!Number.isFinite(exp) || exp <= nowSec) return null;
  if (payload.nbf !== undefined) {
    const nbf = Number(payload.nbf);
    if (!Number.isFinite(nbf) || nbf > nowSec + 60) return null;
  }
  if (payload.email_verified !== true) return null;

  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!sub || sub.length > 128 || !email || email.length > 180 || !email.includes('@')) return null;
  const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
  const name = (rawName || email.split('@')[0] || 'Warga Dinoyo').slice(0, 24);
  const picture = sanitizeGooglePictureUrl(payload.picture);
  return { sub, email, name, picture };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/osm/dinoyo', async (req, res) => {
    const qLat = Number.parseFloat(String(req.query.lat ?? ''));
    const qLon = Number.parseFloat(String(req.query.lon ?? ''));
    const force = String(req.query.force ?? '') === '1';
    const roadsOnly = String(req.query.roadsOnly ?? '') === '1';

    // Allow any valid global coordinate so users can tap any RT/neighborhood on the map
    const validLat = Number.isFinite(qLat) && qLat >= -85 && qLat <= 85;
    const validLon = Number.isFinite(qLon) && qLon >= -180 && qLon <= 180;
    const center =
      validLat && validLon
        ? { lat: Math.round(qLat * 100000) / 100000, lon: Math.round(qLon * 100000) / 100000 }
        : DEFAULT_DINOYO_CENTER;

    const key = `${roadsOnly ? 'r' : 'f'}:${center.lat},${center.lon}`;
    const cached = osmCache.get(key);
    if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      res.json(cached.payload);
      return;
    }

    try {
      const payload = roadsOnly
        ? await fetchOverpassRoadsOnly(center)
        : await fetchOverpassDinoyo(center);
      osmCache.set(key, { key, fetchedAt: Date.now(), payload });
      res.json(payload);
    } catch (err) {
      res.status(200).json({
        source: 'fallback_needed',
        center,
        reason: err instanceof Error ? err.message : 'OSM unavailable',
      });
    }
  });

  // Public: Approved building overrides & pending count
  app.get('/api/osm/overrides', (_req, res) => {
    const overrides = readOverrides();
    const pendingCount = readProposals().filter((p) => p.status === 'pending').length;
    res.json({ overrides, pendingCount });
  });

  // Admin-only direct override write (kept locked so citizens cannot bypass approval)
  app.post('/api/osm/overrides', requireAdmin, (req, res) => {
    const incoming = req.body?.overrides;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      res.status(400).json({ error: 'Invalid overrides payload' });
      return;
    }
    const clean: Record<string, StoredOverride> = {};
    for (const [k, val] of Object.entries(incoming as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const item = val as {
        label?: unknown;
        kind?: unknown;
        style?: unknown;
        color?: unknown;
        demolished?: unknown;
      };
      const kind = String(item.kind ?? 'house');
      const label = String(item.label ?? '').trim().slice(0, 48);
      if (!ALLOWED_KINDS.has(kind)) continue;
      const cleanId = k.slice(0, 64);
      const cleanStyle = sanitizeBridgeStyle(item.style);
      const cleanColor = sanitizeHexColor(item.color);
      clean[cleanId] = {
        buildingId: cleanId,
        label,
        kind,
        ...(cleanStyle ? { style: cleanStyle } : {}),
        ...(cleanColor ? { color: cleanColor } : {}),
        ...(item.demolished === true ? { demolished: true } : {}),
      };
    }
    writeOverrides(clean);
    res.json({ ok: true, overrides: clean });
  });

  // Requires Google login or Admin: Save a single building label & 3D kind
  app.put('/api/osm/overrides/:buildingId', requireGoogleOrAdmin, (req, res) => {
    const buildingId = String(req.params.buildingId ?? '').trim().slice(0, 64);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const kind = String(body.kind ?? 'house').trim();
    const label = String(body.label ?? '').trim().slice(0, 48);

    if (!buildingId || !/^[a-zA-Z0-9_-]{1,64}$/.test(buildingId)) {
      res.status(400).json({ error: 'ID bangunan tidak valid.' });
      return;
    }
    if (!ALLOWED_KINDS.has(kind)) {
      res.status(400).json({ error: 'Jenis bangunan tidak valid.' });
      return;
    }
    const cleanStyle = sanitizeBridgeStyle(body.style);
    const cleanColor = sanitizeHexColor(body.color);
    if (!label && kind === 'house' && !cleanStyle && !cleanColor) {
      res.status(400).json({ error: 'Isi label bangunan atau pilih jenis khusus.' });
      return;
    }

    if (body.demolished === true && !isTokenValid(extractBearerToken(req))) {
      res.status(401).json({ error: 'Akses Admin diperlukan untuk menghancurkan objek.' });
      return;
    }

    const current = readOverrides();
    current[buildingId] = {
      buildingId,
      label,
      kind,
      ...(cleanStyle ? { style: cleanStyle } : {}),
      ...(cleanColor ? { color: cleanColor } : {}),
      ...(body.demolished === true ? { demolished: true } : {}),
    };
    writeOverrides(current);
    res.json({ ok: true, override: current[buildingId], overrides: current });
  });

  // Requires Google login or Admin: Reset a single building override back to default OpenStreetMap
  app.delete('/api/osm/overrides/:buildingId', requireGoogleOrAdmin, (req, res) => {
    const buildingId = String(req.params.buildingId ?? '').trim().slice(0, 64);
    if (!buildingId || !/^[a-zA-Z0-9_-]{1,64}$/.test(buildingId)) {
      res.status(400).json({ error: 'ID bangunan tidak valid.' });
      return;
    }
    const current = readOverrides();
    if (!(buildingId in current)) {
      res.status(404).json({ error: 'Bangunan override tidak ditemukan.' });
      return;
    }
    delete current[buildingId];
    writeOverrides(current);
    res.json({ ok: true, overrides: current });
  });

  // Requires Google login or Admin: Upload a billboard image securely (PNG/JPEG/WEBP, magic-byte checked, max 1.5MB)
  app.post('/api/uploads/billboard', requireGoogleOrAdmin, express.json({ limit: '2.5mb' }), (req, res) => {
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Format gambar harus PNG, JPG, atau WEBP.' });
      return;
    }
    let buf: Buffer;
    try {
      buf = Buffer.from(match[2], 'base64');
    } catch {
      res.status(400).json({ error: 'Data gambar tidak valid.' });
      return;
    }
    const MAX_BYTES = 1_500_000;
    if (buf.length === 0 || buf.length > MAX_BYTES) {
      res.status(413).json({ error: 'Ukuran gambar maksimal 1.5 MB.' });
      return;
    }
    const detected = detectImageExtension(buf);
    if (!detected) {
      res.status(400).json({ error: 'Isi file bukan gambar PNG/JPG/WEBP yang valid.' });
      return;
    }
    const filename = `${crypto.randomUUID()}.${detected.ext}`;
    try {
      const targetPath = safeUploadFile(filename);
      fs.writeFileSync(targetPath, buf);
      res.status(201).json({ ok: true, imageUrl: `/api/uploads/billboard/${filename}` });
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan gambar billboard.' });
    }
  });

  // Public: Serve validated uploaded billboard images safely with nosniff header
  app.get('/api/uploads/billboard/:filename', (req, res) => {
    const filename = String(req.params.filename ?? '').trim();
    if (!/^[a-f0-9-]{36}\.(png|jpg|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Nama file tidak valid.' });
      return;
    }
    try {
      const filePath = safeUploadFile(filename);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Gambar tidak ditemukan.' });
        return;
      }
      const ext = filename.slice(filename.lastIndexOf('.') + 1);
      const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      res.setHeader('Content-Type', mime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(filePath);
    } catch {
      res.status(400).json({ error: 'Akses file ditolak.' });
    }
  });

  // Admin: Upload short Videotron video (MP4/WebM, magic-byte checked, max 4 MB)
  app.post('/api/uploads/video', requireAdmin, express.json({ limit: '6mb' }), (req, res) => {
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    const match = /^data:video\/(mp4|webm);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Format video harus MP4 atau WebM.' });
      return;
    }
    let buf: Buffer;
    try {
      buf = Buffer.from(match[2], 'base64');
    } catch {
      res.status(400).json({ error: 'Data video tidak valid.' });
      return;
    }
    const MAX_VIDEO_BYTES = 4_000_000;
    if (buf.length === 0 || buf.length > MAX_VIDEO_BYTES) {
      res.status(413).json({ error: 'Ukuran video maksimal 4 MB.' });
      return;
    }
    let ext: 'mp4' | 'webm' | null = null;
    if (buf.length >= 12) {
      const ftyp = buf.subarray(4, 8).toString('ascii');
      if (ftyp === 'ftyp') ext = 'mp4';
      else if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) ext = 'webm';
    }
    if (!ext) {
      res.status(400).json({ error: 'Isi file bukan video MP4/WebM yang valid.' });
      return;
    }
    const filename = `${crypto.randomUUID()}.${ext}`;
    try {
      const targetPath = safeUploadFile(filename);
      fs.writeFileSync(targetPath, buf);
      res.status(201).json({ ok: true, videoUrl: `/api/uploads/video/${filename}` });
    } catch {
      res.status(500).json({ error: 'Gagal menyimpan video videotron.' });
    }
  });

  // Public: Stream uploaded videotron video safely with HTTP Range support
  app.get('/api/uploads/video/:filename', (req, res) => {
    const filename = String(req.params.filename ?? '').trim();
    if (!/^[a-f0-9-]{36}\.(mp4|webm)$/.test(filename)) {
      res.status(400).json({ error: 'Nama file tidak valid.' });
      return;
    }
    try {
      const filePath = safeUploadFile(filename);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Video tidak ditemukan.' });
        return;
      }
      const stat = fs.statSync(filePath);
      const total = stat.size;
      const mime = filename.endsWith('.webm') ? 'video/webm' : 'video/mp4';
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=86400');

      const range = req.headers.range;
      if (range) {
        const rm = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
        if (rm) {
          const start = rm[1] ? Math.min(total - 1, Number(rm[1])) : 0;
          const end = rm[2] ? Math.min(total - 1, Number(rm[2])) : total - 1;
          if (start <= end && start >= 0) {
            res.status(206);
            res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
            res.setHeader('Content-Length', String(end - start + 1));
            res.setHeader('Content-Type', mime);
            fs.createReadStream(filePath, { start, end }).pipe(res);
            return;
          }
        }
      }
      res.setHeader('Content-Type', mime);
      res.setHeader('Content-Length', String(total));
      fs.createReadStream(filePath).pipe(res);
    } catch {
      res.status(400).json({ error: 'Akses file ditolak.' });
    }
  });

  // ---- Custom 3D Models (.glb) Catalog & Upload (Admin-only write, public read) ----
  const ALLOWED_MODEL_CATEGORIES = new Set([
    'rumah',
    'usaha',
    'gedung',
    'jalan',
    'kendaraan',
    'properti',
  ]);
  const LOCAL_MODEL_URL_RE = /^\/api\/uploads\/model\/([a-f0-9-]{36}\.glb)$/;
  const MODEL_ID_RE = /^[a-z0-9_]{2,40}$/;
  const MAX_MODEL_UPLOAD_BYTES = 15 * 1024 * 1024;

  type ServerVehicleBodyAd = {
    enabled: boolean;
    title: string;
    subtitle?: string;
    bgColor: string;
    textColor: string;
    imageUrl?: string;
    showSides: boolean;
    showRear: boolean;
  };

  type StoredCustomModel = {
    id: string;
    label: string;
    shortLabel: string;
    category: 'rumah' | 'usaha' | 'gedung' | 'jalan' | 'kendaraan' | 'properti';
    url: string;
    source: 'custom';
    width: number;
    depth: number;
    height: number;
    reward: number;
    color: string;
    walkable?: boolean;
    custom: true;
    note: string;
    sizeBytes?: number;
    originalSizeBytes?: number;
    ad?: ServerVehicleBodyAd;
    createdAt: number;
  };

  const sanitizeVehicleAd = (raw: unknown): ServerVehicleBodyAd | undefined => {
    if (!raw || typeof raw !== 'object') return undefined;
    const o = raw as Record<string, unknown>;
    const title = String(o.title ?? '').trim().slice(0, 36);
    const subtitle = String(o.subtitle ?? '').trim().slice(0, 48);
    const rawImg = typeof o.imageUrl === 'string' ? o.imageUrl.trim() : '';
    let imageUrl: string | undefined;
    if (/^\/api\/uploads\/billboard\/[a-f0-9-]{36}\.(png|jpe?g|webp)$/i.test(rawImg)) {
      imageUrl = rawImg;
    } else if (rawImg) {
      try {
        const u = new URL(rawImg);
        if (u.protocol === 'https:' && !u.username && !u.password) imageUrl = u.toString();
      } catch {
        imageUrl = undefined;
      }
    }
    const bgColor = sanitizeHexColor(o.bgColor) || '#facc15';
    const textColor = sanitizeHexColor(o.textColor) || '#111827';
    const enabled = Boolean(o.enabled && (title || imageUrl));
    return {
      enabled,
      title,
      ...(subtitle ? { subtitle } : {}),
      bgColor,
      textColor,
      ...(imageUrl ? { imageUrl } : {}),
      showSides: o.showSides !== false,
      showRear: o.showRear !== false,
    };
  };

  function readCustomModels(): StoredCustomModel[] {
    const raw = readJsonFile<StoredCustomModel[]>(CUSTOM_MODELS_FILE, []);
    return Array.isArray(raw) ? raw : [];
  }

  function writeCustomModels(list: StoredCustomModel[]) {
    writeJsonFile(CUSTOM_MODELS_FILE, list);
  }

  function isValidGlbBuffer(buf: Buffer): boolean {
    if (buf.length < 12) return false;
    const magic = buf.readUInt32LE(0);
    const version = buf.readUInt32LE(4);
    const totalLen = buf.readUInt32LE(8);
    return magic === 0x46546c67 && version === 2 && totalLen >= 12 && totalLen <= buf.length + 4;
  }

  function sanitizeModelUrl(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 512) return null;
    if (LOCAL_MODEL_URL_RE.test(trimmed)) return trimmed;
    try {
      const u = new URL(trimmed);
      if (u.protocol !== 'https:') return null;
      if (u.username || u.password) return null;
      if (!/\.glb$/i.test(u.pathname)) return null;
      return u.toString();
    } catch {
      return null;
    }
  }

  // Admin: Upload a binary GLB 2.0 model file (max 15 MB, magic-byte checked)
  app.post(
    '/api/uploads/model',
    requireAdmin,
    express.raw({ type: ['model/gltf-binary', 'application/octet-stream'], limit: '16mb' }),
    (req, res) => {
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length < 12) {
        res.status(400).json({ error: 'File .glb tidak valid atau kosong.' });
        return;
      }
      if (buf.length > MAX_MODEL_UPLOAD_BYTES) {
        res.status(413).json({ error: 'Ukuran file .glb setelah kompres maksimal 15 MB.' });
        return;
      }
      if (!isValidGlbBuffer(buf)) {
        res.status(400).json({ error: 'Isi file bukan format GLB (glTF 2.0 binary) yang valid.' });
        return;
      }
      const filename = `${crypto.randomUUID()}.glb`;
      try {
        const targetPath = safeUploadFile(filename);
        fs.writeFileSync(targetPath, buf);
        res.status(201).json({
          ok: true,
          modelUrl: `/api/uploads/model/${filename}`,
          sizeBytes: buf.length,
        });
      } catch {
        res.status(500).json({ error: 'Gagal menyimpan file .glb ke server.' });
      }
    }
  );

  // Public: Serve validated uploaded GLB files safely with nosniff header
  app.get('/api/uploads/model/:filename', (req, res) => {
    const filename = String(req.params.filename ?? '').trim();
    if (!/^[a-f0-9-]{36}\.glb$/.test(filename)) {
      res.status(400).json({ error: 'Nama file tidak valid.' });
      return;
    }
    try {
      const filePath = safeUploadFile(filename);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Model 3D tidak ditemukan.' });
        return;
      }
      res.setHeader('Content-Type', 'model/gltf-binary');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.sendFile(filePath);
    } catch {
      res.status(400).json({ error: 'Akses file ditolak.' });
    }
  });

  // Public: List custom uploaded/linked 3D models
  app.get('/api/custom-models', (_req, res) => {
    res.json({ ok: true, models: readCustomModels() });
  });

  // Admin: Register a new custom 3D model into the catalog
  app.post('/api/custom-models', requireAdmin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const label = String(body.label ?? '').trim().slice(0, 40);
    if (label.length < 2) {
      res.status(400).json({ error: 'Isi nama model minimal 2 karakter.' });
      return;
    }
    const rawCat = String(body.category ?? 'gedung').trim();
    const category = (
      ALLOWED_MODEL_CATEGORIES.has(rawCat) ? rawCat : 'gedung'
    ) as StoredCustomModel['category'];
    const url = sanitizeModelUrl(body.url);
    if (!url) {
      res.status(400).json({
        error: 'URL model harus hasil unggahan server atau tautan HTTPS langsung berakhiran .glb.',
      });
      return;
    }
    const clampNum = (v: unknown, min: number, max: number, fallback: number) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return fallback;
      return Math.round(Math.min(max, Math.max(min, n)) * 10) / 10;
    };
    const width = clampNum(body.width, 1, 300, 20);
    const depth = clampNum(body.depth, 1, 300, 16);
    const height = clampNum(body.height, 0.5, 100, 12);
    const color = sanitizeHexColor(body.color) || '#22c55e';
    const note =
      String(body.note ?? '').trim().slice(0, 80) || 'Aset 3D custom unggahan Pak Wali';
    const shortLabel = label.length > 16 ? `${label.slice(0, 15).trim()}…` : label;
    const sizeBytes =
      Number.isFinite(Number(body.sizeBytes)) && Number(body.sizeBytes) > 0
        ? Math.floor(Number(body.sizeBytes))
        : undefined;
    const originalSizeBytes =
      Number.isFinite(Number(body.originalSizeBytes)) && Number(body.originalSizeBytes) > 0
        ? Math.floor(Number(body.originalSizeBytes))
        : undefined;

    const id = `cm_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const model: StoredCustomModel = {
      id,
      label,
      shortLabel,
      category,
      url,
      source: 'custom',
      width,
      depth,
      height,
      reward: 35000,
      color,
      custom: true,
      note,
      ...(sizeBytes !== undefined ? { sizeBytes } : {}),
      ...(originalSizeBytes !== undefined ? { originalSizeBytes } : {}),
      createdAt: Date.now(),
    };

    const current = readCustomModels();
    if (current.length >= 60) {
      res.status(400).json({ error: 'Batas maksimal 60 aset 3D custom tercapai.' });
      return;
    }
    const next = [model, ...current];
    writeCustomModels(next);
    res.status(201).json({ ok: true, model, models: next });
  });

  // Admin: Set or clear side/rear body ad on a custom vehicle (bus, pickup box, truck)
  app.put('/api/custom-models/:id/ad', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '').trim();
    if (!MODEL_ID_RE.test(id)) {
      res.status(400).json({ error: 'ID model tidak valid.' });
      return;
    }
    const current = readCustomModels();
    const idx = current.findIndex((m) => m.id === id);
    if (idx < 0) {
      res.status(404).json({ error: 'Model 3D custom tidak ditemukan.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const sanitizedAd = body.ad === null ? undefined : sanitizeVehicleAd(body.ad);
    const updated: StoredCustomModel = {
      ...current[idx],
      ...(sanitizedAd ? { ad: sanitizedAd } : {}),
    };
    if (!sanitizedAd) {
      delete updated.ad;
    }
    const next = [...current];
    next[idx] = updated;
    writeCustomModels(next);
    res.json({ ok: true, model: updated, models: next });
  });

  // Admin: Remove a custom 3D model (and delete its uploaded GLB file if local)
  app.delete('/api/custom-models/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '').trim();
    if (!MODEL_ID_RE.test(id)) {
      res.status(400).json({ error: 'ID model tidak valid.' });
      return;
    }
    const current = readCustomModels();
    const target = current.find((m) => m.id === id);
    if (!target) {
      res.status(404).json({ error: 'Model 3D custom tidak ditemukan.' });
      return;
    }
    const next = current.filter((m) => m.id !== id);
    writeCustomModels(next);
    const localMatch = LOCAL_MODEL_URL_RE.exec(target.url);
    if (localMatch) {
      try {
        const fp = safeUploadFile(localMatch[1]);
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
      } catch {
        // non-fatal cleanup error
      }
    }
    res.json({ ok: true, models: next });
  });

  // Custom Character GLB Catalog (multiple characters, public GET, strictly admin-only add/edit/delete)
  const CUSTOM_CHAR_FILE = safeDataFile('custom_char.json');
  const MAX_CUSTOM_CHARS = 20;
  const CUSTOM_CHAR_ID_RE = /^[a-zA-Z0-9_-]{2,48}$/;
  type StoredCustomCharConfig = {
    id: string;
    modelUrl: string;
    label: string;
    fileName: string;
    sizeBytes: number;
    rotDeg: 0 | 90 | 180 | 270;
    targetHeight: number;
    updatedAt: number;
    clipNames: string[];
    nodeNames: string[];
    materialNames: string[];
    npcRole?: 'maling' | 'preman';
  };

  function normalizeCustomCharItem(
    raw: unknown,
    fallbackId: string
  ): StoredCustomCharConfig | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Partial<StoredCustomCharConfig>;
    const modelUrl = sanitizeModelUrl(obj.modelUrl);
    if (!modelUrl) return null;
    const rawId = typeof obj.id === 'string' ? obj.id.trim() : '';
    const id = CUSTOM_CHAR_ID_RE.test(rawId) ? rawId : fallbackId;
    const rawRot = Number(obj.rotDeg);
    const rotDeg: 0 | 90 | 180 | 270 =
      rawRot === 90 || rawRot === 180 || rawRot === 270 ? rawRot : 0;
    const rawH = Number(obj.targetHeight);
    const targetHeight = Number.isFinite(rawH)
      ? Math.max(0.8, Math.min(2.3, Math.round(rawH * 100) / 100))
      : 1.65;
    const toStrList = (arr: unknown, max: number) =>
      Array.isArray(arr)
        ? Array.from(
            new Set(
              arr
                .filter((x): x is string => typeof x === 'string')
                .map((s) => s.trim().slice(0, 64))
                .filter(Boolean)
            )
          ).slice(0, max)
        : [];
    const rawNpcRole = typeof obj.npcRole === 'string' ? obj.npcRole.trim().toLowerCase() : '';
    const npcRole: 'maling' | 'preman' | undefined =
      rawNpcRole === 'maling' || rawNpcRole === 'preman' ? rawNpcRole : undefined;
    return {
      id,
      modelUrl,
      label: String(obj.label ?? '').trim().slice(0, 40) || 'Model Upload',
      fileName: String(obj.fileName ?? 'karakter.glb').trim().slice(0, 80) || 'karakter.glb',
      sizeBytes: Math.max(0, Math.floor(Number(obj.sizeBytes) || 0)),
      rotDeg,
      targetHeight,
      updatedAt: Number(obj.updatedAt) || Date.now(),
      clipNames: toStrList(obj.clipNames, 24),
      nodeNames: toStrList(obj.nodeNames, 64),
      materialNames: toStrList(obj.materialNames, 32),
      ...(npcRole ? { npcRole } : {}),
    };
  }

  function readCustomCharList(): StoredCustomCharConfig[] {
    const raw = readJsonFile<unknown>(CUSTOM_CHAR_FILE, null);
    if (!raw) return [];
    if (Array.isArray(raw)) {
      return raw
        .map((item, idx) => normalizeCustomCharItem(item, `cc_legacy_${idx + 1}`))
        .filter((x): x is StoredCustomCharConfig => x !== null);
    }
    const single = normalizeCustomCharItem(raw, 'cc_default');
    return single ? [single] : [];
  }

  function writeCustomCharList(list: StoredCustomCharConfig[]) {
    writeJsonFile(CUSTOM_CHAR_FILE, list);
  }

  function removeLocalUploadedGlbIfSafe(url: string | undefined, remainingChars: StoredCustomCharConfig[]) {
    if (!url) return;
    const localMatch = LOCAL_MODEL_URL_RE.exec(url);
    if (!localMatch) return;
    // Do not unlink if still referenced by another custom character or /api/custom-models catalog
    if (remainingChars.some((c) => c.modelUrl === url)) return;
    if (readCustomModels().some((m) => m.url === url)) return;
    try {
      const fp = safeUploadFile(localMatch[1]);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    } catch {
      // non-fatal cleanup error
    }
  }

  app.get('/api/custom-character', (_req, res) => {
    const characters = readCustomCharList();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, characters, config: characters[0] ?? null });
  });

  app.post('/api/custom-character', requireAdmin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const modelUrl = sanitizeModelUrl(body.modelUrl);
    if (!modelUrl) {
      res.status(400).json({
        error: 'URL model karakter harus hasil unggahan server atau tautan HTTPS .glb yang valid.',
      });
      return;
    }
    const current = readCustomCharList();
    const rawId = typeof body.id === 'string' ? body.id.trim() : '';
    const existingIdx =
      rawId && CUSTOM_CHAR_ID_RE.test(rawId)
        ? current.findIndex((c) => c.id === rawId)
        : -1;
    const prev = existingIdx >= 0 ? current[existingIdx] : null;
    if (existingIdx < 0 && current.length >= MAX_CUSTOM_CHARS) {
      res.status(400).json({
        error: `Maksimal ${MAX_CUSTOM_CHARS} karakter kustom sudah tercapai.`,
      });
      return;
    }

    const id =
      prev?.id ??
      (rawId && CUSTOM_CHAR_ID_RE.test(rawId)
        ? rawId
        : `cc_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`);

    const entry = normalizeCustomCharItem(
      {
        id,
        modelUrl,
        label: body.label ?? prev?.label ?? '',
        fileName: body.fileName ?? prev?.fileName ?? 'karakter.glb',
        sizeBytes: body.sizeBytes ?? prev?.sizeBytes ?? 0,
        rotDeg: body.rotDeg ?? prev?.rotDeg ?? 0,
        targetHeight: body.targetHeight ?? prev?.targetHeight ?? 1.65,
        updatedAt: Date.now(),
        clipNames: body.clipNames ?? prev?.clipNames ?? [],
        nodeNames: body.nodeNames ?? prev?.nodeNames ?? [],
        materialNames: body.materialNames ?? prev?.materialNames ?? [],
        npcRole: body.npcRole !== undefined ? body.npcRole : prev?.npcRole,
      },
      id
    );
    if (!entry) {
      res.status(400).json({ error: 'Data karakter tidak valid.' });
      return;
    }

    const next = [...current];
    if (existingIdx >= 0) {
      next[existingIdx] = entry;
    } else {
      next.push(entry);
    }
    writeCustomCharList(next);
    if (prev && prev.modelUrl !== entry.modelUrl) {
      removeLocalUploadedGlbIfSafe(prev.modelUrl, next);
    }
    res.status(existingIdx >= 0 ? 200 : 201).json({
      ok: true,
      character: entry,
      characters: next,
      config: next[0] ?? null,
    });
  });

  app.put('/api/custom-character/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '').trim();
    if (!CUSTOM_CHAR_ID_RE.test(id)) {
      res.status(400).json({ error: 'ID karakter tidak valid.' });
      return;
    }
    const current = readCustomCharList();
    const idx = current.findIndex((c) => c.id === id);
    if (idx < 0) {
      res.status(404).json({ error: 'Karakter kustom tidak ditemukan.' });
      return;
    }
    const prev = current[idx];
    const body = (req.body ?? {}) as Record<string, unknown>;
    const updated = normalizeCustomCharItem(
      {
        ...prev,
        ...body,
        id,
        updatedAt: Date.now(),
      },
      id
    );
    if (!updated) {
      res.status(400).json({ error: 'Data pembaruan karakter tidak valid.' });
      return;
    }
    const next = [...current];
    next[idx] = updated;
    writeCustomCharList(next);
    if (prev.modelUrl !== updated.modelUrl) {
      removeLocalUploadedGlbIfSafe(prev.modelUrl, next);
    }
    res.json({ ok: true, character: updated, characters: next, config: next[0] ?? null });
  });

  app.delete('/api/custom-character/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '').trim();
    if (!CUSTOM_CHAR_ID_RE.test(id)) {
      res.status(400).json({ error: 'ID karakter tidak valid.' });
      return;
    }
    const current = readCustomCharList();
    const target = current.find((c) => c.id === id);
    if (!target) {
      res.status(404).json({ error: 'Karakter kustom tidak ditemukan.' });
      return;
    }
    const next = current.filter((c) => c.id !== id);
    writeCustomCharList(next);
    removeLocalUploadedGlbIfSafe(target.modelUrl, next);
    res.json({ ok: true, characters: next, config: next[0] ?? null });
  });

  app.delete('/api/custom-character', requireAdmin, (_req, res) => {
    const current = readCustomCharList();
    writeCustomCharList([]);
    for (const item of current) {
      removeLocalUploadedGlbIfSafe(item.modelUrl, []);
    }
    res.json({ ok: true, characters: [], config: null });
  });

  // Multi-slot Ads & Videotron CRUD
  type ServerAdSlot = {
    id: string;
    roomCode: string;
    title: string;
    description?: string;
    linkUrl?: string;
    kind: string;
    style: string;
    mediaType: 'image' | 'video' | 'slideshow' | 'promo';
    mediaUrl: string;
    slideUrls?: string[];
    x: number;
    z: number;
    y?: number;
    rotY: number;
    width: number;
    height: number;
    opacity: number;
    expiresAt?: number | null;
    enabled: boolean;
    createdBy?: string;
    createdAt: number;
    updatedAt: number;
  };
  const VALID_AD_KINDS = new Set([
    'billboard',
    'videotron',
    'spanduk',
    'umbul_umbul',
    'tembok',
    'pohon_tiang',
    'kendaraan',
  ]);
  const VALID_AD_STYLES = new Set([
    'billboard',
    'led',
    'kain',
    'mural',
    'kertas',
    'stiker_mobil',
  ]);
  const VIDEO_UPLOAD_RE = /^\/api\/uploads\/video\/([a-f0-9-]{36}\.(?:mp4|webm))$/;
  const clampNum = (v: unknown, fallback: number, min: number, max: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  };
  const sanitizeVideoUrlServer = (raw: unknown): string | undefined => {
    if (typeof raw !== 'string') return undefined;
    const t = raw.trim();
    if (!t) return undefined;
    if (VIDEO_UPLOAD_RE.test(t)) return t;
    try {
      const p = new URL(t);
      if (p.protocol !== 'https:') return undefined;
      const host = p.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host)
      ) {
        return undefined;
      }
      if (!/\.(mp4|webm)(\?.*)?$/i.test(p.pathname + p.search)) return undefined;
      return p.toString();
    } catch {
      return undefined;
    }
  };
  const sanitizeLinkUrlServer = (raw: unknown): string | undefined => {
    if (typeof raw !== 'string') return undefined;
    const t = raw.trim();
    if (!t) return undefined;
    try {
      const p = new URL(t);
      if (p.protocol !== 'https:') return undefined;
      return p.toString().slice(0, 300);
    } catch {
      return undefined;
    }
  };
  const readAds = (): ServerAdSlot[] => {
    const list = readJsonFile<ServerAdSlot[]>(ADS_FILE, []);
    return Array.isArray(list) ? list : [];
  };
  const writeAds = (list: ServerAdSlot[]) => writeJsonFile(ADS_FILE, list.slice(0, 60));
  const filterAds = (list: ServerAdSlot[], roomFilter?: string, includeAll = false) => {
    const now = Date.now();
    return list
      .filter((a) => {
        if (!includeAll) {
          if (!a.enabled) return false;
          if (a.expiresAt && a.expiresAt < now) return false;
        }
        if (roomFilter && a.roomCode && a.roomCode !== roomFilter) return false;
        return true;
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  };
  const buildServerAd = (
    data: Record<string, unknown>,
    existing?: ServerAdSlot
  ): { ok: true; slot: ServerAdSlot } | { ok: false; error: string } => {
    const kind = VALID_AD_KINDS.has(String(data.kind ?? existing?.kind))
      ? String(data.kind ?? existing?.kind)
      : 'billboard';
    const defaultStyle =
      kind === 'videotron'
        ? 'led'
        : kind === 'spanduk' || kind === 'umbul_umbul'
          ? 'kain'
          : kind === 'tembok'
            ? 'mural'
            : kind === 'pohon_tiang'
              ? 'kertas'
              : kind === 'kendaraan'
                ? 'stiker_mobil'
                : 'billboard';
    const style = VALID_AD_STYLES.has(String(data.style ?? existing?.style))
      ? String(data.style ?? existing?.style)
      : defaultStyle;
    const rawMt = String(data.mediaType ?? existing?.mediaType ?? 'image');
    const mediaType: 'image' | 'video' | 'slideshow' | 'promo' =
      rawMt === 'video' || rawMt === 'slideshow' || rawMt === 'promo' ? rawMt : 'image';
    const title = String(data.title ?? existing?.title ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 64);
    if (title.length < 2) return { ok: false, error: 'Judul iklan minimal 2 karakter.' };
    const description =
      typeof data.description === 'string'
        ? data.description.trim().slice(0, 260) || undefined
        : existing?.description;
    const linkUrl =
      data.linkUrl !== undefined ? sanitizeLinkUrlServer(data.linkUrl) : existing?.linkUrl;

    let mediaUrl = '';
    let slideUrls: string[] | undefined;
    if (mediaType === 'promo') {
      mediaUrl = '';
    } else if (mediaType === 'video') {
      const cleanV = sanitizeVideoUrlServer(data.mediaUrl ?? existing?.mediaUrl);
      if (!cleanV) {
        return {
          ok: false,
          error: 'Video harus dari upload MP4/WebM atau link HTTPS langsung (.mp4/.webm).',
        };
      }
      mediaUrl = cleanV;
    } else if (mediaType === 'slideshow') {
      const rawSlides = Array.isArray(data.slideUrls)
        ? data.slideUrls
        : existing?.slideUrls ?? [];
      const cleanSlides = rawSlides
        .map((u) => sanitizeBillboardImageUrl(u))
        .filter((u): u is string => Boolean(u))
        .slice(0, 6);
      if (cleanSlides.length === 0) {
        return { ok: false, error: 'Tambahkan minimal 1 gambar untuk slideshow videotron.' };
      }
      slideUrls = cleanSlides;
      mediaUrl = cleanSlides[0];
    } else {
      const cleanImg = sanitizeBillboardImageUrl(data.mediaUrl ?? existing?.mediaUrl);
      if (!cleanImg) {
        return { ok: false, error: 'Unggah gambar PNG/JPG/WEBP yang valid terlebih dahulu.' };
      }
      mediaUrl = cleanImg;
    }

    const rawRoom =
      typeof data.roomCode === 'string' ? data.roomCode.trim() : existing?.roomCode ?? '';
    const roomCode = rawRoom ? sanitizeRoomCode(rawRoom) : '';
    const defW =
      kind === 'videotron' ? 7.6 : kind === 'billboard' ? 6.4 : kind === 'spanduk' ? 7.2 : kind === 'tembok' ? 4.2 : kind === 'umbul_umbul' ? 1.0 : kind === 'pohon_tiang' ? 0.9 : 2.2;
    const defH =
      kind === 'videotron' ? 4.2 : kind === 'billboard' ? 3.2 : kind === 'spanduk' ? 1.5 : kind === 'tembok' ? 2.4 : kind === 'umbul_umbul' ? 3.6 : kind === 'pohon_tiang' ? 1.2 : 0.9;
    const defY =
      kind === 'videotron' ? 5.6 : kind === 'billboard' ? 4.8 : kind === 'spanduk' ? 4.3 : kind === 'tembok' ? 2.2 : kind === 'umbul_umbul' ? 2.1 : kind === 'pohon_tiang' ? 1.7 : 0.8;
    const rawExp = data.expiresAt;
    let expiresAt: number | null = existing?.expiresAt ?? null;
    if (rawExp === null || rawExp === '') expiresAt = null;
    else if (typeof rawExp === 'number' && Number.isFinite(rawExp) && rawExp > 0) {
      expiresAt = Math.floor(rawExp);
    }
    const now = Date.now();
    return {
      ok: true,
      slot: {
        id: existing?.id ?? `ad_${now}_${crypto.randomBytes(3).toString('hex')}`,
        roomCode,
        title,
        description,
        linkUrl,
        kind,
        style,
        mediaType,
        mediaUrl,
        slideUrls,
        x: clampNum(data.x ?? existing?.x, 0, -450, 450),
        z: clampNum(data.z ?? existing?.z, 0, -450, 450),
        y: clampNum(data.y ?? existing?.y, defY, 0.3, 18),
        rotY: clampNum(data.rotY ?? existing?.rotY, 0, -Math.PI * 2, Math.PI * 2),
        width: clampNum(data.width ?? existing?.width, defW, 0.5, 18),
        height: clampNum(data.height ?? existing?.height, defH, 0.5, 10),
        opacity: clampNum(data.opacity ?? existing?.opacity, 0.96, 0.35, 1),
        expiresAt,
        enabled: typeof data.enabled === 'boolean' ? data.enabled : existing?.enabled ?? true,
        createdBy: existing?.createdBy ?? 'Pak Wali (Admin)',
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      },
    };
  };

  app.get('/api/ads', (req, res) => {
    const roomParam = typeof req.query.room === 'string' ? req.query.room.trim() : '';
    const roomFilter = roomParam ? sanitizeRoomCode(roomParam) : undefined;
    const includeAll = req.query.all === '1' && isTokenValid(extractBearerToken(req));
    res.json({ ads: filterAds(readAds(), roomFilter, includeAll) });
  });

  app.post('/api/ads', requireAdmin, (req, res) => {
    const list = readAds();
    if (list.length >= 40) {
      res.status(400).json({ error: 'Slot iklan maksimal 40. Hapus iklan lama terlebih dahulu.' });
      return;
    }
    const built = buildServerAd((req.body ?? {}) as Record<string, unknown>);
    if (!built.ok) {
      res.status(400).json({ error: built.error });
      return;
    }
    const next = [built.slot, ...list];
    writeAds(next);
    res.status(201).json({ ok: true, ad: built.slot, ads: filterAds(next, undefined, true) });
  });

  app.put('/api/ads/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '').trim();
    const list = readAds();
    const idx = list.findIndex((a) => a.id === id);
    if (idx < 0) {
      res.status(404).json({ error: 'Iklan tidak ditemukan.' });
      return;
    }
    const built = buildServerAd((req.body ?? {}) as Record<string, unknown>, list[idx]);
    if (!built.ok) {
      res.status(400).json({ error: built.error });
      return;
    }
    const next = [...list];
    next[idx] = built.slot;
    writeAds(next);
    res.json({ ok: true, ad: built.slot, ads: filterAds(next, undefined, true) });
  });

  app.delete('/api/ads/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '').trim();
    const next = readAds().filter((a) => a.id !== id);
    writeAds(next);
    res.json({ ok: true, deletedId: id, ads: filterAds(next, undefined, true) });
  });

  function readRoomDeleteRequests(): StoredRoomDeleteRequest[] {
    const list = readJsonFile<StoredRoomDeleteRequest[]>(ROOM_DELETE_REQUESTS_FILE, []);
    if (!Array.isArray(list)) return [];
    const rank = { pending: 0, approved: 1, rejected: 2 };
    return [...list].sort((a, b) => rank[a.status] - rank[b.status] || b.createdAt - a.createdAt);
  }

  function writeRoomDeleteRequests(list: StoredRoomDeleteRequest[]) {
    writeJsonFile(ROOM_DELETE_REQUESTS_FILE, list.slice(0, 100));
  }

  function sanitizeRoomCodeStrictServer(raw: unknown): string | null {
    const cleaned = String(raw ?? '')
      .toUpperCase()
      .trim()
      .replace(/[^A-Z0-9_-]/g, '');
    if (cleaned.length < 3 || cleaned.length > 24) return null;
    return cleaned;
  }

  function destroyRoomLocal(roomCode: string) {
    broadcastRoom(roomCode, { type: 'room:deleted', room: roomCode });
    const rs = liveRooms.get(roomCode);
    if (rs) {
      for (const entry of rs.clients.values()) {
        try {
          entry.ws.close(1000, 'room_deleted');
        } catch {
          // ignore
        }
      }
      liveRooms.delete(roomCode);
    }
    try {
      const filePath = safeRoomFile(roomCode);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
      // ignore
    }
  }

  // Public: List ONLY actually created RT rooms (no forced phantom default)
  app.get('/api/rooms', (_req, res) => {
    const codes = new Set<string>();
    try {
      if (fs.existsSync(ROOMS_DIR)) {
        for (const f of fs.readdirSync(ROOMS_DIR)) {
          if (f.endsWith('.json')) {
            const clean = sanitizeRoomCodeStrictServer(f.slice(0, -5));
            if (clean) codes.add(clean);
          }
        }
      }
    } catch {
      // ignore
    }
    const rooms = Array.from(codes)
      .filter((code) => {
        try {
          return fs.existsSync(safeRoomFile(code));
        } catch {
          return false;
        }
      })
      .map((code) => {
        const { data } = readRoomData(code);
        const onlineCount = liveRooms.get(code)?.clients.size ?? 0;
        return {
          code,
          displayName:
            data.displayName || (code === DEFAULT_ROOM_CODE ? 'RT 01 / RW 05 Dinoyo' : code),
          ...(data.createdBy ? { createdBy: data.createdBy } : {}),
          ...(data.createdById ? { createdById: data.createdById } : {}),
          onlineCount,
          roadCount: data.roads.length,
          buildingCount: data.buildings.length,
          center: data.center,
          ...(data.boundary ? { boundary: data.boundary } : {}),
          ...(data.founderEarnings ? { founderEarnings: data.founderEarnings } : {}),
          ...(data.localAnnouncement ? { localAnnouncement: data.localAnnouncement } : {}),
          updatedAt: data.updatedAt,
        };
      });
    rooms.sort((a, b) => b.onlineCount - a.onlineCount || b.updatedAt - a.updatedAt);
    res.json({ rooms });
  });

  // Public: Create a brand-new empty location with chosen name, Balai RT pin & optional boundary
  app.post('/api/rooms', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const name = String(body.name ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 48);
    if (name.length < 2) {
      res.status(400).json({ error: 'Nama lokasi minimal 2 karakter.' });
      return;
    }
    const lat = Number(body.lat);
    const lon = Number(body.lon);
    if (
      !Number.isFinite(lat) ||
      lat < -85 ||
      lat > 85 ||
      !Number.isFinite(lon) ||
      lon < -180 ||
      lon > 180
    ) {
      res.status(400).json({ error: 'Pilih titik koordinat lokasi di peta terlebih dahulu.' });
      return;
    }
    const createdBy = String(body.createdBy ?? '').trim().slice(0, 32) || 'Warga';
    const createdById =
      sanitizeActorIdServer(req.headers['x-client-id']) ||
      sanitizeActorIdServer(body.createdById) ||
      undefined;
    const slug = name
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '')
      .slice(0, 14);
    const base = slug.length >= 3 ? slug : 'LOKASI';
    const roomCode = `${base}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`.slice(0, 24);
    const centerLat = Math.round(lat * 1000000) / 1000000;
    const centerLon = Math.round(lon * 1000000) / 1000000;
    const boundary = sanitizeBoundaryServer(body.boundary);
    if (boundary && computeBoundaryAreaM2Server(boundary) > STARTER_MAX_AREA_M2_SERVER) {
      res.status(400).json({
        error: `Luas awal maksimal ${STARTER_MAX_AREA_M2_SERVER.toLocaleString('id-ID')} m². Perluasan terbuka setelah 5 bangunan berdiri.`,
      });
      return;
    }
    const balaiBuilding: StoredCustomBuilding = {
      id: `cb_balai_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      label: `Balai RT ${name}`.slice(0, 48),
      kind: 'balai_rt',
      lat: centerLat,
      lon: centerLon,
      width: 8.5,
      depth: 6.5,
      height: 4.5,
      rotDeg: 0,
      createdAt: Date.now(),
    };
    const fresh: RoomData = {
      displayName: name,
      createdBy,
      ...(createdById ? { createdById } : {}),
      center: {
        lat: centerLat,
        lon: centerLon,
      },
      ...(boundary ? { boundary } : {}),
      roads: [],
      buildings: [balaiBuilding],
      facilityLevels: { ...DEFAULT_FACILITY_LEVELS },
      updatedAt: Date.now(),
    };
    writeRoomData(roomCode, fresh);
    res.status(201).json({
      ok: true,
      room: {
        code: roomCode,
        displayName: fresh.displayName,
        createdBy: fresh.createdBy,
        ...(fresh.createdById ? { createdById: fresh.createdById } : {}),
        onlineCount: 0,
        roadCount: 0,
        buildingCount: fresh.buildings.length,
        center: fresh.center,
        ...(fresh.boundary ? { boundary: fresh.boundary } : {}),
        updatedAt: fresh.updatedAt,
      },
      buildings: fresh.buildings,
    });
  });

  // Public: List room deletion requests
  app.get('/api/rooms/delete-requests', (_req, res) => {
    const requests = readRoomDeleteRequests();
    res.json({
      requests,
      pendingCount: requests.filter((r) => r.status === 'pending').length,
    });
  });

  // Public: Submit a user request to delete an existing location (for Admin review)
  app.post('/api/rooms/delete-requests', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const roomCode = sanitizeRoomCodeStrictServer(body.roomCode);
    if (!roomCode) {
      res.status(400).json({ error: 'Kode lokasi tidak valid.' });
      return;
    }
    const filePath = safeRoomFile(roomCode);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Lokasi tersebut tidak ditemukan atau sudah dihapus.' });
      return;
    }
    const reason = String(body.reason ?? '').trim().slice(0, 200);
    if (reason.length < 3) {
      res.status(400).json({ error: 'Tuliskan alasan penghapusan lokasi minimal 3 karakter.' });
      return;
    }
    const submittedBy = String(body.submittedBy ?? '').trim().slice(0, 32) || 'Warga';
    const roomName =
      String(body.roomName ?? '')
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 48) ||
      readRoomData(roomCode).data.displayName ||
      roomCode;

    const item: StoredRoomDeleteRequest = {
      id: `rdel_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      roomCode,
      roomName,
      reason,
      submittedBy,
      status: 'pending',
      createdAt: Date.now(),
    };
    const next = [item, ...readRoomDeleteRequests()];
    writeRoomDeleteRequests(next);
    const sorted = readRoomDeleteRequests();
    res.status(201).json({
      ok: true,
      request: item,
      requests: sorted,
      pendingCount: sorted.filter((r) => r.status === 'pending').length,
    });
  });

  // Admin-only: Approve or reject a location deletion request
  app.post('/api/rooms/delete-requests/:id/review', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '').trim();
    const action = String(req.body?.action ?? '');
    const adminNote = String(req.body?.adminNote ?? '').trim().slice(0, 140);
    if (action !== 'approve' && action !== 'reject') {
      res.status(400).json({ error: 'Aksi harus "approve" atau "reject".' });
      return;
    }
    const list = readRoomDeleteRequests();
    const idx = list.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pengajuan hapus lokasi tidak ditemukan.' });
      return;
    }
    const target = list[idx];
    if (target.status !== 'pending') {
      res.status(409).json({ error: 'Pengajuan ini sudah ditinjau sebelumnya.' });
      return;
    }
    const now = Date.now();
    list[idx] = {
      ...target,
      status: action === 'approve' ? 'approved' : 'rejected',
      adminNote: adminNote || undefined,
      reviewedAt: now,
    };
    if (action === 'approve') {
      destroyRoomLocal(target.roomCode);
      for (let i = 0; i < list.length; i++) {
        if (list[i].roomCode === target.roomCode && list[i].status === 'pending') {
          list[i] = {
            ...list[i],
            status: 'approved',
            adminNote: list[i].adminNote || 'Lokasi sudah dihapus oleh Admin.',
            reviewedAt: now,
          };
        }
      }
    }
    writeRoomDeleteRequests(list);
    const sorted = readRoomDeleteRequests();
    res.json({
      ok: true,
      roomCode: target.roomCode,
      action,
      requests: sorted,
      pendingCount: sorted.filter((r) => r.status === 'pending').length,
    });
  });

  // Admin-only: Directly delete ANY existing location without waiting for a user request
  app.delete('/api/rooms/:code', requireAdmin, (req, res) => {
    const roomCode = sanitizeRoomCodeStrictServer(req.params.code);
    if (!roomCode) {
      res.status(400).json({ error: 'Kode lokasi tidak valid.' });
      return;
    }
    const filePath = safeRoomFile(roomCode);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Lokasi tidak ditemukan.' });
      return;
    }
    destroyRoomLocal(roomCode);
    const now = Date.now();
    const list = readRoomDeleteRequests().map((r) =>
      r.roomCode === roomCode && r.status === 'pending'
        ? {
            ...r,
            status: 'approved' as const,
            adminNote: r.adminNote || 'Dihapus langsung oleh Admin.',
            reviewedAt: now,
          }
        : r
    );
    writeRoomDeleteRequests(list);
    const sorted = readRoomDeleteRequests();
    res.json({
      ok: true,
      deletedRoom: roomCode,
      requests: sorted,
      pendingCount: sorted.filter((r) => r.status === 'pending').length,
    });
  });

  function readAnnouncements(): StoredAnnouncement[] {
    try {
      if (!fs.existsSync(ANNOUNCEMENTS_FILE)) return [];
      const raw = fs.readFileSync(ANNOUNCEMENTS_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item) => item && typeof item.id === 'string' && typeof item.title === 'string')
        .sort((a: StoredAnnouncement, b: StoredAnnouncement) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
        .slice(0, 20);
    } catch {
      return [];
    }
  }

  function writeAnnouncements(list: StoredAnnouncement[]) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(ANNOUNCEMENTS_FILE, JSON.stringify(list.slice(0, 40), null, 2), 'utf-8');
  }

  // Public: List announcements from Pak Wali (Walikota)
  app.get('/api/announcements', (_req, res) => {
    res.json({ announcements: readAnnouncements() });
  });

  // Pak Wali (Admin) only: Broadcast a new announcement to all warga
  app.post('/api/announcements', requireAdmin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const title = String(body.title ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
    const messageBody = String(body.body ?? '').trim().slice(0, 400);
    const priority = sanitizeAnnouncementPriorityServer(body.priority);
    if (title.length < 2) {
      res.status(400).json({ error: 'Judul pengumuman minimal 2 karakter.' });
      return;
    }
    if (messageBody.length < 3) {
      res.status(400).json({ error: 'Isi pengumuman minimal 3 karakter.' });
      return;
    }
    const announcement: StoredAnnouncement = {
      id: `ann_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      title,
      body: messageBody,
      priority,
      createdAt: Date.now(),
      createdBy: 'Pak Wali (Walikota)',
    };
    const next = [announcement, ...readAnnouncements()].slice(0, 40);
    writeAnnouncements(next);
    broadcastAll({ type: 'announcement:new', announcement });
    res.status(201).json({
      ok: true,
      announcement,
      announcements: next.slice(0, 20),
    });
  });

  // Pak Wali (Admin) only: Delete an announcement
  app.delete('/api/announcements/:id', requireAdmin, (req, res) => {
    const rawId = String(req.params.id ?? '').trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(rawId)) {
      res.status(400).json({ error: 'ID pengumuman tidak valid.' });
      return;
    }
    const next = readAnnouncements().filter((a) => a.id !== rawId);
    writeAnnouncements(next);
    broadcastAll({ type: 'announcement:deleted', id: rawId });
    res.json({
      ok: true,
      deletedId: rawId,
      announcements: next.slice(0, 20),
    });
  });

  // Public: Update room center coordinate (Founder or Admin) and broadcast to peers in that RT room
  app.post('/api/rooms/center', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const lat = Number(body.lat);
    const lon = Number(body.lon);
    if (!Number.isFinite(lat) || lat < -85 || lat > 85 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Koordinat pusat RT tidak valid.' });
      return;
    }
    const { code, data } = readRoomData(body.room);
    const isAdmin = isTokenValid(extractBearerToken(req));
    if (!canManageRoomServer(data, extractActorId(req), isAdmin)) {
      res.status(403).json({ error: 'Hanya Pendiri wilayah atau Pak Wali yang bisa memindahkan Titik RT.' });
      return;
    }
    const nextCenter = {
      lat: Math.round(lat * 1000000) / 1000000,
      lon: Math.round(lon * 1000000) / 1000000,
    };
    const nextData: RoomData = { ...data, center: nextCenter, updatedAt: Date.now() };
    writeRoomData(code, nextData);
    broadcastRoom(code, { type: 'world:center', room: code, center: nextCenter });
    res.json({ ok: true, room: code, center: nextCenter });
  });

  // Update or clear room territory boundary polygon (Founder or Admin) and broadcast to peers
  app.post('/api/rooms/boundary', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawBoundary = body.boundary;
    let nextBoundary: TerritoryPoint[] | undefined;
    if (rawBoundary === null || (Array.isArray(rawBoundary) && rawBoundary.length === 0)) {
      nextBoundary = undefined;
    } else {
      const cleaned = sanitizeBoundaryServer(rawBoundary);
      if (!cleaned) {
        res.status(400).json({ error: 'Garis batas wilayah minimal 3 titik koordinat valid.' });
        return;
      }
      nextBoundary = cleaned;
    }
    const { code, data } = readRoomData(body.room);
    const isAdmin = isTokenValid(extractBearerToken(req));
    if (!canManageRoomServer(data, extractActorId(req), isAdmin)) {
      res.status(403).json({ error: 'Hanya Pendiri wilayah atau Pak Wali yang bisa merevisi garis batas.' });
      return;
    }
    if (nextBoundary && !isAdmin) {
      const maxArea = getMaxAreaForBuildingsServer(data.buildings.length);
      const area = computeBoundaryAreaM2Server(nextBoundary);
      if (area > maxArea) {
        res.status(400).json({
          error:
            data.buildings.length >= EXPANDED_AREA_UNLOCK_BUILDINGS_SERVER
              ? `Luas batas maksimal ${maxArea.toLocaleString('id-ID')} m².`
              : `Luas batas (${area.toLocaleString('id-ID')} m²) melebihi batas awal ${maxArea.toLocaleString('id-ID')} m². Bangun ${EXPANDED_AREA_UNLOCK_BUILDINGS_SERVER - data.buildings.length} bangunan lagi untuk membuka perluasan!`,
        });
        return;
      }
    }
    writeRoomData(code, { ...data, boundary: nextBoundary, updatedAt: Date.now() });
    broadcastRoom(code, {
      type: 'world:boundary',
      room: code,
      boundary: nextBoundary ?? null,
    });
    res.json({ ok: true, room: code, boundary: nextBoundary ?? null });
  });

  // Local territory announcement (Founder or Admin)
  app.post('/api/rooms/announcement', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const text = String(body.text ?? '').trim().replace(/\s+/g, ' ').slice(0, 140);
    if (!text) {
      res.status(400).json({ error: 'Isi pengumuman lokal terlebih dahulu.' });
      return;
    }
    const { code, data } = readRoomData(body.room);
    const isAdmin = isTokenValid(extractBearerToken(req));
    if (!canManageRoomServer(data, extractActorId(req), isAdmin)) {
      res.status(403).json({ error: 'Hanya Pendiri wilayah atau Pak Wali yang bisa mengirim pengumuman lokal.' });
      return;
    }
    const senderName =
      String(body.senderName ?? '').trim().slice(0, 32) ||
      (isAdmin ? 'Pak Wali' : data.createdBy || 'Pendiri');
    const announcement: RoomLocalAnnouncement = {
      id: `la_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      text,
      senderName,
      createdAt: Date.now(),
    };
    writeRoomData(code, { ...data, localAnnouncement: announcement, updatedAt: Date.now() });
    broadcastRoom(code, { type: 'room:announcement', room: code, announcement });
    res.status(201).json({ ok: true, room: code, announcement });
  });

  // Claim accumulated founder commission (10% of other players' builds in this territory)
  app.post('/api/rooms/commission/claim', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { code, data } = readRoomData(body.room);
    const actorId = extractActorId(req);
    if (!data.createdById || actorId !== data.createdById) {
      res.status(403).json({ error: 'Hanya Pendiri wilayah ini yang bisa mengambil komisi.' });
      return;
    }
    const claimed = Math.max(0, Math.floor(Number(data.founderEarnings) || 0));
    if (claimed > 0) {
      writeRoomData(code, { ...data, founderEarnings: 0, updatedAt: Date.now() });
    }
    res.json({ ok: true, room: code, claimed });
  });

  // Public: List all custom-drawn roads/alleys for an RT room
  app.get('/api/osm/custom-roads', (req, res) => {
    const { code, data } = readRoomData(req.query.room);
    res.json({ room: code, center: data.center, roads: data.roads });
  });

  // Requires Google login or Admin: Create a custom-drawn road/alley immediately and broadcast to room
  app.post('/api/osm/custom-roads', requireGoogleOrAdmin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const name = String(body.name ?? '').trim().slice(0, 40);
    const rawKind = String(body.kind ?? 'gang_sedang').trim();
    const kind = ALLOWED_ROAD_KINDS.has(rawKind) ? rawKind : 'gang_sedang';
    const rawWidth = Number(body.width ?? 5.2);
    const minW = kind === 'saluran_air' ? 0.8 : 1.5;
    const width = Number.isFinite(rawWidth) ? Math.min(14, Math.max(minW, rawWidth)) : 5.2;
    const style = sanitizeRoadStyle(body.style);
    const color = sanitizeHexColor(body.color);
    const rawPoints = body.points;

    if (!name) {
      res.status(400).json({ error: 'Isi nama jalur terlebih dahulu (mis. Jl. Dinoyo, Trotoar, Sungai, Saluran Air).' });
      return;
    }
    if (!Array.isArray(rawPoints) || rawPoints.length < 2 || rawPoints.length > 30) {
      res.status(400).json({ error: 'Titik garis jalur harus berjumlah 2 sampai 30 titik.' });
      return;
    }

    const points: Array<{ lat: number; lon: number }> = [];
    for (const pt of rawPoints) {
      if (!pt || typeof pt !== 'object') {
        res.status(400).json({ error: 'Format titik jalur tidak valid.' });
        return;
      }
      const p = pt as { lat?: unknown; lon?: unknown };
      const lat = Number(p.lat);
      const lon = Number(p.lon);
      if (!Number.isFinite(lat) || lat < -85 || lat > 85 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
        res.status(400).json({ error: 'Koordinat titik jalur di luar jangkauan.' });
        return;
      }
      points.push({
        lat: Math.round(lat * 1000000) / 1000000,
        lon: Math.round(lon * 1000000) / 1000000,
      });
    }

    const road: StoredCustomRoad = {
      id: `cr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      name,
      kind,
      width: Math.round(width * 10) / 10,
      ...(style ? { style } : {}),
      ...(color ? { color } : {}),
      points,
      createdAt: Date.now(),
    };

    const { code, data } = readRoomData(body.room ?? req.query.room);
    const isAdmin = isTokenValid(extractBearerToken(req));
    if (!isAdmin && !arePointsInsideBoundaryServer(points, data.boundary)) {
      res.status(400).json({
        error: 'Jalur melewati garis batas wilayah! Gambar di dalam batas atau revisi garis di Peta.',
      });
      return;
    }
    const nextRoads = [road, ...data.roads].slice(0, 200);
    const actorId = extractActorId(req);
    let nextEarnings = Math.max(0, Math.floor(Number(data.founderEarnings) || 0));
    let commissionAmount = 0;
    if (data.createdById && actorId && actorId !== data.createdById) {
      commissionAmount = getRoadCommissionServer(road.kind ?? '');
      nextEarnings += commissionAmount;
    }
    writeRoomData(code, {
      ...data,
      roads: nextRoads,
      ...(nextEarnings > 0 ? { founderEarnings: nextEarnings } : {}),
      updatedAt: Date.now(),
    });
    broadcastRoom(code, { type: 'road:created', room: code, road });
    if (commissionAmount > 0) {
      broadcastRoom(code, {
        type: 'room:commission',
        room: code,
        amount: commissionAmount,
        pending: nextEarnings,
        itemLabel: road.name,
      });
    }
    res.status(201).json({ ok: true, room: code, road, roads: nextRoads });
  });

  // Requires Google login or Admin: Update a custom road's width/name/color/style
  app.put('/api/osm/custom-roads/:id', requireGoogleOrAdmin, (req, res) => {
    const id = String(req.params.id ?? '').trim().slice(0, 64);
    if (!id || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
      res.status(400).json({ error: 'ID jalan tidak valid.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { code, data } = readRoomData(body.room ?? req.query.room);
    const current = [...data.roads];
    const idx = current.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Gang/jalan tidak ditemukan.' });
      return;
    }
    const prev = current[idx];
    const nextColor =
      body.color !== undefined
        ? body.color === null || body.color === ''
          ? undefined
          : sanitizeHexColor(body.color)
        : prev.color;
    const nextStyle =
      body.style !== undefined
        ? body.style === null || body.style === ''
          ? undefined
          : sanitizeRoadStyle(body.style)
        : prev.style;
    const minW = prev.kind === 'saluran_air' ? 0.8 : 1.5;
    let nextWidth = prev.width;
    if (body.width !== undefined) {
      const rawW = Number(body.width);
      if (!Number.isFinite(rawW)) {
        res.status(400).json({ error: 'Lebar jalur tidak valid.' });
        return;
      }
      nextWidth = Math.round(Math.min(14, Math.max(minW, rawW)) * 10) / 10;
    }
    let nextName = prev.name;
    if (body.name !== undefined) {
      const trimmed = String(body.name ?? '').trim().slice(0, 40);
      if (trimmed) nextName = trimmed;
    }
    const updated: StoredCustomRoad = {
      ...prev,
      name: nextName,
      width: nextWidth,
      ...(nextColor ? { color: nextColor } : { color: undefined }),
      ...(nextStyle ? { style: nextStyle } : { style: undefined }),
    };
    current[idx] = updated;
    writeRoomData(code, { ...data, roads: current, updatedAt: Date.now() });
    broadcastRoom(code, { type: 'road:updated', room: code, road: updated });
    res.json({ ok: true, room: code, road: updated, roads: current });
  });

  // Requires Google login or Admin: Delete a custom-drawn road/alley in a room (Founder or Admin)
  app.delete('/api/osm/custom-roads/:id', requireGoogleOrAdmin, (req, res) => {
    const id = String(req.params.id ?? '').trim().slice(0, 64);
    if (!id || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
      res.status(400).json({ error: 'ID jalan tidak valid.' });
      return;
    }
    const { code, data } = readRoomData(req.query.room);
    const isAdmin = isTokenValid(extractBearerToken(req));
    if (!canManageRoomServer(data, extractActorId(req), isAdmin)) {
      res.status(403).json({ error: 'Hanya Pendiri wilayah atau Pak Wali yang bisa menghapus jalur.' });
      return;
    }
    const nextRoads = data.roads.filter((r) => r.id !== id);
    if (nextRoads.length === data.roads.length) {
      res.status(404).json({ error: 'Gang/jalan tidak ditemukan.' });
      return;
    }
    writeRoomData(code, { ...data, roads: nextRoads, updatedAt: Date.now() });
    broadcastRoom(code, { type: 'road:deleted', room: code, id });
    res.json({ ok: true, room: code, roads: nextRoads });
  });

  // Public: List all user-placed custom buildings for an RT room
  app.get('/api/osm/custom-buildings', (req, res) => {
    const { code, data } = readRoomData(req.query.room);
    res.json({ room: code, center: data.center, buildings: data.buildings });
  });

  // Requires Google login or Admin: Place a new custom building directly on the map and broadcast to room
  app.post('/api/osm/custom-buildings', requireGoogleOrAdmin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const label = String(body.label ?? '').trim().slice(0, 48);
    const kind = String(body.kind ?? 'house').trim();
    const lat = Number(body.lat);
    const lon = Number(body.lon);
    const rawW = Number(body.width ?? 8.5);
    const rawD = Number(body.depth ?? 7);
    const rawH = Number(body.height ?? 4.2);
    const rawRot = Number(body.rotDeg ?? 0);

    if (!ALLOWED_KINDS.has(kind)) {
      res.status(400).json({ error: 'Jenis bangunan tidak valid.' });
      return;
    }
    if (!Number.isFinite(lat) || lat < -85 || lat > 85 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Koordinat bangunan di luar jangkauan.' });
      return;
    }

    const width = Number.isFinite(rawW) ? Math.min(300, Math.max(0.8, rawW)) : 8.5;
    const depth = Number.isFinite(rawD) ? Math.min(300, Math.max(0.6, rawD)) : 7;
    const height = Number.isFinite(rawH) ? Math.min(100, Math.max(0.5, rawH)) : 4.2;
    const rotDeg = Number.isFinite(rawRot) ? ((rawRot % 360) + 360) % 360 : 0;
    const imageUrl = sanitizeBillboardImageUrl(body.imageUrl);
    const style = sanitizeBridgeStyle(body.style);
    const color = sanitizeHexColor(body.color);
    let polygon: Array<{ lat: number; lon: number }> | undefined;
    if (Array.isArray(body.polygon)) {
      const pts: Array<{ lat: number; lon: number }> = [];
      for (const item of body.polygon.slice(0, 24)) {
        if (!item || typeof item !== 'object') continue;
        const plat = Number((item as { lat?: unknown }).lat);
        const plon = Number((item as { lon?: unknown }).lon);
        if (!Number.isFinite(plat) || plat < -85 || plat > 85 || !Number.isFinite(plon) || plon < -180 || plon > 180) {
          continue;
        }
        pts.push({
          lat: Math.round(plat * 1000000) / 1000000,
          lon: Math.round(plon * 1000000) / 1000000,
        });
      }
      if (pts.length >= 3) polygon = pts;
    }

    const token = extractBearerToken(req);
    const isAdmin = isTokenValid(token);
    const authProfile = !isAdmin ? getAuthenticatedUserProfile(token) : null;
    const verifiedUserId = authProfile?.user?.id ? `g:${authProfile.user.id}` : '';
    const requestedCreatorName = String(body.createdByName ?? '').trim().slice(0, 32);
    const googleUserName = authProfile?.user?.name ? authProfile.user.name.trim().slice(0, 32) : '';
    const ownerId = isAdmin ? 'admin' : verifiedUserId || extractActorId(req) || undefined;
    const ownerName = isAdmin
      ? 'Pak Wali'
      : requestedCreatorName || googleUserName || 'Warga';

    const building: StoredCustomBuilding = {
      id: `cb_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      label,
      kind,
      lat: Math.round(lat * 1000000) / 1000000,
      lon: Math.round(lon * 1000000) / 1000000,
      width: Math.round(width * 10) / 10,
      depth: Math.round(depth * 10) / 10,
      height: Math.round(height * 10) / 10,
      rotDeg: Math.round(rotDeg),
      ...(polygon ? { polygon } : {}),
      ...(imageUrl ? { imageUrl } : {}),
      ...(style ? { style } : {}),
      ...(color ? { color } : {}),
      ...(ownerId ? { createdById: ownerId } : {}),
      createdByName: ownerName,
      createdAt: Date.now(),
    };

    const { code, data } = readRoomData(body.room ?? req.query.room);
    if (!isAdmin) {
      if (!isPointInsideBoundaryServer({ lat: building.lat, lon: building.lon }, data.boundary)) {
        res.status(400).json({
          error: 'Posisi bangunan di luar garis batas wilayah! Geser ke dalam garis atau revisi batas di Peta.',
        });
        return;
      }
      if (building.polygon && data.boundary && data.boundary.length >= 3) {
        const allInside = building.polygon.every((p) => isPointInsideBoundaryServer(p, data.boundary));
        if (!allInside) {
          res.status(400).json({
            error: 'Semua titik garis bangunan harus berada di dalam batas wilayah.',
          });
          return;
        }
      }
    }
    const nextBuildings = [building, ...data.buildings].slice(0, 300);
    const actorId = extractActorId(req);
    let nextEarnings = Math.max(0, Math.floor(Number(data.founderEarnings) || 0));
    let commissionAmount = 0;
    if (data.createdById && actorId && actorId !== data.createdById) {
      commissionAmount = getBuildingCommissionServer(building.kind);
      nextEarnings += commissionAmount;
    }
    writeRoomData(code, {
      ...data,
      buildings: nextBuildings,
      ...(nextEarnings > 0 ? { founderEarnings: nextEarnings } : {}),
      updatedAt: Date.now(),
    });
    broadcastRoom(code, { type: 'building:created', room: code, building });
    if (commissionAmount > 0) {
      broadcastRoom(code, {
        type: 'room:commission',
        room: code,
        amount: commissionAmount,
        pending: nextEarnings,
        itemLabel: building.label || building.kind,
      });
    }
    res.status(201).json({ ok: true, room: code, building, buildings: nextBuildings });
  });

  // Requires Google login or Admin: Update an existing custom building in a room
  app.put('/api/osm/custom-buildings/:id', requireGoogleOrAdmin, (req, res) => {
    const id = String(req.params.id ?? '').trim().slice(0, 64);
    if (!id || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
      res.status(400).json({ error: 'ID bangunan tidak valid.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { code, data } = readRoomData(body.room ?? req.query.room);
    const current = [...data.buildings];
    const idx = current.findIndex((b) => b.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Bangunan tidak ditemukan.' });
      return;
    }

    const prev = current[idx];
    const kind = body.kind !== undefined ? String(body.kind).trim() : prev.kind;
    if (!ALLOWED_KINDS.has(kind)) {
      res.status(400).json({ error: 'Jenis bangunan tidak valid.' });
      return;
    }

    const label = body.label !== undefined ? String(body.label).trim().slice(0, 48) : prev.label;
    const rawLat = body.lat !== undefined ? Number(body.lat) : prev.lat;
    const rawLon = body.lon !== undefined ? Number(body.lon) : prev.lon;
    if (!Number.isFinite(rawLat) || rawLat < -85 || rawLat > 85 || !Number.isFinite(rawLon) || rawLon < -180 || rawLon > 180) {
      res.status(400).json({ error: 'Koordinat bangunan di luar jangkauan.' });
      return;
    }
    const rawW = body.width !== undefined ? Number(body.width) : prev.width;
    const rawD = body.depth !== undefined ? Number(body.depth) : prev.depth;
    const rawH = body.height !== undefined ? Number(body.height) : prev.height;
    const rawRot = body.rotDeg !== undefined ? Number(body.rotDeg) : prev.rotDeg;
    const nextImageUrl =
      body.imageUrl !== undefined
        ? body.imageUrl === null || body.imageUrl === ''
          ? undefined
          : sanitizeBillboardImageUrl(body.imageUrl)
        : prev.imageUrl;
    const nextStyle =
      body.style !== undefined
        ? body.style === null || body.style === ''
          ? undefined
          : sanitizeBridgeStyle(body.style)
        : prev.style;
    const nextColor =
      body.color !== undefined
        ? body.color === null || body.color === ''
          ? undefined
          : sanitizeHexColor(body.color)
        : prev.color;

    let nextPolygon = prev.polygon;
    if (body.polygon === null) {
      nextPolygon = undefined;
    } else if (Array.isArray(body.polygon)) {
      const pts: Array<{ lat: number; lon: number }> = [];
      for (const item of body.polygon.slice(0, 24)) {
        if (!item || typeof item !== 'object') continue;
        const plat = Number((item as { lat?: unknown }).lat);
        const plon = Number((item as { lon?: unknown }).lon);
        if (!Number.isFinite(plat) || plat < -85 || plat > 85 || !Number.isFinite(plon) || plon < -180 || plon > 180) {
          continue;
        }
        pts.push({
          lat: Math.round(plat * 1000000) / 1000000,
          lon: Math.round(plon * 1000000) / 1000000,
        });
      }
      nextPolygon = pts.length >= 3 ? pts : undefined;
    }

    const updated: StoredCustomBuilding = {
      ...prev,
      label,
      kind,
      lat: Math.round(rawLat * 1000000) / 1000000,
      lon: Math.round(rawLon * 1000000) / 1000000,
      width: Number.isFinite(rawW) ? Math.round(Math.min(300, Math.max(0.8, rawW)) * 10) / 10 : prev.width,
      depth: Number.isFinite(rawD) ? Math.round(Math.min(300, Math.max(0.6, rawD)) * 10) / 10 : prev.depth,
      height: Number.isFinite(rawH) ? Math.round(Math.min(100, Math.max(0.5, rawH)) * 10) / 10 : prev.height,
      rotDeg: Number.isFinite(rawRot) ? Math.round(((rawRot % 360) + 360) % 360) : prev.rotDeg,
      polygon: nextPolygon,
      imageUrl: nextImageUrl,
      ...(nextStyle ? { style: nextStyle } : { style: undefined }),
      ...(nextColor ? { color: nextColor } : { color: undefined }),
      createdById: prev.createdById,
      createdByName: prev.createdByName,
    };
    const isAdmin = isTokenValid(extractBearerToken(req));
    if (!isAdmin) {
      if (!isPointInsideBoundaryServer({ lat: updated.lat, lon: updated.lon }, data.boundary)) {
        res.status(400).json({
          error: 'Posisi bangunan di luar garis batas wilayah! Geser ke dalam garis atau revisi batas di Peta.',
        });
        return;
      }
      if (updated.polygon && data.boundary && data.boundary.length >= 3) {
        const allInside = updated.polygon.every((p) => isPointInsideBoundaryServer(p, data.boundary));
        if (!allInside) {
          res.status(400).json({
            error: 'Semua titik garis bangunan harus berada di dalam batas wilayah.',
          });
          return;
        }
      }
    }
    current[idx] = updated;
    writeRoomData(code, { ...data, buildings: current, updatedAt: Date.now() });
    broadcastRoom(code, { type: 'building:updated', room: code, building: updated });
    res.json({ ok: true, room: code, building: updated, buildings: current });
  });

  // Requires Google login or Admin: Delete a custom building (Creator or Admin/Walikota only)
  app.delete('/api/osm/custom-buildings/:id', requireGoogleOrAdmin, (req, res) => {
    const id = String(req.params.id ?? '').trim().slice(0, 64);
    if (!id || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
      res.status(400).json({ error: 'ID bangunan tidak valid.' });
      return;
    }
    const { code, data } = readRoomData(req.query.room);
    const token = extractBearerToken(req);
    const isAdmin = isTokenValid(token);
    const authProfile = !isAdmin ? getAuthenticatedUserProfile(token) : null;
    const verifiedUserId = authProfile?.user?.id ? `g:${authProfile.user.id}` : '';
    const clientId = extractActorId(req);
    const target = data.buildings.find((b) => b.id === id);
    if (!target) {
      res.status(404).json({ error: 'Bangunan tidak ditemukan.' });
      return;
    }
    if (!canDeleteCustomBuildingServer(target, { isAdmin, verifiedUserId, clientId })) {
      res.status(403).json({
        error: target.createdByName
          ? `Hanya pembuat (${target.createdByName}) atau Pak Wali (Admin) yang dapat menghancurkan bangunan ini.`
          : 'Hanya pembuat bangunan ini atau Pak Wali (Admin) yang dapat menghancurkannya.',
      });
      return;
    }
    const nextBuildings = data.buildings.filter((b) => b.id !== id);
    writeRoomData(code, { ...data, buildings: nextBuildings, updatedAt: Date.now() });
    broadcastRoom(code, { type: 'building:deleted', room: code, id });
    res.json({ ok: true, room: code, buildings: nextBuildings });
  });

  // Requires Google login or Admin: Reset custom world back to clean empty land for a room (Founder or Admin)
  app.post('/api/osm/reset-world', requireGoogleOrAdmin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { code, data } = readRoomData(body.room ?? req.query.room);
    const isAdmin = isTokenValid(extractBearerToken(req));
    if (!canManageRoomServer(data, extractActorId(req), isAdmin)) {
      res.status(403).json({ error: 'Hanya Pendiri wilayah atau Pak Wali yang bisa mengosongkan wilayah.' });
      return;
    }
    writeRoomData(code, { ...data, roads: [], buildings: [], updatedAt: Date.now() });
    broadcastRoom(code, { type: 'world:reset', room: code });
    res.json({ ok: true, room: code, roads: [], buildings: [] });
  });

  // Public: Read public facility upgrade levels for a room
  app.get('/api/osm/facility-levels', (req, res) => {
    const { code, data } = readRoomData(req.query.room);
    res.json({
      room: code,
      facilityLevels: sanitizeFacilityLevels(data.facilityLevels),
    });
  });

  // Requires Google login or Admin: Update public facility upgrade levels for a room and broadcast live
  app.put('/api/osm/facility-levels', requireGoogleOrAdmin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { code, data } = readRoomData(body.room ?? req.query.room);
    const nextLevels = sanitizeFacilityLevels(body.facilityLevels ?? body);
    writeRoomData(code, { ...data, facilityLevels: nextLevels, updatedAt: Date.now() });
    broadcastRoom(code, { type: 'facilities:updated', room: code, facilityLevels: nextLevels });
    res.json({ ok: true, room: code, facilityLevels: nextLevels });
  });

  // Public: Read base/OSM road width overrides for a room
  app.get('/api/osm/road-widths', (req, res) => {
    const { code, data } = readRoomData(req.query.room);
    res.json({
      room: code,
      roadWidths: sanitizeRoadWidths(data.roadWidths),
    });
  });

  // Requires Google login or Admin: Update base/OSM road width overrides for a room and broadcast live
  app.put('/api/osm/road-widths', requireGoogleOrAdmin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { code, data } = readRoomData(body.room ?? req.query.room);
    const nextWidths = sanitizeRoadWidths(data.roadWidths);
    if (typeof body.roadId === 'string') {
      const roadId = body.roadId.trim();
      if (!/^[a-zA-Z0-9_-]{1,80}$/.test(roadId)) {
        res.status(400).json({ error: 'ID jalan tidak valid.' });
        return;
      }
      if (body.width === null || body.width === undefined) {
        delete nextWidths[roadId];
      } else {
        const rawW = Number(body.width);
        if (!Number.isFinite(rawW)) {
          res.status(400).json({ error: 'Lebar jalur tidak valid.' });
          return;
        }
        nextWidths[roadId] = Math.round(Math.min(14, Math.max(0.8, rawW)) * 10) / 10;
      }
    } else if (body.roadWidths && typeof body.roadWidths === 'object' && !Array.isArray(body.roadWidths)) {
      const merged = sanitizeRoadWidths({ ...nextWidths, ...(body.roadWidths as Record<string, unknown>) });
      for (const k of Object.keys(nextWidths)) delete nextWidths[k];
      Object.assign(nextWidths, merged);
    } else {
      res.status(400).json({ error: 'Data lebar jalan tidak valid.' });
      return;
    }
    const cleanWidths = sanitizeRoadWidths(nextWidths);
    writeRoomData(code, { ...data, roadWidths: cleanWidths, updatedAt: Date.now() });
    broadcastRoom(code, { type: 'road-widths:updated', room: code, roadWidths: cleanWidths });
    res.json({ ok: true, room: code, roadWidths: cleanWidths });
  });

  // Admin sees all building proposals; regular citizens see only their own
  app.get('/api/osm/proposals', (req, res) => {
    const isAdmin = isTokenValid(extractBearerToken(req));
    const all = sortProposals(readProposals());
    let visible: StoredProposal[];
    if (isAdmin) {
      visible = all.slice(0, 100);
    } else {
      const actorId =
        sanitizeActorIdServer(req.headers['x-client-id']) ||
        sanitizeActorIdServer(req.query.actorId);
      visible = actorId
        ? all.filter((p) => p.submittedById && p.submittedById === actorId).slice(0, 100)
        : [];
    }
    res.json({
      proposals: visible,
      pendingCount: visible.filter((p) => p.status === 'pending').length,
    });
  });

  // Requires Google login or Admin: Submit a building change or demolish proposal for Admin approval
  app.post('/api/osm/proposals', requireGoogleOrAdmin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const isAdmin = isTokenValid(extractBearerToken(req));
    const actorId =
      sanitizeActorIdServer(req.headers['x-client-id']) ||
      sanitizeActorIdServer(body.submittedById);
    const buildingId = String(body.buildingId ?? '').trim().slice(0, 64);
    const actionType = body.actionType === 'demolish' ? 'demolish' : 'modify';
    const roomCode = sanitizeRoomCode(body.roomCode ?? body.room);
    const currentKindRaw = String(body.currentKind ?? '').trim();
    const currentKind = ALLOWED_KINDS.has(currentKindRaw) ? currentKindRaw : 'house';
    const proposedLabel = String(body.proposedLabel ?? '').trim().slice(0, 48);
    const proposedKindRaw = String(body.proposedKind ?? (actionType === 'demolish' ? currentKind : '')).trim();
    const proposedKind = ALLOWED_KINDS.has(proposedKindRaw) ? proposedKindRaw : '';
    const reason = String(body.reason ?? '').trim().slice(0, 200);
    const submittedBy = String(body.submittedBy ?? '').trim().slice(0, 40) || 'Warga Dinoyo';

    if (!buildingId || !/^[a-zA-Z0-9_-]+$/.test(buildingId)) {
      res.status(400).json({ error: 'ID bangunan tidak valid.' });
      return;
    }
    if (!ALLOWED_KINDS.has(proposedKind)) {
      res.status(400).json({ error: 'Jenis bangunan tidak valid.' });
      return;
    }
    if (actionType === 'demolish') {
      if (reason.length < 3) {
        res.status(400).json({ error: 'Tulis alasan penghancuran bangunan minimal 3 karakter.' });
        return;
      }
    } else if (!proposedLabel && proposedKind === 'house') {
      res.status(400).json({ error: 'Isi nama/label baru atau pilih jenis bangunan khusus.' });
      return;
    }

    const overrides = readOverrides();
    const existingOv = overrides[buildingId];
    const proposals = readProposals();

    const currentLabel =
      existingOv?.label ??
      (typeof body.currentLabel === 'string' ? body.currentLabel.trim().slice(0, 48) : undefined);

    const newProposal: StoredProposal = {
      id: `prop_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      buildingId,
      actionType,
      ...(actionType === 'demolish' ? { roomCode } : {}),
      currentLabel: currentLabel || undefined,
      currentKind: existingOv?.kind ?? currentKind,
      proposedLabel:
        actionType === 'demolish' ? proposedLabel || currentLabel || 'Bangunan' : proposedLabel,
      proposedKind,
      reason: reason || undefined,
      submittedBy,
      ...(actorId ? { submittedById: actorId } : {}),
      status: 'pending',
      createdAt: Date.now(),
    };

    const next = sortProposals([newProposal, ...proposals]);
    writeProposals(next);
    const visible = isAdmin
      ? next.slice(0, 100)
      : actorId
        ? next.filter((p) => p.submittedById && p.submittedById === actorId).slice(0, 100)
        : [newProposal];
    res.status(201).json({
      ok: true,
      proposal: newProposal,
      proposals: visible,
      pendingCount: visible.filter((p) => p.status === 'pending').length,
    });
  });

  // Admin status (public safe metadata only)
  app.get('/api/admin/status', (req, res) => {
    const source = getAdminAuthSource();
    const token = extractBearerToken(req);
    res.json({
      configured: source !== 'unclaimed',
      source,
      authenticated: isTokenValid(token),
    });
  });

  // First-run atomic admin claim (ONLY when env ADMIN_PASSCODE is unset and no hash exists yet)
  app.post('/api/admin/claim', (req, res) => {
    if (getAdminAuthSource() !== 'unclaimed') {
      res.status(403).json({ error: 'Password Admin sudah dikonfigurasi. Silakan masuk.' });
      return;
    }
    const password = String(req.body?.password ?? '');
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password Admin minimal 6 karakter.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasscode(password, salt).toString('hex');
    const record: StoredAdminAuth = { salt, hash, createdAt: Date.now() };
    try {
      ensureDataDir();
      const fd = fs.openSync(ADMIN_AUTH_FILE, 'wx');
      fs.writeFileSync(fd, JSON.stringify(record, null, 2), 'utf-8');
      fs.closeSync(fd);
    } catch {
      res.status(409).json({ error: 'Admin sudah diklaim lebih dulu.' });
      return;
    }
    const token = issueAdminToken();
    res.status(201).json({ ok: true, token, source: 'claimed' });
  });

  // Admin login
  app.post('/api/admin/login', (req, res) => {
    const source = getAdminAuthSource();
    if (source === 'unclaimed') {
      res.status(400).json({ error: 'Belum ada password Admin. Buat password pertama dulu.' });
      return;
    }
    const password = String(req.body?.password ?? '');
    if (!verifyAdminPasscode(password)) {
      res.status(401).json({ error: 'Password Admin salah.' });
      return;
    }
    const token = issueAdminToken();
    res.json({ ok: true, token, source });
  });

  // Admin logout
  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) adminSessions.delete(token);
    res.json({ ok: true });
  });

  // Google Sign-In & Cloud Profile endpoints (parity with Cloudflare GlobalStateDO)
  app.get('/api/auth/config', (_req, res) => {
    const clientId = getGoogleClientId();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      configured: clientId.length > 0,
      clientId: clientId.length > 0 ? clientId : null,
    });
  });

  app.post('/api/auth/google', async (req, res) => {
    const clientId = getGoogleClientId();
    if (!clientId) {
      res.status(503).json({ error: 'Login Google belum diaktifkan. Atur GOOGLE_CLIENT_ID di server.' });
      return;
    }
    const credential = typeof req.body?.credential === 'string' ? req.body.credential : '';
    const identity = await verifyGoogleIdToken(credential, clientId);
    if (!identity) {
      res.status(401).json({ error: 'Token Google tidak valid atau sudah kedaluwarsa.' });
      return;
    }
    const profiles = readUserProfiles();
    const existing = profiles[identity.sub];
    const now = Date.now();
    profiles[identity.sub] = {
      id: identity.sub,
      email: identity.email,
      name: identity.name,
      picture: identity.picture,
      progress: existing?.progress ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    writeUserProfiles(profiles);
    const token = issueUserToken(identity.sub);
    res.json({
      ok: true,
      token,
      user: {
        id: identity.sub,
        email: identity.email,
        name: identity.name,
        picture: identity.picture,
      },
      progress: sanitizeSavedProgress(profiles[identity.sub].progress),
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const loaded = getAuthenticatedUserProfile(extractBearerToken(req));
    if (!loaded) {
      res.status(401).json({ error: 'Sesi tidak valid. Silakan masuk ulang dengan Google.' });
      return;
    }
    res.json({ ok: true, user: loaded.user, progress: loaded.progress });
  });

  app.put('/api/auth/profile', (req, res) => {
    const loaded = getAuthenticatedUserProfile(extractBearerToken(req));
    if (!loaded) {
      res.status(401).json({ error: 'Sesi tidak valid. Silakan masuk ulang dengan Google.' });
      return;
    }
    const cleanProgress = sanitizeSavedProgress(req.body?.progress ?? req.body);
    if (!cleanProgress) {
      res.status(400).json({ error: 'Data progres tidak valid.' });
      return;
    }
    const profiles = readUserProfiles();
    const existing = profiles[loaded.user.id];
    if (!existing) {
      res.status(404).json({ error: 'Profil tidak ditemukan.' });
      return;
    }
    profiles[loaded.user.id] = {
      ...existing,
      progress: cleanProgress,
      updatedAt: Date.now(),
    };
    writeUserProfiles(profiles);
    res.json({ ok: true, user: loaded.user, progress: cleanProgress });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) userSessions.delete(token);
    res.json({ ok: true });
  });

  // Admin-only: Approve or reject a citizen proposal
  app.post('/api/osm/proposals/:id/review', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '').trim();
    const action = String(req.body?.action ?? '');
    const adminNote = String(req.body?.adminNote ?? '').trim().slice(0, 140);

    if (action !== 'approve' && action !== 'reject') {
      res.status(400).json({ error: 'Aksi harus "approve" atau "reject".' });
      return;
    }

    const proposals = readProposals();
    const idx = proposals.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Usulan tidak ditemukan.' });
      return;
    }

    const target = proposals[idx];
    if (target.status !== 'pending') {
      res.status(409).json({ error: 'Usulan ini sudah ditinjau sebelumnya.' });
      return;
    }

    const updated: StoredProposal = {
      ...target,
      status: action === 'approve' ? 'approved' : 'rejected',
      adminNote: adminNote || undefined,
      reviewedAt: Date.now(),
    };
    proposals[idx] = updated;

    const overrides = readOverrides();
    if (action === 'approve') {
      if (target.actionType === 'demolish') {
        if (target.buildingId.startsWith('cb_')) {
          const roomCode = sanitizeRoomCode(target.roomCode);
          const roomState = readRoomData(roomCode);
          const nextBuildings = roomState.data.buildings.filter((b) => b.id !== target.buildingId);
          writeRoomData(roomCode, {
            ...roomState.data,
            buildings: nextBuildings,
            updatedAt: Date.now(),
          });
          broadcastRoom(roomCode, {
            type: 'building:deleted',
            room: roomCode,
            id: target.buildingId,
          });
        } else {
          overrides[target.buildingId] = {
            buildingId: target.buildingId,
            label: target.currentLabel ?? target.proposedLabel ?? '',
            kind: target.currentKind ?? target.proposedKind ?? 'house',
            demolished: true,
          };
          writeOverrides(overrides);
        }
      } else {
        overrides[target.buildingId] = {
          buildingId: target.buildingId,
          label: target.proposedLabel,
          kind: target.proposedKind,
        };
        writeOverrides(overrides);
      }
    }

    const sorted = sortProposals(proposals);
    writeProposals(sorted);

    res.json({
      ok: true,
      proposal: updated,
      overrides,
      proposals: sorted.slice(0, 100),
      pendingCount: sorted.filter((p) => p.status === 'pending').length,
    });
  });

  const server = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server, path: '/__vite_hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('error', (err) => {
    console.error('[WS] Server error:', err.message);
  });
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[HTTP] Port ${PORT} sudah dipakai oleh proses lain.`);
      process.exit(1);
    }
    console.error('[HTTP] Server error:', err.message);
  });

  type LiveInvite = {
    inviteId: string;
    game: 'karambol' | 'catur';
    fromId: string;
    fromName: string;
    toId: string;
    room: string;
    createdAt: number;
  };
  type LiveMatch = {
    matchId: string;
    game: 'karambol' | 'catur';
    room: string;
    players: [{ id: string; name: string }, { id: string; name: string }];
    startedAt: number;
  };
  const liveInvites = new Map<string, LiveInvite>();
  const liveMatches = new Map<string, LiveMatch>();

  const sendToClient = (room: string, clientId: string, payload: unknown) => {
    const rs = liveRooms.get(room);
    const target = rs?.clients.get(clientId);
    if (target && target.ws.readyState === WebSocket.OPEN) {
      try {
        target.ws.send(JSON.stringify(payload));
      } catch {
        // ignore send errors
      }
    }
  };

  wss.on('connection', (ws) => {
    let activeRoom: string | null = null;
    let activeClientId: string | null = null;

    const leaveCurrentRoom = () => {
      if (!activeRoom || !activeClientId) return;
      const prevRoom = activeRoom;
      const prevId = activeClientId;
      for (const [mid, m] of liveMatches.entries()) {
        if (m.room === prevRoom && (m.players[0].id === prevId || m.players[1].id === prevId)) {
          const other = m.players[0].id === prevId ? m.players[1] : m.players[0];
          sendToClient(prevRoom, other.id, {
            type: 'game:ended',
            room: prevRoom,
            matchId: mid,
            reason: 'opponent_left',
          });
          liveMatches.delete(mid);
        }
      }
      for (const [iid, inv] of liveInvites.entries()) {
        if (inv.room === prevRoom && (inv.fromId === prevId || inv.toId === prevId)) {
          liveInvites.delete(iid);
        }
      }
      const state = liveRooms.get(activeRoom);
      if (state) {
        state.clients.delete(activeClientId);
        broadcastRoom(activeRoom, {
          type: 'peer:left',
          room: activeRoom,
          clientId: activeClientId,
        });
        if (state.clients.size === 0 && state.chat.length === 0) {
          liveRooms.delete(activeRoom);
        }
      }
      activeRoom = null;
      activeClientId = null;
    };

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = String(msg.type ?? '');

      if (type === 'join') {
        const nextRoom = sanitizeRoomCode(msg.room);
        const clientIdRaw = String(msg.clientId ?? '').trim().slice(0, 64);
        const clientId = /^[a-zA-Z0-9_-]{3,64}$/.test(clientIdRaw)
          ? clientIdRaw
          : `p_${crypto.randomBytes(6).toString('hex')}`;
        const name = sanitizeName(msg.name);
        const role = sanitizeRole(msg.role);
        const x = Number.isFinite(Number(msg.x)) ? Math.max(-260, Math.min(260, Number(msg.x))) : 0;
        const z = Number.isFinite(Number(msg.z)) ? Math.max(-260, Math.min(260, Number(msg.z))) : 4.5;
        const yaw = Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : Math.PI;

        if (activeRoom !== nextRoom || activeClientId !== clientId) {
          leaveCurrentRoom();
        }

        activeRoom = nextRoom;
        activeClientId = clientId;

        const appearance = sanitizeAppearance(msg.appearance);
        const roomState = getLiveRoom(nextRoom);
        const peer: PeerPlayer = {
          id: clientId,
          name,
          role,
          ...(appearance ? { appearance } : {}),
          x: Math.round(x * 100) / 100,
          z: Math.round(z * 100) / 100,
          yaw: Math.round(yaw * 1000) / 1000,
          moving: false,
          updatedAt: Date.now(),
        };
        roomState.clients.set(clientId, { ws, peer });

        const { data } = readRoomData(nextRoom);
        const peers = Array.from(roomState.clients.values())
          .map((e) => e.peer)
          .filter((p) => p.id !== clientId);

        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'init',
              room: nextRoom,
              clientId,
              peers,
              chat: roomState.chat,
              center: data.center,
              boundary: data.boundary ?? null,
              createdBy: data.createdBy ?? null,
              createdById: data.createdById ?? null,
              founderEarnings: data.founderEarnings ?? 0,
              localAnnouncement: data.localAnnouncement ?? null,
              roads: data.roads,
              buildings: data.buildings,
              facilityLevels: sanitizeFacilityLevels(data.facilityLevels),
              roadWidths: sanitizeRoadWidths(data.roadWidths),
            })
          );
        }

        broadcastRoom(nextRoom, { type: 'peer:joined', room: nextRoom, peer }, clientId);
        return;
      }

      if (!activeRoom || !activeClientId) return;
      const roomState = liveRooms.get(activeRoom);
      if (!roomState) return;
      const self = roomState.clients.get(activeClientId);
      if (!self) return;

      if (type === 'move') {
        const rawX = Number(msg.x);
        const rawZ = Number(msg.z);
        const rawYaw = Number(msg.yaw);
        if (!Number.isFinite(rawX) || !Number.isFinite(rawZ) || !Number.isFinite(rawYaw)) return;
        self.peer.x = Math.round(Math.max(-260, Math.min(260, rawX)) * 100) / 100;
        self.peer.z = Math.round(Math.max(-260, Math.min(260, rawZ)) * 100) / 100;
        self.peer.yaw = Math.round(rawYaw * 1000) / 1000;
        self.peer.moving = Boolean(msg.moving);
        if (msg.role !== undefined) self.peer.role = sanitizeRole(msg.role);
        if (msg.name !== undefined) self.peer.name = sanitizeName(msg.name, self.peer.name);
        if (msg.appearance !== undefined) {
          const parsedApp = sanitizeAppearance(msg.appearance);
          if (parsedApp) self.peer.appearance = parsedApp;
        }
        self.peer.updatedAt = Date.now();

        broadcastRoom(
          activeRoom,
          { type: 'peer:moved', room: activeRoom, peer: self.peer },
          activeClientId
        );
        return;
      }

      if (type === 'chat') {
        const text = String(msg.text ?? '').trim().slice(0, 180);
        if (!text) return;
        const chatMsg: ChatMessage = {
          id: `cm_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          room: activeRoom,
          senderId: self.peer.id,
          senderName: self.peer.name,
          senderRole: self.peer.role,
          text,
          createdAt: Date.now(),
        };
        roomState.chat.push(chatMsg);
        if (roomState.chat.length > 50) {
          roomState.chat.splice(0, roomState.chat.length - 50);
        }
        broadcastRoom(activeRoom, { type: 'chat:new', room: activeRoom, message: chatMsg });
        return;
      }

      if (type === 'game:invite') {
        const game = msg.game === 'karambol' || msg.game === 'catur' ? msg.game : null;
        const toId = String(msg.toId ?? '').trim();
        if (!game || !toId || toId === activeClientId || !roomState.clients.has(toId)) return;
        const invite: LiveInvite = {
          inviteId: `gi_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          game,
          fromId: self.peer.id,
          fromName: self.peer.name,
          toId,
          room: activeRoom,
          createdAt: Date.now(),
        };
        liveInvites.set(invite.inviteId, invite);
        sendToClient(activeRoom, toId, {
          type: 'game:invited',
          room: activeRoom,
          invite: {
            inviteId: invite.inviteId,
            game: invite.game,
            fromId: invite.fromId,
            fromName: invite.fromName,
            toId: invite.toId,
            createdAt: invite.createdAt,
          },
        });
        return;
      }

      if (type === 'game:decline') {
        const inviteId = String(msg.inviteId ?? '').trim();
        const inv = liveInvites.get(inviteId);
        if (!inv || inv.room !== activeRoom || inv.toId !== activeClientId) return;
        liveInvites.delete(inviteId);
        sendToClient(activeRoom, inv.fromId, {
          type: 'game:declined',
          room: activeRoom,
          inviteId,
          byName: self.peer.name,
        });
        return;
      }

      if (type === 'game:accept') {
        const inviteId = String(msg.inviteId ?? '').trim();
        const inv = liveInvites.get(inviteId);
        if (!inv || inv.room !== activeRoom || inv.toId !== activeClientId) return;
        liveInvites.delete(inviteId);
        const inviter = roomState.clients.get(inv.fromId);
        if (!inviter) return;
        const match: LiveMatch = {
          matchId: `gm_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          game: inv.game,
          room: activeRoom,
          players: [
            { id: inviter.peer.id, name: inviter.peer.name },
            { id: self.peer.id, name: self.peer.name },
          ],
          startedAt: Date.now(),
        };
        liveMatches.set(match.matchId, match);
        const payload = {
          type: 'game:started',
          room: activeRoom,
          match: {
            matchId: match.matchId,
            game: match.game,
            players: match.players,
            startedAt: match.startedAt,
          },
        };
        sendToClient(activeRoom, match.players[0].id, payload);
        sendToClient(activeRoom, match.players[1].id, payload);
        return;
      }

      if (type === 'game:action') {
        const matchId = String(msg.matchId ?? '').trim();
        const match = liveMatches.get(matchId);
        if (!match || match.room !== activeRoom) return;
        if (match.players[0].id !== activeClientId && match.players[1].id !== activeClientId) return;
        const action =
          msg.action && typeof msg.action === 'object' ? (msg.action as Record<string, unknown>) : null;
        if (!action) return;
        const serializedLen = JSON.stringify(action).length;
        if (serializedLen > 12000) return;
        const other = match.players[0].id === activeClientId ? match.players[1] : match.players[0];
        sendToClient(activeRoom, other.id, {
          type: 'game:action',
          room: activeRoom,
          matchId,
          fromId: activeClientId,
          action,
        });
        return;
      }

      if (type === 'game:leave') {
        const matchId = String(msg.matchId ?? '').trim();
        const match = liveMatches.get(matchId);
        if (!match || match.room !== activeRoom) return;
        if (match.players[0].id !== activeClientId && match.players[1].id !== activeClientId) return;
        const other = match.players[0].id === activeClientId ? match.players[1] : match.players[0];
        liveMatches.delete(matchId);
        sendToClient(activeRoom, other.id, {
          type: 'game:ended',
          room: activeRoom,
          matchId,
          reason: 'opponent_left',
          byName: self.peer.name,
        });
      }
    });

    ws.on('close', leaveCurrentRoom);
    ws.on('error', leaveCurrentRoom);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

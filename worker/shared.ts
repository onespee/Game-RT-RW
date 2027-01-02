export interface Env {
  ASSETS: { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> };
  ROOM: DurableObjectNamespaceLike;
  GLOBAL: DurableObjectNamespaceLike;
  ADMIN_PASSCODE?: string;
  GOOGLE_CLIENT_ID?: string;
}

export interface DurableObjectIdLike {
  toString(): string;
}

export interface DurableObjectStubLike {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface DurableObjectNamespaceLike {
  idFromName(name: string): DurableObjectIdLike;
  get(id: DurableObjectIdLike): DurableObjectStubLike;
}

export interface SqlCursorLike<T = Record<string, unknown>> {
  toArray(): T[];
}

export interface SqlStorageLike {
  exec<T = Record<string, unknown>>(query: string, ...bindings: unknown[]): SqlCursorLike<T>;
}

export interface DurableObjectWebSocketLike extends WebSocket {
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}

export interface DurableObjectStateLike {
  storage: {
    sql: SqlStorageLike;
  };
  acceptWebSocket(ws: WebSocket, tags?: string[]): void;
  getWebSockets(tag?: string): DurableObjectWebSocketLike[];
}

export interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

export const DEFAULT_DINOYO_CENTER = { lat: -7.93765, lon: 112.60615 };
export const BBOX_HALF_LAT = 0.002;
export const BBOX_HALF_LON = 0.002;
export const DEFAULT_ROOM_CODE = 'DINOYO-RT01';

export const ALLOWED_KINDS = new Set([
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

export const ALLOWED_ROAD_KINDS = new Set([
  'jalan_raya',
  'gang_sedang',
  'gang_kecil',
  'trotoar',
  'sungai',
  'saluran_air',
]);

export const ALLOWED_ROLES = new Set([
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

export type StoredOverride = {
  buildingId: string;
  label: string;
  kind: string;
  style?: string;
  color?: string;
  demolished?: boolean;
};

export type StoredProposal = {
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

export type StoredCustomRoad = {
  id: string;
  name: string;
  kind?: string;
  width: number;
  style?: string;
  color?: string;
  points: Array<{ lat: number; lon: number }>;
  createdAt: number;
};

export type StoredCustomBuilding = {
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

export function canDeleteCustomBuilding(
  building: Pick<StoredCustomBuilding, 'createdById'>,
  opts: { isAdmin: boolean; verifiedUserId?: string | null; clientId?: string | null }
): boolean {
  if (opts.isAdmin) return true;
  const ownerId = typeof building.createdById === 'string' ? building.createdById.trim() : '';
  if (!ownerId || ownerId === 'admin') return false;
  if (ownerId.startsWith('g:')) {
    return Boolean(opts.verifiedUserId && ownerId === opts.verifiedUserId);
  }
  return Boolean(opts.clientId && ownerId === opts.clientId);
}

export type FacilityLevels = {
  musala: number;
  poskamling: number;
  jalan: number;
  penerangan: number;
  gapura: number;
};

export const DEFAULT_FACILITY_LEVELS: FacilityLevels = {
  musala: 1,
  poskamling: 1,
  jalan: 1,
  penerangan: 1,
  gapura: 1,
};

export type TerritoryPoint = {
  lat: number;
  lon: number;
};

export type RoomLocalAnnouncement = {
  id: string;
  text: string;
  senderName: string;
  createdAt: number;
};

export type RoomData = {
  displayName?: string;
  createdBy?: string;
  createdById?: string;
  center: { lat: number; lon: number };
  boundary?: TerritoryPoint[];
  roads: StoredCustomRoad[];
  buildings: StoredCustomBuilding[];
  facilityLevels: FacilityLevels;
  roadWidths?: Record<string, number>;
  founderEarnings?: number;
  localAnnouncement?: RoomLocalAnnouncement;
  updatedAt: number;
};

export type StoredRoomDeleteRequest = {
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

export type AnnouncementPriority = 'info' | 'penting' | 'darurat';

export type StoredAnnouncement = {
  id: string;
  title: string;
  body: string;
  priority: AnnouncementPriority;
  createdAt: number;
  createdBy: string;
};

export function sanitizeAnnouncementPriority(raw: unknown): AnnouncementPriority {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v === 'darurat') return 'darurat';
  if (v === 'penting') return 'penting';
  return 'info';
}

export type StoredAppearance = {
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

export type PeerPlayer = {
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

export type ChatMessage = {
  id: string;
  room: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  text: string;
  createdAt: number;
};

export function sanitizeFacilityLevels(raw: unknown): FacilityLevels {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<
    Record<keyof FacilityLevels, unknown>
  >;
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

export function sanitizeRoadWidths(raw: unknown): Record<string, number> {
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

export function sanitizeBoundary(raw: unknown): TerritoryPoint[] | undefined {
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

export function isPointInsideBoundary(pt: TerritoryPoint, boundary?: TerritoryPoint[]): boolean {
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

export function arePointsInsideBoundary(
  points: TerritoryPoint[],
  boundary?: TerritoryPoint[]
): boolean {
  if (!boundary || boundary.length < 3) return true;
  return points.every((pt) => isPointInsideBoundary(pt, boundary));
}

export const EXPANDED_AREA_UNLOCK_BUILDINGS = 5;
export const STARTER_MAX_AREA_M2 = 50000;
export const EXPANDED_MAX_AREA_M2 = 160000;

export function computeBoundaryAreaM2(boundary?: TerritoryPoint[]): number {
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

export function getMaxAreaForBuildings(buildingCount: number): number {
  return buildingCount >= EXPANDED_AREA_UNLOCK_BUILDINGS
    ? EXPANDED_MAX_AREA_M2
    : STARTER_MAX_AREA_M2;
}

export function sanitizeActorId(raw: unknown): string {
  const s = String(raw ?? '').trim();
  return /^[a-zA-Z0-9_-]{4,64}$/.test(s) ? s : '';
}

export function canManageRoom(
  data: Pick<RoomData, 'createdById'>,
  actorId: string,
  isAdmin: boolean
): boolean {
  if (isAdmin) return true;
  if (!data.createdById) return true;
  return Boolean(actorId) && actorId === data.createdById;
}

const BUILDING_REWARD_MAP: Record<string, number> = {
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

const ROAD_REWARD_MAP: Record<string, number> = {
  jalan_raya: 25000,
  gang_sedang: 15000,
  gang_kecil: 12000,
  trotoar: 12000,
  sungai: 20000,
  saluran_air: 14000,
};

export function getBuildingCommission(kind: string): number {
  const base = BUILDING_REWARD_MAP[kind] ?? 15000;
  return Math.max(500, Math.round((base * 0.1) / 100) * 100);
}

export function getRoadCommission(kind: string): number {
  const base = ROAD_REWARD_MAP[kind] ?? 15000;
  return Math.max(500, Math.round((base * 0.1) / 100) * 100);
}

export function sanitizeRoomCode(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9_-]/g, '');
  if (cleaned.length < 3 || cleaned.length > 24) return DEFAULT_ROOM_CODE;
  return cleaned;
}

export function sanitizeRoomCodeStrict(raw: unknown): string | null {
  const cleaned = String(raw ?? '')
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9_-]/g, '');
  if (cleaned.length < 3 || cleaned.length > 24) return null;
  return cleaned;
}

export function sanitizeRoomDisplayName(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 48);
}

export function makeRoomCodeFromName(name: string): string {
  const slug = name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 14);
  const suffix = randomHex(3).toUpperCase();
  const base = slug.length >= 3 ? slug : 'LOKASI';
  return `${base}-${suffix}`.slice(0, 24);
}

export function sanitizeRole(raw: unknown): string {
  const role = String(raw ?? 'bapak').trim();
  return ALLOWED_ROLES.has(role) ? role : 'bapak';
}

export function sanitizeName(raw: unknown, fallback = 'Warga Dinoyo'): string {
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

export function sanitizeAppearance(raw: unknown): StoredAppearance | undefined {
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

export function sanitizeBillboardImageUrl(raw: unknown): string | undefined {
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

export function sanitizeBridgeStyle(raw: unknown): string | undefined {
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

export function sanitizeRoadStyle(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return ALLOWED_ROAD_STYLES.has(trimmed) ? trimmed : undefined;
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeHexColor(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().toLowerCase();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : undefined;
}

export function detectImageExtension(
  buf: Uint8Array
): { ext: 'png' | 'jpg' | 'webp'; mime: string } | null {
  if (buf.length < 12) return null;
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
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  const riff = String.fromCharCode(buf[0], buf[1], buf[2], buf[3]);
  const webp = String.fromCharCode(buf[8], buf[9], buf[10], buf[11]);
  if (riff === 'RIFF' && webp === 'WEBP') {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

export const AD_KINDS = [
  'billboard',
  'videotron',
  'spanduk',
  'umbul_umbul',
  'tembok',
  'pohon_tiang',
  'kendaraan',
] as const;

export type AdPlacementKind = (typeof AD_KINDS)[number];

export const AD_STYLES = [
  'billboard',
  'led',
  'kain',
  'mural',
  'kertas',
  'stiker_mobil',
] as const;

export type AdStyleMode = (typeof AD_STYLES)[number];

export const AD_MEDIA_TYPES = ['image', 'video', 'slideshow', 'promo'] as const;
export type AdMediaType = (typeof AD_MEDIA_TYPES)[number];

export interface StoredAdSlot {
  id: string;
  roomCode: string;
  title: string;
  description?: string;
  linkUrl?: string;
  kind: AdPlacementKind;
  style: AdStyleMode;
  mediaType: AdMediaType;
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
}

const VIDEO_UPLOAD_URL_RE = /^\/api\/uploads\/video\/([a-f0-9-]{36}\.(?:mp4|webm))$/;

export function sanitizeAdVideoUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (VIDEO_UPLOAD_URL_RE.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    const host = parsed.hostname.toLowerCase();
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
    if (!/\.(mp4|webm)(\?.*)?$/i.test(parsed.pathname + parsed.search)) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function sanitizeSafeHttpsLink(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    return parsed.toString().slice(0, 300);
  } catch {
    return undefined;
  }
}

export function detectVideoExtension(
  buf: Uint8Array
): { ext: 'mp4' | 'webm'; mime: string } | null {
  if (buf.length < 12) return null;
  // MP4 / ISO BMFF: bytes 4..7 === 'ftyp'
  const ftyp = String.fromCharCode(buf[4], buf[5], buf[6], buf[7]);
  if (ftyp === 'ftyp') {
    return { ext: 'mp4', mime: 'video/mp4' };
  }
  // WebM / EBML: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { ext: 'webm', mime: 'video/webm' };
  }
  return null;
}

export function sanitizeAdKind(raw: unknown): AdPlacementKind {
  return AD_KINDS.includes(raw as AdPlacementKind) ? (raw as AdPlacementKind) : 'billboard';
}

export function sanitizeAdStyle(raw: unknown, kind: AdPlacementKind): AdStyleMode {
  if (AD_STYLES.includes(raw as AdStyleMode)) return raw as AdStyleMode;
  switch (kind) {
    case 'videotron':
      return 'led';
    case 'spanduk':
    case 'umbul_umbul':
      return 'kain';
    case 'tembok':
      return 'mural';
    case 'pohon_tiang':
      return 'kertas';
    case 'kendaraan':
      return 'stiker_mobil';
    default:
      return 'billboard';
  }
}

export function sanitizeAdMediaType(raw: unknown): AdMediaType {
  return AD_MEDIA_TYPES.includes(raw as AdMediaType) ? (raw as AdMediaType) : 'image';
}

export function sanitizeFiniteNumber(
  raw: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sortProposals(list: StoredProposal[]): StoredProposal[] {
  const rank = { pending: 0, approved: 1, rejected: 2 };
  return [...list].sort((a, b) => {
    const r = rank[a.status] - rank[b.status];
    if (r !== 0) return r;
    return b.createdAt - a.createdAt;
  });
}

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      ...(extraHeaders ?? {}),
    },
  });
}

export function jsonError(error: string, status = 400): Response {
  return jsonResponse({ error }, status);
}

export async function readJsonBody(
  request: Request,
  maxBytes = 256 * 1024
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; response: Response }> {
  const lenHeader = request.headers.get('content-length');
  if (lenHeader) {
    const len = Number(lenHeader);
    if (Number.isFinite(len) && len > maxBytes) {
      return { ok: false, response: jsonError('Payload terlalu besar.', 413) };
    }
  }
  let text: string;
  try {
    text = await request.text();
  } catch {
    return { ok: false, response: jsonError('Body request tidak bisa dibaca.', 400) };
  }
  if (text.length > maxBytes) {
    return { ok: false, response: jsonError('Payload terlalu besar.', 413) };
  }
  if (!text.trim()) {
    return { ok: true, data: {} };
  }
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, response: jsonError('Format JSON tidak valid.', 400) };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, response: jsonError('Format JSON tidak valid.', 400) };
  }
}

export function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get('Authorization');
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const tok = auth.slice(7).trim();
  return tok.length > 0 ? tok : null;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(new ArrayBuffer(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

export function randomHex(byteCount: number): string {
  const buf = new Uint8Array(byteCount);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function timingSafeEqualStr(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [ah, bh] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  return constantTimeEqualBytes(new Uint8Array(ah), new Uint8Array(bh));
}

export async function hashPasscodePbkdf2(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    key,
    256
  );
  return bytesToHex(new Uint8Array(derived));
}

export type StoredAuthUser = {
  id: string;
  email: string;
  name: string;
  picture: string | null;
};

export type StoredSavedProgress = {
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

export function sanitizeGooglePictureUrl(raw: unknown): string | null {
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

export function sanitizeSavedProgress(raw: unknown): StoredSavedProgress | null {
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

type GoogleJwk = JsonWebKey & { kid?: string; alg?: string; use?: string };
type VerifiedGoogleIdentity = {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
};

let cachedGoogleJwks: { fetchedAt: number; keys: GoogleJwk[] } | null = null;
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_JWKS_TTL_MS = 6 * 60 * 60 * 1000;

function decodeBase64Url(input: string): Uint8Array<ArrayBuffer> {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function decodeBase64UrlJson(input: string): Record<string, unknown> | null {
  try {
    const bytes = decodeBase64Url(input);
    const text = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

async function fetchGoogleJwks(forceRefresh = false): Promise<GoogleJwk[]> {
  if (
    !forceRefresh &&
    cachedGoogleJwks &&
    Date.now() - cachedGoogleJwks.fetchedAt < GOOGLE_JWKS_TTL_MS
  ) {
    return cachedGoogleJwks.keys;
  }
  const res = await fetch(GOOGLE_JWKS_URL);
  if (!res.ok) {
    throw new Error('Gagal mengambil sertifikat publik Google.');
  }
  const json = (await res.json()) as { keys?: unknown };
  if (!Array.isArray(json.keys)) {
    throw new Error('Format sertifikat Google tidak valid.');
  }
  const keys = json.keys.filter(
    (k): k is GoogleJwk => Boolean(k && typeof k === 'object' && (k as GoogleJwk).kty === 'RSA')
  );
  cachedGoogleJwks = { fetchedAt: Date.now(), keys };
  return keys;
}

export async function verifyGoogleIdToken(
  idToken: string,
  expectedClientId: string
): Promise<VerifiedGoogleIdentity | null> {
  const token = idToken.trim();
  if (!token || token.length > 4096 || !expectedClientId) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  const header = decodeBase64UrlJson(headerB64);
  const payload = decodeBase64UrlJson(payloadB64);
  if (!header || !payload) return null;

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  let keys: GoogleJwk[];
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
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const sig = decodeBase64Url(sigB64);
    const validSig = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, data);
    if (!validSig) return null;
  } catch {
    return null;
  }

  const iss = String(payload.iss ?? '');
  if (iss !== 'https://accounts.google.com' && iss !== 'accounts.google.com') {
    return null;
  }
  if (payload.aud !== expectedClientId) {
    return null;
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = Number(payload.exp);
  if (!Number.isFinite(exp) || exp <= nowSec) {
    return null;
  }
  if (payload.nbf !== undefined) {
    const nbf = Number(payload.nbf);
    if (!Number.isFinite(nbf) || nbf > nowSec + 60) return null;
  }
  if (payload.email_verified !== true) {
    return null;
  }

  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!sub || sub.length > 128 || !email || email.length > 180 || !email.includes('@')) {
    return null;
  }
  const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
  const name = (rawName || email.split('@')[0] || 'Warga Dinoyo').slice(0, 24);
  const picture = sanitizeGooglePictureUrl(payload.picture);

  return { sub, email, name, picture };
}


export interface Env {
  ASSETS: { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> };
  ROOM: DurableObjectNamespaceLike;
  GLOBAL: DurableObjectNamespaceLike;
  ADMIN_PASSCODE?: string;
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
  'musala',
  'balai_rt',
  'rumah_pemain',
  'ruko',
  'gapura',
  'minimarket',
  'billboard',
  'jembatan',
  'tanaman_sayur',
  'tanaman_hias',
  'pju',
  'keramba_ikan',
]);

export const ALLOWED_ROAD_KINDS = new Set([
  'jalan_raya',
  'gang_sedang',
  'gang_kecil',
  'trotoar',
  'sungai',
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
  imageUrl?: string;
  createdAt: number;
};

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

export type RoomData = {
  center: { lat: number; lon: number };
  roads: StoredCustomRoad[];
  buildings: StoredCustomBuilding[];
  facilityLevels: FacilityLevels;
  updatedAt: number;
};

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

export function sanitizeRoomCode(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9_-]/g, '');
  if (cleaned.length < 3 || cleaned.length > 24) return DEFAULT_ROOM_CODE;
  return cleaned;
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
  };
}

const BILLBOARD_URL_RE = /^\/api\/uploads\/billboard\/([a-f0-9-]{36}\.(?:png|jpg|webp))$/;

export function sanitizeBillboardImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return BILLBOARD_URL_RE.test(trimmed) ? trimmed : undefined;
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

export function sortProposals(list: StoredProposal[]): StoredProposal[] {
  const rank = { pending: 0, approved: 1, rejected: 2 };
  return [...list].sort((a, b) => {
    const r = rank[a.status] - rank[b.status];
    if (r !== 0) return r;
    return b.createdAt - a.createdAt;
  });
}

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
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

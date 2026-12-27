import {
  AdminStatus,
  BuildingKind,
  BuildingOverride,
  BuildingProposal,
  CustomBuilding,
  CustomRoad,
  FacilityLevels,
  LandmarkAnchor,
  MapBuilding,
  MapDataset,
  MapRoad,
  Vec2,
} from './types';

// Gang Masjid & Gang 18 (Gg. 14A / Gang Majsid) corridor, RT 01 / RW 05 Kelurahan Dinoyo, Lowokwaru, Kota Malang
export const DINOYO_CENTER_DEFAULT = { lat: -7.93765, lon: 112.60615 };

export const DINOYO_ANCHORS: Record<LandmarkAnchor['id'], LandmarkAnchor> = {
  lapangan: { id: 'lapangan', label: 'Lapangan Mini', x: 0, z: 4, rotY: 0 },
  rumah_pemain: { id: 'rumah_pemain', label: 'Rumah Anda', x: -16, z: -12, rotY: 0 },
  warung_sri: { id: 'warung_sri', label: 'Warung Mba Sri', x: -15, z: 12, rotY: Math.PI / 2 },
  poskamling: { id: 'poskamling', label: 'Poskamling RT 01', x: 14, z: -11, rotY: 0 },
  musala: { id: 'musala', label: 'Musala Al-Ikhlas', x: 18, z: 14, rotY: -Math.PI / 2 },
  got_1: { id: 'got_1', label: 'Got Gang Utara', x: -5, z: -15, rotY: 0 },
  got_2: { id: 'got_2', label: 'Got Perempatan', x: 6, z: -15, rotY: 0 },
  got_3: { id: 'got_3', label: 'Got Ujung Timur', x: 24, z: -6, rotY: 0 },
  ronda_1: { id: 'ronda_1', label: 'Portal Barat', x: -25, z: 2, rotY: 0 },
  ronda_2: { id: 'ronda_2', label: 'Pertigaan Utara', x: 0, z: -22, rotY: 0 },
  ronda_3: { id: 'ronda_3', label: 'Ujung Selatan', x: 8, z: 24, rotY: 0 },
  jemuran: { id: 'jemuran', label: 'Jemuran Teras', x: -12, z: -9, rotY: 0 },
  paket_cod: { id: 'paket_cod', label: 'Pagar Bu Nora', x: -9, z: 15, rotY: 0 },
  bola_nyasar: { id: 'bola_nyasar', label: 'Halaman Timur', x: 20, z: 4, rotY: 0 },
  lampu_gang: { id: 'lampu_gang', label: 'Tiang Lampu Gang', x: -2, z: -2, rotY: 0 },
};

function rectPoly(cx: number, cz: number, w: number, d: number): Vec2[] {
  const hw = w / 2;
  const hd = d / 2;
  return [
    { x: cx - hw, z: cz - hd },
    { x: cx + hw, z: cz - hd },
    { x: cx + hw, z: cz + hd },
    { x: cx - hw, z: cz + hd },
  ];
}

const WALL_PALETTE = [0xe8dfd1, 0xd8e2dc, 0xf2e3c6, 0xdfe4ea, 0xe9d8c7, 0xd4e4e7, 0xf0ddd2];
const ROOF_PALETTE = [0xa14d3a, 0x8f4332, 0xb55d43, 0x7d3d30, 0x9c553b];

export function createEmptyMapDataset(
  center: { lat: number; lon: number } = DINOYO_CENTER_DEFAULT
): MapDataset {
  return {
    source: 'custom_empty',
    attribution: 'Dibangun sendiri di atas Google Maps',
    center: { ...center },
    radius: 145,
    roads: [],
    buildings: [],
    anchors: { ...DINOYO_ANCHORS },
    fetchedAt: Date.now(),
  };
}

export function buildRotatedBuildingPolygon(
  cx: number,
  cz: number,
  width: number,
  depth: number,
  rotDeg: number
): Vec2[] {
  const hw = width / 2;
  const hd = depth / 2;
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners: Vec2[] = [
    { x: -hw, z: -hd },
    { x: hw, z: -hd },
    { x: hw, z: hd },
    { x: -hw, z: hd },
  ];
  return corners.map((c) => ({
    x: Math.round((cx + c.x * cos - c.z * sin) * 100) / 100,
    z: Math.round((cz + c.x * sin + c.z * cos) * 100) / 100,
  }));
}

export function createDinoyoFallbackMap(): MapDataset {
  const roads: MapRoad[] = [
    {
      id: 'jl_mt_haryono',
      name: 'Jl. MT. Haryono (Dinoyo)',
      kind: 'secondary',
      width: 7.5,
      points: [
        { x: -46, z: 25 },
        { x: 0, z: 25 },
        { x: 46, z: 25 },
      ],
    },
    {
      id: 'gang_anggrek',
      name: 'Gang RT 01 / RW 05',
      kind: 'residential',
      width: 5.2,
      points: [
        { x: -38, z: -15 },
        { x: 0, z: -15 },
        { x: 26, z: -15 },
        { x: 26, z: 25 },
      ],
    },
    {
      id: 'gang_utama',
      name: 'Gang Dinoyo Tengah',
      kind: 'residential',
      width: 5.4,
      points: [
        { x: -32, z: 2 },
        { x: 26, z: 2 },
      ],
    },
    {
      id: 'gang_barat',
      name: 'Jl. MT. Haryono Gg. 18',
      kind: 'service',
      width: 4.5,
      points: [
        { x: -24, z: -26 },
        { x: -24, z: 25 },
      ],
    },
    {
      id: 'gang_tengah_ns',
      name: 'Jl. MT. Haryono Gg. Masjid',
      kind: 'service',
      width: 4.2,
      points: [
        { x: 0, z: -26 },
        { x: 0, z: 25 },
      ],
    },
  ];

  const houseSpecs: Array<[string, number, number, number, number, number, string?]> = [
    ['h_player', -16, -21, 9, 6.5, 3.8, 'Rumah Warga 1'],
    ['h_north_1', -7, -23, 7.5, 6, 3.6],
    ['h_north_2', 9, -23, 9, 6, 4.1],
    ['h_north_3', 20, -23, 8, 6, 3.7],
    ['h_west_1', -32, -8, 7.5, 8.5, 4.2],
    ['h_west_2', -32, 10, 8, 8, 3.9],
    ['h_west_3', -32, -21, 7.5, 6.5, 3.5],
    ['h_mid_w', -13, -6, 8, 6.5, 3.9],
    ['h_bu_loloh', 7, -6, 7.5, 6.5, 3.7, 'Rumah Bu Loloh'],
    ['h_bu_nora', -10, 14, 7.5, 6.5, 4.3, 'Rumah Bu Nora'],
    ['h_east_1', 34, -10, 8.5, 8.5, 4.0],
    ['h_east_2', 34, 4, 8.5, 9, 3.8],
    ['h_east_3', 34, 16, 8, 7, 4.4],
    ['h_south_1', -18, 34, 9, 7, 4.2],
    ['h_south_2', -6, 34, 8.5, 7, 3.9],
    ['h_south_3', 7, 34, 9, 7, 4.5],
    ['h_south_4', 20, 34, 9, 7, 3.8],
    ['h_south_w', -33, 34, 9, 7, 4.0],
    ['h_south_e', 34, 34, 9, 7, 4.2],
  ];

  const buildings: MapBuilding[] = houseSpecs.map(([id, cx, cz, w, d, h, name], idx) => ({
    id,
    name,
    height: h,
    polygon: rectPoly(cx, cz, w, d),
    cx,
    cz,
    wallColor: WALL_PALETTE[idx % WALL_PALETTE.length],
    roofColor: ROOF_PALETTE[idx % ROOF_PALETTE.length],
  }));

  return {
    source: 'dinoyo_fallback',
    attribution: '© OpenStreetMap contributors',
    center: DINOYO_CENTER_DEFAULT,
    radius: 52,
    roads,
    buildings,
    anchors: { ...DINOYO_ANCHORS },
  };
}

export function applyOverridesToAnchors(
  base: MapDataset,
  overrides: Record<string, BuildingOverride>
): MapDataset {
  const anchors: Record<LandmarkAnchor['id'], LandmarkAnchor> = {
    ...DINOYO_ANCHORS,
    ...base.anchors,
  };

  for (const b of base.buildings) {
    const ov = overrides[b.id];
    if (!ov) continue;
    if (ov.kind === 'poskamling') {
      anchors.poskamling = {
        ...anchors.poskamling,
        label: ov.label || 'Pos Kamling',
        x: b.cx,
        z: b.cz,
      };
    } else if (ov.kind === 'warung') {
      anchors.warung_sri = {
        ...anchors.warung_sri,
        label: ov.label || 'Warung Kampung',
        x: b.cx,
        z: b.cz,
      };
    } else if (ov.kind === 'musala') {
      anchors.musala = {
        ...anchors.musala,
        label: ov.label || 'Musala',
        x: b.cx,
        z: b.cz,
      };
    } else if (ov.kind === 'rumah_pemain') {
      anchors.rumah_pemain = {
        ...anchors.rumah_pemain,
        label: ov.label || 'Rumah Anda',
        x: b.cx,
        z: b.cz,
      };
      anchors.jemuran = {
        ...anchors.jemuran,
        x: b.cx + 3.2,
        z: b.cz + 3.2,
      };
    }
  }

  return { ...base, anchors };
}

export function mergeCustomRoadsIntoMap(
  base: MapDataset,
  customRoads: CustomRoad[]
): MapDataset {
  if (!customRoads || customRoads.length === 0) return base;
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((base.center.lat * Math.PI) / 180);

  const projected: MapRoad[] = [];
  for (const cr of customRoads) {
    if (!Array.isArray(cr.points) || cr.points.length < 2) continue;
    const pts: Vec2[] = cr.points.map((pt) => ({
      x: Math.round((pt.lon - base.center.lon) * lonScale * 100) / 100,
      z: Math.round(-(pt.lat - base.center.lat) * latScale * 100) / 100,
    }));
    // Keep custom roads that intersect or lie near the loaded neighborhood
    const nearCenter = pts.some((p) => Math.abs(p.x) <= 220 && Math.abs(p.z) <= 220);
    if (!nearCenter) continue;
    projected.push({
      id: cr.id,
      name: cr.name,
      kind: 'custom_gang',
      width: Math.min(9, Math.max(3.5, cr.width || 5.6)),
      points: pts,
    });
  }

  if (projected.length === 0) return base;
  const existingIds = new Set(base.roads.map((r) => r.id));
  const mergedRoads = [
    ...base.roads,
    ...projected.filter((r) => !existingIds.has(r.id)),
  ];
  return { ...base, roads: mergedRoads };
}

export function deriveOverridesFromCustomBuildings(
  customBuildings: CustomBuilding[]
): Record<string, BuildingOverride> {
  const map: Record<string, BuildingOverride> = {};
  for (const cb of customBuildings) {
    map[cb.id] = {
      buildingId: cb.id,
      label: cb.label,
      kind: cb.kind,
      ...(cb.imageUrl ? { imageUrl: cb.imageUrl } : {}),
    };
  }
  return map;
}

export function mergeCustomBuildingsIntoMap(
  base: MapDataset,
  customBuildings: CustomBuilding[]
): MapDataset {
  if (!customBuildings || customBuildings.length === 0) return base;
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((base.center.lat * Math.PI) / 180);

  const projected: MapBuilding[] = [];
  const anchors: Record<LandmarkAnchor['id'], LandmarkAnchor> = {
    ...DINOYO_ANCHORS,
    ...base.anchors,
  };

  customBuildings.forEach((cb, idx) => {
    const cx = Math.round((cb.lon - base.center.lon) * lonScale * 100) / 100;
    const cz = Math.round(-(cb.lat - base.center.lat) * latScale * 100) / 100;
    if (Math.abs(cx) > 220 || Math.abs(cz) > 220) return;

    const w = Math.min(24, Math.max(3, cb.width || 8.5));
    const d = Math.min(24, Math.max(0.6, cb.depth || 7));
    const h = Math.min(16, Math.max(2.8, cb.height || 4.2));
    const rotDeg = Number.isFinite(cb.rotDeg) ? cb.rotDeg : 0;

    projected.push({
      id: cb.id,
      name: cb.label || undefined,
      height: h,
      polygon: buildRotatedBuildingPolygon(cx, cz, w, d, rotDeg),
      cx,
      cz,
      wallColor: WALL_PALETTE[idx % WALL_PALETTE.length],
      roofColor: ROOF_PALETTE[idx % ROOF_PALETTE.length],
    });

    if (cb.kind === 'poskamling') {
      anchors.poskamling = { ...anchors.poskamling, label: cb.label || 'Poskamling', x: cx, z: cz };
    } else if (cb.kind === 'warung') {
      anchors.warung_sri = { ...anchors.warung_sri, label: cb.label || 'Warung', x: cx, z: cz };
    } else if (cb.kind === 'musala') {
      anchors.musala = { ...anchors.musala, label: cb.label || 'Masjid / Musala', x: cx, z: cz };
    } else if (cb.kind === 'rumah_pemain') {
      anchors.rumah_pemain = { ...anchors.rumah_pemain, label: cb.label || 'Rumah Anda', x: cx, z: cz };
      anchors.jemuran = { ...anchors.jemuran, x: cx + 3.4, z: cz + 3.4 };
    }
  });

  const existingIds = new Set(base.buildings.map((b) => b.id));
  return {
    ...base,
    buildings: [...base.buildings, ...projected.filter((b) => !existingIds.has(b.id))],
    anchors,
  };
}

const OSM_CACHE_KEY = 'warga_dinoyo_osm_cache_v5';
const OVERRIDES_STORAGE_KEY = 'warga_dinoyo_building_overrides_v1';
const CUSTOM_ROADS_STORAGE_KEY = 'warga_dinoyo_custom_roads_v1';
const CUSTOM_BUILDINGS_STORAGE_KEY = 'warga_dinoyo_custom_buildings_v1';
const FACILITY_LEVELS_STORAGE_KEY = 'warga_dinoyo_facility_levels_v1';

export function loadLocalOverrides(): Record<string, BuildingOverride> {
  try {
    const raw = localStorage.getItem(OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, BuildingOverride>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function loadBuildingOverrides(): Promise<Record<string, BuildingOverride>> {
  const local = loadLocalOverrides();
  try {
    const res = await fetch('/api/osm/overrides');
    if (res.ok) {
      const json = (await res.json()) as { overrides?: Record<string, BuildingOverride> };
      if (json.overrides && Object.keys(json.overrides).length > 0) {
        const merged = { ...local, ...json.overrides };
        try {
          localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(merged));
        } catch {
          // ignore
        }
        return merged;
      }
    }
  } catch {
    // ignore offline
  }
  return local;
}

export function saveLocalOverridesCache(overrides: Record<string, BuildingOverride>): void {
  try {
    localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // ignore
  }
}

export async function fetchBuildingProposals(): Promise<BuildingProposal[]> {
  try {
    const res = await fetch('/api/osm/proposals');
    if (!res.ok) return [];
    const json = (await res.json()) as { proposals?: BuildingProposal[] };
    return Array.isArray(json.proposals) ? json.proposals : [];
  } catch {
    return [];
  }
}

export async function submitBuildingProposal(input: {
  buildingId: string;
  currentLabel?: string;
  proposedLabel: string;
  proposedKind: BuildingKind;
  reason?: string;
  submittedBy: string;
}): Promise<{ ok: true; proposal: BuildingProposal; proposals: BuildingProposal[] } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/osm/proposals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      proposal?: BuildingProposal;
      proposals?: BuildingProposal[];
    };
    if (!res.ok || !json.proposal || !Array.isArray(json.proposals)) {
      return { ok: false, error: json.error || 'Gagal mengirim usulan.' };
    }
    return { ok: true, proposal: json.proposal, proposals: json.proposals };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function fetchAdminStatus(token: string | null): Promise<AdminStatus> {
  try {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch('/api/admin/status', { headers });
    if (!res.ok) {
      return { configured: true, source: 'env', authenticated: false };
    }
    return (await res.json()) as AdminStatus;
  } catch {
    return { configured: true, source: 'env', authenticated: false };
  }
}

export async function claimAdminPassword(
  password: string
): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/admin/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const json = (await res.json()) as { ok?: boolean; token?: string; error?: string };
    if (!res.ok || !json.token) {
      return { ok: false, error: json.error || 'Gagal membuat password Admin.' };
    }
    return { ok: true, token: json.token };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function loginAdmin(
  password: string
): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const json = (await res.json()) as { ok?: boolean; token?: string; error?: string };
    if (!res.ok || !json.token) {
      return { ok: false, error: json.error || 'Password Admin salah.' };
    }
    return { ok: true, token: json.token };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function logoutAdmin(token: string | null): Promise<void> {
  if (!token) return;
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // ignore
  }
}

export async function reviewBuildingProposal(
  token: string,
  proposalId: string,
  action: 'approve' | 'reject',
  adminNote?: string
): Promise<
  | {
      ok: true;
      proposal: BuildingProposal;
      overrides: Record<string, BuildingOverride>;
      proposals: BuildingProposal[];
    }
  | { ok: false; error: string; unauthorized?: boolean }
> {
  try {
    const res = await fetch(`/api/osm/proposals/${encodeURIComponent(proposalId)}/review`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action, adminNote }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      proposal?: BuildingProposal;
      overrides?: Record<string, BuildingOverride>;
      proposals?: BuildingProposal[];
    };
    if (!res.ok || !json.proposal || !json.overrides || !Array.isArray(json.proposals)) {
      return {
        ok: false,
        error: json.error || 'Gagal memproses usulan.',
        unauthorized: res.status === 401,
      };
    }
    saveLocalOverridesCache(json.overrides);
    return {
      ok: true,
      proposal: json.proposal,
      overrides: json.overrides,
      proposals: json.proposals,
    };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function saveBuildingOverrideDirect(input: {
  buildingId: string;
  label: string;
  kind: BuildingKind;
}): Promise<
  | { ok: true; override: BuildingOverride; overrides: Record<string, BuildingOverride> }
  | { ok: false; error: string }
> {
  try {
    const res = await fetch(`/api/osm/overrides/${encodeURIComponent(input.buildingId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: input.label, kind: input.kind }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      override?: BuildingOverride;
      overrides?: Record<string, BuildingOverride>;
    };
    if (!res.ok || !json.override || !json.overrides) {
      return { ok: false, error: json.error || 'Gagal menyimpan label bangunan.' };
    }
    saveLocalOverridesCache(json.overrides);
    return { ok: true, override: json.override, overrides: json.overrides };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function resetBuildingOverrideAdmin(
  token: string | null,
  buildingId: string
): Promise<
  | { ok: true; overrides: Record<string, BuildingOverride> }
  | { ok: false; error: string; unauthorized?: boolean }
> {
  try {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`/api/osm/overrides/${encodeURIComponent(buildingId)}`, {
      method: 'DELETE',
      headers,
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      overrides?: Record<string, BuildingOverride>;
    };
    if (!res.ok || !json.overrides) {
      return {
        ok: false,
        error: json.error || 'Gagal mereset bangunan.',
        unauthorized: res.status === 401,
      };
    }
    saveLocalOverridesCache(json.overrides);
    return { ok: true, overrides: json.overrides };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

function roomQuery(room?: string): string {
  const code = (room ?? 'DINOYO-RT01').trim().toUpperCase();
  return `?room=${encodeURIComponent(code || 'DINOYO-RT01')}`;
}

function roomRoadsKey(room?: string): string {
  const code = (room ?? 'DINOYO-RT01').trim().toUpperCase() || 'DINOYO-RT01';
  return `${CUSTOM_ROADS_STORAGE_KEY}_${code}`;
}

function roomBuildingsKey(room?: string): string {
  const code = (room ?? 'DINOYO-RT01').trim().toUpperCase() || 'DINOYO-RT01';
  return `${CUSTOM_BUILDINGS_STORAGE_KEY}_${code}`;
}

export function loadLocalCustomRoads(room?: string): CustomRoad[] {
  try {
    const raw =
      localStorage.getItem(roomRoadsKey(room)) ?? localStorage.getItem(CUSTOM_ROADS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CustomRoad[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalCustomRoads(roads: CustomRoad[], room?: string): void {
  try {
    localStorage.setItem(roomRoadsKey(room), JSON.stringify(roads));
  } catch {
    // ignore
  }
}

export async function fetchCustomRoads(room?: string): Promise<CustomRoad[]> {
  try {
    const res = await fetch(`/api/osm/custom-roads${roomQuery(room)}`);
    if (res.ok) {
      const json = (await res.json()) as { roads?: CustomRoad[] };
      if (Array.isArray(json.roads)) {
        saveLocalCustomRoads(json.roads, room);
        return json.roads;
      }
    }
  } catch {
    // offline fallback
  }
  return loadLocalCustomRoads(room);
}

export async function createCustomRoad(
  input: {
    name: string;
    width?: number;
    points: Array<{ lat: number; lon: number }>;
  },
  room?: string
): Promise<{ ok: true; road: CustomRoad; roads: CustomRoad[] } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/osm/custom-roads${roomQuery(room)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...input, room }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      road?: CustomRoad;
      roads?: CustomRoad[];
    };
    if (!res.ok || !json.road || !Array.isArray(json.roads)) {
      return { ok: false, error: json.error || 'Gagal menyimpan gang/jalan.' };
    }
    saveLocalCustomRoads(json.roads, room);
    return { ok: true, road: json.road, roads: json.roads };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function deleteCustomRoad(
  id: string,
  room?: string
): Promise<{ ok: true; roads: CustomRoad[] } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/osm/custom-roads/${encodeURIComponent(id)}${roomQuery(room)}`, {
      method: 'DELETE',
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      roads?: CustomRoad[];
    };
    if (!res.ok || !Array.isArray(json.roads)) {
      return { ok: false, error: json.error || 'Gagal menghapus gang/jalan.' };
    }
    saveLocalCustomRoads(json.roads, room);
    return { ok: true, roads: json.roads };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export function loadLocalCustomBuildings(room?: string): CustomBuilding[] {
  try {
    const raw =
      localStorage.getItem(roomBuildingsKey(room)) ??
      localStorage.getItem(CUSTOM_BUILDINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CustomBuilding[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalCustomBuildings(buildings: CustomBuilding[], room?: string): void {
  try {
    localStorage.setItem(roomBuildingsKey(room), JSON.stringify(buildings));
  } catch {
    // ignore
  }
}

export async function fetchCustomBuildings(room?: string): Promise<CustomBuilding[]> {
  try {
    const res = await fetch(`/api/osm/custom-buildings${roomQuery(room)}`);
    if (res.ok) {
      const json = (await res.json()) as { buildings?: CustomBuilding[] };
      if (Array.isArray(json.buildings)) {
        saveLocalCustomBuildings(json.buildings, room);
        return json.buildings;
      }
    }
  } catch {
    // offline fallback
  }
  return loadLocalCustomBuildings(room);
}

export async function createCustomBuilding(
  input: {
    label: string;
    kind: BuildingKind;
    lat: number;
    lon: number;
    width?: number;
    depth?: number;
    height?: number;
    rotDeg?: number;
    imageUrl?: string;
  },
  room?: string
): Promise<
  { ok: true; building: CustomBuilding; buildings: CustomBuilding[] } | { ok: false; error: string }
> {
  try {
    const res = await fetch(`/api/osm/custom-buildings${roomQuery(room)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...input, room }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      building?: CustomBuilding;
      buildings?: CustomBuilding[];
    };
    if (!res.ok || !json.building || !Array.isArray(json.buildings)) {
      return { ok: false, error: json.error || 'Gagal menyimpan bangunan.' };
    }
    saveLocalCustomBuildings(json.buildings, room);
    return { ok: true, building: json.building, buildings: json.buildings };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function updateCustomBuilding(
  id: string,
  input: Partial<Omit<CustomBuilding, 'id' | 'createdAt'>>,
  room?: string
): Promise<
  { ok: true; building: CustomBuilding; buildings: CustomBuilding[] } | { ok: false; error: string }
> {
  try {
    const res = await fetch(
      `/api/osm/custom-buildings/${encodeURIComponent(id)}${roomQuery(room)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, room }),
      }
    );
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      building?: CustomBuilding;
      buildings?: CustomBuilding[];
    };
    if (!res.ok || !json.building || !Array.isArray(json.buildings)) {
      return { ok: false, error: json.error || 'Gagal memperbarui bangunan.' };
    }
    saveLocalCustomBuildings(json.buildings, room);
    return { ok: true, building: json.building, buildings: json.buildings };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function deleteCustomBuilding(
  id: string,
  room?: string
): Promise<{ ok: true; buildings: CustomBuilding[] } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `/api/osm/custom-buildings/${encodeURIComponent(id)}${roomQuery(room)}`,
      {
        method: 'DELETE',
      }
    );
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      buildings?: CustomBuilding[];
    };
    if (!res.ok || !Array.isArray(json.buildings)) {
      return { ok: false, error: json.error || 'Gagal menghapus bangunan.' };
    }
    saveLocalCustomBuildings(json.buildings, room);
    return { ok: true, buildings: json.buildings };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function resetCustomWorld(
  room?: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/osm/reset-world${roomQuery(room)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room }),
    });
    if (!res.ok) return { ok: false, error: 'Gagal mengosongkan lahan.' };
    saveLocalCustomRoads([], room);
    saveLocalCustomBuildings([], room);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

function clampFacilityLevel(v: unknown): number {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(3, n));
}

function sanitizeLocalFacilityLevels(raw: unknown): FacilityLevels {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof FacilityLevels, unknown>>;
  return {
    musala: clampFacilityLevel(src.musala),
    poskamling: clampFacilityLevel(src.poskamling),
    jalan: clampFacilityLevel(src.jalan),
    penerangan: clampFacilityLevel(src.penerangan),
    gapura: clampFacilityLevel(src.gapura),
  };
}

function roomFacilitiesKey(room?: string): string {
  const code = (room ?? 'DINOYO-RT01').trim().toUpperCase() || 'DINOYO-RT01';
  return `${FACILITY_LEVELS_STORAGE_KEY}_${code}`;
}

export function loadLocalFacilityLevels(room?: string): FacilityLevels {
  try {
    const raw =
      localStorage.getItem(roomFacilitiesKey(room)) ??
      localStorage.getItem(FACILITY_LEVELS_STORAGE_KEY);
    if (!raw) {
      return { musala: 1, poskamling: 1, jalan: 1, penerangan: 1, gapura: 1 };
    }
    return sanitizeLocalFacilityLevels(JSON.parse(raw));
  } catch {
    return { musala: 1, poskamling: 1, jalan: 1, penerangan: 1, gapura: 1 };
  }
}

export function saveLocalFacilityLevels(levels: FacilityLevels, room?: string): void {
  try {
    localStorage.setItem(
      roomFacilitiesKey(room),
      JSON.stringify(sanitizeLocalFacilityLevels(levels))
    );
  } catch {
    // ignore
  }
}

export async function fetchFacilityLevels(room?: string): Promise<FacilityLevels> {
  try {
    const res = await fetch(`/api/osm/facility-levels${roomQuery(room)}`);
    if (res.ok) {
      const json = (await res.json()) as { facilityLevels?: FacilityLevels };
      if (json.facilityLevels) {
        const clean = sanitizeLocalFacilityLevels(json.facilityLevels);
        saveLocalFacilityLevels(clean, room);
        return clean;
      }
    }
  } catch {
    // offline fallback
  }
  return loadLocalFacilityLevels(room);
}

export async function saveFacilityLevels(
  levels: FacilityLevels,
  room?: string
): Promise<{ ok: true; facilityLevels: FacilityLevels } | { ok: false; error: string }> {
  const clean = sanitizeLocalFacilityLevels(levels);
  saveLocalFacilityLevels(clean, room);
  try {
    const res = await fetch(`/api/osm/facility-levels${roomQuery(room)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room, facilityLevels: clean }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      facilityLevels?: FacilityLevels;
    };
    if (!res.ok || !json.facilityLevels) {
      return { ok: false, error: json.error || 'Gagal menyimpan level fasilitas.' };
    }
    const saved = sanitizeLocalFacilityLevels(json.facilityLevels);
    saveLocalFacilityLevels(saved, room);
    return { ok: true, facilityLevels: saved };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function updateRoomCenter(
  lat: number,
  lon: number,
  room?: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/rooms/center', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room, lat, lon }),
    });
    if (!res.ok) return { ok: false, error: 'Gagal memindahkan pusat ruang RT.' };
    return { ok: true };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function uploadBillboardImage(
  dataUrl: string
): Promise<{ ok: true; imageUrl: string } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/uploads/billboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl }),
    });
    const json = (await res.json()) as { ok?: boolean; imageUrl?: string; error?: string };
    if (!res.ok || !json.imageUrl) {
      return { ok: false, error: json.error || 'Gagal mengunggah gambar billboard.' };
    }
    return { ok: true, imageUrl: json.imageUrl };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function loadDinoyoMap(
  customCenter?: { lat: number; lon: number },
  force = false
): Promise<MapDataset> {
  const center = customCenter ?? DINOYO_CENTER_DEFAULT;
  const cacheKey = `${OSM_CACHE_KEY}_${center.lat}_${center.lon}`;

  if (!force) {
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw) as MapDataset;
        if (
          parsed &&
          parsed.source === 'osm_live' &&
          Array.isArray(parsed.roads) &&
          Array.isArray(parsed.buildings) &&
          parsed.fetchedAt &&
          Date.now() - parsed.fetchedAt < 24 * 60 * 60 * 1000
        ) {
          return { ...parsed, anchors: { ...DINOYO_ANCHORS } };
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const url = `/api/osm/dinoyo?lat=${center.lat}&lon=${center.lon}${force ? '&force=1' : ''}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('Proxy failed');
    const json = (await res.json()) as {
      source?: string;
      center?: { lat: number; lon: number };
      radius?: number;
      roads?: MapRoad[];
      buildings?: MapBuilding[];
      fetchedAt?: number;
    };
    if (
      json.source === 'osm_live' &&
      Array.isArray(json.roads) &&
      Array.isArray(json.buildings) &&
      json.buildings.length >= 3
    ) {
      // Keep ALL real OSM buildings faithfully without deleting polygons!
      const realBuildings = json.buildings.map((b, idx) => ({
        ...b,
        wallColor: WALL_PALETTE[idx % WALL_PALETTE.length],
        roofColor: ROOF_PALETTE[idx % ROOF_PALETTE.length],
      }));

      const dataset: MapDataset = {
        source: 'osm_live',
        attribution: '© OpenStreetMap contributors',
        center: json.center ?? center,
        radius: Math.max(85, json.radius ?? 135),
        roads: json.roads,
        buildings: realBuildings,
        anchors: { ...DINOYO_ANCHORS },
        fetchedAt: json.fetchedAt ?? Date.now(),
      };
      try {
        localStorage.setItem(cacheKey, JSON.stringify(dataset));
      } catch {
        // ignore quota
      }
      return dataset;
    }
  } catch {
    // Graceful fallback to Dinoyo snapshot
  }

  return createDinoyoFallbackMap();
}

/**
 * Load ONLY the real-world roads from OpenStreetMap (or Dinoyo fallback) while
 * keeping buildings empty so users can place buildings themselves with real road guidance.
 */
export async function loadRealRoadsBase(
  center?: { lat: number; lon: number },
  force = false
): Promise<MapDataset> {
  const targetCenter = center ?? DINOYO_CENTER_DEFAULT;
  const loaded = await loadDinoyoMap(targetCenter, force);
  const effectiveCenter = loaded.source === 'osm_live' ? loaded.center : targetCenter;
  return {
    source: 'custom_empty',
    attribution:
      loaded.source === 'osm_live'
        ? '© OpenStreetMap contributors · Jalan asli'
        : 'Jalan referensi Dinoyo RT 1 / RW 5',
    center: { ...effectiveCenter },
    radius: Math.max(120, loaded.radius || 145),
    roads: loaded.roads,
    buildings: [],
    anchors: { ...DINOYO_ANCHORS },
    fetchedAt: loaded.fetchedAt ?? Date.now(),
  };
}

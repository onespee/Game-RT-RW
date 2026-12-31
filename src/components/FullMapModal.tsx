import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Building2,
  ImagePlus,
  Layers,
  LocateFixed,
  MapPin,
  Megaphone,
  Minus,
  Move,
  Pentagon,
  Plus,
  RotateCcw,
  RotateCw,
  Route,
  ShieldCheck,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { DemolishRequestModal } from './DemolishRequestModal';
import { BuildingPreviewCanvas } from './BuildingPreviewCanvas';
import { BuildingCategoryFilter } from './BuildingCategoryFilter';
import { BuildingCategoryId, matchesBuildingFilter } from '../game/buildingCategories';
import {
  BRIDGE_STYLE_OPTIONS,
  BUILDING_COLOR_PRESETS,
  BridgeStyle,
  BuildingKind,
  BuildingOverride,
  BuildStartChoice,
  CustomBuilding,
  CustomRoad,
  CustomRoadKind,
  FACILITY_STYLE_OPTIONS,
  FacilityStyle,
  HOUSE_STYLE_OPTIONS,
  HOUSE_STYLE_SET,
  INDO_PAINT_PRESETS,
  MapBuilding,
  MapDataset,
  PJU_POWER_PRESETS,
  PjuPower,
  ROAD_COLOR_PRESETS,
  RUKO_STYLE_OPTIONS,
  RUKO_STYLE_SET,
  RoomLocalAnnouncement,
  TROTOAR_STYLE_OPTIONS,
  TerritoryPoint,
  TrotoarStyle,
  formatRupiah,
  getPjuPowerFromHeight,
  isHouseKindForStyle,
  isRukoKindForStyle,
} from '../game/types';
import {
  COMMERCIAL_META,
  isCommercialKind,
} from '../game/commercialModels';
import {
  arePointsInsideBoundary,
  computeBoundaryAreaM2,
  createDefaultBoundaryAround,
  formatAreaLabel,
  getTerritoryTierInfo,
  isPointInsideBoundary,
  MAX_BOUNDARY_POINTS,
  MIN_BOUNDARY_POINTS,
} from '../game/territory';
import { BUILDING_REWARDS, ROAD_KIND_META } from '../game/roles';
import { uploadBillboardImage } from '../game/dinoyoMap';
import {
  CATALOG_CATEGORIES,
  CatalogCategoryId,
  getAllCatalogModels,
  getCatalogModel,
} from '../game/modelCatalog';

interface FullMapModalProps {
  map: MapDataset;
  overrides: Record<string, BuildingOverride>;
  customRoads: CustomRoad[];
  customBuildings: CustomBuilding[];
  pendingBuildingIds: Set<string>;
  loadingOsm: boolean;
  onSelectBuilding: (building: MapBuilding) => void;
  onChangeCenter: (lat: number, lon: number) => void;
  boundary?: TerritoryPoint[];
  onUpdateBoundary?: (boundary: TerritoryPoint[] | null) => Promise<string | null>;
  canManageRoom?: boolean;
  isFounder?: boolean;
  founderName?: string;
  localAnnouncement?: RoomLocalAnnouncement;
  onPostLocalAnnouncement?: (text: string) => Promise<string | null>;
  onCreateCustomRoad: (input: {
    name: string;
    kind?: CustomRoadKind;
    width?: number;
    style?: string;
    color?: string;
    points: Array<{ lat: number; lon: number }>;
  }) => Promise<string | null>;
  onUpdateCustomRoad?: (
    id: string,
    input: { color?: string | null; style?: string | null; width?: number; name?: string }
  ) => Promise<string | null>;
  onSetLocalRoadWidth?: (roadId: string, width: number | null) => void;
  onDeleteCustomRoad: (id: string) => Promise<void>;
  onCreateCustomBuilding: (input: {
    label: string;
    kind: BuildingKind;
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
  }) => Promise<string | null>;
  onUpdateCustomBuilding: (
    id: string,
    input: Partial<Omit<CustomBuilding, 'id' | 'createdAt'>>
  ) => Promise<string | null>;
  onDeleteCustomBuilding: (id: string) => Promise<string | null>;
  onResetWorld: () => Promise<void>;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  beaconTarget: { x: number; z: number; label: string } | null;
  activeThreat?: { kind: 'maling' | 'preman'; x: number; z: number } | null;
  gotCleaned: boolean[];
  rondaVisited: boolean[];
  objectiveText: string;
  distanceMeters: number | null;
  initialBuildTarget?: BuildStartChoice | null;
  initialEditBuildingId?: string | null;
  initialEditRoadId?: string | null;
  isAdmin?: boolean;
  isGuest?: boolean;
  authUserId?: string | null;
  clientId?: string | null;
  defaultSubmittedBy?: string;
  pendingCount?: number;
  catalogVersion?: number;
  onOpenAdminLogin?: () => void;
  onClose: () => void;
}

type BuilderMode = 'none' | 'pick_center' | 'draw_road' | 'place_building' | 'edit_boundary';

const KIND_COLOR: Record<string, string> = {
  poskamling: '#84cc16',
  warung: '#f97316',
  warung_madura: '#e11d48',
  musala: '#10b981',
  balai_rt: '#eab308',
  rumah_pemain: '#22c55e',
  ruko: '#0ea5e9',
  resto: '#b45309',
  cafe: '#0f766e',
  depot: '#ea580c',
  toko_komputer: '#0284c7',
  distro: '#dc2626',
  apotek: '#059669',
  laundry: '#0ea5e9',
  barbershop: '#991b1b',
  bakery: '#d97706',
  bengkel: '#b91c1c',
  fotokopi: '#eab308',
  alfamart: '#dc2626',
  superindo: '#b91c1c',
  ramayana: '#c81e1e',
  mall: '#0284c7',
  toko_bangunan: '#d97706',
  pegadaian: '#006a4e',
  warung_bahari: '#16a34a',
  warung_padang: '#991b1b',
  warung_tenda: '#ea580c',
  gerobak_jualan: '#2563eb',
  unisma: '#15803d',
  gapura: '#ef4444',
  minimarket: '#0b5cab',
  billboard: '#f59e0b',
  jembatan: '#f87171',
  jembatan_penyeberangan: '#60a5fa',
  keramba_ikan: '#06b6d4',
  tanaman_sayur: '#22c55e',
  tanaman_hias: '#ec4899',
  pju: '#facc15',
  aset_3d: '#a855f7',
  house: '#94a3b8',
};

const KIND_BADGE: Record<string, string> = {
  poskamling: 'P',
  warung: 'W',
  warung_madura: 'WM',
  musala: 'M',
  balai_rt: 'L',
  rumah_pemain: 'R',
  ruko: 'T',
  resto: 'RM',
  cafe: 'CF',
  depot: 'DP',
  toko_komputer: 'PC',
  distro: 'DS',
  apotek: 'AP',
  laundry: 'LD',
  barbershop: 'BB',
  bakery: 'BK',
  bengkel: 'BG',
  fotokopi: 'FC',
  alfamart: 'AM',
  superindo: 'SI',
  ramayana: 'RY',
  mall: 'ML',
  toko_bangunan: 'TB',
  pegadaian: 'PG',
  warung_bahari: 'WB',
  warung_padang: 'PD',
  warung_tenda: 'WT',
  gerobak_jualan: 'GB',
  unisma: 'UM',
  gapura: 'G',
  minimarket: 'I',
  billboard: 'B',
  jembatan: 'J',
  jembatan_penyeberangan: 'O',
  keramba_ikan: 'K',
  tanaman_sayur: 'S',
  tanaman_hias: 'F',
  pju: 'U',
  aset_3d: '3D',
  house: 'H',
};

const KIND_OPTIONS: Array<{ id: BuildingKind; label: string; defaultH: number }> = [
  { id: 'house', label: 'Rumah', defaultH: 4.0 },
  { id: 'rumah_pemain', label: 'Rumah Anda', defaultH: 4.2 },
  { id: 'warung', label: 'Warung', defaultH: 3.6 },
  { id: 'warung_madura', label: 'W. Madura', defaultH: 3.8 },
  { id: 'resto', label: 'Resto', defaultH: 5.4 },
  { id: 'cafe', label: 'Cafe', defaultH: 5.2 },
  { id: 'depot', label: 'Depot', defaultH: 4.0 },
  { id: 'toko_komputer', label: 'Toko PC', defaultH: 4.8 },
  { id: 'distro', label: 'Distro', defaultH: 4.9 },
  { id: 'apotek', label: 'Apotek', defaultH: 4.6 },
  { id: 'laundry', label: 'Laundry', defaultH: 4.2 },
  { id: 'barbershop', label: 'Barbershop', defaultH: 4.4 },
  { id: 'bakery', label: 'Bakery', defaultH: 4.6 },
  { id: 'bengkel', label: 'Bengkel', defaultH: 4.6 },
  { id: 'fotokopi', label: 'Fotokopi', defaultH: 4.2 },
  { id: 'alfamart', label: 'Alfamart', defaultH: 4.8 },
  { id: 'superindo', label: 'Superindo', defaultH: 6.4 },
  { id: 'ramayana', label: 'Ramayana', defaultH: 10.2 },
  { id: 'mall', label: 'Mall', defaultH: 12.8 },
  { id: 'toko_bangunan', label: 'Toko Bangunan', defaultH: 4.8 },
  { id: 'pegadaian', label: 'Pegadaian', defaultH: 5.0 },
  { id: 'warung_bahari', label: 'W. Bahari', defaultH: 4.0 },
  { id: 'warung_padang', label: 'RM Padang', defaultH: 4.8 },
  { id: 'warung_tenda', label: 'W. Tenda', defaultH: 2.8 },
  { id: 'gerobak_jualan', label: 'Gerobak', defaultH: 2.2 },
  { id: 'unisma', label: 'UNISMA', defaultH: 30 },
  { id: 'minimarket', label: 'Indomaret', defaultH: 5.0 },
  { id: 'musala', label: 'Masjid', defaultH: 5.4 },
  { id: 'balai_rt', label: 'Balai RT', defaultH: 5.0 },
  { id: 'poskamling', label: 'Pos', defaultH: 3.4 },
  { id: 'ruko', label: 'Ruko', defaultH: 6.2 },
  { id: 'gapura', label: 'Gapura', defaultH: 5.2 },
  { id: 'billboard', label: 'Billboard', defaultH: 5.2 },
  { id: 'jembatan', label: 'Jembatan', defaultH: 1.4 },
  { id: 'jembatan_penyeberangan', label: 'JPO', defaultH: 4.6 },
  { id: 'keramba_ikan', label: 'Ternak Ikan', defaultH: 1.2 },
  { id: 'tanaman_sayur', label: 'Sayuran', defaultH: 1.0 },
  { id: 'tanaman_hias', label: 'Tmn. Hias', defaultH: 1.4 },
  { id: 'pju', label: 'PJU', defaultH: 6.2 },
  { id: 'aset_3d', label: 'Katalog 3D', defaultH: 5.5 },
];

const ROAD_KIND_ORDER: CustomRoadKind[] = [
  'jalan_raya',
  'gang_sedang',
  'gang_kecil',
  'trotoar',
  'sungai',
  'saluran_air',
];

const FACILITY_BEAUTIFY_KINDS = new Set<BuildingKind>([
  'house',
  'rumah_pemain',
  'warung',
  'warung_madura',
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
  'poskamling',
  'musala',
  'balai_rt',
  'ruko',
  'minimarket',
]);

function getDefaultSizeForKind(kind: BuildingKind): { width: number; depth: number } {
  if (isCommercialKind(kind)) {
    return {
      width: COMMERCIAL_META[kind].defaultW,
      depth: COMMERCIAL_META[kind].defaultD,
    };
  }
  switch (kind) {
    case 'gapura':
      return { width: 7.5, depth: 1.8 };
    case 'billboard':
      return { width: 8.5, depth: 0.9 };
    case 'minimarket':
      return { width: 10.5, depth: 8 };
    case 'jembatan':
      return { width: 6.0, depth: 6.5 };
    case 'jembatan_penyeberangan':
      return { width: 12.0, depth: 3.2 };
    case 'keramba_ikan':
      return { width: 5.0, depth: 3.8 };
    case 'tanaman_sayur':
      return { width: 4.5, depth: 2.5 };
    case 'tanaman_hias':
      return { width: 3.6, depth: 2.2 };
    case 'pju':
      return {
        width: PJU_POWER_PRESETS.sedang.width,
        depth: PJU_POWER_PRESETS.sedang.depth,
      };
    default:
      return { width: 8.5, depth: 7 };
  }
}

const SIZE_PRESETS: Array<{ id: 'sm' | 'md' | 'lg'; label: string; w: number; d: number }> = [
  { id: 'sm', label: 'Kecil', w: 6, d: 5 },
  { id: 'md', label: 'Sedang', w: 8.5, d: 7 },
  { id: 'lg', label: 'Besar', w: 12, d: 9 },
];

interface DraftBuilding {
  editingId: string | null;
  lat: number;
  lon: number;
  label: string;
  kind: BuildingKind;
  width: number;
  depth: number;
  height: number;
  rotDeg: number;
  polygon?: Array<{ lat: number; lon: number }>;
  imageUrl?: string;
  style?: BridgeStyle | FacilityStyle | string;
  color?: string;
}

function computePolygonMetrics(
  pts: Array<{ lat: number; lon: number }>
): { lat: number; lon: number; width: number; depth: number } {
  const avgLat = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
  const avgLon = pts.reduce((s, p) => s + p.lon, 0) / pts.length;
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((avgLat * Math.PI) / 180);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    const x = (p.lon - avgLon) * lonScale;
    const z = -(p.lat - avgLat) * latScale;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return {
    lat: Math.round(avgLat * 1000000) / 1000000,
    lon: Math.round(avgLon * 1000000) / 1000000,
    width: Math.round(Math.min(300, Math.max(0.8, maxX - minX)) * 10) / 10,
    depth: Math.round(Math.min(300, Math.max(0.6, maxZ - minZ)) * 10) / 10,
  };
}

async function compressBillboardFile(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Pilih file gambar PNG, JPG, atau WEBP.');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Ukuran file asal terlalu besar (maks 8 MB).');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      el.src = objectUrl;
    });
    const maxW = 1280;
    const maxH = 720;
    const ratio = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight);
    const w = Math.max(1, Math.round(img.naturalWidth * ratio));
    const h = Math.max(1, Math.round(img.naturalHeight * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas tidak tersedia.');
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.84);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function localToLatLon(
  x: number,
  z: number,
  center: { lat: number; lon: number }
): [number, number] {
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((center.lat * Math.PI) / 180);
  return [center.lat - z / latScale, center.lon + x / lonScale];
}

function buildRotatedLatLonPoly(
  lat: number,
  lon: number,
  width: number,
  depth: number,
  rotDeg: number
): Array<{ lat: number; lng: number }> {
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((lat * Math.PI) / 180);
  const hw = width / 2;
  const hd = depth / 2;
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners = [
    { x: -hw, z: -hd },
    { x: hw, z: -hd },
    { x: hw, z: hd },
    { x: -hw, z: hd },
  ];
  return corners.map((c) => {
    const rx = c.x * cos - c.z * sin;
    const rz = c.x * sin + c.z * cos;
    return {
      lat: lat - rz / latScale,
      lng: lon + rx / lonScale,
    };
  });
}

function makeBadgeIcon(label: string, bg: string, size = 22) {
  return L.divIcon({
    className: '',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2px solid #12161c;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;color:#12161c;box-shadow:0 2px 6px rgba(0,0,0,0.45);">${label}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function makePlayerIcon(yawRad: number) {
  const deg = ((Math.PI - yawRad) * 180) / Math.PI;
  return L.divIcon({
    className: '',
    html: `<div style="width:26px;height:26px;display:flex;align-items:center;justify-content:center;transform:rotate(${deg}deg);filter:drop-shadow(0 2px 4px rgba(0,0,0,0.65));"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 2 L20 20 L12 16 L4 20 Z" fill="#f4f6f8" stroke="#12161c" stroke-width="2.2" stroke-linejoin="round"/></svg></div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function makeThreatIcon(kind: 'maling' | 'preman') {
  const isMaling = kind === 'maling';
  const color = isMaling ? '#ef4444' : '#f97316';
  const glow = isMaling ? 'rgba(239,68,68,0.85)' : 'rgba(249,115,22,0.85)';
  const label = isMaling ? 'MALING' : 'PREMAN';
  const glyph = isMaling ? 'M' : '!';
  return L.divIcon({
    className: '',
    html: `<div style="position:relative;display:flex;flex-direction:column;align-items:center;pointer-events:none;">
      <div style="padding:2px 6px;border-radius:6px;background:${color};border:1.5px solid #fef2f2;color:#ffffff;font-size:9px;font-weight:900;letter-spacing:0.06em;line-height:1.15;box-shadow:0 0 12px ${glow};white-space:nowrap;margin-bottom:3px;">${label}</div>
      <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
        <span class="animate-ping" style="position:absolute;inset:-4px;border-radius:9999px;background:${color};opacity:0.65;"></span>
        <span style="position:relative;width:24px;height:24px;border-radius:9999px;background:${color};border:2.5px solid #fef2f2;display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:12px;font-weight:900;box-shadow:0 0 16px ${glow};">${glyph}</span>
      </div>
    </div>`,
    iconSize: [58, 46],
    iconAnchor: [29, 32],
  });
}

function getFrontHandleLatLng(
  lat: number,
  lon: number,
  depth: number,
  rotDeg: number
): [number, number] {
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((lat * Math.PI) / 180);
  const rad = (rotDeg * Math.PI) / 180;
  const dirX = -Math.sin(rad);
  const dirZ = Math.cos(rad);
  const dist = Math.max(6.5, depth / 2 + 4.8);
  return [lat - (dirZ * dist) / latScale, lon + (dirX * dist) / lonScale];
}

function makeMoveHandleIcon() {
  return L.divIcon({
    className: '',
    html: `<div title="Geser posisi" style="width:32px;height:32px;border-radius:9999px;background:#22c55e;border:3px solid #0c1a12;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,0.65);cursor:grab;"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#0c1a12" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9l-3 3 3 3"/><path d="M9 5l3-3 3 3"/><path d="M15 19l-3 3-3-3"/><path d="M19 9l3 3-3 3"/><path d="M2 12h20"/><path d="M12 2v20"/></svg></div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

function makeRotateHandleIcon() {
  return L.divIcon({
    className: '',
    html: `<div title="Putar arah muka" style="width:30px;height:30px;border-radius:9999px;background:#f2b705;border:3px solid #12161c;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,0.65);cursor:grab;"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#12161c" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

function makeFrontEdgeDotIcon() {
  return L.divIcon({
    className: '',
    html: `<div style="padding:1px 4px;border-radius:4px;background:#f2b705;color:#12161c;font-size:8px;font-weight:800;line-height:1.1;border:1px solid #12161c;box-shadow:0 1px 4px rgba(0,0,0,0.5);white-space:nowrap;">MUKA</div>`,
    iconSize: [30, 12],
    iconAnchor: [15, 6],
  });
}

export function FullMapModal({
  map,
  overrides,
  customRoads,
  customBuildings,
  pendingBuildingIds,
  loadingOsm,
  onSelectBuilding,
  onChangeCenter,
  boundary,
  onUpdateBoundary,
  canManageRoom = true,
  isFounder = false,
  founderName,
  localAnnouncement,
  onPostLocalAnnouncement,
  onCreateCustomRoad,
  onUpdateCustomRoad,
  onSetLocalRoadWidth,
  onDeleteCustomRoad,
  onCreateCustomBuilding,
  onUpdateCustomBuilding,
  onDeleteCustomBuilding,
  onResetWorld,
  playerX,
  playerZ,
  playerYaw,
  beaconTarget,
  activeThreat = null,
  objectiveText,
  distanceMeters,
  initialBuildTarget,
  initialEditBuildingId,
  initialEditRoadId,
  isAdmin = false,
  isGuest = false,
  authUserId = null,
  clientId = null,
  pendingCount = 0,
  onOpenAdminLogin,
  onClose,
}: FullMapModalProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const boundaryGroupRef = useRef<L.LayerGroup | null>(null);
  const draftLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const draftPolyRef = useRef<L.Polygon | null>(null);
  const draftGuideLineRef = useRef<L.Polyline | null>(null);
  const draftMoveMarkerRef = useRef<L.Marker | null>(null);
  const draftRotateMarkerRef = useRef<L.Marker | null>(null);
  const draftFrontBadgeRef = useRef<L.Marker | null>(null);
  const isDraggingDraftRef = useRef(false);
  const draftBuildingRef = useRef<DraftBuilding | null>(null);
  const playerMarkerRef = useRef<L.Marker | null>(null);
  const threatMarkerRef = useRef<L.Marker | null>(null);
  const threatLineRef = useRef<L.Polyline | null>(null);
  const threatKindRef = useRef<'maling' | 'preman' | null>(null);

  const initialEditTarget = initialEditBuildingId
    ? customBuildings.find((cb) => cb.id === initialEditBuildingId) ?? null
    : null;

  const [basemap, setBasemap] = useState<'satellite' | 'osm'>('osm');
  const [mode, setMode] = useState<BuilderMode>(() => {
    if (initialEditTarget) return 'place_building';
    if (!initialBuildTarget || initialBuildTarget === 'explore') return 'none';
    return initialBuildTarget === 'road' ? 'draw_road' : 'place_building';
  });

  // Road / Trotoar / Sungai drawing state
  const [draftPoints, setDraftPoints] = useState<Array<{ lat: number; lon: number }>>([]);
  const [draftBoundary, setDraftBoundary] = useState<TerritoryPoint[]>([]);
  const [draftRoadKind, setDraftRoadKind] = useState<CustomRoadKind>('gang_sedang');
  const [draftRoadName, setDraftRoadName] = useState('');
  const [draftRoadWidth, setDraftRoadWidth] = useState(5.2);
  const [draftRoadStyle, setDraftRoadStyle] = useState<TrotoarStyle>('standar');
  const [draftRoadColor, setDraftRoadColor] = useState<string>('');
  const [editingRoadColorId, setEditingRoadColorId] = useState<string | null>(
    () => initialEditRoadId ?? null
  );
  const [roadWidthDraft, setRoadWidthDraft] = useState<number | null>(null);
  useEffect(() => {
    if (initialEditRoadId) {
      setEditingRoadColorId(initialEditRoadId);
    }
  }, [initialEditRoadId]);
  useEffect(() => {
    setRoadWidthDraft(null);
  }, [editingRoadColorId]);

  // Building placement/edit state
  const [buildingShapeMode, setBuildingShapeMode] = useState<'rect' | 'polygon'>(() =>
    initialEditTarget?.polygon && initialEditTarget.polygon.length >= 3 ? 'polygon' : 'rect'
  );
  const [draftPolyPoints, setDraftPolyPoints] = useState<Array<{ lat: number; lon: number }>>(() =>
    initialEditTarget?.polygon ? initialEditTarget.polygon.map((p) => ({ ...p })) : []
  );
  const buildingShapeModeRef = useRef<'rect' | 'polygon'>(buildingShapeMode);
  buildingShapeModeRef.current = buildingShapeMode;
  const [draftBuilding, setDraftBuilding] = useState<DraftBuilding | null>(() =>
    initialEditTarget
      ? {
          editingId: initialEditTarget.id,
          lat: initialEditTarget.lat,
          lon: initialEditTarget.lon,
          label: initialEditTarget.label,
          kind: initialEditTarget.kind,
          width: initialEditTarget.width,
          depth: initialEditTarget.depth,
          height: initialEditTarget.height,
          rotDeg: initialEditTarget.rotDeg,
          polygon: initialEditTarget.polygon?.map((p) => ({ ...p })),
          imageUrl: initialEditTarget.imageUrl,
          style:
            (initialEditTarget.style as BridgeStyle | FacilityStyle | undefined) ??
            (initialEditTarget.kind === 'jembatan' ||
            initialEditTarget.kind === 'jembatan_penyeberangan'
              ? 'klasik'
              : 'standar'),
          color: initialEditTarget.color ?? '',
        }
      : null
  );
  draftBuildingRef.current = draftBuilding;
  const [nudgeStep, setNudgeStep] = useState<0.5 | 2 | 5 | 15>(0.5);
  const [lastKind, setLastKind] = useState<BuildingKind>(() => {
    if (initialEditTarget) return initialEditTarget.kind;
    if (initialBuildTarget && initialBuildTarget !== 'explore' && initialBuildTarget !== 'road') {
      return initialBuildTarget;
    }
    return 'house';
  });
  const [catalogCategory, setCatalogCategory] = useState<'semua' | CatalogCategoryId>('semua');
  const allCatalogModels = getAllCatalogModels();
  const [selectedCatalogId, setSelectedCatalogId] = useState<string>(() => {
    const raw = initialEditTarget?.style;
    if (initialEditTarget?.kind === 'aset_3d' && raw) {
      return raw.startsWith('glb:') ? raw.slice(4) : raw;
    }
    return allCatalogModels[0]?.id ?? 'joglo';
  });
  const selectedCatalogSpec = getCatalogModel(selectedCatalogId) ?? allCatalogModels[0];
  const filteredCatalogItems =
    catalogCategory === 'semua'
      ? allCatalogModels
      : allCatalogModels.filter((m) => m.category === catalogCategory);
  const [buildingKindQuery, setBuildingKindQuery] = useState('');
  const [buildingKindCategory, setBuildingKindCategory] = useState<BuildingCategoryId>('semua');
  const filteredKindOptions = KIND_OPTIONS.filter((opt) =>
    matchesBuildingFilter(opt, buildingKindCategory, buildingKindQuery)
  );

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showDemolishModal, setShowDemolishModal] = useState(false);
  const [showAnnouncementForm, setShowAnnouncementForm] = useState(false);
  const [announcementText, setAnnouncementText] = useState('');
  const [sendingAnnouncement, setSendingAnnouncement] = useState(false);

  const modeRef = useRef<BuilderMode>(mode);
  modeRef.current = mode;
  const boundaryRef = useRef<TerritoryPoint[] | undefined>(boundary);
  boundaryRef.current = boundary;
  const isAdminRef = useRef<boolean>(isAdmin);
  isAdminRef.current = isAdmin;
  const onSelectRef = useRef(onSelectBuilding);
  onSelectRef.current = onSelectBuilding;
  const onChangeCenterRef = useRef(onChangeCenter);
  onChangeCenterRef.current = onChangeCenter;

  const openEditBuilding = (cb: CustomBuilding) => {
    if (isGuest) {
      setFormError(
        'Mode Tamu hanya bisa melihat peta & keliling. Masuk dengan akun Google untuk mengubah atau menghancurkan bangunan.'
      );
      return;
    }
    setFormError(null);
    setConfirmReset(false);
    setDraftPoints([]);
    setDraftRoadName('');
    const hasPoly = Array.isArray(cb.polygon) && cb.polygon.length >= 3;
    setBuildingShapeMode(hasPoly ? 'polygon' : 'rect');
    setDraftPolyPoints(hasPoly ? cb.polygon!.map((p) => ({ ...p })) : []);
    setDraftBuilding({
      editingId: cb.id,
      lat: cb.lat,
      lon: cb.lon,
      label: cb.label,
      kind: cb.kind,
      width: cb.width,
      depth: cb.depth,
      height: cb.height,
      rotDeg: cb.rotDeg,
      polygon: hasPoly ? cb.polygon!.map((p) => ({ ...p })) : undefined,
      imageUrl: cb.imageUrl,
      style:
        (cb.style as BridgeStyle | FacilityStyle | undefined) ??
        (cb.kind === 'jembatan' || cb.kind === 'jembatan_penyeberangan' ? 'klasik' : 'standar'),
      color: cb.color ?? '',
    });
    setMode('place_building');
    if (cb.width >= 50 || cb.depth >= 50) {
      setNudgeStep(5);
    }
    const lmap = leafletRef.current;
    if (lmap) {
      if (cb.width >= 40 || cb.depth >= 40) {
        const halfLat = Math.max(cb.depth, 30) / 2 / 111320;
        const halfLon = Math.max(cb.width, 30) / 2 / (111320 * Math.cos((cb.lat * Math.PI) / 180));
        lmap.fitBounds(
          [
            [cb.lat - halfLat * 1.45, cb.lon - halfLon * 1.45],
            [cb.lat + halfLat * 1.45, cb.lon + halfLon * 1.45],
          ],
          { animate: true, padding: [60, 60], maxZoom: 19 }
        );
      } else {
        lmap.panTo([cb.lat, cb.lon], { animate: true });
      }
    }
  };
  const fitDraftBuildingInView = (target: DraftBuilding) => {
    const lmap = leafletRef.current;
    if (!lmap) return;
    const halfLat = Math.max(target.depth, 24) / 2 / 111320;
    const halfLon = Math.max(target.width, 24) / 2 / (111320 * Math.cos((target.lat * Math.PI) / 180));
    lmap.fitBounds(
      [
        [target.lat - halfLat * 1.5, target.lon - halfLon * 1.5],
        [target.lat + halfLat * 1.5, target.lon + halfLon * 1.5],
      ],
      { animate: true, padding: [56, 56], maxZoom: 19 }
    );
  };
  const onEditCustomBuildingRef = useRef(openEditBuilding);
  onEditCustomBuildingRef.current = openEditBuilding;

  const handleMapTap = (lat: number, lon: number) => {
    setFormError(null);
    setConfirmReset(false);
    if (modeRef.current === 'pick_center') {
      setMode('none');
      onChangeCenterRef.current(lat, lon);
      return;
    }
    if (modeRef.current === 'edit_boundary') {
      if (draftBoundary.length >= MAX_BOUNDARY_POINTS) {
        setFormError(`Maksimal ${MAX_BOUNDARY_POINTS} titik sudut batas.`);
        return;
      }
      setDraftBoundary((prev) =>
        prev.length >= MAX_BOUNDARY_POINTS ? prev : [...prev, { lat, lon }]
      );
      return;
    }
    const activeBounds = boundaryRef.current;
    if (
      !isAdminRef.current &&
      (modeRef.current === 'draw_road' || modeRef.current === 'place_building') &&
      activeBounds &&
      activeBounds.length >= MIN_BOUNDARY_POINTS &&
      !isPointInsideBoundary({ lat, lon }, activeBounds)
    ) {
      setFormError(
        'Di luar garis batas wilayah! Pilih titik di dalam garis atau revisi lewat tombol Batas.'
      );
      return;
    }
    if (modeRef.current === 'draw_road') {
      setDraftPoints((prev) => (prev.length >= 30 ? prev : [...prev, { lat, lon }]));
      return;
    }
    if (modeRef.current === 'place_building') {
      if (buildingShapeModeRef.current === 'polygon') {
        setDraftPolyPoints((prev) => {
          if (prev.length >= 24) {
            setFormError('Maksimal 24 titik sudut untuk garis bangunan.');
            return prev;
          }
          const nextPts = [...prev, { lat, lon }];
          if (nextPts.length >= 1) {
            const metrics = computePolygonMetrics(nextPts);
            setDraftBuilding((cur) => {
              if (cur) {
                return {
                  ...cur,
                  lat: metrics.lat,
                  lon: metrics.lon,
                  width: nextPts.length >= 2 ? metrics.width : cur.width,
                  depth: nextPts.length >= 2 ? metrics.depth : cur.depth,
                  polygon: nextPts.length >= 3 ? nextPts : undefined,
                };
              }
              const opt = KIND_OPTIONS.find((k) => k.id === lastKind) ?? KIND_OPTIONS[0];
              const catSpec = lastKind === 'aset_3d' ? selectedCatalogSpec : undefined;
              const size = catSpec
                ? { width: catSpec.width, depth: catSpec.depth }
                : getDefaultSizeForKind(lastKind);
              return {
                editingId: null,
                lat: metrics.lat,
                lon: metrics.lon,
                label:
                  catSpec?.label ??
                  (isCommercialKind(lastKind)
                    ? COMMERCIAL_META[lastKind].defaultLabel
                    : lastKind === 'minimarket'
                      ? 'Indomaret'
                      : lastKind === 'rumah_pemain'
                        ? 'Rumah Anda'
                        : ''),
                kind: lastKind,
                width: nextPts.length >= 2 ? metrics.width : size.width,
                depth: nextPts.length >= 2 ? metrics.depth : size.depth,
                height: catSpec ? catSpec.height : opt.defaultH,
                rotDeg: 0,
                polygon: nextPts.length >= 3 ? nextPts : undefined,
                ...(catSpec ? { style: `glb:${catSpec.id}` } : {}),
              };
            });
          }
          return nextPts;
        });
        return;
      }
      setDraftBuilding((prev) => {
        if (prev) {
          return { ...prev, lat, lon };
        }
        const opt = KIND_OPTIONS.find((k) => k.id === lastKind) ?? KIND_OPTIONS[0];
        const catSpec = lastKind === 'aset_3d' ? selectedCatalogSpec : undefined;
        const size = catSpec
          ? { width: catSpec.width, depth: catSpec.depth }
          : getDefaultSizeForKind(lastKind);
        return {
          editingId: null,
          lat,
          lon,
          label:
            catSpec?.label ??
            (isCommercialKind(lastKind)
              ? COMMERCIAL_META[lastKind].defaultLabel
              : lastKind === 'minimarket'
                ? 'Indomaret'
                : lastKind === 'rumah_pemain'
                  ? 'Rumah Anda'
                  : ''),
          kind: lastKind,
          width: size.width,
          depth: size.depth,
          height: catSpec ? catSpec.height : opt.defaultH,
          rotDeg: 0,
          ...(catSpec ? { style: `glb:${catSpec.id}` } : {}),
        };
      });
    }
  };
  const onMapTapRef = useRef(handleMapTap);
  onMapTapRef.current = handleMapTap;

  // Leaflet map initialization
  useEffect(() => {
    if (!mapElRef.current || leafletRef.current) return;

    const initialCenter: [number, number] = initialEditTarget
      ? [initialEditTarget.lat, initialEditTarget.lon]
      : localToLatLon(playerX, playerZ, map.center);
    const lmap = L.map(mapElRef.current, {
      center: initialCenter,
      zoom: initialEditTarget ? 20 : 19,
      minZoom: 15,
      maxZoom: 20,
      zoomControl: false,
      attributionControl: true,
    });

    const initialLayer =
      basemap === 'satellite'
        ? L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            { maxZoom: 20, maxNativeZoom: 19, attribution: '© Esri · OSM' }
          )
        : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 20,
            maxNativeZoom: 19,
            attribution: '© OpenStreetMap',
          });
    initialLayer.addTo(lmap);
    tileLayerRef.current = initialLayer;

    const group = L.layerGroup().addTo(lmap);
    overlayGroupRef.current = group;

    const bGroup = L.layerGroup().addTo(lmap);
    boundaryGroupRef.current = bGroup;

    const draftGroup = L.layerGroup().addTo(lmap);
    draftLayerGroupRef.current = draftGroup;

    lmap.on('click', (ev: L.LeafletMouseEvent) => {
      if (isDraggingDraftRef.current) return;
      if (modeRef.current !== 'none') {
        onMapTapRef.current(
          Math.round(ev.latlng.lat * 1000000) / 1000000,
          Math.round(ev.latlng.lng * 1000000) / 1000000
        );
      }
    });

    leafletRef.current = lmap;
    const resizeTimer = window.setTimeout(() => lmap.invalidateSize(), 80);

    return () => {
      window.clearTimeout(resizeTimer);
      lmap.remove();
      leafletRef.current = null;
      tileLayerRef.current = null;
      overlayGroupRef.current = null;
      boundaryGroupRef.current = null;
      draftLayerGroupRef.current = null;
      draftPolyRef.current = null;
      draftGuideLineRef.current = null;
      draftMoveMarkerRef.current = null;
      draftRotateMarkerRef.current = null;
      draftFrontBadgeRef.current = null;
      playerMarkerRef.current = null;
      threatMarkerRef.current = null;
      threatLineRef.current = null;
      threatKindRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const lmap = leafletRef.current;
    if (!lmap) return;
    if (tileLayerRef.current) lmap.removeLayer(tileLayerRef.current);
    const layer =
      basemap === 'satellite'
        ? L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            { maxZoom: 20, maxNativeZoom: 19, attribution: '© Esri · OSM' }
          )
        : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 20,
            maxNativeZoom: 19,
            attribution: '© OpenStreetMap',
          });
    layer.addTo(lmap);
    tileLayerRef.current = layer;
  }, [basemap]);

  // Leaflet overlays
  useEffect(() => {
    const group = overlayGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // Subtle overlay of loaded real base roads so players can see alignment with the map
    for (const r of map.roads) {
      if (
        r.kind === 'custom_gang' ||
        r.kind === 'jalan_raya' ||
        r.kind === 'gang_sedang' ||
        r.kind === 'gang_kecil' ||
        r.kind === 'trotoar' ||
        r.kind === 'sungai' ||
        r.kind === 'saluran_air' ||
        r.points.length < 2
      ) {
        continue;
      }
      const isBaseSelected = editingRoadColorId === r.id;
      const basePoly = L.polyline(
        r.points.map((pt) => localToLatLon(pt.x, pt.z, map.center)),
        {
          color: isBaseSelected ? '#fde047' : '#38bdf8',
          weight: Math.max(isBaseSelected ? 5 : 2.5, r.width * (isBaseSelected ? 0.95 : 0.55)),
          opacity: isBaseSelected ? 0.95 : 0.52,
          interactive: Boolean(onSetLocalRoadWidth),
        }
      ).addTo(group);
      if (onSetLocalRoadWidth) {
        basePoly.on('click', (ev) => {
          if (modeRef.current !== 'none') return;
          L.DomEvent.stopPropagation(ev);
          setEditingRoadColorId((prev) => (prev === r.id ? null : r.id));
        });
      }
    }

    for (const cr of customRoads) {
      if (cr.points.length < 2) continue;
      const rk = cr.kind ?? 'gang_sedang';
      const isSelected = editingRoadColorId === cr.id;
      const coords = cr.points.map((pt) => [pt.lat, pt.lon] as [number, number]);
      const baseColor =
        rk === 'sungai'
          ? '#0c4a6e'
          : rk === 'saluran_air'
            ? '#155e75'
            : rk === 'trotoar'
              ? '#64748b'
              : rk === 'gang_kecil'
                ? '#78350f'
                : rk === 'jalan_raya'
                  ? '#0f172a'
                  : '#1e293b';
      const mainColor =
        rk === 'sungai'
          ? '#0ea5e9'
          : rk === 'saluran_air'
            ? '#22d3ee'
            : rk === 'trotoar'
              ? '#f1f5f9'
              : rk === 'gang_kecil'
                ? '#d6bfa1'
                : rk === 'jalan_raya'
                  ? '#475569'
                  : '#cbd5e1';

      if (isSelected) {
        L.polyline(coords, {
          color: '#fde047',
          weight: Math.max(10, cr.width * 1.9 + 4),
          opacity: 0.72,
          interactive: false,
        }).addTo(group);
      }
      L.polyline(coords, {
        color: baseColor,
        weight: Math.max(rk === 'trotoar' || rk === 'saluran_air' ? 5 : 7, cr.width * 1.4),
        opacity: 0.8,
        interactive: false,
      }).addTo(group);
      const line = L.polyline(coords, {
        color:
          rk !== 'sungai' && rk !== 'saluran_air' && cr.color
            ? cr.color
            : mainColor,
        weight: Math.max(rk === 'trotoar' || rk === 'saluran_air' ? 3 : 4.5, cr.width),
        dashArray: rk === 'gang_kecil' ? '6,4' : rk === 'saluran_air' ? '5,4' : undefined,
        opacity: 0.94,
        interactive: true,
      }).addTo(group);
      line.on('click', (ev) => {
        if (modeRef.current !== 'none') return;
        L.DomEvent.stopPropagation(ev);
        setEditingRoadColorId((prev) => (prev === cr.id ? null : cr.id));
      });
      if (rk === 'jalan_raya') {
        L.polyline(coords, {
          color: '#fef08a',
          weight: 1.5,
          dashArray: '6,6',
          opacity: 0.95,
          interactive: false,
        }).addTo(group);
      }
      if (cr.name) {
        line.bindTooltip(cr.name, { permanent: true, direction: 'center', className: 'dinoyo-map-label' });
      }
    }

    for (const b of map.buildings) {
      if (b.polygon.length < 3 || draftBuilding?.editingId === b.id) continue;
      const ov = overrides[b.id];
      const kind = ov?.kind ?? b.suggestedKind ?? 'house';
      const latlngs = b.polygon.map((p) => localToLatLon(p.x, p.z, map.center));
      const landmarkPalette: Record<string, string> = {
        masjid: '#10b981',
        kampus: '#0d9488',
        dome: '#0284c7',
        mall: '#f59e0b',
        pasar: '#f97316',
        sekolah: '#6366f1',
        ibadah: '#a855f7',
      };
      const isZone = !ov && Boolean(b.landmarkType) && b.height < 1;
      const color =
        ov?.color
          ? ov.color
          : !ov && b.landmarkType
            ? landmarkPalette[b.landmarkType] ?? '#94a3b8'
            : KIND_COLOR[kind] ?? '#94a3b8';

      const poly = L.polygon(latlngs, {
        color,
        weight: isZone ? 2.5 : 2,
        dashArray: isZone ? '6,5' : undefined,
        fillColor: color,
        fillOpacity: isZone ? 0.16 : 0.42,
      });

      poly.on('click', (ev) => {
        if (modeRef.current !== 'none') {
          L.DomEvent.stopPropagation(ev);
          onMapTapRef.current(
            Math.round(ev.latlng.lat * 1000000) / 1000000,
            Math.round(ev.latlng.lng * 1000000) / 1000000
          );
          return;
        }
        const cb = customBuildings.find((item) => item.id === b.id);
        if (cb) {
          L.DomEvent.stopPropagation(ev);
          onEditCustomBuildingRef.current(cb);
          return;
        }
        onSelectRef.current(b);
      });

      const labelText = ov?.label || b.name;
      if (labelText) {
        poly.bindTooltip(labelText, {
          permanent: true,
          direction: 'center',
          className: 'dinoyo-map-label',
        });
      }
      poly.addTo(group);
    }

    if (draftPoints.length >= 2) {
      L.polyline(
        draftPoints.map((pt) => [pt.lat, pt.lon] as [number, number]),
        { color: '#f2b705', weight: 5, dashArray: '6,5' }
      ).addTo(group);
    }
    draftPoints.forEach((pt, idx) => {
      L.marker([pt.lat, pt.lon], {
        icon: makeBadgeIcon(String(idx + 1), '#f2b705', 18),
        interactive: false,
      }).addTo(group);
    });

    if (beaconTarget) {
      const pLatLng = localToLatLon(playerX, playerZ, map.center);
      const tLatLng = localToLatLon(beaconTarget.x, beaconTarget.z, map.center);
      L.polyline([pLatLng, tLatLng], { color: '#f2b705', weight: 3, dashArray: '6,6' }).addTo(group);
    }
  }, [map, overrides, customRoads, customBuildings, draftPoints, draftBuilding?.editingId, beaconTarget, playerX, playerZ, editingRoadColorId, onSetLocalRoadWidth]);

  // Dedicated territory boundary polygon & live draggable editor layer
  useEffect(() => {
    const bGroup = boundaryGroupRef.current;
    if (!bGroup) return;
    bGroup.clearLayers();

    if (mode === 'edit_boundary') {
      if (draftBoundary.length >= 3) {
        L.polygon(
          draftBoundary.map((p) => [p.lat, p.lon] as [number, number]),
          {
            color: '#f2b705',
            weight: 3,
            dashArray: '8 5',
            fillColor: '#f2b705',
            fillOpacity: 0.14,
            interactive: false,
          }
        ).addTo(bGroup);
      } else if (draftBoundary.length === 2) {
        L.polyline(
          draftBoundary.map((p) => [p.lat, p.lon] as [number, number]),
          { color: '#f2b705', weight: 3, dashArray: '6 5', interactive: false }
        ).addTo(bGroup);
      }

      draftBoundary.forEach((pt, idx) => {
        const icon = L.divIcon({
          className: '',
          html: `<div style="width:22px;height:22px;border-radius:9999px;background:#12161c;border:2.5px solid #f2b705;color:#fcd34d;font-size:10px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.65);cursor:grab;">${idx + 1}</div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });
        const m = L.marker([pt.lat, pt.lon], {
          icon,
          draggable: true,
          zIndexOffset: 1150,
        }).addTo(bGroup);
        m.on('dragstart', () => {
          isDraggingDraftRef.current = true;
        });
        m.on('dragend', () => {
          isDraggingDraftRef.current = false;
          const ll = m.getLatLng();
          const lat = Math.round(ll.lat * 1000000) / 1000000;
          const lon = Math.round(ll.lng * 1000000) / 1000000;
          setDraftBoundary((prev) => prev.map((item, i) => (i === idx ? { lat, lon } : item)));
          setFormError(null);
        });
        m.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
        });
      });
      return;
    }

    if (boundary && boundary.length >= MIN_BOUNDARY_POINTS) {
      L.polygon(
        boundary.map((p) => [p.lat, p.lon] as [number, number]),
        {
          color: '#f2b705',
          weight: 2.5,
          dashArray: '8 6',
          fillColor: '#f2b705',
          fillOpacity: 0.06,
          interactive: false,
        }
      ).addTo(bGroup);
    }
  }, [boundary, mode, draftBoundary]);

  // Dedicated interactive draft building layer with live draggable Move & Rotate handles
  useEffect(() => {
    const draftGroup = draftLayerGroupRef.current;
    if (!draftGroup) return;

    const updateVisuals = (db: DraftBuilding) => {
      const color = KIND_COLOR[db.kind] ?? '#f2b705';
      const coords = buildRotatedLatLonPoly(db.lat, db.lon, db.width, db.depth, db.rotDeg).map(
        (c) => [c.lat, c.lng] as [number, number]
      );
      const handleLatLng = getFrontHandleLatLng(db.lat, db.lon, db.depth, db.rotDeg);
      const frontEdgeMid: [number, number] = [
        (coords[2][0] + coords[3][0]) / 2,
        (coords[2][1] + coords[3][1]) / 2,
      ];

      draftPolyRef.current?.setLatLngs(coords);
      draftPolyRef.current?.setStyle({
        fillColor: color,
        fillOpacity: db.width >= 50 || db.depth >= 50 ? 0.24 : 0.48,
      });
      draftGuideLineRef.current?.setLatLngs([[db.lat, db.lon], handleLatLng]);
      draftFrontBadgeRef.current?.setLatLng(frontEdgeMid);
    };

    if (!draftBuilding && !(mode === 'place_building' && buildingShapeMode === 'polygon' && draftPolyPoints.length > 0)) {
      draftGroup.clearLayers();
      draftPolyRef.current = null;
      draftGuideLineRef.current = null;
      draftMoveMarkerRef.current = null;
      draftRotateMarkerRef.current = null;
      draftFrontBadgeRef.current = null;
      return;
    }

    if (mode === 'place_building' && buildingShapeMode === 'polygon') {
      draftGroup.clearLayers();
      draftPolyRef.current = null;
      draftGuideLineRef.current = null;
      draftMoveMarkerRef.current = null;
      draftRotateMarkerRef.current = null;
      draftFrontBadgeRef.current = null;
      const color = KIND_COLOR[draftBuilding?.kind ?? lastKind] ?? '#4ade80';
      if (draftPolyPoints.length >= 3) {
        L.polygon(
          draftPolyPoints.map((p) => [p.lat, p.lon] as [number, number]),
          {
            color: '#4ade80',
            weight: 3,
            dashArray: '6,4',
            fillColor: color,
            fillOpacity: 0.45,
            interactive: false,
          }
        ).addTo(draftGroup);
      } else if (draftPolyPoints.length === 2) {
        L.polyline(
          draftPolyPoints.map((p) => [p.lat, p.lon] as [number, number]),
          { color: '#4ade80', weight: 3, dashArray: '6,4', interactive: false }
        ).addTo(draftGroup);
      }
      draftPolyPoints.forEach((pt, idx) => {
        const vm = L.marker([pt.lat, pt.lon], {
          icon: makeBadgeIcon(String(idx + 1), '#4ade80', 22),
          draggable: true,
          zIndexOffset: 1280,
        }).addTo(draftGroup);
        vm.on('dragend', () => {
          const ll = vm.getLatLng();
          const nLat = Math.round(ll.lat * 1000000) / 1000000;
          const nLon = Math.round(ll.lng * 1000000) / 1000000;
          const activeBounds = boundaryRef.current;
          if (
            !isAdminRef.current &&
            activeBounds &&
            activeBounds.length >= MIN_BOUNDARY_POINTS &&
            !isPointInsideBoundary({ lat: nLat, lon: nLon }, activeBounds)
          ) {
            setFormError('Titik sudut bangunan tidak boleh keluar dari batas wilayah.');
            vm.setLatLng([pt.lat, pt.lon]);
            return;
          }
          setFormError(null);
          setDraftPolyPoints((prev) => {
            const nextPts = prev.map((item, i) => (i === idx ? { lat: nLat, lon: nLon } : item));
            if (nextPts.length >= 2) {
              const metrics = computePolygonMetrics(nextPts);
              setDraftBuilding((cur) =>
                cur
                  ? {
                      ...cur,
                      lat: metrics.lat,
                      lon: metrics.lon,
                      width: metrics.width,
                      depth: metrics.depth,
                      polygon: nextPts.length >= 3 ? nextPts : undefined,
                    }
                  : null
              );
            }
            return nextPts;
          });
        });
        vm.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
        });
      });
      return;
    }

    if (!draftBuilding) return;
    if (isDraggingDraftRef.current) return;

    const color = KIND_COLOR[draftBuilding.kind] ?? '#f2b705';
    const coords = buildRotatedLatLonPoly(
      draftBuilding.lat,
      draftBuilding.lon,
      draftBuilding.width,
      draftBuilding.depth,
      draftBuilding.rotDeg
    ).map((c) => [c.lat, c.lng] as [number, number]);
    const handleLatLng = getFrontHandleLatLng(
      draftBuilding.lat,
      draftBuilding.lon,
      draftBuilding.depth,
      draftBuilding.rotDeg
    );
    const frontEdgeMid: [number, number] = [
      (coords[2][0] + coords[3][0]) / 2,
      (coords[2][1] + coords[3][1]) / 2,
    ];

    if (!draftPolyRef.current) {
      const poly = L.polygon(coords, {
        color: '#f2b705',
        weight: 3,
        fillColor: color,
        fillOpacity: draftBuilding.width >= 50 || draftBuilding.depth >= 50 ? 0.24 : 0.48,
        interactive: false,
      }).addTo(draftGroup);
      draftPolyRef.current = poly;

      const guide = L.polyline([[draftBuilding.lat, draftBuilding.lon], handleLatLng], {
        color: '#f2b705',
        weight: 2.5,
        dashArray: '4,4',
        interactive: false,
      }).addTo(draftGroup);
      draftGuideLineRef.current = guide;

      const frontBadge = L.marker(frontEdgeMid, {
        icon: makeFrontEdgeDotIcon(),
        interactive: false,
        zIndexOffset: 1100,
      }).addTo(draftGroup);
      draftFrontBadgeRef.current = frontBadge;

      const moveMarker = L.marker([draftBuilding.lat, draftBuilding.lon], {
        icon: makeMoveHandleIcon(),
        draggable: true,
        zIndexOffset: 1400,
      }).addTo(draftGroup);

      let dragStartDraft: DraftBuilding | null = null;
      moveMarker.on('dragstart', () => {
        isDraggingDraftRef.current = true;
        dragStartDraft = draftBuildingRef.current ? { ...draftBuildingRef.current } : null;
      });
      moveMarker.on('drag', (ev) => {
        const cur = draftBuildingRef.current;
        if (!cur) return;
        const ll = (ev as L.LeafletEvent & { latlng: L.LatLng }).latlng;
        const nextLat = Math.round(ll.lat * 1000000) / 1000000;
        const nextLon = Math.round(ll.lng * 1000000) / 1000000;
        const nextDraft = { ...cur, lat: nextLat, lon: nextLon };
        draftBuildingRef.current = nextDraft;
        updateVisuals(nextDraft);
        const rotPos = getFrontHandleLatLng(nextLat, nextLon, cur.depth, cur.rotDeg);
        draftRotateMarkerRef.current?.setLatLng(rotPos);
      });
      moveMarker.on('dragend', () => {
        isDraggingDraftRef.current = false;
        const ll = moveMarker.getLatLng();
        const nextLat = Math.round(ll.lat * 1000000) / 1000000;
        const nextLon = Math.round(ll.lng * 1000000) / 1000000;
        const activeBounds = boundaryRef.current;
        if (
          !isAdminRef.current &&
          activeBounds &&
          activeBounds.length >= MIN_BOUNDARY_POINTS &&
          !isPointInsideBoundary({ lat: nextLat, lon: nextLon }, activeBounds)
        ) {
          setFormError(
            'Bangunan tidak boleh keluar dari garis batas wilayah! Geser kembali ke dalam.'
          );
          const restore = dragStartDraft;
          if (restore) {
            draftBuildingRef.current = restore;
            moveMarker.setLatLng([restore.lat, restore.lon]);
            updateVisuals(restore);
            draftRotateMarkerRef.current?.setLatLng(
              getFrontHandleLatLng(restore.lat, restore.lon, restore.depth, restore.rotDeg)
            );
          }
          dragStartDraft = null;
          return;
        }
        dragStartDraft = null;
        setFormError(null);
        setDraftBuilding((prev) => (prev ? { ...prev, lat: nextLat, lon: nextLon } : null));
      });
      moveMarker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
      });
      draftMoveMarkerRef.current = moveMarker;

      const rotMarker = L.marker(handleLatLng, {
        icon: makeRotateHandleIcon(),
        draggable: true,
        zIndexOffset: 1450,
      }).addTo(draftGroup);

      const computeDegFromHandle = (hLat: number, hLng: number, cur: DraftBuilding) => {
        const latScale = 111320;
        const lonScale = 111320 * Math.cos((cur.lat * Math.PI) / 180);
        const dx = (hLng - cur.lon) * lonScale;
        const dz = -(hLat - cur.lat) * latScale;
        return ((Math.round((Math.atan2(-dx, dz) * 180) / Math.PI) % 360) + 360) % 360;
      };

      rotMarker.on('dragstart', () => {
        isDraggingDraftRef.current = true;
      });
      rotMarker.on('drag', (ev) => {
        const cur = draftBuildingRef.current;
        if (!cur) return;
        const ll = (ev as L.LeafletEvent & { latlng: L.LatLng }).latlng;
        const nextRot = computeDegFromHandle(ll.lat, ll.lng, cur);
        const nextDraft = { ...cur, rotDeg: nextRot };
        draftBuildingRef.current = nextDraft;
        updateVisuals(nextDraft);
      });
      rotMarker.on('dragend', () => {
        isDraggingDraftRef.current = false;
        const cur = draftBuildingRef.current;
        if (!cur) return;
        const ll = rotMarker.getLatLng();
        const nextRot = computeDegFromHandle(ll.lat, ll.lng, cur);
        const snappedPos = getFrontHandleLatLng(cur.lat, cur.lon, cur.depth, nextRot);
        rotMarker.setLatLng(snappedPos);
        setDraftBuilding((prev) => (prev ? { ...prev, rotDeg: nextRot } : null));
      });
      rotMarker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
      });
      draftRotateMarkerRef.current = rotMarker;
    } else {
      updateVisuals(draftBuilding);
      draftMoveMarkerRef.current?.setLatLng([draftBuilding.lat, draftBuilding.lon]);
      draftRotateMarkerRef.current?.setLatLng(handleLatLng);
    }
  }, [draftBuilding, mode, buildingShapeMode, draftPolyPoints, lastKind]);

  useEffect(() => {
    const lmap = leafletRef.current;
    if (!lmap) return;
    const latlng = localToLatLon(playerX, playerZ, map.center);
    if (!playerMarkerRef.current) {
      playerMarkerRef.current = L.marker(latlng, {
        icon: makePlayerIcon(playerYaw),
        zIndexOffset: 1000,
        interactive: false,
      }).addTo(lmap);
    } else {
      playerMarkerRef.current.setLatLng(latlng);
      playerMarkerRef.current.setIcon(makePlayerIcon(playerYaw));
    }
  }, [map.center, playerX, playerZ, playerYaw]);

  // Glowing live marker + dashed tracking line for active maling/preman
  useEffect(() => {
    const lmap = leafletRef.current;
    if (!lmap) return;
    if (!activeThreat) {
      if (threatMarkerRef.current) {
        lmap.removeLayer(threatMarkerRef.current);
        threatMarkerRef.current = null;
      }
      if (threatLineRef.current) {
        lmap.removeLayer(threatLineRef.current);
        threatLineRef.current = null;
      }
      threatKindRef.current = null;
      return;
    }

    const tLatLng = localToLatLon(activeThreat.x, activeThreat.z, map.center);
    const pLatLng = localToLatLon(playerX, playerZ, map.center);
    const color = activeThreat.kind === 'maling' ? '#ef4444' : '#f97316';

    if (!threatLineRef.current) {
      threatLineRef.current = L.polyline([pLatLng, tLatLng], {
        color,
        weight: 2.5,
        opacity: 0.85,
        dashArray: '6, 6',
        interactive: false,
      }).addTo(lmap);
    } else {
      threatLineRef.current.setLatLngs([pLatLng, tLatLng]);
      threatLineRef.current.setStyle({ color });
    }

    if (!threatMarkerRef.current) {
      threatMarkerRef.current = L.marker(tLatLng, {
        icon: makeThreatIcon(activeThreat.kind),
        zIndexOffset: 1200,
        interactive: false,
      }).addTo(lmap);
      threatKindRef.current = activeThreat.kind;
    } else {
      threatMarkerRef.current.setLatLng(tLatLng);
      if (threatKindRef.current !== activeThreat.kind) {
        threatMarkerRef.current.setIcon(makeThreatIcon(activeThreat.kind));
        threatKindRef.current = activeThreat.kind;
      }
    }
  }, [map.center, activeThreat, playerX, playerZ]);

  const clearDrafts = () => {
    setDraftPoints([]);
    setDraftPolyPoints([]);
    setBuildingShapeMode('rect');
    setDraftRoadName('');
    setDraftBuilding(null);
    setFormError(null);
    setConfirmReset(false);
  };

  const toggleMode = (target: BuilderMode) => {
    if (isGuest) {
      setFormError(
        'Mode Tamu hanya bisa melihat peta & keliling. Masuk dengan akun Google untuk membangun atau mengubah wilayah.'
      );
      return;
    }
    clearDrafts();
    setMode((prev) => {
      const next = prev === target ? 'none' : target;
      if (next === 'edit_boundary') {
        setDraftBoundary(boundary ? boundary.map((p) => ({ ...p })) : []);
      }
      return next;
    });
  };

  const handleRecenter = () => {
    const lmap = leafletRef.current;
    if (!lmap) return;
    lmap.setView(localToLatLon(playerX, playerZ, map.center), 19, { animate: true });
  };

  const handleCycleLayer = () => {
    setBasemap((b) => (b === 'osm' ? 'satellite' : 'osm'));
  };

  const handleSaveDraftRoad = async () => {
    const cleanName = draftRoadName.trim();
    const meta = ROAD_KIND_META[draftRoadKind];
    if (!cleanName) {
      setFormError(`Isi nama terlebih dahulu (${meta.placeholder}).`);
      return;
    }
    if (draftPoints.length < 2) {
      setFormError('Ketuk minimal 2 titik di peta untuk membentuk garis.');
      return;
    }
    if (
      !isAdmin &&
      boundary &&
      boundary.length >= MIN_BOUNDARY_POINTS &&
      !arePointsInsideBoundary(draftPoints, boundary)
    ) {
      setFormError('Semua titik jalur harus berada di dalam garis batas wilayah.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const err = await onCreateCustomRoad({
        name: cleanName,
        kind: draftRoadKind,
        width: draftRoadWidth,
        ...(draftRoadKind === 'trotoar' ? { style: draftRoadStyle } : {}),
        ...(draftRoadKind !== 'sungai' && draftRoadKind !== 'saluran_air' && draftRoadColor
          ? { color: draftRoadColor }
          : {}),
        points: draftPoints,
      });
      if (err) {
        setFormError(err);
        return;
      }
      clearDrafts();
      setMode('none');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBoundary = async (nextBoundary: TerritoryPoint[] | null) => {
    if (!onUpdateBoundary) return;
    if (nextBoundary && nextBoundary.length < MIN_BOUNDARY_POINTS) {
      setFormError(`Garis batas butuh minimal ${MIN_BOUNDARY_POINTS} titik sudut.`);
      return;
    }
    if (nextBoundary && !isAdmin) {
      const tier = getTerritoryTierInfo(customBuildings.length);
      const area = computeBoundaryAreaM2(nextBoundary);
      if (area > tier.maxAreaM2) {
        setFormError(
          tier.unlocked
            ? `Luas batas (${formatAreaLabel(area)}) melebihi maksimal ${formatAreaLabel(tier.maxAreaM2)}.`
            : `Luas batas (${formatAreaLabel(area)}) melebihi batas awal ${formatAreaLabel(tier.maxAreaM2)}. Bangun ${tier.targetBuildings - tier.currentBuildings} bangunan lagi untuk membuka perluasan!`
        );
        return;
      }
    }
    setSaving(true);
    setFormError(null);
    try {
      const err = await onUpdateBoundary(nextBoundary);
      if (err) {
        setFormError(err);
        return;
      }
      clearDrafts();
      setMode('none');
    } finally {
      setSaving(false);
    }
  };

  const handleSendLocalAnnouncement = async () => {
    if (!onPostLocalAnnouncement) return;
    const clean = announcementText.trim();
    if (!clean) {
      setFormError('Tulis isi pengumuman terlebih dahulu.');
      return;
    }
    setSendingAnnouncement(true);
    setFormError(null);
    try {
      const err = await onPostLocalAnnouncement(clean);
      if (err) {
        setFormError(err);
        return;
      }
      setAnnouncementText('');
      setShowAnnouncementForm(false);
    } finally {
      setSendingAnnouncement(false);
    }
  };

  const handleSaveDraftBuilding = async () => {
    if (!draftBuilding) {
      setFormError('Ketuk lokasi bangunan di peta terlebih dahulu.');
      return;
    }
    if (
      !isAdmin &&
      boundary &&
      boundary.length >= MIN_BOUNDARY_POINTS &&
      !isPointInsideBoundary({ lat: draftBuilding.lat, lon: draftBuilding.lon }, boundary)
    ) {
      setFormError(
        'Bangunan tidak boleh di luar garis batas wilayah! Geser ke dalam atau revisi Batas.'
      );
      return;
    }
    if (buildingShapeMode === 'polygon' && draftPolyPoints.length < 3) {
      setFormError('Mode Gambar Garis butuh minimal 3 titik sudut di peta.');
      return;
    }
    const activePoly =
      buildingShapeMode === 'polygon' && draftPolyPoints.length >= 3
        ? draftPolyPoints
        : undefined;
    if (
      !isAdmin &&
      activePoly &&
      boundary &&
      boundary.length >= MIN_BOUNDARY_POINTS &&
      !arePointsInsideBoundary(activePoly, boundary)
    ) {
      setFormError('Semua titik garis bangunan harus berada di dalam garis batas wilayah.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const cleanLabel = draftBuilding.label.trim();
      const metrics = activePoly ? computePolygonMetrics(activePoly) : null;
      const saveLat = metrics ? metrics.lat : draftBuilding.lat;
      const saveLon = metrics ? metrics.lon : draftBuilding.lon;
      const saveW = metrics ? metrics.width : draftBuilding.width;
      const saveD = metrics ? metrics.depth : draftBuilding.depth;
      const err = draftBuilding.editingId
        ? await onUpdateCustomBuilding(draftBuilding.editingId, {
            label: cleanLabel,
            kind: draftBuilding.kind,
            lat: saveLat,
            lon: saveLon,
            width: saveW,
            depth: saveD,
            height: draftBuilding.height,
            rotDeg: draftBuilding.rotDeg,
            polygon: activePoly ?? null as unknown as undefined,
            imageUrl: draftBuilding.kind === 'billboard' ? draftBuilding.imageUrl ?? '' : undefined,
            style:
              draftBuilding.kind === 'aset_3d'
                ? draftBuilding.style || `glb:${selectedCatalogSpec.id}`
                : draftBuilding.kind === 'jembatan' ||
                    draftBuilding.kind === 'jembatan_penyeberangan'
                  ? draftBuilding.style ?? 'klasik'
                  : isHouseKindForStyle(draftBuilding.kind)
                    ? draftBuilding.style && HOUSE_STYLE_SET.has(draftBuilding.style)
                      ? draftBuilding.style
                      : undefined
                    : isRukoKindForStyle(draftBuilding.kind)
                      ? draftBuilding.style && RUKO_STYLE_SET.has(draftBuilding.style)
                        ? draftBuilding.style
                        : undefined
                      : FACILITY_BEAUTIFY_KINDS.has(draftBuilding.kind)
                        ? draftBuilding.style ?? 'standar'
                        : undefined,
            color:
              FACILITY_BEAUTIFY_KINDS.has(draftBuilding.kind) || draftBuilding.kind === 'gapura'
                ? draftBuilding.color ?? ''
                : undefined,
          })
        : await onCreateCustomBuilding({
            label: cleanLabel,
            kind: draftBuilding.kind,
            lat: saveLat,
            lon: saveLon,
            width: saveW,
            depth: saveD,
            height: draftBuilding.height,
            rotDeg: draftBuilding.rotDeg,
            ...(activePoly ? { polygon: activePoly } : {}),
            ...(draftBuilding.kind === 'billboard' && draftBuilding.imageUrl
              ? { imageUrl: draftBuilding.imageUrl }
              : {}),
            ...(draftBuilding.kind === 'aset_3d'
              ? { style: draftBuilding.style || `glb:${selectedCatalogSpec.id}` }
              : draftBuilding.kind === 'jembatan' ||
                  draftBuilding.kind === 'jembatan_penyeberangan'
                ? { style: draftBuilding.style ?? 'klasik' }
                : isHouseKindForStyle(draftBuilding.kind) &&
                    draftBuilding.style &&
                    HOUSE_STYLE_SET.has(draftBuilding.style)
                  ? { style: draftBuilding.style }
                  : isRukoKindForStyle(draftBuilding.kind) &&
                      draftBuilding.style &&
                      RUKO_STYLE_SET.has(draftBuilding.style)
                    ? { style: draftBuilding.style }
                    : FACILITY_BEAUTIFY_KINDS.has(draftBuilding.kind) &&
                        draftBuilding.style &&
                        draftBuilding.style !== 'standar'
                      ? { style: draftBuilding.style }
                      : {}),
            ...(draftBuilding.color &&
            (FACILITY_BEAUTIFY_KINDS.has(draftBuilding.kind) || draftBuilding.kind === 'gapura')
              ? { color: draftBuilding.color }
              : {}),
          });
      if (err) {
        setFormError(err);
        return;
      }
      setLastKind(draftBuilding.kind);
      clearDrafts();
      setMode('none');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEditingBuilding = async (): Promise<string | null> => {
    if (!draftBuilding?.editingId) return 'Bangunan tidak ditemukan.';
    setSaving(true);
    try {
      const err = await onDeleteCustomBuilding(draftBuilding.editingId);
      if (err) return err;
      clearDrafts();
      setMode('none');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    setSaving(true);
    try {
      await onResetWorld();
      clearDrafts();
      setMode('none');
    } finally {
      setSaving(false);
    }
  };

  const hasAnyItem = customRoads.length > 0 || customBuildings.length > 0;

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-2.5"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div
        className="flex h-[92%] w-full max-w-[390px] sm:max-w-xl md:max-w-3xl lg:max-w-[980px] flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#151b23] text-[#f4f6f8] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold leading-tight truncate">
              {isGuest ? 'Peta Wilayah (Mode Tamu)' : 'Bangun di OpenStreetMap'}
            </h2>
            <p className="flex items-center gap-1 text-[10px] text-white/65 truncate">
              <span>
                {customRoads.length} gang · {customBuildings.length} bangunan
                {founderName ? ` · Pendiri: ${founderName}` : ''}
              </span>
              {isFounder && (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[#f2b705]/60 bg-[#f2b705]/20 px-1.5 py-[0.5px] text-[8.5px] font-bold text-[#fde68a]">
                  <Award className="h-2.5 w-2.5" />
                  Pendiri
                </span>
              )}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {onOpenAdminLogin && (
              <button
                type="button"
                onClick={onOpenAdminLogin}
                className={`relative flex h-9 items-center gap-1 rounded-full border px-2.5 text-[11px] font-bold ${
                  isAdmin
                    ? 'border-[#25a366]/60 bg-[#13291f] text-[#86efac]'
                    : 'border-[#f2b705]/45 bg-white/5 text-[#fcd34d]'
                }`}
                aria-label="Panel Pak Wali (Walikota)"
                title="Panel Pak Wali (Walikota)"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Pak Wali</span>
                {pendingCount > 0 && (
                  <span className="ml-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-extrabold text-white">
                    {pendingCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white"
              aria-label="Tutup Peta"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Interactive OpenStreetMap / Satellite (Leaflet) */}
        <div className="relative isolate overflow-hidden flex-1 min-h-[250px] bg-[#1b2420]">
          <div ref={mapElRef} className="h-full w-full z-0" />

          {/* Right Floating Builder Controls */}
          <div className="absolute right-2.5 top-2.5 z-[500] flex flex-col gap-1.5">
            <button
              type="button"
              onClick={handleCycleLayer}
              className="flex h-9 items-center gap-1.5 self-end rounded-xl border border-white/20 bg-[#151b23]/92 px-2.5 text-[11px] font-bold text-white shadow-lg active:scale-95"
            >
              <Layers className="h-3.5 w-3.5 text-[#fcd34d]" />
              {basemap === 'osm' ? 'OSM' : 'Satelit'}
            </button>
            <button
              type="button"
              onClick={handleRecenter}
              aria-label="Pusatkan ke Posisi Saya"
              className="flex h-9 w-9 self-end items-center justify-center rounded-xl border border-white/20 bg-[#151b23]/92 text-[#4ade80] shadow-lg active:scale-95"
            >
              <LocateFixed className="h-4 w-4" />
            </button>
            {!isGuest && canManageRoom && (
              <button
                type="button"
                disabled={loadingOsm}
                onClick={() => toggleMode('pick_center')}
                className={`flex h-9 items-center gap-1 self-end rounded-xl border px-2.5 text-[11px] font-bold shadow-lg active:scale-95 disabled:opacity-60 ${
                  mode === 'pick_center'
                    ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                    : 'border-white/20 bg-[#151b23]/92 text-[#fcd34d]'
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                {mode === 'pick_center' ? 'Batal' : 'Titik RT'}
              </button>
            )}
            {!isGuest && canManageRoom && onUpdateBoundary && (
              <button
                type="button"
                onClick={() => toggleMode('edit_boundary')}
                className={`flex h-9 items-center gap-1 self-end rounded-xl border px-2.5 text-[11px] font-bold shadow-lg active:scale-95 ${
                  mode === 'edit_boundary'
                    ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                    : 'border-white/20 bg-[#151b23]/92 text-[#fde68a]'
                }`}
              >
                <Pentagon className="h-3.5 w-3.5" />
                {mode === 'edit_boundary' ? 'Batal' : 'Batas'}
              </button>
            )}
            {!isGuest && (
              <>
                <button
                  type="button"
                  onClick={() => toggleMode('draw_road')}
                  className={`flex h-9 items-center gap-1 self-end rounded-xl border px-2.5 text-[11px] font-bold shadow-lg active:scale-95 ${
                    mode === 'draw_road'
                      ? 'border-[#cbd5e1] bg-[#e2e8f0] text-[#0f172a]'
                      : 'border-white/20 bg-[#151b23]/92 text-[#e2e8f0]'
                  }`}
                >
                  <Route className="h-3.5 w-3.5" />
                  {mode === 'draw_road' ? 'Batal' : '+ Jalur'}
                </button>
                <button
                  type="button"
                  onClick={() => toggleMode('place_building')}
                  className={`flex h-9 items-center gap-1 self-end rounded-xl border px-2.5 text-[11px] font-bold shadow-lg active:scale-95 ${
                    mode === 'place_building'
                      ? 'border-[#4ade80] bg-[#4ade80] text-[#0c1a12]'
                      : 'border-white/20 bg-[#151b23]/92 text-[#86efac]'
                  }`}
                >
                  <Building2 className="h-3.5 w-3.5" />
                  {mode === 'place_building' ? 'Batal' : '+ Bangunan'}
                </button>
              </>
            )}
          </div>
          {isGuest && (
            <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-[500] rounded-xl border border-amber-400/50 bg-[#1f190d]/92 px-3 py-2 text-[10.5px] font-medium text-amber-100 shadow-lg">
              Mode Tamu: hanya bisa melihat peta, berkeliling, & mengobrol. Masuk dengan akun Google untuk membangun atau menghancurkan bangunan.
            </div>
          )}
        </div>

        {/* Bottom Contextual Builder Panel */}
        <div className="thin-scroll max-h-[48%] space-y-2 overflow-y-auto border-t border-white/10 p-3 text-xs">
          {mode === 'edit_boundary' ? (() => {
            const tier = getTerritoryTierInfo(customBuildings.length);
            const draftArea =
              draftBoundary.length >= MIN_BOUNDARY_POINTS
                ? computeBoundaryAreaM2(draftBoundary)
                : 0;
            const overCap = !isAdmin && draftArea > tier.maxAreaM2;
            return (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-[#fcd34d]">
                    Revisi Garis Batas ({draftBoundary.length} titik)
                  </span>
                  {draftBoundary.length >= MIN_BOUNDARY_POINTS && (
                    <span
                      className={`font-mono text-[10px] ${
                        overCap ? 'text-rose-300 font-bold' : 'text-[#bbf7d0]'
                      }`}
                    >
                      {formatAreaLabel(draftArea)} / {formatAreaLabel(tier.maxAreaM2)}
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-white/65">
                  {tier.unlocked
                    ? `Perluasan wilayah terbuka! Area maks ${formatAreaLabel(tier.maxAreaM2)}.`
                    : `Area awal maks ${formatAreaLabel(tier.maxAreaM2)} · ${tier.currentBuildings}/${tier.targetBuildings} bangunan untuk perluasan ${formatAreaLabel(160000)}.`}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={draftBoundary.length === 0 || saving}
                    onClick={() => setDraftBoundary((prev) => prev.slice(0, -1))}
                    className="flex h-8 items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 text-[10px] font-bold text-white/85 disabled:opacity-40"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    <span>Undo</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      setDraftBoundary(
                        createDefaultBoundaryAround(
                          map.center.lat,
                          map.center.lon,
                          tier.autoHalfMeters
                        )
                      )
                    }
                    className="flex h-8 items-center gap-1 rounded-xl border border-[#f2b705]/40 bg-[#f2b705]/10 px-2.5 text-[10px] font-bold text-[#fcd34d] disabled:opacity-40"
                  >
                    <span>Otomatis</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving || (!boundary?.length && draftBoundary.length === 0)}
                    onClick={() => void handleSaveBoundary(null)}
                    className="flex h-8 items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-950/45 px-2.5 text-[10px] font-bold text-rose-200 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus Batas</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving || draftBoundary.length < MIN_BOUNDARY_POINTS}
                    onClick={() => void handleSaveBoundary(draftBoundary)}
                    className="ml-auto h-8 rounded-xl bg-[#f2b705] px-3 text-[11px] font-extrabold text-[#12161c] disabled:opacity-40"
                  >
                    {saving ? '...' : 'Simpan Batas'}
                  </button>
                </div>
                {formError && <p className="text-[11px] font-semibold text-[#fca5a5]">{formError}</p>}
              </div>
            );
          })() : mode === 'draw_road' ? (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1">
                {ROAD_KIND_ORDER.map((rk) => {
                  const meta = ROAD_KIND_META[rk];
                  const active = draftRoadKind === rk;
                  return (
                    <button
                      key={rk}
                      type="button"
                      onClick={() => {
                        setDraftRoadKind(rk);
                        setDraftRoadWidth(meta.defaultWidth);
                      }}
                      className={`rounded-lg border px-1.5 py-1 text-[10px] font-bold transition-colors truncate ${
                        active
                          ? rk === 'sungai'
                            ? 'border-[#38bdf8] bg-[#0ea5e9] text-[#082f49]'
                            : rk === 'saluran_air'
                              ? 'border-[#22d3ee] bg-[#06b6d4] text-[#083344]'
                              : rk === 'trotoar'
                                ? 'border-white bg-[#f1f5f9] text-[#0f172a]'
                                : 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                          : 'border-white/15 bg-white/5 text-white/80'
                      }`}
                    >
                      {meta.shortLabel}
                    </button>
                  );
                })}
              </div>
              {draftRoadKind === 'trotoar' && (
                <div className="rounded-xl border border-white/15 bg-[#0f172a]/90 p-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold text-[#e2e8f0]">Perindah Trotoar</span>
                    <span className="text-[9.5px] text-white/55">Bunga / lampu / kursi</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {TROTOAR_STYLE_OPTIONS.map((opt) => {
                      const active = draftRoadStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDraftRoadStyle(opt.id)}
                          className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-left transition-colors ${
                            active
                              ? 'border-white bg-white text-[#0f172a]'
                              : 'border-white/15 bg-white/5 text-white/85'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/25"
                            style={{ backgroundColor: opt.swatch }}
                          />
                          <span className="min-w-0 leading-tight">
                            <span className="block truncate text-[10px] font-bold">
                              {opt.label}
                            </span>
                            <span
                              className={`block truncate text-[9px] ${
                                active ? 'text-[#334155]' : 'text-white/55'
                              }`}
                            >
                              {opt.hint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {draftRoadKind !== 'sungai' && draftRoadKind !== 'saluran_air' && (
                <div className="flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#0f172a]/85 px-2 py-1.5 overflow-x-auto">
                  <span className="shrink-0 text-[10px] font-bold text-white/75">Warna:</span>
                  <button
                    type="button"
                    onClick={() => setDraftRoadColor('')}
                    className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold ${
                      !draftRoadColor
                        ? 'border-white bg-white text-[#0f172a]'
                        : 'border-white/20 bg-white/5 text-white/75'
                    }`}
                  >
                    Default
                  </button>
                  {ROAD_COLOR_PRESETS.map((c) => {
                    const active = draftRoadColor.toLowerCase() === c.hex.toLowerCase();
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => setDraftRoadColor(c.hex)}
                        title={c.label}
                        aria-label={`Warna jalur ${c.label}`}
                        className={`h-5 w-5 shrink-0 rounded-full border-2 transition-transform ${
                          active ? 'border-white scale-110' : 'border-white/25'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    );
                  })}
                  <input
                    type="color"
                    value={draftRoadColor || '#64748b'}
                    onChange={(e) => setDraftRoadColor(e.target.value)}
                    aria-label="Pilih warna jalur custom"
                    className="h-5 w-6 shrink-0 cursor-pointer rounded border border-white/25 bg-transparent p-0"
                  />
                </div>
              )}
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="font-semibold text-[#e2e8f0] truncate">
                  {ROAD_KIND_META[draftRoadKind].note} ({draftPoints.length} titik)
                </span>
                <span className="shrink-0 font-mono text-white/65">{draftRoadWidth.toFixed(1)}m</span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draftRoadName}
                  onChange={(e) => setDraftRoadName(e.target.value)}
                  maxLength={40}
                  placeholder={ROAD_KIND_META[draftRoadKind].placeholder}
                  className="h-9 min-w-0 flex-1 rounded-xl border border-white/20 bg-[#0f141a] px-2.5 text-xs text-white placeholder:text-white/40 focus:border-[#cbd5e1] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={draftPoints.length === 0 || saving}
                  onClick={() => setDraftPoints((p) => p.slice(0, -1))}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/85 disabled:opacity-40"
                  aria-label="Hapus titik terakhir"
                >
                  <Undo2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={saving || draftPoints.length < 2 || !draftRoadName.trim()}
                  onClick={handleSaveDraftRoad}
                  className="h-9 shrink-0 rounded-xl bg-[#f2b705] px-3 text-[11px] font-extrabold text-[#12161c] disabled:opacity-40"
                >
                  {saving ? '...' : 'Simpan'}
                </button>
              </div>
              {formError && <p className="text-[11px] font-semibold text-[#fca5a5]">{formError}</p>}
              <p className="text-[10px] text-[#6ee7b7]">
                Upah bangun {ROAD_KIND_META[draftRoadKind].label}: +
                {formatRupiah(ROAD_KIND_META[draftRoadKind].reward)}
              </p>
            </div>
          ) : mode === 'place_building' ? (
            <div className="space-y-2">
              {!draftBuilding ? (
                <div className="space-y-1.5">
                  <BuildingCategoryFilter
                    query={buildingKindQuery}
                    onQueryChange={setBuildingKindQuery}
                    category={buildingKindCategory}
                    onCategoryChange={setBuildingKindCategory}
                  />
                  <div className="thin-scroll flex max-h-[104px] flex-wrap gap-1 overflow-y-auto pr-0.5">
                    {filteredKindOptions.length > 0 ? (
                      filteredKindOptions.map((opt) => {
                        const active = lastKind === opt.id;
                        const rw = BUILDING_REWARDS[opt.id]?.reward ?? 0;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setLastKind(opt.id)}
                            className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors whitespace-nowrap ${
                              active
                                ? 'border-[#4ade80] bg-[#4ade80] text-[#0c1a12]'
                                : 'border-white/15 bg-white/5 text-white/80 hover:bg-white/10'
                            }`}
                          >
                            {opt.label} (+{formatRupiah(rw)})
                          </button>
                        );
                      })
                    ) : (
                      <div className="w-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-center text-[10px] text-white/65">
                        Tidak ditemukan.{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setBuildingKindQuery('');
                            setBuildingKindCategory('semua');
                          }}
                          className="font-bold text-[#4ade80] underline"
                        >
                          Reset
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setBuildingShapeMode('rect');
                        setDraftPolyPoints([]);
                      }}
                      className={`flex-1 rounded-lg border px-2 py-1.5 text-[10px] font-bold transition-colors ${
                        buildingShapeMode === 'rect'
                          ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                          : 'border-white/15 bg-white/5 text-white/80'
                      }`}
                    >
                      Ukuran Kotak (Custom)
                    </button>
                    <button
                      type="button"
                      onClick={() => setBuildingShapeMode('polygon')}
                      className={`flex-1 rounded-lg border px-2 py-1.5 text-[10px] font-bold transition-colors ${
                        buildingShapeMode === 'polygon'
                          ? 'border-[#4ade80] bg-[#4ade80] text-[#0c1a12]'
                          : 'border-white/15 bg-white/5 text-white/80'
                      }`}
                    >
                      Gambar Garis (Sudut)
                    </button>
                  </div>
                  {lastKind === 'aset_3d' && (
                    <div className="space-y-1.5 rounded-xl border border-[#a855f7]/35 bg-[#120e1c]/90 p-2">
                      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                        {CATALOG_CATEGORIES.map((cat) => {
                          const active = catalogCategory === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setCatalogCategory(cat.id)}
                              className={`shrink-0 rounded-md border px-2 py-0.5 text-[9.5px] font-bold transition-colors ${
                                active
                                  ? 'border-[#c084fc] bg-[#a855f7] text-white'
                                  : 'border-white/15 bg-white/5 text-white/75'
                              }`}
                            >
                              {cat.label}
                            </button>
                          );
                        })}
                      </div>
                      <div className="thin-scroll grid max-h-[140px] grid-cols-2 sm:grid-cols-3 gap-1 overflow-y-auto pr-0.5">
                        {filteredCatalogItems.map((item) => {
                          const active = selectedCatalogId === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setSelectedCatalogId(item.id)}
                              className={`flex flex-col items-start rounded-lg border px-2 py-1 text-left transition-colors ${
                                active
                                  ? 'border-[#e9d5ff] bg-[#a855f7]/30 text-white'
                                  : 'border-white/12 bg-white/5 text-white/80'
                              }`}
                            >
                              <div className="flex w-full items-center justify-between gap-1">
                                <span className="truncate text-[10px] font-bold">
                                  {item.shortLabel}
                                </span>
                                <span className="shrink-0 rounded bg-black/35 px-1 py-px text-[8px] font-bold text-[#e9d5ff]">
                                  {item.source === 'asia3d' ? 'ID' : 'CC0'}
                                </span>
                              </div>
                              <span className="truncate text-[8.5px] text-white/55">
                                {item.width}×{item.depth}m · +{formatRupiah(item.reward)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <p className="rounded-xl border border-[#4ade80]/40 bg-[#4ade80]/10 px-2.5 py-2 text-[11px] font-semibold text-[#dcfce7]">
                    {lastKind === 'aset_3d' && selectedCatalogSpec
                      ? `Ketuk posisi di peta untuk menaruh ${selectedCatalogSpec.label} (${selectedCatalogSpec.width}×${selectedCatalogSpec.depth}m) · ${selectedCatalogSpec.note}`
                      : buildingShapeMode === 'polygon'
                        ? `Ketuk minimal 3 titik sudut di peta untuk membentuk garis ${BUILDING_REWARDS[lastKind]?.label ?? 'Bangunan'}`
                        : `Ketuk posisi di peta untuk menaruh ${BUILDING_REWARDS[lastKind]?.label ?? 'Bangunan'}`}{' '}
                    · Upah +{formatRupiah(lastKind === 'aset_3d' ? selectedCatalogSpec?.reward ?? 25000 : BUILDING_REWARDS[lastKind]?.reward ?? 0)}
                  </p>
                </div>
              ) : (
                <>
                  <BuildingCategoryFilter
                    query={buildingKindQuery}
                    onQueryChange={setBuildingKindQuery}
                    category={buildingKindCategory}
                    onCategoryChange={setBuildingKindCategory}
                  />
                  <div className="thin-scroll grid max-h-[126px] grid-cols-2 sm:grid-cols-3 gap-1 overflow-y-auto pr-0.5">
                    {filteredKindOptions.length > 0 ? (
                      filteredKindOptions.map((opt) => {
                        const active = draftBuilding.kind === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setDraftBuilding((prev) => {
                                if (!prev) return null;
                                const nextSize =
                                  opt.id === 'aset_3d'
                                    ? {
                                        width: selectedCatalogSpec.width,
                                        depth: selectedCatalogSpec.depth,
                                      }
                                    : getDefaultSizeForKind(opt.id);
                                return {
                                  ...prev,
                                  kind: opt.id,
                                  height: opt.id === 'aset_3d' ? selectedCatalogSpec.height : opt.defaultH,
                                  style:
                                    opt.id === 'aset_3d'
                                      ? `glb:${selectedCatalogSpec.id}`
                                      : prev.style,
                                  label:
                                    opt.id === 'aset_3d'
                                      ? selectedCatalogSpec.label
                                      : !prev.label.trim() && opt.id === 'minimarket'
                                        ? 'Indomaret'
                                        : !prev.label.trim() && opt.id === 'warung_madura'
                                          ? 'Warung Madura 24 Jam'
                                          : !prev.label.trim() && isCommercialKind(opt.id)
                                            ? COMMERCIAL_META[opt.id].defaultLabel
                                            : prev.label,
                                  ...nextSize,
                                };
                              })
                            }
                            className={`rounded-lg border px-1.5 py-1 text-[10px] font-bold transition-colors truncate ${
                              active
                                ? 'border-[#4ade80] bg-[#4ade80] text-[#0c1a12]'
                                : 'border-white/15 bg-white/5 text-white/80 hover:bg-white/10'
                            }`}
                          >
                            {opt.label} · +{formatRupiah(BUILDING_REWARDS[opt.id]?.reward ?? 0)}
                          </button>
                        );
                      })
                    ) : (
                      <div className="col-span-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-center text-[10px] text-white/65">
                        Tidak ditemukan.{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setBuildingKindQuery('');
                            setBuildingKindCategory('semua');
                          }}
                          className="font-bold text-[#4ade80] underline"
                        >
                          Reset
                        </button>
                      </div>
                    )}
                  </div>
                  {draftBuilding.kind === 'aset_3d' && (
                    <div className="space-y-1.5 rounded-xl border border-[#a855f7]/35 bg-[#120e1c]/90 p-2">
                      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                        {CATALOG_CATEGORIES.map((cat) => {
                          const active = catalogCategory === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setCatalogCategory(cat.id)}
                              className={`shrink-0 rounded-md border px-2 py-0.5 text-[9.5px] font-bold transition-colors ${
                                active
                                  ? 'border-[#c084fc] bg-[#a855f7] text-white'
                                  : 'border-white/15 bg-white/5 text-white/75'
                              }`}
                            >
                              {cat.label}
                            </button>
                          );
                        })}
                      </div>
                      <div className="thin-scroll grid max-h-[120px] grid-cols-2 sm:grid-cols-3 gap-1 overflow-y-auto pr-0.5">
                        {filteredCatalogItems.map((item) => {
                          const activeId = (draftBuilding.style ?? '').replace(/^glb:/, '');
                          const active = activeId === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setSelectedCatalogId(item.id);
                                setDraftBuilding((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        kind: 'aset_3d',
                                        label: item.label,
                                        width: item.width,
                                        depth: item.depth,
                                        height: item.height,
                                        style: `glb:${item.id}`,
                                      }
                                    : null
                                );
                              }}
                              className={`flex flex-col items-start rounded-lg border px-2 py-1 text-left transition-colors ${
                                active
                                  ? 'border-[#e9d5ff] bg-[#a855f7]/30 text-white'
                                  : 'border-white/12 bg-white/5 text-white/80'
                              }`}
                            >
                              <div className="flex w-full items-center justify-between gap-1">
                                <span className="truncate text-[10px] font-bold">
                                  {item.shortLabel}
                                </span>
                                <span className="shrink-0 rounded bg-black/35 px-1 py-px text-[8px] font-bold text-[#e9d5ff]">
                                  {item.source === 'asia3d' ? 'ID' : 'CC0'}
                                </span>
                              </div>
                              <span className="truncate text-[8.5px] text-white/55">
                                {item.width}×{item.depth}m
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {draftBuilding.kind === 'billboard' && (
                    <div className="flex items-center gap-2 rounded-xl border border-[#f59e0b]/40 bg-[#f59e0b]/10 p-2">
                      {draftBuilding.imageUrl ? (
                        <img
                          src={draftBuilding.imageUrl}
                          alt="Preview billboard"
                          className="h-10 w-20 shrink-0 rounded-lg border border-white/20 object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-20 shrink-0 items-center justify-center rounded-lg border border-dashed border-[#f59e0b]/60 text-[10px] text-[#fcd34d]">
                          Belum ada
                        </div>
                      )}
                      <label className="flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#f59e0b] px-2.5 text-[11px] font-extrabold text-[#12161c] active:scale-[0.98]">
                        <ImagePlus className="h-3.5 w-3.5" />
                        <span>{draftBuilding.imageUrl ? 'Ganti Gambar' : 'Upload Gambar'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            setSaving(true);
                            setFormError(null);
                            try {
                              const dataUrl = await compressBillboardFile(file);
                              const res = await uploadBillboardImage(dataUrl);
                              if (!res.ok) {
                                setFormError(res.error);
                                return;
                              }
                              setDraftBuilding((prev) =>
                                prev ? { ...prev, imageUrl: res.imageUrl } : null
                              );
                            } catch (err) {
                              setFormError(
                                err instanceof Error ? err.message : 'Gagal memproses gambar.'
                              );
                            } finally {
                              setSaving(false);
                            }
                          }}
                        />
                      </label>
                      {draftBuilding.imageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftBuilding((prev) =>
                              prev ? { ...prev, imageUrl: undefined } : null
                            )
                          }
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/5 text-white/75"
                          aria-label="Hapus gambar billboard"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )}

                  {(draftBuilding.kind === 'jembatan' ||
                    draftBuilding.kind === 'jembatan_penyeberangan') && (
                    <div className="rounded-xl border border-[#38bdf8]/35 bg-[#0f172a]/90 p-2 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-bold text-[#7dd3fc]">
                          {draftBuilding.kind === 'jembatan_penyeberangan'
                            ? 'Desain / Dekorasi JPO'
                            : 'Desain / Dekorasi Jembatan'}
                        </span>
                        <span className="text-[9.5px] text-white/55">Bisa dipercantik</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {BRIDGE_STYLE_OPTIONS.map((opt) => {
                          const active = (draftBuilding.style ?? 'klasik') === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setDraftBuilding((prev) =>
                                  prev ? { ...prev, style: opt.id } : null
                                )
                              }
                              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                                active
                                  ? 'border-white bg-white text-[#0f172a]'
                                  : 'border-white/15 bg-white/5 text-white/85'
                              }`}
                            >
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/25"
                                style={{ backgroundColor: opt.swatch }}
                              />
                              <span className="min-w-0 leading-tight">
                                <span className="block truncate text-[10px] font-bold">
                                  {opt.label}
                                </span>
                                <span
                                  className={`block truncate text-[9px] ${
                                    active ? 'text-[#334155]' : 'text-white/55'
                                  }`}
                                >
                                  {opt.hint}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {(isHouseKindForStyle(draftBuilding.kind) ||
                    isRukoKindForStyle(draftBuilding.kind)) && (
                    <div className="rounded-xl border border-[#f59e0b]/40 bg-[#18140d]/92 p-2 space-y-2">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-bold text-[#fcd34d]">
                          {isRukoKindForStyle(draftBuilding.kind)
                            ? 'Tipe Ruko Indonesia'
                            : 'Tipe Rumah Indonesia'}
                        </span>
                        <span className="text-[9.5px] text-white/55">Preview 3D langsung</span>
                      </div>
                      <BuildingPreviewCanvas
                        kind={draftBuilding.kind as 'house' | 'rumah_pemain' | 'ruko'}
                        style={
                          isRukoKindForStyle(draftBuilding.kind)
                            ? draftBuilding.style && RUKO_STYLE_SET.has(draftBuilding.style)
                              ? draftBuilding.style
                              : 'ruko_2_etalase'
                            : draftBuilding.style && HOUSE_STYLE_SET.has(draftBuilding.style)
                              ? draftBuilding.style
                              : 'kampung_pelana'
                        }
                        color={draftBuilding.color || undefined}
                      />
                      <div className="grid grid-cols-2 gap-1">
                        {(isRukoKindForStyle(draftBuilding.kind)
                          ? RUKO_STYLE_OPTIONS
                          : HOUSE_STYLE_OPTIONS
                        ).map((opt) => {
                          const defaultId = isRukoKindForStyle(draftBuilding.kind)
                            ? 'ruko_2_etalase'
                            : 'kampung_pelana';
                          const current = draftBuilding.style;
                          const validSet = isRukoKindForStyle(draftBuilding.kind)
                            ? RUKO_STYLE_SET
                            : HOUSE_STYLE_SET;
                          const active = (current && validSet.has(current) ? current : defaultId) === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setDraftBuilding((prev) =>
                                  prev ? { ...prev, style: opt.id } : null
                                )
                              }
                              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                                active
                                  ? 'border-white bg-white text-[#0f172a]'
                                  : 'border-white/15 bg-white/5 text-white/85'
                              }`}
                            >
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/25"
                                style={{ backgroundColor: opt.swatch }}
                              />
                              <span className="min-w-0 leading-tight">
                                <span className="block truncate text-[10px] font-bold">
                                  {opt.label}
                                </span>
                                <span
                                  className={`block truncate text-[9px] ${
                                    active ? 'text-[#334155]' : 'text-white/55'
                                  }`}
                                >
                                  {opt.hint}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {FACILITY_BEAUTIFY_KINDS.has(draftBuilding.kind) &&
                    !isHouseKindForStyle(draftBuilding.kind) &&
                    !isRukoKindForStyle(draftBuilding.kind) && (
                    <div className="rounded-xl border border-[#4ade80]/35 bg-[#0f1a14]/90 p-2 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-bold text-[#86efac]">
                          Perindah Bangunan / Fasilitas
                        </span>
                        <span className="text-[9.5px] text-white/55">Teras &amp; taman</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {FACILITY_STYLE_OPTIONS.map((opt) => {
                          const current = draftBuilding.style;
                          const normalized: FacilityStyle =
                            current === 'teras' || current === 'taman' || current === 'lengkap'
                              ? current
                              : 'standar';
                          const active = normalized === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setDraftBuilding((prev) =>
                                  prev ? { ...prev, style: opt.id } : null
                                )
                              }
                              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                                active
                                  ? 'border-white bg-white text-[#0f172a]'
                                  : 'border-white/15 bg-white/5 text-white/85'
                              }`}
                            >
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/25"
                                style={{ backgroundColor: opt.swatch }}
                              />
                              <span className="min-w-0 leading-tight">
                                <span className="block truncate text-[10px] font-bold">
                                  {opt.label}
                                </span>
                                <span
                                  className={`block truncate text-[9px] ${
                                    active ? 'text-[#334155]' : 'text-white/55'
                                  }`}
                                >
                                  {opt.hint}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {(FACILITY_BEAUTIFY_KINDS.has(draftBuilding.kind) ||
                    draftBuilding.kind === 'gapura') && (
                    <div className="flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#0f141a]/90 px-2 py-1.5 overflow-x-auto">
                      <span className="shrink-0 text-[10px] font-bold text-white/80">
                        {draftBuilding.kind === 'musala'
                          ? 'Warna Kubah:'
                          : isHouseKindForStyle(draftBuilding.kind) ||
                              isRukoKindForStyle(draftBuilding.kind)
                            ? 'Warna Cat:'
                            : 'Warna:'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftBuilding((prev) => (prev ? { ...prev, color: '' } : null))
                        }
                        className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold ${
                          !draftBuilding.color
                            ? 'border-white bg-white text-[#0f172a]'
                            : 'border-white/20 bg-white/5 text-white/75'
                        }`}
                      >
                        Otomatis
                      </button>
                      {(isHouseKindForStyle(draftBuilding.kind) ||
                      isRukoKindForStyle(draftBuilding.kind)
                        ? INDO_PAINT_PRESETS
                        : BUILDING_COLOR_PRESETS
                      ).map((c) => {
                        const active = (draftBuilding.color ?? '').toLowerCase() === c.hex.toLowerCase();
                        return (
                          <button
                            key={c.hex}
                            type="button"
                            onClick={() =>
                              setDraftBuilding((prev) => (prev ? { ...prev, color: c.hex } : null))
                            }
                            title={c.label}
                            aria-label={`Warna ${c.label}`}
                            className={`h-5 w-5 shrink-0 rounded-full border-2 transition-transform ${
                              active ? 'border-white scale-110' : 'border-white/25'
                            }`}
                            style={{ backgroundColor: c.hex }}
                          />
                        );
                      })}
                      <input
                        type="color"
                        value={draftBuilding.color || '#f4efe2'}
                        onChange={(e) =>
                          setDraftBuilding((prev) =>
                            prev ? { ...prev, color: e.target.value } : null
                          )
                        }
                        aria-label="Pilih warna bangunan custom"
                        className="h-5 w-6 shrink-0 cursor-pointer rounded border border-white/25 bg-transparent p-0"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-1.5">
                    {draftBuilding.kind === 'pju' ? (
                      <div className="flex flex-1 flex-col gap-1">
                        <p className="text-[9.5px] font-semibold text-[#fde68a]">
                          Daya Lampu PJU (Watt) · makin besar makin terang, luas &amp; tinggi
                        </p>
                        <div className="flex items-center gap-1">
                          {(['kecil', 'sedang', 'besar', 'super'] as PjuPower[]).map((pid) => {
                            const spec = PJU_POWER_PRESETS[pid];
                            const active = getPjuPowerFromHeight(draftBuilding.height) === pid;
                            return (
                              <button
                                key={pid}
                                type="button"
                                onClick={() =>
                                  setDraftBuilding((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          width: spec.width,
                                          depth: spec.depth,
                                          height: spec.height,
                                        }
                                      : null
                                  )
                                }
                                className={`flex-1 rounded-lg border px-1 py-1 text-center transition-colors ${
                                  active
                                    ? 'border-[#facc15] bg-[#facc15] text-[#12161c]'
                                    : 'border-white/15 bg-white/10 text-white/85'
                                }`}
                              >
                                <div className="text-[10.5px] font-extrabold leading-tight">
                                  {spec.label}
                                </div>
                                <div
                                  className={`text-[8px] leading-tight ${
                                    active ? 'text-[#12161c]/80' : 'text-white/55'
                                  }`}
                                >
                                  {spec.hint}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-1 flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setBuildingShapeMode('rect');
                            setDraftPolyPoints([]);
                            setDraftBuilding((prev) =>
                              prev ? { ...prev, polygon: undefined } : null
                            );
                          }}
                          className={`rounded-lg border px-2 py-1 text-[10px] font-bold ${
                            buildingShapeMode === 'rect'
                              ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                              : 'border-white/15 bg-white/5 text-white/75'
                          }`}
                        >
                          Kotak
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBuildingShapeMode('polygon');
                            if (draftPolyPoints.length < 3) {
                              const seeded = buildRotatedLatLonPoly(
                                draftBuilding.lat,
                                draftBuilding.lon,
                                draftBuilding.width,
                                draftBuilding.depth,
                                draftBuilding.rotDeg
                              ).map((c) => ({
                                lat: Math.round(c.lat * 1000000) / 1000000,
                                lon: Math.round(c.lng * 1000000) / 1000000,
                              }));
                              setDraftPolyPoints(seeded);
                              setDraftBuilding((prev) =>
                                prev ? { ...prev, polygon: seeded } : null
                              );
                            }
                          }}
                          className={`rounded-lg border px-2 py-1 text-[10px] font-bold ${
                            buildingShapeMode === 'polygon'
                              ? 'border-[#4ade80] bg-[#4ade80] text-[#0c1a12]'
                              : 'border-white/15 bg-white/5 text-white/75'
                          }`}
                        >
                          Gambar Garis
                        </button>
                        {buildingShapeMode === 'rect' &&
                          SIZE_PRESETS.map((sp) => {
                            const base = getDefaultSizeForKind(draftBuilding.kind);
                            const mult = sp.id === 'sm' ? 0.78 : sp.id === 'md' ? 1.0 : 1.32;
                            const targetW = Math.round(base.width * mult * 10) / 10;
                            const targetD =
                              draftBuilding.kind === 'gapura' || draftBuilding.kind === 'billboard'
                                ? base.depth
                                : Math.round(base.depth * mult * 10) / 10;
                            const active = Math.abs(draftBuilding.width - targetW) < 0.6;
                            return (
                              <button
                                key={sp.id}
                                type="button"
                                onClick={() =>
                                  setDraftBuilding((prev) =>
                                    prev ? { ...prev, width: targetW, depth: targetD } : null
                                  )
                                }
                                className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                                  active ? 'bg-white text-[#12161c]' : 'bg-white/10 text-white/80'
                                }`}
                              >
                                {sp.label}
                              </button>
                            );
                          })}
                      </div>
                    )}
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[10px] font-semibold text-white/60">Arah:</span>
                      <span className="w-8 text-right font-mono text-[10px] font-bold text-[#fcd34d]">
                        {draftBuilding.rotDeg}°
                      </span>
                    </div>
                  </div>

                  {/* Custom Size Controls or Polygon Vertex Controls */}
                  {draftBuilding.kind !== 'pju' && buildingShapeMode === 'polygon' && (
                    <div className="rounded-xl border border-[#4ade80]/35 bg-[#0f1a14]/90 p-2 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="font-bold text-[#86efac]">
                          Garis Bangunan: {draftPolyPoints.length} titik ({draftBuilding.width}×{draftBuilding.depth} m)
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={draftPolyPoints.length === 0}
                            onClick={() => {
                              setDraftPolyPoints((prev) => {
                                const nextPts = prev.slice(0, -1);
                                setDraftBuilding((cur) =>
                                  cur
                                    ? {
                                        ...cur,
                                        polygon: nextPts.length >= 3 ? nextPts : undefined,
                                      }
                                    : null
                                );
                                return nextPts;
                              });
                            }}
                            className="flex h-6 items-center gap-0.5 rounded-md border border-white/15 bg-white/10 px-1.5 text-[9.5px] font-bold text-white disabled:opacity-35"
                          >
                            <Undo2 className="h-3 w-3" />
                            Undo
                          </button>
                          <button
                            type="button"
                            disabled={draftPolyPoints.length === 0}
                            onClick={() => {
                              setDraftPolyPoints([]);
                              setDraftBuilding((cur) =>
                                cur ? { ...cur, polygon: undefined } : null
                              );
                            }}
                            className="flex h-6 items-center rounded-md border border-rose-400/35 bg-rose-500/15 px-1.5 text-[9.5px] font-bold text-rose-200 disabled:opacity-35"
                          >
                            Reset
                          </button>
                        </div>
                      </div>
                      <p className="text-[10px] text-white/65">
                        Ketuk peta untuk menambah sudut (maks 24) atau geser titik hijau bernomor untuk membentuk garis sesuai lahan.
                      </p>
                      <label className="flex items-center gap-2 text-[10px] text-white/80">
                        <span className="w-16 shrink-0 font-semibold">Tinggi (m)</span>
                        <input
                          type="range"
                          min={0.5}
                          max={100}
                          step={0.5}
                          value={Math.min(100, Math.max(0.5, draftBuilding.height))}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setDraftBuilding((prev) => (prev ? { ...prev, height: val } : null));
                          }}
                          className="h-1.5 flex-1 accent-[#4ade80]"
                        />
                        <input
                          type="number"
                          min={0.5}
                          max={100}
                          step={0.5}
                          value={draftBuilding.height}
                          onChange={(e) => {
                            const val = Math.min(100, Math.max(0.5, Number(e.target.value) || 0.5));
                            setDraftBuilding((prev) => (prev ? { ...prev, height: val } : null));
                          }}
                          className="h-6 w-12 rounded-md border border-white/20 bg-black/30 px-1 text-right font-mono text-[10px] text-white"
                        />
                      </label>
                    </div>
                  )}

                  {draftBuilding.kind !== 'pju' && buildingShapeMode === 'rect' && (
                    <div className="rounded-xl border border-white/12 bg-[#0f141a]/90 p-2 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] text-white/75">
                        <span className="font-bold text-[#fde68a]">Ukuran Custom</span>
                        <span className="font-mono text-[9.5px] text-white/60">
                          {draftBuilding.width} × {draftBuilding.depth} × {draftBuilding.height} m
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-[9.5px] text-white/60 mr-auto">Skala Proporsional:</span>
                        {([
                          { label: '-15%', factor: 0.85 },
                          { label: '+15%', factor: 1.15 },
                          { label: '+25%', factor: 1.25 },
                        ] as const).map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              if (!draftBuilding) return;
                              const round1 = (v: number) => Math.round(v * 10) / 10;
                              const next: DraftBuilding = {
                                ...draftBuilding,
                                width: round1(
                                  Math.min(300, Math.max(0.8, draftBuilding.width * preset.factor))
                                ),
                                depth: round1(
                                  Math.min(300, Math.max(0.6, draftBuilding.depth * preset.factor))
                                ),
                                height: round1(
                                  Math.min(100, Math.max(0.5, draftBuilding.height * preset.factor))
                                ),
                              };
                              setDraftBuilding(next);
                              if (next.width >= 45 || next.depth >= 45) {
                                fitDraftBuildingInView(next);
                              }
                            }}
                            className="rounded-md border border-[#fde68a]/35 bg-[#fde68a]/12 px-2 py-0.5 text-[9.5px] font-bold text-[#fde68a] hover:bg-[#fde68a]/25 active:scale-95"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      <label className="flex items-center gap-2 text-[10px] text-white/80">
                        <span className="w-16 shrink-0 font-semibold">Lebar (m)</span>
                        <input
                          type="range"
                          min={1}
                          max={300}
                          step={0.5}
                          value={Math.min(300, Math.max(1, draftBuilding.width))}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setDraftBuilding((prev) => (prev ? { ...prev, width: val } : null));
                          }}
                          className="h-1.5 flex-1 accent-[#f2b705]"
                        />
                        <input
                          type="number"
                          min={0.8}
                          max={300}
                          step={0.5}
                          value={draftBuilding.width}
                          onChange={(e) => {
                            const val = Math.min(300, Math.max(0.8, Number(e.target.value) || 0.8));
                            setDraftBuilding((prev) => (prev ? { ...prev, width: val } : null));
                          }}
                          className="h-6 w-14 rounded-md border border-white/20 bg-black/30 px-1 text-right font-mono text-[10px] text-white"
                        />
                      </label>
                      <label className="flex items-center gap-2 text-[10px] text-white/80">
                        <span className="w-16 shrink-0 font-semibold">Panjang (m)</span>
                        <input
                          type="range"
                          min={1}
                          max={300}
                          step={0.5}
                          value={Math.min(300, Math.max(1, draftBuilding.depth))}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setDraftBuilding((prev) => (prev ? { ...prev, depth: val } : null));
                          }}
                          className="h-1.5 flex-1 accent-[#f2b705]"
                        />
                        <input
                          type="number"
                          min={0.6}
                          max={300}
                          step={0.5}
                          value={draftBuilding.depth}
                          onChange={(e) => {
                            const val = Math.min(300, Math.max(0.6, Number(e.target.value) || 0.6));
                            setDraftBuilding((prev) => (prev ? { ...prev, depth: val } : null));
                          }}
                          className="h-6 w-14 rounded-md border border-white/20 bg-black/30 px-1 text-right font-mono text-[10px] text-white"
                        />
                      </label>
                      <label className="flex items-center gap-2 text-[10px] text-white/80">
                        <span className="w-16 shrink-0 font-semibold">Tinggi (m)</span>
                        <input
                          type="range"
                          min={0.5}
                          max={100}
                          step={0.5}
                          value={Math.min(100, Math.max(0.5, draftBuilding.height))}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setDraftBuilding((prev) => (prev ? { ...prev, height: val } : null));
                          }}
                          className="h-1.5 flex-1 accent-[#f2b705]"
                        />
                        <input
                          type="number"
                          min={0.5}
                          max={100}
                          step={0.5}
                          value={draftBuilding.height}
                          onChange={(e) => {
                            const val = Math.min(100, Math.max(0.5, Number(e.target.value) || 0.5));
                            setDraftBuilding((prev) => (prev ? { ...prev, height: val } : null));
                          }}
                          className="h-6 w-14 rounded-md border border-white/20 bg-black/30 px-1 text-right font-mono text-[10px] text-white"
                        />
                      </label>
                    </div>
                  )}

                  {/* Direct Position Nudge & Rotation Controls */}
                  <div className="rounded-xl border border-white/12 bg-[#0f141a]/90 p-2 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[10px] text-white/70">
                      <span className="flex items-center gap-1 font-semibold text-[#86efac]">
                        <Move className="h-3 w-3" />
                        Geser titik hijau · Putar titik kuning
                      </span>
                      <button
                        type="button"
                        onClick={() => fitDraftBuildingInView(draftBuilding)}
                        className="shrink-0 rounded-md border border-[#fde68a]/35 bg-[#fde68a]/12 px-1.5 py-0.5 text-[9.5px] font-bold text-[#fde68a] hover:bg-[#fde68a]/25 active:scale-95"
                      >
                        Pas Layar
                      </button>
                    </div>

                    {/* Smooth Rotation Slider + Quick Angle Buttons */}
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDraftBuilding((prev) =>
                              prev ? { ...prev, rotDeg: (prev.rotDeg + 345) % 360 } : null
                            )
                          }
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white active:scale-95"
                          aria-label="Putar kiri 15 derajat"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={359}
                          step={1}
                          value={draftBuilding.rotDeg}
                          onChange={(e) => {
                            const nextDeg = Number(e.target.value);
                            setDraftBuilding((prev) =>
                              prev ? { ...prev, rotDeg: nextDeg } : null
                            );
                          }}
                          aria-label="Sudut rotasi bangunan"
                          className="h-2 min-w-0 flex-1 cursor-pointer accent-[#f2b705]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraftBuilding((prev) =>
                              prev ? { ...prev, rotDeg: (prev.rotDeg + 15) % 360 } : null
                            )
                          }
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white active:scale-95"
                          aria-label="Putar kanan 15 derajat"
                        >
                          <RotateCw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        {[
                          { label: '-90°', delta: 270 },
                          { label: '-15°', delta: 345 },
                          { label: '0°', absolute: 0 },
                          { label: '+15°', delta: 15 },
                          { label: '+90°', delta: 90 },
                        ].map((btn) => (
                          <button
                            key={btn.label}
                            type="button"
                            onClick={() =>
                              setDraftBuilding((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      rotDeg:
                                        btn.absolute !== undefined
                                          ? btn.absolute
                                          : (prev.rotDeg + (btn.delta ?? 0)) % 360,
                                    }
                                  : null
                              )
                            }
                            className="flex-1 rounded-lg border border-white/12 bg-white/5 py-1 text-[10px] font-bold text-white/85 hover:bg-white/12 active:scale-95"
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Fine Position Nudge D-pad */}
                    <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-1.5">
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] font-semibold text-white/60">Geser:</span>
                        <div className="flex items-center gap-0.5">
                          {([0.5, 2, 5, 15] as const).map((stepVal) => (
                            <button
                              key={stepVal}
                              type="button"
                              onClick={() => setNudgeStep(stepVal)}
                              className={`rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                                nudgeStep === stepVal
                                  ? 'border-[#4ade80] bg-[#4ade80]/25 text-[#86efac]'
                                  : 'border-white/15 bg-white/5 text-white/65 hover:text-white'
                              }`}
                            >
                              {stepVal}m
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {(
                          [
                            { label: 'Geser kiri', east: -nudgeStep, south: 0, Icon: ArrowLeft },
                            { label: 'Geser atas', east: 0, south: -nudgeStep, Icon: ArrowUp },
                            { label: 'Geser bawah', east: 0, south: nudgeStep, Icon: ArrowDown },
                            { label: 'Geser kanan', east: nudgeStep, south: 0, Icon: ArrowRight },
                          ] as const
                        ).map(({ label, east, south, Icon }) => (
                          <button
                            key={label}
                            type="button"
                            aria-label={label}
                            onClick={() =>
                              setDraftBuilding((prev) => {
                                if (!prev) return null;
                                const latScale = 111320;
                                const lonScale = 111320 * Math.cos((prev.lat * Math.PI) / 180);
                                const nextLat =
                                  Math.round((prev.lat - south / latScale) * 1000000) / 1000000;
                                const nextLon =
                                  Math.round((prev.lon + east / lonScale) * 1000000) / 1000000;
                                if (
                                  !isAdmin &&
                                  boundary &&
                                  boundary.length >= MIN_BOUNDARY_POINTS &&
                                  !isPointInsideBoundary({ lat: nextLat, lon: nextLon }, boundary)
                                ) {
                                  setFormError('Bangunan tidak boleh keluar dari garis batas!');
                                  return prev;
                                }
                                setFormError(null);
                                return {
                                  ...prev,
                                  lat: nextLat,
                                  lon: nextLon,
                                };
                              })
                            }
                            className="flex h-7 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white hover:bg-white/15 active:scale-95"
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={draftBuilding.label}
                      onChange={(e) =>
                        setDraftBuilding((prev) =>
                          prev ? { ...prev, label: e.target.value } : null
                        )
                      }
                      maxLength={48}
                      placeholder={
                        draftBuilding.kind === 'minimarket'
                          ? 'Nama toko (default: Indomaret)'
                          : draftBuilding.kind === 'warung_madura'
                            ? 'Nama warung (default: Warung Madura 24 Jam)'
                            : isCommercialKind(draftBuilding.kind)
                              ? COMMERCIAL_META[draftBuilding.kind].placeholder
                              : draftBuilding.kind === 'billboard'
                            ? 'Judul billboard (opsional)'
                            : draftBuilding.kind === 'jembatan'
                              ? 'Nama jembatan (mis. Jembatan Gang 18)'
                              : draftBuilding.kind === 'jembatan_penyeberangan'
                                ? 'Nama JPO (mis. JPO Jl. MT Haryono)'
                                : draftBuilding.kind === 'keramba_ikan'
                                ? 'Nama kolam (mis. Ternak Lele / Nila)'
                                : draftBuilding.kind === 'tanaman_sayur'
                                  ? 'Label (mis. Kebun Sayur PKK)'
                                  : draftBuilding.kind === 'tanaman_hias'
                                    ? 'Label (mis. Taman Bunga RT)'
                                    : draftBuilding.kind === 'pju'
                                      ? 'Label PJU (opsional)'
                                      : 'Label (mis. Rumah Pak Budi, Warung Madura)'
                      }
                      className="h-9 min-w-0 flex-1 rounded-xl border border-white/20 bg-[#0f141a] px-2.5 text-xs text-white placeholder:text-white/40 focus:border-[#4ade80] focus:outline-none"
                    />
                    {draftBuilding.editingId && (() => {
                      const targetCb = customBuildings.find((cb) => cb.id === draftBuilding.editingId);
                      const ownerId = targetCb?.createdById?.trim() ?? '';
                      const allowed =
                        isAdmin ||
                        (Boolean(ownerId) &&
                          ownerId !== 'admin' &&
                          (ownerId.startsWith('g:')
                            ? Boolean(authUserId && ownerId === `g:${authUserId}`)
                            : Boolean(clientId && ownerId === clientId)));
                      return (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setShowDemolishModal(true)}
                          className={`flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold ${
                            allowed
                              ? 'border-[#f87171]/50 bg-[#f87171]/15 text-[#fca5a5]'
                              : 'border-white/15 bg-white/5 text-white/60'
                          }`}
                          aria-label="Hancurkan bangunan"
                          title={
                            targetCb?.createdByName
                              ? `Dibuat oleh ${targetCb.createdByName}`
                              : undefined
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hancurkan
                        </button>
                      );
                    })()}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveDraftBuilding}
                      className="h-9 shrink-0 rounded-xl bg-[#4ade80] px-3 text-[11px] font-extrabold text-[#0c1a12] disabled:opacity-40"
                    >
                      {saving ? '...' : draftBuilding.editingId ? 'Ubah' : 'Simpan'}
                    </button>
                  </div>
                </>
              )}
              {formError && <p className="text-[11px] font-semibold text-[#fca5a5]">{formError}</p>}
            </div>
          ) : (
            <>
              {localAnnouncement && (
                <div className="flex items-start gap-2 rounded-xl border border-[#f2b705]/45 bg-[#2a220c] px-2.5 py-1.5 text-[11px] text-[#fef3c7]">
                  <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f2b705]" />
                  <div className="min-w-0 flex-1 leading-snug">
                    <span className="font-bold text-[#fde68a]">
                      Pengumuman {localAnnouncement.senderName}:{' '}
                    </span>
                    <span>{localAnnouncement.text}</span>
                  </div>
                </div>
              )}

              {canManageRoom && onPostLocalAnnouncement && showAnnouncementForm && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    maxLength={140}
                    value={announcementText}
                    onChange={(e) => setAnnouncementText(e.target.value)}
                    placeholder="Tulis pengumuman lokal untuk warga wilayah ini..."
                    className="h-9 min-w-0 flex-1 rounded-xl border border-[#f2b705]/40 bg-[#0f141a] px-2.5 text-xs text-white placeholder:text-white/40 focus:border-[#f2b705] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={sendingAnnouncement || !announcementText.trim()}
                    onClick={() => void handleSendLocalAnnouncement()}
                    className="h-9 shrink-0 rounded-xl bg-[#f2b705] px-3 text-[11px] font-extrabold text-[#12161c] disabled:opacity-40"
                  >
                    {sendingAnnouncement ? '...' : 'Kirim'}
                  </button>
                </div>
              )}

              <p className="rounded-xl border border-[#f2b705]/40 bg-[#f2b705]/10 px-2.5 py-1.5 text-[11px] font-semibold text-white leading-snug">
                {mode === 'pick_center'
                  ? 'Ketuk titik RT/gang di peta untuk memindahkan pusat lahan kosong.'
                  : !hasAnyItem
                    ? 'Lahan masih kosong! Tekan + Jalur untuk jalan raya/gang/trotoar/sungai atau + Bangunan untuk rumah, jembatan, tanaman, PJU & ternak ikan.'
                    : 'Ketuk + Jalur / + Bangunan untuk lanjut membangun. Ketuk bangunan di peta untuk geser, putar, atau hapus.'}
              </p>

              {formError && <p className="text-[11px] font-semibold text-[#fca5a5]">{formError}</p>}

              {hasAnyItem && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {customRoads.map((cr) => {
                    const meta = ROAD_KIND_META[cr.kind ?? 'gang_sedang'] ?? ROAD_KIND_META.gang_sedang;
                    const isPicking = editingRoadColorId === cr.id;
                    return (
                      <span
                        key={cr.id}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold text-white ${
                          isPicking ? 'border-[#fcd34d] bg-[#1e293b]' : 'border-white/25 bg-[#1e293b]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setEditingRoadColorId((prev) => (prev === cr.id ? null : cr.id))
                          }
                          className="inline-flex items-center gap-1"
                          title="Klik untuk atur lebar & warna jalur"
                        >
                          <span
                            style={{ backgroundColor: cr.color || meta.color }}
                            className="inline-block h-2.5 w-2.5 rounded-full border border-white/40"
                          />
                          {cr.name}
                          <span className="font-mono text-[9px] text-white/60">
                            {cr.width.toFixed(1)}m
                          </span>
                        </button>
                        {canManageRoom && (
                          <button
                            type="button"
                            onClick={() => void onDeleteCustomRoad(cr.id)}
                            className="text-white/55 hover:text-[#fca5a5]"
                            aria-label={`Hapus ${cr.name}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </span>
                    );
                  })}
                  {customBuildings.map((cb) => (
                    <button
                      key={cb.id}
                      type="button"
                      onClick={() => openEditBuilding(cb)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#4ade80]/35 bg-[#10291b] px-2 py-0.5 text-[10px] font-semibold text-[#dcfce7]"
                    >
                      <span
                        style={{ backgroundColor: cb.color || KIND_COLOR[cb.kind] || '#94a3b8' }}
                        className="inline-block h-2 w-2 rounded-full"
                      />
                      {cb.label || (KIND_OPTIONS.find((k) => k.id === cb.kind)?.label ?? 'Rumah')}
                    </button>
                  ))}
                </div>
              )}

              {(() => {
                if (!editingRoadColorId) return null;
                const customTarget = customRoads.find((r) => r.id === editingRoadColorId) ?? null;
                const baseTarget = customTarget
                  ? null
                  : map.roads.find((r) => r.id === editingRoadColorId) ?? null;
                if (!customTarget && !baseTarget) return null;
                if (customTarget && !onUpdateCustomRoad) return null;
                if (baseTarget && !onSetLocalRoadWidth) return null;

                const targetName = customTarget?.name || baseTarget?.name || editingRoadColorId;
                const targetKind = customTarget?.kind ?? baseTarget?.kind ?? 'gang_sedang';
                const currentWidth = roadWidthDraft ?? customTarget?.width ?? baseTarget?.width ?? 5;
                const minW = targetKind === 'saluran_air' ? 0.8 : 1.5;
                const canRecolor =
                  Boolean(customTarget) && targetKind !== 'sungai' && targetKind !== 'saluran_air';

                const commitWidth = async (nextW: number) => {
                  const clamped = Math.round(Math.min(14, Math.max(minW, nextW)) * 10) / 10;
                  setRoadWidthDraft(clamped);
                  setFormError(null);
                  if (customTarget && onUpdateCustomRoad) {
                    const err = await onUpdateCustomRoad(customTarget.id, { width: clamped });
                    if (err) setFormError(err);
                  } else if (baseTarget && onSetLocalRoadWidth) {
                    onSetLocalRoadWidth(baseTarget.id, clamped);
                  }
                  setRoadWidthDraft(null);
                };

                const applyColor = async (nextColor: string) => {
                  if (!customTarget || !onUpdateCustomRoad) return;
                  setFormError(null);
                  const err = await onUpdateCustomRoad(customTarget.id, { color: nextColor });
                  if (err) setFormError(err);
                };

                return (
                  <div className="space-y-1.5 rounded-xl border border-[#fcd34d]/40 bg-[#0f172a]/90 px-2.5 py-2">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[10px] font-bold text-[#fde68a]">
                        {targetName}
                      </span>
                      <span className="shrink-0 rounded border border-white/15 bg-white/8 px-1 py-0.5 text-[8.5px] font-bold text-white/70">
                        {customTarget ? 'Realtime' : 'Lokal'}
                      </span>
                      <span className="ml-auto shrink-0 font-mono text-[10.5px] font-bold text-[#7dd3fc]">
                        {currentWidth.toFixed(1)} m
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingRoadColorId(null)}
                        aria-label="Tutup editor jalur"
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-white/20 bg-white/10 text-white/80 hover:bg-white/20"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>

                    {/* Width adjustment row */}
                    <div className="flex items-center gap-1.5">
                      <span className="shrink-0 text-[9.5px] font-bold text-white/70">Lebar:</span>
                      <button
                        type="button"
                        aria-label={`Perkecil lebar ${targetName}`}
                        onClick={() => void commitWidth(currentWidth - 0.5)}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/20 bg-white/10 text-white hover:bg-white/20"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <input
                        type="range"
                        min={minW}
                        max={14}
                        step={0.1}
                        value={currentWidth}
                        onChange={(e) => setRoadWidthDraft(Number(e.target.value))}
                        onPointerUp={(e) =>
                          void commitWidth(Number((e.target as HTMLInputElement).value))
                        }
                        onTouchEnd={(e) =>
                          void commitWidth(Number((e.target as HTMLInputElement).value))
                        }
                        onKeyUp={(e) =>
                          void commitWidth(Number((e.target as HTMLInputElement).value))
                        }
                        aria-label={`Atur lebar ${targetName}`}
                        className="h-1.5 flex-1 cursor-pointer accent-[#38bdf8]"
                      />
                      <button
                        type="button"
                        aria-label={`Perlebar ${targetName}`}
                        onClick={() => void commitWidth(currentWidth + 0.5)}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/20 bg-white/10 text-white hover:bg-white/20"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      {baseTarget && onSetLocalRoadWidth && (
                        <button
                          type="button"
                          onClick={() => {
                            onSetLocalRoadWidth(baseTarget.id, null);
                            setRoadWidthDraft(null);
                          }}
                          className="shrink-0 rounded-md border border-white/20 bg-white/5 px-1.5 py-0.5 text-[9px] font-bold text-white/75 hover:bg-white/15"
                        >
                          Reset
                        </button>
                      )}
                    </div>

                    {/* Color picker row (for non-water custom roads) */}
                    {canRecolor && customTarget && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
                        <span className="shrink-0 text-[9.5px] font-bold text-white/70">Warna:</span>
                        <button
                          type="button"
                          onClick={() => void applyColor('')}
                          className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold ${
                            !customTarget.color
                              ? 'border-white bg-white text-[#0f172a]'
                              : 'border-white/20 bg-white/5 text-white/75'
                          }`}
                        >
                          Default
                        </button>
                        {ROAD_COLOR_PRESETS.map((c) => {
                          const active =
                            (customTarget.color ?? '').toLowerCase() === c.hex.toLowerCase();
                          return (
                            <button
                              key={c.hex}
                              type="button"
                              onClick={() => void applyColor(c.hex)}
                              title={c.label}
                              aria-label={`Ubah warna ${customTarget.name} ke ${c.label}`}
                              className={`h-5 w-5 shrink-0 rounded-full border-2 transition-transform ${
                                active ? 'border-white scale-110' : 'border-white/25'
                              }`}
                              style={{ backgroundColor: c.hex }}
                            />
                          );
                        })}
                        <input
                          type="color"
                          value={customTarget.color || '#64748b'}
                          onChange={(e) => void applyColor(e.target.value)}
                          aria-label={`Pilih warna custom untuk ${customTarget.name}`}
                          className="h-5 w-6 shrink-0 cursor-pointer rounded border border-white/25 bg-transparent p-0"
                        />
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex items-center justify-between gap-2 text-[11px] text-white/65">
                <span className="truncate">
                  {objectiveText}
                  {distanceMeters !== null ? ` · ${distanceMeters} m` : ''}
                </span>
                {activeThreat && (
                  <button
                    type="button"
                    onClick={() => {
                      const lmap = leafletRef.current;
                      if (!lmap) return;
                      lmap.setView(localToLatLon(activeThreat.x, activeThreat.z, map.center), 19, {
                        animate: true,
                      });
                    }}
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide text-white cursor-pointer active:scale-95 ${
                      activeThreat.kind === 'maling'
                        ? 'border-red-300/60 bg-red-600 shadow-[0_0_10px_rgba(239,68,68,0.75)]'
                        : 'border-orange-300/60 bg-orange-600 shadow-[0_0_10px_rgba(249,115,22,0.75)]'
                    }`}
                  >
                    {activeThreat.kind === 'maling' ? 'MALING' : 'PREMAN'} ·{' '}
                    {Math.max(
                      0,
                      Math.round(Math.hypot(activeThreat.x - playerX, activeThreat.z - playerZ))
                    )}{' '}
                    m
                  </button>
                )}
                <div className="flex shrink-0 items-center gap-2">
                  {canManageRoom && onPostLocalAnnouncement && (
                    <button
                      type="button"
                      onClick={() => setShowAnnouncementForm((v) => !v)}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#fcd34d] underline-offset-2 hover:underline"
                    >
                      <Megaphone className="h-3 w-3" />
                      {showAnnouncementForm ? 'Tutup Info' : 'Info Warga'}
                    </button>
                  )}
                  {!isGuest &&
                    canManageRoom &&
                    hasAnyItem &&
                    (confirmReset ? (
                      <span className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleConfirmReset}
                          className="rounded-lg bg-[#ef4444] px-2 py-0.5 text-[10px] font-bold text-white"
                        >
                          Ya, kosongkan
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          className="rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white"
                        >
                          Batal
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmReset(true)}
                        className="shrink-0 text-[10px] font-semibold text-[#fca5a5] underline-offset-2 hover:underline"
                      >
                        Kosongkan
                      </button>
                    ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {showDemolishModal && draftBuilding?.editingId && (() => {
        const targetCb = customBuildings.find((cb) => cb.id === draftBuilding.editingId);
        const ownerId = targetCb?.createdById?.trim() ?? '';
        const canDemolish =
          isAdmin ||
          (Boolean(ownerId) &&
            ownerId !== 'admin' &&
            (ownerId.startsWith('g:')
              ? Boolean(authUserId && ownerId === `g:${authUserId}`)
              : Boolean(clientId && ownerId === clientId)));
        return (
          <DemolishRequestModal
            buildingId={draftBuilding.editingId}
            buildingLabel={
              draftBuilding.label ||
              KIND_OPTIONS.find((k) => k.id === draftBuilding.kind)?.label ||
              'Bangunan'
            }
            buildingKind={draftBuilding.kind}
            isAdmin={isAdmin}
            canDemolish={canDemolish}
            creatorName={targetCb?.createdByName}
            isCustom
            isGuest={isGuest}
            onDirectDemolish={handleDeleteEditingBuilding}
            onOpenAdminLogin={() => onOpenAdminLogin?.()}
            onClose={() => setShowDemolishModal(false)}
          />
        );
      })()}
    </div>
  );
}

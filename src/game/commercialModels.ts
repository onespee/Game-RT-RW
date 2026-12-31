import * as THREE from 'three';
import { createDynamicSignTexture, ProceduralTextures } from './textures';
import type { BuildingKind } from './types';
import { buildUnismaCampus } from './unismaModel';

export type CommercialKind =
  | 'resto'
  | 'cafe'
  | 'depot'
  | 'toko_komputer'
  | 'distro'
  | 'apotek'
  | 'laundry'
  | 'barbershop'
  | 'bakery'
  | 'bengkel'
  | 'fotokopi'
  | 'alfamart'
  | 'superindo'
  | 'ramayana'
  | 'mall'
  | 'toko_bangunan'
  | 'pegadaian'
  | 'warung_bahari'
  | 'warung_padang'
  | 'warung_tenda'
  | 'gerobak_jualan'
  | 'unisma';

export interface CommercialMeta {
  defaultLabel: string;
  subtitle: string;
  accentHex: string;
  secondaryHex: string;
  wallHex: number;
  lightHex: number;
  signTextHex: string;
  signBorderHex: string;
  defaultW: number;
  defaultD: number;
  defaultH: number;
  badgeLetter: string;
  shortLabel: string;
  placeholder: string;
}

export const COMMERCIAL_META: Record<CommercialKind, CommercialMeta> = {
  resto: {
    defaultLabel: 'RESTO NUSANTARA',
    subtitle: 'Makan Enak · Prasmanan · Minuman',
    accentHex: '#b45309',
    secondaryHex: '#78350f',
    wallHex: 0xf6ece0,
    lightHex: 0xffd599,
    signTextHex: '#fef3c7',
    signBorderHex: '#f59e0b',
    defaultW: 11.0,
    defaultD: 8.5,
    defaultH: 5.4,
    badgeLetter: 'RM',
    shortLabel: 'Resto',
    placeholder: 'Nama resto (default: Resto Nusantara)',
  },
  cafe: {
    defaultLabel: 'KOPI DINOYO',
    subtitle: 'Espresso · Matcha · Nongkrong',
    accentHex: '#0f766e',
    secondaryHex: '#1f2937',
    wallHex: 0x334155,
    lightHex: 0xffe4b5,
    signTextHex: '#ffffff',
    signBorderHex: '#f59e0b',
    defaultW: 9.5,
    defaultD: 7.5,
    defaultH: 5.2,
    badgeLetter: 'CF',
    shortLabel: 'Cafe',
    placeholder: 'Nama cafe (default: Kopi Dinoyo)',
  },
  depot: {
    defaultLabel: 'DEPOT MAKAN BU RT',
    subtitle: 'Nasi Campur · Rawon · Soto · Es Teh',
    accentHex: '#ea580c',
    secondaryHex: '#0f766e',
    wallHex: 0xfff7ed,
    lightHex: 0xfff3d4,
    signTextHex: '#ffffff',
    signBorderHex: '#facc15',
    defaultW: 7.8,
    defaultD: 6.2,
    defaultH: 4.0,
    badgeLetter: 'DP',
    shortLabel: 'Depot',
    placeholder: 'Nama depot (default: Depot Makan Bu RT)',
  },
  toko_komputer: {
    defaultLabel: 'DINOYO KOMPUTER',
    subtitle: 'Laptop · Rakit PC · Servis · Aksesoris',
    accentHex: '#0284c7',
    secondaryHex: '#0f172a',
    wallHex: 0xe2e8f0,
    lightHex: 0xcbeafe,
    signTextHex: '#e0f2fe',
    signBorderHex: '#38bdf8',
    defaultW: 8.5,
    defaultD: 7.0,
    defaultH: 4.8,
    badgeLetter: 'PC',
    shortLabel: 'Toko PC',
    placeholder: 'Nama toko komputer (default: Dinoyo Komputer)',
  },
  distro: {
    defaultLabel: 'MALANG DISTRO',
    subtitle: 'Kaos · Hoodie · Denim · Streetwear',
    accentHex: '#dc2626',
    secondaryHex: '#18181b',
    wallHex: 0x27272a,
    lightHex: 0xfde68a,
    signTextHex: '#ffffff',
    signBorderHex: '#f8fafc',
    defaultW: 8.5,
    defaultD: 7.0,
    defaultH: 4.9,
    badgeLetter: 'DS',
    shortLabel: 'Distro',
    placeholder: 'Nama distro (default: Malang Distro)',
  },
  apotek: {
    defaultLabel: 'APOTEK SEHAT',
    subtitle: 'Obat · Vitamin · Cek Tensi',
    accentHex: '#059669',
    secondaryHex: '#065f46',
    wallHex: 0xf8fafc,
    lightHex: 0xdcfce7,
    signTextHex: '#ffffff',
    signBorderHex: '#a7f3d0',
    defaultW: 8.2,
    defaultD: 6.8,
    defaultH: 4.6,
    badgeLetter: 'AP',
    shortLabel: 'Apotek',
    placeholder: 'Nama apotek (default: Apotek Sehat)',
  },
  laundry: {
    defaultLabel: 'LAUNDRY EXPRESS',
    subtitle: 'Cuci · Kering · Setrika Kiloan',
    accentHex: '#0ea5e9',
    secondaryHex: '#0369a1',
    wallHex: 0xf0f9ff,
    lightHex: 0xe0f2fe,
    signTextHex: '#ffffff',
    signBorderHex: '#7dd3fc',
    defaultW: 7.4,
    defaultD: 6.0,
    defaultH: 4.2,
    badgeLetter: 'LD',
    shortLabel: 'Laundry',
    placeholder: 'Nama laundry (default: Laundry Express)',
  },
  barbershop: {
    defaultLabel: 'GENTLEMAN BARBER',
    subtitle: 'Fade · Potong Rapi · Cukur',
    accentHex: '#991b1b',
    secondaryHex: '#1c1917',
    wallHex: 0x3b2f2f,
    lightHex: 0xffedd5,
    signTextHex: '#fef3c7',
    signBorderHex: '#d97706',
    defaultW: 7.0,
    defaultD: 6.0,
    defaultH: 4.4,
    badgeLetter: 'BB',
    shortLabel: 'Barber',
    placeholder: 'Nama barbershop (default: Gentleman Barber)',
  },
  bakery: {
    defaultLabel: 'ROTIKU BAKERY',
    subtitle: 'Roti Fresh · Kue · Pastry',
    accentHex: '#d97706',
    secondaryHex: '#451a03',
    wallHex: 0xfef3c7,
    lightHex: 0xffe8a3,
    signTextHex: '#ffffff',
    signBorderHex: '#fde68a',
    defaultW: 8.0,
    defaultD: 6.5,
    defaultH: 4.6,
    badgeLetter: 'BK',
    shortLabel: 'Bakery',
    placeholder: 'Nama bakery (default: Rotiku Bakery)',
  },
  bengkel: {
    defaultLabel: 'BENGKEL JAYA MOTOR',
    subtitle: 'Servis · Ganti Oli · Tambal Ban',
    accentHex: '#dc2626',
    secondaryHex: '#1e293b',
    wallHex: 0x64748b,
    lightHex: 0xfff4d6,
    signTextHex: '#fef08a',
    signBorderHex: '#facc15',
    defaultW: 9.0,
    defaultD: 7.2,
    defaultH: 4.6,
    badgeLetter: 'BG',
    shortLabel: 'Bengkel',
    placeholder: 'Nama bengkel (default: Bengkel Jaya Motor)',
  },
  fotokopi: {
    defaultLabel: 'FOTOKOPI & PRINT',
    subtitle: 'Fotokopi · Print Kilat · Jilid Skripsi',
    accentHex: '#eab308',
    secondaryHex: '#1d4ed8',
    wallHex: 0xfefce8,
    lightHex: 0xfef9c3,
    signTextHex: '#1e3a8a',
    signBorderHex: '#1d4ed8',
    defaultW: 7.2,
    defaultD: 5.8,
    defaultH: 4.2,
    badgeLetter: 'FC',
    shortLabel: 'Fotokopi',
    placeholder: 'Nama fotokopi (default: Fotokopi & Print)',
  },
  alfamart: {
    defaultLabel: 'ALFAMART',
    subtitle: 'Belanja Puas · Harga Pas · 24 Jam',
    accentHex: '#dc2626',
    secondaryHex: '#1d4ed8',
    wallHex: 0xf8fafc,
    lightHex: 0xfff8dc,
    signTextHex: '#fef08a',
    signBorderHex: '#1d4ed8',
    defaultW: 9.2,
    defaultD: 7.4,
    defaultH: 4.8,
    badgeLetter: 'AM',
    shortLabel: 'Alfamart',
    placeholder: 'Nama cabang (default: Alfamart)',
  },
  superindo: {
    defaultLabel: 'SUPER INDO',
    subtitle: 'Lebih Segar · Lebih Hemat · Lebih Dekat',
    accentHex: '#b91c1c',
    secondaryHex: '#1e3a8a',
    wallHex: 0xf1f5f9,
    lightHex: 0xfef9c3,
    signTextHex: '#ffffff',
    signBorderHex: '#facc15',
    defaultW: 16.0,
    defaultD: 12.0,
    defaultH: 6.4,
    badgeLetter: 'SI',
    shortLabel: 'Superindo',
    placeholder: 'Nama cabang (default: Super Indo)',
  },
  ramayana: {
    defaultLabel: 'RAMAYANA',
    subtitle: 'Department Store · Fashion · Keluarga',
    accentHex: '#c81e1e',
    secondaryHex: '#facc15',
    wallHex: 0xfef2f2,
    lightHex: 0xfef08a,
    signTextHex: '#fef08a',
    signBorderHex: '#facc15',
    defaultW: 18.0,
    defaultD: 13.0,
    defaultH: 10.2,
    badgeLetter: 'RY',
    shortLabel: 'Ramayana',
    placeholder: 'Nama cabang (default: Ramayana)',
  },
  mall: {
    defaultLabel: 'DINOYO MALL',
    subtitle: 'Shopping · Culinary · Entertainment',
    accentHex: '#1e293b',
    secondaryHex: '#38bdf8',
    wallHex: 0xdbeafe,
    lightHex: 0xe0f2fe,
    signTextHex: '#ffffff',
    signBorderHex: '#38bdf8',
    defaultW: 22.0,
    defaultD: 16.0,
    defaultH: 12.8,
    badgeLetter: 'ML',
    shortLabel: 'Mall',
    placeholder: 'Nama mall (default: Dinoyo Mall)',
  },
  toko_bangunan: {
    defaultLabel: 'TOKO BANGUNAN JAYA',
    subtitle: 'Semen · Bata · Pipa · Cat · Besi',
    accentHex: '#d97706',
    secondaryHex: '#334155',
    wallHex: 0xe2e8f0,
    lightHex: 0xffedd5,
    signTextHex: '#fef3c7',
    signBorderHex: '#facc15',
    defaultW: 10.5,
    defaultD: 8.0,
    defaultH: 4.8,
    badgeLetter: 'TB',
    shortLabel: 'Material',
    placeholder: 'Nama toko (default: Toko Bangunan Jaya)',
  },
  pegadaian: {
    defaultLabel: 'PEGADAIAN',
    subtitle: 'Mengatasi Masalah Tanpa Masalah',
    accentHex: '#006a4e',
    secondaryHex: '#84cc16',
    wallHex: 0xf8fafc,
    lightHex: 0xdcfce7,
    signTextHex: '#ffffff',
    signBorderHex: '#fde047',
    defaultW: 9.0,
    defaultD: 7.2,
    defaultH: 5.0,
    badgeLetter: 'PG',
    shortLabel: 'Pegadaian',
    placeholder: 'Nama cabang (default: Pegadaian)',
  },
  warung_bahari: {
    defaultLabel: 'WARTEG BAHARI',
    subtitle: 'Masakan Rumahan · Murah · Buka 24 Jam',
    accentHex: '#ea580c',
    secondaryHex: '#16a34a',
    wallHex: 0xfef08a,
    lightHex: 0xfef9c3,
    signTextHex: '#ffffff',
    signBorderHex: '#16a34a',
    defaultW: 7.4,
    defaultD: 5.8,
    defaultH: 4.0,
    badgeLetter: 'WB',
    shortLabel: 'W. Bahari',
    placeholder: 'Nama warteg (default: Warteg Bahari)',
  },
  warung_padang: {
    defaultLabel: 'RM PADANG SEDERHANA',
    subtitle: 'Rendang · Gulai · Ayam Pop · Sambal Ijo',
    accentHex: '#b91c1c',
    secondaryHex: '#d97706',
    wallHex: 0xfffbeb,
    lightHex: 0xfde68a,
    signTextHex: '#fef08a',
    signBorderHex: '#f59e0b',
    defaultW: 9.6,
    defaultD: 7.6,
    defaultH: 4.8,
    badgeLetter: 'PD',
    shortLabel: 'RM Padang',
    placeholder: 'Nama RM (default: RM Padang Sederhana)',
  },
  warung_tenda: {
    defaultLabel: 'WARUNG TENDA',
    subtitle: 'Pecel Lele · Ayam Goreng · Sari Laut',
    accentHex: '#ea580c',
    secondaryHex: '#1d4ed8',
    wallHex: 0xfef3c7,
    lightHex: 0xffd580,
    signTextHex: '#fef08a',
    signBorderHex: '#facc15',
    defaultW: 5.4,
    defaultD: 3.8,
    defaultH: 2.8,
    badgeLetter: 'WT',
    shortLabel: 'W. Tenda',
    placeholder: 'Nama tenda (default: Warung Tenda)',
  },
  gerobak_jualan: {
    defaultLabel: 'GEROBAK JUALAN',
    subtitle: 'Bakso · Mie Ayam · Gorengan · Es',
    accentHex: '#2563eb',
    secondaryHex: '#92400e',
    wallHex: 0xf8fafc,
    lightHex: 0xffe49e,
    signTextHex: '#fef08a',
    signBorderHex: '#facc15',
    defaultW: 2.6,
    defaultD: 1.8,
    defaultH: 2.2,
    badgeLetter: 'GB',
    shortLabel: 'Gerobak',
    placeholder: 'Nama dagangan (default: Gerobak Jualan)',
  },
  unisma: {
    defaultLabel: 'KAMPUS UNISMA',
    subtitle: 'Universitas Islam Malang · Tanpa Jalan Raya',
    accentHex: '#15803d',
    secondaryHex: '#f8fafc',
    wallHex: 0xebeef2,
    lightHex: 0xfef3c7,
    signTextHex: '#fef08a',
    signBorderHex: '#16a34a',
    defaultW: 46.0,
    defaultD: 30.0,
    defaultH: 30.0,
    badgeLetter: 'UM',
    shortLabel: 'UNISMA',
    placeholder: 'Nama kampus (default: UNISMA)',
  },
};

export const COMMERCIAL_KINDS = new Set<CommercialKind>(
  Object.keys(COMMERCIAL_META) as CommercialKind[]
);

export function isCommercialKind(kind?: string | null): kind is CommercialKind {
  return Boolean(kind && COMMERCIAL_KINDS.has(kind as CommercialKind));
}

export function getCommercialDefaultLabel(kind: BuildingKind): string | null {
  return isCommercialKind(kind) ? COMMERCIAL_META[kind].defaultLabel : null;
}

function createStripedAwningTexture(
  colorA: string,
  colorB: string,
  anisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const stripes = 8;
  const sw = c.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * sw, 0, sw + 1, c.height);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, c.height - 16, c.width, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

function createBarberPoleTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.save();
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate(-Math.PI / 5);
  for (let y = -320; y < 320; y += 56) {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-200, y, 400, 18);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(-200, y + 28, 400, 18);
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

function createStandBannerTexture(
  bgHex: string,
  title: string,
  line2: string,
  textHex: string,
  anisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = textHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, c.width - 28, c.height - 28);
  ctx.fillStyle = textHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 42px system-ui, -apple-system, sans-serif';
  const words = title.split(/\s+/).slice(0, 3);
  words.forEach((w, idx) => {
    ctx.fillText(w, c.width / 2, 110 + idx * 54);
  });
  ctx.font = '700 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(line2, c.width / 2, 310);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function addPlanterBox(
  parent: THREE.Group,
  x: number,
  z: number,
  potColor = 0x78716c,
  leafColor = 0x16a34a
): void {
  const pot = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.42, 0.56),
    new THREE.MeshStandardMaterial({ color: potColor, roughness: 0.85 })
  );
  pot.position.set(x, 0.21, z);
  pot.castShadow = true;
  pot.receiveShadow = true;
  parent.add(pot);

  const soil = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.08, 0.46),
    new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.96 })
  );
  soil.position.set(x, 0.42, z);
  parent.add(soil);

  const bushMat = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.78 });
  const bush1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), bushMat);
  bush1.position.set(x - 0.12, 0.62, z);
  bush1.castShadow = true;
  parent.add(bush1);
  const bush2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.23, 0), bushMat);
  bush2.position.set(x + 0.16, 0.58, z + 0.05);
  bush2.castShadow = true;
  parent.add(bush2);
}

function addOutdoorTableSet(
  parent: THREE.Group,
  x: number,
  z: number,
  woodHex: number,
  withUmbrella: boolean,
  umbrellaHex: number
): void {
  const tableMat = new THREE.MeshStandardMaterial({ color: woodHex, roughness: 0.58 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.42 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.07, 14), tableMat);
  top.position.set(x, 0.74, z);
  top.castShadow = true;
  top.receiveShadow = true;
  parent.add(top);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.74, 8), legMat);
  leg.position.set(x, 0.37, z);
  parent.add(leg);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.06, 10), legMat);
  base.position.set(x, 0.03, z);
  parent.add(base);

  // Two chairs on sides
  for (const dir of [-1, 1]) {
    const cx = x + dir * 0.72;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.38), tableMat);
    seat.position.set(cx, 0.44, z);
    seat.castShadow = true;
    parent.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.38), tableMat);
    back.position.set(cx + dir * 0.16, 0.64, z);
    parent.add(back);
    const cLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.44, 6), legMat);
    cLeg.position.set(cx, 0.22, z);
    parent.add(cLeg);
  }

  if (withUmbrella) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.25, 8), legMat);
    pole.position.set(x, 1.15, z);
    pole.castShadow = true;
    parent.add(pole);
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(1.18, 0.5, 8),
      new THREE.MeshStandardMaterial({ color: umbrellaHex, roughness: 0.75 })
    );
    canopy.position.set(x, 2.25, z);
    canopy.castShadow = true;
    parent.add(canopy);
  }
}

export function buildCommercialBuilding(
  kind: CommercialKind,
  width: number,
  depth: number,
  height: number,
  textures: ProceduralTextures,
  customLabel?: string,
  customColor?: string,
  maxAnisotropy = 4
): { group: THREE.Group; lampBulbs: THREE.MeshStandardMaterial[]; lightHex: number } {
  const meta = COMMERCIAL_META[kind];
  const g = new THREE.Group();
  const lampBulbs: THREE.MeshStandardMaterial[] = [];

  const validHex =
    customColor && /^#[0-9a-fA-F]{6}$/.test(customColor.trim()) ? customColor.trim() : null;
  const accentHex = validHex ?? meta.accentHex;
  const accentCol = new THREE.Color(accentHex);
  const accentNum = accentCol.getHex();
  const secondaryCol = new THREE.Color(meta.secondaryHex);

  if (kind === 'unisma') {
    const campusGroup = buildUnismaCampus(width, depth, height, customLabel);
    return { group: campusGroup, lampBulbs: [], lightHex: meta.lightHex };
  }

  // Open-air non-permanent structures: Warung Tenda & Gerobak Jualan
  if (kind === 'gerobak_jualan') {
    const cartMat = new THREE.MeshStandardMaterial({ color: accentNum, roughness: 0.52, metalness: 0.12 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.72 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.72 });
    const alu = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.3, metalness: 0.7 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });

    // Compact wooden/painted body on wheels
    const bodyBox = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.78, 0.86), wood);
    bodyBox.position.set(0, 0.74, 0);
    bodyBox.castShadow = true;
    bodyBox.receiveShadow = true;
    g.add(bodyBox);

    const lowerAccent = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.34, 0.9), cartMat);
    lowerAccent.position.set(0, 0.54, 0);
    g.add(lowerAccent);

    // Top stainless counter
    const counter = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.96), alu);
    counter.position.set(0, 1.15, 0);
    g.add(counter);

    // Front glass display case (etalase gerobak)
    const caseGlass = new THREE.Mesh(
      new THREE.BoxGeometry(1.06, 0.62, 0.68),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.42,
        roughness: 0.08,
        metalness: 0.25,
        depthWrite: false,
      })
    );
    caseGlass.position.set(-0.28, 1.49, 0);
    g.add(caseGlass);

    // Aluminum corner frame of glass case
    for (const fx of [-0.8, 0.24]) {
      for (const fz of [-0.33, 0.33]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.64, 0.04), alu);
        post.position.set(fx, 1.49, fz);
        g.add(post);
      }
    }
    // Food trays & hanging noodles/bakso hint inside case
    const foodColors = [0xd97706, 0xeab308, 0xb91c1c, 0x16a34a];
    for (let i = 0; i < 4; i++) {
      const tray = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.12, 0.44),
        new THREE.MeshStandardMaterial({ color: foodColors[i], roughness: 0.7 })
      );
      tray.position.set(-0.62 + i * 0.23, 1.24, 0);
      g.add(tray);
    }

    // Stainless soup pot (dandang bakso) on right side + LPG tank underneath
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.21, 0.42, 12), alu);
    pot.position.set(0.56, 1.38, 0);
    pot.castShadow = true;
    g.add(pot);
    const potLid = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 0.06, 12), alu);
    potLid.position.set(0.56, 1.62, 0);
    g.add(potLid);
    const lpg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.36, 10),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.42, metalness: 0.3 })
    );
    lpg.position.set(0.56, 0.22, 0.56);
    g.add(lpg);

    // Push handles
    for (const hz of [-0.36, 0.36]) {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.52, 6), metal);
      handle.rotation.z = Math.PI / 2;
      handle.position.set(1.12, 1.02, hz);
      g.add(handle);
    }

    // Two large spoked wheels + front caster leg
    for (const wz of [-0.48, 0.48]) {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 16), wheelMat);
      wheel.position.set(-0.36, 0.32, wz);
      wheel.castShadow = true;
      g.add(wheel);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), metal);
      hub.rotation.x = Math.PI / 2;
      hub.position.set(-0.36, 0.32, wz);
      g.add(hub);
      const sp1 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.03, 0.03), metal);
      sp1.position.set(-0.36, 0.32, wz);
      g.add(sp1);
      const sp2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.54, 0.03), metal);
      sp2.position.set(-0.36, 0.32, wz);
      g.add(sp2);
    }
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.36, 0.07), metal);
    leg.position.set(0.66, 0.18, -0.32);
    g.add(leg);
    const leg2 = leg.clone();
    leg2.position.z = 0.32;
    g.add(leg2);

    // Tall corner posts & sloped mini canopy roof + signboard
    for (const px of [-0.88, 0.88]) {
      for (const pz of [-0.42, 0.42]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.92, 0.045), metal);
        p.position.set(px, 1.62, pz);
        g.add(p);
      }
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.06, 1.35), cartMat);
    roof.position.set(0, 2.08, 0.06);
    roof.rotation.x = 0.12;
    roof.castShadow = true;
    g.add(roof);

    const signTex = createDynamicSignTexture(
      accentHex,
      meta.signBorderHex,
      (customLabel?.trim() || meta.defaultLabel).toUpperCase(),
      meta.subtitle,
      meta.signTextHex,
      maxAnisotropy
    );
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: new THREE.Color(meta.lightHex),
      emissiveMap: signTex,
      emissiveIntensity: 0.45,
      roughness: 0.32,
    });
    lampBulbs.push(signMat);
    const signFront = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 0.42), signMat);
    signFront.position.set(0, 2.04, 0.72);
    g.add(signFront);

    // Hanging warm bare bulb inside cart
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: meta.lightHex,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    });
    lampBulbs.push(bulbMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), bulbMat);
    bulb.position.set(0, 1.88, 0.08);
    g.add(bulb);

    // Two plastic customer stools next to the cart
    const stoolMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.48 });
    for (const sx of [-0.55, 0.25]) {
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.4, 8), stoolMat);
      stool.position.set(sx, 0.2, 0.92);
      stool.castShadow = true;
      g.add(stool);
    }

    return { group: g, lampBulbs, lightHex: meta.lightHex };
  }

  if (kind === 'warung_tenda') {
    const tw = Math.max(3.8, Math.min(10, width || meta.defaultW));
    const td = Math.max(2.8, Math.min(7, depth || meta.defaultD));
    const th = 2.65;
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.65 });
    const tarpMat = new THREE.MeshStandardMaterial({ color: accentNum, roughness: 0.78, side: THREE.DoubleSide });
    const wood = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.75 });
    const stoolBlue = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 });
    const stoolRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });

    // Light woven ground mat under tent
    const matPad = new THREE.Mesh(
      new THREE.BoxGeometry(tw + 0.3, 0.04, td + 0.3),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.96 })
    );
    matPad.position.set(0, 0.02, 0);
    matPad.receiveShadow = true;
    g.add(matPad);

    // 4 steel/bamboo corner poles + mid poles for wider tents
    const xs = tw > 6 ? [-tw * 0.47, 0, tw * 0.47] : [-tw * 0.47, tw * 0.47];
    for (const px of xs) {
      for (const pz of [-td * 0.46, td * 0.46]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, th, 8), poleMat);
        pole.position.set(px, th / 2, pz);
        pole.castShadow = true;
        g.add(pole);
      }
    }
    // Ridge beam
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.3, 0.06, 0.06), poleMat);
    ridge.position.set(0, th + 0.56, 0);
    g.add(ridge);

    // Sloped tarpaulin tarp roof (two angled sheets)
    const halfD = td * 0.54;
    const slopeLen = Math.hypot(halfD, 0.62);
    const angle = Math.atan2(0.62, halfD);
    const roofFront = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.42, 0.05, slopeLen), tarpMat);
    roofFront.position.set(0, th + 0.28, halfD * 0.46);
    roofFront.rotation.x = angle;
    roofFront.castShadow = true;
    g.add(roofFront);
    const roofBack = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.42, 0.05, slopeLen), tarpMat);
    roofBack.position.set(0, th + 0.28, -halfD * 0.46);
    roofBack.rotation.x = -angle;
    roofBack.castShadow = true;
    g.add(roofBack);

    // Draped spanduk cloth banners wrapping back & sides (signature street-food tent look!)
    const signTex = createDynamicSignTexture(
      accentHex,
      meta.signBorderHex,
      (customLabel?.trim() || meta.defaultLabel).toUpperCase(),
      meta.subtitle,
      meta.signTextHex,
      maxAnisotropy
    );
    const bannerMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: new THREE.Color(meta.lightHex),
      emissiveMap: signTex,
      emissiveIntensity: 0.34,
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    lampBulbs.push(bannerMat);

    // Front valance banner hanging from eaves
    const frontValance = new THREE.Mesh(new THREE.PlaneGeometry(tw + 0.1, 0.72), bannerMat);
    frontValance.position.set(0, th - 0.16, td * 0.49);
    g.add(frontValance);

    // Side & back lower cloth privacy screens
    const sideClothGeo = new THREE.PlaneGeometry(td * 0.92, 1.38);
    const backCloth = new THREE.Mesh(new THREE.PlaneGeometry(tw * 0.94, 1.65), bannerMat);
    backCloth.position.set(0, 1.25, -td * 0.46);
    g.add(backCloth);
    const leftCloth = new THREE.Mesh(sideClothGeo, tarpMat);
    leftCloth.rotation.y = Math.PI / 2;
    leftCloth.position.set(-tw * 0.47, 1.08, 0);
    g.add(leftCloth);
    const rightCloth = new THREE.Mesh(sideClothGeo, tarpMat);
    rightCloth.rotation.y = -Math.PI / 2;
    rightCloth.position.set(tw * 0.47, 1.08, 0);
    g.add(rightCloth);

    // Long dining table & benches + plastic stools
    const tableW = Math.min(tw * 0.68, 3.6);
    const table = new THREE.Mesh(new THREE.BoxGeometry(tableW, 0.08, 0.88), wood);
    table.position.set(-0.2, 0.76, 0.2);
    table.castShadow = true;
    g.add(table);
    for (const lx of [-tableW * 0.42, tableW * 0.42]) {
      for (const lz of [-0.3, 0.3]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 0.06), wood);
        leg.position.set(-0.2 + lx, 0.37, 0.2 + lz);
        g.add(leg);
      }
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(tableW * 0.96, 0.06, 0.32), wood);
    bench.position.set(-0.2, 0.46, 0.88);
    g.add(bench);
    for (let i = 0; i < 4; i++) {
      const stool = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.21, 0.42, 8),
        i % 2 === 0 ? stoolBlue : stoolRed
      );
      stool.position.set(-tableW * 0.4 + i * (tableW * 0.26), 0.21, -0.52);
      g.add(stool);
    }

    // Side cooking table + frying wok & LPG
    const cookTable = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.76, 0.68), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.42, metalness: 0.5 }));
    cookTable.position.set(tw * 0.32, 0.38, -td * 0.12);
    g.add(cookTable);
    const wok = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.14, 0.14, 12), poleMat);
    wok.position.set(tw * 0.32, 0.84, -td * 0.12);
    g.add(wok);

    // Warm hanging bare bulbs under tent ridge
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: meta.lightHex,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    });
    lampBulbs.push(bulbMat);
    for (const bx of [-tw * 0.22, tw * 0.22]) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), bulbMat);
      bulb.position.set(bx, th + 0.12, 0.05);
      g.add(bulb);
    }

    return { group: g, lampBulbs, lightHex: meta.lightHex };
  }

  const isLarge = kind === 'mall' || kind === 'superindo' || kind === 'ramayana';
  const w = Math.max(5.8, Math.min(isLarge ? 36 : 24, width || meta.defaultW));
  const d = Math.max(4.8, Math.min(isLarge ? 26 : 18, depth || meta.defaultD));
  const h = Math.max(
    kind === 'mall' ? 10.5 : kind === 'ramayana' ? 8.5 : 3.6,
    Math.min(isLarge ? 18 : 8.5, height || meta.defaultH)
  );

  const accentMat = new THREE.MeshStandardMaterial({ color: accentNum, roughness: 0.48, metalness: 0.08 });
  const secondaryMat = new THREE.MeshStandardMaterial({ color: secondaryCol, roughness: 0.62, metalness: 0.2 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.34 });
  const aluMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.75, roughness: 0.28 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.62 });
  const lightWoodMat = new THREE.MeshStandardMaterial({ color: 0xc28a52, roughness: 0.64 });

  // Ground apron / front patio terrace
  const apronExtraZ = kind === 'cafe' || kind === 'resto' ? 3.2 : kind === 'bengkel' || kind === 'depot' ? 2.4 : 1.9;
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.9, 0.1, d + apronExtraZ),
    new THREE.MeshStandardMaterial({
      color: kind === 'resto' ? 0xc7a882 : kind === 'cafe' ? 0x64748b : 0x94a3b8,
      roughness: 0.9,
    })
  );
  apron.position.set(0, 0.05, apronExtraZ / 2 - 0.15);
  apron.receiveShadow = true;
  g.add(apron);

  // Main building body
  const wallMat = new THREE.MeshStandardMaterial({
    color: meta.wallHex,
    map: textures.plaster,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughnessMap: textures.plasterRoughness,
    aoMap: textures.plasterAo,
    aoMapIntensity: 0.35,
    roughness: 0.95,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.set(0, h / 2, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Lower plinth accent band wrapping building base
  const plinthH = kind === 'depot' || kind === 'apotek' ? 0.72 : 0.56;
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.08, plinthH, d + 0.08),
    kind === 'resto' || kind === 'bakery' ? woodMat : kind === 'cafe' || kind === 'distro' || kind === 'barbershop' ? secondaryMat : accentMat
  );
  plinth.position.set(0, plinthH / 2, 0);
  plinth.receiveShadow = true;
  g.add(plinth);

  // Roofline cap / parapet or pitched roof for resto/bakery
  if (kind === 'resto') {
    const eave = new THREE.Mesh(
      new THREE.BoxGeometry(w + 1.0, 0.24, d + 1.0),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.78 })
    );
    eave.position.set(0, h + 0.1, 0);
    eave.castShadow = true;
    g.add(eave);

    const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.72, Math.min(2.6, h * 0.48), 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(
      roofGeo,
      new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.72 })
    );
    roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    roof.position.set(0, h + Math.min(2.6, h * 0.48) / 2 + 0.18, 0);
    roof.castShadow = true;
    g.add(roof);
  } else if (kind === 'warung_padang') {
    // Iconic Minangkabau curved gonjong roof (signature Rumah Makan Padang!)
    const gonjongMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.64, metalness: 0.12 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42, metalness: 0.5 });
    const baseRoof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.0, 0.24, d + 1.0), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.78 }));
    baseRoof.position.set(0, h + 0.1, 0);
    g.add(baseRoof);
    const midRoof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.62, 1.85, 4), gonjongMat);
    midRoof.rotation.y = Math.PI / 4;
    midRoof.scale.set(w / Math.max(w, d) * 1.12, 1, d / Math.max(w, d) * 0.95);
    midRoof.position.set(0, h + 1.08, 0);
    midRoof.castShadow = true;
    g.add(midRoof);
    // Pointed upward gonjong horns on left & right + center spire
    for (const sx of [-w * 0.44, 0, w * 0.44]) {
      const hornH = sx === 0 ? 2.4 : 2.1;
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.42, hornH, 4), gonjongMat);
      horn.position.set(sx, h + 1.6 + hornH * 0.34, 0);
      horn.rotation.z = sx === 0 ? 0 : sx < 0 ? 0.36 : -0.36;
      horn.castShadow = true;
      g.add(horn);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), goldMat);
      tip.position.set(sx + (sx === 0 ? 0 : sx < 0 ? -0.35 : 0.35), h + 1.6 + hornH * 0.82, 0);
      g.add(tip);
    }
  } else {
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.36, 0.34, d + 0.36),
      secondaryMat
    );
    roofCap.position.set(0, h + 0.16, 0);
    roofCap.castShadow = true;
    g.add(roofCap);
  }

  // Front fascia signboard backing + glowing canvas sign
  const fasciaW = Math.min(w + 0.4, Math.max(5.2, w * 0.96));
  const fasciaH = 1.18;
  const canopyDepth = kind === 'depot' || kind === 'laundry' || kind === 'bakery' ? 1.55 : 1.35;
  const fasciaY = Math.max(3.05, Math.min(h - 0.55, 4.1));
  const fasciaZ = d / 2 + canopyDepth / 2;

  const fascia = new THREE.Mesh(
    new THREE.BoxGeometry(fasciaW, fasciaH, canopyDepth),
    accentMat
  );
  fascia.position.set(0, fasciaY, fasciaZ);
  fascia.castShadow = true;
  g.add(fascia);

  const trimStrip = new THREE.Mesh(
    new THREE.BoxGeometry(fasciaW + 0.06, 0.12, canopyDepth + 0.06),
    kind === 'toko_komputer'
      ? new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.75,
          roughness: 0.25,
        })
      : secondaryMat
  );
  trimStrip.position.set(0, fasciaY - fasciaH / 2 + 0.05, fasciaZ);
  g.add(trimStrip);
  if (kind === 'toko_komputer') {
    lampBulbs.push(trimStrip.material as THREE.MeshStandardMaterial);
  }

  // Main illuminated signboard texture
  const signTex = createDynamicSignTexture(
    accentHex,
    meta.signBorderHex,
    (customLabel?.trim() || meta.defaultLabel).toUpperCase(),
    meta.subtitle,
    meta.signTextHex,
    maxAnisotropy
  );
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: new THREE.Color(meta.lightHex),
    emissiveMap: signTex,
    emissiveIntensity: 0.42,
    roughness: 0.28,
  });
  lampBulbs.push(signMat);

  const signPlane = new THREE.Mesh(new THREE.PlaneGeometry(fasciaW - 0.12, fasciaH - 0.12), signMat);
  signPlane.position.set(0, fasciaY, fasciaZ + canopyDepth / 2 + 0.03);
  g.add(signPlane);

  // Under-canopy soffit lights
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: meta.lightHex,
    emissiveIntensity: 0.8,
    roughness: 0.2,
  });
  lampBulbs.push(bulbMat);
  for (const lx of [-w * 0.3, 0, w * 0.3]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.22), bulbMat);
    lamp.position.set(lx, fasciaY - fasciaH / 2 - 0.03, d / 2 + 0.58);
    g.add(lamp);
  }

  // Support poles for overhanging canopy on wider open-front shops
  if (kind === 'depot' || kind === 'resto' || kind === 'bengkel' || kind === 'laundry') {
    const poleH = Math.max(2.2, fasciaY - fasciaH / 2);
    for (const px of [-fasciaW / 2 + 0.25, fasciaW / 2 - 0.25]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.065, poleH, 8),
        kind === 'resto' ? woodMat : darkMetalMat
      );
      pole.position.set(px, poleH / 2, d / 2 + canopyDepth - 0.2);
      pole.castShadow = true;
      g.add(pole);
    }
  }

  // Shared glass storefront window + warm glowing interior backdrop (except bengkel open garage)
  const glassW = w * 0.8;
  const glassH = Math.min(2.45, Math.max(1.9, fasciaY - fasciaH / 2 - 0.18));
  if (kind !== 'bengkel') {
    const interiorMat = new THREE.MeshStandardMaterial({
      color: meta.lightHex,
      emissive: meta.lightHex,
      emissiveIntensity: kind === 'cafe' || kind === 'bakery' || kind === 'resto' || kind === 'barbershop' ? 0.42 : 0.28,
      roughness: 0.85,
    });
    lampBulbs.push(interiorMat);
    const interiorBack = new THREE.Mesh(new THREE.PlaneGeometry(glassW - 0.1, glassH - 0.1), interiorMat);
    interiorBack.position.set(0, glassH / 2 + 0.1, d / 2 + 0.02);
    g.add(interiorBack);

    const glassPane = new THREE.Mesh(
      new THREE.PlaneGeometry(glassW, glassH),
      new THREE.MeshStandardMaterial({
        color: kind === 'toko_komputer' || kind === 'laundry' ? 0xbae6fd : 0xe0f2fe,
        transparent: true,
        opacity: 0.34,
        roughness: 0.08,
        metalness: 0.35,
        depthWrite: false,
      })
    );
    glassPane.position.set(0, glassH / 2 + 0.1, d / 2 + 0.12);
    g.add(glassPane);

    // Storefront frame mullions
    const frameMat = kind === 'cafe' || kind === 'distro' || kind === 'barbershop' ? darkMetalMat : aluMat;
    for (const mx of [-glassW / 2, -glassW * 0.18, glassW * 0.18, glassW / 2]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, glassH + 0.08, 0.12), frameMat);
      m.position.set(mx, glassH / 2 + 0.1, d / 2 + 0.11);
      g.add(m);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(glassW + 0.1, 0.1, 0.12), frameMat);
    topBar.position.set(0, glassH + 0.12, d / 2 + 0.11);
    g.add(topBar);
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(glassW + 0.1, 0.12, 0.14), frameMat);
    botBar.position.set(0, 0.14, d / 2 + 0.11);
    g.add(botBar);
  }

  // === KIND-SPECIFIC HERO ARCHITECTURAL DETAILS & PROPS ===
  if (kind === 'resto') {
    // Timber wall slat accent & hanging warm lanterns
    for (let i = -3; i <= 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.14, h * 0.72, 0.08), lightWoodMat);
      slat.position.set(w / 2 + 0.04, h * 0.48, i * (d * 0.11));
      g.add(slat);
    }
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.75,
      roughness: 0.35,
    });
    lampBulbs.push(lanternMat);
    for (const lx of [-w * 0.32, 0, w * 0.32]) {
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.38, 10), lanternMat);
      lantern.position.set(lx, fasciaY - fasciaH / 2 - 0.35, d / 2 + canopyDepth - 0.25);
      g.add(lantern);
    }
    // Two outdoor dining sets on patio
    addOutdoorTableSet(g, -w * 0.26, d / 2 + 1.85, 0x78350f, true, accentNum);
    addOutdoorTableSet(g, w * 0.26, d / 2 + 1.85, 0x78350f, false, accentNum);
    addPlanterBox(g, -w * 0.45, d / 2 + 0.75, 0x92400e, 0x15803d);
    addPlanterBox(g, w * 0.45, d / 2 + 0.75, 0x92400e, 0x15803d);
    // Rooftop kitchen exhaust hood
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.1), aluMat);
    hood.position.set(-w * 0.28, h + 1.0, -d * 0.2);
    hood.castShadow = true;
    g.add(hood);
  } else if (kind === 'cafe') {
    // Vertical teak wood slat feature strip beside glass
    for (let i = 0; i < 6; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.1, h - 0.4, 0.12), lightWoodMat);
      slat.position.set(-w * 0.44 + i * 0.16, h * 0.5, d / 2 + 0.08);
      g.add(slat);
    }
    // Interior espresso bar counter silhouette
    const bar = new THREE.Mesh(new THREE.BoxGeometry(glassW * 0.65, 0.92, 0.45), lightWoodMat);
    bar.position.set(0, 0.56, d / 2 + 0.06);
    g.add(bar);
    // Hanging circular projecting blade sign
    const bladePole = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.06), darkMetalMat);
    bladePole.position.set(w / 2 + 0.16, 3.2, d / 2 + 0.35);
    g.add(bladePole);
    const bladeDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16), signMat);
    bladeDisc.rotation.z = Math.PI / 2;
    bladeDisc.position.set(w / 2 + 0.48, 3.2, d / 2 + 0.35);
    g.add(bladeDisc);
    // Patio bistro tables with cream umbrella
    addOutdoorTableSet(g, -w * 0.24, d / 2 + 1.9, 0x854d0e, true, 0xfef3c7);
    addOutdoorTableSet(g, w * 0.24, d / 2 + 1.9, 0x854d0e, false, 0xfef3c7);
    addPlanterBox(g, -w * 0.44, d / 2 + 0.9, 0x475569, 0x16a34a);
    addPlanterBox(g, w * 0.44, d / 2 + 0.9, 0x475569, 0x16a34a);
  } else if (kind === 'depot') {
    // Striped Indonesian depot awning
    const awningTex = createStripedAwningTexture(accentHex, '#ffffff', maxAnisotropy);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(fasciaW - 0.1, 0.1, 1.35),
      new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.72 })
    );
    awning.position.set(0, 2.55, d / 2 + 1.1);
    awning.rotation.x = 0.25;
    awning.castShadow = true;
    g.add(awning);
    // Etalase kaca lauk display
    const etalaseBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.88, 0.7), aluMat);
    etalaseBase.position.set(-0.6, 0.44, d / 2 + 0.78);
    etalaseBase.castShadow = true;
    g.add(etalaseBase);
    const etalaseGlass = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.62, 0.6),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.45, roughness: 0.1 })
    );
    etalaseGlass.position.set(-0.6, 1.2, d / 2 + 0.78);
    g.add(etalaseGlass);
    const laukColors = [0xef4444, 0xf59e0b, 0x22c55e, 0xd97706, 0xfde047];
    for (let i = 0; i < 5; i++) {
      const tray = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.16, 0.34),
        new THREE.MeshStandardMaterial({ color: laukColors[i], roughness: 0.5 })
      );
      tray.position.set(-1.55 + i * 0.46, 0.98, d / 2 + 0.78);
      g.add(tray);
    }
    // Long wooden eating bench & menu board
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.44, 0.42), woodMat);
    bench.position.set(1.3, 0.22, d / 2 + 1.65);
    bench.castShadow = true;
    g.add(bench);
    const lpg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.42, 10),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.42, metalness: 0.2 })
    );
    lpg.position.set(w * 0.38, 0.21, d / 2 + 0.65);
    g.add(lpg);
    const galon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.54, 10),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.25 })
    );
    galon.position.set(w * 0.38 - 0.52, 0.27, d / 2 + 0.65);
    g.add(galon);
    // Standing A-frame menu board
    const standTex = createStandBannerTexture(meta.secondaryHex, 'MENU HEMAT', 'Mulai 10rb!', '#fef08a', maxAnisotropy);
    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 1.05, 0.08),
      new THREE.MeshStandardMaterial({ map: standTex, roughness: 0.5 })
    );
    stand.position.set(-w * 0.42, 0.58, d / 2 + 1.55);
    stand.rotation.y = 0.25;
    stand.castShadow = true;
    g.add(stand);
  } else if (kind === 'toko_komputer') {
    // Stylized glowing PC monitors & RGB towers visible behind glass
    const screenColors = [0x38bdf8, 0x22c55e, 0x818cf8];
    for (let i = 0; i < 3; i++) {
      const mx = -glassW * 0.28 + i * (glassW * 0.28);
      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.62, 0.14), darkMetalMat);
      desk.position.set(mx, 0.42, d / 2 + 0.06);
      g.add(desk);
      const scrMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: screenColors[i],
        emissiveIntensity: 0.65,
        roughness: 0.2,
      });
      lampBulbs.push(scrMat);
      const mon = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.48, 0.06), scrMat);
      mon.position.set(mx, 1.05, d / 2 + 0.07);
      g.add(mon);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.12), darkMetalMat);
      tower.position.set(mx + 0.48, 1.02, d / 2 + 0.07);
      g.add(tower);
    }
    // Side AC unit + projecting tech blade sign
    const ac = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.62, 0.9), aluMat);
    ac.position.set(w / 2 + 0.22, 2.5, 0);
    g.add(ac);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.8, 8), aluMat);
    mast.position.set(-w * 0.35, h + 1.1, -d * 0.25);
    g.add(mast);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), aluMat);
    dish.rotation.x = -0.6;
    dish.position.set(-w * 0.35, h + 1.85, -d * 0.25);
    g.add(dish);
  } else if (kind === 'distro') {
    // Bold vertical streetwear accent stripe + mannequin silhouettes inside glass
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.75, h + 0.08, 0.12), accentMat);
    stripe.position.set(-w * 0.43, h / 2, d / 2 + 0.06);
    g.add(stripe);
    const shirtColors = [0xf8fafc, accentNum, 0xfacc15];
    for (let i = 0; i < 3; i++) {
      const mx = -glassW * 0.28 + i * (glassW * 0.28);
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.18), darkMetalMat);
      ped.position.set(mx, 0.32, d / 2 + 0.06);
      g.add(ped);
      const torso = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.68, 0.16),
        new THREE.MeshStandardMaterial({ color: shirtColors[i], roughness: 0.72 })
      );
      torso.position.set(mx, 0.96, d / 2 + 0.07);
      g.add(torso);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.65 })
      );
      head.position.set(mx, 1.48, d / 2 + 0.07);
      g.add(head);
    }
    // Industrial bench + tropical planters
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.44, 0.46), woodMat);
    bench.position.set(0, 0.22, d / 2 + 1.25);
    bench.castShadow = true;
    g.add(bench);
    addPlanterBox(g, -w * 0.42, d / 2 + 0.85, 0x27272a, 0x15803d);
    addPlanterBox(g, w * 0.42, d / 2 + 0.85, 0x27272a, 0x15803d);
  } else if (kind === 'apotek') {
    // Iconic glowing 3D medical cross (+) mounted on roof & projecting blade
    const crossMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });
    lampBulbs.push(crossMat);
    const crossGroup = new THREE.Group();
    const cv = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.98, 0.18), crossMat);
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.32, 0.18), crossMat);
    crossGroup.add(cv, ch);
    crossGroup.position.set(w * 0.36, h + 0.72, d / 2 + 0.3);
    g.add(crossGroup);
    // Projecting side cross
    const sideCross = crossGroup.clone();
    sideCross.rotation.y = Math.PI / 2;
    sideCross.scale.setScalar(0.8);
    sideCross.position.set(w / 2 + 0.42, 3.25, d / 2 - 0.1);
    g.add(sideCross);
    // Interior medicine shelves
    for (let i = 0; i < 3; i++) {
      const shelf = new THREE.Mesh(
        new THREE.BoxGeometry(glassW * 0.22, 1.35, 0.08),
        new THREE.MeshStandardMaterial({ color: i === 1 ? 0x10b981 : 0xe2e8f0, roughness: 0.6 })
      );
      shelf.position.set(-glassW * 0.28 + i * (glassW * 0.28), 0.92, d / 2 + 0.06);
      g.add(shelf);
    }
    addPlanterBox(g, -w * 0.42, d / 2 + 0.78, 0xf1f5f9, 0x059669);
    addPlanterBox(g, w * 0.42, d / 2 + 0.78, 0xf1f5f9, 0x059669);
  } else if (kind === 'laundry') {
    // Striped sky-blue/white awning
    const awningTex = createStripedAwningTexture(accentHex, '#ffffff', maxAnisotropy);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(fasciaW - 0.1, 0.1, 1.25),
      new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.7 })
    );
    awning.position.set(0, 2.6, d / 2 + 0.95);
    awning.rotation.x = 0.24;
    g.add(awning);
    // Row of 3 iconic front-loading washing machines visible inside glass!
    for (let i = 0; i < 3; i++) {
      const wx = -glassW * 0.28 + i * (glassW * 0.28);
      const bodyW = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 1.15, 0.14),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
      );
      bodyW.position.set(wx, 0.72, d / 2 + 0.06);
      g.add(bodyW);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 16), aluMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(wx, 0.68, d / 2 + 0.11);
      g.add(rim);
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.09, 16),
        new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.2, metalness: 0.4 })
      );
      drum.rotation.x = Math.PI / 2;
      drum.position.set(wx, 0.68, d / 2 + 0.12);
      g.add(drum);
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.44, 0.42), accentMat);
    bench.position.set(w * 0.22, 0.22, d / 2 + 1.25);
    g.add(bench);
    const basket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.2, 0.42, 10),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.55 })
    );
    basket.position.set(-w * 0.35, 0.21, d / 2 + 0.95);
    g.add(basket);
  } else if (kind === 'barbershop') {
    // Iconic spinning-look diagonal red-white-blue barber pole on corner!
    const poleTex = createBarberPoleTexture(maxAnisotropy);
    const bpGroup = new THREE.Group();
    const bpBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 1.05, 16),
      new THREE.MeshStandardMaterial({ map: poleTex, roughness: 0.22, metalness: 0.15 })
    );
    bpGroup.add(bpBody);
    const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), aluMat);
    capTop.position.y = 0.54;
    const capBot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), aluMat);
    capBot.position.y = -0.54;
    bpGroup.add(capTop, capBot);
    bpGroup.position.set(w / 2 + 0.28, 2.25, d / 2 + 0.26);
    g.add(bpGroup);
    // Warm vintage sconces
    const sconceMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
    });
    lampBulbs.push(sconceMat);
    for (const sx of [-w * 0.36, w * 0.36]) {
      const sc = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), sconceMat);
      sc.position.set(sx, 2.4, d / 2 + 0.25);
      g.add(sc);
    }
    // Barber chair silhouettes inside window
    for (const cx of [-glassW * 0.22, glassW * 0.22]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.08, 0.06), aluMat);
      mirror.position.set(cx, 1.38, d / 2 + 0.06);
      g.add(mirror);
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.58, 0.12), accentMat);
      chair.position.set(cx, 0.65, d / 2 + 0.07);
      g.add(chair);
    }
  } else if (kind === 'bakery') {
    // Classic warm striped bakery awning
    const awningTex = createStripedAwningTexture(accentHex, '#fffbeb', maxAnisotropy);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(fasciaW - 0.1, 0.1, 1.35),
      new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.72 })
    );
    awning.position.set(0, 2.65, d / 2 + 1.0);
    awning.rotation.x = 0.26;
    awning.castShadow = true;
    g.add(awning);
    // Tiered golden bread/pastry display shelves inside window
    const pastryColors = [0xd97706, 0xf59e0b, 0x92400e, 0xfde047];
    for (let row = 0; row < 2; row++) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(glassW * 0.72, 0.08, 0.12), woodMat);
      shelf.position.set(0, 0.72 + row * 0.55, d / 2 + 0.06);
      g.add(shelf);
      for (let col = 0; col < 5; col++) {
        const loaf = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.2, 0.12),
          new THREE.MeshStandardMaterial({ color: pastryColors[(col + row) % pastryColors.length], roughness: 0.6 })
        );
        loaf.position.set(-glassW * 0.28 + col * (glassW * 0.14), 0.86 + row * 0.55, d / 2 + 0.07);
        g.add(loaf);
      }
    }
    addPlanterBox(g, -w * 0.43, d / 2 + 0.85, 0x78350f, 0x22c55e);
    addPlanterBox(g, w * 0.43, d / 2 + 0.85, 0x78350f, 0x22c55e);
  } else if (kind === 'bengkel') {
    // Open dark garage bay interior with half-open rolling shutter
    const bayW = w * 0.76;
    const bayH = Math.min(2.8, fasciaY - fasciaH / 2 - 0.12);
    const bayInterior = new THREE.Mesh(
      new THREE.PlaneGeometry(bayW, bayH),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.92 })
    );
    bayInterior.position.set(0, bayH / 2 + 0.08, d / 2 + 0.02);
    g.add(bayInterior);
    const shutter = new THREE.Mesh(
      new THREE.BoxGeometry(bayW, bayH * 0.32, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.55, roughness: 0.42 })
    );
    shutter.position.set(0, bayH - (bayH * 0.32) / 2 + 0.08, d / 2 + 0.09);
    g.add(shutter);
    // Stacked black rubber tires outside
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.92 });
    for (let i = 0; i < 3; i++) {
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.11, 8, 16), tireMat);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(-w * 0.38, 0.18 + i * 0.2, d / 2 + 0.85);
      tire.castShadow = true;
      g.add(tire);
    }
    // Red & blue oil drums
    const drumRed = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.82, 12),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.48, metalness: 0.35 })
    );
    drumRed.position.set(w * 0.38, 0.41, d / 2 + 0.72);
    drumRed.castShadow = true;
    g.add(drumRed);
    const drumBlue = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.82, 12),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.48, metalness: 0.35 })
    );
    drumBlue.position.set(w * 0.38 - 0.62, 0.41, d / 2 + 0.72);
    drumBlue.castShadow = true;
    g.add(drumBlue);
    // Air compressor tank
    const comp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.72, 10),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.35 })
    );
    comp.rotation.z = Math.PI / 2;
    comp.position.set(-w * 0.16, 0.24, d / 2 + 0.68);
    g.add(comp);
  } else if (kind === 'fotokopi') {
    // Stylized copy machines behind window + colorful paper stacks
    for (let i = 0; i < 2; i++) {
      const cx = -glassW * 0.22 + i * (glassW * 0.44);
      const copier = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.92, 0.16),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 })
      );
      copier.position.set(cx, 0.58, d / 2 + 0.06);
      g.add(copier);
      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.14, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45 })
      );
      lid.position.set(cx, 1.1, d / 2 + 0.06);
      g.add(lid);
    }
    const standTex = createStandBannerTexture('#1d4ed8', 'PRINT KILAT', 'Jilid · Scan', '#facc15', maxAnisotropy);
    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 1.12, 0.08),
      new THREE.MeshStandardMaterial({ map: standTex, roughness: 0.48 })
    );
    stand.position.set(w * 0.42, 0.62, d / 2 + 1.25);
    stand.rotation.y = -0.22;
    stand.castShadow = true;
    g.add(stand);
    // Blue plastic waiting stool
    const stool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.26, 0.42, 8),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 })
    );
    stool.position.set(-w * 0.36, 0.21, d / 2 + 1.0);
    g.add(stool);
  } else if (kind === 'alfamart') {
    // Classic red-yellow-blue Alfamart fascia bands + promo banner + bench + bin
    const yelStripe = new THREE.Mesh(
      new THREE.BoxGeometry(fasciaW + 0.08, 0.18, canopyDepth + 0.08),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42 })
    );
    yelStripe.position.set(0, fasciaY - fasciaH / 2 - 0.04, fasciaZ);
    g.add(yelStripe);
    const blueStripe = new THREE.Mesh(
      new THREE.BoxGeometry(fasciaW + 0.08, 0.16, canopyDepth + 0.08),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.42 })
    );
    blueStripe.position.set(0, fasciaY - fasciaH / 2 - 0.2, fasciaZ);
    g.add(blueStripe);
    const standTex = createStandBannerTexture('#dc2626', 'PROMO JSM', 'Hemat Setiap Hari', '#fef08a', maxAnisotropy);
    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 1.18, 0.08),
      new THREE.MeshStandardMaterial({ map: standTex, roughness: 0.45 })
    );
    stand.position.set(w * 0.4, 0.65, d / 2 + 1.18);
    stand.rotation.y = -0.25;
    stand.castShadow = true;
    g.add(stand);
    const bin = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.68, 0.36),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.5 })
    );
    bin.position.set(-w * 0.42, 0.34, d / 2 + 0.9);
    g.add(bin);
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.1, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6 })
    );
    bench.position.set(-w * 0.22, 0.44, d / 2 + 1.05);
    g.add(bench);
  } else if (kind === 'superindo') {
    // Wide supermarket yellow-blue ribbon, trolley corral & rooftop HVAC units
    const ribbonY = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.24, 0.42, d + 0.24),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42 })
    );
    ribbonY.position.set(0, h - 0.52, 0);
    g.add(ribbonY);
    const ribbonB = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.28, 0.38, d + 0.28),
      new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.45 })
    );
    ribbonB.position.set(0, h - 0.92, 0);
    g.add(ribbonB);
    // Front shopping trolley parking rails & carts
    const railX = w * 0.32;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.06), aluMat);
    rail.position.set(railX, 0.72, d / 2 + 1.35);
    g.add(rail);
    for (let i = 0; i < 3; i++) {
      const cart = new THREE.Mesh(
        new THREE.BoxGeometry(0.54, 0.46, 0.72),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.32 })
      );
      cart.position.set(railX - 0.6 + i * 0.58, 0.44, d / 2 + 1.05);
      cart.castShadow = true;
      g.add(cart);
    }
    // Rooftop HVAC units
    for (const hx of [-w * 0.25, w * 0.25]) {
      const hvac = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 0.9, 1.4),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55, metalness: 0.35 })
      );
      hvac.position.set(hx, h + 0.76, -d * 0.15);
      g.add(hvac);
    }
  } else if (kind === 'ramayana') {
    // Multi-story crimson & bright yellow department store with upper louver bands & sign tower
    const yelMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.46 });
    const levels = Math.max(2, Math.round(h / 3.4));
    for (let lv = 1; lv < levels; lv++) {
      const ly = lv * (h / levels);
      const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.26, 0.46, d + 0.26), yelMat);
      band.position.set(0, ly, 0);
      g.add(band);
      // Lit upper display window panels
      for (let wi = -2; wi <= 2; wi++) {
        const panel = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.14, 1.5, 0.12),
          new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.28,
            roughness: 0.2,
          })
        );
        panel.position.set(wi * (w * 0.18), ly + 1.35, d / 2 + 0.08);
        g.add(panel);
      }
    }
    // Iconic tall parapet rooftop fascia tower
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, 1.65, 1.2), redMat);
    crown.position.set(0, h + 1.05, d / 2 - 0.5);
    crown.castShadow = true;
    g.add(crown);
    const crownTrim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.22, 1.32), yelMat);
    crownTrim.position.set(0, h + 1.92, d / 2 - 0.5);
    g.add(crownTrim);
  } else if (kind === 'mall') {
    // Modern multi-story glass curtain-wall mall with fins, atrium canopy, LED strips & crown totem
    const finMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.35 });
    const glassCurtainMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.32,
      roughness: 0.1,
      metalness: 0.6,
    });
    lampBulbs.push(glassCurtainMat);
    const frontCurtain = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.9, h - 3.6), glassCurtainMat);
    frontCurtain.position.set(0, 3.6 + (h - 3.6) * 0.5, d / 2 + 0.07);
    g.add(frontCurtain);
    for (const side of [-1, 1]) {
      const sideCurtain = new THREE.Mesh(new THREE.PlaneGeometry(d * 0.78, h - 3.6), glassCurtainMat);
      sideCurtain.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      sideCurtain.position.set(side * (w / 2 + 0.07), 3.6 + (h - 3.6) * 0.5, 0);
      g.add(sideCurtain);
    }
    // Vertical architectural fins across curtain wall
    const finCount = Math.max(5, Math.floor(w / 2.6));
    for (let i = 0; i <= finCount; i++) {
      const fx = -w * 0.46 + (i / finCount) * (w * 0.92);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, h - 0.5, 0.38), finMat);
      fin.position.set(fx, h * 0.5, d / 2 + 0.18);
      g.add(fin);
    }
    // Grand glowing LED accent strips along cornice
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    });
    lampBulbs.push(ledMat);
    const ledTop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.48, 0.18, d + 0.48), ledMat);
    ledTop.position.set(0, h + 0.04, 0);
    g.add(ledTop);
    // Double-height drop-off atrium canopy protruding above entrance signboard
    const dropCanopy = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.34, 3.4), darkMetalMat);
    dropCanopy.position.set(0, 5.15, d / 2 + 1.75);
    dropCanopy.castShadow = true;
    g.add(dropCanopy);
    for (const px of [-w * 0.18, w * 0.18]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 5.15, 10), aluMat);
      col.position.set(px, 2.575, d / 2 + 3.15);
      g.add(col);
    }
    // Vertical crown sign totem on roof edge
    const totem = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, 2.2, 0.65), darkMetalMat);
    totem.position.set(0, h + 1.4, d / 2 - 0.2);
    g.add(totem);
  } else if (kind === 'toko_bangunan') {
    // Wide spandek canopy, rolling door, cement bags, brick stack, PVC pipes & blue water tank display
    const spandek = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.5, 0.12, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.62 })
    );
    spandek.position.set(0, 3.1, d / 2 + 1.0);
    spandek.rotation.x = 0.2;
    g.add(spandek);
    // Cement sack pallet stack
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 2; c++) {
        const sack = new THREE.Mesh(
          new THREE.BoxGeometry(0.58, 0.16, 0.42),
          new THREE.MeshStandardMaterial({ color: 0xb59e7a, roughness: 0.92 })
        );
        sack.position.set(-w * 0.34 + c * 0.62, 0.18 + r * 0.17, d / 2 + 1.15);
        sack.castShadow = true;
        g.add(sack);
      }
    }
    // Red brick stack
    const bricks = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.72, 0.76),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.92 })
    );
    bricks.position.set(w * 0.28, 0.46, d / 2 + 1.1);
    bricks.castShadow = true;
    g.add(bricks);
    // Upright PVC pipe bundle
    for (let i = 0; i < 4; i++) {
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42 })
      );
      pipe.position.set(-w * 0.1 + i * 0.14, 1.1, d / 2 + 0.65);
      g.add(pipe);
    }
    // Display orange toren tank on corner
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.96, 12),
      new THREE.MeshStandardMaterial({ color: 0xe67e22, roughness: 0.35 })
    );
    tank.position.set(w * 0.42, 0.58, d / 2 + 0.9);
    tank.castShadow = true;
    g.add(tank);
  } else if (kind === 'pegadaian') {
    // Deep green & gold Pegadaian official look with neat columns & planter pots
    const pgGreen = new THREE.MeshStandardMaterial({ color: 0x006a4e, roughness: 0.5 });
    const pgGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.38, metalness: 0.45 });
    const goldBand = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.2, d + 0.24), pgGold);
    goldBand.position.set(0, h - 0.1, 0);
    g.add(goldBand);
    for (const px of [-w * 0.44, -w * 0.15, w * 0.15, w * 0.44]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.28, fasciaY - fasciaH / 2, 0.28), pgGreen);
      col.position.set(px, (fasciaY - fasciaH / 2) / 2, d / 2 + canopyDepth - 0.18);
      col.castShadow = true;
      g.add(col);
    }
    for (const px of [-w * 0.42, w * 0.42]) {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.2, 0.42, 8),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 })
      );
      pot.position.set(px, 0.21, d / 2 + 1.55);
      g.add(pot);
      const bush = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 })
      );
      bush.position.set(px, 0.58, d / 2 + 1.55);
      g.add(bush);
    }
  } else if (kind === 'warung_bahari') {
    // Warteg Bahari: green-yellow-orange trim, slanted tiered glass etalase with colorful lauk trays, long bench
    const awningTex = createStripedAwningTexture('#16a34a', '#facc15', maxAnisotropy);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.2, 0.08, 1.35),
      new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.72 })
    );
    awning.position.set(0, 2.55, d / 2 + 0.65);
    awning.rotation.x = 0.28;
    g.add(awning);
    const etalase = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.56, 1.05, 0.62),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.45,
        roughness: 0.1,
        depthWrite: false,
      })
    );
    etalase.position.set(-w * 0.12, 1.3, d / 2 + 0.42);
    g.add(etalase);
    const trayColors = [0xb91c1c, 0xd97706, 0x16a34a, 0xeab308, 0x7c2d12];
    for (let i = 0; i < 5; i++) {
      const tray = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.14, 0.38),
        new THREE.MeshStandardMaterial({ color: trayColors[i], roughness: 0.68 })
      );
      tray.position.set(-w * 0.3 + i * (w * 0.12), 0.92 + (i % 2) * 0.32, d / 2 + 0.42);
      g.add(tray);
    }
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.58, 0.08, 0.38),
      woodMat
    );
    bench.position.set(-w * 0.12, 0.48, d / 2 + 1.08);
    g.add(bench);
  } else if (kind === 'warung_padang') {
    // RM Padang: iconic tiered glass food display stack + red-gold stand menu + outdoor table
    const etalase = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.48, 1.55, 0.65),
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0.42,
        roughness: 0.1,
        depthWrite: false,
      })
    );
    etalase.position.set(-w * 0.18, 1.55, d / 2 + 0.42);
    g.add(etalase);
    for (let row = 0; row < 3; row++) {
      const dish = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.42, 0.12, 0.42),
        new THREE.MeshStandardMaterial({
          color: row === 0 ? 0x7c2d12 : row === 1 ? 0xd97706 : 0xb91c1c,
          roughness: 0.6,
        })
      );
      dish.position.set(-w * 0.18, 1.05 + row * 0.38, d / 2 + 0.42);
      g.add(dish);
    }
    const standTex = createStandBannerTexture('#b91c1c', 'RM PADANG', 'Rendang · Gulai', '#fef08a', maxAnisotropy);
    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 1.18, 0.08),
      new THREE.MeshStandardMaterial({ map: standTex, roughness: 0.45 })
    );
    stand.position.set(w * 0.38, 0.65, d / 2 + 1.25);
    stand.rotation.y = -0.22;
    stand.castShadow = true;
    g.add(stand);
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.8), lightWoodMat);
    table.position.set(w * 0.18, 0.76, d / 2 + 1.15);
    g.add(table);
  }

  return { group: g, lampBulbs, lightHex: meta.lightHex };
}

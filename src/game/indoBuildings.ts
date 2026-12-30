import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ProceduralTextures } from './textures';
import {
  BuildingOverride,
  FenceStyleId,
  HOUSE_STYLE_SET,
  HouseStyleId,
  MapBuilding,
  RUKO_STYLE_SET,
  RukoStyleId,
} from './types';

// ---------------------------------------------------------------------------
// Deterministic Hash & PRNG (same building.id always gets same style/colors)
// ---------------------------------------------------------------------------
export function hashString(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const HOUSE_WALL_PALETTE = [
  '#f4efe2', // putih tulang
  '#ebd9be', // krem hangat
  '#f3dfb4', // kuning gading
  '#c8d5c2', // hijau sage
  '#b9d6e4', // biru muda
  '#b7dad4', // tosca lembut
  '#e6c5b3', // salem
  '#d4a38c', // terakota muda
  '#c9cfd6', // abu modern
  '#cbb69e', // cokelat susu
];

export const HOUSE_ROOF_PALETTE = [
  '#a6462c', // genteng merah terakota
  '#8c3c29', // genteng bata tua
  '#5d3d2f', // genteng cokelat
  '#3f4650', // genteng abu slate
];

export const RUKO_WALL_PALETTE = [
  '#e7e1d5',
  '#dce3ea',
  '#e9dac6',
  '#d4e0d8',
  '#e4cfc4',
  '#d7dfe9',
  '#efe4c9',
  '#cfd4db',
];

export const RUKO_CANOPY_PALETTE = [
  '#b91c1c',
  '#1d4ed8',
  '#0f766e',
  '#c2410c',
  '#15803d',
  '#334155',
  '#9333ea',
];

const RUKO_SIGN_TITLES = [
  { text: 'TOKO BERKAH', bg: '#1d4ed8', fg: '#fef08a' },
  { text: 'APOTEK SEHAT', bg: '#15803d', fg: '#ffffff' },
  { text: 'WARKOP MAJU', bg: '#b45309', fg: '#fef3c7' },
  { text: 'PERCETAKAN', bg: '#334155', fg: '#f8fafc' },
  { text: 'OPTIK TERANG', bg: '#0f766e', fg: '#ffffff' },
  { text: 'LAUNDRY KITA', bg: '#0284c7', fg: '#f0f9ff' },
  { text: 'BANGUNAN JAYA', bg: '#b91c1c', fg: '#fef08a' },
  { text: 'CELLULAR 24H', bg: '#1e293b', fg: '#38bdf8' },
  { text: 'BAKMI MANTAP', bg: '#9a3412', fg: '#fef3c7' },
  { text: 'SALON CANTIK', bg: '#9d174d', fg: '#fdf2f8' },
  { text: 'SEMBAKO LARIS', bg: '#166534', fg: '#fde047' },
  { text: 'FOTO COPY', bg: '#1e3a8a', fg: '#ffffff' },
];

export interface ResolvedHouseConfig {
  style: HouseStyleId;
  fence: FenceStyleId;
  wallHex: string;
  accentHex: string;
  roofHex: string;
  seed: number;
}

export interface ResolvedRukoConfig {
  style: RukoStyleId;
  floors: 2 | 3;
  frontMode: 'etalase' | 'rolling';
  wallHex: string;
  canopyHex: string;
  signIdx: number;
  seed: number;
}

const HOUSE_STYLE_ORDER: HouseStyleId[] = [
  'kampung_pelana',
  'minimalis',
  'joglo_limasan',
  'dua_lantai_balkon',
  'kontrakan_berderet',
];

const FENCE_ORDER: FenceStyleId[] = ['besi', 'tembok_rendah', 'bambu', 'tanpa'];

export function pickHouseConfig(
  b: Pick<MapBuilding, 'id' | 'height' | 'wallColor' | 'roofColor'>,
  ov?: BuildingOverride,
  opts?: { isPlayerHome?: boolean }
): ResolvedHouseConfig {
  const seed = hashString(b.id || 'rumah');
  const rng = makeRng(seed);

  let style: HouseStyleId;
  if (ov?.style && HOUSE_STYLE_SET.has(ov.style)) {
    style = ov.style as HouseStyleId;
  } else if (opts?.isPlayerHome) {
    style = 'minimalis';
  } else if ((b.height || 0) >= 6.8) {
    style = rng() < 0.72 ? 'dua_lantai_balkon' : 'minimalis';
  } else {
    const r = rng();
    if (r < 0.34) style = 'kampung_pelana';
    else if (r < 0.58) style = 'minimalis';
    else if (r < 0.74) style = 'joglo_limasan';
    else if (r < 0.87) style = 'dua_lantai_balkon';
    else style = 'kontrakan_berderet';
  }

  let fence: FenceStyleId;
  if (style === 'kontrakan_berderet') {
    fence = rng() < 0.6 ? 'tanpa' : 'tembok_rendah';
  } else if (style === 'joglo_limasan') {
    fence = rng() < 0.45 ? 'bambu' : rng() < 0.8 ? 'tembok_rendah' : 'besi';
  } else {
    fence = FENCE_ORDER[Math.floor(rng() * FENCE_ORDER.length)];
  }

  const wallHex =
    ov?.color && /^#[0-9a-f]{6}$/i.test(ov.color)
      ? ov.color.toLowerCase()
      : HOUSE_WALL_PALETTE[Math.floor(rng() * HOUSE_WALL_PALETTE.length)];

  const roofHex = HOUSE_ROOF_PALETTE[Math.floor(rng() * HOUSE_ROOF_PALETTE.length)];

  const accentBase = new THREE.Color(wallHex);
  const accentHsl = { h: 0, s: 0, l: 0 };
  accentBase.getHSL(accentHsl);
  accentBase.setHSL(
    accentHsl.h,
    Math.max(0.05, accentHsl.s * 0.85),
    accentHsl.l > 0.58 ? accentHsl.l - 0.16 : accentHsl.l + 0.12
  );
  const accentHex = `#${accentBase.getHexString()}`;

  return { style, fence, wallHex, accentHex, roofHex, seed };
}

export function pickRukoConfig(
  b: Pick<MapBuilding, 'id' | 'height'>,
  ov?: BuildingOverride
): ResolvedRukoConfig {
  const seed = hashString(b.id || 'ruko');
  const rng = makeRng(seed);

  let style: RukoStyleId;
  if (ov?.style && RUKO_STYLE_SET.has(ov.style)) {
    style = ov.style as RukoStyleId;
  } else {
    const isTall = (b.height || 0) >= 9.0;
    const isRolling = rng() < 0.5;
    if (isTall) {
      style = isRolling ? 'ruko_3_rolling' : 'ruko_3_etalase';
    } else {
      style = isRolling ? 'ruko_2_rolling' : 'ruko_2_etalase';
    }
  }

  const floors: 2 | 3 = style.startsWith('ruko_3') ? 3 : 2;
  const frontMode: 'etalase' | 'rolling' = style.endsWith('rolling') ? 'rolling' : 'etalase';
  const wallHex =
    ov?.color && /^#[0-9a-f]{6}$/i.test(ov.color)
      ? ov.color.toLowerCase()
      : RUKO_WALL_PALETTE[Math.floor(rng() * RUKO_WALL_PALETTE.length)];
  const canopyHex = RUKO_CANOPY_PALETTE[Math.floor(rng() * RUKO_CANOPY_PALETTE.length)];
  const signIdx = Math.floor(rng() * RUKO_SIGN_TITLES.length);

  return { style, floors, frontMode, wallHex, canopyHex, signIdx, seed };
}

// ---------------------------------------------------------------------------
// Geometry Merge Helpers (non-indexed + position/normal/uv guaranteed)
// ---------------------------------------------------------------------------
function normalizeForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  if (!g.getAttribute('uv')) {
    const count = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  // Keep only standard attributes so mergeGeometries never fails
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      g.deleteAttribute(attr);
    }
  }
  return g;
}

class GeoBuckets {
  private map = new Map<string, THREE.BufferGeometry[]>();

  add(key: string, geo: THREE.BufferGeometry, matrix?: THREE.Matrix4) {
    const g = normalizeForMerge(geo);
    if (matrix) g.applyMatrix4(matrix);
    let arr = this.map.get(key);
    if (!arr) {
      arr = [];
      this.map.set(key, arr);
    }
    arr.push(g);
  }

  addBox(
    key: string,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) {
    const box = new THREE.BoxGeometry(w, h, d);
    // Scale UVs roughly to world meters so plaster/roof textures don't stretch
    const pos = box.getAttribute('position');
    const norm = box.getAttribute('normal');
    const uv = box.getAttribute('uv');
    const tile = key.startsWith('roof:') ? 0.45 : key.startsWith('wall:') ? 0.35 : 0.5;
    for (let i = 0; i < pos.count; i++) {
      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      if (ny > 0.6) {
        uv.setXY(i, px * tile, pz * tile);
      } else if (nx > 0.6) {
        uv.setXY(i, pz * tile, py * tile);
      } else {
        uv.setXY(i, px * tile, py * tile);
      }
    }
    uv.needsUpdate = true;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
    this.add(key, box, m);
    box.dispose();
  }

  addCylinder(
    key: string,
    rt: number,
    rb: number,
    h: number,
    seg: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) {
    const cyl = new THREE.CylinderGeometry(rt, rb, h, seg);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
    this.add(key, cyl, m);
    cyl.dispose();
  }

  addSlopeRoof(
    key: string,
    width: number,
    depth: number,
    eaveY: number,
    ridgeH: number,
    mode: 'pelana' | 'limasan' | 'monoslope' | 'joglo_skirt'
  ) {
    if (mode === 'pelana') {
      const halfD = depth * 0.5;
      const slopeLen = Math.hypot(halfD, ridgeH);
      const angle = Math.atan2(ridgeH, halfD);
      const midY = eaveY + ridgeH * 0.5;
      const thick = 0.14;
      this.addBox(key, width, thick, slopeLen + 0.16, 0, midY, halfD * 0.5, angle, 0, 0);
      this.addBox(key, width, thick, slopeLen + 0.16, 0, midY, -halfD * 0.5, -angle, 0, 0);
      // Ridge cap (bubungan)
      this.addBox('roofRidge', width + 0.1, 0.18, 0.28, 0, eaveY + ridgeH + 0.04, 0);
      return;
    }

    if (mode === 'monoslope') {
      const slopeLen = Math.hypot(depth, ridgeH);
      const angle = Math.atan2(ridgeH, depth);
      const midY = eaveY + ridgeH * 0.5;
      this.addBox(key, width, 0.13, slopeLen + 0.12, 0, midY, 0, angle, 0, 0);
      return;
    }

    // Limasan / hipped pyramid-frustum roof
    const hw = width * 0.5;
    const hd = depth * 0.5;
    const ridgeW = Math.max(0.25, width - depth * 0.82);
    const rhw = ridgeW * 0.5;
    const y0 = eaveY;
    const y1 = eaveY + ridgeH;

    if (mode === 'joglo_skirt') {
      // Skirt with wide flat opening at top
      const topW = width * 0.44;
      const topD = depth * 0.44;
      const thw = topW * 0.5;
      const thd = topD * 0.5;
      const verts = new Float32Array([
        // Front slope
        -hw, y0, hd,  hw, y0, hd,  thw, y1, thd,
        -hw, y0, hd,  thw, y1, thd, -thw, y1, thd,
        // Back slope
         hw, y0, -hd, -hw, y0, -hd, -thw, y1, -thd,
         hw, y0, -hd, -thw, y1, -thd,  thw, y1, -thd,
        // Right slope
         hw, y0, hd,  hw, y0, -hd,  thw, y1, -thd,
         hw, y0, hd,  thw, y1, -thd,  thw, y1, thd,
        // Left slope
        -hw, y0, -hd, -hw, y0, hd, -thw, y1, thd,
        -hw, y0, -hd, -thw, y1, thd, -thw, y1, -thd,
      ]);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      geo.computeVertexNormals();
      const uvs = new Float32Array((verts.length / 3) * 2);
      for (let i = 0; i < verts.length / 3; i++) {
        uvs[i * 2] = verts[i * 3] * 0.45;
        uvs[i * 2 + 1] = verts[i * 3 + 2] * 0.45;
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      this.add(key, geo);
      geo.dispose();
      return;
    }

    // Standard hipped / limasan roof
    const verts = new Float32Array([
      // Front trapezoid
      -hw, y0, hd,  hw, y0, hd,  rhw, y1, 0,
      -hw, y0, hd,  rhw, y1, 0, -rhw, y1, 0,
      // Back trapezoid
       hw, y0, -hd, -hw, y0, -hd, -rhw, y1, 0,
       hw, y0, -hd, -rhw, y1, 0,  rhw, y1, 0,
      // Right triangle
       hw, y0, hd,  hw, y0, -hd,  rhw, y1, 0,
      // Left triangle
      -hw, y0, -hd, -hw, y0, hd, -rhw, y1, 0,
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const uvs = new Float32Array((verts.length / 3) * 2);
    for (let i = 0; i < verts.length / 3; i++) {
      uvs[i * 2] = verts[i * 3] * 0.45;
      uvs[i * 2 + 1] = verts[i * 3 + 2] * 0.45;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.add(key, geo);
    geo.dispose();
    // Ridge cap
    this.addBox('roofRidge', ridgeW + 0.16, 0.16, 0.24, 0, y1 + 0.03, 0);
  }

  addGableTriangle(key: string, width: number, eaveY: number, ridgeH: number, xPos: number) {
    const hw = width * 0.5;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, 0);
    shape.lineTo(hw, 0);
    shape.lineTo(0, ridgeH);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: false });
    // Rotate so triangle spans Z axis, extruded along X
    geo.translate(0, 0, -0.09);
    geo.rotateY(Math.PI * 0.5);
    geo.translate(xPos, eaveY, 0);
    this.add(key, geo);
    geo.dispose();
  }

  flush(pool: IndoMaterialPool, target: THREE.Group, castShadow = true) {
    for (const [key, list] of this.map.entries()) {
      if (list.length === 0) continue;
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mat = pool.get(key);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = castShadow && key !== 'terraceTile' && key !== 'lampBulb';
      mesh.receiveShadow = true;
      target.add(mesh);
    }
    this.map.clear();
  }
}

// ---------------------------------------------------------------------------
// Shared Material Pool (with cached procedural textures & proper disposal)
// ---------------------------------------------------------------------------
function tagShared<T extends THREE.Material>(m: T): T {
  m.userData.isSharedIndoMat = true;
  m.userData.__shared = true;
  m.userData.__sharedCache = true;
  return m;
}

function makeRollingDoorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9aa5b1';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    ctx.fillStyle = '#6c7785';
    ctx.fillRect(0, y, 128, 2);
    ctx.fillStyle = '#bcc5cf';
    ctx.fillRect(0, y + 2, 128, 2);
  }
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 114, 128, 14);
  // Subtle handle lock
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(54, 100, 20, 6);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function makeSignTexture(
  text: string,
  bg: string,
  fg: string,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
  ctx.fillStyle = fg;
  ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 2, c.width - 42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

export class IndoMaterialPool {
  private mats = new Map<string, THREE.Material>();
  private extraTex: THREE.Texture[] = [];
  private rollingTex: THREE.CanvasTexture;
  private textures: ProceduralTextures;
  private maxAniso: number;
  public readonly windowGlassMat: THREE.MeshStandardMaterial;

  constructor(textures: ProceduralTextures, maxAniso = 4) {
    this.textures = textures;
    this.maxAniso = maxAniso;
    this.rollingTex = makeRollingDoorTexture();
    this.extraTex.push(this.rollingTex);

    this.windowGlassMat = tagShared(
      new THREE.MeshStandardMaterial({
        color: 0x3b6378,
        roughness: 0.12,
        metalness: 0.35,
        emissive: 0xffd28a,
        emissiveIntensity: 0.0,
      })
    );
    this.mats.set('windowGlass', this.windowGlassMat);
  }

  get(key: string): THREE.Material {
    const cached = this.mats.get(key);
    if (cached) return cached;

    let mat: THREE.Material;
    if (key.startsWith('wall:')) {
      const hex = key.slice(5);
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        map: this.textures.plaster,
        normalMap: this.textures.plasterNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughnessMap: this.textures.plasterRoughness,
        roughness: 0.9,
        metalness: 0.0,
      });
    } else if (key.startsWith('roof:')) {
      const hex = key.slice(5);
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        map: this.textures.roof,
        normalMap: this.textures.roofNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughnessMap: this.textures.roofRoughness,
        roughness: 0.78,
        metalness: 0.04,
        side: THREE.DoubleSide,
      });
    } else if (key.startsWith('canopy:')) {
      const hex = key.slice(7);
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        roughness: 0.55,
        metalness: 0.25,
        side: THREE.DoubleSide,
      });
    } else if (key.startsWith('sign:')) {
      const idx = Number.parseInt(key.slice(5), 10) % RUKO_SIGN_TITLES.length;
      const spec = RUKO_SIGN_TITLES[Math.max(0, idx)];
      const tex = makeSignTexture(spec.text, spec.bg, spec.fg, this.maxAniso);
      this.extraTex.push(tex);
      mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.45,
        metalness: 0.08,
      });
    } else {
      switch (key) {
        case 'roofRidge':
          mat = new THREE.MeshStandardMaterial({ color: 0x6f3223, roughness: 0.82, metalness: 0.04 });
          break;
        case 'plinth':
          mat = new THREE.MeshStandardMaterial({
            color: 0x727880,
            map: this.textures.concrete,
            normalMap: this.textures.concreteNormal,
            normalScale: new THREE.Vector2(0.35, 0.35),
            roughness: 0.92,
            metalness: 0.0,
          });
          break;
        case 'terraceTile':
          mat = new THREE.MeshStandardMaterial({ color: 0xd8cfc0, roughness: 0.72, metalness: 0.02 });
          break;
        case 'lisplang':
          mat = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.74, metalness: 0.0 });
          break;
        case 'lisplangDark':
          mat = new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.72, metalness: 0.05 });
          break;
        case 'woodDark':
          mat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.68, metalness: 0.02 });
          break;
        case 'woodDoor':
          mat = new THREE.MeshStandardMaterial({ color: 0x7b4a26, roughness: 0.62, metalness: 0.03 });
          break;
        case 'accentWood':
          mat = new THREE.MeshStandardMaterial({ color: 0x9b6434, roughness: 0.66, metalness: 0.02 });
          break;
        case 'metalDark':
          mat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.42, metalness: 0.68 });
          break;
        case 'metalGalv':
          mat = new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.4, metalness: 0.62 });
          break;
        case 'rollingDoor':
          mat = new THREE.MeshStandardMaterial({
            map: this.rollingTex,
            roughness: 0.38,
            metalness: 0.6,
          });
          break;
        case 'storeInterior':
          mat = new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.9, metalness: 0.0 });
          break;
        case 'concrete':
          mat = new THREE.MeshStandardMaterial({ color: 0xb7bdc4, roughness: 0.9, metalness: 0.0 });
          break;
        case 'bamboo':
          mat = new THREE.MeshStandardMaterial({ color: 0xb8965c, roughness: 0.85, metalness: 0.0 });
          break;
        case 'pipePvc':
          mat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.45, metalness: 0.05 });
          break;
        case 'meterBox':
          mat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.52, metalness: 0.25 });
          break;
        case 'torenOrange':
          mat = new THREE.MeshStandardMaterial({ color: 0xe67e22, roughness: 0.36, metalness: 0.04 });
          break;
        case 'torenBlue':
          mat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.36, metalness: 0.04 });
          break;
        case 'acBody':
          mat = new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.48, metalness: 0.15 });
          break;
        case 'terracottaPot':
          mat = new THREE.MeshStandardMaterial({ color: 0xb55d3d, roughness: 0.84, metalness: 0.0 });
          break;
        case 'foliage':
          mat = new THREE.MeshStandardMaterial({ color: 0x3b7a3d, roughness: 0.82, metalness: 0.0 });
          break;
        case 'clothA':
          mat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide });
          break;
        case 'clothB':
          mat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide });
          break;
        case 'clothC':
          mat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide });
          break;
        case 'chairPlastic':
          mat = new THREE.MeshStandardMaterial({ color: 0x2f6b55, roughness: 0.46, metalness: 0.05 });
          break;
        case 'lampBulb':
          mat = new THREE.MeshStandardMaterial({
            color: 0xfff5cc,
            emissive: 0xffc864,
            emissiveIntensity: 0.65,
            roughness: 0.25,
          });
          break;
        case 'vent':
          mat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.72, metalness: 0.2 });
          break;
        default:
          mat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85, metalness: 0.0 });
      }
    }

    tagShared(mat);
    this.mats.set(key, mat);
    return mat;
  }

  dispose() {
    for (const m of this.mats.values()) m.dispose();
    this.mats.clear();
    for (const t of this.extraTex) t.dispose();
    this.extraTex.length = 0;
  }
}

// ---------------------------------------------------------------------------
// Global InstancedMesh Collector (windows, fences, AC units, toren tanks)
// ---------------------------------------------------------------------------
type InstanceBucketKey =
  | 'windowFrame'
  | 'windowPane'
  | 'fenceIronBar'
  | 'fenceWallSeg'
  | 'fenceBamboo'
  | 'acUnit'
  | 'torenOrange'
  | 'torenBlue';

export class IndoInstanceCollector {
  private buckets: Record<InstanceBucketKey, THREE.Matrix4[]> = {
    windowFrame: [],
    windowPane: [],
    fenceIronBar: [],
    fenceWallSeg: [],
    fenceBamboo: [],
    acUnit: [],
    torenOrange: [],
    torenBlue: [],
  };

  add(key: InstanceBucketKey, worldMat: THREE.Matrix4) {
    this.buckets[key].push(worldMat);
  }

  addLocal(
    key: InstanceBucketKey,
    parentMat: THREE.Matrix4,
    lx: number,
    ly: number,
    lz: number,
    sx = 1,
    sy = 1,
    sz = 1,
    ry = 0
  ) {
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(lx, ly, lz),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
      new THREE.Vector3(sx, sy, sz)
    );
    local.premultiply(parentMat);
    this.buckets[key].push(local);
  }

  clear() {
    (Object.keys(this.buckets) as InstanceBucketKey[]).forEach((k) => {
      this.buckets[k].length = 0;
    });
  }

  flushToGroup(target: THREE.Group, pool: IndoMaterialPool): THREE.InstancedMesh[] {
    const specs: Array<{
      key: InstanceBucketKey;
      geo: THREE.BufferGeometry;
      mat: THREE.Material;
      castShadow: boolean;
    }> = [
      { key: 'windowFrame', geo: new THREE.BoxGeometry(1, 1, 1), mat: pool.get('woodDark'), castShadow: false },
      { key: 'windowPane', geo: new THREE.BoxGeometry(1, 1, 1), mat: pool.windowGlassMat, castShadow: false },
      { key: 'fenceIronBar', geo: new THREE.BoxGeometry(1, 1, 1), mat: pool.get('metalDark'), castShadow: false },
      { key: 'fenceWallSeg', geo: new THREE.BoxGeometry(1, 1, 1), mat: pool.get('concrete'), castShadow: true },
      { key: 'fenceBamboo', geo: new THREE.CylinderGeometry(0.5, 0.5, 1, 6), mat: pool.get('bamboo'), castShadow: false },
      { key: 'acUnit', geo: new THREE.BoxGeometry(1, 1, 1), mat: pool.get('acBody'), castShadow: false },
      { key: 'torenOrange', geo: new THREE.CylinderGeometry(0.5, 0.5, 1, 10), mat: pool.get('torenOrange'), castShadow: true },
      { key: 'torenBlue', geo: new THREE.CylinderGeometry(0.5, 0.5, 1, 10), mat: pool.get('torenBlue'), castShadow: true },
    ];

    const emitted: THREE.InstancedMesh[] = [];
    for (const spec of specs) {
      const mats = this.buckets[spec.key];
      if (mats.length === 0) {
        spec.geo.dispose();
        continue;
      }
      const inst = new THREE.InstancedMesh(spec.geo, spec.mat, mats.length);
      for (let i = 0; i < mats.length; i++) {
        inst.setMatrixAt(i, mats[i]);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.frustumCulled = true;
      inst.castShadow = spec.castShadow;
      inst.receiveShadow = true;
      inst.userData.__isSharedIndoInst = true;
      target.add(inst);
      emitted.push(inst);
    }
    return emitted;
  }
}

// ---------------------------------------------------------------------------
// Reusable Detail / Window / Fence Stamp Helpers
// ---------------------------------------------------------------------------
function stampWindow(
  collector: IndoInstanceCollector | null,
  buckets: GeoBuckets,
  parentMat: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  ry: number
) {
  // ry=0 faces +Z, ry=PI faces -Z, ry=PI/2 faces +X, ry=-PI/2 faces -X
  const sin = Math.sin(ry);
  const cos = Math.cos(ry);
  const outX = sin;
  const outZ = cos;

  if (collector) {
    // Outer frame (kusen)
    collector.addLocal('windowFrame', parentMat, x + outX * 0.04, y, z + outZ * 0.04, w + 0.14, h + 0.14, 0.1, ry);
    // Glass pane slightly forward of frame back
    collector.addLocal('windowPane', parentMat, x + outX * 0.065, y, z + outZ * 0.065, w, h, 0.06, ry);
    // Center mullion
    collector.addLocal('windowFrame', parentMat, x + outX * 0.09, y, z + outZ * 0.09, 0.055, h + 0.04, 0.045, ry);
    // Window sill ledge
    collector.addLocal('windowFrame', parentMat, x + outX * 0.085, y - h * 0.5 - 0.07, z + outZ * 0.085, w + 0.22, 0.07, 0.18, ry);
  } else {
    buckets.addBox('woodDark', w + 0.14, h + 0.14, 0.1, x + outX * 0.04, y, z + outZ * 0.04, 0, ry, 0);
    buckets.addBox('windowGlass', w, h, 0.06, x + outX * 0.065, y, z + outZ * 0.065, 0, ry, 0);
    buckets.addBox('woodDark', 0.055, h + 0.04, 0.045, x + outX * 0.09, y, z + outZ * 0.09, 0, ry, 0);
  }
}

function stampDoor(
  buckets: GeoBuckets,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  ry = 0
) {
  const sin = Math.sin(ry);
  const cos = Math.cos(ry);
  // Frame
  buckets.addBox('woodDark', w + 0.18, h + 0.12, 0.14, x + sin * 0.04, y + h * 0.5, z + cos * 0.04, 0, ry, 0);
  // Door leaf
  buckets.addBox('woodDoor', w, h - 0.04, 0.08, x + sin * 0.06, y + h * 0.5 - 0.01, z + cos * 0.06, 0, ry, 0);
  // Transom vent (bovenlicht) above door
  buckets.addBox('woodDark', w + 0.18, 0.26, 0.12, x + sin * 0.04, y + h + 0.22, z + cos * 0.04, 0, ry, 0);
  buckets.addBox('windowGlass', w - 0.06, 0.16, 0.06, x + sin * 0.07, y + h + 0.22, z + cos * 0.07, 0, ry, 0);
  // Handle knob offset slightly
  const rx = cos * (w * 0.34);
  const rz = -sin * (w * 0.34);
  buckets.addBox('metalGalv', 0.06, 0.14, 0.08, x + rx + sin * 0.12, y + h * 0.48, z + rz + cos * 0.12, 0, ry, 0);
}

function stampPorchLamp(detailBuckets: GeoBuckets, x: number, y: number, z: number) {
  detailBuckets.addBox('metalDark', 0.16, 0.09, 0.16, x, y + 0.06, z);
  detailBuckets.addBox('lampBulb', 0.12, 0.12, 0.12, x, y - 0.02, z);
}

function stampChair(detailBuckets: GeoBuckets, x: number, y: number, z: number, ry = 0) {
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  // Seat
  detailBuckets.addBox('chairPlastic', 0.44, 0.05, 0.42, x, y + 0.42, z, 0, ry, 0);
  // Backrest
  detailBuckets.addBox('chairPlastic', 0.44, 0.42, 0.05, x - sin * 0.18, y + 0.64, z - cos * 0.18, 0, ry, 0);
  // 4 legs
  for (const lx of [-0.18, 0.18]) {
    for (const lz of [-0.17, 0.17]) {
      const wx = x + lx * cos + lz * sin;
      const wz = z - lx * sin + lz * cos;
      detailBuckets.addBox('chairPlastic', 0.05, 0.42, 0.05, wx, y + 0.21, wz, 0, ry, 0);
    }
  }
}

function stampFlowerPot(detailBuckets: GeoBuckets, x: number, y: number, z: number, scale = 1) {
  detailBuckets.addCylinder('terracottaPot', 0.18 * scale, 0.13 * scale, 0.28 * scale, 6, x, y + 0.14 * scale, z);
  detailBuckets.addCylinder('foliage', 0.22 * scale, 0.14 * scale, 0.34 * scale, 6, x, y + 0.38 * scale, z);
}

function stampElectricMeter(detailBuckets: GeoBuckets, x: number, y: number, z: number, ry = 0) {
  detailBuckets.addBox('meterBox', 0.22, 0.3, 0.1, x, y, z, 0, ry, 0);
  const sin = Math.sin(ry);
  const cos = Math.cos(ry);
  detailBuckets.addBox('windowGlass', 0.14, 0.09, 0.04, x + sin * 0.045, y + 0.04, z + cos * 0.045, 0, ry, 0);
}

function stampJemuran(detailBuckets: GeoBuckets, x: number, y: number, z: number, ry = 0) {
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  const span = 1.25;
  // Side frames
  for (const sx of [-span * 0.5, span * 0.5]) {
    const px = x + sx * cos;
    const pz = z - sx * sin;
    detailBuckets.addBox('metalGalv', 0.04, 1.05, 0.04, px, y + 0.52, pz, 0, ry, 0);
    detailBuckets.addBox('metalGalv', 0.04, 0.04, 0.42, px, y + 0.04, pz, 0, ry, 0);
  }
  // Top hanging bar
  detailBuckets.addBox('metalGalv', span + 0.08, 0.035, 0.035, x, y + 1.02, z, 0, ry, 0);
  // Hanging clothes
  const cloths = ['clothA', 'clothB', 'clothC'];
  for (let i = 0; i < 3; i++) {
    const ox = -0.36 + i * 0.36;
    const wx = x + ox * cos;
    const wz = z - ox * sin;
    detailBuckets.addBox(cloths[i], 0.28, 0.48, 0.03, wx, y + 0.76, wz, 0, ry, 0);
  }
}

function stampToren(
  collector: IndoInstanceCollector | null,
  detailBuckets: GeoBuckets,
  parentMat: THREE.Matrix4,
  x: number,
  baseY: number,
  z: number,
  isOrange: boolean
) {
  // Steel stand frame
  detailBuckets.addBox('metalDark', 0.72, 0.06, 0.72, x, baseY + 0.6, z);
  for (const lx of [-0.32, 0.32]) {
    for (const lz of [-0.32, 0.32]) {
      detailBuckets.addBox('metalDark', 0.055, 0.62, 0.055, x + lx, baseY + 0.31, z + lz);
    }
  }
  // Tank cylinder
  if (collector) {
    collector.addLocal(
      isOrange ? 'torenOrange' : 'torenBlue',
      parentMat,
      x,
      baseY + 1.12,
      z,
      0.86,
      0.98,
      0.86
    );
  } else {
    detailBuckets.addCylinder(isOrange ? 'torenOrange' : 'torenBlue', 0.43, 0.43, 0.98, 10, x, baseY + 1.12, z);
  }
  // Cap lid
  detailBuckets.addCylinder('metalDark', 0.16, 0.18, 0.09, 8, x, baseY + 1.65, z);
}

function stampAcUnit(
  collector: IndoInstanceCollector | null,
  detailBuckets: GeoBuckets,
  parentMat: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  ry = 0
) {
  const sin = Math.sin(ry);
  const cos = Math.cos(ry);
  if (collector) {
    collector.addLocal('acUnit', parentMat, x + sin * 0.18, y, z + cos * 0.18, 0.76, 0.48, 0.32, ry);
  } else {
    detailBuckets.addBox('acBody', 0.76, 0.48, 0.32, x + sin * 0.18, y, z + cos * 0.18, 0, ry, 0);
  }
  // Fan grille dark circle proxy + brackets
  detailBuckets.addBox('vent', 0.34, 0.34, 0.05, x + sin * 0.34, y, z + cos * 0.34, 0, ry, 0);
  detailBuckets.addBox('metalDark', 0.05, 0.18, 0.32, x + sin * 0.14 - cos * 0.25, y - 0.28, z + cos * 0.14 + sin * 0.25, 0, ry, 0);
  detailBuckets.addBox('metalDark', 0.05, 0.18, 0.32, x + sin * 0.14 + cos * 0.25, y - 0.28, z + cos * 0.14 - sin * 0.25, 0, ry, 0);
}

function stampFence(
  collector: IndoInstanceCollector | null,
  buckets: GeoBuckets,
  parentMat: THREE.Matrix4,
  lotW: number,
  lotD: number,
  fence: FenceStyleId,
  gateX = 0
) {
  if (fence === 'tanpa' || lotW < 3.4 || lotD < 3.4) return;
  const hw = lotW * 0.48;
  const frontZ = lotD * 0.47;
  const gateHalf = Math.min(0.85, lotW * 0.18);

  const addSeg = (x0: number, x1: number, z: number) => {
    const len = x1 - x0;
    if (len < 0.3) return;
    const cx = (x0 + x1) * 0.5;
    if (fence === 'tembok_rendah') {
      if (collector) {
        collector.addLocal('fenceWallSeg', parentMat, cx, 0.42, z, len, 0.84, 0.16, 0);
      } else {
        buckets.addBox('concrete', len, 0.84, 0.16, cx, 0.42, z);
      }
      buckets.addBox('lisplang', len + 0.08, 0.08, 0.22, cx, 0.88, z);
    } else if (fence === 'besi') {
      // Low concrete curb
      if (collector) {
        collector.addLocal('fenceWallSeg', parentMat, cx, 0.16, z, len, 0.32, 0.14, 0);
      } else {
        buckets.addBox('concrete', len, 0.32, 0.14, cx, 0.16, z);
      }
      // Top & bottom iron rails
      buckets.addBox('metalDark', len, 0.045, 0.045, cx, 0.98, z);
      buckets.addBox('metalDark', len, 0.04, 0.04, cx, 0.38, z);
      // Vertical bars via InstancedMesh
      const count = Math.max(2, Math.floor(len / 0.22));
      for (let i = 0; i <= count; i++) {
        const bx = x0 + (i / count) * len;
        if (collector) {
          collector.addLocal('fenceIronBar', parentMat, bx, 0.68, z, 0.032, 0.68, 0.032, 0);
        } else {
          buckets.addBox('metalDark', 0.032, 0.68, 0.032, bx, 0.68, z);
        }
      }
    } else if (fence === 'bambu') {
      // Horizontal bamboo rails
      buckets.addBox('bamboo', len, 0.055, 0.055, cx, 0.78, z);
      buckets.addBox('bamboo', len, 0.055, 0.055, cx, 0.34, z);
      const count = Math.max(2, Math.floor(len / 0.26));
      for (let i = 0; i <= count; i++) {
        const bx = x0 + (i / count) * len;
        if (collector) {
          collector.addLocal('fenceBamboo', parentMat, bx, 0.5, z, 0.06, 1.0, 0.06, 0);
        } else {
          buckets.addCylinder('bamboo', 0.03, 0.03, 1.0, 6, bx, 0.5, z);
        }
      }
    }
  };

  // Front fence split around the gate opening facing +Z (road side!)
  const gLeft = Math.max(-hw + 0.15, gateX - gateHalf);
  const gRight = Math.min(hw - 0.15, gateX + gateHalf);
  addSeg(-hw, gLeft, frontZ);
  addSeg(gRight, hw, frontZ);

  // Gate pillars
  const pillarH = fence === 'bambu' ? 1.12 : 1.24;
  const pillarMat = fence === 'bambu' ? 'bamboo' : 'concrete';
  buckets.addBox(pillarMat, 0.24, pillarH, 0.24, gLeft, pillarH * 0.5, frontZ);
  buckets.addBox(pillarMat, 0.24, pillarH, 0.24, gRight, pillarH * 0.5, frontZ);
  if (fence !== 'bambu') {
    buckets.addBox('lisplang', 0.3, 0.08, 0.3, gLeft, pillarH + 0.04, frontZ);
    buckets.addBox('lisplang', 0.3, 0.08, 0.3, gRight, pillarH + 0.04, frontZ);
  }
  // Open ajar gate leaf indication
  buckets.addBox(
    fence === 'bambu' ? 'bamboo' : 'metalDark',
    gateHalf * 0.9,
    fence === 'bambu' ? 0.86 : 0.92,
    0.04,
    gLeft + 0.18,
    0.52,
    frontZ - gateHalf * 0.38,
    0,
    -0.85,
    0
  );

  // Short side fence wings along lot edges
  const sideEndZ = Math.max(-lotD * 0.28, frontZ - Math.min(lotD * 0.36, 2.8));
  for (const sx of [-hw, hw]) {
    const zLen = frontZ - sideEndZ;
    if (zLen < 0.5) continue;
    const zMid = (frontZ + sideEndZ) * 0.5;
    if (fence === 'tembok_rendah') {
      buckets.addBox('concrete', 0.14, 0.82, zLen, sx, 0.41, zMid);
    } else if (fence === 'besi') {
      buckets.addBox('concrete', 0.12, 0.3, zLen, sx, 0.15, zMid);
      buckets.addBox('metalDark', 0.04, 0.04, zLen, sx, 0.96, zMid);
    } else {
      buckets.addBox('bamboo', 0.05, 0.05, zLen, sx, 0.78, zMid);
      buckets.addBox('bamboo', 0.05, 0.05, zLen, sx, 0.34, zMid);
    }
  }
}

// ---------------------------------------------------------------------------
// Build Indonesian House (5 Authentic Types)
// ---------------------------------------------------------------------------
export interface BuildIndoResult {
  group: THREE.Group;
  detailGroup: THREE.Group;
  styleLabel: string;
}

export function buildIndonesianHouse(params: {
  width: number;
  depth: number;
  height?: number;
  config: ResolvedHouseConfig;
  pool: IndoMaterialPool;
  collector: IndoInstanceCollector | null;
  worldX?: number;
  worldY?: number;
  worldZ?: number;
  rotY?: number;
}): BuildIndoResult {
  const { config, pool, collector } = params;
  const lotW = Math.max(3.6, Math.min(36, params.width));
  const lotD = Math.max(3.6, Math.min(32, params.depth));

  const group = new THREE.Group();
  const detailGroup = new THREE.Group();
  const buckets = new GeoBuckets();
  const detailBuckets = new GeoBuckets();

  const parentMat = new THREE.Matrix4().compose(
    new THREE.Vector3(params.worldX ?? 0, params.worldY ?? 0, params.worldZ ?? 0),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), params.rotY ?? 0),
    new THREE.Vector3(1, 1, 1)
  );

  const rng = makeRng(config.seed ^ 0x9e3779b9);
  const wallKey = `wall:${config.wallHex}`;
  const accentKey = `wall:${config.accentHex}`;
  const roofKey = `roof:${config.roofHex}`;

  // Reserve front setback for terrace & fence while staying strictly inside lotW x lotD
  const hasFence = config.fence !== 'tanpa';
  const terraceDepth = Math.max(1.05, Math.min(2.1, lotD * 0.24));
  const frontMargin = hasFence ? Math.min(0.95, lotD * 0.14) : 0.2;
  const sideMargin = Math.min(0.45, lotW * 0.08);

  const bodyW = Math.max(2.9, lotW - sideMargin * 2);
  const bodyD = Math.max(2.5, lotD - terraceDepth - frontMargin - 0.18);
  const bodyZ = -lotD * 0.5 + 0.18 + bodyD * 0.5;
  const frontWallZ = bodyZ + bodyD * 0.5;
  const backWallZ = bodyZ - bodyD * 0.5;
  const terraceZ = frontWallZ + terraceDepth * 0.5;

  const plinthH = 0.28;
  const eaveOver = 0.42;

  // Common raised terrace floor
  buckets.addBox('plinth', bodyW + 0.12, plinthH, bodyD + 0.12, 0, plinthH * 0.5, bodyZ);
  buckets.addBox('terraceTile', bodyW, plinthH * 0.88, terraceDepth, 0, plinthH * 0.44, terraceZ);

  if (config.style === 'kampung_pelana') {
    const wallH = Math.max(2.85, Math.min(3.5, (params.height || 3.4) * 0.92));
    const ridgeH = Math.max(1.25, Math.min(2.2, bodyD * 0.42));

    // Main wall box
    buckets.addBox(wallKey, bodyW, wallH, bodyD, 0, plinthH + wallH * 0.5, bodyZ);
    // Triangular gable walls (left & right)
    buckets.addGableTriangle(wallKey, bodyD, plinthH + wallH, ridgeH, -bodyW * 0.5 + 0.09);
    buckets.addGableTriangle(wallKey, bodyD, plinthH + wallH, ridgeH, bodyW * 0.5 - 0.09);

    // Gable roof + lisplang fascia boards
    const roofW = bodyW + eaveOver * 2;
    const roofD = bodyD + terraceDepth * 0.88 + eaveOver * 1.1;
    const roofCenterZ = bodyZ + terraceDepth * 0.36;
    // Shift roof slightly over terrace via direct boxes
    const halfD = roofD * 0.5;
    const effRidge = ridgeH + 0.22;
    const slopeLen = Math.hypot(halfD, effRidge);
    const angle = Math.atan2(effRidge, halfD);
    const midY = plinthH + wallH - 0.08 + effRidge * 0.5;
    buckets.addBox(roofKey, roofW, 0.14, slopeLen + 0.14, 0, midY, roofCenterZ + halfD * 0.5, angle, 0, 0);
    buckets.addBox(roofKey, roofW, 0.14, slopeLen + 0.14, 0, midY, roofCenterZ - halfD * 0.5, -angle, 0, 0);
    buckets.addBox('roofRidge', roofW + 0.12, 0.18, 0.26, 0, plinthH + wallH - 0.08 + effRidge + 0.04, roofCenterZ);
    // White lisplang fascia along front & back eaves
    buckets.addBox('lisplang', roofW + 0.06, 0.22, 0.08, 0, plinthH + wallH - 0.1, roofCenterZ + halfD + 0.05);
    buckets.addBox('lisplang', roofW + 0.06, 0.22, 0.08, 0, plinthH + wallH - 0.1, roofCenterZ - halfD - 0.05);

    // Terrace columns
    for (const px of [-bodyW * 0.44, bodyW * 0.44]) {
      buckets.addBox('lisplang', 0.24, wallH - 0.1, 0.24, px, plinthH + (wallH - 0.1) * 0.5, frontWallZ + terraceDepth - 0.16);
      buckets.addBox('plinth', 0.3, 0.42, 0.3, px, plinthH + 0.21, frontWallZ + terraceDepth - 0.16);
    }

    // Front door & framed windows
    stampDoor(buckets, 0, plinthH, frontWallZ, 0.92, 2.02, 0);
    if (bodyW >= 4.4) {
      stampWindow(collector, buckets, parentMat, -bodyW * 0.31, plinthH + 1.48, frontWallZ, 0.88, 1.05, 0);
      stampWindow(collector, buckets, parentMat, bodyW * 0.31, plinthH + 1.48, frontWallZ, 0.88, 1.05, 0);
    } else {
      stampWindow(collector, buckets, parentMat, bodyW * 0.3, plinthH + 1.48, frontWallZ, 0.72, 0.95, 0);
    }
    // Side & rear windows so no side is blank
    if (bodyD >= 3.2) {
      stampWindow(collector, buckets, parentMat, bodyW * 0.5, plinthH + 1.48, bodyZ, 0.78, 0.92, Math.PI * 0.5);
      stampWindow(collector, buckets, parentMat, -bodyW * 0.5, plinthH + 1.48, bodyZ, 0.78, 0.92, -Math.PI * 0.5);
    }
    stampWindow(collector, buckets, parentMat, 0, plinthH + 1.48, backWallZ, 0.86, 0.92, Math.PI);

    // Details (hidden at far distance)
    stampPorchLamp(detailBuckets, 0, plinthH + 2.48, frontWallZ + terraceDepth * 0.5);
    stampChair(detailBuckets, -bodyW * 0.3, plinthH, frontWallZ + terraceDepth * 0.54, 0.15);
    if (bodyW >= 4.8) stampChair(detailBuckets, bodyW * 0.3, plinthH, frontWallZ + terraceDepth * 0.54, -0.2);
    stampFlowerPot(detailBuckets, -bodyW * 0.44, plinthH, frontWallZ + terraceDepth - 0.32, 0.95);
    stampFlowerPot(detailBuckets, bodyW * 0.44, plinthH, frontWallZ + terraceDepth - 0.32, 0.85);
    stampElectricMeter(detailBuckets, bodyW * 0.44 - 0.12, plinthH + 1.45, frontWallZ + 0.08, 0);
    stampJemuran(detailBuckets, -bodyW * 0.25, plinthH, frontWallZ + terraceDepth - 0.38, 0);
    stampToren(collector, detailBuckets, parentMat, -bodyW * 0.3, plinthH + wallH - 0.05, backWallZ + 0.65, rng() < 0.55);
  } else if (config.style === 'minimalis') {
    const wallH = Math.max(3.2, Math.min(3.9, (params.height || 3.8) * 0.95));
    const ridgeH = Math.max(1.05, Math.min(1.65, bodyD * 0.28));

    // Main double-tone facade
    buckets.addBox(wallKey, bodyW, wallH, bodyD, 0, plinthH + wallH * 0.5, bodyZ);
    // Accent vertical fin wall on left/right side
    const accSide = rng() < 0.5 ? -1 : 1;
    buckets.addBox(accentKey, bodyW * 0.28, wallH + 0.35, 0.22, accSide * (bodyW * 0.36), plinthH + (wallH + 0.35) * 0.5, frontWallZ + 0.08);
    // Vertical wood slat cladding on accent wall
    for (let i = 0; i < 4; i++) {
      const sx = accSide * (bodyW * 0.36) + (i - 1.5) * 0.18;
      buckets.addBox('accentWood', 0.08, wallH * 0.62, 0.08, sx, plinthH + wallH * 0.45, frontWallZ + 0.21);
    }

    // Hipped roof + thick dark lisplang fascia
    const roofW = bodyW + eaveOver * 1.9;
    const roofD = bodyD + eaveOver * 1.9;
    const rg = new GeoBuckets();
    rg.addSlopeRoof(roofKey, roofW, roofD, plinthH + wallH - 0.06, ridgeH, 'limasan');
    rg.flush(pool, group, true);
    // Crisp flat fascia perimeter
    buckets.addBox('lisplangDark', roofW + 0.04, 0.26, 0.09, 0, plinthH + wallH - 0.1, bodyZ + roofD * 0.5);
    buckets.addBox('lisplangDark', roofW + 0.04, 0.26, 0.09, 0, plinthH + wallH - 0.1, bodyZ - roofD * 0.5);
    buckets.addBox('lisplangDark', 0.09, 0.26, roofD + 0.04, -roofW * 0.5, plinthH + wallH - 0.1, bodyZ);
    buckets.addBox('lisplangDark', 0.09, 0.26, roofD + 0.04, roofW * 0.5, plinthH + wallH - 0.1, bodyZ);

    // Modern flat canopy over terrace/carport
    buckets.addBox('metalDark', bodyW * 0.94, 0.12, terraceDepth + 0.12, 0, plinthH + 2.58, terraceZ);
    buckets.addBox('metalDark', 0.12, 2.58, 0.12, -bodyW * 0.44, plinthH + 1.29, frontWallZ + terraceDepth - 0.12);
    buckets.addBox('metalDark', 0.12, 2.58, 0.12, bodyW * 0.44, plinthH + 1.29, frontWallZ + terraceDepth - 0.12);

    // Door & wide minimalist windows
    stampDoor(buckets, -accSide * bodyW * 0.12, plinthH, frontWallZ, 0.94, 2.1, 0);
    stampWindow(collector, buckets, parentMat, accSide * bodyW * 0.16, plinthH + 1.52, frontWallZ, Math.min(1.35, bodyW * 0.28), 1.18, 0);
    stampWindow(collector, buckets, parentMat, bodyW * 0.5, plinthH + 1.52, bodyZ, 0.9, 1.0, Math.PI * 0.5);
    stampWindow(collector, buckets, parentMat, -bodyW * 0.5, plinthH + 1.52, bodyZ, 0.9, 1.0, -Math.PI * 0.5);
    stampWindow(collector, buckets, parentMat, 0, plinthH + 1.52, backWallZ, 1.0, 0.95, Math.PI);

    // Details
    stampPorchLamp(detailBuckets, -accSide * bodyW * 0.12, plinthH + 2.46, frontWallZ + terraceDepth * 0.5);
    stampChair(detailBuckets, accSide * bodyW * 0.26, plinthH, frontWallZ + terraceDepth * 0.52, -accSide * 0.3);
    stampFlowerPot(detailBuckets, -bodyW * 0.42, plinthH, frontWallZ + terraceDepth - 0.28, 1.0);
    stampFlowerPot(detailBuckets, bodyW * 0.42, plinthH, frontWallZ + terraceDepth - 0.28, 0.9);
    stampElectricMeter(detailBuckets, -accSide * bodyW * 0.42, plinthH + 1.48, frontWallZ + 0.08, 0);
    stampJemuran(detailBuckets, -accSide * bodyW * 0.28, plinthH, frontWallZ + terraceDepth - 0.35, 0);
    stampAcUnit(collector, detailBuckets, parentMat, bodyW * 0.5, plinthH + 2.15, backWallZ + 0.85, Math.PI * 0.5);
    stampToren(collector, detailBuckets, parentMat, bodyW * 0.26, plinthH + wallH - 0.05, backWallZ + 0.65, rng() < 0.4);
  } else if (config.style === 'joglo_limasan') {
    const wallH = Math.max(2.9, Math.min(3.4, (params.height || 3.4) * 0.9));
    const lowerRoofH = 0.92;
    const upperRoofH = 1.45;

    // Warm Javanese walls
    buckets.addBox(wallKey, bodyW, wallH, bodyD, 0, plinthH + wallH * 0.5, bodyZ);

    // Broad lower skirt roof (covers terrace / pendopo too!)
    const skirtW = bodyW + eaveOver * 2.2;
    const skirtD = bodyD + terraceDepth + eaveOver * 1.4;
    const skirtCenterZ = bodyZ + terraceDepth * 0.44;
    // Lower skirt built around shifted center using a child group
    const roofGrp = new THREE.Group();
    const rg = new GeoBuckets();
    rg.addSlopeRoof(roofKey, skirtW, skirtD, plinthH + wallH - 0.14, lowerRoofH, 'joglo_skirt');
    // Steep upper joglo brunjung peak
    rg.addSlopeRoof(roofKey, skirtW * 0.5, skirtD * 0.5, plinthH + wallH - 0.18 + lowerRoofH, upperRoofH, 'limasan');
    rg.flush(pool, roofGrp, true);
    roofGrp.position.z = skirtCenterZ;
    group.add(roofGrp);

    // Wood-brown lisplang around pendopo eaves
    buckets.addBox('lisplangDark', skirtW + 0.06, 0.2, 0.08, 0, plinthH + wallH - 0.12, skirtCenterZ + skirtD * 0.5);
    buckets.addBox('lisplangDark', skirtW + 0.06, 0.2, 0.08, 0, plinthH + wallH - 0.12, skirtCenterZ - skirtD * 0.5);
    buckets.addBox('lisplangDark', 0.08, 0.2, skirtD + 0.06, -skirtW * 0.5, plinthH + wallH - 0.12, skirtCenterZ);
    buckets.addBox('lisplangDark', 0.08, 0.2, skirtD + 0.06, skirtW * 0.5, plinthH + wallH - 0.12, skirtCenterZ);

    // Classic timber soko columns along pendopo front
    const colCount = bodyW >= 6.4 ? 4 : 2;
    for (let i = 0; i < colCount; i++) {
      const px = -bodyW * 0.42 + (colCount > 1 ? (i / (colCount - 1)) * (bodyW * 0.84) : 0);
      buckets.addBox('plinth', 0.34, 0.36, 0.34, px, plinthH + 0.18, frontWallZ + terraceDepth - 0.18);
      buckets.addBox('woodDark', 0.18, wallH - 0.34, 0.18, px, plinthH + 0.36 + (wallH - 0.34) * 0.5, frontWallZ + terraceDepth - 0.18);
    }

    // Double Javanese door + symmetric windows
    stampDoor(buckets, 0, plinthH, frontWallZ, 1.08, 2.08, 0);
    if (bodyW >= 4.4) {
      stampWindow(collector, buckets, parentMat, -bodyW * 0.32, plinthH + 1.44, frontWallZ, 0.86, 1.06, 0);
      stampWindow(collector, buckets, parentMat, bodyW * 0.32, plinthH + 1.44, frontWallZ, 0.86, 1.06, 0);
    }
    stampWindow(collector, buckets, parentMat, bodyW * 0.5, plinthH + 1.44, bodyZ, 0.82, 0.94, Math.PI * 0.5);
    stampWindow(collector, buckets, parentMat, -bodyW * 0.5, plinthH + 1.44, bodyZ, 0.82, 0.94, -Math.PI * 0.5);
    stampWindow(collector, buckets, parentMat, 0, plinthH + 1.44, backWallZ, 0.86, 0.94, Math.PI);

    // Details
    stampPorchLamp(detailBuckets, 0, plinthH + 2.52, frontWallZ + terraceDepth * 0.52);
    stampChair(detailBuckets, -bodyW * 0.28, plinthH, frontWallZ + terraceDepth * 0.54, 0.25);
    stampChair(detailBuckets, bodyW * 0.28, plinthH, frontWallZ + terraceDepth * 0.54, -0.25);
    stampFlowerPot(detailBuckets, -bodyW * 0.44, plinthH, frontWallZ + terraceDepth - 0.26, 1.05);
    stampFlowerPot(detailBuckets, bodyW * 0.44, plinthH, frontWallZ + terraceDepth - 0.26, 1.05);
    stampElectricMeter(detailBuckets, bodyW * 0.44, plinthH + 1.45, frontWallZ + 0.08, 0);
    stampJemuran(detailBuckets, -bodyW * 0.3, plinthH, backWallZ - 0.1 + 0.5, 0);
    stampToren(collector, detailBuckets, parentMat, bodyW * 0.28, plinthH + wallH - 0.05, backWallZ + 0.65, true);
  } else if (config.style === 'dua_lantai_balkon') {
    const floorH = 2.95;
    const totalH = floorH * 2;
    const ridgeH = Math.max(1.2, Math.min(1.85, bodyD * 0.34));

    // Full 2-story body + belt cornice
    buckets.addBox(wallKey, bodyW, totalH, bodyD, 0, plinthH + totalH * 0.5, bodyZ);
    buckets.addBox('lisplang', bodyW + 0.18, 0.16, bodyD + 0.18, 0, plinthH + floorH, bodyZ);

    // Hipped roof + lisplang
    const roofW = bodyW + eaveOver * 2;
    const roofD = bodyD + eaveOver * 2;
    const rg = new GeoBuckets();
    rg.addSlopeRoof(roofKey, roofW, roofD, plinthH + totalH - 0.08, ridgeH, 'limasan');
    rg.flush(pool, group, true);
    buckets.addBox('lisplang', roofW + 0.04, 0.22, 0.08, 0, plinthH + totalH - 0.1, bodyZ + roofD * 0.5);
    buckets.addBox('lisplang', roofW + 0.04, 0.22, 0.08, 0, plinthH + totalH - 0.1, bodyZ - roofD * 0.5);

    // Upper floor cantilevered balcony + railing
    const balD = Math.min(1.15, terraceDepth * 0.85);
    const balW = Math.min(bodyW * 0.86, bodyW - 0.3);
    const balZ = frontWallZ + balD * 0.5;
    buckets.addBox('concrete', balW, 0.16, balD, 0, plinthH + floorH, balZ);
    // Railing front & sides
    buckets.addBox('metalDark', balW, 0.05, 0.05, 0, plinthH + floorH + 0.96, frontWallZ + balD - 0.05);
    buckets.addBox('metalDark', 0.05, 0.05, balD, -balW * 0.5 + 0.03, plinthH + floorH + 0.96, balZ);
    buckets.addBox('metalDark', 0.05, 0.05, balD, balW * 0.5 - 0.03, plinthH + floorH + 0.96, balZ);
    const barCount = Math.max(4, Math.floor(balW / 0.28));
    for (let i = 0; i <= barCount; i++) {
      const bx = -balW * 0.48 + (i / barCount) * (balW * 0.96);
      if (collector) {
        collector.addLocal('fenceIronBar', parentMat, bx, plinthH + floorH + 0.5, frontWallZ + balD - 0.05, 0.03, 0.92, 0.03, 0);
      } else {
        buckets.addBox('metalDark', 0.03, 0.92, 0.03, bx, plinthH + floorH + 0.5, frontWallZ + balD - 0.05);
      }
    }
    // Balcony support pillars reaching terrace
    buckets.addBox(accentKey, 0.22, floorH, 0.22, -balW * 0.44, plinthH + floorH * 0.5, frontWallZ + balD - 0.12);
    buckets.addBox(accentKey, 0.22, floorH, 0.22, balW * 0.44, plinthH + floorH * 0.5, frontWallZ + balD - 0.12);

    // Ground floor door & windows
    stampDoor(buckets, 0, plinthH, frontWallZ, 0.94, 2.08, 0);
    if (bodyW >= 4.5) {
      stampWindow(collector, buckets, parentMat, -bodyW * 0.3, plinthH + 1.48, frontWallZ, 0.88, 1.05, 0);
      stampWindow(collector, buckets, parentMat, bodyW * 0.3, plinthH + 1.48, frontWallZ, 0.88, 1.05, 0);
    }
    // Upper floor balcony door & windows
    stampDoor(buckets, 0, plinthH + floorH + 0.08, frontWallZ, 0.92, 2.0, 0);
    if (bodyW >= 4.5) {
      stampWindow(collector, buckets, parentMat, -bodyW * 0.3, plinthH + floorH + 1.48, frontWallZ, 0.86, 1.04, 0);
      stampWindow(collector, buckets, parentMat, bodyW * 0.3, plinthH + floorH + 1.48, frontWallZ, 0.86, 1.04, 0);
    }
    // Side & rear windows on both floors
    for (const fy of [plinthH + 1.48, plinthH + floorH + 1.48]) {
      stampWindow(collector, buckets, parentMat, bodyW * 0.5, fy, bodyZ, 0.82, 0.95, Math.PI * 0.5);
      stampWindow(collector, buckets, parentMat, -bodyW * 0.5, fy, bodyZ, 0.82, 0.95, -Math.PI * 0.5);
      stampWindow(collector, buckets, parentMat, 0, fy, backWallZ, 0.9, 0.95, Math.PI);
    }

    // Details
    stampPorchLamp(detailBuckets, 0, plinthH + floorH - 0.14, frontWallZ + terraceDepth * 0.45);
    stampChair(detailBuckets, -bodyW * 0.28, plinthH, frontWallZ + terraceDepth * 0.52, 0.2);
    stampFlowerPot(detailBuckets, -bodyW * 0.42, plinthH, frontWallZ + terraceDepth - 0.28, 0.95);
    stampFlowerPot(detailBuckets, bodyW * 0.42, plinthH, frontWallZ + terraceDepth - 0.28, 0.95);
    stampElectricMeter(detailBuckets, bodyW * 0.44, plinthH + 1.45, frontWallZ + 0.08, 0);
    stampJemuran(detailBuckets, -balW * 0.3, plinthH + floorH + 0.08, frontWallZ + balD * 0.55, 0);
    stampAcUnit(collector, detailBuckets, parentMat, bodyW * 0.35, plinthH + floorH + 0.65, frontWallZ, 0);
    stampToren(collector, detailBuckets, parentMat, -bodyW * 0.28, plinthH + totalH - 0.02, backWallZ + 0.65, rng() < 0.6);
  } else {
    // kontrakan_berderet — 2..4 joined doors with continuous roof, veranda & meters
    const wallH = 2.95;
    const doors = Math.max(2, Math.min(4, Math.floor(bodyW / 2.6)));
    const unitW = bodyW / doors;

    buckets.addBox(wallKey, bodyW, wallH, bodyD, 0, plinthH + wallH * 0.5, bodyZ);

    // Continuous mono-slope tile roof leaning toward the front terrace
    const roofW = bodyW + eaveOver * 1.4;
    const roofD = bodyD + terraceDepth + eaveOver;
    const roofCenterZ = bodyZ + terraceDepth * 0.45;
    const slopeLen = Math.hypot(roofD, 1.05);
    const angle = Math.atan2(1.05, roofD);
    buckets.addBox(roofKey, roofW, 0.14, slopeLen + 0.1, 0, plinthH + wallH + 0.46, roofCenterZ, angle, 0, 0);
    // White lisplang front & back
    buckets.addBox('lisplang', roofW + 0.04, 0.22, 0.08, 0, plinthH + wallH - 0.04, roofCenterZ + roofD * 0.5);
    buckets.addBox('lisplang', roofW + 0.04, 0.22, 0.08, 0, plinthH + wallH + 0.96, roofCenterZ - roofD * 0.5);

    for (let u = 0; u < doors; u++) {
      const ux = -bodyW * 0.5 + (u + 0.5) * unitW;
      // Door + adjacent window per unit
      stampDoor(buckets, ux - unitW * 0.18, plinthH, frontWallZ, 0.8, 1.98, 0);
      stampWindow(collector, buckets, parentMat, ux + unitW * 0.22, plinthH + 1.45, frontWallZ, Math.min(0.72, unitW * 0.3), 0.92, 0);
      // Divider pillar & per-unit porch lamp + PLN meter
      const divX = -bodyW * 0.5 + u * unitW;
      if (u > 0) {
        buckets.addBox('lisplang', 0.18, wallH - 0.08, 0.18, divX, plinthH + (wallH - 0.08) * 0.5, frontWallZ + terraceDepth - 0.14);
        buckets.addBox(accentKey, 0.12, wallH, 0.14, divX, plinthH + wallH * 0.5, frontWallZ + 0.06);
      }
      stampPorchLamp(detailBuckets, ux, plinthH + 2.42, frontWallZ + terraceDepth * 0.48);
      stampElectricMeter(detailBuckets, ux - unitW * 0.4, plinthH + 1.5, frontWallZ + 0.06, 0);
      if (u % 2 === 0) {
        stampFlowerPot(detailBuckets, ux + unitW * 0.34, plinthH, frontWallZ + terraceDepth - 0.28, 0.8);
      }
    }
    // Corner pillars
    for (const sx of [-bodyW * 0.5 + 0.1, bodyW * 0.5 - 0.1]) {
      buckets.addBox('lisplang', 0.2, wallH - 0.08, 0.2, sx, plinthH + (wallH - 0.08) * 0.5, frontWallZ + terraceDepth - 0.14);
    }
    // Side & rear windows
    stampWindow(collector, buckets, parentMat, bodyW * 0.5, plinthH + 1.45, bodyZ, 0.72, 0.85, Math.PI * 0.5);
    stampWindow(collector, buckets, parentMat, -bodyW * 0.5, plinthH + 1.45, bodyZ, 0.72, 0.85, -Math.PI * 0.5);
    stampWindow(collector, buckets, parentMat, 0, plinthH + 1.45, backWallZ, 0.78, 0.85, Math.PI);

    stampJemuran(detailBuckets, bodyW * 0.24, plinthH, frontWallZ + terraceDepth - 0.34, 0);
    stampToren(collector, detailBuckets, parentMat, -bodyW * 0.32, plinthH + wallH + 0.88, backWallZ + 0.65, false);
  }

  // Varied front fence with road-facing gate opening (+Z)
  stampFence(collector, buckets, parentMat, lotW, lotD, config.fence, 0);

  buckets.flush(pool, group, true);
  detailBuckets.flush(pool, detailGroup, false);
  group.add(detailGroup);

  return { group, detailGroup, styleLabel: config.style };
}

// ---------------------------------------------------------------------------
// Build Indonesian Ruko (2–3 Floors, Berderet Menyatu, NO Blank Walls)
// ---------------------------------------------------------------------------
export function buildIndonesianRuko(params: {
  width: number;
  depth: number;
  height?: number;
  config: ResolvedRukoConfig;
  pool: IndoMaterialPool;
  collector: IndoInstanceCollector | null;
  worldX?: number;
  worldY?: number;
  worldZ?: number;
  rotY?: number;
}): BuildIndoResult {
  const { config, pool, collector } = params;
  const lotW = Math.max(3.6, Math.min(48, params.width));
  const lotD = Math.max(4.0, Math.min(28, params.depth));

  const group = new THREE.Group();
  const detailGroup = new THREE.Group();
  const buckets = new GeoBuckets();
  const detailBuckets = new GeoBuckets();

  const parentMat = new THREE.Matrix4().compose(
    new THREE.Vector3(params.worldX ?? 0, params.worldY ?? 0, params.worldZ ?? 0),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), params.rotY ?? 0),
    new THREE.Vector3(1, 1, 1)
  );

  const floors = config.floors;
  const groundH = 3.5;
  const upperH = 3.05;
  const totalH = groundH + (floors - 1) * upperH;
  const parapetH = 0.68;

  const frontMargin = Math.min(0.65, lotD * 0.08);
  const bodyW = Math.max(3.4, lotW - 0.16);
  const bodyD = Math.max(3.4, lotD - frontMargin - 0.12);
  const bodyZ = -lotD * 0.5 + 0.12 + bodyD * 0.5;
  const frontZ = bodyZ + bodyD * 0.5;
  const backZ = bodyZ - bodyD * 0.5;

  // Join bays seamlessly ("berderet menyatu") on wide ruko lots
  const bayCount = Math.max(1, Math.min(5, Math.round(bodyW / 4.2)));
  const bayW = bodyW / bayCount;
  const rng = makeRng(config.seed ^ 0x517cc1b7);

  // Solid base curb & flat roof slab
  buckets.addBox('plinth', bodyW + 0.12, 0.22, bodyD + frontMargin, 0, 0.11, bodyZ + frontMargin * 0.4);
  buckets.addBox('concrete', bodyW + 0.04, 0.22, bodyD + 0.04, 0, totalH, bodyZ);

  // Continuous parapet wall on all 4 sides with concrete coping cap
  const pThick = 0.22;
  buckets.addBox(`wall:${config.wallHex}`, bodyW, parapetH, pThick, 0, totalH + parapetH * 0.5, frontZ - pThick * 0.5);
  buckets.addBox(`wall:${config.wallHex}`, bodyW, parapetH, pThick, 0, totalH + parapetH * 0.5, backZ + pThick * 0.5);
  buckets.addBox(`wall:${config.wallHex}`, pThick, parapetH, bodyD, -bodyW * 0.5 + pThick * 0.5, totalH + parapetH * 0.5, bodyZ);
  buckets.addBox(`wall:${config.wallHex}`, pThick, parapetH, bodyD, bodyW * 0.5 - pThick * 0.5, totalH + parapetH * 0.5, bodyZ);
  buckets.addBox('lisplang', bodyW + 0.12, 0.1, 0.34, 0, totalH + parapetH + 0.04, frontZ - pThick * 0.5);
  buckets.addBox('lisplang', bodyW + 0.12, 0.1, 0.34, 0, totalH + parapetH + 0.04, backZ + pThick * 0.5);

  for (let b = 0; b < bayCount; b++) {
    const bx = -bodyW * 0.5 + (b + 0.5) * bayW;
    // Slight per-bay wall tone variation so row feels like real Indonesian ruko block
    const bayWallHex =
      b === 0
        ? config.wallHex
        : RUKO_WALL_PALETTE[(config.seed + b * 3) % RUKO_WALL_PALETTE.length];
    const bayWallKey = `wall:${bayWallHex}`;
    const bayCanopyHex =
      b === 0
        ? config.canopyHex
        : RUKO_CANOPY_PALETTE[(config.seed + b * 2) % RUKO_CANOPY_PALETTE.length];
    const baySignIdx = (config.signIdx + b) % RUKO_SIGN_TITLES.length;
    const bayMode: 'etalase' | 'rolling' =
      b === 0 ? config.frontMode : rng() < 0.5 ? 'rolling' : 'etalase';

    // Bay main volume
    buckets.addBox(bayWallKey, bayW, totalH - 0.11, bodyD, bx, 0.11 + (totalH - 0.11) * 0.5, bodyZ);

    // Party-wall pilasters on edges separating joined bays
    const pilX = -bodyW * 0.5 + b * bayW;
    buckets.addBox('lisplang', 0.24, totalH + parapetH, 0.18, pilX, (totalH + parapetH) * 0.5, frontZ + 0.06);
    if (b === bayCount - 1) {
      buckets.addBox('lisplang', 0.24, totalH + parapetH, 0.18, bodyW * 0.5, (totalH + parapetH) * 0.5, frontZ + 0.06);
    }

    // Ground floor: etalase kaca OR rolling door
    const openW = Math.max(1.8, bayW - 0.72);
    const openH = 2.62;
    if (bayMode === 'rolling') {
      buckets.addBox('metalDark', openW + 0.18, openH + 0.16, 0.14, bx, 0.22 + openH * 0.5, frontZ + 0.04);
      buckets.addBox('rollingDoor', openW, openH, 0.08, bx, 0.22 + openH * 0.5, frontZ + 0.08);
    } else {
      // Recessed dark shop interior + glass storefront (etalase)
      buckets.addBox('storeInterior', openW, openH, 0.12, bx, 0.22 + openH * 0.5, frontZ + 0.02);
      buckets.addBox('metalDark', openW + 0.18, openH + 0.14, 0.14, bx, 0.22 + openH * 0.5, frontZ + 0.05);
      if (collector) {
        collector.addLocal('windowPane', parentMat, bx, 0.22 + openH * 0.5, frontZ + 0.095, openW - 0.08, openH - 0.1, 0.05, 0);
      } else {
        buckets.addBox('windowGlass', openW - 0.08, openH - 0.1, 0.05, bx, 0.22 + openH * 0.5, frontZ + 0.095);
      }
      // Vertical glass door mullions
      buckets.addBox('metalDark', 0.06, openH, 0.08, bx - openW * 0.16, 0.22 + openH * 0.5, frontZ + 0.12);
      buckets.addBox('metalDark', 0.06, openH, 0.08, bx + openW * 0.16, 0.22 + openH * 0.5, frontZ + 0.12);
    }

    // Sloped awning / kanopi above storefront
    const canopyD = Math.min(1.15, Math.max(0.75, frontMargin + 0.55));
    buckets.addBox(`canopy:${bayCanopyHex}`, bayW - 0.12, 0.08, canopyD, bx, 3.06, frontZ + canopyD * 0.45, 0.26, 0, 0);

    // Indonesian shop signboard (papan nama) mounted above canopy
    const signW = Math.max(1.9, bayW - 0.55);
    buckets.addBox('metalDark', signW + 0.14, 0.72, 0.1, bx, 3.68, frontZ + 0.12);
    buckets.addBox(`sign:${baySignIdx}`, signW, 0.6, 0.06, bx, 3.68, frontZ + 0.18);

    // Upper floors: framed windows, fenced balcony slab, belt molding & outdoor AC unit
    for (let f = 1; f < floors; f++) {
      const fy = groundH + (f - 1) * upperH;
      // Floor belt cornice
      buckets.addBox('lisplang', bayW + 0.04, 0.14, 0.22, bx, fy, frontZ + 0.07);

      // Cantilevered balcony slab + iron railing
      const balW = bayW - 0.5;
      const balD = 0.72;
      buckets.addBox('concrete', balW, 0.14, balD, bx, fy + 0.06, frontZ + balD * 0.5);
      buckets.addBox('metalDark', balW, 0.05, 0.05, bx, fy + 0.98, frontZ + balD - 0.04);
      const railBars = Math.max(3, Math.floor(balW / 0.28));
      for (let i = 0; i <= railBars; i++) {
        const rx = bx - balW * 0.48 + (i / railBars) * (balW * 0.96);
        if (collector) {
          collector.addLocal('fenceIronBar', parentMat, rx, fy + 0.52, frontZ + balD - 0.04, 0.032, 0.9, 0.032, 0);
        } else {
          buckets.addBox('metalDark', 0.032, 0.9, 0.032, rx, fy + 0.52, frontZ + balD - 0.04);
        }
      }

      // Balcony door & framed side window (never blank!)
      if (bayW >= 3.8) {
        stampWindow(collector, buckets, parentMat, bx - bayW * 0.22, fy + 1.48, frontZ, 0.92, 1.32, 0);
        stampWindow(collector, buckets, parentMat, bx + bayW * 0.22, fy + 1.48, frontZ, 0.92, 1.32, 0);
      } else {
        stampWindow(collector, buckets, parentMat, bx, fy + 1.48, frontZ, 1.15, 1.32, 0);
      }

      // Wall-mounted AC outdoor unit per bay
      stampAcUnit(
        collector,
        detailBuckets,
        parentMat,
        bx + bayW * 0.34,
        fy + 2.38,
        frontZ,
        0
      );
    }

    // Rear wall details (service door + upper windows so rear is never blank)
    stampDoor(buckets, bx, 0.22, backZ, 0.86, 2.02, Math.PI);
    for (let f = 1; f < floors; f++) {
      const fy = groundH + (f - 1) * upperH;
      stampWindow(collector, buckets, parentMat, bx, fy + 1.48, backZ, 0.96, 1.04, Math.PI);
      // Small louvered ventilation grille
      detailBuckets.addBox('vent', 0.56, 0.22, 0.08, bx + bayW * 0.28, fy + 2.42, backZ - 0.04);
    }
  }

  // Side walls (left & right): windows, louvered vents & vertical PVC drainpipes (NO blank walls!)
  for (const side of [-1, 1]) {
    const sx = side * (bodyW * 0.5);
    const ry = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    for (let f = 0; f < floors; f++) {
      const fy = f === 0 ? 0.22 : groundH + (f - 1) * upperH;
      // Floor molding wrap
      if (f > 0) {
        buckets.addBox('lisplang', 0.14, 0.14, bodyD + 0.1, sx, fy, bodyZ);
      }
      // Side windows on upper floors (and high clerestory on ground floor)
      if (f >= 1) {
        stampWindow(collector, buckets, parentMat, sx, fy + 1.48, bodyZ + bodyD * 0.18, 0.84, 0.98, ry);
        if (bodyD >= 6.5) {
          stampWindow(collector, buckets, parentMat, sx, fy + 1.48, bodyZ - bodyD * 0.18, 0.84, 0.98, ry);
        }
      } else {
        detailBuckets.addBox('vent', 0.08, 0.3, 0.9, sx + side * 0.04, 2.65, bodyZ);
      }
    }
    // Vertical PVC drainpipe running from roof parapet to ground
    detailBuckets.addCylinder(
      'pipePvc',
      0.065,
      0.065,
      totalH + parapetH * 0.4,
      6,
      sx + side * 0.08,
      (totalH + parapetH * 0.4) * 0.5,
      backZ + 0.42
    );
  }

  // Rooftop water tank(s) (toren) inside parapet
  stampToren(collector, detailBuckets, parentMat, -bodyW * 0.28, totalH + 0.11, backZ + 0.95, true);
  if (bayCount >= 2) {
    stampToren(collector, detailBuckets, parentMat, bodyW * 0.28, totalH + 0.11, backZ + 0.95, false);
  }

  buckets.flush(pool, group, true);
  detailBuckets.flush(pool, detailGroup, false);
  group.add(detailGroup);

  return { group, detailGroup, styleLabel: config.style };
}

// ---------------------------------------------------------------------------
// Standalone Preview Builder (reuses exact same geometry for menu 3D preview)
// ---------------------------------------------------------------------------
export function buildBuildingPreviewMesh(
  kind: 'house' | 'rumah_pemain' | 'ruko',
  style: string | undefined,
  colorHex: string | undefined,
  pool: IndoMaterialPool
): THREE.Group {
  const root = new THREE.Group();
  const collector = new IndoInstanceCollector();
  const fakeBuilding: Pick<MapBuilding, 'id' | 'height'> = {
    id: `preview_${kind}_${style ?? 'default'}`,
    height: style?.startsWith('ruko_3') ? 10 : style === 'dua_lantai_balkon' ? 7 : 4,
  };
  const ov: BuildingOverride = {
    buildingId: fakeBuilding.id,
    label: '',
    kind,
    ...(style ? { style } : {}),
    ...(colorHex ? { color: colorHex } : {}),
  };

  if (kind === 'ruko') {
    const cfg = pickRukoConfig(fakeBuilding, ov);
    const res = buildIndonesianRuko({
      width: 8.4,
      depth: 7.2,
      height: cfg.floors * 3.1 + 0.6,
      config: cfg,
      pool,
      collector,
    });
    root.add(res.group);
  } else {
    const cfg = pickHouseConfig(fakeBuilding, ov, { isPlayerHome: kind === 'rumah_pemain' });
    const w = cfg.style === 'kontrakan_berderet' ? 9.6 : 7.0;
    const d = 6.2;
    const res = buildIndonesianHouse({
      width: w,
      depth: d,
      height: cfg.style === 'dua_lantai_balkon' ? 6.8 : 4.0,
      config: cfg,
      pool,
      collector,
    });
    root.add(res.group);
  }
  collector.flushToGroup(root, pool);

  // Add subtle ground pad so preview reads nicely floating in modal
  const padGeo = new THREE.CylinderGeometry(7.2, 7.5, 0.2, 24);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x3b483b, roughness: 0.95 });
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.y = -0.1;
  pad.receiveShadow = true;
  root.add(pad);

  return root;
}

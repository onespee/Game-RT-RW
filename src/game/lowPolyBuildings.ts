import * as THREE from 'three';
import type { InstancedBuildingMeta } from './asiaAssets';
import { hashString, HOUSE_ROOF_PALETTE } from './indoBuildings';
import type { BuildingKind } from './types';

export type LowPolyVariantId =
  | 'house_cream'
  | 'house_white'
  | 'house_sage'
  | 'house_sky'
  | 'ruko_blue'
  | 'ruko_warm';

interface FacadeStyleSpec {
  id: LowPolyVariantId;
  category: 'house' | 'ruko';
  wallBase: string;
  wallShade: string;
  plinth: string;
  trim: string;
  door: string;
  awning?: string;
  awningStripe?: string;
  signBg?: string;
  signFg?: string;
  windowGlass: string;
  windowGlow: string;
  floors: 1 | 2;
}

const FACADE_SPECS: FacadeStyleSpec[] = [
  {
    id: 'house_cream',
    category: 'house',
    wallBase: '#f1e7d2',
    wallShade: '#dfd2b8',
    plinth: '#8b8378',
    trim: '#6b4730',
    door: '#7c4d2e',
    awning: '#a6462c',
    awningStripe: '#873620',
    windowGlass: '#3b4f5e',
    windowGlow: '#ffcf7a',
    floors: 1,
  },
  {
    id: 'house_white',
    category: 'house',
    wallBase: '#eaeef2',
    wallShade: '#cfd6de',
    plinth: '#5c6670',
    trim: '#3c4550',
    door: '#5a4334',
    awning: '#475569',
    awningStripe: '#334155',
    windowGlass: '#334b60',
    windowGlow: '#ffd894',
    floors: 1,
  },
  {
    id: 'house_sage',
    category: 'house',
    wallBase: '#ccd8c4',
    wallShade: '#b2c1a9',
    plinth: '#6f7368',
    trim: '#5f4531',
    door: '#6e452a',
    awning: '#8c3c29',
    awningStripe: '#6e2e1f',
    windowGlass: '#364d52',
    windowGlow: '#ffcb74',
    floors: 1,
  },
  {
    id: 'house_sky',
    category: 'house',
    wallBase: '#c8dce6',
    wallShade: '#adc6d3',
    plinth: '#667580',
    trim: '#42525e',
    door: '#7a4f31',
    awning: '#3f4650',
    awningStripe: '#2d333b',
    windowGlass: '#2e475c',
    windowGlow: '#ffd588',
    floors: 1,
  },
  {
    id: 'ruko_blue',
    category: 'ruko',
    wallBase: '#e4eaf0',
    wallShade: '#cbd4de',
    plinth: '#64748b',
    trim: '#1d4ed8',
    door: '#94a3b8',
    awning: '#1e40af',
    awningStripe: '#f8fafc',
    signBg: '#1d4ed8',
    signFg: '#fef08a',
    windowGlass: '#2f4558',
    windowGlow: '#ffe09c',
    floors: 2,
  },
  {
    id: 'ruko_warm',
    category: 'ruko',
    wallBase: '#eee2ce',
    wallShade: '#d8c8ae',
    plinth: '#78716c',
    trim: '#b91c1c',
    door: '#a8a29e',
    awning: '#b91c1c',
    awningStripe: '#fef3c7',
    signBg: '#9a3412',
    signFg: '#fde68a',
    windowGlass: '#3d4c59',
    windowGlow: '#ffd485',
    floors: 2,
  },
];

const HOUSE_VARIANT_IDS: LowPolyVariantId[] = [
  'house_cream',
  'house_white',
  'house_sage',
  'house_sky',
];
const RUKO_VARIANT_IDS: LowPolyVariantId[] = ['ruko_blue', 'ruko_warm'];

const RUKO_ROOF_COLORS = ['#64748b', '#57534e', '#4b5563', '#71717a'];

function makeAtlasCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function drawPlasterNoise(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  alpha: number
) {
  let s = seed >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const step = Math.max(4, Math.floor(w / 32));
  for (let py = y; py < y + h; py += step) {
    for (let px = x; px < x + w; px += step) {
      const v = rand();
      ctx.fillStyle = v > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      ctx.fillRect(px, py, step, step);
    }
  }
}

function drawBakedAo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  // Under-eave top shadow
  const topGrad = ctx.createLinearGradient(0, y, 0, y + h * 0.22);
  topGrad.addColorStop(0, 'rgba(18, 16, 14, 0.34)');
  topGrad.addColorStop(1, 'rgba(18, 16, 14, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(x, y, w, h * 0.22);

  // Ground-contact bottom AO
  const botGrad = ctx.createLinearGradient(0, y + h * 0.78, 0, y + h);
  botGrad.addColorStop(0, 'rgba(18, 16, 14, 0)');
  botGrad.addColorStop(1, 'rgba(18, 16, 14, 0.32)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(x, y + h * 0.78, w, h * 0.22);
}

function drawWindowPair(
  ctx: CanvasRenderingContext2D,
  emCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  frameColor: string,
  glassColor: string,
  glowColor: string,
  lit: boolean
) {
  const pad = Math.max(2, Math.floor(Math.min(w, h) * 0.08));
  ctx.fillStyle = frameColor;
  ctx.fillRect(x - pad, y - pad, w + pad * 2, h + pad * 2);

  const gx = x;
  const gy = y;
  ctx.fillStyle = glassColor;
  ctx.fillRect(gx, gy, w, h);

  // Subtle vertical mullion & glass reflection
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(gx + w * 0.08, gy + h * 0.08, w * 0.28, h * 0.65);

  ctx.fillStyle = frameColor;
  const mullionW = Math.max(2, Math.floor(w * 0.08));
  ctx.fillRect(gx + (w - mullionW) * 0.5, gy, mullionW, h);
  ctx.fillRect(gx, gy + h * 0.62, w, Math.max(2, Math.floor(h * 0.06)));

  // Sill shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(x - pad, y + h + pad, w + pad * 2, Math.max(2, pad));

  if (lit) {
    emCtx.fillStyle = glowColor;
    emCtx.fillRect(gx + 1, gy + 1, Math.max(1, (w - mullionW) * 0.5 - 1), h - 2);
    emCtx.fillRect(
      gx + (w + mullionW) * 0.5,
      gy + 1,
      Math.max(1, (w - mullionW) * 0.5 - 1),
      h - 2
    );
  }
}

function buildFacadeTextures(
  spec: FacadeStyleSpec,
  lowMem: boolean,
  maxAniso: number
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const half = lowMem ? 128 : 256;
  const W = half * 2;
  const H = half;

  const [albedoCanvas, ctx] = makeAtlasCanvas(W, H);
  const [emCanvas, emCtx] = makeAtlasCanvas(W, H);
  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, W, H);

  // Fill base plaster for front half (left) and side half (right)
  ctx.fillStyle = spec.wallBase;
  ctx.fillRect(0, 0, half, H);
  ctx.fillStyle = spec.wallShade;
  ctx.fillRect(half, 0, half, H);

  const seed = hashString(spec.id);
  drawPlasterNoise(ctx, 0, 0, half, H, seed, 0.032);
  drawPlasterNoise(ctx, half, 0, half, H, seed ^ 0x9e3779b9, 0.036);

  // Lower plinth (batu alam / keramik gelap) on both halves
  const plinthH = Math.round(H * 0.14);
  ctx.fillStyle = spec.plinth;
  ctx.fillRect(0, H - plinthH, W, plinthH);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let py = H - plinthH; py < H; py += Math.max(4, Math.round(plinthH * 0.34))) {
    ctx.fillRect(0, py, W, 1);
  }

  if (spec.category === 'house') {
    // FRONT FACADE (left half: 0..half)
    const doorW = Math.round(half * 0.22);
    const doorH = Math.round(H * 0.50);
    const doorX = Math.round(half * 0.20);
    const doorY = H - plinthH * 0.45 - doorH;

    // Concrete door trim + panel door
    ctx.fillStyle = spec.trim;
    ctx.fillRect(doorX - 4, doorY - 4, doorW + 8, doorH + 4);
    ctx.fillStyle = spec.door;
    ctx.fillRect(doorX, doorY, doorW, doorH);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(doorX + doorW * 0.16, doorY + doorH * 0.10, doorW * 0.68, doorH * 0.34);
    ctx.fillRect(doorX + doorW * 0.16, doorY + doorH * 0.54, doorW * 0.68, doorH * 0.36);

    // Transom/boven vent above door (soft warm glow at night)
    const ventY = doorY - Math.round(H * 0.12);
    const ventH = Math.round(H * 0.07);
    ctx.fillStyle = spec.trim;
    ctx.fillRect(doorX, ventY, doorW, ventH);
    ctx.fillStyle = spec.windowGlass;
    ctx.fillRect(doorX + 2, ventY + 2, doorW - 4, ventH - 4);
    emCtx.fillStyle = spec.windowGlow;
    emCtx.fillRect(doorX + 2, ventY + 2, doorW - 4, ventH - 4);

    // Main front window pair
    const winW = Math.round(half * 0.30);
    const winH = Math.round(H * 0.30);
    const winX = Math.round(half * 0.56);
    const winY = Math.round(H * 0.34);
    drawWindowPair(
      ctx,
      emCtx,
      winX,
      winY,
      winW,
      winH,
      spec.trim,
      spec.windowGlass,
      spec.windowGlow,
      true
    );

    // Compact terrace awning band above front door & window
    if (spec.awning) {
      const awnY = Math.round(H * 0.18);
      const awnH = Math.round(H * 0.085);
      ctx.fillStyle = spec.awning;
      ctx.fillRect(half * 0.06, awnY, half * 0.88, awnH);
      ctx.fillStyle = spec.awningStripe || 'rgba(0,0,0,0.22)';
      const stripes = 8;
      const sw = (half * 0.88) / stripes;
      for (let i = 0; i < stripes; i += 2) {
        ctx.fillRect(half * 0.06 + i * sw, awnY, sw * 0.5, awnH);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(half * 0.06, awnY + awnH, half * 0.88, Math.max(3, Math.round(H * 0.025)));
    }

    // SIDE WALL (right half: half..W) — two subtle high ventilation windows (one softly lit)
    const sideWinW = Math.round(half * 0.18);
    const sideWinH = Math.round(H * 0.14);
    drawWindowPair(
      ctx,
      emCtx,
      half + Math.round(half * 0.22),
      Math.round(H * 0.30),
      sideWinW,
      sideWinH,
      spec.trim,
      spec.windowGlass,
      spec.windowGlow,
      false
    );
    drawWindowPair(
      ctx,
      emCtx,
      half + Math.round(half * 0.62),
      Math.round(H * 0.30),
      sideWinW,
      sideWinH,
      spec.trim,
      spec.windowGlass,
      spec.windowGlow,
      true
    );
  } else {
    // RUKO / TOKO FACADE (2 stories: upper windows + signband + lower rolling door / etalase)
    // Upper floor divider slab
    const midY = Math.round(H * 0.48);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, midY - 3, half, 6);

    // Upper floor twin windows (front)
    const uWinW = Math.round(half * 0.26);
    const uWinH = Math.round(H * 0.24);
    drawWindowPair(
      ctx,
      emCtx,
      Math.round(half * 0.14),
      Math.round(H * 0.14),
      uWinW,
      uWinH,
      '#334155',
      spec.windowGlass,
      spec.windowGlow,
      true
    );
    drawWindowPair(
      ctx,
      emCtx,
      Math.round(half * 0.60),
      Math.round(H * 0.14),
      uWinW,
      uWinH,
      '#334155',
      spec.windowGlass,
      spec.windowGlow,
      false
    );

    // Colorful shop fascia signband
    const signY = Math.round(H * 0.44);
    const signH = Math.round(H * 0.10);
    ctx.fillStyle = spec.signBg || spec.trim;
    ctx.fillRect(Math.round(half * 0.04), signY, Math.round(half * 0.92), signH);
    ctx.fillStyle = spec.signFg || '#fef08a';
    ctx.fillRect(
      Math.round(half * 0.18),
      signY + Math.round(signH * 0.36),
      Math.round(half * 0.64),
      Math.max(2, Math.round(signH * 0.26))
    );
    // Subtle sign glow at night
    emCtx.fillStyle = 'rgba(255, 224, 150, 0.45)';
    emCtx.fillRect(
      Math.round(half * 0.06),
      signY + 2,
      Math.round(half * 0.88),
      Math.max(2, signH - 4)
    );

    // Striped canopy under signband
    if (spec.awning) {
      const cY = signY + signH;
      const cH = Math.round(H * 0.06);
      ctx.fillStyle = spec.awning;
      ctx.fillRect(0, cY, half, cH);
      ctx.fillStyle = spec.awningStripe || '#f8fafc';
      const n = 10;
      const sw = half / n;
      for (let i = 0; i < n; i += 2) {
        ctx.fillRect(i * sw, cY, sw * 0.55, cH);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(0, cY + cH, half, Math.max(3, Math.round(H * 0.02)));
    }

    // Ground floor rolling door & glass storefront
    const bayY = Math.round(H * 0.62);
    const bayH = H - bayY - Math.round(plinthH * 0.25);
    const bayX = Math.round(half * 0.09);
    const bayW = Math.round(half * 0.52);

    ctx.fillStyle = spec.door;
    ctx.fillRect(bayX, bayY, bayW, bayH);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    const slats = 9;
    for (let i = 0; i < slats; i++) {
      const sy = bayY + (i / slats) * bayH;
      ctx.fillRect(bayX, sy, bayW, Math.max(1, Math.round(bayH * 0.035)));
    }
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(2, Math.round(half * 0.015));
    ctx.strokeRect(bayX, bayY, bayW, bayH);

    // Side etalase glass door (lit softly inside)
    const glX = Math.round(half * 0.66);
    const glW = Math.round(half * 0.25);
    drawWindowPair(
      ctx,
      emCtx,
      glX,
      bayY + 2,
      glW,
      bayH - 4,
      '#334155',
      spec.windowGlass,
      spec.windowGlow,
      true
    );

    // Concrete corner pilasters
    ctx.fillStyle = spec.wallShade;
    ctx.fillRect(0, 0, Math.round(half * 0.05), H);
    ctx.fillRect(Math.round(half * 0.95), 0, Math.round(half * 0.05), H);

    // SIDE WALL (right half): clean multi-floor stucco + subtle expansion bands
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(half, midY - 2, half, 4);
    drawWindowPair(
      ctx,
      emCtx,
      half + Math.round(half * 0.36),
      Math.round(H * 0.19),
      Math.round(half * 0.24),
      Math.round(H * 0.14),
      '#475569',
      spec.windowGlass,
      spec.windowGlow,
      false
    );
  }

  // Soft baked vertical AO on both halves + corner darkening
  drawBakedAo(ctx, 0, 0, half, H);
  drawBakedAo(ctx, half, 0, half, H);

  const cornerW = Math.round(half * 0.06);
  const cLeft = ctx.createLinearGradient(0, 0, cornerW, 0);
  cLeft.addColorStop(0, 'rgba(0,0,0,0.16)');
  cLeft.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = cLeft;
  ctx.fillRect(0, 0, cornerW, H);
  ctx.fillRect(half, 0, cornerW, H);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAniso;
  map.userData.__sharedCache = true;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.ClampToEdgeWrapping;
  emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  emissiveMap.anisotropy = Math.min(2, maxAniso);
  emissiveMap.userData.__sharedCache = true;

  return { map, emissiveMap };
}

function buildRoofTileTexture(lowMem: boolean, maxAniso: number): THREE.CanvasTexture {
  const size = lowMem ? 128 : 256;
  const [c, ctx] = makeAtlasCanvas(size, size);
  ctx.fillStyle = '#d4d4d4';
  ctx.fillRect(0, 0, size, size);

  const rows = 10;
  const cols = 10;
  const rw = size / cols;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const shade = r % 2 === 0 ? 226 : 210;
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, r * rh, size, rh);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, (r + 1) * rh - 2, size, 2);
    const offset = r % 2 === 0 ? 0 : rw * 0.5;
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    for (let k = -1; k <= cols; k++) {
      ctx.fillRect(k * rw + offset, r * rh, 1.5, rh);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAniso;
  tex.userData.__sharedCache = true;
  return tex;
}

/**
 * Unit BoxGeometry centered on X/Z with base at Y = 0 and top at Y = 1.
 * Maps +Z / -Z faces to the left half of the facade atlas (U: 0..0.5)
 * and ±X side walls to the right half (U: 0.5..1.0) so a single material
 * renders authentic front/side facades in ONE draw call per variant.
 */
function buildFacadeBoxGeometry(): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);

  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const u = uv.getX(i);
    const v = uv.getY(i);
    if (Math.abs(ny) > 0.5) {
      // Top/bottom faces use neutral wall corner
      uv.setXY(i, 0.52 + u * 0.06, 0.86 + v * 0.06);
    } else if (Math.abs(nx) > 0.5) {
      // Side walls (±X) -> right half of atlas (0.5..1.0)
      uv.setXY(i, 0.5 + u * 0.5, v);
    } else {
      // Front/back walls (±Z) -> left half of atlas (0..0.5)
      uv.setXY(i, u * 0.5, v);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Unit 4-sided hip/limasan roof seated at Y = 0, rising to Y = 1 with slight overhang.
 * Scaled by (w * 1.12, roofH, d * 1.12) per instance.
 */
function buildHipRoofGeometry(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
  geo.rotateY(Math.PI / 4);
  geo.translate(0, 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

function buildFlatParapetRoofGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(1.06, 1, 1.06);
  geo.translate(0, 0.5, 0);
  return geo;
}

export class LowPolyBuildingPool {
  public readonly facadeBoxGeo: THREE.BoxGeometry;
  public readonly hipRoofGeo: THREE.BufferGeometry;
  public readonly flatRoofGeo: THREE.BufferGeometry;
  public readonly roofTileTex: THREE.CanvasTexture;
  public readonly houseRoofMat: THREE.MeshStandardMaterial;
  public readonly rukoRoofMat: THREE.MeshStandardMaterial;
  public readonly variantMats = new Map<LowPolyVariantId, THREE.MeshStandardMaterial>();
  public readonly windowEmissiveMats: THREE.MeshStandardMaterial[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];

  constructor(opts: { lowMem: boolean; maxAniso: number }) {
    this.facadeBoxGeo = buildFacadeBoxGeometry();
    this.facadeBoxGeo.userData.__sharedCache = true;
    this.hipRoofGeo = buildHipRoofGeometry();
    this.hipRoofGeo.userData.__sharedCache = true;
    this.flatRoofGeo = buildFlatParapetRoofGeometry();
    this.flatRoofGeo.userData.__sharedCache = true;

    this.roofTileTex = buildRoofTileTexture(opts.lowMem, opts.maxAniso);
    this.ownedTextures.push(this.roofTileTex);

    this.houseRoofMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.roofTileTex,
      roughness: 0.88,
      metalness: 0.02,
    });
    this.houseRoofMat.userData.__sharedCache = true;
    this.houseRoofMat.userData.isSharedIndoMat = true;

    this.rukoRoofMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.04,
    });
    this.rukoRoofMat.userData.__sharedCache = true;
    this.rukoRoofMat.userData.isSharedIndoMat = true;

    for (const spec of FACADE_SPECS) {
      const { map, emissiveMap } = buildFacadeTextures(spec, opts.lowMem, opts.maxAniso);
      this.ownedTextures.push(map, emissiveMap);
      const mat = new THREE.MeshStandardMaterial({
        map,
        emissiveMap,
        emissive: new THREE.Color(spec.windowGlow),
        emissiveIntensity: 0.08,
        roughness: 0.86,
        metalness: 0.02,
      });
      mat.userData.__sharedCache = true;
      mat.userData.isSharedIndoMat = true;
      this.variantMats.set(spec.id, mat);
      this.windowEmissiveMats.push(mat);
    }
  }

  public dispose() {
    this.facadeBoxGeo.dispose();
    this.hipRoofGeo.dispose();
    this.flatRoofGeo.dispose();
    this.houseRoofMat.dispose();
    this.rukoRoofMat.dispose();
    for (const mat of this.variantMats.values()) {
      mat.dispose();
    }
    this.variantMats.clear();
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    this.ownedTextures.length = 0;
  }
}

export interface LowPolyBuildingEntry {
  id: string;
  label: string;
  kind: BuildingKind;
  x: number;
  y: number;
  z: number;
  rotY: number;
  w: number;
  d: number;
  h: number;
  category: 'house' | 'ruko';
  seed: number;
}

/**
 * Collects uncustomized background map buildings and emits them as a tiny set of
 * GPU InstancedMeshes (≤ 8 draw calls total) that stay fully pickable, editable,
 * transformable, and replaceable by full 3D user-built overrides.
 */
export class LowPolyBuildingCollector {
  private readonly variants = new Map<LowPolyVariantId, LowPolyBuildingEntry[]>();

  public add(entry: LowPolyBuildingEntry) {
    const listIds = entry.category === 'ruko' ? RUKO_VARIANT_IDS : HOUSE_VARIANT_IDS;
    const vid = listIds[entry.seed % listIds.length];
    let arr = this.variants.get(vid);
    if (!arr) {
      arr = [];
      this.variants.set(vid, arr);
    }
    arr.push(entry);
  }

  public flushToGroup(
    target: THREE.Group,
    pool: LowPolyBuildingPool,
    castShadow: boolean
  ): THREE.InstancedMesh[] {
    const emitted: THREE.InstancedMesh[] = [];
    const dummy = new THREE.Object3D();
    const colorTmp = new THREE.Color();

    const houseRoofEntries: LowPolyBuildingEntry[] = [];
    const rukoRoofEntries: LowPolyBuildingEntry[] = [];

    for (const [vid, entries] of this.variants.entries()) {
      if (entries.length === 0) continue;
      const mat = pool.variantMats.get(vid);
      if (!mat) continue;

      const mesh = new THREE.InstancedMesh(pool.facadeBoxGeo, mat, entries.length);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.frustumCulled = true;
      mesh.matrixAutoUpdate = false;

      const meta: InstancedBuildingMeta[] = new Array(entries.length);
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        dummy.position.set(e.x, e.y, e.z);
        dummy.rotation.set(0, e.rotY, 0);
        dummy.scale.set(e.w, e.h, e.d);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        meta[i] = {
          id: e.id,
          label: e.label,
          kind: e.kind,
          x: e.x,
          z: e.z,
          radius: Math.max(2.4, Math.hypot(e.w, e.d) * 0.55),
        };
        if (e.category === 'ruko') {
          rukoRoofEntries.push(e);
        } else {
          houseRoofEntries.push(e);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.userData.__instancedMeta = meta;
      target.add(mesh);
      emitted.push(mesh);
    }

    if (houseRoofEntries.length > 0) {
      const roofMesh = new THREE.InstancedMesh(
        pool.hipRoofGeo,
        pool.houseRoofMat,
        houseRoofEntries.length
      );
      roofMesh.castShadow = castShadow;
      roofMesh.receiveShadow = true;
      roofMesh.frustumCulled = true;
      roofMesh.matrixAutoUpdate = false;

      const meta: InstancedBuildingMeta[] = new Array(houseRoofEntries.length);
      for (let i = 0; i < houseRoofEntries.length; i++) {
        const e = houseRoofEntries[i];
        const roofH = Math.min(2.6, Math.max(1.2, Math.min(e.w, e.d) * 0.24));
        dummy.position.set(e.x, e.y + e.h - 0.04, e.z);
        dummy.rotation.set(0, e.rotY, 0);
        dummy.scale.set(e.w * 1.12, roofH, e.d * 1.12);
        dummy.updateMatrix();
        roofMesh.setMatrixAt(i, dummy.matrix);
        colorTmp.set(HOUSE_ROOF_PALETTE[(e.seed >>> 3) % HOUSE_ROOF_PALETTE.length]);
        roofMesh.setColorAt(i, colorTmp);
        meta[i] = {
          id: e.id,
          label: e.label,
          kind: e.kind,
          x: e.x,
          z: e.z,
          radius: Math.max(2.4, Math.hypot(e.w, e.d) * 0.55),
        };
      }
      roofMesh.instanceMatrix.needsUpdate = true;
      if (roofMesh.instanceColor) roofMesh.instanceColor.needsUpdate = true;
      roofMesh.computeBoundingSphere();
      roofMesh.userData.__instancedMeta = meta;
      target.add(roofMesh);
      emitted.push(roofMesh);
    }

    if (rukoRoofEntries.length > 0) {
      const capMesh = new THREE.InstancedMesh(
        pool.flatRoofGeo,
        pool.rukoRoofMat,
        rukoRoofEntries.length
      );
      capMesh.castShadow = castShadow;
      capMesh.receiveShadow = true;
      capMesh.frustumCulled = true;
      capMesh.matrixAutoUpdate = false;

      const meta: InstancedBuildingMeta[] = new Array(rukoRoofEntries.length);
      for (let i = 0; i < rukoRoofEntries.length; i++) {
        const e = rukoRoofEntries[i];
        dummy.position.set(e.x, e.y + e.h - 0.03, e.z);
        dummy.rotation.set(0, e.rotY, 0);
        dummy.scale.set(e.w, 0.38, e.d);
        dummy.updateMatrix();
        capMesh.setMatrixAt(i, dummy.matrix);
        colorTmp.set(RUKO_ROOF_COLORS[(e.seed >>> 4) % RUKO_ROOF_COLORS.length]);
        capMesh.setColorAt(i, colorTmp);
        meta[i] = {
          id: e.id,
          label: e.label,
          kind: e.kind,
          x: e.x,
          z: e.z,
          radius: Math.max(2.4, Math.hypot(e.w, e.d) * 0.55),
        };
      }
      capMesh.instanceMatrix.needsUpdate = true;
      if (capMesh.instanceColor) capMesh.instanceColor.needsUpdate = true;
      capMesh.computeBoundingSphere();
      capMesh.userData.__instancedMeta = meta;
      target.add(capMesh);
      emitted.push(capMesh);
    }

    return emitted;
  }
}

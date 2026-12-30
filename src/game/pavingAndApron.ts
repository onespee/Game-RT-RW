import * as THREE from 'three';
import type { MapRoad } from './types';

/** 5 hexagons across = 1.0 m -> ~20 cm per paving block. */
export const HEX_TILE_SIZE_M = 1.0;

export interface HexPavingResources {
  material: THREE.MeshStandardMaterial;
  albedoTex: THREE.CanvasTexture;
  normalTex: THREE.CanvasTexture;
  dispose: () => void;
}

export interface GangMouth {
  roadId: string;
  x: number;
  z: number;
  roadDirX: number;
  roadDirZ: number;
  /** Unit normal of the main road pointing toward the gang side */
  sideDirX: number;
  sideDirZ: number;
  /** +1 or -1 matching `(dz/len, -dx/len)` convention used by KampungEngine */
  sideSign: 1 | -1;
  gangDirX: number;
  gangDirZ: number;
  gangWidth: number;
  /** Half width of gang + 0.3m clearance per side */
  cutHalfWidth: number;
  /** Effective half width projected along the main road tangent (accounts for oblique angle) */
  cutHalfAlongRoad: number;
  roadHalfWidth: number;
  asphaltTopY: number;
  gangTopY: number;
}

export interface GapuraFootprint {
  x: number;
  z: number;
  /** Unit direction along the gapura's pillar-to-pillar span */
  spanDirX: number;
  spanDirZ: number;
  /** Half-width covering the gapura's outer pillars plus small clearance */
  halfWidth: number;
}

export interface RoadSegRef {
  roadId: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  ux: number;
  uz: number;
  /** Right-hand normal matching KampungEngine `(dz/len, -dx/len)` */
  nx: number;
  nz: number;
  len: number;
  width: number;
  topY: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawHexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    // Pointy-top hexagon: vertices at 30°, 90°, 150°, 210°, 270°, 330°
    const ang = (Math.PI / 3) * i - Math.PI / 6;
    const vx = cx + Math.cos(ang) * r;
    const vy = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
}

/**
 * Generates a single shared 512px seamless hexagon paving material with albedo + normal map
 * (anisotropy 8, ~20cm per block, varied grays, occasional reddish terracotta blocks, grout & subtle moss).
 */
export function createHexPavingMaterial(
  maxAnisotropy: number,
  options?: { lowMem?: boolean }
): HexPavingResources {
  const size = options?.lowMem ? 256 : 512;
  const cols = 5;
  const rows = 6; // Even row count guarantees horizontal stagger wraps seamlessly vertically!
  const dx = size / cols;
  const dy = size / rows;
  const hexR = Math.min(dx / Math.sqrt(3), dy / 1.5);
  const blockR = hexR * 0.935; // Leaves crisp ~6.5% recessed grout joint ("nat")

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hCtx = heightCanvas.getContext('2d')!;

  // Base grout ("nat") fill
  aCtx.fillStyle = '#47494c';
  aCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#2a2a2a';
  hCtx.fillRect(0, 0, size, size);

  const grayPalette = ['#7d8287', '#868b91', '#72777c', '#90959a', '#787d82', '#6c7075'];
  const redPalette = ['#9a6f66', '#a4786e', '#8e665d', '#a98076'];

  // Deterministic tile-periodic cell attributes keyed by (col mod cols, row mod rows)
  const cellAttrs = new Map<
    string,
    { baseHex: string; toneShift: number; hasMoss: boolean; mossSeed: number }
  >();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const rng = mulberry32(4100 + r * 131 + c * 977);
      const isRed = rng() < 0.23;
      const pal = isRed ? redPalette : grayPalette;
      const baseHex = pal[Math.floor(rng() * pal.length)];
      cellAttrs.set(`${c}_${r}`, {
        baseHex,
        toneShift: (rng() - 0.5) * 14,
        hasMoss: rng() < 0.28,
        mossSeed: Math.floor(rng() * 10000),
      });
    }
  }

  const drawTileHex = (cx: number, cy: number, colIdx: number, rowIdx: number) => {
    const wc = ((colIdx % cols) + cols) % cols;
    const wr = ((rowIdx % rows) + rows) % rows;
    const attr = cellAttrs.get(`${wc}_${wr}`)!;
    const rng = mulberry32(attr.mossSeed + 51);

    // Subtle beveled outer rim in heightmap for realistic normal catching
    hCtx.save();
    drawHexPath(hCtx, cx, cy, blockR * 1.01);
    hCtx.fillStyle = '#8b8b8b';
    hCtx.fill();
    drawHexPath(hCtx, cx, cy, blockR * 0.89);
    hCtx.fillStyle = '#eaeaea';
    hCtx.fill();
    hCtx.restore();

    // Albedo hexagon body
    aCtx.save();
    drawHexPath(aCtx, cx, cy, blockR);
    aCtx.fillStyle = attr.baseHex;
    aCtx.fill();
    aCtx.clip();

    // Subtle top-left bevel highlight & bottom-right bevel shade
    const grad = aCtx.createLinearGradient(cx - blockR, cy - blockR, cx + blockR, cy + blockR);
    grad.addColorStop(0, 'rgba(255,255,255,0.12)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.0)');
    grad.addColorStop(1, 'rgba(20,22,26,0.18)');
    aCtx.fillStyle = grad;
    aCtx.fillRect(cx - blockR - 2, cy - blockR - 2, blockR * 2 + 4, blockR * 2 + 4);

    // Fine concrete mineral grain & speckles
    for (let s = 0; s < 38; s++) {
      const sx = cx + (rng() - 0.5) * blockR * 1.8;
      const sy = cy + (rng() - 0.5) * blockR * 1.8;
      const sr = 1 + rng() * 2.4;
      aCtx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(28,30,34,0.12)';
      aCtx.fillRect(sx, sy, sr, sr);
    }

    // Subtle moss tucked near outer edge of selected blocks
    if (attr.hasMoss) {
      const mossAng = rng() * Math.PI * 2;
      const mossCount = 4 + Math.floor(rng() * 5);
      for (let m = 0; m < mossCount; m++) {
        const a = mossAng + (rng() - 0.5) * 1.1;
        const d = blockR * (0.72 + rng() * 0.24);
        aCtx.fillStyle = rng() > 0.45 ? 'rgba(79, 104, 58, 0.44)' : 'rgba(98, 122, 68, 0.34)';
        aCtx.beginPath();
        aCtx.ellipse(
          cx + Math.cos(a) * d,
          cy + Math.sin(a) * d,
          4 + rng() * 7,
          2.5 + rng() * 4.5,
          rng() * Math.PI,
          0,
          Math.PI * 2
        );
        aCtx.fill();
      }
    }

    aCtx.restore();

    // Fine inner bevel border stroke
    aCtx.save();
    drawHexPath(aCtx, cx, cy, blockR * 0.96);
    aCtx.strokeStyle = 'rgba(30,32,35,0.22)';
    aCtx.lineWidth = 1.6;
    aCtx.stroke();
    aCtx.restore();
  };

  // Draw main grid + 1-cell border halo for seamless wrapping on all 4 edges
  for (let r = -1; r <= rows; r++) {
    const stagger = (((r % 2) + 2) % 2) * (dx * 0.5);
    const cy = (r + 0.5) * dy;
    for (let c = -1; c <= cols + 1; c++) {
      const cx = c * dx + stagger;
      drawTileHex(cx, cy, c, r);
    }
  }

  // Slight moss streaks inside the grout lines on tile-wrapped positions
  const mossRng = mulberry32(9901);
  for (let i = 0; i < 65; i++) {
    const mx = mossRng() * size;
    const my = mossRng() * size;
    const sample = hCtx.getImageData(Math.floor(mx) % size, Math.floor(my) % size, 1, 1).data[0];
    if (sample < 110) {
      aCtx.fillStyle = mossRng() > 0.5 ? 'rgba(73, 98, 52, 0.5)' : 'rgba(92, 118, 66, 0.36)';
      aCtx.beginPath();
      aCtx.ellipse(mx, my, 3 + mossRng() * 5, 2 + mossRng() * 4, mossRng() * Math.PI, 0, Math.PI * 2);
      aCtx.fill();
    }
  }

  // Build simple seamless Sobel normal map from heightmap
  const hData = hCtx.getImageData(0, 0, size, size).data;
  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);
  const nd = nImg.data;
  const strength = 2.6;

  const hAt = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return hData[(wy * size + wx) * 4] / 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = hAt(x - 1, y - 1);
      const t = hAt(x, y - 1);
      const tr = hAt(x + 1, y - 1);
      const l = hAt(x - 1, y);
      const r = hAt(x + 1, y);
      const bl = hAt(x - 1, y + 1);
      const b = hAt(x, y + 1);
      const br = hAt(x + 1, y + 1);

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);
      const nx = -dX * strength;
      const ny = -dY * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx = (y * size + x) * 4;
      nd[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      nd[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  const albedoTex = new THREE.CanvasTexture(albedoCanvas);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.wrapS = THREE.RepeatWrapping;
  albedoTex.wrapT = THREE.RepeatWrapping;
  albedoTex.anisotropy = aniso;
  albedoTex.needsUpdate = true;

  const normalTex = new THREE.CanvasTexture(nCanvas);
  normalTex.colorSpace = THREE.NoColorSpace;
  normalTex.wrapS = THREE.RepeatWrapping;
  normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.anisotropy = aniso;
  normalTex.needsUpdate = true;

  const material = new THREE.MeshStandardMaterial({
    map: albedoTex,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.42,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  return {
    material,
    albedoTex,
    normalTex,
    dispose: () => {
      material.dispose();
      albedoTex.dispose();
      normalTex.dispose();
    },
  };
}

/**
 * Builds a single continuous mitered ribbon mesh for a gang polyline so hexagon paving UVs
 * match real-world meters along the gang direction with ZERO stretching at bends!
 * Includes vertical side skirts down to y=0 and closed end caps.
 */
export function buildContinuousGangRibbonGeo(
  rawPoints: Array<{ x: number; z: number }>,
  width: number,
  topY: number
): THREE.BufferGeometry | null {
  // Remove near-duplicate consecutive vertices
  const pts: Array<{ x: number; z: number }> = [];
  for (const p of rawPoints) {
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.z - prev.z) >= 0.15) {
      pts.push({ x: p.x, z: p.z });
    }
  }
  if (pts.length < 2) return null;

  const halfW = Math.max(0.45, width * 0.5);
  const segDirs: Array<{ ux: number; uz: number; nx: number; nz: number; len: number }> = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1].x - pts[i].x;
    const dz = pts[i + 1].z - pts[i].z;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;
    segDirs.push({ ux, uz, nx: uz, nz: -ux, len });
  }

  // Cumulative distance & miter offsets at every vertex
  const leftPts: Array<{ x: number; z: number }> = [];
  const rightPts: Array<{ x: number; z: number }> = [];
  const sVals: number[] = [];
  let accumS = 0;

  for (let i = 0; i < pts.length; i++) {
    if (i > 0) accumS += segDirs[i - 1].len;
    sVals.push(accumS);

    let mx: number;
    let mz: number;
    let miterLen = halfW;

    if (i === 0) {
      mx = segDirs[0].nx;
      mz = segDirs[0].nz;
    } else if (i === pts.length - 1) {
      mx = segDirs[segDirs.length - 1].nx;
      mz = segDirs[segDirs.length - 1].nz;
    } else {
      const n0 = segDirs[i - 1];
      const n1 = segDirs[i];
      let bx = n0.nx + n1.nx;
      let bz = n0.nz + n1.nz;
      const bLen = Math.hypot(bx, bz);
      if (bLen < 0.001) {
        mx = n1.nx;
        mz = n1.nz;
      } else {
        bx /= bLen;
        bz /= bLen;
        const dot = Math.max(0.55, bx * n1.nx + bz * n1.nz);
        miterLen = Math.min(halfW * 1.75, halfW / dot);
        mx = bx;
        mz = bz;
      }
    }

    leftPts.push({ x: pts[i].x - mx * miterLen, z: pts[i].z - mz * miterLen });
    rightPts.push({ x: pts[i].x + mx * miterLen, z: pts[i].z + mz * miterLen });
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    n: [number, number, number],
    uv0: [number, number],
    uv1: [number, number],
    uv2: [number, number]
  ) => {
    const e1x = p1[0] - p0[0];
    const e1y = p1[1] - p0[1];
    const e1z = p1[2] - p0[2];
    const e2x = p2[0] - p0[0];
    const e2y = p2[1] - p0[1];
    const e2z = p2[2] - p0[2];
    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    const flip = cx * n[0] + cy * n[1] + cz * n[2] < 0;
    if (flip) {
      positions.push(...p0, ...p2, ...p1);
      normals.push(...n, ...n, ...n);
      uvs.push(...uv0, ...uv2, ...uv1);
    } else {
      positions.push(...p0, ...p1, ...p2);
      normals.push(...n, ...n, ...n);
      uvs.push(...uv0, ...uv1, ...uv2);
    }
  };

  // Top paving surface with true world-meter UVs (1.0m per tile -> ~20cm hexagons!)
  // Compute accurate local UVs per segment using each vertex's tangent projection so corners don't shear/stretch.
  for (let i = 0; i < pts.length - 1; i++) {
    const l0 = leftPts[i];
    const r0 = rightPts[i];
    const l1 = leftPts[i + 1];
    const r1 = rightPts[i + 1];
    const d = segDirs[i];
    const s0 = sVals[i];

    // Project corners into segment-local (lateral, along) coordinates for distortion-free paving UVs
    const uvFor = (p: { x: number; z: number }): [number, number] => {
      const rx = p.x - pts[i].x;
      const rz = p.z - pts[i].z;
      const lat = rx * d.nx + rz * d.nz;
      const along = s0 + (rx * d.ux + rz * d.uz);
      return [lat / HEX_TILE_SIZE_M, along / HEX_TILE_SIZE_M];
    };

    const a: [number, number, number] = [l0.x, topY, l0.z];
    const b: [number, number, number] = [r0.x, topY, r0.z];
    const c: [number, number, number] = [l1.x, topY, l1.z];
    const e: [number, number, number] = [r1.x, topY, r1.z];

    const ua = uvFor(l0);
    const ub = uvFor(r0);
    const uc = uvFor(l1);
    const ue = uvFor(r1);

    // CCW upward normal (+Y)
    pushTri(a, b, c, [0, 1, 0], ua, ub, uc);
    pushTri(b, e, c, [0, 1, 0], ub, ue, uc);

    // Left vertical skirt down to y=0
    pushTri(
      [l0.x, 0, l0.z],
      [l0.x, topY, l0.z],
      [l1.x, 0, l1.z],
      [-d.nx, 0, -d.nz],
      [0, s0 / HEX_TILE_SIZE_M],
      [topY / HEX_TILE_SIZE_M, s0 / HEX_TILE_SIZE_M],
      [0, sVals[i + 1] / HEX_TILE_SIZE_M]
    );
    pushTri(
      [l0.x, topY, l0.z],
      [l1.x, topY, l1.z],
      [l1.x, 0, l1.z],
      [-d.nx, 0, -d.nz],
      [topY / HEX_TILE_SIZE_M, s0 / HEX_TILE_SIZE_M],
      [topY / HEX_TILE_SIZE_M, sVals[i + 1] / HEX_TILE_SIZE_M],
      [0, sVals[i + 1] / HEX_TILE_SIZE_M]
    );

    // Right vertical skirt down to y=0
    pushTri(
      [r0.x, topY, r0.z],
      [r0.x, 0, r0.z],
      [r1.x, 0, r1.z],
      [d.nx, 0, d.nz],
      [topY / HEX_TILE_SIZE_M, s0 / HEX_TILE_SIZE_M],
      [0, s0 / HEX_TILE_SIZE_M],
      [0, sVals[i + 1] / HEX_TILE_SIZE_M]
    );
    pushTri(
      [r0.x, topY, r0.z],
      [r1.x, 0, r1.z],
      [r1.x, topY, r1.z],
      [d.nx, 0, d.nz],
      [topY / HEX_TILE_SIZE_M, s0 / HEX_TILE_SIZE_M],
      [0, sVals[i + 1] / HEX_TILE_SIZE_M],
      [topY / HEX_TILE_SIZE_M, sVals[i + 1] / HEX_TILE_SIZE_M]
    );
  }

  // Start & end caps
  const lStart = leftPts[0];
  const rStart = rightPts[0];
  const d0 = segDirs[0];
  pushTri(
    [lStart.x, 0, lStart.z],
    [rStart.x, 0, rStart.z],
    [lStart.x, topY, lStart.z],
    [-d0.ux, 0, -d0.uz],
    [0, 0],
    [width / HEX_TILE_SIZE_M, 0],
    [0, topY / HEX_TILE_SIZE_M]
  );
  pushTri(
    [rStart.x, 0, rStart.z],
    [rStart.x, topY, rStart.z],
    [lStart.x, topY, lStart.z],
    [-d0.ux, 0, -d0.uz],
    [width / HEX_TILE_SIZE_M, 0],
    [width / HEX_TILE_SIZE_M, topY / HEX_TILE_SIZE_M],
    [0, topY / HEX_TILE_SIZE_M]
  );

  const last = pts.length - 1;
  const lEnd = leftPts[last];
  const rEnd = rightPts[last];
  const dl = segDirs[segDirs.length - 1];
  pushTri(
    [rEnd.x, 0, rEnd.z],
    [lEnd.x, 0, lEnd.z],
    [lEnd.x, topY, lEnd.z],
    [dl.ux, 0, dl.uz],
    [width / HEX_TILE_SIZE_M, 0],
    [0, 0],
    [0, topY / HEX_TILE_SIZE_M]
  );
  pushTri(
    [rEnd.x, 0, rEnd.z],
    [lEnd.x, topY, lEnd.z],
    [rEnd.x, topY, rEnd.z],
    [dl.ux, 0, dl.uz],
    [width / HEX_TILE_SIZE_M, 0],
    [0, topY / HEX_TILE_SIZE_M],
    [width / HEX_TILE_SIZE_M, topY / HEX_TILE_SIZE_M]
  );

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Classifies whether a road is a main road (stays asphalt) or a gang (gets hexagon paving).
 */
export function classifyRoadKind(r: MapRoad): {
  isTrotoar: boolean;
  isSungai: boolean;
  isSaluran: boolean;
  isJalanRaya: boolean;
  isArterial: boolean;
  isGang: boolean;
} {
  const k = r.kind;
  const isTrotoar = k === 'trotoar';
  const isSungai = k === 'sungai';
  const isSaluran = k === 'saluran_air';
  const isExplicitGang =
    k === 'gang_kecil' ||
    k === 'gang_sedang' ||
    k === 'custom_gang' ||
    k === 'residential' ||
    k === 'service' ||
    k === 'living_street' ||
    k === 'footway' ||
    k === 'path' ||
    k === 'pedestrian' ||
    k === 'alley' ||
    k === 'track' ||
    k === 'unclassified';
  const isSpecial = isTrotoar || isSungai || isSaluran || isExplicitGang;
  const isJalanRaya =
    !isSpecial &&
    (k === 'jalan_raya' ||
      k === 'primary' ||
      k === 'trunk' ||
      k === 'secondary' ||
      k === 'tertiary' ||
      (r.width || 0) >= 6.0);
  const isArterial =
    isJalanRaya &&
    (k === 'jalan_raya' ||
      k === 'primary' ||
      k === 'trunk' ||
      k === 'secondary' ||
      (r.width || 0) >= 7.5);
  const isGang = !isTrotoar && !isSungai && !isSaluran && !isJalanRaya;
  return { isTrotoar, isSungai, isSaluran, isJalanRaya, isArterial, isGang };
}

function segmentIntersect2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number
): { x: number; z: number; t: number; u: number } | null {
  const rX = bx - ax;
  const rZ = bz - az;
  const sX = dx - cx;
  const sZ = dz - cz;
  const denom = rX * sZ - rZ * sX;
  if (Math.abs(denom) < 1e-5) return null;
  const t = ((cx - ax) * sZ - (cz - az) * sX) / denom;
  const u = ((cx - ax) * rZ - (cz - az) * rX) / denom;
  if (t >= -0.02 && t <= 1.02 && u >= -0.02 && u <= 1.02) {
    return { x: ax + t * rX, z: az + t * rZ, t, u };
  }
  return null;
}

/**
 * Detects every crossing or junction where a gang meets a main road (`jalan_raya`).
 * Automatically handles both existing OSM gangs and newly player-drawn gangs!
 */
export function detectGangMouths(
  mainSegs: RoadSegRef[],
  gangRoads: Array<{ road: MapRoad; topY: number }>
): GangMouth[] {
  const mouths: GangMouth[] = [];

  const registerMouth = (cand: GangMouth) => {
    // Deduplicate mouths that sit right on top of each other on the same road side
    for (const m of mouths) {
      if (
        m.roadId === cand.roadId &&
        m.sideSign === cand.sideSign &&
        Math.hypot(m.x - cand.x, m.z - cand.z) < Math.max(1.8, (m.gangWidth + cand.gangWidth) * 0.35)
      ) {
        if (cand.gangWidth > m.gangWidth) {
          Object.assign(m, cand);
        }
        return;
      }
    }
    mouths.push(cand);
  };

  for (const { road, topY } of gangRoads) {
    const pts = road.points;
    if (pts.length < 2) continue;
    const gWidth = Math.max(1.4, road.width || 3.2);
    const cutHalfWidth = gWidth * 0.5 + 0.3;

    for (let i = 0; i < pts.length - 1; i++) {
      const ga = pts[i];
      const gb = pts[i + 1];
      const gdx = gb.x - ga.x;
      const gdz = gb.z - ga.z;
      const glen = Math.hypot(gdx, gdz);
      if (glen < 0.25) continue;
      const gux = gdx / glen;
      const guz = gdz / glen;

      for (const ms of mainSegs) {
        const hit = segmentIntersect2D(ms.ax, ms.az, ms.bx, ms.bz, ga.x, ga.z, gb.x, gb.z);
        if (hit) {
          const sinTheta = Math.max(0.52, Math.abs(gux * ms.uz - guz * ms.ux));
          const cutHalfAlong = Math.min(gWidth * 1.45, cutHalfWidth / sinTheta);

          // Check which side(s) the gang exits from
          const sides: Array<1 | -1> = [];
          const dA = (ga.x - ms.ax) * ms.nx + (ga.z - ms.az) * ms.nz;
          const dB = (gb.x - ms.ax) * ms.nx + (gb.z - ms.az) * ms.nz;
          if (Math.max(dA, dB) > ms.width * 0.22) sides.push(1);
          if (Math.min(dA, dB) < -ms.width * 0.22) sides.push(-1);
          if (sides.length === 0) continue;

          for (const sideSign of sides) {
            const outDir = dB * sideSign >= dA * sideSign ? 1 : -1;
            registerMouth({
              roadId: ms.roadId,
              x: hit.x,
              z: hit.z,
              roadDirX: ms.ux,
              roadDirZ: ms.uz,
              sideDirX: ms.nx * sideSign,
              sideDirZ: ms.nz * sideSign,
              sideSign,
              gangDirX: gux * outDir,
              gangDirZ: guz * outDir,
              gangWidth: gWidth,
              cutHalfWidth,
              cutHalfAlongRoad: cutHalfAlong,
              roadHalfWidth: ms.width * 0.5,
              asphaltTopY: ms.topY,
              gangTopY: topY,
            });
          }
          continue;
        }

        // Also detect gang endpoints stopping right at/near a main road edge (up to sidewalk width)
        const checkEndpoint = (ep: { x: number; z: number }, inwardX: number, inwardZ: number) => {
          const rx = ep.x - ms.ax;
          const rz = ep.z - ms.az;
          const tProj = rx * ms.ux + rz * ms.uz;
          if (tProj < -0.5 || tProj > ms.len + 0.5) return;
          const signedLat = rx * ms.nx + rz * ms.nz;
          const absLat = Math.abs(signedLat);
          const maxReach = ms.width * 0.5 + 7.5;
          if (absLat > maxReach) return;
          // Ensure gang isn't running completely parallel right next to the road
          const sinTheta = Math.abs(inwardX * ms.uz - inwardZ * ms.ux);
          if (sinTheta < 0.35) return;
          const sideSign: 1 | -1 = signedLat >= 0 ? 1 : -1;
          const clampedT = Math.max(0, Math.min(ms.len, tProj));
          const px = ms.ax + ms.ux * clampedT;
          const pz = ms.az + ms.uz * clampedT;
          const cutHalfAlong = Math.min(gWidth * 1.45, cutHalfWidth / Math.max(0.52, sinTheta));
          registerMouth({
            roadId: ms.roadId,
            x: px,
            z: pz,
            roadDirX: ms.ux,
            roadDirZ: ms.uz,
            sideDirX: ms.nx * sideSign,
            sideDirZ: ms.nz * sideSign,
            sideSign,
            gangDirX: inwardX,
            gangDirZ: inwardZ,
            gangWidth: gWidth,
            cutHalfWidth,
            cutHalfAlongRoad: cutHalfAlong,
            roadHalfWidth: ms.width * 0.5,
            asphaltTopY: ms.topY,
            gangTopY: topY,
          });
        };

        if (i === 0) checkEndpoint(ga, gux, guz);
        if (i === pts.length - 2) checkEndpoint(gb, -gux, -guz);
      }
    }
  }

  return mouths;
}

/**
 * Expands any GangMouth whose opening hosts a gapura so trotoar, kanstin, white edge lines,
 * and paving apron match the actual gapura pillar span instead of cutting inside the pillars.
 */
export function applyGapuraWidthsToMouths(
  mouths: GangMouth[],
  gapuras: GapuraFootprint[]
): void {
  if (mouths.length === 0 || gapuras.length === 0) return;
  for (const m of mouths) {
    for (const gp of gapuras) {
      const dx = gp.x - m.x;
      const dz = gp.z - m.z;
      const spanAlign = Math.abs(gp.spanDirX * m.roadDirX + gp.spanDirZ * m.roadDirZ);
      if (spanAlign < 0.4) continue;
      const along = Math.abs(dx * m.roadDirX + dz * m.roadDirZ);
      const out = dx * m.sideDirX + dz * m.sideDirZ;
      if (
        along <= Math.max(m.cutHalfAlongRoad, gp.halfWidth) + 2.0 &&
        out >= -1.0 &&
        out <= m.roadHalfWidth + 14.0
      ) {
        const gpHalfAlongRoad = gp.halfWidth / Math.max(0.52, spanAlign);
        m.cutHalfWidth = Math.max(m.cutHalfWidth, gp.halfWidth);
        m.cutHalfAlongRoad = Math.max(m.cutHalfAlongRoad, gpHalfAlongRoad);
      }
    }
  }
}

export interface Span1D {
  start: number;
  end: number;
  cutStart: boolean;
  cutEnd: boolean;
}

/**
 * Subtracts blocked `[c0, c1]` intervals from `[minS, maxS]`, returning kept solid spans
 * plus flags indicating which ends were freshly cut so we can cap them neatly.
 */
export function subtractCutIntervals(
  minS: number,
  maxS: number,
  cuts: Array<[number, number]>,
  minSpanLen = 0.25
): Span1D[] {
  if (cuts.length === 0) {
    return [{ start: minS, end: maxS, cutStart: false, cutEnd: false }];
  }
  const clipped: Array<[number, number]> = [];
  for (const [c0, c1] of cuts) {
    const a = Math.max(minS, c0);
    const b = Math.min(maxS, c1);
    if (b > a + 0.01) clipped.push([a, b]);
  }
  if (clipped.length === 0) {
    return [{ start: minS, end: maxS, cutStart: false, cutEnd: false }];
  }
  clipped.sort((p, q) => p[0] - q[0]);

  const merged: Array<[number, number]> = [clipped[0]];
  for (let i = 1; i < clipped.length; i++) {
    const last = merged[merged.length - 1];
    if (clipped[i][0] <= last[1] + 0.05) {
      last[1] = Math.max(last[1], clipped[i][1]);
    } else {
      merged.push(clipped[i]);
    }
  }

  const out: Span1D[] = [];
  let cursor = minS;
  let cutStart = false;
  for (const [m0, m1] of merged) {
    if (m0 - cursor >= minSpanLen) {
      out.push({ start: cursor, end: m0, cutStart, cutEnd: true });
    }
    cursor = Math.max(cursor, m1);
    cutStart = true;
  }
  if (maxS - cursor >= minSpanLen) {
    out.push({ start: cursor, end: maxS, cutStart, cutEnd: false });
  }
  return out;
}

/**
 * Computes cut intervals along a trotoar segment `(ax,az)->(bx,bz)` caused by any gang mouth
 * OR by any gang polyline directly crossing/touching the trotoar segment (handles scaled maps,
 * curved sidewalks, and player-drawn trotoar beside any road type).
 */
export function getTrotoarCutsForSegment(
  ax: number,
  az: number,
  ux: number,
  uz: number,
  nx: number,
  nz: number,
  len: number,
  trotoarWidth: number,
  mouths: GangMouth[],
  gangRoads?: Array<{ road: MapRoad; topY: number }>,
  gapuras?: GapuraFootprint[]
): Array<[number, number]> {
  const cuts: Array<[number, number]> = [];
  const midX = ax + ux * (len * 0.5);
  const midZ = az + uz * (len * 0.5);
  for (const m of mouths) {
    // Only cut trotoar segments running roughly parallel to the main road
    const parallel = Math.abs(ux * m.roadDirX + uz * m.roadDirZ);
    if (parallel < 0.45) continue;
    // Only cut the trotoar on the same side of the road as this gang mouth
    const midOut = (midX - m.x) * m.sideDirX + (midZ - m.z) * m.sideDirZ;
    if (midOut < m.roadHalfWidth * 0.25) continue;

    // Check perpendicular proximity of mouth outer strip to trotoar centerline
    const rx = m.x - ax;
    const rz = m.z - az;
    const tProj = rx * ux + rz * uz;
    if (tProj < -m.cutHalfAlongRoad - 1.0 || tProj > len + m.cutHalfAlongRoad + 1.0) continue;
    const lat = Math.abs(rx * nx + rz * nz);
    // Trotoar runs alongside road edge (generous for 1.55x scaled maps!)
    if (lat <= m.roadHalfWidth + trotoarWidth + 4.5) {
      cuts.push([tProj - m.cutHalfAlongRoad, tProj + m.cutHalfAlongRoad]);
    }
  }

  // Also detect direct gang <-> trotoar intersections and endpoints so no sidewalk ever stays blocked
  if (gangRoads && gangRoads.length > 0) {
    const bx = ax + ux * len;
    const bz = az + uz * len;
    for (const { road } of gangRoads) {
      const pts = road.points;
      if (pts.length < 2) continue;
      const gWidth = Math.max(1.4, road.width || 3.2);
      const cutHalfWidth = gWidth * 0.5 + 0.3;

      for (let i = 0; i < pts.length - 1; i++) {
        const ga = pts[i];
        const gb = pts[i + 1];
        const gdx = gb.x - ga.x;
        const gdz = gb.z - ga.z;
        const glen = Math.hypot(gdx, gdz);
        if (glen < 0.25) continue;
        const gux = gdx / glen;
        const guz = gdz / glen;

        const sinTheta = Math.abs(gux * uz - guz * ux);
        if (sinTheta < 0.3) continue;
        const cutHalfAlong = Math.min(gWidth * 1.45, cutHalfWidth / Math.max(0.52, sinTheta));

        const hit = segmentIntersect2D(ax, az, bx, bz, ga.x, ga.z, gb.x, gb.z);
        if (hit) {
          const tProj = hit.t * len;
          cuts.push([tProj - cutHalfAlong, tProj + cutHalfAlong]);
          continue;
        }

        // Check if gang endpoint touches/stops right inside or beside this trotoar
        const checkEp = (ep: { x: number; z: number }) => {
          const rx = ep.x - ax;
          const rz = ep.z - az;
          const tProj = rx * ux + rz * uz;
          if (tProj < -cutHalfAlong - 0.5 || tProj > len + cutHalfAlong + 0.5) return;
          const absLat = Math.abs(rx * nx + rz * nz);
          if (absLat <= trotoarWidth * 0.5 + 2.5) {
            cuts.push([tProj - cutHalfAlong, tProj + cutHalfAlong]);
          }
        };
        if (i === 0) checkEp(ga);
        if (i === pts.length - 2) checkEp(gb);
      }
    }
  }

  // Ensure any gapura sitting directly across/beside this trotoar clears its full pillar span
  if (gapuras && gapuras.length > 0) {
    for (const gp of gapuras) {
      const spanAlign = Math.abs(gp.spanDirX * ux + gp.spanDirZ * uz);
      if (spanAlign < 0.4) continue;
      const rx = gp.x - ax;
      const rz = gp.z - az;
      const tProj = rx * ux + rz * uz;
      const cutHalf = gp.halfWidth / Math.max(0.52, spanAlign);
      if (tProj < -cutHalf - 0.5 || tProj > len + cutHalf + 0.5) continue;
      const absLat = Math.abs(rx * nx + rz * nz);
      if (absLat <= trotoarWidth * 0.5 + 8.5) {
        cuts.push([tProj - cutHalf, tProj + cutHalf]);
      }
    }
  }

  return cuts;
}

/**
 * Computes exact cut intervals along ONE side curb/edge line (`side: -1 | 1`) of a main road
 * segment `(ax,az)->(bx,bz)` by combining:
 * 1) All detected gang mouths on the matching side (across split road IDs too),
 * 2) Direct curb-line intersections & near-curb endpoints with EVERY gang polyline,
 * 3) Direct curb-line intersections with OTHER main road segments (crossroads/T-junctions).
 */
export function getMainRoadSideCutsForSegment(
  roadId: string,
  ax: number,
  az: number,
  ux: number,
  uz: number,
  nx: number,
  nz: number,
  len: number,
  curbOffset: number,
  side: -1 | 1,
  mouths: GangMouth[],
  gangRoads: Array<{ road: MapRoad; topY: number }>,
  allMainSegs: RoadSegRef[],
  gapuras?: GapuraFootprint[]
): Array<[number, number]> {
  const cuts: Array<[number, number]> = [];
  const cx0 = ax + nx * curbOffset * side;
  const cz0 = az + nz * curbOffset * side;
  const cx1 = cx0 + ux * len;
  const cz1 = cz0 + uz * len;

  // 1) Pre-detected gang mouths near this curb line (NOT restricted to matching roadId)
  for (const gm of mouths) {
    const rxm = gm.x - ax;
    const rzm = gm.z - az;
    const tProj = rxm * ux + rzm * uz;
    if (tProj < -gm.cutHalfAlongRoad - 0.6 || tProj > len + gm.cutHalfAlongRoad + 0.6) continue;
    const parallel = Math.abs(ux * gm.roadDirX + uz * gm.roadDirZ);
    if (parallel < 0.4) continue;
    const sideAlign = gm.sideDirX * (nx * side) + gm.sideDirZ * (nz * side);
    if (sideAlign < 0.35) continue;
    // Check perpendicular distance from mouth centerline point to this main road segment axis
    const lat = Math.abs(rxm * nx + rzm * nz);
    if (lat > curbOffset + 2.5) continue;
    cuts.push([tProj - gm.cutHalfAlongRoad, tProj + gm.cutHalfAlongRoad]);
  }

  // 2) Direct curb-line intersection & endpoint touch against EVERY gang road
  for (const { road } of gangRoads) {
    const pts = road.points;
    if (pts.length < 2) continue;
    const gWidth = Math.max(1.4, road.width || 3.2);
    const cutHalfWidth = gWidth * 0.5 + 0.3;

    for (let i = 0; i < pts.length - 1; i++) {
      const ga = pts[i];
      const gb = pts[i + 1];
      const gdx = gb.x - ga.x;
      const gdz = gb.z - ga.z;
      const glen = Math.hypot(gdx, gdz);
      if (glen < 0.25) continue;
      const gux = gdx / glen;
      const guz = gdz / glen;

      const sinTheta = Math.abs(gux * uz - guz * ux);
      if (sinTheta < 0.3) continue;
      const cutHalfAlong = Math.min(gWidth * 1.45, cutHalfWidth / Math.max(0.52, sinTheta));

      const hit = segmentIntersect2D(cx0, cz0, cx1, cz1, ga.x, ga.z, gb.x, gb.z);
      if (hit) {
        const tProj = hit.t * len;
        cuts.push([tProj - cutHalfAlong, tProj + cutHalfAlong]);
        continue;
      }

      // Check gang endpoint stopping near or flush at this curb line
      const checkEp = (ep: { x: number; z: number }) => {
        const rx = ep.x - cx0;
        const rz = ep.z - cz0;
        const tProj = rx * ux + rz * uz;
        if (tProj < -cutHalfAlong - 0.5 || tProj > len + cutHalfAlong + 0.5) return;
        const absLat = Math.abs(rx * nx + rz * nz);
        if (absLat <= 3.2) {
          cuts.push([tProj - cutHalfAlong, tProj + cutHalfAlong]);
        }
      };
      if (i === 0) checkEp(ga);
      if (i === pts.length - 2) checkEp(gb);
    }
  }

  // 3) Direct curb-line intersection with OTHER main roads (openings at main-road junctions)
  for (const ms of allMainSegs) {
    if (ms.roadId === roadId) continue;
    const sinTheta = Math.abs(ms.ux * uz - ms.uz * ux);
    if (sinTheta < 0.32) continue;
    const cutHalfWidth = ms.width * 0.5 + 0.3;
    const cutHalfAlong = Math.min(ms.width * 1.25, cutHalfWidth / Math.max(0.52, sinTheta));
    const hit = segmentIntersect2D(cx0, cz0, cx1, cz1, ms.ax, ms.az, ms.bx, ms.bz);
    if (hit) {
      const tProj = hit.t * len;
      cuts.push([tProj - cutHalfAlong, tProj + cutHalfAlong]);
      continue;
    }
    // Check junction vertex of other main road touching this curb line
    for (const [ex, ez] of [
      [ms.ax, ms.az],
      [ms.bx, ms.bz],
    ]) {
      const rx = ex - cx0;
      const rz = ez - cz0;
      const tProj = rx * ux + rz * uz;
      if (tProj < -cutHalfAlong - 0.5 || tProj > len + cutHalfAlong + 0.5) continue;
      if (Math.abs(rx * nx + rz * nz) <= ms.width * 0.5 + 1.5) {
        cuts.push([tProj - cutHalfAlong, tProj + cutHalfAlong]);
      }
    }
  }

  // 4) Direct gapura footprint clearing matching side curb line
  if (gapuras && gapuras.length > 0) {
    for (const gp of gapuras) {
      const spanAlign = Math.abs(gp.spanDirX * ux + gp.spanDirZ * uz);
      if (spanAlign < 0.4) continue;
      const rx = gp.x - ax;
      const rz = gp.z - az;
      const tProj = rx * ux + rz * uz;
      const cutHalf = gp.halfWidth / Math.max(0.52, spanAlign);
      if (tProj < -cutHalf - 0.5 || tProj > len + cutHalf + 0.5) continue;
      const signedOut = (rx * nx + rz * nz) * side;
      if (signedOut >= -1.0 && signedOut <= curbOffset + 12.0) {
        cuts.push([tProj - cutHalf, tProj + cutHalf]);
      }
    }
  }

  return cuts;
}

/**
 * Shifts sidewalk furniture distance `d` along `[0, len]` out of any gang mouth cutout zone.
 * Returns null if no safe room exists on the segment.
 */
export function relocateFurnitureDistance(
  d: number,
  len: number,
  cuts: Array<[number, number]>,
  clearance = 0.65
): number | null {
  if (cuts.length === 0) return d;
  const spans = subtractCutIntervals(0.5, len - 0.5, cuts, 0.9);
  if (spans.length === 0) return null;

  for (const sp of spans) {
    const safeMin = sp.cutStart ? sp.start + clearance : sp.start;
    const safeMax = sp.cutEnd ? sp.end - clearance : sp.end;
    if (d >= safeMin && d <= safeMax) return d;
  }

  // Otherwise pick the closest safe edge inside a kept span
  let best: number | null = null;
  let bestDist = Infinity;
  for (const sp of spans) {
    const safeMin = sp.cutStart ? sp.start + clearance : sp.start;
    const safeMax = sp.cutEnd ? sp.end - clearance : sp.end;
    if (safeMax < safeMin) continue;
    const candidate = Math.max(safeMin, Math.min(safeMax, d));
    const delta = Math.abs(candidate - d);
    if (delta < bestDist) {
      bestDist = delta;
      best = candidate;
    }
  }
  return best;
}

/**
 * Builds a smooth sloped hexagon-paved apron/ramp connecting the asphalt edge seamlessly
 * across the cut sidewalk zone up/down to the gang paving surface (zero gap, smooth walkability!).
 */
export function buildGangMouthApronGeo(m: GangMouth, apronLength = 3.2): THREE.BufferGeometry {
  const halfW = m.gangWidth * 0.5;
  const ux = m.sideDirX; // pointing from road centerline outward into gang
  const uz = m.sideDirZ;
  const tx = m.roadDirX; // tangent along road edge
  const tz = m.roadDirZ;

  // Start slightly tucked under asphalt edge so zero seam/crack
  const dStart = Math.max(0.0, m.roadHalfWidth - 0.38);
  const dEnd = m.roadHalfWidth + apronLength;
  const segs = 5;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    n: [number, number, number],
    uv0: [number, number],
    uv1: [number, number],
    uv2: [number, number]
  ) => {
    const e1x = p1[0] - p0[0];
    const e1y = p1[1] - p0[1];
    const e1z = p1[2] - p0[2];
    const e2x = p2[0] - p0[0];
    const e2y = p2[1] - p0[1];
    const e2z = p2[2] - p0[2];
    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    const flip = cx * n[0] + cy * n[1] + cz * n[2] < 0;
    if (flip) {
      positions.push(...p0, ...p2, ...p1);
      normals.push(...n, ...n, ...n);
      uvs.push(...uv0, ...uv2, ...uv1);
    } else {
      positions.push(...p0, ...p1, ...p2);
      normals.push(...n, ...n, ...n);
      uvs.push(...uv0, ...uv1, ...uv2);
    }
  };

  const smoothstep = (t: number) => t * t * (3 - 2 * t);
  const startY = m.asphaltTopY - 0.002;
  const endY = m.gangTopY + 0.003;
  const sampleY = (t: number) => {
    // Blend gently from asphalt edge (tucked 2mm under to hide seam) to gangTopY (+3mm to prevent z-fighting)
    return startY + (endY - startY) * smoothstep(t);
  };

  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const d0 = dStart + (dEnd - dStart) * t0;
    const d1 = dStart + (dEnd - dStart) * t1;
    const y0 = sampleY(t0);
    const y1 = sampleY(t1);

    // Flare matches exact cut opening (`cutHalfAlongRoad`) at asphalt edge and blends cleanly into gang width
    const edgeHalfW = Math.max(halfW + 0.3, m.cutHalfAlongRoad);
    const w0 = halfW + (edgeHalfW - halfW) * (1 - smoothstep(t0));
    const w1 = halfW + (edgeHalfW - halfW) * (1 - smoothstep(t1));

    const pL0: [number, number, number] = [m.x + ux * d0 - tx * w0, y0, m.z + uz * d0 - tz * w0];
    const pR0: [number, number, number] = [m.x + ux * d0 + tx * w0, y0, m.z + uz * d0 + tz * w0];
    const pL1: [number, number, number] = [m.x + ux * d1 - tx * w1, y1, m.z + uz * d1 - tz * w1];
    const pR1: [number, number, number] = [m.x + ux * d1 + tx * w1, y1, m.z + uz * d1 + tz * w1];

    const v0 = d0 / HEX_TILE_SIZE_M;
    const v1 = d1 / HEX_TILE_SIZE_M;

    pushTri(pL0, pR0, pL1, [0, 1, 0], [-w0 / HEX_TILE_SIZE_M, v0], [w0 / HEX_TILE_SIZE_M, v0], [-w1 / HEX_TILE_SIZE_M, v1]);
    pushTri(pR0, pR1, pL1, [0, 1, 0], [w0 / HEX_TILE_SIZE_M, v0], [w1 / HEX_TILE_SIZE_M, v1], [-w1 / HEX_TILE_SIZE_M, v1]);

    // Vertical side skirts down to y=0 so apron looks solid from side angles
    pushTri([pL0[0], 0, pL0[2]], pL0, [pL1[0], 0, pL1[2]], [-tx, 0, -tz], [0, v0], [y0, v0], [0, v1]);
    pushTri(pL0, pL1, [pL1[0], 0, pL1[2]], [-tx, 0, -tz], [y0, v0], [y1, v1], [0, v1]);

    pushTri(pR0, [pR0[0], 0, pR0[2]], [pR1[0], 0, pR1[2]], [tx, 0, tz], [y0, v0], [0, v0], [0, v1]);
    pushTri(pR0, [pR1[0], 0, pR1[2]], pR1, [tx, 0, tz], [y0, v0], [0, v1], [y1, v1]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingSphere();
  return geo;
}

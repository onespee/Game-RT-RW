import * as THREE from 'three';

export type GardenPlantKind = 'rumput' | 'kembang_sepatu' | 'bougenville' | 'melati';
export type GardenContainerKind = 'none' | 'pot' | 'bedengan';

export interface GardenInstanceRecord {
  plant: GardenPlantKind;
  container: GardenContainerKind;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  tintHex: number;
  plantBaseY: number;
}

export interface GardenConfig {
  maxDist: number;
  densityRatio: number;
}

const DEFAULT_CONFIG: GardenConfig = {
  maxDist: 30,
  densityRatio: 1.0,
};

const PLANT_KINDS: GardenPlantKind[] = ['rumput', 'kembang_sepatu', 'bougenville', 'melati'];

const _dummyPos = new THREE.Vector3();
const _dummyQuat = new THREE.Quaternion();
const _dummyScale = new THREE.Vector3();
const _dummyMat = new THREE.Matrix4();
const _dummyColor = new THREE.Color();
const _yAxis = new THREE.Vector3(0, 1, 0);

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

function mergeBufferGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  const normalized = geos.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g;
    if (!ng.getAttribute('normal')) ng.computeVertexNormals();
    if (!ng.getAttribute('uv')) {
      const count = ng.getAttribute('position').count;
      ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    totalVerts += ng.getAttribute('position').count;
    return ng;
  });

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (const ng of normalized) {
    const pos = ng.getAttribute('position') as THREE.BufferAttribute;
    const norm = ng.getAttribute('normal') as THREE.BufferAttribute;
    const uv = ng.getAttribute('uv') as THREE.BufferAttribute;
    const count = pos.count;
    positions.set(pos.array as Float32Array, offset * 3);
    normals.set(norm.array as Float32Array, offset * 3);
    uvs.set(uv.array as Float32Array, offset * 2);
    offset += count;
    ng.dispose();
  }
  for (const g of geos) {
    if (g.index) g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.computeBoundingSphere();
  return out;
}

/**
 * 3 intersecting slightly-curved cards centered at bottom (y=0) -> 1 draw call per species.
 */
function buildCrossedClumpGeo(width: number, height: number, tilt = 0.08): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.PlaneGeometry(width, height, 2, 2);
    const pos = p.getAttribute('position') as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const x = pos.getX(v);
      const y = pos.getY(v);
      const ny = (y + height * 0.5) / height;
      const nx = x / (width * 0.5 || 1);
      // Slight gentle outward bow so clumps catch directional sunlight nicely
      pos.setZ(v, -nx * nx * 0.08 - ny * ny * 0.06);
    }
    p.translate(0, height * 0.5 - 0.02, 0);
    p.rotateX((i % 2 === 0 ? 1 : -1) * tilt);
    p.rotateY((i / 3) * Math.PI);
    p.computeVertexNormals();
    parts.push(p);
  }
  return mergeBufferGeometries(parts);
}

/**
 * Low-poly terracotta pot with rim lip & soil cap baked into one geometry (bottom at y=0).
 */
function buildTerracottaPotGeo(): THREE.BufferGeometry {
  const body = new THREE.CylinderGeometry(0.24, 0.16, 0.34, 8, 1, false);
  body.translate(0, 0.17, 0);
  const rim = new THREE.CylinderGeometry(0.275, 0.255, 0.075, 8, 1, false);
  rim.translate(0, 0.33, 0);
  return mergeBufferGeometries([body, rim]);
}

/**
 * Soil disk sitting flush inside the pot rim.
 */
function buildPotSoilGeo(): THREE.BufferGeometry {
  const disk = new THREE.CylinderGeometry(0.235, 0.235, 0.04, 8);
  disk.translate(0, 0.345, 0);
  return disk;
}

/**
 * Low raised concrete/brick garden bed frame (bottom at y=0, width 1.65 x depth 0.86).
 */
function buildGardenBedFrameGeo(): THREE.BufferGeometry {
  const base = new THREE.BoxGeometry(1.66, 0.22, 0.86);
  base.translate(0, 0.11, 0);
  const lipF = new THREE.BoxGeometry(1.74, 0.06, 0.12);
  lipF.translate(0, 0.22, 0.41);
  const lipB = new THREE.BoxGeometry(1.74, 0.06, 0.12);
  lipB.translate(0, 0.22, -0.41);
  const lipL = new THREE.BoxGeometry(0.12, 0.06, 0.72);
  lipL.translate(-0.81, 0.22, 0);
  const lipR = new THREE.BoxGeometry(0.12, 0.06, 0.72);
  lipR.translate(0.81, 0.22, 0);
  return mergeBufferGeometries([base, lipF, lipB, lipL, lipR]);
}

function buildGardenBedSoilGeo(): THREE.BufferGeometry {
  const soil = new THREE.BoxGeometry(1.48, 0.06, 0.68);
  soil.translate(0, 0.225, 0);
  return soil;
}

function makeSoilTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = mulberry32(3141);

  ctx.fillStyle = '#473324';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 3.5;
    ctx.fillStyle = rng() > 0.65 ? '#614632' : rng() > 0.25 ? '#352418' : '#7c6550';
    ctx.globalAlpha = 0.35 + rng() * 0.4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

function makeTerracottaTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = mulberry32(2718);

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#c06a41');
  g.addColorStop(0.55, '#a85732');
  g.addColorStop(1, '#7c3f24');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Subtle mineral speckles & damp bottom stain
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = rng() > 0.5 ? '#d8895e' : '#5e311d';
    ctx.globalAlpha = 0.18 + rng() * 0.18;
    ctx.fillRect(rng() * size, rng() * size, 2 + rng() * 4, 2 + rng() * 4);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

function makeBrickCurbTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = mulberry32(8192);

  ctx.fillStyle = '#a3a8ad';
  ctx.fillRect(0, 0, size, size);
  // Subtle concrete/plaster weathering + mossy bottom edge
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = rng() > 0.72 ? '#6b7e5b' : rng() > 0.4 ? '#8a8f94' : '#c0c5ca';
    ctx.globalAlpha = 0.22 + rng() * 0.25;
    ctx.fillRect(rng() * size, rng() * size, 3 + rng() * 8, 2 + rng() * 6);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

function drawShrubLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  wid: number,
  rot: number,
  color: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -len * 0.5);
  ctx.bezierCurveTo(wid * 0.7, -len * 0.2, wid * 0.7, len * 0.22, 0, len * 0.5);
  ctx.bezierCurveTo(-wid * 0.7, len * 0.22, -wid * 0.7, -len * 0.2, 0, -len * 0.5);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(185,225,130,0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -len * 0.42);
  ctx.lineTo(0, len * 0.42);
  ctx.stroke();
  ctx.restore();
}

function makePlantTexture(kind: GardenPlantKind, maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  if (kind === 'rumput') {
    const rng = mulberry32(1101);
    const blades = 26;
    const greens = ['#2f6827', '#3f7f2f', '#529638', '#68ab43', '#7ab54d'];
    for (let i = 0; i < blades; i++) {
      const bx = size * (0.18 + rng() * 0.64);
      const h = size * (0.38 + rng() * 0.54);
      const lean = (rng() - 0.5) * size * 0.46;
      const w = 6 + rng() * 7;
      ctx.beginPath();
      ctx.moveTo(bx - w * 0.5, size);
      ctx.quadraticCurveTo(bx + lean * 0.42 - w * 0.25, size - h * 0.58, bx + lean, size - h);
      ctx.quadraticCurveTo(bx + lean * 0.42 + w * 0.25, size - h * 0.58, bx + w * 0.5, size);
      ctx.closePath();
      ctx.fillStyle = greens[Math.floor(rng() * greens.length)];
      ctx.fill();
    }
  } else if (kind === 'kembang_sepatu') {
    const rng = mulberry32(2202);
    const leaves = ['#245621', '#2e6928', '#3c7e31', '#4d923a'];
    // Stems
    ctx.strokeStyle = '#4a3d2a';
    ctx.lineWidth = 4;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(size * 0.5, size * 0.98);
      ctx.quadraticCurveTo(
        size * (0.3 + rng() * 0.4),
        size * 0.62,
        size * (0.16 + rng() * 0.68),
        size * (0.22 + rng() * 0.28)
      );
      ctx.stroke();
    }
    // Glossy green hibiscus foliage
    for (let i = 0; i < 42; i++) {
      const lx = size * (0.16 + rng() * 0.68);
      const ly = size * (0.22 + rng() * 0.72);
      const distFromCenter = Math.hypot((lx - size * 0.5) / 0.9, ly - size * 0.58);
      if (distFromCenter > size * 0.44) continue;
      drawShrubLeaf(
        ctx,
        lx,
        ly,
        28 + rng() * 20,
        18 + rng() * 12,
        rng() * Math.PI * 2,
        leaves[Math.floor(rng() * leaves.length)]
      );
    }
    // Vivid red/coral hibiscus blossoms (5 petals + yellow stamen)
    const flowerCount = 6;
    for (let f = 0; f < flowerCount; f++) {
      const fx = size * (0.22 + rng() * 0.56);
      const fy = size * (0.18 + rng() * 0.48);
      const pr = 12 + rng() * 6;
      const petalCol = f % 2 === 0 ? '#e11d48' : '#ef4444';
      const innerCol = f % 2 === 0 ? '#be123c' : '#b91c1c';
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2 + rng() * 0.3;
        ctx.save();
        ctx.translate(fx + Math.cos(a) * pr * 0.75, fy + Math.sin(a) * pr * 0.75);
        ctx.rotate(a);
        ctx.fillStyle = petalCol;
        ctx.beginPath();
        ctx.ellipse(0, 0, pr * 0.9, pr * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = innerCol;
      ctx.beginPath();
      ctx.arc(fx, fy, pr * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(fx + 2, fy - 2, pr * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'bougenville') {
    const rng = mulberry32(3303);
    const leaves = ['#245225', '#2f652c', '#3d7833'];
    // Sprawling dark-green base foliage
    for (let i = 0; i < 36; i++) {
      const lx = size * (0.12 + rng() * 0.76);
      const ly = size * (0.2 + rng() * 0.74);
      drawShrubLeaf(
        ctx,
        lx,
        ly,
        24 + rng() * 14,
        14 + rng() * 9,
        rng() * Math.PI * 2,
        leaves[Math.floor(rng() * leaves.length)]
      );
    }
    // Abundant magenta / fuchsia paper-bract clusters
    const bracts = ['#db2777', '#ec4899', '#c026d3', '#e879f9', '#be185d'];
    for (let i = 0; i < 52; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = Math.pow(rng(), 0.65) * size * 0.36;
      const bx = size * 0.5 + Math.cos(ang) * dist;
      const by = size * 0.46 + Math.sin(ang) * dist * 0.92;
      if (by > size * 0.92 || by < size * 0.08) continue;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(rng() * Math.PI * 2);
      ctx.fillStyle = bracts[Math.floor(rng() * bracts.length)];
      ctx.beginPath();
      ctx.ellipse(0, 0, 11 + rng() * 9, 8 + rng() * 7, 0, 0, Math.PI * 2);
      ctx.fill();
      if (rng() > 0.72) {
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  } else {
    // Melati (Jasmine): lush dark green foliage dotted with crisp white star blossoms
    const rng = mulberry32(4404);
    const leaves = ['#1e4d23', '#27602b', '#357336', '#428540'];
    for (let i = 0; i < 46; i++) {
      const lx = size * (0.16 + rng() * 0.68);
      const ly = size * (0.2 + rng() * 0.74);
      const d = Math.hypot(lx - size * 0.5, (ly - size * 0.58) * 1.1);
      if (d > size * 0.42) continue;
      drawShrubLeaf(
        ctx,
        lx,
        ly,
        24 + rng() * 14,
        15 + rng() * 9,
        rng() * Math.PI * 2,
        leaves[Math.floor(rng() * leaves.length)]
      );
    }
    // Delicate white star-shaped jasmine clusters
    for (let f = 0; f < 20; f++) {
      const fx = size * (0.2 + rng() * 0.6);
      const fy = size * (0.18 + rng() * 0.56);
      const r = 6 + rng() * 5;
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2 + rng() * 0.3;
        ctx.fillStyle = p % 2 === 0 ? '#ffffff' : '#f1f5f9';
        ctx.beginPath();
        ctx.ellipse(
          fx + Math.cos(a) * r * 0.65,
          fy + Math.sin(a) * r * 0.65,
          r * 0.55,
          r * 0.32,
          a,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(fx, fy, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

interface SharedWindUniforms {
  uTime: { value: number };
  uWindStrength: { value: number };
}

function attachGardenSway(
  mat: THREE.MeshStandardMaterial,
  shared: SharedWindUniforms,
  amp: number,
  cacheKey: string
) {
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = shared.uTime;
    shader.uniforms.uWindStrength = shared.uWindStrength;
    shader.uniforms.uSwayAmp = { value: amp };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWindTime;
uniform float uWindStrength;
uniform float uSwayAmp;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float gPhase = 0.0;
#ifdef USE_INSTANCING
  gPhase = instanceMatrix[3].x * 0.73 + instanceMatrix[3].z * 0.89;
#endif
float gH = clamp(transformed.y * 1.15, 0.0, 1.0);
float gSway = (sin(uWindTime * 2.1 + gPhase) + 0.35 * sin(uWindTime * 4.2 + gPhase * 1.6)) * uSwayAmp * gH * uWindStrength;
transformed.x += gSway;
transformed.z += gSway * 0.42;`
      );
  };
}

export class InstancedGardenSystem {
  public readonly group = new THREE.Group();

  private readonly windUniforms: SharedWindUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 1.0 },
  };
  private readonly textures: THREE.Texture[] = [];
  private readonly plantGeos: Record<GardenPlantKind, THREE.BufferGeometry>;
  private readonly plantMats: Record<GardenPlantKind, THREE.MeshStandardMaterial>;
  private readonly potGeo: THREE.BufferGeometry;
  private readonly potSoilGeo: THREE.BufferGeometry;
  private readonly bedFrameGeo: THREE.BufferGeometry;
  private readonly bedSoilGeo: THREE.BufferGeometry;
  private readonly potMat: THREE.MeshStandardMaterial;
  private readonly bedFrameMat: THREE.MeshStandardMaterial;
  private readonly soilMat: THREE.MeshStandardMaterial;

  private records: GardenInstanceRecord[] = [];
  private plantMeshes = new Map<GardenPlantKind, THREE.InstancedMesh>();
  private potMesh: THREE.InstancedMesh | null = null;
  private potSoilMesh: THREE.InstancedMesh | null = null;
  private bedFrameMesh: THREE.InstancedMesh | null = null;
  private bedSoilMesh: THREE.InstancedMesh | null = null;

  private config: GardenConfig = { ...DEFAULT_CONFIG };
  private cullAccum = 999;
  private lastRefX = Number.NaN;
  private lastRefZ = Number.NaN;

  constructor(maxAnisotropy: number) {
    this.group.name = 'InstancedGardenSystem';

    const soilTex = makeSoilTexture(maxAnisotropy);
    const potTex = makeTerracottaTexture(maxAnisotropy);
    const curbTex = makeBrickCurbTexture(maxAnisotropy);
    this.textures.push(soilTex, potTex, curbTex);

    this.potMat = new THREE.MeshStandardMaterial({
      map: potTex,
      roughness: 0.78,
      metalness: 0.0,
    });
    this.bedFrameMat = new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.88,
      metalness: 0.0,
    });
    this.soilMat = new THREE.MeshStandardMaterial({
      map: soilTex,
      roughness: 0.96,
      metalness: 0.0,
    });

    this.potGeo = buildTerracottaPotGeo();
    this.potSoilGeo = buildPotSoilGeo();
    this.bedFrameGeo = buildGardenBedFrameGeo();
    this.bedSoilGeo = buildGardenBedSoilGeo();

    this.plantGeos = {
      rumput: buildCrossedClumpGeo(0.78, 0.56, 0.1),
      kembang_sepatu: buildCrossedClumpGeo(0.84, 0.88, 0.08),
      bougenville: buildCrossedClumpGeo(0.95, 0.82, 0.11),
      melati: buildCrossedClumpGeo(0.76, 0.72, 0.07),
    };

    const mats = {} as Record<GardenPlantKind, THREE.MeshStandardMaterial>;
    for (const kind of PLANT_KINDS) {
      const tex = makePlantTexture(kind, maxAnisotropy);
      this.textures.push(tex);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.45,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: kind === 'rumput' ? 0.88 : 0.76,
        metalness: 0.0,
      });
      attachGardenSway(
        mat,
        this.windUniforms,
        kind === 'rumput' ? 0.065 : 0.042,
        `garden_sway_v1_${kind}`
      );
      mats[kind] = mat;
    }
    this.plantMats = mats;
  }

  public setConfig(cfg: Partial<GardenConfig>) {
    const nextDist = cfg.maxDist ?? this.config.maxDist;
    const nextRatio = THREE.MathUtils.clamp(cfg.densityRatio ?? this.config.densityRatio, 0.1, 1.0);
    if (nextDist !== this.config.maxDist || Math.abs(nextRatio - this.config.densityRatio) > 0.01) {
      this.config = { maxDist: nextDist, densityRatio: nextRatio };
      this.cullAccum = 999;
      this.lastRefX = Number.NaN;
    }
  }

  public clear() {
    for (const m of this.plantMeshes.values()) {
      this.group.remove(m);
      m.dispose();
    }
    this.plantMeshes.clear();

    const containerMeshes = [this.potMesh, this.potSoilMesh, this.bedFrameMesh, this.bedSoilMesh];
    for (const m of containerMeshes) {
      if (m) {
        this.group.remove(m);
        m.dispose();
      }
    }
    this.potMesh = null;
    this.potSoilMesh = null;
    this.bedFrameMesh = null;
    this.bedSoilMesh = null;
    this.records = [];
    this.lastRefX = Number.NaN;
    this.lastRefZ = Number.NaN;
    this.cullAccum = 999;
  }

  public addPlant(rec: Omit<GardenInstanceRecord, 'plantBaseY'>) {
    const plantBaseY = rec.container === 'pot' ? 0.34 : rec.container === 'bedengan' ? 0.24 : 0;
    this.records.push({ ...rec, plantBaseY });
  }

  public finalize(refX = 0, refZ = 0) {
    const prevRecords = this.records;
    this.clear();
    this.records = prevRecords;

    const plantCounts: Record<GardenPlantKind, number> = {
      rumput: 0,
      kembang_sepatu: 0,
      bougenville: 0,
      melati: 0,
    };
    let potCount = 0;
    let bedCount = 0;

    for (const r of this.records) {
      plantCounts[r.plant] += 1;
      if (r.container === 'pot') potCount += 1;
      if (r.container === 'bedengan') bedCount += 1;
    }

    for (const kind of PLANT_KINDS) {
      const cnt = plantCounts[kind];
      if (cnt <= 0) continue;
      const mesh = new THREE.InstancedMesh(this.plantGeos[kind], this.plantMats[kind], cnt);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
      this.plantMeshes.set(kind, mesh);
    }

    if (potCount > 0) {
      this.potMesh = new THREE.InstancedMesh(this.potGeo, this.potMat, potCount);
      this.potSoilMesh = new THREE.InstancedMesh(this.potSoilGeo, this.soilMat, potCount);
      this.potMesh.receiveShadow = true;
      this.potSoilMesh.receiveShadow = true;
      this.potMesh.frustumCulled = false;
      this.potSoilMesh.frustumCulled = false;
      this.potMesh.count = 0;
      this.potSoilMesh.count = 0;
      this.group.add(this.potMesh, this.potSoilMesh);
    }

    if (bedCount > 0) {
      this.bedFrameMesh = new THREE.InstancedMesh(this.bedFrameGeo, this.bedFrameMat, bedCount);
      this.bedSoilMesh = new THREE.InstancedMesh(this.bedSoilGeo, this.soilMat, bedCount);
      this.bedFrameMesh.receiveShadow = true;
      this.bedSoilMesh.receiveShadow = true;
      this.bedFrameMesh.frustumCulled = false;
      this.bedSoilMesh.frustumCulled = false;
      this.bedFrameMesh.count = 0;
      this.bedSoilMesh.count = 0;
      this.group.add(this.bedFrameMesh, this.bedSoilMesh);
    }

    this.refreshCulling(refX, refZ);
  }

  public update(elapsedSec: number, refX: number, refZ: number, dt: number, windKmh = 12) {
    this.windUniforms.uTime.value = elapsedSec;
    this.windUniforms.uWindStrength.value = THREE.MathUtils.clamp(
      0.45 + (windKmh / 26) * 1.1,
      0.4,
      1.9
    );

    this.cullAccum += dt;
    const movedSq =
      (refX - this.lastRefX) * (refX - this.lastRefX) +
      (refZ - this.lastRefZ) * (refZ - this.lastRefZ);

    if (this.cullAccum >= 0.25 && (movedSq > 1.2 || Number.isNaN(this.lastRefX))) {
      this.refreshCulling(refX, refZ);
    }
  }

  private refreshCulling(refX: number, refZ: number) {
    this.cullAccum = 0;
    this.lastRefX = refX;
    this.lastRefZ = refZ;

    const maxSq = this.config.maxDist * this.config.maxDist;
    const limit = Math.max(0, Math.round(this.records.length * this.config.densityRatio));

    const pIdx: Record<GardenPlantKind, number> = {
      rumput: 0,
      kembang_sepatu: 0,
      bougenville: 0,
      melati: 0,
    };
    let potIdx = 0;
    let bedIdx = 0;

    for (let i = 0; i < limit; i++) {
      const r = this.records[i];
      const dx = r.x - refX;
      const dz = r.z - refZ;
      if (dx * dx + dz * dz > maxSq) continue;

      _dummyQuat.setFromAxisAngle(_yAxis, r.rotY);

      if (r.container === 'pot' && this.potMesh && this.potSoilMesh) {
        _dummyPos.set(r.x, r.y, r.z);
        _dummyScale.set(r.scale, r.scale, r.scale);
        _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
        this.potMesh.setMatrixAt(potIdx, _dummyMat);
        this.potSoilMesh.setMatrixAt(potIdx, _dummyMat);
        potIdx++;
      } else if (r.container === 'bedengan' && this.bedFrameMesh && this.bedSoilMesh) {
        _dummyPos.set(r.x, r.y, r.z);
        _dummyScale.set(r.scale, r.scale, r.scale);
        _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
        this.bedFrameMesh.setMatrixAt(bedIdx, _dummyMat);
        this.bedSoilMesh.setMatrixAt(bedIdx, _dummyMat);
        bedIdx++;
      }

      const pm = this.plantMeshes.get(r.plant);
      if (pm) {
        const k = pIdx[r.plant];
        // For bedengan, place 2 lush clumps side by side via offset? Keep single wide scaled clump for 1:1 count parity!
        const sx = r.container === 'bedengan' ? r.scale * 1.38 : r.scale;
        const sy = r.container === 'bedengan' ? r.scale * 1.12 : r.scale;
        _dummyPos.set(r.x, r.y + r.plantBaseY * r.scale, r.z);
        _dummyScale.set(sx, sy, r.scale);
        _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
        pm.setMatrixAt(k, _dummyMat);
        _dummyColor.setHex(r.tintHex);
        pm.setColorAt(k, _dummyColor);
        pIdx[r.plant] = k + 1;
      }
    }

    for (const kind of PLANT_KINDS) {
      const pm = this.plantMeshes.get(kind);
      if (!pm) continue;
      pm.count = pIdx[kind];
      pm.instanceMatrix.needsUpdate = true;
      if (pm.instanceColor) pm.instanceColor.needsUpdate = true;
    }

    if (this.potMesh && this.potSoilMesh) {
      this.potMesh.count = potIdx;
      this.potSoilMesh.count = potIdx;
      this.potMesh.instanceMatrix.needsUpdate = true;
      this.potSoilMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.bedFrameMesh && this.bedSoilMesh) {
      this.bedFrameMesh.count = bedIdx;
      this.bedSoilMesh.count = bedIdx;
      this.bedFrameMesh.instanceMatrix.needsUpdate = true;
      this.bedSoilMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose() {
    this.clear();
    for (const kind of PLANT_KINDS) {
      this.plantGeos[kind].dispose();
      this.plantMats[kind].dispose();
    }
    this.potGeo.dispose();
    this.potSoilGeo.dispose();
    this.bedFrameGeo.dispose();
    this.bedSoilGeo.dispose();
    this.potMat.dispose();
    this.bedFrameMat.dispose();
    this.soilMat.dispose();
    for (const t of this.textures) {
      t.dispose();
    }
    this.textures.length = 0;
  }
}

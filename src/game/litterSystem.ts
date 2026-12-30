import * as THREE from 'three';

export type LitterKind =
  | 'botol'
  | 'gelas'
  | 'bungkus'
  | 'kertas'
  | 'kresek'
  | 'daun_kering';

export interface LitterRecord {
  kind: LitterKind;
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  tintHex: number;
  /** 0, 1, or 2 if tied to got_1..got_3 cleanup; -1 for ambient corners/drains/trees */
  gotIndex: number;
}

export interface LitterConfig {
  maxDist: number;
  densityRatio: number;
}

const DEFAULT_CONFIG: LitterConfig = {
  maxDist: 40,
  densityRatio: 1.0,
};

const LITTER_KINDS: LitterKind[] = [
  'botol',
  'gelas',
  'bungkus',
  'kertas',
  'kresek',
  'daun_kering',
];

const _dummyPos = new THREE.Vector3();
const _dummyQuat = new THREE.Quaternion();
const _dummyEuler = new THREE.Euler();
const _dummyScale = new THREE.Vector3();
const _dummyMat = new THREE.Matrix4();
const _dummyColor = new THREE.Color();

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

/** Lying plastic water bottle (centered horizontally so it sits naturally on its side). */
function buildBotolGeo(): THREE.BufferGeometry {
  const body = new THREE.CylinderGeometry(0.045, 0.047, 0.19, 8);
  const shoulder = new THREE.CylinderGeometry(0.022, 0.045, 0.045, 8);
  shoulder.translate(0, 0.117, 0);
  const cap = new THREE.CylinderGeometry(0.024, 0.024, 0.028, 7);
  cap.translate(0, 0.15, 0);
  const merged = mergeBufferGeometries([body, shoulder, cap]);
  merged.rotateZ(Math.PI * 0.5);
  merged.translate(0, 0.045, 0);
  return merged;
}

/** Slightly tilted/lying disposable plastic drink cup with rim & lid bump. */
function buildGelasGeo(): THREE.BufferGeometry {
  const cup = new THREE.CylinderGeometry(0.056, 0.036, 0.135, 8);
  const rim = new THREE.CylinderGeometry(0.062, 0.058, 0.018, 8);
  rim.translate(0, 0.066, 0);
  const straw = new THREE.CylinderGeometry(0.006, 0.006, 0.09, 5);
  straw.rotateZ(0.28);
  straw.translate(0.012, 0.095, 0);
  const merged = mergeBufferGeometries([cup, rim, straw]);
  merged.rotateZ(Math.PI * 0.44);
  merged.translate(0, 0.052, 0);
  return merged;
}

/** Flat bowed snack wrapper / sachet lying on ground. */
function buildBungkusGeo(): THREE.BufferGeometry {
  const p = new THREE.PlaneGeometry(0.22, 0.14, 3, 2);
  const pos = p.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / 0.11;
    const ny = y / 0.07;
    const puff = Math.max(0, 1 - nx * nx * 0.85) * Math.max(0, 1 - ny * ny * 0.75) * 0.028;
    const crinkle = Math.sin(x * 38 + y * 27) * 0.007;
    pos.setZ(i, puff + crinkle);
  }
  p.rotateX(-Math.PI * 0.5);
  p.translate(0, 0.012, 0);
  p.computeVertexNormals();
  return p;
}

/** Crumpled irregular paper wad. */
function buildKertasGeo(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.075, 0);
  const rng = mulberry32(5512);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = 0.72 + rng() * 0.46;
    pos.setXYZ(i, x * k, y * k * 0.62, z * k);
  }
  g.translate(0, 0.044, 0);
  g.computeVertexNormals();
  return g;
}

/** Flattened crumpled plastic bag (kresek) resting flat on ground. */
function buildKresekGeo(): THREE.BufferGeometry {
  const body = new THREE.IcosahedronGeometry(0.135, 1);
  const pos = body.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const fold = Math.sin(x * 26) * 0.016 + Math.cos(z * 21) * 0.014;
    pos.setXYZ(i, x * 1.18, y * 0.24 + fold, z * 0.92);
  }
  body.translate(0, 0.032, 0);
  body.computeVertexNormals();

  // Subtle folded handle ear hint
  const handle = new THREE.BoxGeometry(0.11, 0.016, 0.045);
  handle.rotateY(0.25);
  handle.translate(0.135, 0.02, 0.03);
  return mergeBufferGeometries([body, handle]);
}

/** Curled dry leaf quad (alphaTest cutout, DoubleSide). */
function buildDaunKeringGeo(): THREE.BufferGeometry {
  const p = new THREE.PlaneGeometry(0.2, 0.14, 2, 2);
  const pos = p.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const curl = (x * x) * 1.4 + (y * y) * 1.1;
    pos.setZ(i, curl);
  }
  p.rotateX(-Math.PI * 0.5);
  p.translate(0, 0.014, 0);
  p.computeVertexNormals();
  return p;
}

function makeBotolTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  // Soft light-aqua translucent-look plastic + crisp label band
  ctx.fillStyle = '#cbe4f5';
  ctx.fillRect(0, 0, 128, 128);
  // Subtle horizontal bottle ribs
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(0, 18, 128, 6);
  ctx.fillRect(0, 32, 128, 6);
  ctx.fillRect(0, 96, 128, 8);
  // Label band in middle
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(0, 48, 128, 36);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(14, 58, 48, 14);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(72, 60, 34, 10);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

function makeBungkusTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f5f5f4';
  ctx.fillRect(0, 0, 128, 128);
  // Bright foil snack wrapper design (tinted nicely via instance color)
  ctx.fillStyle = '#facc15';
  ctx.fillRect(8, 14, 112, 100);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(8, 14, 112, 26);
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.ellipse(64, 68, 38, 22, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#78350f';
  ctx.fillRect(36, 62, 56, 12);
  // Crimped seal borders
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 10, 128);
  ctx.fillRect(118, 0, 10, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

function makeKertasTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const rng = mulberry32(6012);
  ctx.fillStyle = '#ece9df';
  ctx.fillRect(0, 0, 128, 128);
  // Faint text lines & creases
  ctx.fillStyle = '#9ca3af';
  for (let y = 16; y < 114; y += 12) {
    ctx.globalAlpha = 0.45;
    ctx.fillRect(12, y, 65 + rng() * 38, 3);
  }
  ctx.strokeStyle = '#b6b0a2';
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(rng() * 128, rng() * 128);
    ctx.lineTo(rng() * 128, rng() * 128);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

function makeDaunKeringTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.translate(size * 0.5, size * 0.5);
  ctx.beginPath();
  ctx.moveTo(-size * 0.44, 0);
  ctx.bezierCurveTo(-size * 0.22, -size * 0.34, size * 0.22, -size * 0.32, size * 0.44, 0);
  ctx.bezierCurveTo(size * 0.22, size * 0.32, -size * 0.22, size * 0.34, -size * 0.44, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(-size * 0.4, -size * 0.2, size * 0.4, size * 0.2);
  g.addColorStop(0, '#854d1e');
  g.addColorStop(0.5, '#a96a2a');
  g.addColorStop(1, '#6e3d18');
  ctx.fillStyle = g;
  ctx.fill();

  // Midrib & veins
  ctx.strokeStyle = '#562f12';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-size * 0.42, 0);
  ctx.lineTo(size * 0.4, 0);
  ctx.stroke();
  ctx.lineWidth = 1.6;
  for (let x = -28; x <= 28; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 12, -18);
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 12, 18);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

const LITTER_TINTS: Record<LitterKind, number[]> = {
  botol: [0xffffff, 0xe0f2fe, 0xecfeff, 0xfef2f2],
  gelas: [0xf1f5f9, 0xffe4e6, 0xfef3c7, 0xdbeafe],
  bungkus: [0xffffff, 0xe0f2fe, 0xfde68a, 0xdcfce7, 0xfce7f3],
  kertas: [0xffffff, 0xf5f5dc, 0xe7e5e4, 0xfefce8],
  kresek: [0x27272a, 0xdc2626, 0xe5e7eb, 0x2563eb, 0xf59e0b],
  daun_kering: [0xffffff, 0xd69e63, 0xb87333, 0xcaa472, 0x9c6644],
};

export class InstancedLitterSystem {
  public readonly group = new THREE.Group();

  private readonly textures: THREE.Texture[] = [];
  private readonly geos: Record<LitterKind, THREE.BufferGeometry>;
  private readonly mats: Record<LitterKind, THREE.MeshStandardMaterial>;
  private meshes = new Map<LitterKind, THREE.InstancedMesh>();
  private records: LitterRecord[] = [];
  private gotCleaned: boolean[] = [false, false, false];
  private config: LitterConfig = { ...DEFAULT_CONFIG };
  private cullAccum = 999;
  private lastRefX = Number.NaN;
  private lastRefZ = Number.NaN;

  constructor(maxAnisotropy: number) {
    this.group.name = 'InstancedLitterSystem';

    const botolTex = makeBotolTexture(maxAnisoOrDefault(maxAnisotropy));
    const bungkusTex = makeBungkusTexture(maxAnisoOrDefault(maxAnisotropy));
    const kertasTex = makeKertasTexture(maxAnisoOrDefault(maxAnisotropy));
    const daunTex = makeDaunKeringTexture(maxAnisoOrDefault(maxAnisotropy));
    this.textures.push(botolTex, bungkusTex, kertasTex, daunTex);

    this.geos = {
      botol: buildBotolGeo(),
      gelas: buildGelasGeo(),
      bungkus: buildBungkusGeo(),
      kertas: buildKertasGeo(),
      kresek: buildKresekGeo(),
      daun_kering: buildDaunKeringGeo(),
    };

    this.mats = {
      botol: new THREE.MeshStandardMaterial({
        map: botolTex,
        roughness: 0.28,
        metalness: 0.05,
      }),
      gelas: new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.34,
        metalness: 0.04,
      }),
      bungkus: new THREE.MeshStandardMaterial({
        map: bungkusTex,
        roughness: 0.42,
        metalness: 0.14,
        side: THREE.DoubleSide,
      }),
      kertas: new THREE.MeshStandardMaterial({
        map: kertasTex,
        roughness: 0.92,
        metalness: 0.0,
      }),
      kresek: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.48,
        metalness: 0.02,
      }),
      daun_kering: new THREE.MeshStandardMaterial({
        map: daunTex,
        alphaTest: 0.45,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.88,
        metalness: 0.0,
      }),
    };
  }

  public setConfig(cfg: Partial<LitterConfig>) {
    const nextDist = cfg.maxDist ?? this.config.maxDist;
    const nextRatio = THREE.MathUtils.clamp(cfg.densityRatio ?? this.config.densityRatio, 0.1, 1.0);
    if (nextDist !== this.config.maxDist || Math.abs(nextRatio - this.config.densityRatio) > 0.01) {
      this.config = { maxDist: nextDist, densityRatio: nextRatio };
      this.cullAccum = 999;
      this.lastRefX = Number.NaN;
    }
  }

  public setGotCleaned(cleaned: boolean[]) {
    let changed = false;
    for (let i = 0; i < 3; i++) {
      const next = Boolean(cleaned[i]);
      if (Boolean(this.gotCleaned[i]) !== next) {
        this.gotCleaned[i] = next;
        changed = true;
      }
    }
    if (changed) {
      this.cullAccum = 999;
      this.lastRefX = Number.NaN;
    }
  }

  public clear() {
    for (const m of this.meshes.values()) {
      this.group.remove(m);
      m.dispose();
    }
    this.meshes.clear();
    this.records = [];
    this.lastRefX = Number.NaN;
    this.lastRefZ = Number.NaN;
    this.cullAccum = 999;
  }

  public addItem(rec: LitterRecord) {
    this.records.push(rec);
  }

  /**
   * Scatter realistic lying litter inside & around a Got/Saluran Air spot.
   * All items tagged with gotIndex so they vanish cleanly when that got is cleaned!
   */
  public scatterGotCluster(
    gotIndex: number,
    cx: number,
    cz: number,
    rotY: number,
    count = 20
  ) {
    const rng = mulberry32(7100 + gotIndex * 919);
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);

    for (let i = 0; i < count; i++) {
      const kind = LITTER_KINDS[i % LITTER_KINDS.length];
      // Concentrate along the 3.4m x 0.75m drain channel + spilling onto its concrete edges
      const lx = (rng() - 0.5) * 3.5;
      const lz = (rng() - 0.5) * (rng() > 0.35 ? 0.76 : 1.38);
      const wx = cx + lx * cos + lz * sin;
      const wz = cz - lx * sin + lz * cos;
      const inWater = Math.abs(lz) <= 0.38;
      const baseY = inWater ? 0.105 : 0.088;
      const tints = LITTER_TINTS[kind];

      this.addItem({
        kind,
        x: wx,
        y: baseY,
        z: wz,
        rotX: (rng() - 0.5) * 0.22,
        rotY: rng() * Math.PI * 2,
        rotZ: (rng() - 0.5) * 0.22,
        scale: (kind === 'daun_kering' ? 0.95 : 0.9) + rng() * 0.45,
        tintHex: tints[Math.floor(rng() * tints.length)],
        gotIndex,
      });
    }
  }

  /**
   * Scatter ambient lying litter (heavy on corners, curbs, drains & dry leaves under trees).
   */
  public scatterCornerCluster(cx: number, cz: number, radius: number, count: number, seed: number, leafBias = false) {
    const rng = mulberry32(seed);
    for (let i = 0; i < count; i++) {
      let kind: LitterKind;
      if (leafBias && rng() < 0.62) {
        kind = 'daun_kering';
      } else {
        kind = LITTER_KINDS[Math.floor(rng() * LITTER_KINDS.length)];
      }
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * radius;
      const tints = LITTER_TINTS[kind];
      this.addItem({
        kind,
        x: cx + Math.cos(a) * d,
        y: 0.008 + rng() * 0.012,
        z: cz + Math.sin(a) * d,
        rotX: (rng() - 0.5) * 0.16,
        rotY: rng() * Math.PI * 2,
        rotZ: (rng() - 0.5) * 0.16,
        scale: 0.85 + rng() * 0.48,
        tintHex: tints[Math.floor(rng() * tints.length)],
        gotIndex: -1,
      });
    }
  }

  public finalize(refX = 0, refZ = 0) {
    const prev = this.records;
    this.clear();
    this.records = prev;

    const counts: Record<LitterKind, number> = {
      botol: 0,
      gelas: 0,
      bungkus: 0,
      kertas: 0,
      kresek: 0,
      daun_kering: 0,
    };
    for (const r of this.records) {
      counts[r.kind] += 1;
    }

    for (const kind of LITTER_KINDS) {
      const cnt = counts[kind];
      if (cnt <= 0) continue;
      const mesh = new THREE.InstancedMesh(this.geos[kind], this.mats[kind], cnt);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
      this.meshes.set(kind, mesh);
    }

    this.refreshCulling(refX, refZ);
  }

  public update(refX: number, refZ: number, dt: number) {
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
    const densityLimit = this.config.densityRatio;

    const idx: Record<LitterKind, number> = {
      botol: 0,
      gelas: 0,
      bungkus: 0,
      kertas: 0,
      kresek: 0,
      daun_kering: 0,
    };

    for (let i = 0; i < this.records.length; i++) {
      const r = this.records[i];
      // Always hide litter inside a cleaned got
      if (r.gotIndex >= 0 && this.gotCleaned[r.gotIndex]) continue;
      // Scale ambient litter count smoothly by densityRatio (keep task got litter visible unless cleaned)
      if (r.gotIndex < 0 && (i % 10) / 10 >= densityLimit) continue;

      const dx = r.x - refX;
      const dz = r.z - refZ;
      if (dx * dx + dz * dz > maxSq) continue;

      const mesh = this.meshes.get(r.kind);
      if (!mesh) continue;

      const k = idx[r.kind];
      _dummyPos.set(r.x, r.y, r.z);
      _dummyEuler.set(r.rotX, r.rotY, r.rotZ);
      _dummyQuat.setFromEuler(_dummyEuler);
      _dummyScale.set(r.scale, r.scale, r.scale);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      mesh.setMatrixAt(k, _dummyMat);
      _dummyColor.setHex(r.tintHex);
      mesh.setColorAt(k, _dummyColor);
      idx[r.kind] = k + 1;
    }

    for (const kind of LITTER_KINDS) {
      const mesh = this.meshes.get(kind);
      if (!mesh) continue;
      mesh.count = idx[kind];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose() {
    this.clear();
    for (const kind of LITTER_KINDS) {
      this.geos[kind].dispose();
      this.mats[kind].dispose();
    }
    for (const t of this.textures) {
      t.dispose();
    }
    this.textures.length = 0;
  }
}

function maxAnisoOrDefault(n: number): number {
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

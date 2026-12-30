import * as THREE from 'three';

export type TreeSpecies = 'mangga' | 'ketapang' | 'trembesi' | 'kelapa' | 'pisang';

export interface TreeInstanceRecord {
  id: string;
  species: TreeSpecies;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  seed: number;
  tintHex: number;
}

export interface TreeLodConfig {
  nearDist: number;
  farDist: number;
  castShadow: boolean;
}

const DEFAULT_LOD: TreeLodConfig = {
  nearDist: 48,
  farDist: 175,
  castShadow: true,
};

const ALL_SPECIES: TreeSpecies[] = ['mangga', 'ketapang', 'trembesi', 'kelapa', 'pisang'];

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

function hashId(seed: number, n: number): number {
  const s = Math.sin((seed + 1) * 12.9898 + n * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Pure Three.js BufferGeometry merger for indexed or non-indexed geos with position/normal/uv.
 */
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

function createCurvedTaperedBranch(
  points: THREE.Vector3[],
  rBottom: number,
  rTop: number,
  tubularSegs: number,
  radialSegs: number
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);

  const vertCount = (tubularSegs + 1) * (radialSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const center = curve.getPointAt(t);
    const radius = rBottom + (rTop - rBottom) * Math.pow(t, 0.85);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      n.set(
        cos * N.x + sin * B.x,
        cos * N.y + sin * B.y,
        cos * N.z + sin * B.z
      ).normalize();

      v.copy(center).addScaledVector(n, radius);

      const idx = i * (radialSegs + 1) + j;
      positions[idx * 3] = v.x;
      positions[idx * 3 + 1] = v.y;
      positions[idx * 3 + 2] = v.z;

      normals[idx * 3] = n.x;
      normals[idx * 3 + 1] = n.y;
      normals[idx * 3 + 2] = n.z;

      uvs[idx * 2] = u * 1.5;
      uvs[idx * 2 + 1] = t * 2.5;
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * (radialSegs + 1) + j;
      const b = (i + 1) * (radialSegs + 1) + j;
      const c = (i + 1) * (radialSegs + 1) + (j + 1);
      const d = i * (radialSegs + 1) + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function createArchedCard(
  width: number,
  height: number,
  bendY: number,
  archDrop: number,
  segsX = 2,
  segsY = 2
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, segsX, segsY);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (width * 0.5 || 1);
    const ny = (y + height * 0.5) / (height || 1); // 0 at base, 1 at tip
    const zCurve = -nx * nx * bendY - ny * ny * archDrop;
    pos.setZ(i, zCurve);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a curved palm/banana frond whose base starts at origin (0,0,0) and arches outward along +Z.
 */
function createFrondGeometry(
  length: number,
  width: number,
  riseHeight: number,
  droopEnd: number,
  vFold: number,
  segsL = 4
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, length, 2, segsL);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = (y + length * 0.5) / length; // 0 base -> 1 tip
    const side = Math.abs(x) / (width * 0.5 || 1);
    // Gentle upward rise then parabolic droop
    const archY = Math.sin(t * Math.PI * 0.85) * riseHeight - t * t * droopEnd;
    const z = t * length;
    const foldDrop = side * vFold * (0.3 + 0.7 * t);
    pos.setXYZ(i, x, archY - foldDrop, z);
    uv.setY(i, t);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeBarkTexture(
  kind: 'wood' | 'palm' | 'banana',
  maxAniso: number
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rng = mulberry32(kind === 'wood' ? 101 : kind === 'palm' ? 202 : 303);

  if (kind === 'wood') {
    ctx.fillStyle = '#5c4636';
    ctx.fillRect(0, 0, size, size);
    // Vertical furrows
    for (let i = 0; i < 60; i++) {
      const x = rng() * size;
      const w = 2 + rng() * 6;
      const shade = rng() > 0.45 ? '#3e2d21' : '#735944';
      ctx.fillStyle = shade;
      ctx.globalAlpha = 0.28 + rng() * 0.35;
      ctx.fillRect(x, 0, w, size);
    }
    // Cross ridges & lichen patches
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = rng() > 0.8 ? '#697252' : '#4a382b';
      ctx.globalAlpha = 0.16 + rng() * 0.22;
      ctx.beginPath();
      ctx.ellipse(rng() * size, rng() * size, 3 + rng() * 10, 4 + rng() * 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (kind === 'palm') {
    ctx.fillStyle = '#7e6f5d';
    ctx.fillRect(0, 0, size, size);
    // Ringed leaf scars
    const rings = 18;
    for (let i = 0; i < rings; i++) {
      const y = (i / rings) * size;
      ctx.fillStyle = '#56493c';
      ctx.globalAlpha = 0.55;
      ctx.fillRect(0, y, size, 3 + rng() * 2.5);
      ctx.fillStyle = '#9b8b76';
      ctx.globalAlpha = 0.35;
      ctx.fillRect(0, y + 4, size, 2.5);
    }
    // Fine vertical fibrous grain
    for (let i = 0; i < 55; i++) {
      ctx.fillStyle = rng() > 0.5 ? '#4c4034' : '#a49682';
      ctx.globalAlpha = 0.18;
      ctx.fillRect(rng() * size, 0, 1.5, size);
    }
    ctx.globalAlpha = 1;
  } else {
    // Banana fibrous pseudostem
    const g = ctx.createLinearGradient(0, 0, size, 0);
    g.addColorStop(0, '#5a6e38');
    g.addColorStop(0.5, '#728945');
    g.addColorStop(1, '#526532');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = rng() > 0.72 ? '#7d6847' : '#3f5026';
      ctx.globalAlpha = 0.22 + rng() * 0.2;
      ctx.fillRect(rng() * size, rng() * size * 0.2, 2 + rng() * 5, size);
    }
    // Dry sheath patches near bottom
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = '#8b6f47';
      ctx.globalAlpha = 0.25;
      ctx.fillRect(rng() * size, size * (0.62 + rng() * 0.35), 14 + rng() * 20, 16 + rng() * 22);
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

function drawPointedLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  wid: number,
  angle: number,
  fill: string,
  veinColor: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, -len * 0.5);
  ctx.bezierCurveTo(wid * 0.75, -len * 0.22, wid * 0.72, len * 0.26, 0, len * 0.5);
  ctx.bezierCurveTo(-wid * 0.72, len * 0.26, -wid * 0.75, -len * 0.22, 0, -len * 0.5);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.strokeStyle = veinColor;
  ctx.lineWidth = Math.max(0.8, wid * 0.08);
  ctx.beginPath();
  ctx.moveTo(0, -len * 0.44);
  ctx.lineTo(0, len * 0.44);
  ctx.stroke();
  ctx.restore();
}

function makeLeafClusterTexture(
  species: TreeSpecies,
  maxAniso: number
): THREE.CanvasTexture {
  const size = species === 'kelapa' || species === 'pisang' ? 512 : 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  if (species === 'mangga') {
    const rng = mulberry32(4101);
    const palette = ['#265322', '#2f6528', '#3c7a30', '#4c8e36', '#5ea13e', '#769f3b'];
    // Small inner twig lines
    ctx.strokeStyle = '#4e3b2a';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + rng() * 0.4;
      ctx.beginPath();
      ctx.moveTo(size * 0.5, size * 0.5);
      ctx.lineTo(size * 0.5 + Math.cos(ang) * size * 0.26, size * 0.5 + Math.sin(ang) * size * 0.26);
      ctx.stroke();
    }
    // Dense glossy lanceolate mango leaves
    for (let i = 0; i < 58; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = Math.pow(rng(), 0.72) * size * 0.34;
      const lx = size * 0.5 + Math.cos(ang) * dist;
      const ly = size * 0.5 + Math.sin(ang) * dist;
      const len = 34 + rng() * 26;
      const wid = 13 + rng() * 9;
      const col = palette[Math.floor(rng() * palette.length)];
      drawPointedLeaf(ctx, lx, ly, len, wid, ang + (rng() - 0.5) * 0.9, col, 'rgba(170,220,120,0.45)');
    }
  } else if (species === 'ketapang') {
    const rng = mulberry32(5202);
    const palette = ['#356426', '#44792e', '#568d35', '#689e3b', '#879f34', '#b07b32'];
    // Radial broad ketapang rosettes
    ctx.strokeStyle = '#5c4632';
    ctx.lineWidth = 3.5;
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2 + rng() * 0.3;
      ctx.beginPath();
      ctx.moveTo(size * 0.5, size * 0.5);
      ctx.lineTo(size * 0.5 + Math.cos(ang) * size * 0.22, size * 0.5 + Math.sin(ang) * size * 0.22);
      ctx.stroke();
    }
    for (let i = 0; i < 38; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = Math.pow(rng(), 0.65) * size * 0.32;
      const lx = size * 0.5 + Math.cos(ang) * dist;
      const ly = size * 0.5 + Math.sin(ang) * dist;
      const len = 38 + rng() * 24;
      const wid = 24 + rng() * 14;
      const isWarmAccent = rng() > 0.88;
      const col = isWarmAccent ? '#b66f2f' : palette[Math.floor(rng() * (palette.length - 1))];
      drawPointedLeaf(ctx, lx, ly, len, wid, ang + (rng() - 0.5) * 0.5, col, 'rgba(205,220,125,0.4)');
    }
  } else if (species === 'trembesi') {
    const rng = mulberry32(6303);
    const palette = ['#2a5627', '#356a2e', '#447d35', '#558f3d', '#67a048'];
    // Airy feathery bipinnate clusters with dappled sky gaps
    for (let b = 0; b < 14; b++) {
      const ang = (b / 14) * Math.PI * 2 + rng() * 0.35;
      const dist = (0.14 + rng() * 0.26) * size;
      const sx = size * 0.5 + Math.cos(ang) * dist * 0.45;
      const sy = size * 0.5 + Math.sin(ang) * dist * 0.45;
      const ex = size * 0.5 + Math.cos(ang) * (dist + size * 0.14);
      const ey = size * 0.5 + Math.sin(ang) * (dist + size * 0.14);
      ctx.strokeStyle = '#4e3c2c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      const count = 8;
      for (let k = 0; k < count; k++) {
        const t = k / Math.max(1, count - 1);
        const px = sx + (ex - sx) * t;
        const py = sy + (ey - sy) * t;
        const perp = ang + Math.PI * 0.5;
        for (const sgn of [-1, 1]) {
          const lx = px + Math.cos(perp) * sgn * (9 + rng() * 6);
          const ly = py + Math.sin(perp) * sgn * (9 + rng() * 6);
          const col = palette[Math.floor(rng() * palette.length)];
          drawPointedLeaf(ctx, lx, ly, 15 + rng() * 8, 9 + rng() * 5, perp * sgn * 0.15 + ang, col, 'rgba(170,215,130,0.35)');
        }
      }
    }
  } else if (species === 'kelapa') {
    const rng = mulberry32(7404);
    const cx = size * 0.5;
    // Central rachis (base y=size bottom -> tip y=0 top because uv.y=0 at base -> 1 at tip)
    ctx.strokeStyle = '#6f8532';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.99);
    ctx.lineTo(cx, size * 0.05);
    ctx.stroke();

    const palette = ['#2d6326', '#3a782f', '#4b8d37', '#5ea142', '#70ad49'];
    const pairs = 28;
    for (let i = 0; i < pairs; i++) {
      const t = i / (pairs - 1); // 0 bottom (base) -> 1 top (tip)
      const y = size * (0.94 - t * 0.87);
      const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI);
      const bladeLen = size * (0.09 + 0.39 * envelope);
      for (const side of [-1, 1]) {
        const droop = (0.38 - t * 0.25) * side;
        ctx.save();
        ctx.translate(cx, y);
        ctx.rotate(side * (Math.PI * 0.44 - t * 0.26) + droop * 0.08);
        ctx.beginPath();
        ctx.moveTo(0, -4);
        ctx.quadraticCurveTo(side * bladeLen * 0.52, -13, side * bladeLen, 2 + t * 2);
        ctx.quadraticCurveTo(side * bladeLen * 0.48, 9, 0, 5);
        ctx.closePath();
        ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
        ctx.fill();

        ctx.strokeStyle = 'rgba(182,224,116,0.42)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(side * bladeLen * 0.86, 0);
        ctx.stroke();
        ctx.restore();
      }
    }
  } else {
    // Pisang: broad glossy leaf blade with authentic wind-split notches
    const rng = mulberry32(8505);
    const cx = size * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.96);
    ctx.bezierCurveTo(cx - size * 0.4, size * 0.82, cx - size * 0.42, size * 0.2, cx, size * 0.03);
    ctx.bezierCurveTo(cx + size * 0.42, size * 0.2, cx + size * 0.4, size * 0.82, cx, size * 0.96);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, size * 0.05, size, size * 0.9);
    g.addColorStop(0, '#4f9132');
    g.addColorStop(0.5, '#65aa3b');
    g.addColorStop(1, '#3f7c29');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.clip();

    // Parallel side veins
    ctx.strokeStyle = 'rgba(180,224,110,0.34)';
    ctx.lineWidth = 2.5;
    for (let y = size * 0.1; y < size * 0.92; y += 16) {
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(cx - size * 0.42, y - 16);
      ctx.moveTo(cx, y);
      ctx.lineTo(cx + size * 0.42, y - 16);
      ctx.stroke();
    }

    // Center pale midrib
    ctx.strokeStyle = '#97c454';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.98);
    ctx.lineTo(cx, size * 0.04);
    ctx.stroke();
    ctx.restore();

    // Cut realistic wind-split notches with destination-out
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const y = size * (0.18 + rng() * 0.62);
      const cutDepth = size * (0.12 + rng() * 0.16);
      const gap = 8 + rng() * 14;
      ctx.beginPath();
      ctx.moveTo(cx + side * size * 0.46, y - gap * 0.6);
      ctx.lineTo(cx + side * (size * 0.42 - cutDepth), y + 4);
      ctx.lineTo(cx + side * size * 0.46, y + gap * 0.7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a lightweight 256×256 alpha-cutout billboard impostor for distant LOD.
 */
function makeImpostorTexture(
  species: TreeSpecies,
  maxAniso: number
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  const rng = mulberry32(9000 + ALL_SPECIES.indexOf(species) * 131);
  const cx = size * 0.5;

  if (species === 'mangga') {
    // Trunk + fork
    ctx.fillStyle = '#5a4332';
    ctx.beginPath();
    ctx.moveTo(cx - 12, size - 4);
    ctx.lineTo(cx + 12, size - 4);
    ctx.lineTo(cx + 6, size * 0.52);
    ctx.lineTo(cx - 6, size * 0.52);
    ctx.closePath();
    ctx.fill();
    // Rounded dense canopy
    const palette = ['#2a5824', '#376f2c', '#488835', '#5da03f'];
    for (let i = 0; i < 42; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.pow(rng(), 0.6) * 58;
      const px = cx + Math.cos(a) * d;
      const py = size * 0.36 + Math.sin(a) * d * 0.78;
      ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
      ctx.beginPath();
      ctx.ellipse(px, py, 16 + rng() * 14, 12 + rng() * 10, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (species === 'ketapang') {
    ctx.fillStyle = '#5d4736';
    ctx.fillRect(cx - 7, size * 0.16, 14, size * 0.82);
    // 3 horizontal pagoda tiers
    const tiers = [
      { y: size * 0.56, rx: 94, ry: 20 },
      { y: size * 0.37, rx: 72, ry: 17 },
      { y: size * 0.21, rx: 46, ry: 14 },
    ];
    const palette = ['#356627', '#4a8130', '#5e9539', '#8a9c36'];
    for (const tier of tiers) {
      for (let i = 0; i < 20; i++) {
        const px = cx + (rng() - 0.5) * tier.rx * 1.8;
        const py = tier.y + (rng() - 0.5) * tier.ry;
        ctx.fillStyle = rng() > 0.9 ? '#ad702f' : palette[Math.floor(rng() * palette.length)];
        ctx.beginPath();
        ctx.ellipse(px, py, 14 + rng() * 14, 7 + rng() * 6, (rng() - 0.5) * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (species === 'trembesi') {
    ctx.fillStyle = '#554030';
    ctx.beginPath();
    ctx.moveTo(cx - 15, size - 4);
    ctx.lineTo(cx + 15, size - 4);
    ctx.lineTo(cx + 8, size * 0.44);
    ctx.lineTo(cx - 8, size * 0.44);
    ctx.closePath();
    ctx.fill();
    // V-branches
    ctx.strokeStyle = '#554030';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.56);
    ctx.lineTo(cx - 56, size * 0.32);
    ctx.moveTo(cx, size * 0.54);
    ctx.lineTo(cx + 58, size * 0.3);
    ctx.stroke();
    // Wide umbrella canopy
    const palette = ['#2a5627', '#3a7230', '#4f8a39', '#67a047'];
    for (let i = 0; i < 54; i++) {
      const a = rng() * Math.PI * 2;
      const dx = Math.cos(a) * Math.pow(rng(), 0.55) * 102;
      const dy = Math.sin(a) * Math.pow(rng(), 0.65) * 38;
      ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
      ctx.beginPath();
      ctx.ellipse(cx + dx, size * 0.28 + dy, 16 + rng() * 14, 9 + rng() * 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (species === 'kelapa') {
    // Slender curved ringed trunk
    ctx.strokeStyle = '#7e6f5d';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 10, size - 4);
    ctx.quadraticCurveTo(cx + 18, size * 0.55, cx + 4, size * 0.24);
    ctx.stroke();
    // Arching fronds
    const crownX = cx + 4;
    const crownY = size * 0.24;
    const frondAngles = [-2.55, -2.05, -1.5, -0.85, -0.35, 0.22, 0.68, 2.75];
    ctx.lineWidth = 8;
    frondAngles.forEach((ang, idx) => {
      const len = 58 + (idx % 2) * 18;
      ctx.strokeStyle = idx % 2 === 0 ? '#3f7d2e' : '#58973a';
      ctx.beginPath();
      ctx.moveTo(crownX, crownY);
      ctx.quadraticCurveTo(
        crownX + Math.cos(ang) * len * 0.6,
        crownY + Math.sin(ang) * len * 0.5 - 12,
        crownX + Math.cos(ang) * len,
        crownY + Math.sin(ang) * len + 26
      );
      ctx.stroke();
    });
  } else {
    // Pisang silhouette
    ctx.fillStyle = '#62783c';
    ctx.fillRect(cx - 9, size * 0.42, 18, size * 0.56);
    const frondAngles = [-2.6, -2.0, -1.2, -0.5, 0.1, 2.9];
    frondAngles.forEach((ang, idx) => {
      ctx.save();
      ctx.translate(cx, size * 0.44);
      ctx.rotate(ang);
      ctx.fillStyle = idx % 2 === 0 ? '#509233' : '#68ad3d';
      ctx.beginPath();
      ctx.ellipse(42, 0, 44, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

interface SpeciesGeos {
  wood: THREE.BufferGeometry;
  leaf: THREE.BufferGeometry;
  impostor: THREE.BufferGeometry;
}

function buildImpostorCrossGeo(width: number, height: number): THREE.BufferGeometry {
  const p1 = new THREE.PlaneGeometry(width, height);
  p1.translate(0, height * 0.5, 0);
  const p2 = new THREE.PlaneGeometry(width, height);
  p2.rotateY(Math.PI * 0.5);
  p2.translate(0, height * 0.5, 0);
  return mergeBufferGeometries([p1, p2]);
}

function buildManggaGeos(): SpeciesGeos {
  const woodParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];

  // Rooted trunk
  woodParts.push(
    createCurvedTaperedBranch(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.06, 1.1, -0.04),
        new THREE.Vector3(-0.04, 2.55, 0.05),
      ],
      0.32,
      0.16,
      5,
      6
    )
  );
  // 3 short buttress root flares
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    woodParts.push(
      createCurvedTaperedBranch(
        [
          new THREE.Vector3(Math.cos(a) * 0.48, 0, Math.sin(a) * 0.48),
          new THREE.Vector3(Math.cos(a) * 0.2, 0.36, Math.sin(a) * 0.2),
          new THREE.Vector3(0, 0.65, 0),
        ],
        0.13,
        0.07,
        3,
        4
      )
    );
  }

  // 4 primary spreading limbs + twigs + leaf card clusters
  const tips: THREE.Vector3[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.25;
    const len = 1.65 + (i % 2) * 0.35;
    const endY = 3.8 + (i % 2) * 0.42;
    const mid = new THREE.Vector3(Math.cos(a) * len * 0.5, 2.95, Math.sin(a) * len * 0.5);
    const tip = new THREE.Vector3(Math.cos(a) * len, endY, Math.sin(a) * len);
    woodParts.push(
      createCurvedTaperedBranch([new THREE.Vector3(0, 2.15, 0), mid, tip], 0.14, 0.055, 4, 5)
    );
    tips.push(tip);

    // Secondary twig
    const a2 = a + (i % 2 === 0 ? 0.55 : -0.55);
    const tip2 = new THREE.Vector3(
      mid.x + Math.cos(a2) * 0.95,
      mid.y + 1.05,
      mid.z + Math.sin(a2) * 0.95
    );
    woodParts.push(createCurvedTaperedBranch([mid, tip2], 0.07, 0.03, 2, 4));
    tips.push(tip2);
  }
  tips.push(new THREE.Vector3(0, 4.65, 0));

  tips.forEach((tip, idx) => {
    const s = 1.85 + (idx % 3) * 0.25;
    for (let k = 0; k < 2; k++) {
      const card = createArchedCard(s, s * 0.92, 0.28, 0.18, 2, 2);
      card.rotateX((k === 0 ? -0.35 : 0.32) + ((idx % 3) - 1) * 0.12);
      card.rotateY(idx * 1.17 + k * Math.PI * 0.52);
      card.translate(tip.x, tip.y + 0.1, tip.z);
      leafParts.push(card);
    }
  });

  return {
    wood: mergeBufferGeometries(woodParts),
    leaf: mergeBufferGeometries(leafParts),
    impostor: buildImpostorCrossGeo(5.4, 5.8),
  };
}

function buildKetapangGeos(): SpeciesGeos {
  const woodParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];

  // Tall straight trunk
  woodParts.push(
    createCurvedTaperedBranch(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.02, 2.8, 0.02),
        new THREE.Vector3(0, 5.65, 0),
      ],
      0.24,
      0.07,
      5,
      6
    )
  );

  // 3 signature horizontal pagoda tiers
  const tiers = [
    { y: 2.95, r: 2.45, count: 5, cardS: 2.1 },
    { y: 4.3, r: 1.95, count: 5, cardS: 1.8 },
    { y: 5.45, r: 1.25, count: 4, cardS: 1.45 },
  ];
  tiers.forEach((tier, tIdx) => {
    for (let i = 0; i < tier.count; i++) {
      const a = (i / tier.count) * Math.PI * 2 + tIdx * 0.65;
      const tip = new THREE.Vector3(Math.cos(a) * tier.r, tier.y + 0.12, Math.sin(a) * tier.r);
      woodParts.push(
        createCurvedTaperedBranch(
          [
            new THREE.Vector3(0, tier.y - 0.12, 0),
            new THREE.Vector3(Math.cos(a) * tier.r * 0.55, tier.y - 0.02, Math.sin(a) * tier.r * 0.55),
            tip,
          ],
          0.085 - tIdx * 0.015,
          0.03,
          3,
          4
        )
      );

      // Nearly-horizontal slightly cupped leaf cluster disc
      const card = createArchedCard(tier.cardS, tier.cardS, 0.14, 0.1, 2, 2);
      card.rotateX(-Math.PI * 0.5 + 0.08);
      card.rotateY(a + 0.3);
      card.translate(
        Math.cos(a) * tier.r * 0.78,
        tier.y + 0.18 + (i % 2) * 0.08,
        Math.sin(a) * tier.r * 0.78
      );
      leafParts.push(card);
    }
  });

  // Crown cap card
  const cap = createArchedCard(1.6, 1.6, 0.18, 0.14, 2, 2);
  cap.rotateX(-Math.PI * 0.5);
  cap.translate(0, 5.75, 0);
  leafParts.push(cap);

  return {
    wood: mergeBufferGeometries(woodParts),
    leaf: mergeBufferGeometries(leafParts),
    impostor: buildImpostorCrossGeo(6.0, 6.4),
  };
}

function buildTrembesiGeos(): SpeciesGeos {
  const woodParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];

  // Thick broad trunk
  woodParts.push(
    createCurvedTaperedBranch(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(-0.08, 1.25, 0.06),
        new THREE.Vector3(0.05, 2.75, -0.04),
      ],
      0.42,
      0.24,
      5,
      6
    )
  );
  // 4 root flares
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    woodParts.push(
      createCurvedTaperedBranch(
        [
          new THREE.Vector3(Math.cos(a) * 0.68, 0, Math.sin(a) * 0.68),
          new THREE.Vector3(Math.cos(a) * 0.3, 0.45, Math.sin(a) * 0.3),
          new THREE.Vector3(0, 0.85, 0),
        ],
        0.16,
        0.09,
        3,
        4
      )
    );
  }

  // 5 wide sweeping V-branches creating iconic Javanese rain-tree umbrella
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.15;
    const mid = new THREE.Vector3(Math.cos(a) * 1.9, 3.65, Math.sin(a) * 1.9);
    const tip = new THREE.Vector3(Math.cos(a) * 3.45, 4.45 + (i % 2) * 0.25, Math.sin(a) * 3.45);
    woodParts.push(
      createCurvedTaperedBranch([new THREE.Vector3(0, 2.35, 0), mid, tip], 0.18, 0.065, 4, 5)
    );

    const aSub = a + (i % 2 === 0 ? 0.45 : -0.45);
    const subTip = new THREE.Vector3(
      mid.x + Math.cos(aSub) * 1.3,
      mid.y + 0.95,
      mid.z + Math.sin(aSub) * 1.3
    );
    woodParts.push(createCurvedTaperedBranch([mid, subTip], 0.09, 0.035, 2, 4));

    // Umbrella leaf layers along branch tip & sub-tip
    for (const [p, s] of [
      [tip, 2.65],
      [subTip, 2.25],
      [mid.clone().add(new THREE.Vector3(0, 0.85, 0)), 2.2],
    ] as Array<[THREE.Vector3, number]>) {
      const c1 = createArchedCard(s, s * 0.95, 0.24, 0.2, 2, 2);
      c1.rotateX(-Math.PI * 0.5 + 0.16);
      c1.rotateY(a + 0.2);
      c1.translate(p.x, p.y + 0.15, p.z);
      leafParts.push(c1);

      const c2 = createArchedCard(s * 0.9, s * 0.72, 0.2, 0.16, 2, 1);
      c2.rotateX(-0.28);
      c2.rotateY(a + Math.PI * 0.5);
      c2.translate(p.x, p.y - 0.1, p.z);
      leafParts.push(c2);
    }
  }

  return {
    wood: mergeBufferGeometries(woodParts),
    leaf: mergeBufferGeometries(leafParts),
    impostor: buildImpostorCrossGeo(8.2, 6.2),
  };
}

function buildKelapaGeos(): SpeciesGeos {
  const woodParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];

  // Gently curving slender ringed trunk
  const crown = new THREE.Vector3(0.42, 6.35, 0.12);
  woodParts.push(
    createCurvedTaperedBranch(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.32, 2.1, -0.08),
        new THREE.Vector3(0.62, 4.35, 0.05),
        crown,
      ],
      0.24,
      0.11,
      8,
      6
    )
  );

  // Small cluster of 3 coconuts at crown
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const nut = new THREE.SphereGeometry(0.14, 6, 5);
    nut.translate(crown.x + Math.cos(a) * 0.16, crown.y - 0.16, crown.z + Math.sin(a) * 0.16);
    woodParts.push(nut);
  }

  // 11 arching pinnate fronds in 2 whorls
  const lowerCount = 6;
  for (let i = 0; i < lowerCount; i++) {
    const a = (i / lowerCount) * Math.PI * 2;
    const frond = createFrondGeometry(3.25, 1.38, 0.65, 1.95, 0.24, 4);
    frond.rotateY(a);
    frond.translate(crown.x, crown.y - 0.02, crown.z);
    leafParts.push(frond);
  }
  const upperCount = 5;
  for (let i = 0; i < upperCount; i++) {
    const a = (i / upperCount) * Math.PI * 2 + 0.55;
    const frond = createFrondGeometry(2.75, 1.18, 1.18, 1.15, 0.2, 4);
    frond.rotateY(a);
    frond.translate(crown.x, crown.y + 0.08, crown.z);
    leafParts.push(frond);
  }

  return {
    wood: mergeBufferGeometries(woodParts),
    leaf: mergeBufferGeometries(leafParts),
    impostor: buildImpostorCrossGeo(6.2, 7.6),
  };
}

function buildPisangGeos(): SpeciesGeos {
  const woodParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];

  // Main pseudostem + smaller side sucker
  woodParts.push(
    createCurvedTaperedBranch(
      [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.03, 1.1, 0.02), new THREE.Vector3(0, 2.05, 0)],
      0.17,
      0.1,
      4,
      6
    )
  );
  woodParts.push(
    createCurvedTaperedBranch(
      [new THREE.Vector3(0.3, 0, 0.18), new THREE.Vector3(0.36, 0.65, 0.22), new THREE.Vector3(0.38, 1.15, 0.24)],
      0.1,
      0.06,
      3,
      5
    )
  );

  // 7 broad wind-split leaves on main stem
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.18;
    const len = 1.65 + (i % 2) * 0.35;
    const rise = i < 4 ? 0.58 : 0.92;
    const droop = i < 4 ? 1.15 : 0.65;
    const blade = createFrondGeometry(len, 0.78, rise, droop, 0.12, 3);
    blade.rotateY(a);
    blade.translate(0, 1.85 + (i >= 4 ? 0.18 : 0), 0);
    leafParts.push(blade);
  }
  // 3 leaves on side sucker
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.6;
    const blade = createFrondGeometry(1.15, 0.56, 0.48, 0.62, 0.09, 3);
    blade.rotateY(a);
    blade.translate(0.38, 1.05, 0.24);
    leafParts.push(blade);
  }

  return {
    wood: mergeBufferGeometries(woodParts),
    leaf: mergeBufferGeometries(leafParts),
    impostor: buildImpostorCrossGeo(3.4, 3.6),
  };
}

interface SharedWindUniforms {
  uTime: { value: number };
  uWindStrength: { value: number };
}

function attachWindSwayShader(
  mat: THREE.MeshStandardMaterial,
  sharedUniforms: SharedWindUniforms,
  swayAmp: number,
  heightStart: number,
  flutterAmp: number,
  cacheKey: string
) {
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = sharedUniforms.uTime;
    shader.uniforms.uWindStrength = sharedUniforms.uWindStrength;
    shader.uniforms.uSwayAmp = { value: swayAmp };
    shader.uniforms.uHeightStart = { value: heightStart };
    shader.uniforms.uFlutterAmp = { value: flutterAmp };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWindTime;
uniform float uWindStrength;
uniform float uSwayAmp;
uniform float uHeightStart;
uniform float uFlutterAmp;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float windPhase = 0.0;
#ifdef USE_INSTANCING
  windPhase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.51;
#endif
float hFactor = clamp((transformed.y - uHeightStart) * 0.28, 0.0, 1.35);
float gust = sin(uWindTime * 1.45 + windPhase) + 0.35 * sin(uWindTime * 2.9 + windPhase * 1.7);
float flutter = sin(uWindTime * 3.8 + windPhase * 2.3 + transformed.x * 2.1 + transformed.z * 2.1) * uFlutterAmp;
float swayAmt = (gust * uSwayAmp + flutter) * hFactor * uWindStrength;
transformed.x += swayAmt;
transformed.z += swayAmt * 0.48;`
      );
  };
}

interface SpeciesBatch {
  species: TreeSpecies;
  records: TreeInstanceRecord[];
  woodMesh: THREE.InstancedMesh;
  leafMesh: THREE.InstancedMesh;
  impostorMesh: THREE.InstancedMesh;
  lastNearKey: string;
  lastFarKey: string;
}

const SPECIES_TINTS: Record<TreeSpecies, number[]> = {
  mangga: [0xffffff, 0xe8f6cf, 0xd9efbe, 0xf2f7d4],
  ketapang: [0xffffff, 0xf3f5c9, 0xe1f0be, 0xf7e7c1],
  trembesi: [0xffffff, 0xe0f2c7, 0xd2eab5, 0xecf5d2],
  kelapa: [0xffffff, 0xe5f5c6, 0xf3f0c4, 0xd8ebb0],
  pisang: [0xffffff, 0xe4f7be, 0xd6f0a8, 0xf0f8ca],
};

export function pickTreeSpeciesFromSeed(seed: number, allowBanana = true): TreeSpecies {
  const pool: TreeSpecies[] = allowBanana
    ? ['mangga', 'ketapang', 'trembesi', 'kelapa', 'pisang']
    : ['mangga', 'ketapang', 'trembesi', 'kelapa'];
  return pool[Math.abs(Math.floor(seed)) % pool.length];
}

export class InstancedTreeSystem {
  public readonly group = new THREE.Group();
  public readonly proxyGroup = new THREE.Group();

  private readonly windUniforms: SharedWindUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 1.0 },
  };
  private readonly geos: Record<TreeSpecies, SpeciesGeos>;
  private readonly barkMats: {
    wood: THREE.MeshStandardMaterial;
    palm: THREE.MeshStandardMaterial;
    banana: THREE.MeshStandardMaterial;
  };
  private readonly leafMats: Record<TreeSpecies, THREE.MeshStandardMaterial>;
  private readonly impostorMats: Record<TreeSpecies, THREE.MeshStandardMaterial>;
  private readonly textures: THREE.Texture[] = [];
  private readonly proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  private readonly proxyGeo = new THREE.CylinderGeometry(0.42, 0.48, 3.6, 5);

  private batches = new Map<TreeSpecies, SpeciesBatch>();
  private records: TreeInstanceRecord[] = [];
  private lodConfig: TreeLodConfig = { ...DEFAULT_LOD };
  private lodAccum = 999;
  private lastLodX = Number.NaN;
  private lastLodZ = Number.NaN;

  constructor(maxAnisotropy: number) {
    this.group.name = 'InstancedTreeSystem';
    this.proxyGroup.name = 'InstancedTreeProxies';
    this.proxyGeo.translate(0, 1.8, 0);

    const woodTex = makeBarkTexture('wood', maxAnisotropy);
    const palmTex = makeBarkTexture('palm', maxAnisotropy);
    const bananaTex = makeBarkTexture('banana', maxAnisotropy);
    this.textures.push(woodTex, palmTex, bananaTex);

    this.barkMats = {
      wood: new THREE.MeshStandardMaterial({
        map: woodTex,
        roughness: 0.94,
        metalness: 0.0,
      }),
      palm: new THREE.MeshStandardMaterial({
        map: palmTex,
        roughness: 0.92,
        metalness: 0.0,
      }),
      banana: new THREE.MeshStandardMaterial({
        map: bananaTex,
        roughness: 0.82,
        metalness: 0.0,
      }),
    };

    this.geos = {
      mangga: buildManggaGeos(),
      ketapang: buildKetapangGeos(),
      trembesi: buildTrembesiGeos(),
      kelapa: buildKelapaGeos(),
      pisang: buildPisangGeos(),
    };

    const leafMats = {} as Record<TreeSpecies, THREE.MeshStandardMaterial>;
    const impostorMats = {} as Record<TreeSpecies, THREE.MeshStandardMaterial>;

    for (const sp of ALL_SPECIES) {
      const leafTex = makeLeafClusterTexture(sp, maxAnisotropy);
      const impTex = makeImpostorTexture(sp, maxAnisotropy);
      this.textures.push(leafTex, impTex);

      const leafMat = new THREE.MeshStandardMaterial({
        map: leafTex,
        alphaTest: 0.45,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: sp === 'pisang' ? 0.62 : 0.78,
        metalness: 0.0,
      });
      attachWindSwayShader(
        leafMat,
        this.windUniforms,
        sp === 'kelapa' || sp === 'pisang' ? 0.14 : 0.09,
        sp === 'pisang' ? 0.9 : 1.8,
        sp === 'pisang' ? 0.045 : 0.032,
        `tree_leaf_sway_v1_${sp}`
      );
      leafMats[sp] = leafMat;

      const impMat = new THREE.MeshStandardMaterial({
        map: impTex,
        alphaTest: 0.42,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.88,
        metalness: 0.0,
      });
      attachWindSwayShader(
        impMat,
        this.windUniforms,
        0.06,
        1.5,
        0.0,
        `tree_imp_sway_v1_${sp}`
      );
      impostorMats[sp] = impMat;
    }

    this.leafMats = leafMats;
    this.impostorMats = impostorMats;
  }

  public setLodConfig(cfg: Partial<TreeLodConfig>) {
    const nextNear = cfg.nearDist ?? this.lodConfig.nearDist;
    const nextFar = cfg.farDist ?? this.lodConfig.farDist;
    const nextShadow = cfg.castShadow ?? this.lodConfig.castShadow;
    const changed =
      nextNear !== this.lodConfig.nearDist ||
      nextFar !== this.lodConfig.farDist ||
      nextShadow !== this.lodConfig.castShadow;

    this.lodConfig = { nearDist: nextNear, farDist: nextFar, castShadow: nextShadow };

    for (const batch of this.batches.values()) {
      batch.woodMesh.castShadow = nextShadow;
      batch.leafMesh.castShadow = nextShadow;
    }
    if (changed) {
      this.lodAccum = 999;
    }
  }

  public clear() {
    for (const batch of this.batches.values()) {
      this.group.remove(batch.woodMesh, batch.leafMesh, batch.impostorMesh);
      batch.woodMesh.dispose();
      batch.leafMesh.dispose();
      batch.impostorMesh.dispose();
    }
    this.batches.clear();
    while (this.proxyGroup.children.length > 0) {
      this.proxyGroup.remove(this.proxyGroup.children[0]);
    }
    this.records = [];
    this.lastLodX = Number.NaN;
    this.lastLodZ = Number.NaN;
    this.lodAccum = 999;
  }

  /**
   * Adds a tree entry and returns a zero-draw-call invisible raycast proxy for click/demolish compatibility.
   */
  public addTree(opts: {
    id: string;
    label: string;
    species: TreeSpecies;
    x: number;
    z: number;
    scale: number;
    seed: number;
    rotY?: number;
  }): THREE.Mesh {
    const randScale = 0.88 + hashId(opts.seed, 11) * 0.28;
    const finalScale = Math.max(0.45, opts.scale * randScale);
    const rotY = opts.rotY ?? hashId(opts.seed, 17) * Math.PI * 2;
    const tints = SPECIES_TINTS[opts.species];
    const tintHex = tints[Math.floor(hashId(opts.seed, 23) * tints.length) % tints.length];

    this.records.push({
      id: opts.id,
      species: opts.species,
      x: opts.x,
      y: 0,
      z: opts.z,
      scale: finalScale,
      rotY,
      seed: opts.seed,
      tintHex,
    });

    const proxy = new THREE.Mesh(this.proxyGeo, this.proxyMat);
    proxy.position.set(opts.x, 0, opts.z);
    proxy.scale.set(finalScale, finalScale * (opts.species === 'pisang' ? 0.8 : 1.3), finalScale);
    proxy.userData = {
      buildingId: opts.id,
      targetLabel: opts.label,
      targetKind: 'tanaman_hias',
    };
    this.proxyGroup.add(proxy);
    return proxy;
  }

  public finalize(playerX = 0, playerZ = 0) {
    // Dispose old meshes only
    for (const batch of this.batches.values()) {
      this.group.remove(batch.woodMesh, batch.leafMesh, batch.impostorMesh);
      batch.woodMesh.dispose();
      batch.leafMesh.dispose();
      batch.impostorMesh.dispose();
    }
    this.batches.clear();

    const grouped = new Map<TreeSpecies, TreeInstanceRecord[]>();
    for (const rec of this.records) {
      let arr = grouped.get(rec.species);
      if (!arr) {
        arr = [];
        grouped.set(rec.species, arr);
      }
      arr.push(rec);
    }

    for (const [species, list] of grouped.entries()) {
      if (list.length === 0) continue;
      const g = this.geos[species];
      const barkMat =
        species === 'kelapa'
          ? this.barkMats.palm
          : species === 'pisang'
            ? this.barkMats.banana
            : this.barkMats.wood;

      const woodMesh = new THREE.InstancedMesh(g.wood, barkMat, list.length);
      woodMesh.castShadow = this.lodConfig.castShadow;
      woodMesh.receiveShadow = true;
      woodMesh.frustumCulled = false;
      woodMesh.count = 0;

      const leafMesh = new THREE.InstancedMesh(g.leaf, this.leafMats[species], list.length);
      leafMesh.castShadow = this.lodConfig.castShadow;
      leafMesh.receiveShadow = true;
      leafMesh.frustumCulled = false;
      leafMesh.count = 0;

      const impostorMesh = new THREE.InstancedMesh(g.impostor, this.impostorMats[species], list.length);
      impostorMesh.castShadow = false;
      impostorMesh.receiveShadow = false;
      impostorMesh.frustumCulled = false;
      impostorMesh.count = 0;

      this.group.add(woodMesh, leafMesh, impostorMesh);
      this.batches.set(species, {
        species,
        records: list,
        woodMesh,
        leafMesh,
        impostorMesh,
        lastNearKey: '',
        lastFarKey: '',
      });
    }

    this.lodAccum = 999;
    this.lastLodX = Number.NaN;
    this.lastLodZ = Number.NaN;
    this.refreshLod(playerX, playerZ);
  }

  public update(elapsedSec: number, refX: number, refZ: number, dt: number, windKmh = 12) {
    this.windUniforms.uTime.value = elapsedSec;
    // Clamp wind factor so calm weather still gently breathes & strong wind sways more vividly
    const strength = THREE.MathUtils.clamp(0.45 + (windKmh / 24) * 1.15, 0.4, 2.1);
    this.windUniforms.uWindStrength.value = strength;

    this.lodAccum += dt;
    const movedSq =
      (refX - this.lastLodX) * (refX - this.lastLodX) +
      (refZ - this.lastLodZ) * (refZ - this.lastLodZ);

    if (this.lodAccum >= 0.25 && (movedSq > 1.5 || Number.isNaN(this.lastLodX))) {
      this.refreshLod(refX, refZ);
    }
  }

  private refreshLod(refX: number, refZ: number) {
    this.lodAccum = 0;
    this.lastLodX = refX;
    this.lastLodZ = refZ;

    const nearSq = this.lodConfig.nearDist * this.lodConfig.nearDist;
    const farSq = this.lodConfig.farDist * this.lodConfig.farDist;

    for (const batch of this.batches.values()) {
      const nearIndices: number[] = [];
      const farIndices: number[] = [];

      for (let i = 0; i < batch.records.length; i++) {
        const r = batch.records[i];
        const dx = r.x - refX;
        const dz = r.z - refZ;
        const d2 = dx * dx + dz * dz;
        if (d2 <= nearSq) {
          nearIndices.push(i);
        } else if (d2 <= farSq) {
          farIndices.push(i);
        }
      }

      const nearKey = nearIndices.join(',');
      if (nearKey !== batch.lastNearKey) {
        batch.lastNearKey = nearKey;
        batch.woodMesh.count = nearIndices.length;
        batch.leafMesh.count = nearIndices.length;
        for (let k = 0; k < nearIndices.length; k++) {
          const r = batch.records[nearIndices[k]];
          _dummyPos.set(r.x, r.y, r.z);
          _dummyQuat.setFromAxisAngle(_yAxis, r.rotY);
          _dummyScale.set(r.scale, r.scale, r.scale);
          _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
          batch.woodMesh.setMatrixAt(k, _dummyMat);
          batch.leafMesh.setMatrixAt(k, _dummyMat);
          _dummyColor.setHex(r.tintHex);
          batch.leafMesh.setColorAt(k, _dummyColor);
        }
        batch.woodMesh.instanceMatrix.needsUpdate = true;
        batch.leafMesh.instanceMatrix.needsUpdate = true;
        if (batch.leafMesh.instanceColor) batch.leafMesh.instanceColor.needsUpdate = true;
      }

      const farKey = farIndices.join(',');
      if (farKey !== batch.lastFarKey) {
        batch.lastFarKey = farKey;
        batch.impostorMesh.count = farIndices.length;
        for (let k = 0; k < farIndices.length; k++) {
          const r = batch.records[farIndices[k]];
          _dummyPos.set(r.x, r.y, r.z);
          _dummyQuat.setFromAxisAngle(_yAxis, r.rotY);
          _dummyScale.set(r.scale, r.scale, r.scale);
          _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
          batch.impostorMesh.setMatrixAt(k, _dummyMat);
          _dummyColor.setHex(r.tintHex);
          batch.impostorMesh.setColorAt(k, _dummyColor);
        }
        batch.impostorMesh.instanceMatrix.needsUpdate = true;
        if (batch.impostorMesh.instanceColor) batch.impostorMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  public dispose() {
    this.clear();
    for (const sp of ALL_SPECIES) {
      this.geos[sp].wood.dispose();
      this.geos[sp].leaf.dispose();
      this.geos[sp].impostor.dispose();
      this.leafMats[sp].dispose();
      this.impostorMats[sp].dispose();
    }
    this.barkMats.wood.dispose();
    this.barkMats.palm.dispose();
    this.barkMats.banana.dispose();
    this.proxyGeo.dispose();
    this.proxyMat.dispose();
    for (const t of this.textures) {
      t.dispose();
    }
    this.textures.length = 0;
  }
}

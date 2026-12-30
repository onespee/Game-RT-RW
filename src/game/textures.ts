import * as THREE from 'three';

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function finalizeLinearTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.channel = 0;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

// Fast deterministic seeded PRNG (mulberry32) so textures look crisp & repeatable every load
function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tileable integer-grid hash in [0, 1]
function tileHash(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

// Smooth tileable value noise in [0, 1]
function tileNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = tileHash(ix, iy, period, seed);
  const b = tileHash(ix + 1, iy, period, seed);
  const c = tileHash(ix, iy + 1, period, seed);
  const d = tileHash(ix + 1, iy + 1, period, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

// Tileable multi-octave FBM in [0, 1]
function tileFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += tileNoise(u, v, period, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

// Converts a tileable float height field (values 0..1) into a tangent-space normal map canvas
function heightToNormalCanvas(height: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Sobel filter for crisp, artifact-free gradients
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function scalarToGrayCanvas(values: Float32Array, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    const idx = i * 4;
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
    data[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export interface ProceduralTextures {
  // Albedo maps (sRGB)
  grass: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  roof: THREE.CanvasTexture;
  sarung: THREE.CanvasTexture;
  daster: THREE.CanvasTexture;
  plaster: THREE.CanvasTexture;

  // PBR Linear maps (normal, roughness, ambient occlusion)
  grassNormal: THREE.CanvasTexture;
  grassRoughness: THREE.CanvasTexture;
  grassAo: THREE.CanvasTexture;

  asphaltNormal: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  asphaltAo: THREE.CanvasTexture;

  roofNormal: THREE.CanvasTexture;
  roofRoughness: THREE.CanvasTexture;
  roofAo: THREE.CanvasTexture;

  plasterNormal: THREE.CanvasTexture;
  plasterRoughness: THREE.CanvasTexture;
  plasterAo: THREE.CanvasTexture;

  soil: THREE.CanvasTexture;
  soilNormal: THREE.CanvasTexture;
  soilRoughness: THREE.CanvasTexture;
  soilAo: THREE.CanvasTexture;

  concrete: THREE.CanvasTexture;
  concreteNormal: THREE.CanvasTexture;
  concreteRoughness: THREE.CanvasTexture;
  concreteAo: THREE.CanvasTexture;

  riverNormal: THREE.CanvasTexture;

  // Crisp sign textures
  signPoskamling: THREE.CanvasTexture;
  signWarung: THREE.CanvasTexture;
  signPortal: THREE.CanvasTexture;
  signMusala: THREE.CanvasTexture;

  // Alpha-cutout foliage & grass tufts (sRGB, transparent alpha)
  leafCutout: THREE.CanvasTexture;
  grassTuftCutout: THREE.CanvasTexture;

  // Multi-frame animated sprite textures for rising steam / smoke wisps
  steamFrames: THREE.CanvasTexture[];

  dispose: () => void;
}

export function createDynamicSignTexture(
  bg: string,
  border: string,
  line1: string,
  line2: string,
  textColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, '#0c1218');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalAlpha = 1;
  // Subtle metallic bevel border
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, c.width - 36, c.height - 36);
  // Subtle text shadow for legibility
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const cleanLine1 = line1.trim() || 'FASILITAS UMUM';
  const maxTextW = c.width - 52;
  let fontSize1 = 46;
  ctx.font = `bold ${fontSize1}px "Plus Jakarta Sans", sans-serif`;
  while (fontSize1 > 22 && ctx.measureText(cleanLine1).width > maxTextW) {
    fontSize1 -= 2;
    ctx.font = `bold ${fontSize1}px "Plus Jakarta Sans", sans-serif`;
  }
  ctx.fillText(cleanLine1, c.width / 2, line2 ? 62 : c.height / 2 + 2, maxTextW);

  if (line2) {
    let fontSize2 = 28;
    ctx.font = `600 ${fontSize2}px "Plus Jakarta Sans", sans-serif`;
    while (fontSize2 > 16 && ctx.measureText(line2).width > maxTextW) {
      fontSize2 -= 2;
      ctx.font = `600 ${fontSize2}px "Plus Jakarta Sans", sans-serif`;
    }
    ctx.globalAlpha = 0.92;
    ctx.fillText(line2, c.width / 2, 114, maxTextW);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function makeSignTexture(
  bg: string,
  border: string,
  line1: string,
  line2: string,
  textColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  return createDynamicSignTexture(bg, border, line1, line2, textColor, maxAnisotropy);
}

function buildGrassPbr(size: number, maxAnisotropy: number) {
  const albedoC = document.createElement('canvas');
  albedoC.width = size;
  albedoC.height = size;
  const ctx = albedoC.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const px = img.data;

  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const ao = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = tileFbm(u, v, 4, 4, 11);
      const blade = tileFbm(u, v, 24, 3, 29);
      const soilPatch = Math.max(0, 0.36 - tileFbm(u, v, 3, 3, 47)) / 0.36;

      // Blend rich emerald turf, sunlit olive tips, and faint warm earth patches
      let r = 74 + macro * 26 + (blade - 0.5) * 32;
      let g = 108 + macro * 34 + (blade - 0.5) * 40;
      let b = 52 + macro * 14 + (blade - 0.5) * 18;

      if (soilPatch > 0) {
        const st = soilPatch * 0.42;
        r = r * (1 - st) + 114 * st;
        g = g * (1 - st) + 92 * st;
        b = b * (1 - st) + 64 * st;
      }

      const i = y * size + x;
      const idx = i * 4;
      px[idx] = Math.max(0, Math.min(255, Math.round(r)));
      px[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      px[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      px[idx + 3] = 255;

      height[i] = Math.max(0, Math.min(1, blade * 0.65 + macro * 0.35 - soilPatch * 0.25));
      rough[i] = Math.max(0.68, Math.min(0.98, 0.86 + (1 - blade) * 0.1 - macro * 0.08));
      ao[i] = Math.max(0.55, Math.min(1.0, 0.72 + blade * 0.22 + macro * 0.06));
    }
  }
  ctx.putImageData(img, 0, 0);

  // Add subtle directional grass blade strokes & clover flecks for photo-like crispness up close
  const rng = makeRng(1337);
  for (let i = 0; i < 1800; i++) {
    const gx = rng() * size;
    const gy = rng() * size;
    const len = 3 + rng() * 5;
    const ang = -Math.PI / 2 + (rng() - 0.5) * 0.9;
    ctx.strokeStyle =
      rng() > 0.42 ? 'rgba(134, 178, 86, 0.38)' : 'rgba(56, 84, 38, 0.38)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + Math.cos(ang) * len, gy + Math.sin(ang) * len);
    ctx.stroke();
  }
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = rng() > 0.25 ? 'rgba(154, 196, 98, 0.42)' : 'rgba(248, 240, 198, 0.32)';
    ctx.beginPath();
    ctx.arc(rng() * size, rng() * size, 1.1 + rng() * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    grass: finalizeColorTexture(albedoC, 26, 26, maxAnisotropy),
    grassNormal: finalizeLinearTexture(heightToNormalCanvas(height, size, 2.8), 26, 26, maxAnisotropy),
    grassRoughness: finalizeLinearTexture(scalarToGrayCanvas(rough, size), 26, 26, maxAnisotropy),
    grassAo: finalizeLinearTexture(scalarToGrayCanvas(ao, size), 26, 26, maxAnisotropy),
  };
}

function buildAsphaltPbr(size: number, maxAnisotropy: number) {
  const albedoC = document.createElement('canvas');
  albedoC.width = size;
  albedoC.height = size;
  const ctx = albedoC.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const px = img.data;

  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const ao = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Macro tonal wear + tire tracks along U + fine crushed mineral aggregate
      const macro = tileFbm(u, v, 3, 3, 101);
      const puddleMask = tileFbm(u, v, 4, 3, 211);
      const grit = tileFbm(u, v, 32, 2, 307);
      const speck = tileHash(x, y, size, 419);

      // Faint smoother tire wear lanes
      const laneA = Math.exp(-Math.pow((u - 0.3) / 0.14, 2));
      const laneB = Math.exp(-Math.pow((u - 0.7) / 0.14, 2));
      const wear = Math.max(laneA, laneB) * 0.65;

      const base = 132 + (macro - 0.5) * 24 + (grit - 0.5) * 26 + (speck - 0.5) * 20 - wear * 12;
      const i = y * size + x;
      const idx = i * 4;
      px[idx] = Math.max(0, Math.min(255, Math.round(base)));
      px[idx + 1] = Math.max(0, Math.min(255, Math.round(base + 2)));
      px[idx + 2] = Math.max(0, Math.min(255, Math.round(base + 5)));
      px[idx + 3] = 255;

      // Aggregate height field
      height[i] = Math.max(0, Math.min(1, grit * 0.6 + speck * 0.25 + macro * 0.15));
      // Natural matte asphalt roughness with subtle tire-lane variation (no shiny puddle glare spots)
      rough[i] = Math.max(0.8, Math.min(0.96, 0.92 - wear * 0.06 + (grit - 0.5) * 0.08 + (puddleMask - 0.5) * 0.04));
      ao[i] = Math.max(0.62, Math.min(1.0, 0.78 + grit * 0.18 + (speck - 0.5) * 0.08));
    }
  }
  ctx.putImageData(img, 0, 0);

  // Hairline weathering cracks for authentic kampung/street realism
  const rng = makeRng(2026);
  ctx.strokeStyle = 'rgba(42, 46, 52, 0.32)';
  ctx.lineWidth = 1.1;
  for (let c = 0; c < 6; c++) {
    let cx = rng() * size;
    let cy = rng() * size;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 14; s++) {
      cx += (rng() - 0.5) * 18;
      cy += (rng() - 0.5) * 18;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  return {
    asphalt: finalizeColorTexture(albedoC, 8, 8, maxAnisotropy),
    asphaltNormal: finalizeLinearTexture(heightToNormalCanvas(height, size, 0.95), 8, 8, maxAnisotropy),
    asphaltRoughness: finalizeLinearTexture(scalarToGrayCanvas(rough, size), 8, 8, maxAnisotropy),
    asphaltAo: finalizeLinearTexture(scalarToGrayCanvas(ao, size), 8, 8, maxAnisotropy),
  };
}

function buildRoofPbr(size: number, maxAnisotropy: number) {
  const albedoC = document.createElement('canvas');
  albedoC.width = size;
  albedoC.height = size;
  const ctx = albedoC.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const px = img.data;

  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const ao = new Float32Array(size * size);

  const cols = 8;
  const rows = 8;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(y / cellH);
    const localY = (y % cellH) / cellH; // 0 = top under overlap, 1 = bottom drip edge
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const offsetX = row % 2 === 0 ? 0 : cellW * 0.5;
      const shiftedX = (x + offsetX) % size;
      const col = Math.floor(shiftedX / cellW);
      const localX = (shiftedX % cellW) / cellW;

      // Barrel profile of Indonesian terracotta genteng tile
      const arch = Math.sin(localX * Math.PI);
      const ridgeLip = localY > 0.88 ? (localY - 0.88) / 0.12 : 0;
      const underOverlapShadow = localY < 0.18 ? localY / 0.18 : 1.0;

      const tileTone = tileHash(col, row, 16, 77) * 0.22 - 0.11;
      const grit = tileFbm(u, v, 16, 3, 88);
      const moss = Math.max(0, tileFbm(u, v, 5, 3, 199) - 0.62) * 2.2 * (1 - arch * 0.6);

      // Rich warm clay base tinted subtly per individual tile
      let r = 166 + tileTone * 110 + (arch - 0.5) * 34 + (grit - 0.5) * 18;
      let g = 82 + tileTone * 55 + (arch - 0.5) * 20 + (grit - 0.5) * 12;
      let b = 58 + tileTone * 40 + (arch - 0.5) * 14 + (grit - 0.5) * 10;

      // Darken under lap seam
      const shade = 0.62 + underOverlapShadow * 0.38 - ridgeLip * 0.22;
      r *= shade;
      g *= shade;
      b *= shade;

      // Subtle weathered moss in valleys
      if (moss > 0) {
        const mt = Math.min(0.45, moss);
        r = r * (1 - mt) + 74 * mt;
        g = g * (1 - mt) + 96 * mt;
        b = b * (1 - mt) + 52 * mt;
      }

      const i = y * size + x;
      const idx = i * 4;
      px[idx] = Math.max(0, Math.min(255, Math.round(r)));
      px[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      px[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      px[idx + 3] = 255;

      height[i] = Math.max(0, Math.min(1, arch * 0.58 + localY * 0.32 + grit * 0.1 - ridgeLip * 0.3));
      rough[i] = Math.max(0.58, Math.min(0.95, 0.78 + moss * 0.15 + (grit - 0.5) * 0.12 - arch * 0.08));
      ao[i] = Math.max(0.35, Math.min(1.0, (0.48 + underOverlapShadow * 0.42) * (0.82 + arch * 0.18)));
    }
  }
  ctx.putImageData(img, 0, 0);

  return {
    roof: finalizeColorTexture(albedoC, 2, 2, maxAnisotropy),
    roofNormal: finalizeLinearTexture(heightToNormalCanvas(height, size, 3.8), 2, 2, maxAnisotropy),
    roofRoughness: finalizeLinearTexture(scalarToGrayCanvas(rough, size), 2, 2, maxAnisotropy),
    roofAo: finalizeLinearTexture(scalarToGrayCanvas(ao, size), 2, 2, maxAnisotropy),
  };
}

function buildPlasterPbr(size: number, maxAnisotropy: number) {
  const albedoC = document.createElement('canvas');
  albedoC.width = size;
  albedoC.height = size;
  const ctx = albedoC.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const px = img.data;

  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const ao = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = tileFbm(u, v, 3, 3, 503);
      const trowel = tileFbm(u, v, 10, 3, 617);
      const fine = tileFbm(u, v, 28, 2, 727);
      // Slight vertical damp/weathering gradient toward bottom edge
      const damp = Math.pow(Math.max(0, v - 0.65) / 0.35, 1.5) * 0.11;

      const base = 240 + (macro - 0.5) * 14 + (trowel - 0.5) * 12 + (fine - 0.5) * 8 - damp * 70;
      const i = y * size + x;
      const idx = i * 4;
      px[idx] = Math.max(0, Math.min(255, Math.round(base)));
      px[idx + 1] = Math.max(0, Math.min(255, Math.round(base - 3 - damp * 14)));
      px[idx + 2] = Math.max(0, Math.min(255, Math.round(base - 9 - damp * 18)));
      px[idx + 3] = 255;

      height[i] = Math.max(0, Math.min(1, trowel * 0.55 + fine * 0.35 + macro * 0.1));
      rough[i] = Math.max(0.72, Math.min(0.98, 0.88 + (fine - 0.5) * 0.1 - damp * 0.25));
      ao[i] = Math.max(0.68, Math.min(1.0, 0.88 + trowel * 0.1 - damp * 0.22));
    }
  }
  ctx.putImageData(img, 0, 0);

  return {
    plaster: finalizeColorTexture(albedoC, 1, 1, maxAnisotropy),
    plasterNormal: finalizeLinearTexture(heightToNormalCanvas(height, size, 1.9), 1, 1, maxAnisotropy),
    plasterRoughness: finalizeLinearTexture(scalarToGrayCanvas(rough, size), 1, 1, maxAnisotropy),
    plasterAo: finalizeLinearTexture(scalarToGrayCanvas(ao, size), 1, 1, maxAnisotropy),
  };
}

function buildRiverNormal(size: number, maxAnisotropy: number): THREE.CanvasTexture {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Stretched flow waves along V plus cross-ripples for lively sparkling water
      const waveA = Math.sin(v * Math.PI * 10 + Math.sin(u * Math.PI * 4) * 1.4) * 0.22;
      const waveB = Math.cos(u * Math.PI * 8 - v * Math.PI * 6) * 0.14;
      const n1 = tileFbm(u * 1.0, v * 0.5, 6, 3, 911);
      const n2 = tileFbm(u, v, 14, 2, 997);
      height[y * size + x] = Math.max(0, Math.min(1, 0.5 + waveA + waveB + (n1 - 0.5) * 0.45 + (n2 - 0.5) * 0.25));
    }
  }
  return finalizeLinearTexture(heightToNormalCanvas(height, size, 2.2), 1, 2, maxAnisotropy);
}

function buildSoilPbr(size: number, maxAnisotropy: number) {
  const albedoC = document.createElement('canvas');
  albedoC.width = size;
  albedoC.height = size;
  const ctx = albedoC.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const px = img.data;

  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const ao = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = tileFbm(u, v, 3, 4, 613);
      const clod = tileFbm(u, v, 14, 3, 733);
      const grit = tileFbm(u, v, 32, 2, 857);
      const damp = Math.max(0, (tileFbm(u, v, 4, 3, 941) - 0.56) * 2.1);

      let r = 138 + (macro - 0.5) * 32 + (clod - 0.5) * 28 + (grit - 0.5) * 18;
      let g = 109 + (macro - 0.5) * 24 + (clod - 0.5) * 22 + (grit - 0.5) * 14;
      let b = 78 + (macro - 0.5) * 18 + (clod - 0.5) * 16 + (grit - 0.5) * 12;

      if (damp > 0) {
        const dt = Math.min(0.45, damp * 0.45);
        r *= 1 - dt;
        g *= 1 - dt * 1.05;
        b *= 1 - dt * 1.1;
      }

      const i = y * size + x;
      const idx = i * 4;
      px[idx] = Math.max(0, Math.min(255, Math.round(r)));
      px[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      px[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      px[idx + 3] = 255;

      height[i] = Math.max(0, Math.min(1, clod * 0.5 + grit * 0.35 + macro * 0.15));
      rough[i] = Math.max(0.55, Math.min(0.98, 0.92 - damp * 0.28 + (grit - 0.5) * 0.12));
      ao[i] = Math.max(0.52, Math.min(1.0, 0.72 + clod * 0.2 + grit * 0.08));
    }
  }
  ctx.putImageData(img, 0, 0);

  // Small scattered river pebbles for authentic kampung lane texture
  const rng = makeRng(3109);
  for (let i = 0; i < 180; i++) {
    const pxPos = rng() * size;
    const pyPos = rng() * size;
    const rad = 1.0 + rng() * 2.4;
    const shade = 120 + Math.floor(rng() * 58);
    ctx.fillStyle = `rgba(${shade}, ${shade - 8}, ${shade - 18}, 0.55)`;
    ctx.beginPath();
    ctx.ellipse(pxPos, pyPos, rad, rad * (0.65 + rng() * 0.35), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    soil: finalizeColorTexture(albedoC, 6, 6, maxAnisotropy),
    soilNormal: finalizeLinearTexture(heightToNormalCanvas(height, size, 3.0), 6, 6, maxAnisotropy),
    soilRoughness: finalizeLinearTexture(scalarToGrayCanvas(rough, size), 6, 6, maxAnisotropy),
    soilAo: finalizeLinearTexture(scalarToGrayCanvas(ao, size), 6, 6, maxAnisotropy),
  };
}

function buildConcretePbr(size: number, maxAnisotropy: number) {
  const albedoC = document.createElement('canvas');
  albedoC.width = size;
  albedoC.height = size;
  const ctx = albedoC.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const px = img.data;

  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const ao = new Float32Array(size * size);

  const tiles = 4;
  const cell = size / tiles;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const localY = (y % cell) / cell;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const localX = (x % cell) / cell;
      const macro = tileFbm(u, v, 3, 3, 401);
      const speck = tileFbm(u, v, 24, 3, 521);
      const grain = tileHash(x, y, size, 643);

      // Subtle expansion-joint seam around concrete paving slabs
      const edgeX = Math.min(localX, 1 - localX);
      const edgeY = Math.min(localY, 1 - localY);
      const seam = edgeX < 0.028 || edgeY < 0.028 ? 1 : 0;

      const tileId = Math.floor(y / cell) * tiles + Math.floor(x / cell);
      const tileShift = (tileHash(tileId, 7, 32, 191) - 0.5) * 14;
      let base = 204 + tileShift + (macro - 0.5) * 20 + (speck - 0.5) * 16 + (grain - 0.5) * 14;
      if (seam) base -= 56;

      const i = y * size + x;
      const idx = i * 4;
      px[idx] = Math.max(0, Math.min(255, Math.round(base)));
      px[idx + 1] = Math.max(0, Math.min(255, Math.round(base + 2)));
      px[idx + 2] = Math.max(0, Math.min(255, Math.round(base + 5)));
      px[idx + 3] = 255;

      height[i] = seam
        ? 0.14
        : Math.max(0, Math.min(1, 0.58 + (speck - 0.5) * 0.28 + (grain - 0.5) * 0.18));
      rough[i] = seam
        ? 0.96
        : Math.max(0.62, Math.min(0.95, 0.8 + (speck - 0.5) * 0.18 - macro * 0.08));
      ao[i] = seam ? 0.45 : Math.max(0.7, Math.min(1.0, 0.86 + speck * 0.14));
    }
  }
  ctx.putImageData(img, 0, 0);

  return {
    concrete: finalizeColorTexture(albedoC, 4, 4, maxAnisotropy),
    concreteNormal: finalizeLinearTexture(heightToNormalCanvas(height, size, 2.8), 4, 4, maxAnisotropy),
    concreteRoughness: finalizeLinearTexture(scalarToGrayCanvas(rough, size), 4, 4, maxAnisotropy),
    concreteAo: finalizeLinearTexture(scalarToGrayCanvas(ao, size), 4, 4, maxAnisotropy),
  };
}

export function createProceduralTextures(
  maxAnisotropy: number,
  options?: { lowMem?: boolean }
): ProceduralTextures {
  const lowMem = Boolean(options?.lowMem);
  const pbrSize = lowMem ? 128 : 256;
  const plasterSize = lowMem ? 64 : 128;
  const riverSize = lowMem ? 128 : 256;
  const grassSet = buildGrassPbr(pbrSize, maxAnisotropy);
  const asphaltSet = buildAsphaltPbr(pbrSize, maxAnisotropy);
  const roofSet = buildRoofPbr(pbrSize, maxAnisotropy);
  const plasterSet = buildPlasterPbr(plasterSize, maxAnisotropy);
  const soilSet = buildSoilPbr(pbrSize, maxAnisotropy);
  const concreteSet = buildConcretePbr(pbrSize, maxAnisotropy);
  const riverNormal = buildRiverNormal(riverSize, maxAnisotropy);

  // Sarung plaid motif for Bapak
  const sarC = document.createElement('canvas');
  sarC.width = 128;
  sarC.height = 128;
  const sCtx = sarC.getContext('2d')!;
  sCtx.fillStyle = '#1b4b4c';
  sCtx.fillRect(0, 0, 128, 128);
  sCtx.fillStyle = '#256969';
  for (let i = 0; i < 128; i += 32) {
    sCtx.fillRect(i, 0, 14, 128);
    sCtx.fillRect(0, i, 128, 14);
  }
  sCtx.fillStyle = '#d9b44a';
  for (let i = 0; i < 128; i += 32) {
    sCtx.fillRect(i + 6, 0, 2, 128);
    sCtx.fillRect(0, i + 6, 128, 2);
  }
  sCtx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let i = 16; i < 128; i += 32) {
    sCtx.fillRect(i, 0, 2, 128);
    sCtx.fillRect(0, i, 128, 2);
  }
  // Subtle woven fabric grain
  const sRng = makeRng(77);
  for (let i = 0; i < 400; i++) {
    sCtx.fillStyle = sRng() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
    sCtx.fillRect(sRng() * 128, sRng() * 128, 2, 1);
  }
  const sarung = finalizeColorTexture(sarC, 2, 1, maxAnisotropy);

  // Daster floral motif for Ibu
  const dasC = document.createElement('canvas');
  dasC.width = 128;
  dasC.height = 128;
  const dCtx = dasC.getContext('2d')!;
  dCtx.fillStyle = '#c85570';
  dCtx.fillRect(0, 0, 128, 128);
  const flowerSpots = [
    [20, 22],
    [68, 18],
    [104, 48],
    [40, 64],
    [82, 86],
    [18, 104],
    [108, 112],
  ];
  for (const [fx, fy] of flowerSpots) {
    dCtx.fillStyle = '#fde68a';
    for (let a = 0; a < 5; a++) {
      const ang = (a / 5) * Math.PI * 2;
      dCtx.beginPath();
      dCtx.arc(fx + Math.cos(ang) * 7, fy + Math.sin(ang) * 7, 4.2, 0, Math.PI * 2);
      dCtx.fill();
    }
    dCtx.fillStyle = '#b45309';
    dCtx.beginPath();
    dCtx.arc(fx, fy, 3.5, 0, Math.PI * 2);
    dCtx.fill();
  }
  const daster = finalizeColorTexture(dasC, 2, 1, maxAnisotropy);

  const signPoskamling = makeSignTexture(
    '#1f3a2e',
    '#f2b705',
    'POSKAMLING RT 01',
    'Dinoyo RW 05 · Ronda Malam',
    '#fef3c7',
    maxAnisotropy
  );
  const signWarung = makeSignTexture(
    '#9b2c2c',
    '#fef08a',
    'WARUNG MBA SRI',
    'Kopi · Gorengan · Gas LPG 3kg',
    '#ffffff',
    maxAnisotropy
  );
  const signPortal = makeSignTexture(
    '#1d242e',
    '#f2b705',
    'DINOYO RT 1 / RW 5',
    'Kec. Lowokwaru · Kota Malang',
    '#f4f6f8',
    maxAnisotropy
  );
  const signMusala = makeSignTexture(
    '#14532d',
    '#dcfce7',
    'MUSALA AL-IKHLAS',
    'RT 01 / RW 05 Dinoyo',
    '#ffffff',
    maxAnisotropy
  );

  // Procedural alpha-cutout leaf cluster card for lush tree canopies
  const leafC = document.createElement('canvas');
  leafC.width = 128;
  leafC.height = 128;
  const lCtx = leafC.getContext('2d')!;
  lCtx.clearRect(0, 0, 128, 128);
  const leafRng = makeRng(7331);
  // Subtle twigs from center-bottom outward
  lCtx.strokeStyle = '#4f3a25';
  lCtx.lineCap = 'round';
  lCtx.lineWidth = 3.2;
  const twigs = [
    [64, 108, 64, 34],
    [64, 86, 30, 50],
    [64, 84, 98, 52],
    [64, 62, 42, 30],
    [64, 60, 88, 30],
  ];
  for (const [x1, y1, x2, y2] of twigs) {
    lCtx.beginPath();
    lCtx.moveTo(x1, y1);
    lCtx.lineTo(x2, y2);
    lCtx.stroke();
  }
  const leafPalette = ['#2f6b2e', '#3e7f34', '#4e963d', '#62aa47', '#73b852', '#356f2c'];
  for (let i = 0; i < 42; i++) {
    const ang = leafRng() * Math.PI * 2;
    const dist = 6 + Math.pow(leafRng(), 0.72) * 42;
    const lx = 64 + Math.cos(ang) * dist;
    const ly = 60 + Math.sin(ang) * dist * 0.9;
    const rx = 10 + leafRng() * 11;
    const ry = 5 + leafRng() * 5.5;
    const rot = ang + (leafRng() - 0.5) * 0.85;
    lCtx.save();
    lCtx.translate(lx, ly);
    lCtx.rotate(rot);
    lCtx.fillStyle = leafPalette[Math.floor(leafRng() * leafPalette.length)];
    lCtx.beginPath();
    lCtx.moveTo(-rx, 0);
    lCtx.quadraticCurveTo(0, -ry * 1.45, rx, 0);
    lCtx.quadraticCurveTo(0, ry * 1.45, -rx, 0);
    lCtx.fill();
    // Crisp leaf mid-rib highlight
    lCtx.strokeStyle = 'rgba(182, 232, 130, 0.35)';
    lCtx.lineWidth = 1;
    lCtx.beginPath();
    lCtx.moveTo(-rx * 0.72, 0);
    lCtx.lineTo(rx * 0.7, 0);
    lCtx.stroke();
    lCtx.restore();
  }
  const leafCutout = new THREE.CanvasTexture(leafC);
  leafCutout.colorSpace = THREE.SRGBColorSpace;
  leafCutout.wrapS = THREE.ClampToEdgeWrapping;
  leafCutout.wrapT = THREE.ClampToEdgeWrapping;
  leafCutout.anisotropy = Math.min(8, maxAnisotropy);
  leafCutout.needsUpdate = true;

  // Procedural alpha-cutout grass tuft card around tree bases
  const tuftC = document.createElement('canvas');
  tuftC.width = 128;
  tuftC.height = 96;
  const tCtx = tuftC.getContext('2d')!;
  tCtx.clearRect(0, 0, 128, 96);
  const tuftRng = makeRng(9127);
  for (let i = 0; i < 22; i++) {
    const baseX = 18 + (i / 21) * 92 + (tuftRng() - 0.5) * 6;
    const h = 28 + tuftRng() * 52;
    const lean = (tuftRng() - 0.5) * 32;
    const halfW = 3.2 + tuftRng() * 3.0;
    const grad = tCtx.createLinearGradient(baseX, 94, baseX + lean, 94 - h);
    grad.addColorStop(0, '#2a5624');
    grad.addColorStop(0.55, '#468236');
    grad.addColorStop(1, tuftRng() > 0.35 ? '#7bc156' : '#96d166');
    tCtx.fillStyle = grad;
    tCtx.beginPath();
    tCtx.moveTo(baseX - halfW, 96);
    tCtx.quadraticCurveTo(baseX + lean * 0.38 - halfW * 0.3, 96 - h * 0.55, baseX + lean, 96 - h);
    tCtx.quadraticCurveTo(baseX + lean * 0.38 + halfW * 0.3, 96 - h * 0.55, baseX + halfW, 96);
    tCtx.closePath();
    tCtx.fill();
  }
  const grassTuftCutout = new THREE.CanvasTexture(tuftC);
  grassTuftCutout.colorSpace = THREE.SRGBColorSpace;
  grassTuftCutout.wrapS = THREE.ClampToEdgeWrapping;
  grassTuftCutout.wrapT = THREE.ClampToEdgeWrapping;
  grassTuftCutout.anisotropy = Math.min(8, maxAnisotropy);
  grassTuftCutout.needsUpdate = true;

  // Procedural 6-frame animated steam/smoke puff sequence (white base for flexible tinting)
  const steamFrames: THREE.CanvasTexture[] = [];
  const totalSteamFrames = 6;
  for (let f = 0; f < totalSteamFrames; f++) {
    const sc = document.createElement('canvas');
    sc.width = 64;
    sc.height = 64;
    const sCtx = sc.getContext('2d')!;
    sCtx.clearRect(0, 0, 64, 64);
    const t = f / (totalSteamFrames - 1);
    const fRng = makeRng(4400 + f * 131);
    const puffs = 5 + f;
    for (let p = 0; p < puffs; p++) {
      const spread = 5 + t * 14;
      const angle = (p / puffs) * Math.PI * 2 + f * 0.62;
      const dist = (0.35 + fRng() * 0.65) * spread;
      const px = 32 + Math.cos(angle) * dist * 0.9;
      const py = 34 + Math.sin(angle) * dist * 0.72 - t * 4;
      const r = 10 + t * 11 + fRng() * 4.5;
      const alpha = (0.28 - t * 0.14) * (0.75 + fRng() * 0.3);
      const grad = sCtx.createRadialGradient(px, py, 1, px, py, r);
      grad.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(244,244,240,${(alpha * 0.55).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      sCtx.fillStyle = grad;
      sCtx.beginPath();
      sCtx.arc(px, py, r, 0, Math.PI * 2);
      sCtx.fill();
    }
    const fTex = new THREE.CanvasTexture(sc);
    fTex.colorSpace = THREE.SRGBColorSpace;
    fTex.wrapS = THREE.ClampToEdgeWrapping;
    fTex.wrapT = THREE.ClampToEdgeWrapping;
    fTex.needsUpdate = true;
    steamFrames.push(fTex);
  }

  return {
    ...grassSet,
    ...asphaltSet,
    ...roofSet,
    ...plasterSet,
    ...soilSet,
    ...concreteSet,
    riverNormal,
    sarung,
    daster,
    signPoskamling,
    signWarung,
    signPortal,
    signMusala,
    leafCutout,
    grassTuftCutout,
    steamFrames,
    dispose() {
      grassSet.grass.dispose();
      grassSet.grassNormal.dispose();
      grassSet.grassRoughness.dispose();
      grassSet.grassAo.dispose();
      asphaltSet.asphalt.dispose();
      asphaltSet.asphaltNormal.dispose();
      asphaltSet.asphaltRoughness.dispose();
      asphaltSet.asphaltAo.dispose();
      roofSet.roof.dispose();
      roofSet.roofNormal.dispose();
      roofSet.roofRoughness.dispose();
      roofSet.roofAo.dispose();
      plasterSet.plaster.dispose();
      plasterSet.plasterNormal.dispose();
      plasterSet.plasterRoughness.dispose();
      plasterSet.plasterAo.dispose();
      soilSet.soil.dispose();
      soilSet.soilNormal.dispose();
      soilSet.soilRoughness.dispose();
      soilSet.soilAo.dispose();
      concreteSet.concrete.dispose();
      concreteSet.concreteNormal.dispose();
      concreteSet.concreteRoughness.dispose();
      concreteSet.concreteAo.dispose();
      riverNormal.dispose();
      sarung.dispose();
      daster.dispose();
      signPoskamling.dispose();
      signWarung.dispose();
      signPortal.dispose();
      signMusala.dispose();
      leafCutout.dispose();
      grassTuftCutout.dispose();
      for (const sf of steamFrames) sf.dispose();
    },
  };
}

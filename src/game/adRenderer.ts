import * as THREE from 'three';
import type { AdSlot, AdStyleMode } from './types';
import { createPromoBannerTexture } from './adPromoCanvas';

const SAFE_IMAGE_URL_RE = /^\/api\/uploads\/billboard\/([a-f0-9-]{36}\.(?:png|jpg|webp))$/;
const SAFE_VIDEO_UPLOAD_RE = /^\/api\/uploads\/video\/([a-f0-9-]{36}\.(?:mp4|webm))$/;

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

function isSafeImageSrc(url: string): boolean {
  return SAFE_IMAGE_URL_RE.test(url.trim());
}

function isSafeVideoSrc(url: string): boolean {
  const t = url.trim();
  if (SAFE_VIDEO_UPLOAD_RE.test(t)) return true;
  try {
    const p = new URL(t);
    return p.protocol === 'https:' && /\.(mp4|webm)(\?.*)?$/i.test(p.pathname + p.search);
  } catch {
    return false;
  }
}

function loadCachedImage(url: string): Promise<HTMLImageElement | null> {
  const clean = url.trim();
  if (!isSafeImageSrc(clean)) return Promise.resolve(null);
  const existing = imageCache.get(clean);
  if (existing) return existing;
  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = clean;
  });
  imageCache.set(clean, p);
  return p;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number
) {
  const targetRatio = w / Math.max(1, h);
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (imgRatio > targetRatio) {
    sw = img.naturalHeight * targetRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / targetRatio;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
}

function createPlaceholderTexture(title: string, style: AdStyleMode): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const isDark = style === 'led' || style === 'billboard';
  ctx.fillStyle = isDark ? '#0f172a' : '#e2e8f0';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = isDark ? '#f59e0b' : '#475569';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, c.width - 24, c.height - 24);
  ctx.fillStyle = isDark ? '#fcd34d' : '#1e293b';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title.slice(0, 22) || 'Slot Iklan', c.width / 2, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Renders an uploaded image with surface-specific blending so ads look painted,
 * woven, printed, wrapped, or LED-lit inside the 3D world rather than flat PNGs.
 */
function buildBlendedCanvasTexture(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  style: AdStyleMode,
  opacity: number
): THREE.CanvasTexture {
  const maxDim = 1024;
  const ratio = Math.max(0.25, Math.min(4, targetW / Math.max(0.25, targetH)));
  const w = ratio >= 1 ? maxDim : Math.round(maxDim * ratio);
  const h = ratio >= 1 ? Math.round(maxDim / ratio) : maxDim;

  const c = document.createElement('canvas');
  c.width = Math.max(256, w);
  c.height = Math.max(256, h);
  const ctx = c.getContext('2d')!;

  ctx.clearRect(0, 0, c.width, c.height);
  ctx.save();
  ctx.globalAlpha = Math.max(0.35, Math.min(1, opacity));

  if (style === 'mural') {
    ctx.filter = 'saturate(0.82) contrast(0.92)';
  } else if (style === 'kain') {
    ctx.filter = 'saturate(0.9) contrast(0.94) brightness(0.96)';
  } else if (style === 'kertas') {
    ctx.filter = 'saturate(0.78) sepia(0.1) contrast(0.9) brightness(0.95)';
  } else if (style === 'led') {
    ctx.filter = 'saturate(1.08) contrast(1.06)';
  }

  drawCoverImage(ctx, img, c.width, c.height);
  ctx.restore();
  ctx.filter = 'none';

  // Apply surface-authentic texture overlays
  if (style === 'mural') {
    // Subtle plaster grain & faint mortar lines so it reads as wall paint
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#0f172a';
    for (let i = 0; i < 600; i++) {
      const px = Math.random() * c.width;
      const py = Math.random() * c.height;
      ctx.fillRect(px, py, 2 + Math.random() * 4, 2 + Math.random() * 3);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    for (let y = 32; y < c.height; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(c.width, y);
      ctx.stroke();
    }
    ctx.restore();
  } else if (style === 'kain') {
    // Soft cloth fold shading + hem border + corner grommets
    ctx.save();
    const grad = ctx.createLinearGradient(0, 0, c.width, 0);
    for (let i = 0; i <= 8; i++) {
      grad.addColorStop(i / 8, i % 2 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = 'rgba(15,23,42,0.45)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, c.width - 10, c.height - 10);
    ctx.fillStyle = '#cbd5e1';
    const inset = 18;
    [
      [inset, inset],
      [c.width - inset, inset],
      [inset, c.height - inset],
      [c.width - inset, c.height - inset],
    ].forEach(([gx, gy]) => {
      ctx.beginPath();
      ctx.arc(gx, gy, 7, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  } else if (style === 'kertas') {
    // Light paper vignette + masking tape corners
    ctx.save();
    ctx.strokeStyle = 'rgba(15,23,42,0.28)';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
    ctx.fillStyle = 'rgba(245, 232, 198, 0.82)';
    ctx.fillRect(0, 0, 56, 18);
    ctx.fillRect(c.width - 56, 0, 56, 18);
    ctx.fillRect(0, c.height - 18, 56, 18);
    ctx.fillRect(c.width - 56, c.height - 18, 56, 18);
    ctx.restore();
  } else if (style === 'led') {
    // Fine LED pixel scanlines
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < c.height; y += 6) {
      ctx.fillRect(0, y, c.width, 2);
    }
    ctx.restore();
  } else if (style === 'billboard') {
    // Subtle dark vignette frame for realism
    ctx.save();
    ctx.strokeStyle = 'rgba(15,23,42,0.5)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, c.width - 10, c.height - 10);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createMaterialForStyle(
  tex: THREE.Texture,
  style: AdStyleMode,
  opacity: number
): THREE.MeshStandardMaterial {
  const transparent = style === 'mural' || opacity < 0.99;
  if (style === 'led') {
    return new THREE.MeshStandardMaterial({
      map: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: tex,
      emissiveIntensity: 0.95,
      roughness: 0.25,
      metalness: 0.08,
    });
  }
  if (style === 'billboard') {
    return new THREE.MeshStandardMaterial({
      map: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: tex,
      emissiveIntensity: 0.14,
      roughness: 0.6,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });
  }
  if (style === 'stiker_mobil') {
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.28,
      metalness: 0.14,
      transparent,
      opacity,
    });
  }
  if (style === 'mural') {
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
  }
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.92,
    metalness: 0,
    transparent,
    opacity,
    side: THREE.DoubleSide,
  });
}

function createLedScanlineOverlay(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < 128; y += 4) ctx.fillRect(0, y, 128, 1);
  for (let x = 0; x < 128; x += 4) ctx.fillRect(x, 0, 1, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 9);
  return tex;
}

export interface AdSlotInstance {
  slot: AdSlot;
  group: THREE.Group;
  update: (elapsed: number, dt: number, playerDist: number, nightFactor: number, isRain: boolean) => void;
  dispose: () => void;
}

export function buildAdSlotInstance(slot: AdSlot): AdSlotInstance {
  const group = new THREE.Group();
  group.position.set(slot.x, 0, slot.z);
  group.rotation.y = slot.rotY;
  group.userData = { adSlotId: slot.id, adTitle: slot.title };

  const disposables: Array<{ dispose: () => void }> = [];
  let videoEl: HTMLVideoElement | null = null;
  let videoTex: THREE.VideoTexture | null = null;
  let activeSlideTextures: THREE.CanvasTexture[] = [];
  let slideTimer = 0;
  let slideIdx = 0;
  let disposed = false;

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.72 });
  const darkFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.5 });
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x8d6e3f, roughness: 0.9 });
  disposables.push(steelMat, darkFrameMat, bambooMat);

  const placeholderTex = createPlaceholderTexture(slot.title, slot.style);
  disposables.push(placeholderTex);
  const screenMat = createMaterialForStyle(placeholderTex, slot.style, slot.opacity);
  disposables.push(screenMat);

  const applyPromoTexture = (targetW: number, targetH: number) => {
    const { canvas } = createPromoBannerTexture(targetW, targetH);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    const prev = screenMat.map;
    screenMat.map = tex;
    screenMat.emissive = new THREE.Color(0xffffff);
    screenMat.emissiveMap = tex;
    screenMat.emissiveIntensity = slot.style === 'led' ? 0.85 : 0.24;
    screenMat.needsUpdate = true;
    if (prev && prev !== placeholderTex) prev.dispose();
    disposables.push(tex);
  };

  const applyImageUrl = (url: string, targetW: number, targetH: number) => {
    if (slot.mediaType === 'promo') {
      applyPromoTexture(targetW, targetH);
      return;
    }
    void loadCachedImage(url).then((img) => {
      if (disposed || !img) return;
      const blended = buildBlendedCanvasTexture(img, targetW, targetH, slot.style, slot.opacity);
      const prev = screenMat.map;
      screenMat.map = blended;
      if (slot.style === 'billboard' || slot.style === 'led') {
        screenMat.emissiveMap = blended;
      }
      screenMat.needsUpdate = true;
      if (prev && prev !== placeholderTex) prev.dispose();
      disposables.push(blended);
    });
  };

  let animateExtra: ((elapsed: number, dt: number, dist: number, night: number, rain: boolean) => void) | undefined;

  if (slot.kind === 'videotron') {
    const centerY = slot.y ?? 5.6;
    const poleH = Math.max(1.2, centerY - slot.height / 2 + 0.1);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, poleH, 12), steelMat);
    pole.position.y = poleH / 2;
    pole.castShadow = true;
    group.add(pole);

    const footing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 1.4), darkFrameMat);
    footing.position.y = 0.225;
    group.add(footing);

    const cabinet = new THREE.Mesh(
      new THREE.BoxGeometry(slot.width + 0.42, slot.height + 0.42, 0.52),
      darkFrameMat
    );
    cabinet.position.y = centerY;
    cabinet.castShadow = true;
    group.add(cabinet);

    const screenGeo = new THREE.PlaneGeometry(slot.width, slot.height);
    const front = new THREE.Mesh(screenGeo, screenMat);
    front.position.set(0, centerY, 0.27);
    group.add(front);
    const back = new THREE.Mesh(screenGeo, screenMat);
    back.position.set(0, centerY, -0.27);
    back.rotation.y = Math.PI;
    group.add(back);

    // Subtle LED pixel matrix sheen overlay
    const scanTex = createLedScanlineOverlay();
    const scanMat = new THREE.MeshBasicMaterial({
      map: scanTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const scanFront = new THREE.Mesh(screenGeo, scanMat);
    scanFront.position.set(0, centerY, 0.275);
    group.add(scanFront);
    const scanBack = new THREE.Mesh(screenGeo, scanMat);
    scanBack.position.set(0, centerY, -0.275);
    scanBack.rotation.y = Math.PI;
    group.add(scanBack);
    disposables.push(scanTex, scanMat);

    // Soft night glow below videotron
    if (slot.mediaType === 'video' && isSafeVideoSrc(slot.mediaUrl)) {
      videoEl = document.createElement('video');
      videoEl.src = slot.mediaUrl;
      videoEl.crossOrigin = 'anonymous';
      videoEl.loop = true;
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.preload = 'metadata';
      videoEl.setAttribute('playsinline', '');
      videoEl.setAttribute('muted', '');
      videoTex = new THREE.VideoTexture(videoEl);
      videoTex.colorSpace = THREE.SRGBColorSpace;
      videoTex.minFilter = THREE.LinearFilter;
      videoTex.magFilter = THREE.LinearFilter;
      screenMat.map = videoTex;
      screenMat.emissiveMap = videoTex;
      screenMat.needsUpdate = true;
      disposables.push(videoTex);
    } else if (slot.mediaType === 'slideshow' && Array.isArray(slot.slideUrls) && slot.slideUrls.length > 0) {
      Promise.all(slot.slideUrls.map((u) => loadCachedImage(u))).then((imgs) => {
        if (disposed) return;
        activeSlideTextures = imgs
          .filter((im): im is HTMLImageElement => Boolean(im))
          .map((im) => buildBlendedCanvasTexture(im, slot.width, slot.height, 'led', slot.opacity));
        if (activeSlideTextures.length > 0) {
          screenMat.map = activeSlideTextures[0];
          screenMat.emissiveMap = activeSlideTextures[0];
          screenMat.needsUpdate = true;
          activeSlideTextures.forEach((t) => disposables.push(t));
        }
      });
    } else {
      applyImageUrl(slot.mediaUrl, slot.width, slot.height);
    }

    animateExtra = (_elapsed, dt, dist, night, rain) => {
      screenMat.emissiveIntensity = 0.72 + night * 0.9;
      screenMat.roughness = rain ? 0.14 : 0.25;

      // Auto-pause video when player walks far away (> 46m) to save mobile battery & GPU
      if (videoEl) {
        if (dist <= 46) {
          if (videoEl.paused) {
            videoEl.play().catch(() => {});
          }
        } else if (!videoEl.paused) {
          videoEl.pause();
        }
      } else if (activeSlideTextures.length > 1) {
        slideTimer += dt;
        if (slideTimer >= 4.2) {
          slideTimer = 0;
          slideIdx = (slideIdx + 1) % activeSlideTextures.length;
          const nextTex = activeSlideTextures[slideIdx];
          screenMat.map = nextTex;
          screenMat.emissiveMap = nextTex;
          screenMat.needsUpdate = true;
        }
      }
    };
  } else if (slot.kind === 'billboard') {
    const centerY = slot.y ?? 4.8;
    const poleH = Math.max(1.2, centerY - slot.height / 2 + 0.1);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, poleH, 10), steelMat);
    pole.position.y = poleH / 2;
    pole.castShadow = true;
    group.add(pole);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(slot.width + 0.28, slot.height + 0.28, 0.34),
      darkFrameMat
    );
    frame.position.y = centerY;
    frame.castShadow = true;
    group.add(frame);

    const panelGeo = new THREE.PlaneGeometry(slot.width, slot.height);
    const f = new THREE.Mesh(panelGeo, screenMat);
    f.position.set(0, centerY, 0.18);
    group.add(f);
    const b = new THREE.Mesh(panelGeo, screenMat);
    b.position.set(0, centerY, -0.18);
    b.rotation.y = Math.PI;
    group.add(b);

    applyImageUrl(slot.mediaUrl, slot.width, slot.height);
    animateExtra = (_e, _d, _dist, night, rain) => {
      screenMat.emissiveIntensity = 0.08 + night * 0.72;
      screenMat.roughness = rain ? 0.32 : 0.6;
    };
  } else if (slot.kind === 'spanduk') {
    const centerY = slot.y ?? 4.3;
    const poleHalfX = slot.width / 2 + 0.35;
    const poleH = centerY + slot.height / 2 + 0.5;
    [-1, 1].forEach((side) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, poleH, 8), steelMat);
      pole.position.set(side * poleHalfX, poleH / 2, 0);
      pole.castShadow = true;
      group.add(pole);
    });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(slot.width, slot.height, 8, 2), screenMat);
    banner.position.y = centerY;
    banner.castShadow = true;
    group.add(banner);
    applyImageUrl(slot.mediaUrl, slot.width, slot.height);

    animateExtra = (elapsed) => {
      banner.rotation.x = Math.sin(elapsed * 2.1 + slot.x * 0.2) * 0.055;
    };
  } else if (slot.kind === 'umbul_umbul') {
    // Authentic row of 3 tall roadside pennant flags
    const count = 3;
    const spacing = 2.6;
    const flags: THREE.Mesh[] = [];
    for (let i = 0; i < count; i++) {
      const ox = (i - (count - 1) / 2) * spacing;
      const poleH = slot.height + 0.9;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.065, poleH, 7), bambooMat);
      pole.position.set(ox, poleH / 2, 0);
      pole.rotation.z = -0.05;
      group.add(pole);

      const flag = new THREE.Mesh(new THREE.PlaneGeometry(slot.width, slot.height), screenMat);
      flag.position.set(ox + slot.width * 0.52, slot.y ?? slot.height * 0.55 + 0.4, 0);
      flag.castShadow = true;
      group.add(flag);
      flags.push(flag);
    }
    applyImageUrl(slot.mediaUrl, slot.width, slot.height);

    animateExtra = (elapsed) => {
      flags.forEach((f, idx) => {
        f.rotation.y = Math.sin(elapsed * 2.6 + idx * 1.1) * 0.14;
      });
    };
  } else if (slot.kind === 'tembok') {
    // Flush mural/poster decal sitting 0.06m proud of wall surface
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(slot.width, slot.height), screenMat);
    decal.position.set(0, slot.y ?? 2.2, 0.06);
    group.add(decal);
    applyImageUrl(slot.mediaUrl, slot.width, slot.height);
    animateExtra = (_e, _d, _dist, _night, rain) => {
      screenMat.roughness = rain ? 0.65 : 0.95;
    };
  } else if (slot.kind === 'pohon_tiang') {
    const poleH = Math.max(2.6, (slot.y ?? 1.7) + slot.height * 0.8);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, poleH, 8), bambooMat);
    pole.position.y = poleH / 2;
    pole.castShadow = true;
    group.add(pole);

    const wrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.155, slot.height, 14, 1, true),
      screenMat
    );
    wrap.position.y = slot.y ?? 1.7;
    group.add(wrap);
    applyImageUrl(slot.mediaUrl, Math.PI * 0.31, slot.height);
  }

  return {
    slot,
    group,
    update: (elapsed, dt, dist, night, rain) => {
      animateExtra?.(elapsed, dt, dist, night, rain);
    },
    dispose: () => {
      disposed = true;
      if (videoEl) {
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
      }
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Mounts glossy vehicle ad wrap panels onto passing traffic cars or motorcycles.
 */
export function attachVehicleAdWrap(
  vehicleGroup: THREE.Group,
  kind: 'mobil' | 'motor',
  adSlot: AdSlot
): () => void {
  let disposed = false;
  const created: Array<THREE.Object3D> = [];
  const mats: THREE.Material[] = [];
  const texes: THREE.Texture[] = [];

  const placeholder = createPlaceholderTexture(adSlot.title, 'stiker_mobil');
  texes.push(placeholder);
  const mat = createMaterialForStyle(placeholder, 'stiker_mobil', adSlot.opacity);
  mats.push(mat);

  if (kind === 'mobil') {
    const geo = new THREE.PlaneGeometry(1.85, 0.62);
    [-1, 1].forEach((side) => {
      const panel = new THREE.Mesh(geo, mat);
      panel.position.set(side * 0.91, 0.72, -0.05);
      panel.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
      vehicleGroup.add(panel);
      created.push(panel);
    });
  } else {
    const geo = new THREE.PlaneGeometry(0.46, 0.28);
    const board = new THREE.Mesh(geo, mat);
    board.position.set(0, 0.94, -0.68);
    board.rotation.y = Math.PI;
    vehicleGroup.add(board);
    created.push(board);
  }

  if (adSlot.mediaType === 'promo') {
    const targetW = kind === 'mobil' ? 1.85 : 0.46;
    const targetH = kind === 'mobil' ? 0.62 : 0.28;
    const { canvas } = createPromoBannerTexture(targetW, targetH);
    const promoTex = new THREE.CanvasTexture(canvas);
    promoTex.colorSpace = THREE.SRGBColorSpace;
    promoTex.anisotropy = 4;
    promoTex.needsUpdate = true;
    texes.push(promoTex);
    mat.map = promoTex;
    mat.emissive = new THREE.Color(0xffffff);
    mat.emissiveMap = promoTex;
    mat.emissiveIntensity = 0.22;
    mat.needsUpdate = true;
  } else {
    void loadCachedImage(adSlot.mediaUrl).then((img) => {
      if (disposed || !img) return;
      const blended = buildBlendedCanvasTexture(
        img,
        kind === 'mobil' ? 1.85 : 0.46,
        kind === 'mobil' ? 0.62 : 0.28,
        'stiker_mobil',
        adSlot.opacity
      );
      texes.push(blended);
      mat.map = blended;
      mat.needsUpdate = true;
    });
  }

  return () => {
    disposed = true;
    created.forEach((o) => {
      o.parent?.remove(o);
      if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose();
    });
    mats.forEach((m) => m.dispose());
    texes.forEach((t) => t.dispose());
  };
}

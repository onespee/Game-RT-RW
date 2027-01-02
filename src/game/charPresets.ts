import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { CharacterGender, CharacterPresetId, CustomGlbPartsConfig, RoleId } from './types';
import type { CharacterRig } from './models';
import {
  CUSTOM_CHAR_DEFAULTS,
  CUSTOM_GLB_DEFAULT_HEIGHT,
  CUSTOM_GLB_PRESET_ID,
  computeCustomCharTintRgb,
  getCustomNodeOptions,
  loadCustomGlbMeta,
  type CustomGlbMeta,
} from './customCharacterStore';

export interface CharacterPresetSpec {
  id: CharacterPresetId;
  label: string;
  shortLabel: string;
  subtitle: string;
  url: string;
  format?: 'glb' | 'fbx_rocketbox';
  bodyTexUrl?: string;
  headTexUrl?: string;
  animUrls?: {
    idle: string;
    walk: string;
    run: string;
  };
  gender: CharacterGender;
  targetHeight: number;
  preserveOriginalScale?: boolean;
  clothMaterials: string[];
  credit: string;
}

export const ASIA_CHAR_BASE_URL =
  'https://raw.githubusercontent.com/PandhuWibowo/asia-3d-assets/main/assets/characters/';

export const ROCKETBOX_BASE_URL =
  'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/';

export const ASIA_CHAR_CREDIT =
  'Asia 3D Assets oleh PandhuWibowo (CC BY 4.0), berbasis Microsoft Rocketbox (MIT)';

export const NEW_ADULT_CHAR_OPTIONS: CharacterPresetSpec[] = [
  {
    id: 'kakek_asia',
    label: 'Kakek',
    shortLabel: 'Kakek',
    subtitle: 'Pak tani bertopi caping',
    url: '/models/chars/kakek_asia.glb',
    gender: 'pria',
    targetHeight: 1.74,
    clothMaterials: [],
    credit: ASIA_CHAR_CREDIT,
  },
  {
    id: 'nenek_asia',
    label: 'Nenek',
    shortLabel: 'Nenek',
    subtitle: 'Ibu warga desa',
    url: '/models/chars/nenek_asia.glb',
    gender: 'wanita',
    targetHeight: 1.6,
    clothMaterials: [],
    credit: ASIA_CHAR_CREDIT,
  },
  {
    id: 'bapak_asia',
    label: 'Bapak',
    shortLabel: 'Bapak',
    subtitle: 'Bapak warga desa',
    url: '/models/chars/bapak_asia.glb',
    gender: 'pria',
    targetHeight: 1.73,
    clothMaterials: [],
    credit: ASIA_CHAR_CREDIT,
  },
  {
    id: 'ibu_asia',
    label: 'Ibu',
    shortLabel: 'Ibu',
    subtitle: 'Pegawai negeri wanita',
    url: '/models/chars/ibu_asia.glb',
    gender: 'wanita',
    targetHeight: 1.65,
    clothMaterials: [],
    credit: ASIA_CHAR_CREDIT,
  },
  {
    id: 'pemuda_asia',
    label: 'Pemuda',
    shortLabel: 'Pemuda',
    subtitle: 'Driver ojol berjaket',
    url: '/models/chars/pemuda_asia.glb?v=2',
    gender: 'pria',
    targetHeight: 1.75,
    clothMaterials: [],
    credit: ASIA_CHAR_CREDIT,
  },
  {
    id: 'pemudi_asia',
    label: 'Pemudi',
    shortLabel: 'Pemudi',
    subtitle: 'Penjaga warung ramah',
    url: '/models/chars/pemudi_asia.glb',
    gender: 'wanita',
    targetHeight: 1.64,
    clothMaterials: [],
    credit: ASIA_CHAR_CREDIT,
  },
];

export const NEW_CHILD_CHAR_OPTIONS: CharacterPresetSpec[] = [
  {
    id: 'anak_laki_rb',
    label: 'Anak Laki-laki',
    shortLabel: 'Anak Lk',
    subtitle: 'Bocah ceria (1,3 m)',
    format: 'fbx_rocketbox',
    url: '/models/chars/children/Male_Child_01.fbx',
    bodyTexUrl: '/models/chars/children/cm001_body_color.webp',
    headTexUrl: '/models/chars/children/cm001_head_color.webp',
    animUrls: {
      idle: '/models/chars/children/m_idle.fbx',
      walk: '/models/chars/children/m_walk.fbx',
      run: '/models/chars/children/m_run.fbx',
    },
    gender: 'pria',
    targetHeight: 1.3,
    preserveOriginalScale: false,
    clothMaterials: [],
    credit: ASIA_CHAR_CREDIT,
  },
  {
    id: 'anak_perempuan_rb',
    label: 'Anak Perempuan',
    shortLabel: 'Anak Pr',
    subtitle: 'Gadis kecil ceria (1,3 m)',
    format: 'fbx_rocketbox',
    url: '/models/chars/children/Female_Child_01.fbx',
    bodyTexUrl: '/models/chars/children/cf001_body_color.webp',
    headTexUrl: '/models/chars/children/cf001_head_color.webp',
    animUrls: {
      idle: '/models/chars/children/f_idle.fbx',
      walk: '/models/chars/children/f_walk.fbx',
      run: '/models/chars/children/f_run.fbx',
    },
    gender: 'wanita',
    targetHeight: 1.3,
    preserveOriginalScale: false,
    clothMaterials: [],
    credit: ASIA_CHAR_CREDIT,
  },
];

export const CHARACTER_PRESET_OPTIONS: CharacterPresetSpec[] = [
  {
    id: 'bapak_warga',
    label: 'Bapak-bapak',
    shortLabel: 'Bapak',
    subtitle: 'Lurik, sarung & songkok',
    url: '/models/chars/bapak_warga.glb',
    gender: 'pria',
    targetHeight: 1.74,
    clothMaterials: ['body_main', 'cloth_1'],
    credit: ASIA_CHAR_CREDIT,
  },
  {
    id: 'ibu_warga',
    label: 'Ibu-ibu',
    shortLabel: 'Ibu',
    subtitle: 'Kebaya & selendang',
    url: '/models/chars/ibu_warga.glb',
    gender: 'wanita',
    targetHeight: 1.65,
    clothMaterials: ['body_main', 'cloth_1', 'shoulder_cloth'],
    credit: ASIA_CHAR_CREDIT,
  },
  {
    id: 'pemuda_warga',
    label: 'Pemuda',
    shortLabel: 'Pemuda',
    subtitle: 'Kemeja rapi harian',
    url: '/models/chars/pemuda_warga.glb',
    gender: 'pria',
    targetHeight: 1.75,
    clothMaterials: ['body_main'],
    credit: ASIA_CHAR_CREDIT,
  },
  {
    id: 'pemudi_warga',
    label: 'Pemudi',
    shortLabel: 'Pemudi',
    subtitle: 'Berhijab rapi harian',
    url: '/models/chars/pemudi_warga.glb',
    gender: 'wanita',
    targetHeight: 1.65,
    clothMaterials: ['body_main'],
    credit: ASIA_CHAR_CREDIT,
  },
  ...NEW_ADULT_CHAR_OPTIONS,
  ...NEW_CHILD_CHAR_OPTIONS,
];

export const CUSTOM_GLB_URL_PREFIX = 'server://custom_glb';

export const CUSTOM_GLB_PRESET_SPEC: CharacterPresetSpec = {
  id: CUSTOM_GLB_PRESET_ID,
  label: 'Model Upload (.glb)',
  shortLabel: 'Upload',
  subtitle: 'Model 3D unggahan admin',
  url: CUSTOM_GLB_URL_PREFIX,
  format: 'glb',
  gender: 'pria',
  targetHeight: CUSTOM_GLB_DEFAULT_HEIGHT,
  clothMaterials: [],
  credit: 'Model kustom yang diunggah admin',
};

export const CHARACTER_PRESETS_BY_ID: Record<CharacterPresetId, CharacterPresetSpec> =
  CHARACTER_PRESET_OPTIONS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    { [CUSTOM_GLB_PRESET_ID]: CUSTOM_GLB_PRESET_SPEC } as Record<CharacterPresetId, CharacterPresetSpec>
  );

export function getDefaultPresetForRole(role: RoleId): CharacterPresetId {
  switch (role) {
    case 'ibu':
      return 'ibu_warga';
    case 'mbak':
      return 'pemudi_warga';
    case 'pemuda':
    case 'kurir':
    case 'mahasiswa':
    case 'anak':
      return 'pemuda_warga';
    case 'bapak':
    case 'pak_rt':
    case 'marbot':
    case 'hansip':
    default:
      return 'bapak_warga';
  }
}

export const PRESET_CLOTH_TINT_OPTIONS: Array<{ label: string; hex: number; css: string }> = [
  { label: 'Asli', hex: 0xffffff, css: '#e2e8f0' },
  { label: 'Krem', hex: 0xf6ebd4, css: '#f6ebd4' },
  { label: 'Biru Langit', hex: 0x93c5fd, css: '#93c5fd' },
  { label: 'Biru Tua', hex: 0x6085b8, css: '#6085b8' },
  { label: 'Sage', hex: 0x9cc5a8, css: '#9cc5a8' },
  { label: 'Hijau', hex: 0x6ee7a0, css: '#6ee7a0' },
  { label: 'Kuning', hex: 0xfde047, css: '#fde047' },
  { label: 'Oranye', hex: 0xfdba74, css: '#fdba74' },
  { label: 'Merah Muda', hex: 0xf9a8d4, css: '#f9a8d4' },
  { label: 'Marun', hex: 0xc47b82, css: '#c47b82' },
  { label: 'Ungu', hex: 0xc4b5fd, css: '#c4b5fd' },
  { label: 'Abu', hex: 0x94a3b8, css: '#94a3b8' },
];

export const PLAYER_MAX_TEX_SIZE = 1024;
export const NPC_MAX_TEX_SIZE = 512;
export const LOW_RAM_PLAYER_MAX_TEX_SIZE = 512;
export const LOW_RAM_NPC_MAX_TEX_SIZE = 256;
const MAX_CACHED_PRESETS = 3;
let maxCachedPresetsLimit = MAX_CACHED_PRESETS;

export function setLowMemoryCharCache(enabled: boolean): void {
  maxCachedPresetsLimit = enabled ? 1 : MAX_CACHED_PRESETS;
}

const COLOR_TEX_SLOTS = ['map', 'emissiveMap'] as const;
const DATA_TEX_SLOTS = [
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'alphaMap',
  'bumpMap',
  'specularMap',
] as const;

interface CachedPresetAsset {
  key: string;
  url: string;
  maxTexSize: number;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  refs: number;
  lastUsedAt: number;
  geometries: Set<THREE.BufferGeometry>;
  materials: Set<THREE.Material>;
  textures: Set<THREE.Texture>;
}

const TRANSPARENT_1PX_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

const gltfLoader = new GLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);
gltfLoader.setCrossOrigin('anonymous');

// Redirect embedded relative texture paths inside Rocketbox FBXs to a harmless 1x1 PNG
// so the browser does not emit 404 console errors before we attach the TGA textures manually.
const fbxLoadingManager = new THREE.LoadingManager();
fbxLoadingManager.setURLModifier((url) => {
  if (/\.(tga|png|jpe?g|bmp|tiff?|dds|psd)(\?|$)/i.test(url)) {
    return TRANSPARENT_1PX_PNG;
  }
  return url;
});
const fbxLoader = new FBXLoader(fbxLoadingManager);
fbxLoader.setCrossOrigin('anonymous');

const tgaLoader = new TGALoader();
tgaLoader.setCrossOrigin('anonymous');

const texLoader = new THREE.TextureLoader();
texLoader.setCrossOrigin('anonymous');

function loadCharacterTexture(url: string): Promise<THREE.Texture> {
  if (/\.tga(\?|$)/i.test(url)) {
    return tgaLoader.loadAsync(url);
  }
  return texLoader.loadAsync(url);
}

const assetCache = new Map<string, Promise<CachedPresetAsset | null>>();
const resolvedAssets = new Map<string, CachedPresetAsset>();
const geometryRefCounts = new Map<THREE.BufferGeometry, number>();

function getTextureDimensions(tex: THREE.Texture): { w: number; h: number } | null {
  const img = tex.image as
    | { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }
    | null
    | undefined;
  if (!img) return null;
  const w = Number(img.naturalWidth || img.width || 0);
  const h = Number(img.naturalHeight || img.height || 0);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  return { w, h };
}

function releaseTextureImageMemory(tex: THREE.Texture): void {
  const img = tex.image as
    | (ImageBitmap & { close?: () => void })
    | HTMLCanvasElement
    | { data?: ArrayBufferView | null; width?: number; height?: number }
    | null
    | undefined;
  if (img && typeof (img as ImageBitmap).close === 'function') {
    try {
      (img as ImageBitmap).close();
    } catch {
      // ignore already-closed bitmaps
    }
  } else if (typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) {
    img.width = 0;
    img.height = 0;
  } else if (img && 'data' in img) {
    img.data = null;
    img.width = 0;
    img.height = 0;
  }
  tex.dispose();
}

/**
 * Downscales a texture via an offscreen <canvas> so its longest side is at most
 * `maxSize` px. When `disposeOriginal` is true, the original high-res texture
 * (and underlying ImageBitmap if applicable) is disposed immediately after drawing.
 */
export function downscaleTextureViaCanvas(
  origTex: THREE.Texture,
  maxSize: number,
  isColorMap: boolean,
  disposeOriginal = true
): THREE.Texture {
  const targetColorSpace = isColorMap ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  const dims = getTextureDimensions(origTex);
  const rawImg = origTex.image as { data?: Uint8Array | Uint8ClampedArray; width?: number; height?: number } | null;
  const isDataTex = Boolean(
    origTex instanceof THREE.DataTexture &&
      rawImg &&
      rawImg.data &&
      rawImg.width &&
      rawImg.height &&
      rawImg.data.byteLength === rawImg.width * rawImg.height * 4
  );

  if (!dims || (!isDataTex && Math.max(dims.w, dims.h) <= maxSize)) {
    if (origTex.colorSpace !== targetColorSpace) {
      origTex.colorSpace = targetColorSpace;
      origTex.needsUpdate = true;
    }
    return origTex;
  }

  const scale = Math.min(1, maxSize / Math.max(dims.w, dims.h));
  const targetW = Math.max(1, Math.round(dims.w * scale));
  const targetH = Math.max(1, Math.round(dims.h * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    origTex.colorSpace = targetColorSpace;
    return origTex;
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  let tmpCanvas: HTMLCanvasElement | null = null;
  try {
    if (isDataTex && rawImg?.data && rawImg.width && rawImg.height) {
      // Convert raw RGBA DataTexture (e.g. from TGALoader) through a temp canvas so we can
      // resize cleanly and release the ~12.5 MB uncompressed TGA buffer immediately.
      tmpCanvas = document.createElement('canvas');
      tmpCanvas.width = rawImg.width;
      tmpCanvas.height = rawImg.height;
      const tmpCtx = tmpCanvas.getContext('2d');
      if (!tmpCtx) throw new Error('2D context unavailable for DataTexture conversion');
      const clamped = new Uint8ClampedArray(rawImg.data);
      const imageData = new ImageData(clamped, rawImg.width, rawImg.height);
      tmpCtx.putImageData(imageData, 0, 0);
      ctx.drawImage(tmpCanvas, 0, 0, targetW, targetH);
    } else {
      ctx.drawImage(origTex.image as CanvasImageSource, 0, 0, targetW, targetH);
    }
  } catch {
    canvas.width = 0;
    canvas.height = 0;
    origTex.colorSpace = targetColorSpace;
    return origTex;
  } finally {
    if (tmpCanvas) {
      tmpCanvas.width = 0;
      tmpCanvas.height = 0;
      tmpCanvas = null;
    }
  }

  const resized = new THREE.CanvasTexture(canvas);
  resized.name = origTex.name;
  resized.flipY = origTex.flipY;
  resized.wrapS = origTex.wrapS;
  resized.wrapT = origTex.wrapT;
  resized.minFilter = origTex.minFilter;
  resized.magFilter = origTex.magFilter;
  resized.anisotropy = Math.min(origTex.anisotropy || 1, 4);
  resized.repeat.copy(origTex.repeat);
  resized.offset.copy(origTex.offset);
  resized.rotation = origTex.rotation;
  resized.center.copy(origTex.center);
  resized.channel = origTex.channel;
  resized.colorSpace = targetColorSpace;
  resized.generateMipmaps = true;
  resized.needsUpdate = true;

  if (disposeOriginal) {
    releaseTextureImageMemory(origTex);
  }
  return resized;
}

/**
 * Downscales all textures on every material inside `root` via canvas to `maxSize`
 * and optionally disposes the original textures from memory.
 */
export function optimizeObjectTextures(
  root: THREE.Object3D,
  maxSize: number,
  options?: { disposeOriginal?: boolean; cloneMaterialsFirst?: boolean }
): void {
  const disposeOriginal = options?.disposeOriginal ?? true;
  const cloneMaterialsFirst = options?.cloneMaterialsFirst ?? false;
  const remapped = new Map<THREE.Texture, THREE.Texture>();
  const originalsToDispose = new Set<THREE.Texture>();

  const processMaterial = (origMat: THREE.Material): THREE.Material => {
    const mat = cloneMaterialsFirst ? origMat.clone() : origMat;
    const record = mat as unknown as Record<string, unknown>;

    const applySlot = (slot: string, isColorMap: boolean) => {
      const candidate = record[slot];
      if (!(candidate instanceof THREE.Texture)) return;
      let next = remapped.get(candidate);
      if (!next) {
        // Defer disposing originals until every material slot has been remapped
        next = downscaleTextureViaCanvas(candidate, maxSize, isColorMap, false);
        remapped.set(candidate, next);
        if (next !== candidate && disposeOriginal) {
          originalsToDispose.add(candidate);
        }
      }
      if (next !== candidate) {
        record[slot] = next;
        mat.needsUpdate = true;
      }
    };

    for (const slot of COLOR_TEX_SLOTS) applySlot(slot, true);
    for (const slot of DATA_TEX_SLOTS) applySlot(slot, false);
    return mat;
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(processMaterial);
    } else if (obj.material) {
      obj.material = processMaterial(obj.material);
    }
  });

  if (disposeOriginal) {
    for (const oldTex of originalsToDispose) {
      releaseTextureImageMemory(oldTex);
    }
  }
}

function collectAssetResources(root: THREE.Object3D): {
  geometries: Set<THREE.BufferGeometry>;
  materials: Set<THREE.Material>;
  textures: Set<THREE.Texture>;
} {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.geometry instanceof THREE.BufferGeometry) {
      geometries.add(obj.geometry);
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      materials.add(mat);
      const record = mat as unknown as Record<string, unknown>;
      for (const slot of [...COLOR_TEX_SLOTS, ...DATA_TEX_SLOTS]) {
        const tex = record[slot];
        if (tex instanceof THREE.Texture) {
          textures.add(tex);
        }
      }
    }
  });

  return { geometries, materials, textures };
}

function registerGeometryRefs(geometries: Set<THREE.BufferGeometry>): void {
  for (const g of geometries) {
    geometryRefCounts.set(g, (geometryRefCounts.get(g) ?? 0) + 1);
  }
}

function disposeCachedAsset(asset: CachedPresetAsset): void {
  for (const tex of asset.textures) {
    releaseTextureImageMemory(tex);
  }
  asset.textures.clear();

  for (const mat of asset.materials) {
    mat.dispose();
  }
  asset.materials.clear();

  for (const geo of asset.geometries) {
    const nextCount = (geometryRefCounts.get(geo) ?? 1) - 1;
    if (nextCount <= 0) {
      geometryRefCounts.delete(geo);
      geo.dispose();
    } else {
      geometryRefCounts.set(geo, nextCount);
    }
  }
  asset.geometries.clear();

  assetCache.delete(asset.key);
  resolvedAssets.delete(asset.key);
}

/**
 * Disposes unused (refCount === 0) cached character assets.
 * When `forceAll` is false, keeps up to `MAX_CACHED_PRESETS` most recently used entries.
 */
export function disposeUnusedPresetAssets(forceAll = false): void {
  const unused = Array.from(resolvedAssets.values())
    .filter((a) => a.refs <= 0)
    .sort((a, b) => a.lastUsedAt - b.lastUsedAt);

  if (forceAll) {
    for (const a of unused) {
      disposeCachedAsset(a);
    }
    if (resolvedAssets.size === 0) {
      assetCache.clear();
    }
    return;
  }

  let total = resolvedAssets.size;
  for (const a of unused) {
    if (total <= maxCachedPresetsLimit) break;
    disposeCachedAsset(a);
    total -= 1;
  }
}

export function clearCustomGlbCache(): void {
  for (const key of Array.from(assetCache.keys())) {
    if (key.startsWith(CUSTOM_GLB_URL_PREFIX)) {
      const resolved = resolvedAssets.get(key);
      if (resolved && resolved.refs <= 0) {
        disposeCachedAsset(resolved);
      } else {
        assetCache.delete(key);
      }
    }
  }
}

function buildCacheKey(url: string, maxTexSize: number): string {
  return `${url}::${maxTexSize}`;
}

function buildAssetEntry(
  key: string,
  url: string,
  maxTexSize: number,
  scene: THREE.Group,
  animations: THREE.AnimationClip[],
  derivedFromHigherTier: boolean
): CachedPresetAsset {
  optimizeObjectTextures(scene, maxTexSize, {
    disposeOriginal: !derivedFromHigherTier,
    cloneMaterialsFirst: derivedFromHigherTier,
  });

  // Freeze any textures that didn't need resizing if derived so they aren't shared across entries
  const resources = collectAssetResources(scene);
  if (derivedFromHigherTier) {
    const higherTexClone = new Map<THREE.Texture, THREE.Texture>();
    const higherEntry = resolvedAssets.get(buildCacheKey(url, PLAYER_MAX_TEX_SIZE));
    if (higherEntry) {
      scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          const record = mat as unknown as Record<string, unknown>;
          for (const slot of [...COLOR_TEX_SLOTS, ...DATA_TEX_SLOTS]) {
            const tex = record[slot];
            if (tex instanceof THREE.Texture && higherEntry.textures.has(tex)) {
              let copy = higherTexClone.get(tex);
              if (!copy) {
                copy = tex.clone();
                copy.needsUpdate = true;
                higherTexClone.set(tex, copy);
              }
              record[slot] = copy;
              mat.needsUpdate = true;
            }
          }
        }
      });
    }
  }

  const finalRes = derivedFromHigherTier ? collectAssetResources(scene) : resources;
  registerGeometryRefs(finalRes.geometries);

  const entry: CachedPresetAsset = {
    key,
    url,
    maxTexSize,
    scene,
    animations,
    refs: 0,
    lastUsedAt: Date.now(),
    geometries: finalRes.geometries,
    materials: finalRes.materials,
    textures: finalRes.textures,
  };
  resolvedAssets.set(key, entry);
  return entry;
}

function disposeTempObjectResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.geometry) {
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      const record = mat as unknown as Record<string, unknown>;
      for (const slot of [...COLOR_TEX_SLOTS, ...DATA_TEX_SLOTS]) {
        const tex = record[slot];
        if (tex instanceof THREE.Texture) {
          releaseTextureImageMemory(tex);
        }
      }
      mat.dispose();
    }
  });
}

function retargetRocketboxClip(
  sourceClip: THREE.AnimationClip,
  clipName: 'idle' | 'walk' | 'run',
  childNodeNames: Set<string>,
  rootBoneName: string,
  childBindPos: THREE.Vector3
): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];

  for (const track of sourceClip.tracks) {
    const dotIdx = track.name.lastIndexOf('.');
    if (dotIdx <= 0) continue;

    const rawNodeName = track.name.slice(0, dotIdx);
    const prop = track.name.slice(dotIdx + 1);

    // Skip Footsteps helper and scale tracks
    if (rawNodeName.toLowerCase().includes('footsteps') || prop === 'scale') continue;

    // Remap adult animation skeleton prefix (Bip01) to child skeleton prefix (Bip02)
    let targetNode = rawNodeName.replace(/^Bip01(?=\.|_| |$)/, rootBoneName);
    if (!childNodeNames.has(targetNode)) {
      const altUnderscore = targetNode.replace(/ /g, '_');
      const altSpace = targetNode.replace(/_/g, ' ');
      if (childNodeNames.has(altUnderscore)) {
        targetNode = altUnderscore;
      } else if (childNodeNames.has(altSpace)) {
        targetNode = altSpace;
      } else {
        continue;
      }
    }

    if (prop === 'quaternion') {
      tracks.push(
        new THREE.QuaternionKeyframeTrack(
          `${targetNode}.quaternion`,
          Float32Array.from(track.times),
          Float32Array.from(track.values)
        )
      );
    } else if (prop === 'position' && targetNode === rootBoneName) {
      // Strip horizontal (X/Z) root displacement so walk/run stays in-place and scale Y bobbing to child hip height
      const values = Float32Array.from(track.values);
      const count = Math.floor(values.length / 3);
      if (count <= 0) continue;

      let sumY = 0;
      for (let i = 0; i < count; i++) {
        sumY += values[i * 3 + 1];
      }
      const animAvgY = sumY / count;
      const hipRatio =
        animAvgY > 1 && childBindPos.y > 1
          ? THREE.MathUtils.clamp(childBindPos.y / animAvgY, 0.4, 1.2)
          : 1.0;

      for (let i = 0; i < count; i++) {
        values[i * 3] = childBindPos.x;
        values[i * 3 + 1] = childBindPos.y + (values[i * 3 + 1] - animAvgY) * hipRatio;
        values[i * 3 + 2] = childBindPos.z;
      }

      tracks.push(
        new THREE.VectorKeyframeTrack(
          `${targetNode}.position`,
          Float32Array.from(track.times),
          values
        )
      );
    }
    // Non-root .position tracks are dropped to preserve child limb proportions
  }

  return new THREE.AnimationClip(clipName, sourceClip.duration, tracks);
}

async function loadRocketboxChildAsset(
  spec: CharacterPresetSpec
): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
  if (!spec.bodyTexUrl || !spec.headTexUrl || !spec.animUrls) {
    throw new Error(`Spesifikasi FBX Rocketbox tidak lengkap untuk ${spec.id}`);
  }

  const [modelGroup, bodyTex, headTex, idleGroup, walkGroup, runGroup] = await Promise.all([
    fbxLoader.loadAsync(spec.url),
    loadCharacterTexture(spec.bodyTexUrl),
    loadCharacterTexture(spec.headTexUrl),
    fbxLoader.loadAsync(spec.animUrls.idle),
    fbxLoader.loadAsync(spec.animUrls.walk),
    fbxLoader.loadAsync(spec.animUrls.run),
  ]);

  bodyTex.colorSpace = THREE.SRGBColorSpace;
  bodyTex.needsUpdate = true;
  headTex.colorSpace = THREE.SRGBColorSpace;
  headTex.needsUpdate = true;

  const bodyMat = new THREE.MeshStandardMaterial({
    name: `${spec.id}_body`,
    map: bodyTex,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.FrontSide,
  });
  const headMat = new THREE.MeshStandardMaterial({
    name: `${spec.id}_head`,
    map: headTex,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.FrontSide,
  });

  const childNodeNames = new Set<string>();
  let rootBone: THREE.Object3D | null = null;
  const dummyMaterialsToDispose = new Set<THREE.Material>();

  modelGroup.traverse((obj) => {
    if (obj.name) {
      childNodeNames.add(obj.name);
      if (!rootBone && (obj.name === 'Bip02' || obj.name === 'Bip01')) {
        rootBone = obj;
      }
    }
    if (!(obj instanceof THREE.Mesh)) return;
    const meshName = (obj.name || '').toLowerCase();
    const mapMat = (origMat: THREE.Material): THREE.Material => {
      dummyMaterialsToDispose.add(origMat);
      const mName = (origMat.name || '').toLowerCase();
      if (mName.includes('head') || (!mName.includes('body') && meshName.includes('head'))) {
        return headMat;
      }
      return bodyMat;
    };
    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(mapMat);
    } else if (obj.material) {
      obj.material = mapMat(obj.material);
    }
  });

  for (const mat of dummyMaterialsToDispose) {
    const record = mat as unknown as Record<string, unknown>;
    for (const slot of [...COLOR_TEX_SLOTS, ...DATA_TEX_SLOTS]) {
      const tex = record[slot];
      if (tex instanceof THREE.Texture && tex !== bodyTex && tex !== headTex) {
        releaseTextureImageMemory(tex);
      }
    }
    mat.dispose();
  }

  const rootBoneObj = rootBone as THREE.Object3D | null;
  const rootBoneName = rootBoneObj?.name || 'Bip02';
  const childBindPos = rootBoneObj ? rootBoneObj.position.clone() : new THREE.Vector3(0, 72, 0);

  const animations: THREE.AnimationClip[] = [];
  const animSources: Array<{ name: 'idle' | 'walk' | 'run'; group: THREE.Group }> = [
    { name: 'idle', group: idleGroup },
    { name: 'walk', group: walkGroup },
    { name: 'run', group: runGroup },
  ];

  for (const src of animSources) {
    const rawClip = src.group.animations[0];
    if (rawClip) {
      animations.push(
        retargetRocketboxClip(rawClip, src.name, childNodeNames, rootBoneName, childBindPos)
      );
    }
    disposeTempObjectResources(src.group);
  }

  return { scene: modelGroup, animations };
}

function stripHorizontalRootMotion(clip: THREE.AnimationClip): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const track of clip.tracks) {
    if (track.name.endsWith('.position') && track instanceof THREE.VectorKeyframeTrack) {
      const vals = Float32Array.from(track.values);
      if (vals.length >= 3) {
        const baseX = vals[0];
        const baseZ = vals[2];
        for (let i = 0; i < vals.length; i += 3) {
          vals[i] = baseX;
          vals[i + 2] = baseZ;
        }
      }
      tracks.push(new THREE.VectorKeyframeTrack(track.name, Float32Array.from(track.times), vals));
    } else {
      tracks.push(track);
    }
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

async function loadCustomGlbAsset(
  maxTexSize: number
): Promise<CachedPresetAsset | null> {
  const meta = await loadCustomGlbMeta();
  if (!meta?.modelUrl) return null;

  const versionUrl = `${CUSTOM_GLB_URL_PREFIX}@${meta.modelUrl}`;
  const key = buildCacheKey(versionUrl, maxTexSize);
  const existing = assetCache.get(key);
  if (existing) {
    const resolved = resolvedAssets.get(key);
    if (resolved) resolved.lastUsedAt = Date.now();
    return existing;
  }

  // Drop older custom GLB revisions from cache if unreferenced
  for (const oldKey of Array.from(resolvedAssets.keys())) {
    if (oldKey.startsWith(CUSTOM_GLB_URL_PREFIX) && oldKey !== key) {
      const oldEntry = resolvedAssets.get(oldKey);
      if (oldEntry && oldEntry.refs <= 0) {
        disposeCachedAsset(oldEntry);
      }
    }
  }

  const promise = (async () => {
    try {
      await MeshoptDecoder.ready;
      const gltf = await gltfLoader.loadAsync(meta.modelUrl);
      const rawClips = Array.isArray(gltf.animations) ? gltf.animations : [];
      const clips = rawClips.map(stripHorizontalRootMotion);
      return buildAssetEntry(key, versionUrl, maxTexSize, gltf.scene, clips, false);
    } catch (err) {
      console.error(`[Karakter 3D] Gagal memuat model upload dari ${meta.modelUrl}:`, err);
      assetCache.delete(key);
      return null;
    }
  })();

  assetCache.set(key, promise);
  return promise;
}

function loadPresetAsset(
  spec: CharacterPresetSpec,
  maxTexSize: number
): Promise<CachedPresetAsset | null> {
  if (spec.id === CUSTOM_GLB_PRESET_ID) {
    return loadCustomGlbAsset(maxTexSize);
  }
  const key = buildCacheKey(spec.url, maxTexSize);
  const existing = assetCache.get(key);
  if (existing) {
    const resolved = resolvedAssets.get(key);
    if (resolved) resolved.lastUsedAt = Date.now();
    return existing;
  }

  // If NPC (512px) is requested and Player (1024px) is already cached, derive locally without re-downloading
  if (maxTexSize < PLAYER_MAX_TEX_SIZE) {
    const higher = resolvedAssets.get(buildCacheKey(spec.url, PLAYER_MAX_TEX_SIZE));
    if (higher) {
      const clonedScene = SkeletonUtils.clone(higher.scene) as THREE.Group;
      const derived = buildAssetEntry(key, spec.url, maxTexSize, clonedScene, higher.animations, true);
      const promise = Promise.resolve(derived);
      assetCache.set(key, promise);
      return promise;
    }
  }

  const promise = (async () => {
    try {
      if (spec.format === 'fbx_rocketbox') {
        const loaded = await loadRocketboxChildAsset(spec);
        return buildAssetEntry(key, spec.url, maxTexSize, loaded.scene, loaded.animations, false);
      }
      await MeshoptDecoder.ready;
      const gltf = await gltfLoader.loadAsync(spec.url);
      return buildAssetEntry(key, spec.url, maxTexSize, gltf.scene, gltf.animations, false);
    } catch (err) {
      console.error(`[Karakter 3D] Gagal memuat model dari ${spec.url}:`, err);
      assetCache.delete(key);
      return null;
    }
  })();

  assetCache.set(key, promise);
  return promise;
}

function pickAction(
  actions: Record<string, THREE.AnimationAction>,
  names: string[],
  fuzzy = false
): THREE.AnimationAction | null {
  for (const n of names) {
    if (actions[n]) return actions[n];
  }
  if (fuzzy) {
    const entries = Object.entries(actions);
    for (const n of names) {
      const found = entries.find(([k]) => k.includes(n));
      if (found) return found[1];
    }
  }
  return null;
}

export type AvatarLoadStatus = 'loading' | 'ready' | 'error';

/**
 * Loads an Asia 3D Assets character GLB lazily on selection and attaches a
 * `SkeletonUtils.clone()` instance to a CharacterRig anchor.
 * Textures are downscaled via canvas (1024px player / 512px NPC) with original
 * high-res textures disposed immediately from memory.
 */
export function attachPresetAvatarToRig(
  rig: CharacterRig,
  presetId: CharacterPresetId,
  shirtColor: number,
  isAlive: () => boolean,
  options?: {
    isNpc?: boolean;
    maxTexOverride?: number;
    customParts?: CustomGlbPartsConfig;
    onStatus?: (status: AvatarLoadStatus) => void;
  }
): void {
  const spec = CHARACTER_PRESETS_BY_ID[presetId];
  if (!spec) {
    console.error(`[Karakter 3D] Preset tidak dikenal: ${presetId}`);
    rig.bodyPivot.visible = true;
    options?.onStatus?.('error');
    return;
  }

  const maxTexSize =
    options?.maxTexOverride ?? (options?.isNpc ? NPC_MAX_TEX_SIZE : PLAYER_MAX_TEX_SIZE);

  // Keep procedural body visible while downloading so fallback is seamless
  rig.bodyPivot.visible = true;
  options?.onStatus?.('loading');

  let disposed = false;
  let mixer: THREE.AnimationMixer | null = null;
  let clonedRoot: THREE.Group | null = null;
  let wrapper: THREE.Group | null = null;
  let retainedAsset: CachedPresetAsset | null = null;
  const clonedMaterials: THREE.Material[] = [];

  rig.disposeExternal = () => {
    disposed = true;
    rig.updateExternalAnim = undefined;
    if (mixer) {
      mixer.stopAllAction();
      if (clonedRoot) {
        mixer.uncacheRoot(clonedRoot);
      }
      mixer = null;
    }
    if (wrapper) {
      rig.root.remove(wrapper);
      wrapper = null;
    }
    clonedRoot = null;
    for (const m of clonedMaterials) {
      m.dispose();
    }
    clonedMaterials.length = 0;
    if (retainedAsset) {
      retainedAsset.refs = Math.max(0, retainedAsset.refs - 1);
      retainedAsset.lastUsedAt = Date.now();
      retainedAsset = null;
      disposeUnusedPresetAssets(false);
    }
  };

  const isCustomGlb = spec.id === CUSTOM_GLB_PRESET_ID;
  Promise.all([
    loadPresetAsset(spec, maxTexSize),
    isCustomGlb ? loadCustomGlbMeta() : Promise.resolve<CustomGlbMeta | null>(null),
  ]).then(([asset, customMeta]) => {
    if (disposed || !isAlive()) {
      if (asset) {
        asset.lastUsedAt = Date.now();
        disposeUnusedPresetAssets(false);
      }
      return;
    }
    if (!asset) {
      // Fallback to legacy procedural avatar on download failure
      rig.bodyPivot.visible = true;
      options?.onStatus?.('error');
      return;
    }

    retainedAsset = asset;
    asset.refs += 1;
    asset.lastUsedAt = Date.now();

    const cloned = SkeletonUtils.clone(asset.scene) as THREE.Group;
    clonedRoot = cloned;
    const clothSet = new Set(spec.clothMaterials.map((s) => s.toLowerCase()));
    const applyTint =
      clothSet.size > 0 && Number.isFinite(shirtColor) && shirtColor >= 0 && shirtColor < 0xffffff;

    // Resolve modular node visibility for buat_karakter_kustom_64da1b7c.py assets.
    // Multi-primitive nodes (e.g. Baju_Kaos, Celana_Pendek) become a Group with
    // child meshes named Baju_Kaos_1 / Baju_Kaos_2 in GLTFLoader — only toggle the
    // top-level part node so child primitive meshes are never hidden accidentally.
    const customParts = options?.customParts;
    const isModularPartName = (name: string) =>
      name.startsWith('Rambut_') || name.startsWith('Baju_') || name.startsWith('Celana_');
    const partNodes: THREE.Object3D[] = [];
    if (isCustomGlb) {
      const collectPartNodes = (node: THREE.Object3D) => {
        for (const child of node.children) {
          if (child.name && isModularPartName(child.name)) {
            partNodes.push(child);
          } else {
            collectPartNodes(child);
          }
        }
      };
      collectPartNodes(cloned);
    }
    const availableNodes = partNodes.map((n) => n.name);
    const hairNodes = getCustomNodeOptions(availableNodes, 'Rambut_');
    const topNodes = getCustomNodeOptions(availableNodes, 'Baju_');
    const bottomNodes = getCustomNodeOptions(availableNodes, 'Celana_');
    const chosenHair =
      customParts?.hair && hairNodes.includes(customParts.hair) ? customParts.hair : hairNodes[0];
    const chosenTop =
      customParts?.top && topNodes.includes(customParts.top) ? customParts.top : topNodes[0];
    const chosenBottom =
      customParts?.bottom && bottomNodes.includes(customParts.bottom)
        ? customParts.bottom
        : bottomNodes[0];

    for (const partObj of partNodes) {
      if (partObj.name.startsWith('Rambut_') && chosenHair) {
        partObj.visible = partObj.name === chosenHair;
      } else if (partObj.name.startsWith('Baju_') && chosenTop) {
        partObj.visible = partObj.name === chosenTop;
      } else if (partObj.name.startsWith('Celana_') && chosenBottom) {
        partObj.visible = partObj.name === chosenBottom;
      }
    }

    const customMatHex: Record<string, string> = isCustomGlb
      ? {
          rambut: customParts?.hairColor || CUSTOM_CHAR_DEFAULTS.hair,
          baju: customParts?.shirtColor || CUSTOM_CHAR_DEFAULTS.shirt,
          celana: customParts?.pantsColor || CUSTOM_CHAR_DEFAULTS.pants,
          sepatu: customParts?.shoeColor || CUSTOM_CHAR_DEFAULTS.shoe,
        }
      : {};

    cloned.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const nextMats = mats.map((origMat) => {
        if (!(origMat instanceof THREE.MeshStandardMaterial)) return origMat;
        const m = origMat.clone();
        clonedMaterials.push(m);
        if (m.map) {
          m.map.colorSpace = THREE.SRGBColorSpace;
        }
        const mName = (m.name || '').toLowerCase();
        // Crisp cutouts for hair strands / eyelashes
        if (mName.includes('strands') || mName.includes('lash')) {
          m.alphaTest = 0.35;
          m.side = THREE.DoubleSide;
          m.transparent = false;
          m.depthWrite = true;
        }
        // Apply exact linear tinting matching buat_karakter_kustom_64da1b7c.py (BASE = 235)
        if (isCustomGlb && mName !== 'tetap' && customMatHex[mName]) {
          const [lr, lg, lb] = computeCustomCharTintRgb(customMatHex[mName]);
          m.color.setRGB(lr, lg, lb);
        } else if (applyTint && (clothSet.has(mName) || Array.from(clothSet).some((k) => mName.startsWith(k)))) {
          // Apply shirt/cloth tint only to designated clothing materials
          m.color.setHex(shirtColor);
        }
        return m;
      });
      obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
    });

    if (isCustomGlb && customMeta?.rotDeg) {
      cloned.rotation.y = THREE.MathUtils.degToRad(customMeta.rotDeg);
    }

    wrapper = new THREE.Group();
    wrapper.add(cloned);

    const clips = asset.animations;
    if (clips.length > 0) {
      mixer = new THREE.AnimationMixer(cloned);
      const actions: Record<string, THREE.AnimationAction> = {};
      for (const clip of clips) {
        const key = (clip.name || 'anim').toLowerCase();
        actions[key] = mixer.clipAction(clip);
      }

      const idleAct = pickAction(
        actions,
        isCustomGlb ? ['idle', 'idle_breathe', 'stand', 'breath', 'diam'] : ['idle', 'idle_breathe'],
        isCustomGlb
      );
      const walkAct = pickAction(
        actions,
        isCustomGlb ? ['walk', 'stroll', 'jalan'] : ['walk', 'stroll'],
        isCustomGlb
      );
      const runAct =
        pickAction(
          actions,
          isCustomGlb ? ['run', 'sprint', 'jog', 'lari'] : ['run'],
          isCustomGlb
        ) ?? walkAct;

      let activeMode: 'idle' | 'walk' | 'run' = 'idle';
      let currentAct: THREE.AnimationAction | null = idleAct ?? walkAct ?? Object.values(actions)[0] ?? null;
      let currentTimeScale = 1.0;
      if (currentAct) {
        currentAct.reset().play();
      }
      // Step once immediately so the avatar never flashes A-pose and bounds match true idle feet
      mixer.update(0.016);

      rig.updateExternalAnim = (dt: number, moving: boolean, sprinting: boolean) => {
        if (!mixer) return;
        const nextMode: 'idle' | 'walk' | 'run' = moving ? (sprinting ? 'run' : 'walk') : 'idle';
        const targetTimeScale = nextMode === 'run' && runAct === walkAct ? 1.52 : 1.0;
        if (nextMode !== activeMode) {
          const target =
            nextMode === 'run' ? runAct : nextMode === 'walk' ? walkAct : idleAct;
          if (target && target !== currentAct) {
            const fadeSec = nextMode === 'run' ? 0.18 : 0.26;
            target.reset().setEffectiveTimeScale(targetTimeScale);
            target.setEffectiveWeight(1);
            target.play();
            if (currentAct) {
              currentAct.crossFadeTo(target, fadeSec, false);
            }
            currentAct = target;
            currentTimeScale = targetTimeScale;
          }
          activeMode = nextMode;
        } else if (currentAct) {
          currentTimeScale = THREE.MathUtils.damp(currentTimeScale, targetTimeScale, 9, dt);
          currentAct.setEffectiveTimeScale(currentTimeScale);
        }
        mixer.update(dt);
      };
    }

    // Measure bounds once (in idle pose) and ground feet flush to y = 0
    wrapper.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Cancel parent rig.root.scale so asset presets always render at their balanced world targetHeight
    const parentScale = Math.max(0.01, rig.root.scale.y || 1);
    const desiredHeight = isCustomGlb
      ? customMeta?.targetHeight ?? spec.targetHeight
      : spec.targetHeight;
    const minValidHeight = isCustomGlb ? 0.01 : 0.1;
    if (!spec.preserveOriginalScale && Number.isFinite(size.y) && size.y > minValidHeight) {
      const s = desiredHeight / parentScale / size.y;
      cloned.scale.multiplyScalar(s);
      cloned.updateMatrixWorld(true);
      box.setFromObject(cloned);
      box.getSize(size);
      box.getCenter(center);
    }

    cloned.position.x -= center.x;
    cloned.position.z -= center.z;
    cloned.position.y -= box.min.y;
    rig.footOffsetY = 0;
    rig.headHeight = Math.max(1.2, size.y * parentScale);

    rig.bodyPivot.visible = false;
    rig.root.add(wrapper);

    disposeUnusedPresetAssets(false);
    options?.onStatus?.('ready');
  });
}

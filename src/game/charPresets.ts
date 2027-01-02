import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { CharacterGender, CharacterPresetId, CustomGlbPartsConfig } from './types';
import type { CharacterRig } from './models';
import {
  ANAK_ATLAS_PETAK,
  BAPAK_ATLAS_PETAK,
  CUSTOM_CHAR_DEFAULTS,
  CUSTOM_GLB_DEFAULT_HEIGHT,
  CUSTOM_GLB_PRESET_ID,
  IBU_ATLAS_PETAK,
  LAKI_ATLAS_PETAK,
  MBAH_KUNG_ATLAS_PETAK,
  MBAH_KUNG_ATLAS_SIZE,
  MBAH_KUNG_COLOR_SLOTS,
  MBAH_KUNG_TILE_SIZE,
  computeCustomCharTintRgb,
  getAtlasCharacterKind,
  loadCustomGlbMetaById,
  matchPasangWarnaSlot,
  resolveAnakParts,
  resolveBapakParts,
  resolveCustomPartsForGlb,
  resolveIbuParts,
  resolveLakiParts,
  type CustomGlbMeta,
} from './customCharacterStore';

export interface CharacterPresetSpec {
  id: CharacterPresetId;
  label: string;
  shortLabel: string;
  subtitle: string;
  url: string;
  format?: 'glb';
  gender: CharacterGender;
  targetHeight: number;
  preserveOriginalScale?: boolean;
  clothMaterials: string[];
  credit: string;
}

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

export const CHARACTER_PRESETS_BY_ID: Record<CharacterPresetId, CharacterPresetSpec> = {
  [CUSTOM_GLB_PRESET_ID]: CUSTOM_GLB_PRESET_SPEC,
};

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

const gltfLoader = new GLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);
gltfLoader.setCrossOrigin('anonymous');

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
  maxTexSize: number,
  customGlbId?: string,
  allowNpcOnly = false
): Promise<CachedPresetAsset | null> {
  const meta = await loadCustomGlbMetaById(customGlbId, false, { allowNpcOnly });
  if (!meta?.modelUrl) return null;

  const versionUrl = `${CUSTOM_GLB_URL_PREFIX}@${meta.modelUrl}`;
  const key = buildCacheKey(versionUrl, maxTexSize);
  const existing = assetCache.get(key);
  if (existing) {
    const resolved = resolvedAssets.get(key);
    if (resolved) resolved.lastUsedAt = Date.now();
    return existing;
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
  maxTexSize: number,
  customGlbId?: string,
  allowNpcOnly = false
): Promise<CachedPresetAsset | null> {
  if (spec.id === CUSTOM_GLB_PRESET_ID) {
    return loadCustomGlbAsset(maxTexSize, customGlbId, allowNpcOnly);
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
 * Loads a custom admin-uploaded character GLB lazily on selection and attaches a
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
    customGlbId?: string;
    allowNpcOnly?: boolean;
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
  const clonedTextures: THREE.Texture[] = [];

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
    for (const tex of clonedTextures) {
      releaseTextureImageMemory(tex);
    }
    clonedTextures.length = 0;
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
    loadPresetAsset(spec, maxTexSize, options?.customGlbId, options?.allowNpcOnly),
    isCustomGlb
      ? loadCustomGlbMetaById(options?.customGlbId, false, {
          allowNpcOnly: options?.allowNpcOnly,
        })
      : Promise.resolve<CustomGlbMeta | null>(null),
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
      name.startsWith('Rambut_') ||
      name.startsWith('Hijab_') ||
      name.startsWith('Baju_') ||
      name.startsWith('Celana_');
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
    const resolvedParts = resolveCustomPartsForGlb(availableNodes, customParts);
    const chosenHead = resolvedParts.hair;
    const chosenTop = resolvedParts.top;
    const chosenBottom = resolvedParts.bottom;

    for (const partObj of partNodes) {
      if ((partObj.name.startsWith('Rambut_') || partObj.name.startsWith('Hijab_')) && chosenHead) {
        partObj.visible = partObj.name === chosenHead;
      } else if (partObj.name.startsWith('Baju_') && chosenTop) {
        partObj.visible = partObj.name === chosenTop;
      } else if (partObj.name.startsWith('Celana_') && chosenBottom) {
        partObj.visible = partObj.name === chosenBottom;
      }
    }

    const customMatHex: Record<string, string> = isCustomGlb
      ? {
          rambut: customParts?.hairColor || CUSTOM_CHAR_DEFAULTS.hair,
          hijab: customParts?.hijabColor || CUSTOM_CHAR_DEFAULTS.hijab,
          baju: customParts?.shirtColor || CUSTOM_CHAR_DEFAULTS.shirt,
          celana: customParts?.pantsColor || CUSTOM_CHAR_DEFAULTS.pants,
          sepatu: customParts?.shoeColor || CUSTOM_CHAR_DEFAULTS.shoe,
        }
      : {};

    const atlasKind =
      isCustomGlb && customMeta
        ? getAtlasCharacterKind({
            label: customMeta.label,
            fileName: customMeta.fileName,
            nodeNames: customMeta.nodeNames,
            materialNames: customMeta.materialNames,
          })
        : null;

    if (atlasKind === 'bapak') {
      const bp = resolveBapakParts(customParts);
      cloned.traverse((obj) => {
        if (!(obj instanceof THREE.SkinnedMesh)) return;
        const n = obj.name;
        obj.frustumCulled = false;
        obj.visible =
          n === 'badan' ||
          (n === 'kumis' && bp.kumis) ||
          n === bp.kepala ||
          n === `rambut_${bp.rambut}` ||
          (n === `rambut_${bp.rambut}_atas` && bp.kepala === 'tanpa') ||
          n === `baju_${bp.baju}` ||
          n === `celana_${bp.celana}`;
      });
    } else if (atlasKind === 'ibu') {
      const ip = resolveIbuParts(customParts);
      cloned.traverse((obj) => {
        if (!(obj instanceof THREE.SkinnedMesh)) return;
        const n = obj.name;
        const [jenis, nama] = n.split('_');
        obj.frustumCulled = false;
        obj.visible =
          n === 'badan' ||
          (jenis === 'hijab' && nama === ip.hijab) ||
          (jenis === 'rambut' && !ip.tertutup && nama === ip.rambut) ||
          (jenis === 'baju' && nama === ip.baju) ||
          (jenis === 'celana' && ip.baju !== 'daster' && nama === ip.celana) ||
          (jenis === 'sepatu' && nama === ip.sepatu) ||
          (jenis === 'aks' &&
            ip.aksesori.includes(nama) &&
            !(ip.tertutup && (nama === 'rol' || nama === 'kalung')));
      });
    } else if (atlasKind === 'anak') {
      const ap = resolveAnakParts(customParts);
      const pilihMap: Record<string, string> = {
        rambut: ap.rambut,
        baju: ap.baju,
        bawah: ap.bawah,
        sepatu: ap.sepatu,
      };
      cloned.traverse((obj) => {
        if (!(obj instanceof THREE.SkinnedMesh)) return;
        const [jenis, nama] = obj.name.split('_');
        obj.frustumCulled = false;
        obj.visible =
          jenis === 'badan' ||
          (pilihMap[jenis] === nama && !(jenis === 'bawah' && ap.baju === 'terusan'));
      });
    } else if (atlasKind === 'laki') {
      const lp = resolveLakiParts(customParts);
      const pilihMap: Record<string, string> = {
        rambut: lp.rambut,
        baju: lp.baju,
        bawah: lp.bawah,
        sepatu: lp.sepatu,
      };
      cloned.traverse((obj) => {
        if (!(obj instanceof THREE.SkinnedMesh)) return;
        const n = obj.name;
        const [jenis, nama] = n.split('_');
        const atas = n.endsWith('_atas');
        obj.frustumCulled = false;
        obj.visible =
          n === 'badan' ||
          n === lp.kepala ||
          (pilihMap[jenis] === nama && (!atas || lp.kepala === 'tanpa'));
      });
    }

    const atlasTileOverrides: Array<{ tile: readonly [number, number]; hex: string }> = [];
    if (atlasKind === 'bapak') {
      if (customParts?.shirtColor) {
        atlasTileOverrides.push({ tile: BAPAK_ATLAS_PETAK.baju, hex: customParts.shirtColor });
        atlasTileOverrides.push({ tile: BAPAK_ATLAS_PETAK.batik, hex: customParts.shirtColor });
      }
      if (customParts?.pantsColor) {
        atlasTileOverrides.push({ tile: BAPAK_ATLAS_PETAK.celana, hex: customParts.pantsColor });
        atlasTileOverrides.push({ tile: BAPAK_ATLAS_PETAK.sarung, hex: customParts.pantsColor });
      }
      if (customParts?.hairColor) {
        atlasTileOverrides.push({ tile: BAPAK_ATLAS_PETAK.rambut, hex: customParts.hairColor });
      }
      if (customParts?.tongkatColor) {
        atlasTileOverrides.push({ tile: BAPAK_ATLAS_PETAK.peci, hex: customParts.tongkatColor });
      }
      if (customParts?.blangkonColor) {
        atlasTileOverrides.push({ tile: BAPAK_ATLAS_PETAK.topi, hex: customParts.blangkonColor });
      }
    } else if (atlasKind === 'ibu') {
      if (customParts?.shirtColor) {
        atlasTileOverrides.push({ tile: IBU_ATLAS_PETAK.lurik, hex: customParts.shirtColor });
        atlasTileOverrides.push({ tile: IBU_ATLAS_PETAK.batik, hex: customParts.shirtColor });
      }
      if (customParts?.pantsColor) {
        atlasTileOverrides.push({ tile: IBU_ATLAS_PETAK.celana, hex: customParts.pantsColor });
        atlasTileOverrides.push({ tile: IBU_ATLAS_PETAK.rok, hex: customParts.pantsColor });
      }
      if (customParts?.hijabColor) {
        atlasTileOverrides.push({ tile: IBU_ATLAS_PETAK.hijab, hex: customParts.hijabColor });
      }
      if (customParts?.hairColor) {
        atlasTileOverrides.push({ tile: IBU_ATLAS_PETAK.rambut, hex: customParts.hairColor });
      }
      if (customParts?.shoeColor) {
        atlasTileOverrides.push({ tile: IBU_ATLAS_PETAK.sepatu, hex: customParts.shoeColor });
      }
    } else if (atlasKind === 'anak') {
      if (customParts?.shirtColor) {
        atlasTileOverrides.push({ tile: ANAK_ATLAS_PETAK.polos, hex: customParts.shirtColor });
        atlasTileOverrides.push({ tile: ANAK_ATLAS_PETAK.motif, hex: customParts.shirtColor });
      }
      if (customParts?.pantsColor) {
        atlasTileOverrides.push({ tile: ANAK_ATLAS_PETAK.bawah, hex: customParts.pantsColor });
      }
      if (customParts?.hairColor) {
        atlasTileOverrides.push({ tile: ANAK_ATLAS_PETAK.rambut, hex: customParts.hairColor });
      }
      if (customParts?.shoeColor) {
        atlasTileOverrides.push({ tile: ANAK_ATLAS_PETAK.sepatu, hex: customParts.shoeColor });
      }
    } else if (atlasKind === 'laki') {
      if (customParts?.shirtColor) {
        atlasTileOverrides.push({ tile: LAKI_ATLAS_PETAK.polos, hex: customParts.shirtColor });
        atlasTileOverrides.push({ tile: LAKI_ATLAS_PETAK.motif, hex: customParts.shirtColor });
      }
      if (customParts?.pantsColor) {
        atlasTileOverrides.push({ tile: LAKI_ATLAS_PETAK.bawah, hex: customParts.pantsColor });
        atlasTileOverrides.push({ tile: LAKI_ATLAS_PETAK.sarung, hex: customParts.pantsColor });
      }
      if (customParts?.hairColor) {
        atlasTileOverrides.push({ tile: LAKI_ATLAS_PETAK.rambut, hex: customParts.hairColor });
      }
      if (customParts?.shoeColor) {
        atlasTileOverrides.push({ tile: LAKI_ATLAS_PETAK.sepatu, hex: customParts.shoeColor });
      }
      if (customParts?.tongkatColor) {
        atlasTileOverrides.push({ tile: LAKI_ATLAS_PETAK.peci, hex: customParts.tongkatColor });
      }
      if (customParts?.blangkonColor) {
        atlasTileOverrides.push({ tile: LAKI_ATLAS_PETAK.topi, hex: customParts.blangkonColor });
      }
    } else if (atlasKind === 'kakek' || atlasKind === 'nenek') {
      for (const { slot, field } of MBAH_KUNG_COLOR_SLOTS) {
        const hex = customParts?.[field];
        if (hex) {
          atlasTileOverrides.push({ tile: MBAH_KUNG_ATLAS_PETAK[slot], hex });
        }
      }
    }

    let sharedAtlasMat: THREE.MeshStandardMaterial | null = null;
    if (atlasKind && atlasTileOverrides.length > 0) {
      let baseSkinnedMat: THREE.MeshStandardMaterial | null = null;
      cloned.traverse((obj) => {
        if (baseSkinnedMat || !(obj instanceof THREE.SkinnedMesh)) return;
        const firstMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (firstMat instanceof THREE.MeshStandardMaterial && firstMat.map?.image) {
          baseSkinnedMat = firstMat;
        }
      });
      if (baseSkinnedMat) {
        const origTex = (baseSkinnedMat as THREE.MeshStandardMaterial).map!;
        const kanvas = document.createElement('canvas');
        kanvas.width = MBAH_KUNG_ATLAS_SIZE;
        kanvas.height = MBAH_KUNG_ATLAS_SIZE;
        const ctx = kanvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          try {
            ctx.drawImage(
              origTex.image as CanvasImageSource,
              0,
              0,
              MBAH_KUNG_ATLAS_SIZE,
              MBAH_KUNG_ATLAS_SIZE
            );
            const terang = (d: Uint8ClampedArray, i: number) =>
              0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            const pixelCount = MBAH_KUNG_TILE_SIZE * MBAH_KUNG_TILE_SIZE;
            for (const { tile, hex } of atlasTileOverrides) {
              if (!/^#[0-9a-fA-F]{6}$/.test(hex)) continue;
              const x = tile[0] * MBAH_KUNG_TILE_SIZE;
              const y = tile[1] * MBAH_KUNG_TILE_SIZE;
              const src = ctx.getImageData(x, y, MBAH_KUNG_TILE_SIZE, MBAH_KUNG_TILE_SIZE);
              const s = src.data;
              const n = parseInt(hex.slice(1), 16);
              const c0 = (n >> 16) & 255;
              const c1 = (n >> 8) & 255;
              const c2 = n & 255;
              let rata = 0;
              for (let i = 0; i < s.length; i += 4) rata += terang(s, i);
              rata /= pixelCount;
              const out = ctx.createImageData(MBAH_KUNG_TILE_SIZE, MBAH_KUNG_TILE_SIZE);
              for (let i = 0; i < s.length; i += 4) {
                const beda = (terang(s, i) - rata) * 0.9;
                out.data[i] = c0 + beda;
                out.data[i + 1] = c1 + beda;
                out.data[i + 2] = c2 + beda;
                out.data[i + 3] = 255;
              }
              ctx.putImageData(out, x, y);
            }
            const tex = new THREE.CanvasTexture(kanvas);
            tex.flipY = false;
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = origTex.wrapS;
            tex.wrapT = origTex.wrapT;
            tex.minFilter = origTex.minFilter;
            tex.magFilter = origTex.magFilter;
            tex.anisotropy = Math.min(origTex.anisotropy || 1, 4);
            tex.needsUpdate = true;
            const clonedMat = (baseSkinnedMat as THREE.MeshStandardMaterial).clone();
            clonedMat.map = tex;
            clonedMat.needsUpdate = true;
            clonedTextures.push(tex);
            clonedMaterials.push(clonedMat);
            sharedAtlasMat = clonedMat;
          } catch {
            kanvas.width = 0;
            kanvas.height = 0;
          }
        }
      }
    }

    cloned.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;

      // For Kakek, Nenek/Eyang Uti, and Bapak: share 1 cloned material + recolored atlas across all SkinnedMeshes
      if (sharedAtlasMat && obj instanceof THREE.SkinnedMesh) {
        obj.material = sharedAtlasMat;
        return;
      }

      if (atlasKind) {
        return;
      }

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
        } else if (isCustomGlb && mName !== 'tetap') {
          // Multi-material fallback: only tint when an explicit hex is set; null/unset keeps original color
          const slotMatch = matchPasangWarnaSlot(
            m.name || '',
            obj.name || '',
            obj.parent?.name || ''
          );
          const slotHex = slotMatch ? customParts?.[slotMatch.field] : undefined;
          if (slotHex) {
            m.color.set(slotHex);
          }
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

    // Measure bounds of VISIBLE meshes only (in idle pose) so hidden wardrobe parts never distort scale
    wrapper.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const isEffectivelyVisible = (obj: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (!cur.visible) return false;
        if (cur === cloned) break;
        cur = cur.parent;
      }
      return true;
    };
    cloned.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !isEffectivelyVisible(obj)) return;
      box.expandByObject(obj, true);
    });
    if (box.isEmpty()) {
      box.setFromObject(cloned);
    }
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Balance stylized characters to realistic world proportions alongside vehicles (pickup, pickup box, angkot, bus)
    const CHAR_VEHICLE_BALANCE_SCALE = 0.88;
    const parentScale = Math.max(0.01, rig.root.scale.y || 1);
    const rawDesiredHeight = isCustomGlb
      ? customMeta?.targetHeight ?? spec.targetHeight
      : spec.targetHeight;
    const desiredHeight = Math.max(0.85, Math.min(1.78, rawDesiredHeight)) * CHAR_VEHICLE_BALANCE_SCALE;
    const minValidHeight = isCustomGlb ? 0.01 : 0.1;
    if (!spec.preserveOriginalScale && Number.isFinite(size.y) && size.y > minValidHeight) {
      const s = desiredHeight / parentScale / size.y;
      cloned.scale.multiplyScalar(s);
      cloned.updateMatrixWorld(true);
      box.makeEmpty();
      cloned.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || !isEffectivelyVisible(obj)) return;
        box.expandByObject(obj, true);
      });
      if (box.isEmpty()) {
        box.setFromObject(cloned);
      }
      box.getSize(size);
      box.getCenter(center);
    }

    cloned.position.x -= center.x;
    cloned.position.z -= center.z;
    cloned.position.y -= box.min.y;
    rig.footOffsetY = 0;
    rig.headHeight = Math.max(0.95, size.y * parentScale);

    rig.bodyPivot.visible = false;
    rig.root.add(wrapper);

    disposeUnusedPresetAssets(false);
    options?.onStatus?.('ready');
  });
}

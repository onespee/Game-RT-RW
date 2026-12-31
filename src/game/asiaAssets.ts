import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import type { BuildingKind } from './types';

export const ASIA_3D_CREDIT =
  'Aset 3D Indonesia: "Asia 3D Assets" oleh PandhuWibowo (CC BY 4.0) · City Kit: Kenney (CC0 1.0)';

export const ASIA_MODEL_URLS = {
  maxiScooter: '/models/maxi_scooter.glb',
  underboneMotor: '/models/underbone_motor.glb',
  angkot: '/models/angkot.glb',
  becak: '/models/becak.glb',
  baksoCart: '/models/bakso_cart.glb',
  gasCylinder: '/models/gas_cylinder.glb',
  waterGallon: '/models/water_gallon.glb',
  bananaPlant: '/models/banana_plant.glb',
} as const;

export interface InstancedBuildingMeta {
  id: string;
  label: string;
  kind: BuildingKind;
  x: number;
  z: number;
  radius: number;
}

export interface CatalogInstanceEntry {
  buildingId: string;
  targetLabel: string;
  targetKind: BuildingKind;
  x: number;
  y: number;
  z: number;
  rotY: number;
  width: number;
  depth: number;
  height: number;
  fitMode?: 'contain' | 'stretch';
  innerRotY?: number;
}

interface CachedSubMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  localMatrix: THREE.Matrix4;
  isTransparentOverlay: boolean;
}

interface CachedTemplateInfo {
  scene: THREE.Group;
  parts: CachedSubMesh[];
  baseSize: THREE.Vector3;
}

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('/draco/');
dracoLoader.setDecoderConfig({ type: 'wasm' });
dracoLoader.preload();

const loader = new GLTFLoader();
loader.setDRACOLoader(dracoLoader);

const templateCache = new Map<string, Promise<CachedTemplateInfo | null>>();
const resolvedBaseSizes = new Map<string, THREE.Vector3>();

export function getCachedCatalogBaseSize(url: string): THREE.Vector3 | null {
  return resolvedBaseSizes.get(url) ?? null;
}

const _matWorld = new THREE.Matrix4();
const _normOffset = new THREE.Matrix4();
const _instPos = new THREE.Vector3();
const _instScale = new THREE.Vector3();
const _instQuat = new THREE.Quaternion();
const _instEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _instMat = new THREE.Matrix4();
const _partMat = new THREE.Matrix4();
const _sharedPadGeo = new THREE.BoxGeometry(1, 1, 1);
_sharedPadGeo.userData.__sharedCache = true;

function markSharedMaterialsAndGeo(
  geo: THREE.BufferGeometry | undefined,
  mat: THREE.Material | THREE.Material[]
): boolean {
  if (geo) {
    geo.userData.__sharedCache = true;
  }
  const mats = Array.isArray(mat) ? mat : [mat];
  const isTransparentOverlay =
    mats.length > 0 && mats.every((m) => m.transparent && m.opacity < 0.85);
  for (const m of mats) {
    m.userData.__sharedCache = true;
    if (m instanceof THREE.MeshStandardMaterial) {
      if (m.map) {
        m.map.colorSpace = THREE.SRGBColorSpace;
      }
      if (Number.isFinite(m.envMapIntensity)) {
        m.envMapIntensity = 0.9;
      }
    }
  }
  return isTransparentOverlay;
}

function configureGlbShadowsAndMaterials(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const isTransparentOverlay = markSharedMaterialsAndGeo(obj.geometry, obj.material);
    obj.castShadow = !isTransparentOverlay;
    obj.receiveShadow = !isTransparentOverlay;
    obj.frustumCulled = true;
  });
}

function extractTemplateInfo(raw: THREE.Group): CachedTemplateInfo {
  raw.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(raw);
  const baseSize = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(baseSize);
  box.getCenter(center);

  // Guard degenerate bounds
  if (!Number.isFinite(baseSize.x) || baseSize.x < 0.001) baseSize.x = 1;
  if (!Number.isFinite(baseSize.y) || baseSize.y < 0.001) baseSize.y = 1;
  if (!Number.isFinite(baseSize.z) || baseSize.z < 0.001) baseSize.z = 1;

  // Normalize local offset so bottom-center sits cleanly at (0, 0, 0)
  _normOffset.makeTranslation(-center.x, -box.min.y, -center.z);

  const parts: CachedSubMesh[] = [];
  raw.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const isTransparentOverlay = markSharedMaterialsAndGeo(obj.geometry, obj.material);
    obj.castShadow = !isTransparentOverlay;
    obj.receiveShadow = !isTransparentOverlay;
    obj.frustumCulled = true;

    _matWorld.copy(obj.matrixWorld);
    const localMatrix = new THREE.Matrix4().multiplyMatrices(_normOffset, _matWorld);
    parts.push({
      geometry: obj.geometry,
      material: obj.material,
      localMatrix,
      isTransparentOverlay,
    });
  });

  return { scene: raw, parts, baseSize };
}

function loadTemplateInfo(url: string): Promise<CachedTemplateInfo | null> {
  const cached = templateCache.get(url);
  if (cached) return cached;

  const promise = new Promise<CachedTemplateInfo | null>((resolve) => {
    loader.load(
      url,
      (gltf) => {
        const info = extractTemplateInfo(gltf.scene);
        resolvedBaseSizes.set(url, info.baseSize.clone());
        resolve(info);
      },
      undefined,
      () => {
        resolve(null);
      }
    );
  });

  templateCache.set(url, promise);
  return promise;
}

/**
 * Safely dispose geometries & materials in a scene subtree while preserving
 * cached shared GLB buffers (tagged with `userData.__sharedCache = true`).
 */
export function disposeNonSharedResources(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points)) {
      return;
    }
    const geo = obj.geometry;
    if (geo && !geo.userData?.__sharedCache) {
      geos.add(geo);
    }
    const mat = obj.material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (m && !m.userData?.__sharedCache) mats.add(m);
      }
    } else if (mat && !mat.userData?.__sharedCache) {
      mats.add(mat);
    }
  });
  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();
}

function normalizeTemplate(raw: THREE.Group, targetHeight: number): THREE.Group {
  const container = new THREE.Group();
  container.add(raw);
  raw.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(raw);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  if (Number.isFinite(size.y) && size.y > 0.001) {
    const s = targetHeight / size.y;
    raw.scale.multiplyScalar(s);
    raw.updateMatrixWorld(true);
    box.setFromObject(raw);
    box.getCenter(center);
  }

  raw.position.x -= center.x;
  raw.position.z -= center.z;
  raw.position.y -= box.min.y;

  configureGlbShadowsAndMaterials(raw);

  return container;
}

/**
 * Returns a THREE.Group immediately (showing optional procedural fallback while
 * downloading). When the GLB finishes loading from `/models/*.glb`, it swaps
 * in a bottom-center-grounded, height-normalized clone sharing cached GPU buffers.
 */
export function createAsiaPropGroup(
  url: string,
  targetHeight: number,
  options?: {
    fallback?: THREE.Object3D;
    innerRotY?: number;
    onReady?: () => void;
  }
): THREE.Group {
  const slot = new THREE.Group();
  const fallback = options?.fallback;
  if (fallback) {
    slot.add(fallback);
  }

  void loadTemplateInfo(url).then((info) => {
    if (!info || !slot.parent) return;
    const cloned = normalizeTemplate(info.scene.clone(true), targetHeight);
    if (options?.innerRotY) {
      cloned.rotation.y = options.innerRotY;
    }
    if (fallback && fallback.parent === slot) {
      slot.remove(fallback);
    }
    slot.add(cloned);
    options?.onReady?.();
  });

  return slot;
}

function computeEntryScale(
  baseSize: THREE.Vector3,
  entry: Pick<CatalogInstanceEntry, 'width' | 'depth' | 'height' | 'fitMode'>,
  out: THREE.Vector3
): THREE.Vector3 {
  if (entry.fitMode === 'stretch') {
    out.set(
      entry.width / baseSize.x,
      entry.height / baseSize.y,
      entry.depth / baseSize.z
    );
  } else {
    const s = Math.min(
      entry.width / baseSize.x,
      entry.height / baseSize.y,
      entry.depth / baseSize.z
    );
    out.set(s, s, s);
  }
  return out;
}

/**
 * Returns a THREE.Group immediately with a lightweight footprint pad placeholder.
 * Loads the GLB once into cache and attaches shared geometry/material meshes
 * scaled proportionally to the target footprint with bottom-center grounding.
 */
export function createCatalogModelGroup(
  url: string,
  targetWidth: number,
  targetDepth: number,
  targetHeight: number,
  options?: {
    fallbackColor?: number;
    fitMode?: 'contain' | 'stretch';
    innerRotY?: number;
    walkable?: boolean;
    onReady?: (slot: THREE.Group) => void;
  }
): THREE.Group {
  const slot = new THREE.Group();
  const padH = options?.walkable ? 0.08 : Math.min(0.6, Math.max(0.2, targetHeight * 0.1));
  const placeholder = new THREE.Mesh(
    _sharedPadGeo,
    new THREE.MeshStandardMaterial({
      color: options?.fallbackColor ?? 0x94a3b8,
      roughness: 0.9,
      transparent: true,
      opacity: options?.walkable ? 0.25 : 0.45,
    })
  );
  placeholder.scale.set(
    Math.max(0.6, targetWidth * 0.92),
    padH,
    Math.max(0.6, targetDepth * 0.92)
  );
  placeholder.position.y = padH / 2;
  placeholder.receiveShadow = true;
  placeholder.castShadow = false;
  placeholder.frustumCulled = true;
  slot.add(placeholder);

  void loadTemplateInfo(url).then((info) => {
    if (!info || !slot.parent) return;

    const modelGroup = new THREE.Group();
    computeEntryScale(
      info.baseSize,
      {
        width: targetWidth,
        depth: targetDepth,
        height: targetHeight,
        fitMode: options?.fitMode,
      },
      _instScale
    );
    const bId = slot.userData.buildingId;
    const tLabel = slot.userData.targetLabel;
    const tKind = slot.userData.targetKind;

    for (const part of info.parts) {
      const m = new THREE.Mesh(part.geometry, part.material);
      _instMat.makeScale(_instScale.x, _instScale.y, _instScale.z);
      _partMat.multiplyMatrices(_instMat, part.localMatrix);
      m.applyMatrix4(_partMat);
      m.castShadow = options?.walkable ? false : !part.isTransparentOverlay;
      m.receiveShadow = !part.isTransparentOverlay || Boolean(options?.walkable);
      m.frustumCulled = true;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      if (bId !== undefined) m.userData.buildingId = bId;
      if (tLabel !== undefined) m.userData.targetLabel = tLabel;
      if (tKind !== undefined) m.userData.targetKind = tKind;
      modelGroup.add(m);
    }

    if (options?.innerRotY) {
      modelGroup.rotation.y = options.innerRotY;
    }
    modelGroup.matrixAutoUpdate = false;
    modelGroup.updateMatrix();

    if (placeholder.parent === slot) {
      slot.remove(placeholder);
      if (placeholder.material instanceof THREE.Material) {
        placeholder.material.dispose();
      }
    }
    slot.add(modelGroup);
    slot.matrixAutoUpdate = false;
    slot.updateMatrix();
    options?.onReady?.(slot);
  });

  return slot;
}

/**
 * GPU-instances repeated catalog GLB placements into ONE `THREE.InstancedMesh`
 * per primitive sub-mesh (sharing cached geometry & material). Preserves
 * per-instance raycasting metadata (`userData.__instancedMeta`), frustum culling,
 * accurate `computeBoundingSphere()`, and frozen static world matrices.
 */
export function createInstancedCatalogBatch(
  url: string,
  entries: CatalogInstanceEntry[],
  options?: {
    fallbackColor?: number;
    walkable?: boolean;
    onReady?: (group: THREE.Group) => void;
  }
): THREE.Group {
  const group = new THREE.Group();
  const count = entries.length;
  const metaList: InstancedBuildingMeta[] = entries.map((e) => ({
    id: e.buildingId,
    label: e.targetLabel,
    kind: e.targetKind,
    x: e.x,
    z: e.z,
    radius: Math.max(1.2, Math.hypot(e.width, e.depth) * 0.55),
  }));

  // Lightweight instanced placeholder pads while GLB downloads (also immediately raycastable)
  const placeholderMat = new THREE.MeshStandardMaterial({
    color: options?.fallbackColor ?? 0x94a3b8,
    roughness: 0.9,
    transparent: true,
    opacity: options?.walkable ? 0.25 : 0.42,
  });
  const placeholderInst = new THREE.InstancedMesh(_sharedPadGeo, placeholderMat, count);
  placeholderInst.frustumCulled = true;
  placeholderInst.castShadow = false;
  placeholderInst.receiveShadow = true;
  placeholderInst.userData.__instancedMeta = metaList;

  for (let i = 0; i < count; i++) {
    const e = entries[i];
    const padH = options?.walkable ? 0.08 : Math.min(0.55, Math.max(0.2, e.height * 0.08));
    _instPos.set(e.x, e.y + padH / 2, e.z);
    _instEuler.set(0, e.rotY + (e.innerRotY ?? 0), 0);
    _instQuat.setFromEuler(_instEuler);
    _instScale.set(Math.max(0.6, e.width * 0.92), padH, Math.max(0.6, e.depth * 0.92));
    _instMat.compose(_instPos, _instQuat, _instScale);
    placeholderInst.setMatrixAt(i, _instMat);
  }
  placeholderInst.instanceMatrix.needsUpdate = true;
  placeholderInst.computeBoundingSphere();
  placeholderInst.matrixAutoUpdate = false;
  placeholderInst.updateMatrix();
  group.add(placeholderInst);

  group.matrixAutoUpdate = false;
  group.updateMatrix();

  void loadTemplateInfo(url).then((info) => {
    if (!info || !group.parent) return;

    const created: THREE.InstancedMesh[] = [];
    for (const part of info.parts) {
      const inst = new THREE.InstancedMesh(part.geometry, part.material, count);
      inst.castShadow = options?.walkable ? false : !part.isTransparentOverlay;
      inst.receiveShadow = !part.isTransparentOverlay || Boolean(options?.walkable);
      inst.frustumCulled = true;
      inst.userData.__instancedMeta = metaList;

      for (let i = 0; i < count; i++) {
        const e = entries[i];
        _instPos.set(e.x, e.y, e.z);
        _instEuler.set(0, e.rotY + (e.innerRotY ?? 0), 0);
        _instQuat.setFromEuler(_instEuler);
        computeEntryScale(info.baseSize, e, _instScale);
        _instMat.compose(_instPos, _instQuat, _instScale);
        _partMat.multiplyMatrices(_instMat, part.localMatrix);
        inst.setMatrixAt(i, _partMat);
      }

      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.matrixAutoUpdate = false;
      inst.updateMatrix();
      created.push(inst);
    }

    if (placeholderInst.parent === group) {
      group.remove(placeholderInst);
      placeholderMat.dispose();
    }
    for (const inst of created) {
      group.add(inst);
    }
    options?.onReady?.(group);
  });

  return group;
}

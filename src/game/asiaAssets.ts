import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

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

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('/draco/');
dracoLoader.setDecoderConfig({ type: 'wasm' });
dracoLoader.preload();

const loader = new GLTFLoader();
loader.setDRACOLoader(dracoLoader);

const templateCache = new Map<string, Promise<THREE.Group | null>>();

function configureGlbShadowsAndMaterials(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const isTransparentOverlay =
      mats.length > 0 && mats.every((m) => m.transparent && m.opacity < 0.85);
    obj.castShadow = !isTransparentOverlay;
    obj.receiveShadow = !isTransparentOverlay;
    for (const m of mats) {
      if (m instanceof THREE.MeshStandardMaterial) {
        if (m.map) {
          m.map.colorSpace = THREE.SRGBColorSpace;
        }
        if (Number.isFinite(m.envMapIntensity)) {
          m.envMapIntensity = 0.9;
        }
      }
    }
  });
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

function normalizeToFootprint(
  raw: THREE.Group,
  targetWidth: number,
  targetDepth: number,
  targetHeight: number,
  fitMode: 'contain' | 'stretch' = 'contain'
): THREE.Group {
  const container = new THREE.Group();
  container.add(raw);
  raw.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(raw);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  if (
    Number.isFinite(size.x) &&
    Number.isFinite(size.y) &&
    Number.isFinite(size.z) &&
    size.x > 0.001 &&
    size.y > 0.001 &&
    size.z > 0.001
  ) {
    if (fitMode === 'stretch') {
      raw.scale.set(
        raw.scale.x * (targetWidth / size.x),
        raw.scale.y * (targetHeight / size.y),
        raw.scale.z * (targetDepth / size.z)
      );
    } else {
      const sx = targetWidth / size.x;
      const sy = targetHeight / size.y;
      const sz = targetDepth / size.z;
      const s = Math.min(sx, sy, sz);
      raw.scale.multiplyScalar(s);
    }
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

function loadRawTemplate(url: string): Promise<THREE.Group | null> {
  const cached = templateCache.get(url);
  if (cached) return cached;

  const promise = new Promise<THREE.Group | null>((resolve) => {
    loader.load(
      url,
      (gltf) => {
        resolve(gltf.scene);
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
 * Returns a THREE.Group immediately (showing optional procedural fallback while
 * downloading). When the GLB finishes loading from `/models/*.glb`, it swaps
 * in a bottom-center-grounded, height-normalized clone.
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

  void loadRawTemplate(url).then((raw) => {
    if (!raw) return;
    // Skip attaching if slot was already cleared/detached during world rebuild
    if (!slot.parent) return;
    const cloned = normalizeTemplate(raw.clone(true), targetHeight);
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

/**
 * Returns a THREE.Group immediately with a lightweight subtle footprint pad
 * placeholder (also used for raycasting/demolish before GLB finishes loading).
 * Scales the loaded GLB proportionally to fit the target footprint cleanly on y=0.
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
    new THREE.BoxGeometry(
      Math.max(0.6, targetWidth * 0.92),
      padH,
      Math.max(0.6, targetDepth * 0.92)
    ),
    new THREE.MeshStandardMaterial({
      color: options?.fallbackColor ?? 0x94a3b8,
      roughness: 0.9,
      transparent: true,
      opacity: options?.walkable ? 0.25 : 0.45,
    })
  );
  placeholder.position.y = padH / 2;
  placeholder.receiveShadow = true;
  slot.add(placeholder);

  void loadRawTemplate(url).then((raw) => {
    if (!raw || !slot.parent) return;
    const cloned = normalizeToFootprint(
      raw.clone(true),
      targetWidth,
      targetDepth,
      targetHeight,
      options?.fitMode ?? 'contain'
    );
    if (options?.innerRotY) {
      cloned.rotation.y = options.innerRotY;
    }
    if (options?.walkable) {
      cloned.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = false;
          obj.receiveShadow = true;
        }
      });
    }
    if (placeholder.parent === slot) {
      slot.remove(placeholder);
      placeholder.geometry.dispose();
      if (placeholder.material instanceof THREE.Material) {
        placeholder.material.dispose();
      }
    }
    // Preserve building metadata on newly attached meshes for demolish/edit raycasting
    const bId = slot.userData.buildingId;
    const tLabel = slot.userData.targetLabel;
    const tKind = slot.userData.targetKind;
    cloned.traverse((obj) => {
      if (bId !== undefined) obj.userData.buildingId = bId;
      if (tLabel !== undefined) obj.userData.targetLabel = tLabel;
      if (tKind !== undefined) obj.userData.targetKind = tKind;
    });
    slot.add(cloned);
    options?.onReady?.(slot);
  });

  return slot;
}

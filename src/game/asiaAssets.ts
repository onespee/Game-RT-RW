import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const ASIA_3D_CREDIT =
  'Aset 3D Indonesia: "Asia 3D Assets" oleh PandhuWibowo (CC BY 4.0)';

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

const loader = new GLTFLoader();
const templateCache = new Map<string, Promise<THREE.Group | null>>();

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

  raw.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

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

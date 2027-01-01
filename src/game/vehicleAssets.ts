import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const ASIA_VEHICLE_BASE_URL =
  'https://raw.githubusercontent.com/PandhuWibowo/asia-3d-assets/main/assets/vehicles/';

export const ASIA_VEHICLE_CREDIT = 'Asia 3D Assets oleh PandhuWibowo (CC BY 4.0)';

export type VehicleModelName =
  | 'angkot'
  | 'becak'
  | 'delman'
  | 'underbone_motorcycle'
  | 'maxi_scooter_sport'
  | 'maxi_scooter_elegant'
  | 'pickup_truck'
  | 'luxury_mpv'
  | 'electric_suv'
  | 'city_bus'
  | 'intercity_bus'
  | 'bakso_cart';

export type VehicleLodLevel = 0 | 1 | 2;

export interface VehicleModelSpec {
  name: VehicleModelName;
  category: 'mobil' | 'motor';
  /** Uniform scale to match game street width and player scale while keeping true proportions */
  scale: number;
  /** Yaw offset (radians) so the vehicle front always faces local +Z */
  innerRotY: number;
  /** Local axis used to spin separated wheel meshes */
  wheelSpinAxis: 'x' | 'z';
  /** Rotation sign for forward (+Z) motion along wheelSpinAxis */
  wheelSpinSign: 1 | -1;
}

export const VEHICLE_SPECS: Record<VehicleModelName, VehicleModelSpec> = {
  angkot: {
    name: 'angkot',
    category: 'mobil',
    scale: 0.95,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  pickup_truck: {
    name: 'pickup_truck',
    category: 'mobil',
    scale: 0.95,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  luxury_mpv: {
    name: 'luxury_mpv',
    category: 'mobil',
    scale: 0.86,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  electric_suv: {
    name: 'electric_suv',
    category: 'mobil',
    scale: 0.92,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  city_bus: {
    name: 'city_bus',
    category: 'mobil',
    scale: 0.72,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  intercity_bus: {
    name: 'intercity_bus',
    category: 'mobil',
    scale: 0.72,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  underbone_motorcycle: {
    name: 'underbone_motorcycle',
    category: 'motor',
    scale: 0.92,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  maxi_scooter_sport: {
    name: 'maxi_scooter_sport',
    category: 'motor',
    scale: 0.9,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  maxi_scooter_elegant: {
    name: 'maxi_scooter_elegant',
    category: 'motor',
    scale: 0.9,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  becak: {
    name: 'becak',
    category: 'motor',
    scale: 0.85,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  delman: {
    name: 'delman',
    category: 'motor',
    scale: 0.88,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  bakso_cart: {
    name: 'bakso_cart',
    category: 'motor',
    scale: 0.85,
    // In bakso_cart.glb, push handles are +X and serving side is +Z.
    // Rotating +PI/2 puts front (-X) toward +Z and serving side (+Z) toward left curb (+X).
    innerRotY: Math.PI * 0.5,
    wheelSpinAxis: 'z',
    wheelSpinSign: 1,
  },
};

export const CAR_VEHICLE_MODELS: readonly VehicleModelName[] = [
  'angkot',
  'pickup_truck',
  'luxury_mpv',
  'electric_suv',
  'city_bus',
  'intercity_bus',
];

export const MAIN_ROAD_NON_CAR_MODELS: readonly VehicleModelName[] = [
  'underbone_motorcycle',
  'maxi_scooter_sport',
  'maxi_scooter_elegant',
  'becak',
  'delman',
  'bakso_cart',
];

export const ALLEY_NON_CAR_MODELS: readonly VehicleModelName[] = [
  'underbone_motorcycle',
  'maxi_scooter_sport',
  'maxi_scooter_elegant',
  'becak',
  'bakso_cart',
];

export const VEHICLE_LOD_FULL_DIST = 15;
export const VEHICLE_LOD_MID_DIST = 40;
export const MAX_ACTIVE_VEHICLES = 10;

export function getVehicleLodUrl(name: VehicleModelName, lod: VehicleLodLevel): string {
  const suffix = lod === 0 ? '' : `_lod${lod}`;
  return `${ASIA_VEHICLE_BASE_URL}${name}/${name}${suffix}.glb`;
}

interface WheelRef {
  node: THREE.Object3D;
  /** Wheel radius in world meters (accounting for model scale) */
  worldRadius: number;
}

interface CachedVehicleTemplate {
  scene: THREE.Group;
}

interface BuiltLodInstance {
  root: THREE.Group;
  wheels: WheelRef[];
  spinAxis: 'x' | 'z';
  spinSign: 1 | -1;
}

export interface CustomTrafficVehicleSpec {
  id: string;
  label: string;
  url: string;
  width?: number;
  depth?: number;
  height?: number;
}

export interface VehicleAssetHandle {
  name: VehicleModelName | string;
  group: THREE.Group;
  /**
   * Updates LOD selection based on distance to camera (always loading lod2 first)
   * and rotates separated wheel meshes according to distance traveled this frame.
   */
  update: (distToCamera: number, travelDist?: number) => void;
  dispose: () => void;
}

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('/draco/');
dracoLoader.setDecoderConfig({ type: 'wasm' });
dracoLoader.preload();

const loader = new GLTFLoader();
loader.setDRACOLoader(dracoLoader);
loader.setMeshoptDecoder(MeshoptDecoder);
const templateCache = new Map<string, Promise<CachedVehicleTemplate | null>>();
const resolvedTemplates = new Map<string, CachedVehicleTemplate>();
const failedKeys = new Set<string>();

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

function cacheKey(name: VehicleModelName, lod: VehicleLodLevel): string {
  return `${name}@${lod}`;
}

function configureTemplateMaterials(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.geometry) {
      obj.geometry.userData.__sharedCache = true;
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const isTransparentOverlay =
      mats.length > 0 && mats.every((m) => m.transparent && m.opacity < 0.85);
    for (const m of mats) {
      if (!m) continue;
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
    obj.castShadow = !isTransparentOverlay;
    obj.receiveShadow = !isTransparentOverlay;
    obj.frustumCulled = true;
  });
}

function ensureVehicleLod(
  name: VehicleModelName,
  lod: VehicleLodLevel
): Promise<CachedVehicleTemplate | null> {
  const key = cacheKey(name, lod);
  const existing = templateCache.get(key);
  if (existing) return existing;

  const url = getVehicleLodUrl(name, lod);
  const promise = new Promise<CachedVehicleTemplate | null>((resolve) => {
    loader.load(
      url,
      (gltf) => {
        configureTemplateMaterials(gltf.scene);
        const tpl: CachedVehicleTemplate = { scene: gltf.scene };
        resolvedTemplates.set(key, tpl);
        resolve(tpl);
      },
      undefined,
      (err) => {
        failedKeys.add(key);
        console.warn(`[VehicleAssets] Gagal memuat ${url}:`, err);
        resolve(null);
      }
    );
  });

  templateCache.set(key, promise);
  return promise;
}

function collectWheels(
  node: THREE.Object3D,
  effectiveScale: number,
  out: WheelRef[]
): void {
  const lower = (node.name || '').toLowerCase();
  const isWheel =
    (lower.includes('wheel') || lower.includes('roda')) &&
    !lower.includes('steering');

  if (isWheel) {
    _box.setFromObject(node);
    _box.getSize(_size);
    const radius = Math.max(0.12, (_size.y * 0.5) * effectiveScale);
    out.push({ node, worldRadius: radius });
    // Do not recurse into wheel children so wheels never double-rotate
    return;
  }

  for (const child of node.children) {
    collectWheels(child, effectiveScale, out);
  }
}

function buildLodInstance(
  spec: VehicleModelSpec,
  tpl: CachedVehicleTemplate,
  scaleMult = 1
): BuiltLodInstance {
  const wrapper = new THREE.Group();
  const model = tpl.scene.clone(true);
  const effectiveScale = spec.scale * scaleMult;

  // Measure wheels in unscaled local space before attaching to wrapper
  model.updateMatrixWorld(true);
  const wheels: WheelRef[] = [];
  collectWheels(model, effectiveScale, wheels);

  // Apply uniform scale + front alignment, then ground bottom-center to y = 0
  model.scale.multiplyScalar(effectiveScale);
  if (spec.innerRotY !== 0) {
    model.rotation.y = spec.innerRotY;
  }
  model.updateMatrixWorld(true);
  _box.setFromObject(model);
  _box.getCenter(_center);

  model.position.x -= _center.x;
  model.position.z -= _center.z;
  model.position.y -= _box.min.y;

  wrapper.add(model);

  return {
    root: wrapper,
    wheels,
    spinAxis: spec.wheelSpinAxis,
    spinSign: spec.wheelSpinSign,
  };
}

function pickDesiredLod(distToCamera: number): VehicleLodLevel {
  if (distToCamera < VEHICLE_LOD_FULL_DIST) return 0;
  if (distToCamera <= VEHICLE_LOD_MID_DIST) return 1;
  return 2;
}

/**
 * Creates a vehicle container immediately showing `fallback` (legacy model).
 * Lazily downloads `lod2` first, clones from the shared per-type cache, and
 * seamlessly upgrades/downgrades between `lod2` (>40m), `lod1` (15-40m), and
 * full `lod0` (<15m). Falls back cleanly to `fallback` if loading fails.
 */
export function createAsiaVehicleSlot(
  name: VehicleModelName,
  options?: {
    fallback?: THREE.Object3D;
    scaleMult?: number;
    loadImmediately?: boolean;
    onAllFailed?: (slot: THREE.Group) => void;
  }
): VehicleAssetHandle {
  const spec = VEHICLE_SPECS[name];
  const group = new THREE.Group();
  const fallback = options?.fallback ?? null;
  if (fallback) {
    group.add(fallback);
  }

  const scaleMult = options?.scaleMult ?? 1;
  const instances = new Map<VehicleLodLevel, BuiltLodInstance>();
  const requested = new Set<VehicleLodLevel>();
  let activeLod: VehicleLodLevel | null = null;
  let disposed = false;
  let allFailedNotified = false;
  let wheelAngleAcc = 0;

  const setActiveLod = (lod: VehicleLodLevel) => {
    if (activeLod === lod) return;
    activeLod = lod;
    for (const [lvl, inst] of instances) {
      inst.root.visible = lvl === lod;
    }
    if (fallback) {
      fallback.visible = false;
    }
    // Sync accumulated wheel spin onto the newly revealed LOD
    const activeInst = instances.get(lod);
    if (activeInst && wheelAngleAcc !== 0) {
      for (const w of activeInst.wheels) {
        const ang = wheelAngleAcc / w.worldRadius;
        if (activeInst.spinAxis === 'z') {
          w.node.rotation.z = ang * activeInst.spinSign;
        } else {
          w.node.rotation.x = ang * activeInst.spinSign;
        }
      }
    }
  };

  const attachResolved = (lod: VehicleLodLevel, tpl: CachedVehicleTemplate, desired: VehicleLodLevel) => {
    if (disposed || instances.has(lod)) return;
    const inst = buildLodInstance(spec, tpl, scaleMult);
    inst.root.visible = false;
    group.add(inst.root);
    instances.set(lod, inst);

    // Show immediately if nothing is active, or if this LOD is closer to desired than current active
    if (
      activeLod === null ||
      Math.abs(lod - desired) < Math.abs(activeLod - desired) ||
      (desired === lod)
    ) {
      setActiveLod(lod);
    }
  };

  let lastDesired: VehicleLodLevel = 2;

  const requestLod = (lod: VehicleLodLevel) => {
    if (disposed || instances.has(lod) || requested.has(lod)) return;
    if (failedKeys.has(cacheKey(name, lod))) return;
    requested.add(lod);

    const immediate = resolvedTemplates.get(cacheKey(name, lod));
    if (immediate) {
      attachResolved(lod, immediate, lastDesired);
      return;
    }

    void ensureVehicleLod(name, lod).then((tpl) => {
      if (disposed) return;
      if (tpl) {
        attachResolved(lod, tpl, lastDesired);
      } else if (lod === 2 && activeLod === null && !allFailedNotified) {
        allFailedNotified = true;
        if (fallback) fallback.visible = true;
        options?.onAllFailed?.(group);
      }
    });
  };

  if (options?.loadImmediately) {
    requestLod(2);
  }

  const update = (distToCamera: number, travelDist = 0) => {
    if (disposed) return;
    const desired = pickDesiredLod(distToCamera);
    lastDesired = desired;

    // Always load lod2 first so every vehicle appears fast with zero blank pop-in
    if (!instances.has(2) && !failedKeys.has(cacheKey(name, 2))) {
      requestLod(2);
    } else if (desired !== 2 && !instances.has(desired) && !failedKeys.has(cacheKey(name, desired))) {
      // Load higher detail only when distance actually needs it
      requestLod(desired);
    }

    // Choose best already-loaded LOD nearest to desired
    let best: VehicleLodLevel | null = null;
    if (instances.has(desired)) {
      best = desired;
    } else if (desired === 0 && instances.has(1)) {
      best = 1;
    } else if (instances.has(2)) {
      best = 2;
    } else if (instances.has(1)) {
      best = 1;
    } else if (instances.has(0)) {
      best = 0;
    }
    if (best !== null && best !== activeLod) {
      setActiveLod(best);
    }

    // Spin wheels on active LOD mesh when the vehicle moves
    if (travelDist !== 0) {
      wheelAngleAcc += travelDist;
      if (activeLod !== null) {
        const inst = instances.get(activeLod);
        if (inst && inst.wheels.length > 0) {
          for (const w of inst.wheels) {
            const ang = wheelAngleAcc / w.worldRadius;
            if (inst.spinAxis === 'z') {
              w.node.rotation.z = ang * inst.spinSign;
            } else {
              w.node.rotation.x = ang * inst.spinSign;
            }
          }
        }
      }
    }
  };

  const dispose = () => {
    disposed = true;
    for (const inst of instances.values()) {
      group.remove(inst.root);
    }
    instances.clear();
  };

  return { name, group, update, dispose };
}

function ensureCustomVehicleTemplate(url: string): Promise<CachedVehicleTemplate | null> {
  const key = `custom:${url}`;
  const existing = templateCache.get(key);
  if (existing) return existing;

  const promise = new Promise<CachedVehicleTemplate | null>((resolve) => {
    loader.load(
      url,
      (gltf) => {
        configureTemplateMaterials(gltf.scene);
        const tpl: CachedVehicleTemplate = { scene: gltf.scene };
        resolvedTemplates.set(key, tpl);
        resolve(tpl);
      },
      undefined,
      (err) => {
        failedKeys.add(key);
        console.warn(`[VehicleAssets] Gagal memuat kendaraan custom ${url}:`, err);
        resolve(null);
      }
    );
  });

  templateCache.set(key, promise);
  return promise;
}

export interface InferredVehicleSize {
  kind: 'mobil' | 'motor';
  presetLabel: string;
  width: number;
  length: number;
  height: number;
}

/**
 * Infers realistic Indonesian road-vehicle dimensions from the asset name,
 * falling back to GLB bounding-box proportions when the name is generic.
 */
export function inferStandardVehicleDimensions(
  label: string,
  rawAspect?: { alignedLen: number; rawY: number; alignedWidth: number }
): InferredVehicleSize {
  const s = (label || '').toLowerCase();

  if (/\b(sepeda|gowes|onthel|bicycle|bike)\b/.test(s) && !/\b(motor|motorcycle)\b/.test(s)) {
    return { kind: 'motor', presetLabel: 'Sepeda', width: 0.6, length: 1.75, height: 1.15 };
  }
  if (/\b(becak|bajaj|bentor|bemo|tuk\s?tuk)\b/.test(s)) {
    return { kind: 'motor', presetLabel: 'Becak / Bajaj', width: 1.25, length: 2.4, height: 1.75 };
  }
  if (/\b(gerobak|bakso|cart|kaki\s?lima|pedagang|pentol|siomay|cilok)\b/.test(s)) {
    return { kind: 'motor', presetLabel: 'Gerobak', width: 1.0, length: 2.1, height: 1.75 };
  }
  if (/\b(delman|andong|dokar|kuda|carriage)\b/.test(s)) {
    return { kind: 'motor', presetLabel: 'Delman', width: 1.5, length: 3.8, height: 2.2 };
  }
  if (
    /\b(motor|motorcycle|ojol|vespa|matic|scooter|skuter|bebek|underbone|nmax|pcx|aerox|vario|beat|scoopy|cbr|ninja|r15|r25|rx|trail|klx|harley|chopper|moge)\b/.test(
      s
    )
  ) {
    return { kind: 'motor', presetLabel: 'Motor', width: 0.82, length: 2.0, height: 1.25 };
  }
  if (/\b(bus|bis|trans|tayo|damri|akap|pariwisata|intercity|city\s?bus|coach)\b/.test(s)) {
    return { kind: 'mobil', presetLabel: 'Bus', width: 2.45, length: 9.2, height: 3.1 };
  }
  if (/\b(damkar|pemadam|fire\s?truck|ambulans|ambulan|ambulance)\b/.test(s)) {
    return { kind: 'mobil', presetLabel: 'Ambulans / Damkar', width: 2.2, length: 5.5, height: 2.55 };
  }
  if (/\b(pickup|pick\s?up|l300|colt|gran\s?max|carry|bak)\b/.test(s)) {
    return { kind: 'mobil', presetLabel: 'Pickup', width: 1.85, length: 4.6, height: 1.95 };
  }
  if (/\b(truk|truck|canter|fuso|box|kontainer|container|dump|molen|tangki|engkel|tronton)\b/.test(s)) {
    return { kind: 'mobil', presetLabel: 'Truk', width: 2.25, length: 6.2, height: 2.75 };
  }
  if (/\b(angkot|mikrolet|lyn|minibus|elf|hiace|van|travel|shuttle|bemo)\b/.test(s)) {
    return { kind: 'mobil', presetLabel: 'Angkot / Minibus', width: 1.85, length: 4.4, height: 2.05 };
  }
  if (
    /\b(mobil|sedan|suv|mpv|avanza|xenia|innova|pajero|fortuner|alphard|brio|jazz|xpander|terios|rush|taksi|taxi|jeep|hatchback|car)\b/.test(
      s
    )
  ) {
    return { kind: 'mobil', presetLabel: 'Mobil', width: 1.88, length: 4.4, height: 1.75 };
  }

  // Fallback: inspect GLB aspect ratios when name has no known vehicle keyword
  if (rawAspect && rawAspect.rawY > 0.001) {
    const wOverH = rawAspect.alignedWidth / rawAspect.rawY;
    const lOverH = rawAspect.alignedLen / rawAspect.rawY;
    if (wOverH < 0.78 && lOverH < 2.2) {
      return { kind: 'motor', presetLabel: 'Motor (deteksi bentuk)', width: 0.85, length: 2.05, height: 1.25 };
    }
    if (lOverH >= 3.05) {
      return { kind: 'mobil', presetLabel: 'Bus / Truk Panjang (deteksi bentuk)', width: 2.45, length: 8.8, height: 3.0 };
    }
  }

  return { kind: 'mobil', presetLabel: 'Mobil / Angkot (standar)', width: 1.88, length: 4.4, height: 1.85 };
}

function buildCustomVehicleInstance(
  spec: CustomTrafficVehicleSpec,
  tpl: CachedVehicleTemplate
): BuiltLodInstance {
  const wrapper = new THREE.Group();
  const pivot = new THREE.Group();
  const model = tpl.scene.clone(true);
  pivot.add(model);

  pivot.updateMatrixWorld(true);
  _box.setFromObject(pivot);
  _box.getSize(_size);

  const rawX = Math.max(0.001, _size.x);
  const rawY = Math.max(0.001, _size.y);
  const rawZ = Math.max(0.001, _size.z);

  // Align longer horizontal axis along local +Z (forward travel direction)
  const needsRotate90 = rawX > rawZ * 1.15;
  const innerRotY = needsRotate90 ? Math.PI * 0.5 : 0;
  const spinAxis: 'x' | 'z' = needsRotate90 ? 'z' : 'x';
  const alignedLen = needsRotate90 ? rawX : rawZ;
  const alignedWidth = needsRotate90 ? rawZ : rawX;

  // Automatically pick real-world standard dimensions for the vehicle type
  const std = inferStandardVehicleDimensions(spec.label, { alignedLen, rawY, alignedWidth });

  let effectiveScale = Math.min(std.height / rawY, std.length / alignedLen);
  if (!Number.isFinite(effectiveScale) || effectiveScale <= 0) effectiveScale = 1;

  // Extra hard guardrails for final world footprint on Indonesian streets
  const maxWidth = Math.max(std.width * 1.15, 2.65);
  if (alignedWidth * effectiveScale > maxWidth) {
    effectiveScale = maxWidth / alignedWidth;
  }
  if (alignedLen * effectiveScale > 9.5) {
    effectiveScale = 9.5 / alignedLen;
  }
  if (rawY * effectiveScale < 1.0 && alignedLen * (1.0 / rawY) <= 9.5) {
    effectiveScale = 1.0 / rawY;
  }

  // Detect separated wheels in unscaled local space
  const wheels: WheelRef[] = [];
  collectWheels(model, effectiveScale, wheels);

  // Scale, align front to +Z, and ground bottom-center flush to y = 0 without overwriting root transforms
  pivot.scale.setScalar(effectiveScale);
  if (innerRotY !== 0) {
    pivot.rotation.y = innerRotY;
  }
  pivot.updateMatrixWorld(true);
  _box.setFromObject(pivot);
  _box.getCenter(_center);

  pivot.position.x -= _center.x;
  pivot.position.z -= _center.z;
  pivot.position.y -= _box.min.y;

  wrapper.add(pivot);

  return {
    root: wrapper,
    wheels,
    spinAxis,
    spinSign: 1,
  };
}

/**
 * Creates a traffic vehicle slot for a user-uploaded GLB (`category === 'kendaraan'`).
 * Shows `fallback` until the cached GLB resolves, auto-aligns front to +Z, scales safely
 * to street dimensions, grounds wheels to y = 0, and spins separated wheel meshes.
 */
export function createCustomVehicleSlot(
  spec: CustomTrafficVehicleSpec,
  options?: {
    fallback?: THREE.Object3D;
    loadImmediately?: boolean;
    onAllFailed?: (slot: THREE.Group) => void;
  }
): VehicleAssetHandle {
  const group = new THREE.Group();
  const fallback = options?.fallback ?? null;
  if (fallback) {
    group.add(fallback);
  }

  const key = `custom:${spec.url}`;
  let instance: BuiltLodInstance | null = null;
  let requested = false;
  let disposed = false;
  let failedNotified = false;
  let wheelAngleAcc = 0;

  const attachResolved = (tpl: CachedVehicleTemplate) => {
    if (disposed || instance) return;
    instance = buildCustomVehicleInstance(spec, tpl);
    group.add(instance.root);
    if (fallback) {
      fallback.visible = false;
    }
    if (wheelAngleAcc !== 0 && instance.wheels.length > 0) {
      for (const w of instance.wheels) {
        const ang = wheelAngleAcc / w.worldRadius;
        if (instance.spinAxis === 'z') {
          w.node.rotation.z = ang * instance.spinSign;
        } else {
          w.node.rotation.x = ang * instance.spinSign;
        }
      }
    }
  };

  const requestLoad = () => {
    if (disposed || instance || requested || failedKeys.has(key)) return;
    requested = true;

    const immediate = resolvedTemplates.get(key);
    if (immediate) {
      attachResolved(immediate);
      return;
    }

    void ensureCustomVehicleTemplate(spec.url).then((tpl) => {
      if (disposed) return;
      if (tpl) {
        attachResolved(tpl);
      } else if (!failedNotified) {
        failedNotified = true;
        if (fallback) fallback.visible = true;
        options?.onAllFailed?.(group);
      }
    });
  };

  if (options?.loadImmediately) {
    requestLoad();
  }

  const update = (_distToCamera: number, travelDist = 0) => {
    if (disposed) return;
    if (!instance && !requested && !failedKeys.has(key)) {
      requestLoad();
    }
    if (travelDist !== 0) {
      wheelAngleAcc += travelDist;
      if (instance && instance.wheels.length > 0) {
        for (const w of instance.wheels) {
          const ang = wheelAngleAcc / w.worldRadius;
          if (instance.spinAxis === 'z') {
            w.node.rotation.z = ang * instance.spinSign;
          } else {
            w.node.rotation.x = ang * instance.spinSign;
          }
        }
      }
    }
  };

  const dispose = () => {
    disposed = true;
    if (instance) {
      group.remove(instance.root);
      instance = null;
    }
  };

  return { name: `custom:${spec.id}`, group, update, dispose };
}

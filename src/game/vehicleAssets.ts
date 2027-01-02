import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { VehicleBodyAd } from './dinoyoMap';
import { drawPromoBannerCanvas, drawRoundedRectPath } from './adPromoCanvas';

export const ASIA_VEHICLE_BASE_URL =
  'https://raw.githubusercontent.com/PandhuWibowo/asia-3d-assets/main/assets/vehicles/';

export const ASIA_VEHICLE_CREDIT = 'Asia 3D Assets oleh PandhuWibowo (CC BY 4.0)';

export type VehicleModelName =
  | 'angkot'
  | 'becak'
  | 'delman'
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
    scale: 1.05,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  pickup_truck: {
    name: 'pickup_truck',
    category: 'mobil',
    scale: 1.16,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  luxury_mpv: {
    name: 'luxury_mpv',
    category: 'mobil',
    scale: 1.06,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  electric_suv: {
    name: 'electric_suv',
    category: 'mobil',
    scale: 1.08,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  city_bus: {
    name: 'city_bus',
    category: 'mobil',
    scale: 0.96,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  intercity_bus: {
    name: 'intercity_bus',
    category: 'mobil',
    scale: 0.96,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  becak: {
    name: 'becak',
    category: 'motor',
    scale: 0.96,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  delman: {
    name: 'delman',
    category: 'motor',
    scale: 1.02,
    innerRotY: 0,
    wheelSpinAxis: 'x',
    wheelSpinSign: 1,
  },
  bakso_cart: {
    name: 'bakso_cart',
    category: 'motor',
    scale: 0.95,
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
  'becak',
  'delman',
  'bakso_cart',
];

export const ALLEY_NON_CAR_MODELS: readonly VehicleModelName[] = [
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
  ad?: VehicleBodyAd;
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

export type VehicleBodyAdProfile = 'bus' | 'pickup_box' | 'truck';

export interface InferredVehicleSize {
  kind: 'mobil' | 'motor';
  presetLabel: string;
  width: number;
  length: number;
  height: number;
  adEligible?: boolean;
  bodyProfile?: VehicleBodyAdProfile;
}

/**
 * Infers realistic Indonesian road-vehicle dimensions from the asset name,
 * falling back to GLB bounding-box proportions when the name is generic.
 */
export function inferStandardVehicleDimensions(
  label: string,
  rawAspect?: { alignedLen: number; rawY: number; alignedWidth: number }
): InferredVehicleSize {
  const s = (label || '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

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
  // Ojek online WITH seated rider is much taller (~1.72m) than a bare parked scooter (~1.25m)
  if (/\b(ojek\s?online|ojol|gojek|grab|maxim|driver\s?motor|kurir\s?motor|ojek)\b/.test(s)) {
    return {
      kind: 'motor',
      presetLabel: 'Ojek Online (dengan pengendara)',
      width: 0.85,
      length: 2.05,
      height: 1.72,
    };
  }
  if (
    /\b(motor|motorcycle|vespa|matic|scooter|skuter|bebek|underbone|nmax|pcx|aerox|vario|beat|scoopy|cbr|ninja|r15|r25|rx|trail|klx|harley|chopper|moge)\b/.test(
      s
    )
  ) {
    return { kind: 'motor', presetLabel: 'Motor', width: 0.82, length: 2.0, height: 1.25 };
  }
  // Specific Bus Trans Jatim preset (full regional BRT length & height)
  if (/\b(trans\s?jatim|transjatim)\b/.test(s)) {
    return {
      kind: 'mobil',
      presetLabel: 'Bus Trans Jatim',
      width: 2.6,
      length: 10.8,
      height: 3.5,
      adEligible: true,
      bodyProfile: 'bus',
    };
  }
  if (/\b(bus|bis|trans|tayo|damri|akap|pariwisata|intercity|city\s?bus|coach)\b/.test(s)) {
    return {
      kind: 'mobil',
      presetLabel: 'Bus',
      width: 2.58,
      length: 10.4,
      height: 3.45,
      adEligible: true,
      bodyProfile: 'bus',
    };
  }
  if (/\b(damkar|pemadam|fire\s?truck|ambulans|ambulan|ambulance)\b/.test(s)) {
    return { kind: 'mobil', presetLabel: 'Ambulans / Damkar', width: 2.3, length: 5.8, height: 2.75 };
  }
  // Pickup Box / Blind Van MUST be checked BEFORE open pickup or generic truck/box
  if (
    /\b(pickup\s?box|pick\s?up\s?box|pickupbox|box\s?pickup|blind\s?van|grand?\s?max\s?box|l\s?300\s?box|traga\s?box|colt\s?box|carry\s?box|futura\s?box|mobil\s?box|van\s?box)\b/.test(
      s
    ) ||
    (s.includes('pickup') && s.includes('box')) ||
    (s.includes('pick up') && s.includes('box'))
  ) {
    return {
      kind: 'mobil',
      presetLabel: 'Pickup Box',
      width: 2.35,
      length: 5.8,
      height: 2.95,
      adEligible: true,
      bodyProfile: 'pickup_box',
    };
  }
  if (/\b(truk|truck|canter|fuso|box|kontainer|container|dump|molen|tangki|engkel|tronton)\b/.test(s)) {
    return {
      kind: 'mobil',
      presetLabel: 'Truk',
      width: 2.45,
      length: 6.8,
      height: 3.15,
      adEligible: true,
      bodyProfile: 'truck',
    };
  }
  if (/\b(pickup|pick\s?up|l300|colt|gran\s?max|carry|bak)\b/.test(s)) {
    return { kind: 'mobil', presetLabel: 'Pickup', width: 2.05, length: 4.9, height: 2.18 };
  }
  if (/\b(angkot|mikrolet|lyn|minibus|elf|hiace|van|travel|shuttle)\b/.test(s)) {
    return { kind: 'mobil', presetLabel: 'Angkot / Minibus', width: 1.98, length: 4.65, height: 2.25 };
  }
  if (
    /\b(mobil|sedan|suv|mpv|avanza|xenia|innova|pajero|fortuner|alphard|brio|jazz|xpander|terios|rush|taksi|taxi|jeep|hatchback|car)\b/.test(
      s
    )
  ) {
    return { kind: 'mobil', presetLabel: 'Mobil', width: 1.98, length: 4.6, height: 1.92 };
  }

  // Fallback: inspect GLB aspect ratios when name has no known vehicle keyword
  if (rawAspect && rawAspect.rawY > 0.001) {
    const wOverH = rawAspect.alignedWidth / rawAspect.rawY;
    const lOverH = rawAspect.alignedLen / rawAspect.rawY;
    if (wOverH < 0.78 && lOverH < 2.2) {
      return { kind: 'motor', presetLabel: 'Motor (deteksi bentuk)', width: 0.85, length: 2.05, height: 1.35 };
    }
    if (lOverH >= 3.05) {
      return {
        kind: 'mobil',
        presetLabel: 'Bus / Truk Panjang (deteksi bentuk)',
        width: 2.55,
        length: 10.4,
        height: 3.35,
        adEligible: true,
        bodyProfile: 'bus',
      };
    }
  }

  return { kind: 'mobil', presetLabel: 'Mobil / Angkot (standar)', width: 1.98, length: 4.65, height: 1.98 };
}

function paintAdCanvas(
  ctx: CanvasRenderingContext2D,
  cw: number,
  ch: number,
  ad: VehicleBodyAd,
  img?: HTMLImageElement | null
) {
  ctx.clearRect(0, 0, cw, ch);
  drawRoundedRectPath(ctx, 4, 4, cw - 8, ch - 8, 18);
  ctx.fillStyle = ad.bgColor || '#facc15';
  ctx.fill();
  ctx.save();
  drawRoundedRectPath(ctx, 4, 4, cw - 8, ch - 8, 18);
  ctx.clip();

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const dstRatio = cw / ch;
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;
    if (imgRatio > dstRatio) {
      sw = img.naturalHeight * dstRatio;
      sx = (img.naturalWidth - sw) * 0.5;
    } else {
      sh = img.naturalWidth / dstRatio;
      sy = (img.naturalHeight - sh) * 0.5;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
    if (ad.title) {
      const grad = ctx.createLinearGradient(0, ch * 0.45, 0, ch);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.72)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);
    }
  } else {
    // Subtle diagonal graphic accent strip for real Indonesian transit/fleet ad look
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(cw * 0.72, 0);
    ctx.lineTo(cw, 0);
    ctx.lineTo(cw, ch);
    ctx.lineTo(cw * 0.56, ch);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();

  // Outer crisp border
  drawRoundedRectPath(ctx, 6, 6, cw - 12, ch - 12, 16);
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(17,24,39,0.85)';
  ctx.stroke();

  if (ad.title || ad.subtitle) {
    const textColor = img ? '#ffffff' : ad.textColor || '#111827';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const hasSub = Boolean(ad.subtitle);
    const titleY = img ? ch * (hasSub ? 0.68 : 0.78) : ch * (hasSub ? 0.4 : 0.5);
    const subY = img ? ch * 0.86 : ch * 0.68;

    if (ad.title) {
      const maxW = cw - 44;
      let fontSize = Math.round(ch * 0.34);
      ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
      while (fontSize > 18 && ctx.measureText(ad.title).width > maxW) {
        fontSize -= 2;
        ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
      }
      if (img) {
        ctx.shadowColor = 'rgba(0,0,0,0.8)';
        ctx.shadowBlur = 8;
      }
      ctx.fillStyle = textColor;
      ctx.fillText(ad.title.toUpperCase(), cw * 0.5, titleY, maxW);
      ctx.shadowBlur = 0;
    }

    if (ad.subtitle) {
      const maxW = cw - 48;
      let subSize = Math.round(ch * 0.165);
      ctx.font = `700 ${subSize}px system-ui, -apple-system, sans-serif`;
      while (subSize > 12 && ctx.measureText(ad.subtitle).width > maxW) {
        subSize -= 1;
        ctx.font = `700 ${subSize}px system-ui, -apple-system, sans-serif`;
      }
      ctx.fillStyle = img ? 'rgba(255,255,255,0.92)' : textColor;
      ctx.globalAlpha = img ? 1 : 0.88;
      ctx.fillText(ad.subtitle, cw * 0.5, subY, maxW);
      ctx.globalAlpha = 1;
    }
  }
}

interface AdPanelResources {
  group: THREE.Group;
  dispose: () => void;
}

function createVehicleBodyAdPanels(
  bounds: THREE.Box3,
  profile: VehicleBodyAdProfile,
  ad: VehicleBodyAd | null
): AdPanelResources | null {
  const isPromo =
    !ad ||
    !ad.enabled ||
    (!ad.showSides && !ad.showRear) ||
    (!ad.title && !ad.imageUrl);
  const showSides = isPromo ? true : ad.showSides;
  const showRear = isPromo ? true : ad.showRear;

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bounds.getSize(size);
  bounds.getCenter(center);

  const W = Math.max(0.8, size.x);
  const H = Math.max(0.8, size.y);
  const L = Math.max(1.2, size.z);
  const halfW = W * 0.5;
  const halfL = L * 0.5;
  const pad = 0.03;

  // Profile-tuned ad zone placement (below windows on buses, on rear cargo box on pickup_box/truck)
  const cfg =
    profile === 'bus'
      ? {
          sideLen: L * 0.62,
          sideH: H * 0.25,
          sideY: bounds.min.y + H * 0.39,
          sideZ: center.z - L * 0.02,
          rearW: W * 0.78,
          rearH: H * 0.3,
          rearY: bounds.min.y + H * 0.45,
        }
      : {
          sideLen: L * 0.54,
          sideH: H * 0.42,
          sideY: bounds.min.y + H * 0.62,
          sideZ: center.z - L * 0.16,
          rearW: W * 0.82,
          rearH: H * 0.42,
          rearY: bounds.min.y + H * 0.62,
        };

  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const textures: THREE.CanvasTexture[] = [];
  const canvases: Array<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture }> = [];
  let alive = true;

  const makePanel = (
    pw: number,
    ph: number,
    cw: number,
    ch: number
  ): THREE.Mesh => {
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    if (isPromo) {
      drawPromoBannerCanvas(ctx, cw, ch);
    } else if (ad) {
      paintAdCanvas(ctx, cw, ch, ad, null);
    }
    tex.needsUpdate = true;

    const geo = new THREE.PlaneGeometry(pw, ph);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: isPromo ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
      emissiveMap: isPromo ? tex : null,
      emissiveIntensity: isPromo ? 0.22 : 0,
      roughness: isPromo ? 0.45 : 0.55,
      metalness: isPromo ? 0.08 : 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = false;
    mesh.receiveShadow = true;

    disposables.push(geo, mat, tex);
    textures.push(tex);
    canvases.push({ canvas, ctx, tex });
    return mesh;
  };

  if (showSides) {
    const sideCW = isPromo ? 768 : 512;
    const sideCH = isPromo ? 288 : 192;
    // Left side (+X facing outward right-hand of +Z nose)
    const leftPanel = makePanel(cfg.sideLen, cfg.sideH, sideCW, sideCH);
    leftPanel.position.set(halfW + pad, cfg.sideY, cfg.sideZ);
    leftPanel.rotation.y = Math.PI * 0.5;
    group.add(leftPanel);

    // Right side (-X facing outward)
    const rightPanel = makePanel(cfg.sideLen, cfg.sideH, sideCW, sideCH);
    rightPanel.position.set(-halfW - pad, cfg.sideY, cfg.sideZ);
    rightPanel.rotation.y = -Math.PI * 0.5;
    group.add(rightPanel);
  }

  if (showRear) {
    const rearCW = isPromo ? 512 : 384;
    const rearCH = isPromo ? 340 : 256;
    // Rear face (-Z facing backward)
    const rearPanel = makePanel(cfg.rearW, cfg.rearH, rearCW, rearCH);
    rearPanel.position.set(center.x, cfg.rearY, -halfL - pad);
    rearPanel.rotation.y = Math.PI;
    group.add(rearPanel);
  }

  if (!isPromo && ad?.imageUrl) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!alive) return;
      for (const entry of canvases) {
        paintAdCanvas(entry.ctx, entry.canvas.width, entry.canvas.height, ad, img);
        entry.tex.needsUpdate = true;
      }
    };
    img.src = ad.imageUrl;
  }

  return {
    group,
    dispose: () => {
      alive = false;
      for (const d of disposables) d.dispose();
    },
  };
}

function buildCustomVehicleInstance(
  spec: CustomTrafficVehicleSpec,
  tpl: CachedVehicleTemplate
): BuiltLodInstance & { disposeAd?: () => void } {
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
  const maxLen = std.bodyProfile === 'bus' ? 11.4 : std.bodyProfile === 'truck' ? 8.8 : 7.6;
  const maxWidth =
    std.bodyProfile === 'bus' || std.bodyProfile === 'truck' || std.bodyProfile === 'pickup_box'
      ? 3.05
      : Math.max(std.width * 1.25, 2.85);
  if (alignedWidth * effectiveScale > maxWidth) {
    effectiveScale = maxWidth / alignedWidth;
  }
  if (alignedLen * effectiveScale > maxLen) {
    effectiveScale = maxLen / alignedLen;
  }
  const minHeight =
    std.bodyProfile === 'bus'
      ? 3.05
      : std.bodyProfile === 'truck'
        ? 2.8
        : std.bodyProfile === 'pickup_box'
          ? 2.6
          : std.kind === 'mobil'
            ? 1.78
            : 1.1;
  if (rawY * effectiveScale < minHeight) {
    const bumpScale = minHeight / rawY;
    if (alignedLen * bumpScale <= maxLen * 1.12 && alignedWidth * bumpScale <= maxWidth * 1.12) {
      effectiveScale = bumpScale;
    }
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

  // Attach custom or default promo side & rear body ad panels for Bus, Pickup Box, and Truck
  let disposeAd: (() => void) | undefined;
  if (std.adEligible && std.bodyProfile) {
    wrapper.updateMatrixWorld(true);
    const finalBox = new THREE.Box3().setFromObject(pivot);
    const adRes = createVehicleBodyAdPanels(finalBox, std.bodyProfile, spec.ad ?? null);
    if (adRes) {
      wrapper.add(adRes.group);
      disposeAd = adRes.dispose;
    }
  }

  return {
    root: wrapper,
    wheels,
    spinAxis,
    spinSign: 1,
    disposeAd,
  };
}

/**
 * Creates a traffic vehicle slot for a user-uploaded GLB (`category === 'kendaraan'`).
 * Shows `fallback` until the cached GLB resolves, auto-aligns front to +Z, scales safely
 * to street dimensions, grounds wheels to y = 0, spins separated wheel meshes, and
 * mounts optional side & rear ad panels on bus / pickup box / truck models.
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
  let instance: (BuiltLodInstance & { disposeAd?: () => void }) | null = null;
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
      instance.disposeAd?.();
      group.remove(instance.root);
      instance = null;
    }
  };

  return { name: `custom:${spec.id}`, group, update, dispose };
}

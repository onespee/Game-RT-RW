import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { CharacterGender, CharacterPresetId, RoleId } from './types';
import type { CharacterRig } from './models';

export interface CharacterPresetSpec {
  id: CharacterPresetId;
  label: string;
  shortLabel: string;
  subtitle: string;
  url: string;
  gender: CharacterGender;
  targetHeight: number;
  clothMaterials: string[];
  credit: string;
}

export const CHARACTER_PRESET_OPTIONS: CharacterPresetSpec[] = [
  {
    id: 'bapak_warga',
    label: 'Bapak-bapak',
    shortLabel: 'Bapak',
    subtitle: 'Lurik, sarung & songkok',
    url: '/models/chars/bapak_warga.glb',
    gender: 'pria',
    targetHeight: 1.72,
    clothMaterials: ['body_main', 'cloth_1'],
    credit: 'Asia 3D Assets by PandhuWibowo (CC BY 4.0)',
  },
  {
    id: 'ibu_warga',
    label: 'Ibu-ibu',
    shortLabel: 'Ibu',
    subtitle: 'Kebaya & selendang',
    url: '/models/chars/ibu_warga.glb',
    gender: 'wanita',
    targetHeight: 1.6,
    clothMaterials: ['body_main', 'cloth_1', 'shoulder_cloth'],
    credit: 'Asia 3D Assets by PandhuWibowo (CC BY 4.0)',
  },
  {
    id: 'pemuda_warga',
    label: 'Pemuda',
    shortLabel: 'Pemuda',
    subtitle: 'Kemeja rapi harian',
    url: '/models/chars/pemuda_warga.glb',
    gender: 'pria',
    targetHeight: 1.74,
    clothMaterials: ['body_main'],
    credit: 'Asia 3D Assets by PandhuWibowo (CC BY 4.0)',
  },
  {
    id: 'pemudi_warga',
    label: 'Pemudi',
    shortLabel: 'Pemudi',
    subtitle: 'Berhijab rapi harian',
    url: '/models/chars/pemudi_warga.glb',
    gender: 'wanita',
    targetHeight: 1.62,
    clothMaterials: ['body_main'],
    credit: 'Asia 3D Assets by PandhuWibowo (CC BY 4.0)',
  },
];

export const CHARACTER_PRESETS_BY_ID: Record<CharacterPresetId, CharacterPresetSpec> =
  CHARACTER_PRESET_OPTIONS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<CharacterPresetId, CharacterPresetSpec>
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

interface CachedPresetAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const gltfLoader = new GLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);

const assetCache = new Map<string, Promise<CachedPresetAsset | null>>();

function loadPresetAsset(url: string): Promise<CachedPresetAsset | null> {
  const existing = assetCache.get(url);
  if (existing) return existing;
  const promise = (async () => {
    try {
      await MeshoptDecoder.ready;
      const gltf = await gltfLoader.loadAsync(url);
      return {
        scene: gltf.scene,
        animations: gltf.animations,
      };
    } catch {
      return null;
    }
  })();
  assetCache.set(url, promise);
  return promise;
}

function pickAction(
  actions: Record<string, THREE.AnimationAction>,
  names: string[]
): THREE.AnimationAction | null {
  for (const n of names) {
    if (actions[n]) return actions[n];
  }
  return null;
}

/**
 * Loads a compressed Asia 3D Assets character GLB asynchronously and attaches it
 * to a CharacterRig anchor. The procedural body is hidden immediately so only the
 * Asia 3D Assets model is rendered, with cloth color tinting and AnimationMixer
 * playback (idle / walk / run).
 */
export function attachPresetAvatarToRig(
  rig: CharacterRig,
  presetId: CharacterPresetId,
  shirtColor: number,
  isAlive: () => boolean
): void {
  const spec = CHARACTER_PRESETS_BY_ID[presetId] ?? CHARACTER_PRESETS_BY_ID.bapak_warga;

  // Hide the legacy procedural body right away so it never flashes while GLB loads
  rig.bodyPivot.visible = false;

  let disposed = false;
  let mixer: THREE.AnimationMixer | null = null;
  let wrapper: THREE.Group | null = null;
  const clonedMaterials: THREE.Material[] = [];

  rig.disposeExternal = () => {
    disposed = true;
    rig.updateExternalAnim = undefined;
    if (mixer) {
      mixer.stopAllAction();
      mixer = null;
    }
    if (wrapper) {
      rig.root.remove(wrapper);
      wrapper = null;
    }
    for (const m of clonedMaterials) {
      m.dispose();
    }
    clonedMaterials.length = 0;
  };

  loadPresetAsset(spec.url).then((asset) => {
    if (disposed || !isAlive()) return;
    if (!asset) {
      // Fallback only if GLB fails to download (e.g. offline error)
      rig.bodyPivot.visible = true;
      return;
    }

    const cloned = SkeletonUtils.clone(asset.scene) as THREE.Group;
    const clothSet = new Set(spec.clothMaterials.map((s) => s.toLowerCase()));
    const applyTint = Number.isFinite(shirtColor) && shirtColor >= 0 && shirtColor < 0xffffff;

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
        const mName = (m.name || '').toLowerCase();
        // Crisp cutouts for hair strands / eyelashes
        if (mName.includes('strands') || mName.includes('lash') || mName.includes('hair')) {
          m.alphaTest = 0.35;
          m.side = THREE.DoubleSide;
          m.transparent = false;
          m.depthWrite = true;
        }
        // Apply shirt/cloth tint only to designated clothing materials
        if (applyTint && (clothSet.has(mName) || Array.from(clothSet).some((k) => mName.startsWith(k)))) {
          m.color.setHex(shirtColor);
        }
        return m;
      });
      obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
    });

    wrapper = new THREE.Group();
    wrapper.add(cloned);
    wrapper.updateMatrixWorld(true);

    // Measure height in bind pose and ground feet flush to y = 0
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    if (Number.isFinite(size.y) && size.y > 0.1) {
      const s = spec.targetHeight / size.y;
      cloned.scale.multiplyScalar(s);
      cloned.updateMatrixWorld(true);
      box.setFromObject(cloned);
      box.getCenter(center);
    }

    cloned.position.x -= center.x;
    cloned.position.z -= center.z;
    cloned.position.y -= box.min.y;

    rig.bodyPivot.visible = false;
    rig.root.add(wrapper);

    const clips = asset.animations;
    if (clips.length > 0) {
      mixer = new THREE.AnimationMixer(cloned);
      const actions: Record<string, THREE.AnimationAction> = {};
      for (const clip of clips) {
        const key = clip.name.toLowerCase();
        actions[key] = mixer.clipAction(clip);
      }

      const idleAct = pickAction(actions, ['idle', 'idle_breathe']);
      const walkAct = pickAction(actions, ['walk', 'stroll']);
      const runAct = pickAction(actions, ['run']) ?? walkAct;

      let activeMode: 'idle' | 'walk' | 'run' = 'idle';
      let currentAct: THREE.AnimationAction | null = idleAct ?? walkAct;
      let currentTimeScale = 1.0;
      if (currentAct) {
        currentAct.reset().play();
      }
      // Step once immediately so the avatar never flashes A-pose on frame 0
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
  });
}

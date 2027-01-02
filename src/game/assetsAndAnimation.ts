import * as THREE from 'three';
import {
  CatalogInstanceEntry,
  createCatalogModelGroup,
  createInstancedCatalogBatch,
} from './asiaAssets';
import {
  ALLEY_NON_CAR_MODELS,
  CAR_VEHICLE_MODELS,
  createAsiaVehicleSlot,
  createCustomVehicleSlot,
  type CustomTrafficVehicleSpec,
  MAIN_ROAD_NON_CAR_MODELS,
  type VehicleAssetHandle,
} from './vehicleAssets';
import {
  attachPresetAvatarToRig,
  type AvatarLoadStatus,
  disposeUnusedPresetAssets,
  LOW_RAM_NPC_MAX_TEX_SIZE,
  LOW_RAM_PLAYER_MAX_TEX_SIZE,
} from './charPresets';
import type { CharacterRig } from './models';
import type { ProceduralTextures } from './textures';
import type { getCatalogModel } from './modelCatalog';
import type { FootstepSurface } from './audio';
import type { CharacterPresetId, CustomGlbPartsConfig } from './types';

export interface SteamParticle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  ox: number;
  oy: number;
  oz: number;
  age: number;
  life: number;
  riseSpeed: number;
  driftX: number;
  driftZ: number;
  swayPhase: number;
  baseScale: number;
  maxOpacity: number;
  frameIdx: number;
}

export interface ParkedVehicleAsset {
  handle: VehicleAssetHandle;
  x: number;
  z: number;
}

export interface SwimmingFishEntry {
  mesh: THREE.Object3D;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
}

export interface AssetsAndAnimationHost {
  scene: THREE.Scene;
  isLowRamMobile: boolean;
  getSteamFrames: () => THREE.Texture[];
  getPlayerPosition: () => { x: number; z: number };
  getLodDistance: () => number;
  isDisposed: () => boolean;
  onAvatarLoadState?: (state: { status: 'idle' | AvatarLoadStatus; presetId: string | null }) => void;
  onPlayFootstep: (surface: FootstepSurface, isSprinting: boolean, isRain: boolean) => void;
}

/**
 * Manages sprite-sequence steam/smoke animation, preset avatar loading,
 * catalog GLB batch/single creation, parked & custom traffic vehicle assets,
 * and procedural character/NPC/ambient world animations.
 */
export class AssetsAndAnimationController {
  private host: AssetsAndAnimationHost;

  public readonly steamGroup = new THREE.Group();
  public readonly damageSmokeGroup = new THREE.Group();
  public steamParticles: SteamParticle[] = [];
  public damageSmokeParticles: SteamParticle[] = [];
  private lodTimer = 0;

  public parkedVehicleAssets: ParkedVehicleAsset[] = [];
  public customTrafficVehicles: CustomTrafficVehicleSpec[] = [];
  private lastCustomTrafficSig = '';

  constructor(host: AssetsAndAnimationHost) {
    this.host = host;
    host.scene.add(this.steamGroup);
    host.scene.add(this.damageSmokeGroup);
  }

  public spawnSteamEmitter(
    group: THREE.Group,
    list: SteamParticle[],
    x: number,
    y: number,
    z: number,
    count: number,
    kind: 'steam' | 'smoke'
  ): void {
    const frames = this.host.getSteamFrames();
    if (!frames || frames.length === 0) return;
    const isSmoke = kind === 'smoke';
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: frames[0],
        color: isSmoke ? 0x555860 : 0xfff8eb,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.userData.isParticle = true;
      const baseScale = isSmoke ? 0.9 + Math.random() * 0.45 : 0.55 + Math.random() * 0.25;
      sprite.scale.set(baseScale, baseScale, 1);
      const life = isSmoke ? 2.6 + Math.random() * 1.1 : 2.1 + Math.random() * 0.9;
      const ox = x + (Math.random() - 0.5) * (isSmoke ? 0.65 : 0.35);
      const oz = z + (Math.random() - 0.5) * (isSmoke ? 0.65 : 0.35);
      sprite.position.set(ox, y, oz);
      group.add(sprite);
      list.push({
        sprite,
        mat,
        ox,
        oy: y,
        oz,
        age: (i / count) * life,
        life,
        riseSpeed: isSmoke ? 0.85 + Math.random() * 0.3 : 0.72 + Math.random() * 0.25,
        driftX: (Math.random() - 0.5) * 0.28,
        driftZ: (Math.random() - 0.5) * 0.28,
        swayPhase: Math.random() * Math.PI * 2,
        baseScale,
        maxOpacity: isSmoke ? 0.58 : 0.5,
        frameIdx: 0,
      });
    }
  }

  public clearSteamParticles(): void {
    for (const p of this.steamParticles) {
      this.steamGroup.remove(p.sprite);
      p.mat.dispose();
    }
    this.steamParticles = [];
  }

  public clearDamageSmokeParticles(): void {
    for (const p of this.damageSmokeParticles) {
      this.damageSmokeGroup.remove(p.sprite);
      p.mat.dispose();
    }
    this.damageSmokeParticles = [];
  }

  private advanceSpriteList(list: SteamParticle[], dt: number, elapsed: number): void {
    const frames = this.host.getSteamFrames();
    const fCount = frames.length;
    if (fCount === 0 || list.length === 0) return;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) {
        p.age -= p.life;
      }
      const t = p.age / p.life;
      const sway = Math.sin(elapsed * 1.45 + p.swayPhase) * 0.22 * t;
      p.sprite.position.set(
        p.ox + p.driftX * t * 2.2 + sway,
        p.oy + p.riseSpeed * p.age,
        p.oz + p.driftZ * t * 2.2
      );
      const scale = p.baseScale * (0.55 + t * 1.65);
      p.sprite.scale.set(scale, scale, 1);
      const fadeIn = t < 0.18 ? t / 0.18 : 1;
      const fadeOut = t > 0.62 ? Math.max(0, 1 - (t - 0.62) / 0.38) : 1;
      p.mat.opacity = p.maxOpacity * fadeIn * fadeOut;
      const nextFrame = Math.min(fCount - 1, Math.floor(t * fCount));
      if (nextFrame !== p.frameIdx) {
        p.frameIdx = nextFrame;
        p.mat.map = frames[nextFrame];
      }
    }
  }

  public updateSteamParticles(dt: number, elapsed: number): void {
    this.lodTimer += dt;
    if (this.lodTimer >= 0.25) {
      this.lodTimer = 0;
      const maxDistSq = Math.pow(this.host.getLodDistance() * 0.65, 2);
      const player = this.host.getPlayerPosition();
      for (const p of this.steamParticles) {
        const dx = p.ox - player.x;
        const dz = p.oz - player.z;
        p.sprite.visible = dx * dx + dz * dz <= maxDistSq;
      }
    }
    this.advanceSpriteList(this.steamParticles, dt, elapsed);
    this.advanceSpriteList(this.damageSmokeParticles, dt, elapsed);
  }

  public clearParkedVehicleAssets(): void {
    for (const pv of this.parkedVehicleAssets) pv.handle.dispose();
    this.parkedVehicleAssets = [];
  }

  public updateParkedVehicleAssets(camX: number, camY: number, camZ: number, lodDistance: number): void {
    const lodDistSq = lodDistance * lodDistance;
    for (let pi = 0; pi < this.parkedVehicleAssets.length; pi++) {
      const pv = this.parkedVehicleAssets[pi];
      if (!pv.handle.group.parent) continue;
      const dx = camX - pv.x;
      const dz = camZ - pv.z;
      if (dx * dx + dz * dz <= lodDistSq) {
        pv.handle.update(Math.hypot(dx, camY, dz));
      }
    }
  }

  public setCustomTrafficVehicles(list: CustomTrafficVehicleSpec[]): boolean {
    const sig = list
      .map(
        (m) =>
          `${m.id}|${m.label}|${m.url}|${m.width ?? ''}|${m.depth ?? ''}|${m.height ?? ''}|${
            m.ad ? JSON.stringify(m.ad) : ''
          }`
      )
      .join(';;');
    if (sig === this.lastCustomTrafficSig) return false;
    this.lastCustomTrafficSig = sig;
    this.customTrafficVehicles = list;
    return true;
  }

  public createTrafficVehicleAsset(
    customSlotSpec: CustomTrafficVehicleSpec | null,
    isCar: boolean,
    allowCars: boolean,
    fallback: THREE.Group,
    indices: { carModelIdx: number; mainNonCarIdx: number; alleyNonCarIdx: number }
  ): VehicleAssetHandle {
    if (customSlotSpec) {
      return createCustomVehicleSlot(customSlotSpec, {
        fallback,
        loadImmediately: true,
      });
    }
    const modelName = isCar
      ? CAR_VEHICLE_MODELS[indices.carModelIdx++ % CAR_VEHICLE_MODELS.length]
      : allowCars
        ? MAIN_ROAD_NON_CAR_MODELS[indices.mainNonCarIdx++ % MAIN_ROAD_NON_CAR_MODELS.length]
        : ALLEY_NON_CAR_MODELS[indices.alleyNonCarIdx++ % ALLEY_NON_CAR_MODELS.length];
    return createAsiaVehicleSlot(modelName, { fallback });
  }

  public emitCatalogBatchOrSingle(
    worldGroup: THREE.Group,
    buildingObjects: THREE.Object3D[],
    spec: NonNullable<ReturnType<typeof getCatalogModel>>,
    entries: CatalogInstanceEntry[],
    refitList: Array<() => void> | undefined,
    onCampusReady: (readyGroup: THREE.Group, baseY: number) => void
  ): void {
    const fallbackHex = Number.parseInt(spec.color.replace('#', ''), 16) || 0x94a3b8;
    const shouldWalkOnCampus = Boolean(
      spec.walkable ||
        spec.custom ||
        spec.category === 'gedung' ||
        spec.label.toLowerCase().includes('unisma')
    );
    const onModelReady = (readyGroup: THREE.Group) => {
      if (this.host.isDisposed()) return;
      if (refitList) {
        for (const fn of refitList) fn();
      }
      if (shouldWalkOnCampus) {
        onCampusReady(readyGroup, spec.walkable ? 0.03 : 0);
      }
    };
    if (entries.length >= 2) {
      const instGroup = createInstancedCatalogBatch(spec.url, entries, {
        fallbackColor: fallbackHex,
        walkable: spec.walkable,
        onReady: onModelReady,
      });
      worldGroup.add(instGroup);
      buildingObjects.push(instGroup);
    } else if (entries.length === 1) {
      const e = entries[0];
      const single = createCatalogModelGroup(spec.url, e.width, e.depth, e.height, {
        fallbackColor: fallbackHex,
        fitMode: e.fitMode ?? 'contain',
        walkable: spec.walkable,
        onReady: onModelReady,
      });
      single.position.set(e.x, e.y, e.z);
      single.rotation.y = e.rotY;
      single.userData.buildingId = e.buildingId;
      single.userData.targetLabel = e.targetLabel;
      single.userData.targetKind = e.targetKind;
      single.matrixAutoUpdate = false;
      single.updateMatrix();
      worldGroup.add(single);
      buildingObjects.push(single);
    }
  }

  public attachPlayerPreset(
    rig: CharacterRig,
    activePreset: CharacterPresetId | undefined,
    isAlive: () => boolean,
    customParts?: CustomGlbPartsConfig,
    customGlbId?: string
  ): void {
    if (activePreset) {
      attachPresetAvatarToRig(rig, activePreset, 0xffffff, isAlive, {
        isNpc: false,
        customGlbId,
        customParts,
        maxTexOverride: this.host.isLowRamMobile ? LOW_RAM_PLAYER_MAX_TEX_SIZE : undefined,
        onStatus: (status) => {
          if (isAlive()) {
            this.host.onAvatarLoadState?.({ status, presetId: activePreset });
          }
        },
      });
    } else {
      this.host.onAvatarLoadState?.({ status: 'idle', presetId: null });
    }
  }

  public attachPeerPreset(
    rig: CharacterRig,
    peerPreset: CharacterPresetId | undefined,
    isAlive: () => boolean,
    customParts?: CustomGlbPartsConfig,
    customGlbId?: string
  ): void {
    if (!peerPreset) return;
    attachPresetAvatarToRig(rig, peerPreset, 0xffffff, isAlive, {
      isNpc: true,
      customGlbId,
      customParts,
      maxTexOverride: this.host.isLowRamMobile ? LOW_RAM_NPC_MAX_TEX_SIZE : undefined,
    });
  }

  public animateNpcIdle(
    rig: CharacterRig,
    marker: THREE.Mesh,
    index: number,
    dt: number,
    elapsed: number,
    isChatting: boolean,
    playerX: number,
    playerZ: number,
    npcX: number,
    npcZ: number,
    baseRotY: number
  ): void {
    if (rig.updateExternalAnim) {
      rig.updateExternalAnim(dt, false, false);
      rig.bodyPivot.position.y = 0;
    } else {
      rig.bodyPivot.position.y = Math.sin(elapsed * 2.4 + index) * 0.03;
    }
    marker.position.y = rig.headHeight + 0.56 + Math.sin(elapsed * 3.1 + index * 1.4) * 0.12;
    marker.rotation.y += dt * 1.5;
    // Face player gently when chatting
    if (isChatting) {
      const targetRot = Math.atan2(playerX - npcX, playerZ - npcZ);
      rig.root.rotation.y = THREE.MathUtils.lerp(rig.root.rotation.y, targetRot, dt * 6);
    } else {
      rig.root.rotation.y = THREE.MathUtils.lerp(rig.root.rotation.y, baseRotY, dt * 2);
    }
  }

  public animatePeerRig(
    entry: { rig: CharacterRig; walkTime: number },
    dt: number,
    isMoving: boolean
  ): void {
    if (entry.rig.updateExternalAnim) {
      entry.rig.updateExternalAnim(dt, isMoving, false);
    } else if (isMoving) {
      entry.walkTime += dt * 10;
      const swing = Math.sin(entry.walkTime) * 0.55;
      entry.rig.leftLeg.rotation.x = swing;
      entry.rig.rightLeg.rotation.x = -swing;
      if (entry.rig.leftLowerLeg) {
        entry.rig.leftLowerLeg.rotation.x = Math.max(0, -Math.sin(entry.walkTime + 0.5)) * 0.72;
      }
      if (entry.rig.rightLowerLeg) {
        entry.rig.rightLowerLeg.rotation.x = Math.max(0, Math.sin(entry.walkTime + 0.5)) * 0.72;
      }
      entry.rig.leftArm.rotation.x = -swing * 0.75;
      entry.rig.rightArm.rotation.x = swing * 0.75;
      if (entry.rig.leftForearm) entry.rig.leftForearm.rotation.x = -0.35 - Math.max(0, swing) * 0.35;
      if (entry.rig.rightForearm) entry.rig.rightForearm.rotation.x = -0.35 - Math.max(0, -swing) * 0.35;
      entry.rig.bodyPivot.position.y = Math.abs(Math.cos(entry.walkTime)) * 0.055;
      entry.rig.bodyPivot.rotation.y = swing * 0.14;
    } else {
      entry.rig.leftLeg.rotation.x = THREE.MathUtils.lerp(entry.rig.leftLeg.rotation.x, 0, dt * 8);
      entry.rig.rightLeg.rotation.x = THREE.MathUtils.lerp(entry.rig.rightLeg.rotation.x, 0, dt * 8);
      if (entry.rig.leftLowerLeg) {
        entry.rig.leftLowerLeg.rotation.x = THREE.MathUtils.lerp(
          entry.rig.leftLowerLeg.rotation.x,
          0,
          dt * 8
        );
      }
      if (entry.rig.rightLowerLeg) {
        entry.rig.rightLowerLeg.rotation.x = THREE.MathUtils.lerp(
          entry.rig.rightLowerLeg.rotation.x,
          0,
          dt * 8
        );
      }
      entry.rig.leftArm.rotation.x = THREE.MathUtils.lerp(entry.rig.leftArm.rotation.x, 0, dt * 8);
      entry.rig.rightArm.rotation.x = THREE.MathUtils.lerp(entry.rig.rightArm.rotation.x, 0, dt * 8);
      if (entry.rig.leftForearm) {
        entry.rig.leftForearm.rotation.x = THREE.MathUtils.lerp(
          entry.rig.leftForearm.rotation.x,
          -0.22,
          dt * 8
        );
      }
      if (entry.rig.rightForearm) {
        entry.rig.rightForearm.rotation.x = THREE.MathUtils.lerp(
          entry.rig.rightForearm.rotation.x,
          -0.22,
          dt * 8
        );
      }
      entry.rig.bodyPivot.position.y = THREE.MathUtils.lerp(entry.rig.bodyPivot.position.y, 0, dt * 8);
      entry.rig.bodyPivot.rotation.y = THREE.MathUtils.lerp(entry.rig.bodyPivot.rotation.y, 0, dt * 8);
    }
  }

  public animatePlayerRig(
    rig: CharacterRig,
    dt: number,
    elapsed: number,
    params: {
      moving: boolean;
      isSprinting: boolean;
      isPlaying: boolean;
      isRainNow: boolean;
      cachedSurface: FootstepSurface;
      walkTime: number;
      lastWalkStepIdx: number;
      slideTimer: number;
      punchTimer: number;
      playerStaggerTimer: number;
      playerTurnBank: number;
      phoneOpen: boolean;
      phoneAlertPulse: boolean;
    }
  ): { walkTime: number; lastWalkStepIdx: number } {
    let { walkTime, lastWalkStepIdx } = params;
    const {
      moving,
      isSprinting,
      isPlaying,
      isRainNow,
      cachedSurface,
      slideTimer,
      punchTimer,
      playerStaggerTimer,
      playerTurnBank,
      phoneOpen,
      phoneAlertPulse,
    } = params;

    if (rig.updateExternalAnim) {
      const isWalking = moving && slideTimer <= 0.05 && playerStaggerTimer <= 0.08;
      if (isWalking) {
        walkTime += dt * (isSprinting ? 14 : 9.5);
        const stepIdx = Math.floor((walkTime + Math.PI * 0.5) / Math.PI);
        if (stepIdx !== lastWalkStepIdx && isPlaying) {
          lastWalkStepIdx = stepIdx;
          this.host.onPlayFootstep(cachedSurface, isSprinting, isRainNow);
        }
      }
      rig.updateExternalAnim(dt, isWalking, isSprinting);
    } else {
      if (playerStaggerTimer > 0.08) {
        // Knocked back by passing car/motorbike!
        rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, -0.25, 16, dt);
        rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, -0.82, 16, dt);
        rig.leftArm.rotation.x = -1.1;
        rig.rightArm.rotation.x = -0.9;
      } else if (slideTimer > 0.05) {
        // Low sliding tackle pose!
        rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, -0.34, 18, dt);
        rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, -0.95, 18, dt);
        rig.rightLeg.rotation.x = -1.2;
        rig.leftLeg.rotation.x = -0.35;
        if (rig.leftLowerLeg) rig.leftLowerLeg.rotation.x = 0.85;
        if (rig.rightLowerLeg) rig.rightLowerLeg.rotation.x = 0.1;
        rig.leftArm.rotation.x = 0.5;
        rig.rightArm.rotation.x = -0.4;
      } else if (moving) {
        walkTime += dt * (isSprinting ? 14 : 9.5);
        const stepIdx = Math.floor((walkTime + Math.PI * 0.5) / Math.PI);
        if (stepIdx !== lastWalkStepIdx && isPlaying) {
          lastWalkStepIdx = stepIdx;
          this.host.onPlayFootstep(cachedSurface, isSprinting, isRainNow);
        }
        const swing = Math.sin(walkTime) * (isSprinting ? 0.72 : 0.48);
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = -swing;
        if (rig.leftLowerLeg) {
          rig.leftLowerLeg.rotation.x =
            Math.max(0, -Math.sin(walkTime + 0.5)) * (isSprinting ? 0.95 : 0.62);
        }
        if (rig.rightLowerLeg) {
          rig.rightLowerLeg.rotation.x =
            Math.max(0, Math.sin(walkTime + 0.5)) * (isSprinting ? 0.95 : 0.62);
        }
        rig.leftArm.rotation.x = -swing * 0.85;
        if (rig.leftForearm) {
          rig.leftForearm.rotation.x = isSprinting
            ? -0.95 - Math.max(0, swing) * 0.25
            : -0.35 - Math.max(0, swing) * 0.35;
        }
        rig.bodyPivot.position.y = Math.abs(Math.cos(walkTime)) * (isSprinting ? 0.08 : 0.055);
        rig.bodyPivot.rotation.y = THREE.MathUtils.damp(rig.bodyPivot.rotation.y, swing * 0.14, 12, dt);
        rig.bodyPivot.rotation.x = THREE.MathUtils.damp(
          rig.bodyPivot.rotation.x,
          isSprinting ? 0.11 : 0.03,
          10,
          dt
        );
        rig.bodyPivot.rotation.z = playerTurnBank;
        if (rig.headGroup) {
          rig.headGroup.rotation.y = THREE.MathUtils.damp(
            rig.headGroup.rotation.y,
            -swing * 0.1,
            10,
            dt
          );
        }
      } else {
        rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
        rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
        if (rig.leftLowerLeg) {
          rig.leftLowerLeg.rotation.x = THREE.MathUtils.damp(rig.leftLowerLeg.rotation.x, 0, 10, dt);
        }
        if (rig.rightLowerLeg) {
          rig.rightLowerLeg.rotation.x = THREE.MathUtils.damp(rig.rightLowerLeg.rotation.x, 0, 10, dt);
        }
        rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0, 10, dt);
        if (rig.leftForearm) {
          rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, -0.22, 10, dt);
        }
        rig.bodyPivot.position.y = Math.sin(elapsed * 2.5) * 0.02;
        rig.bodyPivot.rotation.y = THREE.MathUtils.damp(rig.bodyPivot.rotation.y, 0, 10, dt);
        rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0, 10, dt);
        rig.bodyPivot.rotation.z = playerTurnBank;
        if (rig.headGroup) {
          rig.headGroup.rotation.y = THREE.MathUtils.damp(
            rig.headGroup.rotation.y,
            Math.sin(elapsed * 0.9) * 0.06,
            6,
            dt
          );
        }
      }

      // Signature In-Hand 3D Smartphone pose, glowing WA alert & crisp punch jab!
      if (punchTimer > 0.04) {
        rig.rightArm.rotation.x = -1.55;
        if (rig.rightForearm) rig.rightForearm.rotation.x = -0.15;
        rig.bodyPivot.rotation.y = -0.35;
      } else {
        const raisingPhone = phoneOpen || phoneAlertPulse;
        const targetArmX = raisingPhone ? -0.92 : moving ? Math.sin(walkTime + 0.5) * 0.25 : -0.32;
        const targetForearmX = raisingPhone
          ? -0.82
          : moving
            ? isSprinting
              ? -0.88
              : -0.45
            : -0.38;
        rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetArmX, 10, dt);
        if (rig.rightForearm) {
          rig.rightForearm.rotation.x = THREE.MathUtils.damp(
            rig.rightForearm.rotation.x,
            targetForearmX,
            10,
            dt
          );
        }
      }
    }
    if (rig.phoneScreenMat) {
      const glow = phoneAlertPulse
        ? 2.4 + Math.sin(elapsed * 14) * 0.8
        : phoneOpen
          ? 1.5
          : 0.22;
      rig.phoneScreenMat.emissiveIntensity = glow;
      rig.phoneScreenMat.emissive.setHex(phoneAlertPulse ? 0x25d366 : 0x67e8f9);
    }

    return { walkTime, lastWalkStepIdx };
  }

  public animateAmbientWorld(
    dt: number,
    elapsed: number,
    params: {
      catGroup: THREE.Group;
      catPhase: number;
      riverTex: THREE.CanvasTexture | null;
      textures: ProceduralTextures;
      swimmingFish: SwimmingFishEntry[];
      kentonganMesh: THREE.Mesh | null;
      kentonganSwing: number;
    }
  ): { catPhase: number; kentonganSwing: number } {
    let { catPhase, kentonganSwing } = params;

    // Wandering orange cat around lapangan & warung
    catPhase += dt * 0.35;
    const cx = -3.5 + Math.cos(catPhase) * 6.5;
    const cz = 7.5 + Math.sin(catPhase * 1.3) * 3.2;
    params.catGroup.rotation.y = Math.atan2(
      -Math.sin(catPhase) * 6.5,
      Math.cos(catPhase * 1.3) * 3.2 * 1.3
    );
    params.catGroup.position.set(cx, 0, cz);

    // Animate flowing river water texture + normal-mapped ripples
    if (params.riverTex) {
      params.riverTex.offset.y -= dt * 0.38;
    }
    params.textures.riverNormal.offset.y -= dt * 0.46;
    params.textures.riverNormal.offset.x += Math.sin(elapsed * 0.55) * dt * 0.04;

    // Animate swimming fish inside keramba ikan
    for (const f of params.swimmingFish) {
      const ang = elapsed * f.speed + f.phase;
      const fx = Math.cos(ang) * f.rx;
      const fz = Math.sin(ang) * f.rz;
      const vx = -Math.sin(ang) * f.rx * f.speed;
      const vz = Math.cos(ang) * f.rz * f.speed;
      f.mesh.position.x = fx;
      f.mesh.position.z = fz;
      f.mesh.rotation.y = Math.atan2(vx, vz);
    }

    // Kentongan swing feedback
    if (params.kentonganMesh) {
      if (kentonganSwing > 0.01) {
        params.kentonganMesh.rotation.z = Math.sin(elapsed * 42) * kentonganSwing * 0.38;
        kentonganSwing = THREE.MathUtils.damp(kentonganSwing, 0, 5, dt);
      } else {
        params.kentonganMesh.rotation.z = 0;
      }
    }

    return { catPhase, kentonganSwing };
  }

  public disposeParticles(): void {
    this.clearSteamParticles();
    this.clearDamageSmokeParticles();
  }

  public disposeUnusedPresets(): void {
    disposeUnusedPresetAssets(true);
  }
}

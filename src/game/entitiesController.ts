import * as THREE from 'three';
import { applyAppearanceToCostume, appearanceSignature } from './appearance';
import type { AssetsAndAnimationController } from './assetsAndAnimation';
import type { FootstepSurface } from './audio';
import { attachPresetAvatarToRig } from './charPresets';
import { CUSTOM_GLB_PRESET_ID, loadNpcTroublemakerMeta } from './customCharacterStore';
import {
  buildBuildingLabelSprite,
  buildCharacterRig,
  buildTroublemakerRig,
  type CharacterRig,
} from './models';
import { computeThreatReadiness, ROLES_BY_ID, type ThreatReadiness } from './roles';
import type { ProceduralTextures } from './textures';
import type {
  AnyNpcId,
  BuildingOverride,
  CharacterAppearance,
  MapDataset,
  PeerPlayer,
  RoleId,
} from './types';

export type SpeechBubbleAnchor =
  | { kind: 'player' }
  | { kind: 'npc'; id: string }
  | { kind: 'peer'; id: string };

export interface SpeechBubbleProjection {
  x: number;
  y: number;
  visible: boolean;
}

export interface PeerMeshEntry {
  rig: CharacterRig;
  role: RoleId;
  name: string;
  appearanceSig: string;
  isFounder: boolean;
  curX: number;
  curY: number;
  targetY: number;
  groundTimer: number;
  curZ: number;
  curYaw: number;
  targetX: number;
  targetZ: number;
  targetYaw: number;
  moving: boolean;
  walkTime: number;
  label: THREE.Sprite;
}

export interface NpcRigEntry {
  id: AnyNpcId;
  name: string;
  x: number;
  y: number;
  targetY: number;
  groundTimer: number;
  z: number;
  baseRotY: number;
  rig: CharacterRig;
  marker: THREE.Mesh;
}

export interface ActiveThreatState {
  kind: 'maling' | 'preman';
  rig: CharacterRig;
  marker: THREE.Sprite;
  x: number;
  y: number;
  targetY: number;
  groundTimer: number;
  z: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  life: number;
  stunTimer: number;
  hitFlash: number;
  walkTime: number;
  wanderAngle: number;
  wanderTimer: number;
}

export type ThreatEventPayload = {
  type: 'spawned' | 'hit' | 'defeated' | 'escaped';
  kind: 'maling' | 'preman';
  reward?: number;
  heavy?: boolean;
};

export interface PlayerMovementInput {
  dt: number;
  elapsed: number;
  isPlaying: boolean;
  isFrozen: boolean;
  isRainNow: boolean;
  cachedSurface: FootstepSurface;
  floodActive: boolean;
  phoneOpen: boolean;
  phoneAlertPulse: boolean;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  playerStaggerTimer: number;
  knockVx: number;
  knockVz: number;
  readMovementInput: () => { ix: number; iy: number; mag: number };
  isSprintInputActive: () => boolean;
  computeCameraRelativeMove: (ix: number, iy: number) => THREE.Vector3;
  findUnstuckPosition: (
    playerX: number,
    playerZ: number,
    preferRoad: boolean
  ) => { x: number; z: number } | null;
}

export interface PlayerMovementResult {
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  knockVx: number;
  knockVz: number;
  moving: boolean;
  isSprinting: boolean;
}

export interface EntitiesHost {
  worldGroup: THREE.Group;
  camera: THREE.PerspectiveCamera;
  container: HTMLElement;
  textures: ProceduralTextures;
  assets: AssetsAndAnimationController;
  isDisposed: () => boolean;
  getWorldScale: () => number;
  getPlayerState: () => {
    x: number;
    y: number;
    z: number;
    yaw: number;
  };
  getUiState: () => {
    screen: string;
    dialogueNpcId: string | null;
    phoneOpen: boolean;
    modalOpen?: boolean;
    hideCharacterLabels?: boolean;
    isRawan?: boolean;
  };
  collidersCheckSlide: (x: number, z: number) => boolean;
  sampleWalkableGroundY: (x: number, z: number, currentY: number, maxStepUp?: number) => number;
  triggerBurst: (x: number, y: number, z: number, color: number, count?: number) => void;
  applyTaskVisuals: () => void;
  applyLabelVisibility: (force?: boolean) => void;
  onThreatEvent?: (ev: ThreatEventPayload) => void;
}

/**
 * Manages player rig & movement/combat kinematics, remote multiplayer warga peers,
 * kampung NPCs, and dynamic troublemaker (maling/preman) AI & combat.
 */
export class EntitiesController {
  private host: EntitiesHost;

  public readonly peerGroup = new THREE.Group();
  public readonly threatGroup = new THREE.Group();

  public playerRig: CharacterRig | null = null;
  public playerRole: RoleId = 'bapak';
  public playerAppearance?: CharacterAppearance;
  public playerAppearanceSig = '';
  public walkTime = 0;
  public lastWalkStepIdx = 0;
  public playerMoveSpeedCurrent = 0;
  public playerTurnBank = 0;

  public founderId: string | null = null;
  public readonly peerMeshes = new Map<string, PeerMeshEntry>();
  public npcRigs: NpcRigEntry[] = [];

  // Combat & troublemaker state
  public punchTimer = 0;
  public slideTimer = 0;
  public slideDirX = 0;
  public slideDirZ = 1;
  public threatSpawnCooldown = 62;
  public threatReadiness: ThreatReadiness = {
    roadCount: 0,
    houseCount: 0,
    businessCount: 0,
    civicCount: 0,
    totalBuildings: 0,
    hasPoskamling: false,
    canSpawnMaling: false,
    canSpawnPreman: false,
    missingForMaling: [],
    missingForPreman: [],
  };
  public activeThreat: ActiveThreatState | null = null;

  private readonly _bubbleVec3 = new THREE.Vector3();

  constructor(host: EntitiesHost) {
    this.host = host;
  }

  public setFounderId(id: string | null) {
    this.founderId = id ? String(id) : null;
  }

  public updateThreatReadinessForWorldRebuild(
    roads: MapDataset['roads'],
    buildings: MapDataset['buildings'],
    overrides: Record<string, BuildingOverride>
  ) {
    const prevUnlocked =
      this.threatReadiness.canSpawnMaling || this.threatReadiness.canSpawnPreman;
    this.threatReadiness = computeThreatReadiness(roads, buildings, overrides);
    const nextUnlocked =
      this.threatReadiness.canSpawnMaling || this.threatReadiness.canSpawnPreman;
    if (!nextUnlocked) {
      this.clearActiveThreat();
      this.threatSpawnCooldown = 62;
    } else if (!prevUnlocked) {
      this.threatSpawnCooldown = 58 + Math.random() * 20;
    }
    for (const n of this.npcRigs) {
      n.rig.disposeExternal?.();
    }
    this.npcRigs = [];
  }

  public getPeerDistance(peerId: string): number | null {
    const entry = this.peerMeshes.get(peerId);
    if (!entry) return null;
    const p = this.host.getPlayerState();
    return Math.hypot(entry.curX - p.x, entry.curZ - p.z);
  }

  public projectHeadToScreen(
    anchor: SpeechBubbleAnchor,
    out: SpeechBubbleProjection
  ): SpeechBubbleProjection {
    let wx = 0;
    let wy = 0;
    let wz = 0;
    let found = false;

    if (anchor.kind === 'player') {
      const p = this.host.getPlayerState();
      wx = p.x;
      wy = p.y + (this.playerRig?.headHeight ?? 1.72) + 0.42;
      wz = p.z;
      found = true;
    } else if (anchor.kind === 'npc') {
      const npc = this.npcRigs.find((n) => n.id === anchor.id);
      if (npc) {
        wx = npc.x;
        wy = npc.y + npc.rig.headHeight + 0.42;
        wz = npc.z;
        found = true;
      }
    } else if (anchor.kind === 'peer') {
      const peer = this.peerMeshes.get(anchor.id);
      if (peer) {
        wx = peer.curX;
        wy = peer.curY + peer.rig.headHeight + 0.42;
        wz = peer.curZ;
        found = true;
      }
    }

    if (!found) {
      out.visible = false;
      return out;
    }

    const v = this._bubbleVec3;
    v.set(wx, wy, wz);
    v.project(this.host.camera);
    if (v.z < -1 || v.z > 1) {
      out.visible = false;
      return out;
    }
    const w = this.host.container.clientWidth || window.innerWidth;
    const h = this.host.container.clientHeight || window.innerHeight;
    const sx = (v.x * 0.5 + 0.5) * w;
    const sy = (-v.y * 0.5 + 0.5) * h;
    if (sx < -60 || sx > w + 60 || sy < -60 || sy > h + 60) {
      out.visible = false;
      return out;
    }
    out.x = sx;
    out.y = sy;
    out.visible = true;
    return out;
  }

  public syncLabelVisibility(hideChars: boolean) {
    for (const npc of this.npcRigs) {
      npc.marker.visible = !hideChars;
    }
    for (const entry of this.peerMeshes.values()) {
      entry.label.visible = !hideChars;
    }
    if (this.activeThreat) {
      this.activeThreat.marker.visible = !hideChars;
    }
  }

  public rebuildPlayer(role: RoleId): number {
    if (this.playerRig) {
      this.playerRig.disposeExternal?.();
      this.host.worldGroup.remove(this.playerRig.root);
    }
    const p = this.host.getPlayerState();
    const ui = this.host.getUiState();
    const profile = ROLES_BY_ID[role];
    const effectiveCostume = applyAppearanceToCostume(profile.costume, this.playerAppearance);
    const rig = buildCharacterRig(effectiveCostume, this.host.textures, true);
    this.playerRig = rig;
    this.host.assets.attachPlayerPreset(
      rig,
      this.playerAppearance?.modelPreset,
      () => !this.host.isDisposed() && this.playerRig === rig,
      this.playerAppearance?.customParts,
      this.playerAppearance?.customGlbId
    );
    // Subtle ground ring under player so position stays crystal clear in dark/narrow alleys
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.56, 28),
      new THREE.MeshBasicMaterial({
        color: 0xf2b705,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -5,
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.028;
    halo.userData.labelKind = 'character';
    halo.visible = !ui.hideCharacterLabels;
    rig.root.add(halo);
    const nextY = this.host.sampleWalkableGroundY(p.x, p.z, p.y, 0.8);
    rig.root.position.set(p.x, nextY, p.z);
    rig.root.rotation.y = p.yaw;
    this.host.worldGroup.add(rig.root);
    this.host.applyTaskVisuals();
    this.host.applyLabelVisibility(true);
    return nextY;
  }

  public syncRemotePlayers(peers: PeerPlayer[]) {
    const worldScale = this.host.getWorldScale();
    const ui = this.host.getUiState();
    const activeIds = new Set<string>();
    for (const p of peers) {
      activeIds.add(p.id);
      const roleId: RoleId = p.role in ROLES_BY_ID ? p.role : 'bapak';
      const wx = p.x * worldScale;
      const wz = p.z * worldScale;
      const existing = this.peerMeshes.get(p.id);
      const isFounder = Boolean(this.founderId && p.id === this.founderId);

      const appSig = appearanceSignature(p.appearance);
      if (
        !existing ||
        existing.role !== roleId ||
        existing.name !== p.name ||
        existing.appearanceSig !== appSig ||
        existing.isFounder !== isFounder
      ) {
        if (existing) {
          existing.rig.disposeExternal?.();
          this.peerGroup.remove(existing.rig.root);
          existing.label.material.map?.dispose();
          existing.label.material.dispose();
        }
        const profile = ROLES_BY_ID[roleId];
        const peerCostume = applyAppearanceToCostume(profile.costume, p.appearance);
        const rig = buildCharacterRig(peerCostume, this.host.textures, false);
        this.host.assets.attachPeerPreset(
          rig,
          p.appearance?.modelPreset,
          () => !this.host.isDisposed() && this.peerMeshes.get(p.id)?.rig === rig,
          p.appearance?.customParts,
          p.appearance?.customGlbId
        );

        // Gold halo for Pendiri, sky-blue subtle ring for other citizens
        const halo = new THREE.Mesh(
          new THREE.RingGeometry(0.4, 0.54, 24),
          new THREE.MeshBasicMaterial({
            color: isFounder ? 0xf2b705 : 0x38bdf8,
            transparent: true,
            opacity: isFounder ? 0.85 : 0.7,
            side: THREE.DoubleSide,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -5,
            polygonOffsetUnits: -5,
          })
        );
        halo.rotation.x = -Math.PI / 2;
        halo.position.y = 0.028;
        halo.userData.labelKind = 'character';
        halo.visible = !ui.hideCharacterLabels;
        rig.root.add(halo);

        const labelText = isFounder ? `★ Pendiri · ${p.name}` : p.name;
        const label = buildBuildingLabelSprite(labelText, isFounder ? '#f2b705' : '#38bdf8');
        label.scale.set(isFounder ? 4.3 : 3.4, 0.72, 1);
        label.position.set(0, 2.55, 0);
        label.userData.labelKind = 'character';
        label.visible = !ui.hideCharacterLabels;
        rig.root.add(label);

        const startX = existing ? existing.curX : wx;
        const startZ = existing ? existing.curZ : wz;
        const startY = existing ? existing.curY : this.host.sampleWalkableGroundY(startX, startZ, 0, 0.8);
        const startYaw = existing ? existing.curYaw : p.yaw;
        rig.root.position.set(startX, startY, startZ);
        rig.root.rotation.y = startYaw;
        this.peerGroup.add(rig.root);

        this.peerMeshes.set(p.id, {
          rig,
          role: roleId,
          name: p.name,
          appearanceSig: appSig,
          isFounder,
          curX: startX,
          curY: startY,
          targetY: startY,
          groundTimer: Math.random() * 0.2,
          curZ: startZ,
          curYaw: startYaw,
          targetX: wx,
          targetZ: wz,
          targetYaw: p.yaw,
          moving: Boolean(p.moving),
          walkTime: existing?.walkTime ?? 0,
          label,
        });
        this.host.applyLabelVisibility(true);
      } else {
        existing.targetX = wx;
        existing.targetZ = wz;
        existing.targetYaw = p.yaw;
        existing.moving = Boolean(p.moving);
      }
    }

    for (const [id, entry] of this.peerMeshes.entries()) {
      if (!activeIds.has(id)) {
        entry.rig.disposeExternal?.();
        this.peerGroup.remove(entry.rig.root);
        entry.label.material.map?.dispose();
        entry.label.material.dispose();
        this.peerMeshes.delete(id);
      }
    }
  }

  public triggerPunch() {
    if (this.punchTimer > 0.05 || this.slideTimer > 0.08) return;
    const ui = this.host.getUiState();
    if (ui.screen !== 'playing' || ui.dialogueNpcId || ui.phoneOpen || ui.modalOpen) {
      return;
    }
    const p = this.host.getPlayerState();
    this.punchTimer = 0.36;
    const fx = Math.sin(p.yaw);
    const fz = Math.cos(p.yaw);
    this.host.triggerBurst(p.x + fx * 0.9, 1.35, p.z + fz * 0.9, 0xfef08a, 5);
    this.checkThreatHit(2.85, 1, false);
  }

  public triggerSlide() {
    if (this.slideTimer > 0.08) return;
    const ui = this.host.getUiState();
    if (ui.screen !== 'playing' || ui.dialogueNpcId || ui.phoneOpen || ui.modalOpen) {
      return;
    }
    const p = this.host.getPlayerState();
    this.slideTimer = 0.56;
    this.slideDirX = Math.sin(p.yaw);
    this.slideDirZ = Math.cos(p.yaw);
    this.host.triggerBurst(p.x, 0.25, p.z, 0xd6d3d1, 8);
    this.checkThreatHit(3.45, 2, true);
  }

  public spawnTroublemaker(forcedKind?: 'maling' | 'preman') {
    if (this.activeThreat) {
      // Guide player to existing troublemaker
      this.host.onThreatEvent?.({ type: 'spawned', kind: this.activeThreat.kind });
      return;
    }
    if (!forcedKind && !this.threatReadiness.canSpawnMaling && !this.threatReadiness.canSpawnPreman) {
      return;
    }
    const p = this.host.getPlayerState();
    const ui = this.host.getUiState();
    const kind: 'maling' | 'preman' =
      forcedKind ??
      (this.threatReadiness.canSpawnPreman
        ? Math.random() < 0.52
          ? 'maling'
          : 'preman'
        : 'maling');
    const built = buildTroublemakerRig(kind, this.host.textures);
    let sx = p.x + Math.cos(Math.random() * Math.PI * 2) * 14;
    let sz = p.z + Math.sin(Math.random() * Math.PI * 2) * 14;
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const cx = p.x + Math.cos(ang) * 14;
      const cz = p.z + Math.sin(ang) * 14;
      if (!this.host.collidersCheckSlide(cx, cz)) {
        sx = cx;
        sz = cz;
        break;
      }
    }
    const spawnY = this.host.sampleWalkableGroundY(sx, sz, 0, 0.8);
    built.rig.root.position.set(sx, spawnY, sz);
    this.threatGroup.add(built.rig.root);
    built.marker.visible = !ui.hideCharacterLabels;
    const threatEntry: ActiveThreatState = {
      kind,
      rig: built.rig,
      marker: built.marker,
      x: sx,
      y: spawnY,
      targetY: spawnY,
      groundTimer: 0,
      z: sz,
      vx: 0,
      vz: 0,
      hp: kind === 'preman' ? 4 : 2,
      maxHp: kind === 'preman' ? 4 : 2,
      life: kind === 'maling' ? 38 : 48,
      stunTimer: 0,
      hitFlash: 0,
      walkTime: 0,
      wanderAngle: Math.random() * Math.PI * 2,
      wanderTimer: 1.5,
    };
    this.activeThreat = threatEntry;

    // Replace procedural troublemaker body with admin-uploaded Preman/Maling GLB if available
    void loadNpcTroublemakerMeta(kind)
      .then((npcMeta) => {
        if (!npcMeta || this.activeThreat !== threatEntry) return;
        attachPresetAvatarToRig(
          built.rig,
          CUSTOM_GLB_PRESET_ID,
          0xffffff,
          () => this.activeThreat === threatEntry,
          {
            isNpc: true,
            customGlbId: npcMeta.id,
            allowNpcOnly: true,
            onStatus: (status) => {
              if (status === 'ready' && this.activeThreat === threatEntry) {
                threatEntry.marker.position.y = Math.max(2.3, built.rig.headHeight + 0.52);
              }
            },
          }
        );
      })
      .catch(() => {
        // Keep procedural troublemaker fallback if custom NPC metadata fails to load
      });

    this.host.onThreatEvent?.({ type: 'spawned', kind });
  }

  public clearActiveThreat() {
    if (!this.activeThreat) return;
    this.activeThreat.rig.disposeExternal?.();
    this.threatGroup.remove(this.activeThreat.rig.root);
    this.activeThreat.marker.material.map?.dispose();
    this.activeThreat.marker.material.dispose();
    this.activeThreat = null;
  }

  public checkThreatHit(range: number, dmg: number, knockdown: boolean) {
    const t = this.activeThreat;
    if (!t) return;
    const p = this.host.getPlayerState();
    const dist = Math.hypot(t.x - p.x, t.z - p.z);
    if (dist > range) return;

    t.hp -= dmg;
    t.hitFlash = 0.25;
    const dx = t.x - p.x;
    const dz = t.z - p.z;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const push = knockdown ? 7.5 : 4.2;
    t.vx = (dx / len) * push;
    t.vz = (dz / len) * push;
    if (knockdown) {
      t.stunTimer = 2.2;
    }
    this.host.triggerBurst(t.x, 1.35, t.z, knockdown ? 0x38bdf8 : 0xef4444, knockdown ? 14 : 10);

    if (t.hp <= 0) {
      const kind = t.kind;
      const reward = kind === 'preman' ? 35000 : 25000;
      this.host.triggerBurst(t.x, 1.2, t.z, 0xf2b705, 18);
      this.clearActiveThreat();
      this.threatSpawnCooldown = this.threatReadiness.hasPoskamling
        ? 68 + Math.random() * 24
        : 48 + Math.random() * 18;
      this.host.onThreatEvent?.({ type: 'defeated', kind, reward, heavy: knockdown });
    } else {
      this.host.onThreatEvent?.({ type: 'hit', kind: t.kind, heavy: knockdown });
    }
  }

  public updateNpcs(dt: number, elapsed: number) {
    const p = this.host.getPlayerState();
    const ui = this.host.getUiState();
    // Update NPC idle animations & markers (cull distant idle updates beyond 68m)
    for (let i = 0; i < this.npcRigs.length; i++) {
      const n = this.npcRigs[i];
      const isChatting = ui.dialogueNpcId === n.id;
      if (!isChatting) {
        const dxN = n.x - p.x;
        const dzN = n.z - p.z;
        if (dxN * dxN + dzN * dzN > 68 * 68) continue;
      }
      n.groundTimer -= dt;
      if (n.groundTimer <= 0) {
        n.groundTimer = 0.25 + (i % 4) * 0.03;
        n.targetY = this.host.sampleWalkableGroundY(n.x, n.z, n.y, 0.4);
      }
      n.y = THREE.MathUtils.damp(n.y, n.targetY, 12, dt);
      n.rig.root.position.y = n.y;
      this.host.assets.animateNpcIdle(
        n.rig,
        n.marker,
        i,
        dt,
        elapsed,
        isChatting,
        p.x,
        p.z,
        n.x,
        n.z,
        n.baseRotY
      );
    }
  }

  public updatePeers(dt: number) {
    // Smoothly interpolate remote multiplayer avatars
    for (const entry of this.peerMeshes.values()) {
      const dist = Math.hypot(entry.targetX - entry.curX, entry.targetZ - entry.curZ);
      if (dist > 18) {
        entry.curX = entry.targetX;
        entry.curZ = entry.targetZ;
      } else {
        entry.curX = THREE.MathUtils.lerp(entry.curX, entry.targetX, Math.min(1, dt * 10));
        entry.curZ = THREE.MathUtils.lerp(entry.curZ, entry.targetZ, Math.min(1, dt * 10));
      }
      entry.groundTimer -= dt;
      if (entry.groundTimer <= 0) {
        entry.groundTimer = 0.18;
        entry.targetY = this.host.sampleWalkableGroundY(entry.curX, entry.curZ, entry.curY, 0.4);
      }
      entry.curY = THREE.MathUtils.damp(entry.curY, entry.targetY, 14, dt);
      // Shortest-angle yaw interpolation
      let dyaw = entry.targetYaw - entry.curYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      entry.curYaw += dyaw * Math.min(1, dt * 10);

      entry.rig.root.position.set(entry.curX, entry.curY, entry.curZ);
      entry.rig.root.rotation.y = entry.curYaw;

      const isMoving = entry.moving || dist > 0.14;
      this.host.assets.animatePeerRig(entry, dt, isMoving);
    }
  }

  public updateThreatAI(dt: number, elapsed: number) {
    const ui = this.host.getUiState();
    const isPlaying = ui.screen === 'playing';
    // Troublemaker (Maling / Preman) dynamic spawn & AI loop — only active once kampung meets readiness standards
    if (!(isPlaying && !ui.modalOpen && !ui.dialogueNpcId && !ui.phoneOpen)) {
      return;
    }

    if (!this.activeThreat) {
      if (this.threatReadiness.canSpawnMaling || this.threatReadiness.canSpawnPreman) {
        this.threatSpawnCooldown -= dt;
        if (this.threatSpawnCooldown <= 0) {
          this.spawnTroublemaker();
        }
      }
      return;
    }

    const p = this.host.getPlayerState();
    const t = this.activeThreat;
    t.life -= dt;
    if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);

    if (t.stunTimer > 0) {
      t.stunTimer = Math.max(0, t.stunTimer - dt);
      t.vx *= 0.88;
      t.vz *= 0.88;
      t.rig.root.rotation.x = THREE.MathUtils.damp(t.rig.root.rotation.x, -Math.PI * 0.44, 12, dt);
      t.rig.root.position.y = THREE.MathUtils.damp(t.rig.root.position.y, t.y + 0.22, 12, dt);
      t.rig.updateExternalAnim?.(dt, false, false);
    } else {
      t.rig.root.rotation.x = THREE.MathUtils.damp(t.rig.root.rotation.x, 0, 10, dt);
      t.rig.root.position.y = THREE.MathUtils.damp(t.rig.root.position.y, t.y, 10, dt);
      const distP = Math.hypot(t.x - p.x, t.z - p.z);
      if (t.kind === 'maling' && distP < 12) {
        // Maling flees erratically when chased
        t.wanderAngle = Math.atan2(t.x - p.x, t.z - p.z) + Math.sin(elapsed * 4) * 0.4;
      } else {
        t.wanderTimer -= dt;
        if (t.wanderTimer <= 0) {
          t.wanderTimer = 1.6 + Math.random() * 1.4;
          if (distP > 22) {
            t.wanderAngle = Math.atan2(p.x - t.x, p.z - t.z);
          } else {
            t.wanderAngle = Math.random() * Math.PI * 2;
          }
        }
      }
      const spd = t.kind === 'maling' ? 3.5 : 2.3;
      t.vx = THREE.MathUtils.lerp(t.vx, Math.sin(t.wanderAngle) * spd, 1 - Math.exp(-5 * dt));
      t.vz = THREE.MathUtils.lerp(t.vz, Math.cos(t.wanderAngle) * spd, 1 - Math.exp(-5 * dt));
      const threatTargetYaw = Math.atan2(t.vx, t.vz);
      let tYawDiff = threatTargetYaw - t.rig.root.rotation.y;
      while (tYawDiff > Math.PI) tYawDiff -= Math.PI * 2;
      while (tYawDiff < -Math.PI) tYawDiff += Math.PI * 2;
      t.rig.root.rotation.y += tYawDiff * (1 - Math.exp(-10 * dt));
      const isMoving = Math.hypot(t.vx, t.vz) > 0.25;
      const isSprinting = t.kind === 'maling' && distP < 12;
      if (t.rig.updateExternalAnim) {
        t.rig.updateExternalAnim(dt, isMoving, isSprinting);
      } else if (t.rig.bodyPivot.visible) {
        if (t.kind === 'preman') {
          // Drunk staggered sway inspired by buat_preman_788ad300.py
          t.walkTime += dt * (isMoving ? 5.6 : 2.1);
          const s = Math.sin(t.walkTime);
          const c = Math.cos(t.walkTime);
          const s2 = Math.sin(t.walkTime * 2);
          t.rig.bodyPivot.rotation.z = s * (isMoving ? 0.16 : 0.09) + s2 * 0.03;
          t.rig.bodyPivot.rotation.x = (isMoving ? 0.11 : 0.07) + Math.abs(s2) * 0.04;
          if (t.rig.headGroup) {
            t.rig.headGroup.rotation.x = 0.12 + s2 * 0.08;
            t.rig.headGroup.rotation.z = -s * 0.14;
            t.rig.headGroup.rotation.y = c * 0.14;
          }
          const sw = s * (isMoving ? 0.52 : 0.05);
          t.rig.leftLeg.rotation.x = sw;
          t.rig.rightLeg.rotation.x = -sw + (isMoving ? 0.08 * s2 : 0);
          t.rig.leftArm.rotation.x = -sw * 0.72 + s * 0.1;
          t.rig.leftArm.rotation.z = -0.22 - Math.abs(s) * 0.12;
          t.rig.rightArm.rotation.x = -0.35 + sw * 0.35;
          t.rig.rightArm.rotation.z = 0.24 + c * 0.08;
          if (t.rig.rightForearm) t.rig.rightForearm.rotation.x = -0.58 - s2 * 0.06;
        } else {
          // Sneaking tiptoe & celingak-celinguk inspired by buat_maling_51938141.py
          t.walkTime += dt * (isMoving ? (isSprinting ? 13 : 8.5) : 2.0);
          const s = Math.sin(t.walkTime);
          const sw = s * (isMoving ? (isSprinting ? 0.68 : 0.48) : 0.04);
          t.rig.bodyPivot.rotation.x = isSprinting ? 0.34 : 0.24;
          t.rig.bodyPivot.rotation.z = s * (isMoving ? 0.05 : 0.01);
          if (t.rig.headGroup) {
            t.rig.headGroup.rotation.x = isSprinting ? -0.14 : -0.06;
            t.rig.headGroup.rotation.y = isSprinting
              ? 0
              : Math.tanh(2.4 * Math.sin(elapsed * 2.1)) * 0.42;
          }
          t.rig.leftLeg.rotation.x = sw;
          t.rig.rightLeg.rotation.x = -sw;
          // Left arm sneaking forward/swinging
          t.rig.leftArm.rotation.x = -0.35 - sw * 0.72;
          t.rig.leftArm.rotation.z = -0.12;
          if (t.rig.leftForearm) t.rig.leftForearm.rotation.x = -0.45;
          // Right arm raised gripping the loot sack neck over right shoulder
          t.rig.rightArm.rotation.x = -1.18 + s * 0.05;
          t.rig.rightArm.rotation.z = 0.14;
          if (t.rig.rightForearm) t.rig.rightForearm.rotation.x = -0.95;
        }
      }
    }

    const tnx = t.x + t.vx * dt;
    const tnz = t.z + t.vz * dt;
    if (!this.host.collidersCheckSlide(tnx, t.z)) t.x = tnx;
    if (!this.host.collidersCheckSlide(t.x, tnz)) t.z = tnz;
    t.groundTimer -= dt;
    if (t.groundTimer <= 0) {
      t.groundTimer = 0.16;
      t.targetY = this.host.sampleWalkableGroundY(t.x, t.z, t.y, 0.4);
    }
    t.y = THREE.MathUtils.damp(t.y, t.targetY, 14, dt);
    t.rig.root.position.set(t.x, t.stunTimer > 0 ? t.rig.root.position.y : t.y, t.z);

    if (t.life <= 0) {
      const kind = t.kind;
      this.clearActiveThreat();
      this.threatSpawnCooldown = ui.isRawan
        ? 24 + Math.random() * 14
        : this.threatReadiness.hasPoskamling
          ? 60 + Math.random() * 22
          : 45 + Math.random() * 20;
      this.host.onThreatEvent?.({ type: 'escaped', kind });
    }
  }

  public updatePlayerMovement(inp: PlayerMovementInput): PlayerMovementResult {
    const { dt, elapsed } = inp;
    let playerX = inp.playerX;
    let playerY = inp.playerY;
    let playerZ = inp.playerZ;
    let playerYaw = inp.playerYaw;
    let knockVx = inp.knockVx;
    let knockVz = inp.knockVz;

    if (this.punchTimer > 0) this.punchTimer = Math.max(0, this.punchTimer - dt);
    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);

    let moving = false;
    let isSprinting = false;
    const rig = this.playerRig;

    if (!inp.isFrozen && rig) {
      if (inp.playerStaggerTimer > 0) {
        const knx = playerX + knockVx * dt;
        const knz = playerZ + knockVz * dt;
        if (!this.host.collidersCheckSlide(knx, playerZ)) playerX = knx;
        if (!this.host.collidersCheckSlide(playerX, knz)) playerZ = knz;
        knockVx *= Math.pow(0.08, dt);
        knockVz *= Math.pow(0.08, dt);
      }

      if (this.slideTimer > 0.14) {
        // Active forward slide dash lunge
        const slideSpeed = 9.5;
        const snx = playerX + this.slideDirX * slideSpeed * dt;
        const snz = playerZ + this.slideDirZ * slideSpeed * dt;
        if (!this.host.collidersCheckSlide(snx, playerZ)) playerX = snx;
        if (!this.host.collidersCheckSlide(playerX, snz)) playerZ = snz;
        // Continuous slide hit check while lunging
        if (this.activeThreat && this.activeThreat.stunTimer <= 0.1) {
          this.checkThreatHit(2.4, 2, true);
        }
      }

      let { ix, iy, mag } = inp.readMovementInput();
      let targetSpeed = 0;
      let turnDiff = 0;
      let moveVec: THREE.Vector3 | null = null;
      if (mag > 0.08 && this.slideTimer <= 0.14) {
        moving = true;
        ix /= Math.max(1, mag);
        iy /= Math.max(1, mag);
        isSprinting = inp.isSprintInputActive();

        // Camera-relative ground direction
        moveVec = inp.computeCameraRelativeMove(ix, iy);

        // Guaranteed escape if player ever starts overlapping a building after map update
        if (this.host.collidersCheckSlide(playerX, playerZ)) {
          const unstuck = inp.findUnstuckPosition(playerX, playerZ, true);
          if (unstuck) {
            playerX = unstuck.x;
            playerZ = unstuck.z;
          }
        }

        const prof = ROLES_BY_ID[this.playerRole];
        const floodSlow = inp.floodActive ? 0.78 : 1;
        targetSpeed =
          prof.costume.moveSpeed *
          (isSprinting ? prof.costume.sprintMultiplier : 1) *
          floodSlow *
          Math.min(1, mag);

        const targetYaw = Math.atan2(moveVec.x, moveVec.z);
        let diff = targetYaw - playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        turnDiff = diff;
        playerYaw += diff * (1 - Math.exp(-12 * dt));
      }

      // Weighted acceleration / deceleration for grounded movement feel
      this.playerMoveSpeedCurrent = THREE.MathUtils.damp(
        this.playerMoveSpeedCurrent,
        targetSpeed,
        moving ? 14 : 12,
        dt
      );
      if (this.playerMoveSpeedCurrent > 0.04 && this.slideTimer <= 0.14) {
        const moveDirX = moving && moveVec ? moveVec.x : Math.sin(playerYaw);
        const moveDirZ = moving && moveVec ? moveVec.z : Math.cos(playerYaw);
        const nx = playerX + moveDirX * this.playerMoveSpeedCurrent * dt;
        const nz = playerZ + moveDirZ * this.playerMoveSpeedCurrent * dt;
        const canX = !this.host.collidersCheckSlide(nx, playerZ);
        const canZ = !this.host.collidersCheckSlide(playerX, nz);
        if (canX) playerX = nx;
        if (canZ) playerZ = nz;
        if (!canX && !canZ && !this.host.collidersCheckSlide(nx, nz)) {
          playerX = nx;
          playerZ = nz;
        }
      }
      // Subtle body bank into turns
      const desiredBank = moving
        ? THREE.MathUtils.clamp(-turnDiff * (isSprinting ? 0.22 : 0.14), -0.14, 0.14)
        : 0;
      this.playerTurnBank = THREE.MathUtils.damp(this.playerTurnBank, desiredBank, 10, dt);
    } else {
      this.playerMoveSpeedCurrent = 0;
      this.playerTurnBank = THREE.MathUtils.damp(this.playerTurnBank, 0, 10, dt);
    }

    if (rig) {
      const targetGroundY = this.host.sampleWalkableGroundY(playerX, playerZ, playerY, 0.4);
      playerY = THREE.MathUtils.damp(playerY, targetGroundY, 16, dt);
      rig.root.position.set(playerX, playerY, playerZ);
      rig.root.rotation.y = playerYaw;

      const animRes = this.host.assets.animatePlayerRig(rig, dt, elapsed, {
        moving,
        isSprinting,
        isPlaying: inp.isPlaying,
        isRainNow: inp.isRainNow,
        cachedSurface: inp.cachedSurface,
        walkTime: this.walkTime,
        lastWalkStepIdx: this.lastWalkStepIdx,
        slideTimer: this.slideTimer,
        punchTimer: this.punchTimer,
        playerStaggerTimer: inp.playerStaggerTimer,
        playerTurnBank: this.playerTurnBank,
        phoneOpen: inp.phoneOpen,
        phoneAlertPulse: inp.phoneAlertPulse,
      });
      this.walkTime = animRes.walkTime;
      this.lastWalkStepIdx = animRes.lastWalkStepIdx;
    }

    return {
      playerX,
      playerY,
      playerZ,
      playerYaw,
      knockVx,
      knockVz,
      moving,
      isSprinting,
    };
  }

  public dispose() {
    this.playerRig?.disposeExternal?.();
    for (const entry of this.peerMeshes.values()) {
      entry.rig.disposeExternal?.();
      entry.label.material.map?.dispose();
      entry.label.material.dispose();
    }
    this.peerMeshes.clear();
  }
}

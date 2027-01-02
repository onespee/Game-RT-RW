import * as THREE from 'three';
import type { BuildingOverride, MapDataset } from './types';

export interface BoxCollider {
  kind: 'box';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  allowRoadPass?: boolean;
}

export interface PolyCollider {
  kind: 'poly';
  points: Array<{ x: number; z: number }>;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  allowRoadPass?: boolean;
}

export type WorldCollider = BoxCollider | PolyCollider;

export interface WalkableRoadSeg {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  width: number;
  halfWidthSq: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WalkableSurface {
  mesh: THREE.Object3D;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export type CinematicShotId =
  | 'drone_orbit'
  | 'drone_flyover'
  | 'pan_horizontal'
  | 'hero_push_in'
  | 'pull_back_reveal'
  | 'follow_side';

export interface CinematicShotConfig {
  active: boolean;
  shot: CinematicShotId;
  paused: boolean;
  speed: number;
  distance: number;
  heightOffset: number;
  lockAnchor: boolean;
  yawOffset?: number;
  snap?: boolean;
  resetTime?: boolean;
}

export interface CinematicState {
  active: boolean;
  shot: CinematicShotId;
  paused: boolean;
  speed: number;
  distance: number;
  heightOffset: number;
  lockAnchor: boolean;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  baseYaw: number;
  yawOffset: number;
  snapPending: boolean;
  time: number;
}

export interface TransformPreviewCameraTarget {
  curX: number;
  curZ: number;
  focusDist: number;
  outlineMat: THREE.LineBasicMaterial;
  fillMat: THREE.MeshBasicMaterial;
}

export interface AdTransformPreviewCameraTarget {
  slot: { x: number; z: number; y?: number };
  focusDist: number;
  ringMat: THREE.LineBasicMaterial | THREE.MeshBasicMaterial;
}

export interface CameraChoreographyContext {
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  screen: string;
  charPreview: boolean;
  dialogueNpcId: string | null;
  dialogueNpcPos: { x: number; z: number } | null;
  moving: boolean;
  isSprinting: boolean;
  containerWidth: number;
  containerHeight: number;
}

export function pointToSegmentDistSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const qx = ax + t * dx;
  const qz = az + t * dz;
  return (px - qx) * (px - qx) + (pz - qz) * (pz - qz);
}

export function pointInPolygon(px: number, pz: number, poly: Array<{ x: number; z: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function computeCameraFov(w: number, h: number): number {
  const aspect = w / Math.max(1, h);
  if (aspect >= 1) return 50;
  return THREE.MathUtils.clamp(52 + (1 - aspect) * 12, 52, 60);
}

export interface ControlsCameraCollisionHost {
  camera: THREE.PerspectiveCamera;
  domElement: HTMLCanvasElement;
  worldGroup: THREE.Group;
  getMap: () => MapDataset;
  getScreenState: () => { screen: string; charPreview: boolean };
  getPlayerTransform: () => { x: number; y: number; z: number };
  getTransformPreview: () => TransformPreviewCameraTarget | null;
  getAdTransformPreview: () => AdTransformPreviewCameraTarget | null;
}

/**
 * Manages player keyboard/touch input state, third-person/orbit/preview/cinematic
 * camera choreography and FOV, world colliders, and walkable ground sampling.
 */
export class ControlsCameraCollisionController {
  private host: ControlsCameraCollisionHost;

  // Inputs
  public joyX = 0;
  public joyY = 0;
  public readonly keys = new Set<string>();
  public sprintHeld = false;

  // Camera state
  public baseFov = 54;
  public currentFovOffset = 0;
  public camYaw = 0;
  public camYawTarget = 0;
  public camPitch = 0.42;
  public camPitchTarget = 0.42;
  public camPitchOffset = 0;
  public camDist = 9.8;
  public camDistTarget = 9.8;
  public camMode: 'normal' | 'alley' = 'normal';
  private titleOrbit = 0;
  private charPreviewYaw = 0.2;
  private charPreviewYawTarget = 0.2;
  private charPreviewPitch = 0.08;
  private charPreviewPitchTarget = 0.08;
  private charPreviewDist = 3.85;
  private charPreviewDistTarget = 3.85;
  private charPreviewIdleTimer = 0;
  private prevCharPreview = false;
  public readonly cinematic: CinematicState = {
    active: false,
    shot: 'drone_orbit',
    paused: false,
    speed: 1,
    distance: 1,
    heightOffset: 0,
    lockAnchor: false,
    anchorX: 0,
    anchorY: 0,
    anchorZ: 0,
    baseYaw: 0,
    yawOffset: 0,
    snapPending: false,
    time: 0,
  };

  // Collision & walkable ground state
  public colliders: WorldCollider[] = [];
  public walkableRoadSegs: WalkableRoadSeg[] = [];
  public walkableMeshes: THREE.Object3D[] = [];
  public walkableSurfaces: WalkableSurface[] = [];
  private groundCandidates: THREE.Object3D[] = [];
  private groundRaycaster = new THREE.Raycaster();
  private groundPickRaycaster = new THREE.Raycaster();
  private groundPickNdc = new THREE.Vector2();
  private transformGroundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // Pre-allocated math helpers (zero GC inside animation loop)
  public readonly vFwd = new THREE.Vector3();
  public readonly vRight = new THREE.Vector3();
  public readonly vMove = new THREE.Vector3();
  public readonly vCamTarget = new THREE.Vector3();
  public readonly vCamDesired = new THREE.Vector3();
  private readonly groundRayOrigin = new THREE.Vector3();
  private readonly groundRayDir = new THREE.Vector3(0, -1, 0);
  private readonly groundBoxTmp = new THREE.Box3();
  private readonly groundNormalTmp = new THREE.Vector3();
  private readonly groundMatTmp = new THREE.Matrix4();
  private readonly groundInstMatTmp = new THREE.Matrix4();

  constructor(host: ControlsCameraCollisionHost, initialBaseFov: number) {
    this.host = host;
    this.baseFov = initialBaseFov;
  }

  public attachWindowListeners() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
  }

  public detachWindowListeners() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return;
    }
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      e.preventDefault();
    }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      this.keys.add(k);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private handleWindowBlur = () => {
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;
    this.sprintHeld = false;
  };

  public setJoystick(x: number, y: number) {
    this.joyX = x;
    this.joyY = y;
  }

  public setSprint(active: boolean) {
    this.sprintHeld = active;
  }

  public resetInputs() {
    this.joyX = 0;
    this.joyY = 0;
    this.sprintHeld = false;
  }

  public syncCharPreviewState(charPreview: boolean) {
    const enteringCharPreview = charPreview && !this.prevCharPreview;
    this.prevCharPreview = charPreview;
    if (enteringCharPreview) {
      this.charPreviewYaw = 0.2;
      this.charPreviewYawTarget = 0.2;
      this.charPreviewPitch = 0.08;
      this.charPreviewPitchTarget = 0.08;
      this.charPreviewDist = 3.85;
      this.charPreviewDistTarget = 3.85;
      this.charPreviewIdleTimer = 1.6;
    }
  }

  public updateFovOnResize(w: number, h: number) {
    this.host.camera.aspect = w / h;
    this.baseFov = computeCameraFov(w, h);
    this.host.camera.fov = this.baseFov + this.currentFovOffset;
    this.host.camera.updateProjectionMatrix();
  }

  public rotateCamera(deltaYaw: number, deltaPitch: number) {
    const { screen, charPreview } = this.host.getScreenState();
    if (screen === 'title' && charPreview) {
      this.charPreviewYawTarget -= deltaYaw * 0.011;
      this.charPreviewPitchTarget = THREE.MathUtils.clamp(
        this.charPreviewPitchTarget + deltaPitch * 0.0045,
        -0.18,
        0.52
      );
      this.charPreviewIdleTimer = 4.5;
      return;
    }
    if (this.cinematic.active) {
      this.cinematic.baseYaw -= deltaYaw * 0.0085;
      this.cinematic.heightOffset = THREE.MathUtils.clamp(
        this.cinematic.heightOffset + deltaPitch * 0.04,
        -1.5,
        45
      );
      return;
    }
    // Smoothly damped camera orbit target for responsive, silky-smooth rotation
    this.camYawTarget -= deltaYaw * 0.0115;
    this.camPitchTarget = THREE.MathUtils.clamp(
      this.camPitchTarget + deltaPitch * 0.0055,
      0.2,
      1.08
    );
  }

  public zoomCamera(deltaDist: number) {
    const { screen, charPreview } = this.host.getScreenState();
    if (screen === 'title' && charPreview) {
      this.charPreviewDistTarget = THREE.MathUtils.clamp(
        this.charPreviewDistTarget + deltaDist * 0.45,
        1.85,
        6.0
      );
      return;
    }
    if (this.cinematic.active) {
      this.cinematic.distance = THREE.MathUtils.clamp(
        this.cinematic.distance + deltaDist * 0.08,
        0.5,
        3.5
      );
      return;
    }
    const transformPreview = this.host.getTransformPreview();
    const adTransformPreview = this.host.getAdTransformPreview();
    const activeFocus = transformPreview?.focusDist ?? adTransformPreview?.focusDist;
    const maxDist = activeFocus ? Math.max(38, activeFocus * 2.4) : 26.0;
    const minDist = activeFocus ? 5.5 : 4.8;
    this.camDistTarget = THREE.MathUtils.clamp(this.camDistTarget + deltaDist, minDist, maxDist);
    if (transformPreview) {
      transformPreview.focusDist = this.camDistTarget;
    } else if (adTransformPreview) {
      adTransformPreview.focusDist = this.camDistTarget;
    }
  }

  public setCameraMode(mode: 'normal' | 'alley') {
    this.camMode = mode;
    if (mode === 'alley') {
      this.camPitchTarget = 0.96;
      this.camDistTarget = Math.max(this.camDistTarget, 12.8);
    } else {
      this.camPitchTarget = 0.42;
      this.camDistTarget = 9.8;
    }
  }

  public getCameraMode(): 'normal' | 'alley' {
    return this.camMode;
  }

  public setCinematicMode(next: Partial<CinematicShotConfig> & { active: boolean }) {
    const wasActive = this.cinematic.active;
    const prevShot = this.cinematic.shot;
    const prevLock = this.cinematic.lockAnchor;
    const p = this.host.getPlayerTransform();

    this.cinematic.active = next.active;
    if (next.shot) this.cinematic.shot = next.shot;
    if (typeof next.paused === 'boolean') this.cinematic.paused = next.paused;
    if (typeof next.speed === 'number' && Number.isFinite(next.speed)) {
      this.cinematic.speed = THREE.MathUtils.clamp(next.speed, 0.25, 2.5);
    }
    if (typeof next.distance === 'number' && Number.isFinite(next.distance)) {
      this.cinematic.distance = THREE.MathUtils.clamp(next.distance, 0.5, 3.5);
    }
    if (typeof next.heightOffset === 'number' && Number.isFinite(next.heightOffset)) {
      this.cinematic.heightOffset = THREE.MathUtils.clamp(next.heightOffset, -1.5, 45);
    }
    if (typeof next.lockAnchor === 'boolean') {
      this.cinematic.lockAnchor = next.lockAnchor;
    }
    if (typeof next.yawOffset === 'number' && Number.isFinite(next.yawOffset)) {
      this.cinematic.yawOffset = next.yawOffset;
    }

    if (next.active && !wasActive) {
      this.cinematic.baseYaw = this.camYaw;
      if (typeof next.yawOffset !== 'number') this.cinematic.yawOffset = 0;
      this.cinematic.anchorX = p.x;
      this.cinematic.anchorY = p.y;
      this.cinematic.anchorZ = p.z;
      this.cinematic.time = 0;
    } else if (next.active && (next.resetTime || (next.shot && next.shot !== prevShot))) {
      this.cinematic.time = 0;
    }

    if (next.active && next.snap) {
      this.cinematic.snapPending = true;
    }
    if (!next.active) {
      this.cinematic.yawOffset = 0;
      this.cinematic.snapPending = false;
    }

    if (next.active && next.lockAnchor && !prevLock) {
      this.cinematic.anchorX = p.x;
      this.cinematic.anchorY = p.y;
      this.cinematic.anchorZ = p.z;
    }
  }

  public restartCinematicShot() {
    this.cinematic.time = 0;
    if (!this.cinematic.lockAnchor) {
      this.cinematic.baseYaw = this.camYaw;
    }
  }

  public lockCinematicAnchorToPlayer() {
    const p = this.host.getPlayerTransform();
    this.cinematic.anchorX = p.x;
    this.cinematic.anchorY = p.y;
    this.cinematic.anchorZ = p.z;
    this.cinematic.baseYaw = this.camYaw;
  }

  public screenPointToGround(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.host.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.groundPickNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.groundPickNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.groundPickRaycaster.near = 0;
    this.groundPickRaycaster.far = Infinity;
    this.groundPickRaycaster.setFromCamera(this.groundPickNdc, this.host.camera);
    const hit = new THREE.Vector3();
    if (!this.groundPickRaycaster.ray.intersectPlane(this.transformGroundPlane, hit)) return null;
    if (!Number.isFinite(hit.x) || !Number.isFinite(hit.z)) return null;
    return { x: hit.x, z: hit.z };
  }

  public getCameraPlanarBasis(): { fwdX: number; fwdZ: number; rightX: number; rightZ: number } {
    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);
    return { fwdX, fwdZ, rightX, rightZ };
  }

  public resetCameraYaw() {
    this.camYaw = 0;
    this.camYawTarget = 0;
  }

  public readMovementInput(): { ix: number; iy: number; mag: number } {
    let ix = this.joyX;
    let iy = this.joyY;
    if (this.keys.has('w') || this.keys.has('arrowup')) iy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) iy += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1;
    return { ix, iy, mag: Math.hypot(ix, iy) };
  }

  public computeCameraRelativeMove(ix: number, iy: number): THREE.Vector3 {
    this.vFwd.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    this.vRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    return this.vMove.set(0, 0, 0).addScaledVector(this.vFwd, -iy).addScaledVector(this.vRight, ix).normalize();
  }

  public isSprintInputActive(): boolean {
    return this.sprintHeld || this.keys.has('shift');
  }

  public updateCameraChoreography(dt: number, elapsed: number, ctx: CameraChoreographyContext) {
    const camera = this.host.camera;
    const transformPreview = this.host.getTransformPreview();
    const adTransformPreview = this.host.getAdTransformPreview();

    // Smoothly damp camera orbit yaw/pitch/zoom targets for buttery motion
    this.camYaw = THREE.MathUtils.damp(this.camYaw, this.camYawTarget, 18, dt);
    this.camPitch = THREE.MathUtils.damp(this.camPitch, this.camPitchTarget, 16, dt);

    // Camera choreography
    if (ctx.screen === 'title' && ctx.charPreview) {
      if (this.charPreviewIdleTimer > 0) {
        this.charPreviewIdleTimer -= dt;
      } else {
        this.charPreviewYawTarget += dt * 0.1;
      }
      this.charPreviewYaw = THREE.MathUtils.damp(this.charPreviewYaw, this.charPreviewYawTarget, 14, dt);
      this.charPreviewPitch = THREE.MathUtils.damp(this.charPreviewPitch, this.charPreviewPitchTarget, 14, dt);
      this.charPreviewDist = THREE.MathUtils.damp(this.charPreviewDist, this.charPreviewDistTarget, 12, dt);
      const angle = ctx.playerYaw + this.charPreviewYaw;
      const dist = this.charPreviewDist;
      const horiz = Math.cos(this.charPreviewPitch) * dist;
      const cw = ctx.containerWidth || 390;
      const ch = ctx.containerHeight || 720;
      const isWideCharDock = cw / Math.max(1, ch) >= 1.25 && cw >= 640;
      const lookY = isWideCharDock
        ? THREE.MathUtils.lerp(1.06, 0.92, THREE.MathUtils.clamp((dist - 1.9) / 3.0, 0, 1))
        : THREE.MathUtils.lerp(1.08, 0.56, THREE.MathUtils.clamp((dist - 1.9) / 2.0, 0, 1));
      const camY = Math.max(
        0.72,
        THREE.MathUtils.lerp(1.42, 1.38, THREE.MathUtils.clamp((dist - 1.9) / 2.0, 0, 1)) +
          Math.sin(this.charPreviewPitch) * dist
      );
      const rightOffset = isWideCharDock ? Math.min(0.85, dist * 0.18) : 0;
      const rightX = Math.cos(angle);
      const rightZ = -Math.sin(angle);
      this.vCamDesired.set(
        ctx.playerX + Math.sin(angle) * horiz + rightX * rightOffset,
        camY,
        ctx.playerZ + Math.cos(angle) * horiz + rightZ * rightOffset
      );
      this.vCamTarget.set(
        ctx.playerX + rightX * rightOffset,
        lookY,
        ctx.playerZ + rightZ * rightOffset
      );
      camera.position.lerp(this.vCamDesired, Math.min(1, dt * 10));
      camera.lookAt(this.vCamTarget);
    } else if (ctx.screen === 'title') {
      this.titleOrbit += dt * 0.12;
      const dist = 4.6;
      this.vCamDesired.set(
        ctx.playerX + Math.sin(this.titleOrbit) * dist,
        1.95,
        ctx.playerZ + Math.cos(this.titleOrbit) * dist
      );
      this.vCamTarget.set(ctx.playerX, 0.45, ctx.playerZ);
      camera.position.lerp(this.vCamDesired, Math.min(1, dt * 4));
      camera.lookAt(this.vCamTarget);
    } else if (ctx.dialogueNpcId) {
      if (ctx.dialogueNpcPos) {
        const midX = (ctx.playerX + ctx.dialogueNpcPos.x) / 2;
        const midZ = (ctx.playerZ + ctx.dialogueNpcPos.z) / 2;
        const ang = Math.atan2(ctx.dialogueNpcPos.x - ctx.playerX, ctx.dialogueNpcPos.z - ctx.playerZ) + 0.85;
        this.vCamDesired.set(midX + Math.sin(ang) * 4.8, 2.55, midZ + Math.cos(ang) * 4.8);
        this.vCamTarget.set(midX, 1.35, midZ);
        camera.position.lerp(this.vCamDesired, Math.min(1, dt * 6));
        camera.lookAt(this.vCamTarget);
      }
    } else if (transformPreview) {
      const tp = transformPreview;
      this.camDist = THREE.MathUtils.damp(this.camDist, tp.focusDist, 10, dt);
      const effectivePitch = THREE.MathUtils.clamp(this.camPitch, 0.3, 1.22);
      const horiz = Math.cos(effectivePitch) * this.camDist;
      const vert = Math.sin(effectivePitch) * this.camDist + 1.8;
      this.vCamDesired.set(
        tp.curX + Math.sin(this.camYaw) * horiz,
        vert,
        tp.curZ + Math.cos(this.camYaw) * horiz
      );
      this.vCamTarget.set(tp.curX, 1.0, tp.curZ);
      camera.position.lerp(this.vCamDesired, 1 - Math.exp(-10 * dt));
      camera.lookAt(this.vCamTarget);
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.5);
      tp.outlineMat.opacity = 0.72 + pulse * 0.28;
      tp.fillMat.opacity = 0.09 + pulse * 0.09;
    } else if (adTransformPreview) {
      const ap = adTransformPreview;
      this.camDist = THREE.MathUtils.damp(this.camDist, ap.focusDist, 10, dt);
      const effectivePitch = THREE.MathUtils.clamp(this.camPitch, 0.22, 1.15);
      const horiz = Math.cos(effectivePitch) * this.camDist;
      const vert = Math.sin(effectivePitch) * this.camDist + Math.max(1.2, (ap.slot.y ?? 3.6) * 0.45);
      this.vCamDesired.set(
        ap.slot.x + Math.sin(this.camYaw) * horiz,
        vert,
        ap.slot.z + Math.cos(this.camYaw) * horiz
      );
      this.vCamTarget.set(ap.slot.x, Math.max(1.4, ap.slot.y ?? 3.2), ap.slot.z);
      camera.position.lerp(this.vCamDesired, 1 - Math.exp(-10 * dt));
      camera.lookAt(this.vCamTarget);
      ap.ringMat.opacity = 0.7 + 0.25 * Math.sin(elapsed * 4.2);
    } else if (this.cinematic.active) {
      const c = this.cinematic;
      if (!c.paused) {
        c.time += dt * c.speed;
      }
      const t = c.time;
      const distMult = c.distance;
      const altOff = c.heightOffset;
      const fx = c.lockAnchor ? c.anchorX : ctx.playerX;
      const fy = c.lockAnchor ? c.anchorY : ctx.playerY;
      const fz = c.lockAnchor ? c.anchorZ : ctx.playerZ;
      const baseYaw = c.baseYaw + c.yawOffset;
      const fwdX = -Math.sin(baseYaw);
      const fwdZ = -Math.cos(baseYaw);
      const rightX = Math.cos(baseYaw);
      const rightZ = -Math.sin(baseYaw);

      let camX = fx;
      let camY = fy + 6;
      let camZ = fz + 12;
      let lookX = fx;
      let lookY = fy + 1.5;
      let lookZ = fz;
      let lerpSpeed = 6.5;

      if (c.shot === 'drone_orbit') {
        const ang = baseYaw + t * 0.42;
        const r = 18 * distMult;
        camX = fx + Math.sin(ang) * r;
        camZ = fz + Math.cos(ang) * r;
        camY = Math.max(2.0, fy + 8.5 + altOff + Math.sin(t * 0.55) * 1.4);
        lookY = fy + 1.8 + Math.max(0, altOff * 0.12);
        lerpSpeed = 8.0;
      } else if (c.shot === 'drone_flyover') {
        // Smooth 14-second sweeping flyover from high far front across the subject
        const cycle = (t / 14) % 1;
        const e = cycle < 0.5 ? 2 * cycle * cycle : 1 - Math.pow(-2 * cycle + 2, 2) / 2;
        const along = THREE.MathUtils.lerp(48, -32, e) * distMult;
        const side = Math.sin(e * Math.PI) * 10 * distMult;
        camX = fx - fwdX * along + rightX * side;
        camZ = fz - fwdZ * along + rightZ * side;
        camY = Math.max(2.4, fy + THREE.MathUtils.lerp(24, 5.2, e) + altOff);
        lookX = fx + fwdX * THREE.MathUtils.lerp(0, 6, e);
        lookZ = fz + fwdZ * THREE.MathUtils.lerp(0, 6, e);
        lookY = fy + THREE.MathUtils.lerp(2.2, 1.4, e);
        lerpSpeed = 6.0;
      } else if (c.shot === 'pan_horizontal') {
        // Gimbal slider horizontal pan sweeping smoothly left <-> right
        const sweep = Math.sin(t * 0.45);
        const side = sweep * 22 * distMult;
        const back = 18 * distMult;
        camX = fx - fwdX * back + rightX * side;
        camZ = fz - fwdZ * back + rightZ * side;
        camY = Math.max(1.4, fy + 4.4 + altOff);
        lookX = fx + rightX * (sweep * 2.2);
        lookZ = fz + rightZ * (sweep * 2.2);
        lookY = fy + 2.0 + Math.max(0, altOff * 0.1);
        lerpSpeed = 7.5;
      } else if (c.shot === 'hero_push_in') {
        // Dramatic low-angle push-in toward subject (auto-resets every 10s)
        const u = Math.min(1, (t % 10) / 8.8);
        const e = 1 - Math.pow(1 - u, 3);
        const back = THREE.MathUtils.lerp(18, 4.2, e) * distMult;
        camX = fx - fwdX * back + rightX * Math.sin(e * Math.PI) * 1.4;
        camZ = fz - fwdZ * back + rightZ * Math.sin(e * Math.PI) * 1.4;
        camY = Math.max(0.85, fy + THREE.MathUtils.lerp(2.4, 1.45, e) + altOff);
        lookY = fy + THREE.MathUtils.lerp(1.4, 1.85, e);
        lerpSpeed = 7.5;
      } else if (c.shot === 'pull_back_reveal') {
        // Reveal shot pulling backward & upward from close-up to skyline (12s loop)
        const u = Math.min(1, (t % 12) / 10.5);
        const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        const back = THREE.MathUtils.lerp(3.8, 44, e) * distMult;
        camX = fx - fwdX * back + rightX * Math.sin(e * Math.PI) * 4.5;
        camZ = fz - fwdZ * back + rightZ * Math.sin(e * Math.PI) * 4.5;
        camY = Math.max(1.2, fy + THREE.MathUtils.lerp(1.9, 22, e) + altOff);
        lookY = fy + THREE.MathUtils.lerp(1.5, 2.6, e);
        lerpSpeed = 6.5;
      } else {
        // Side tracking shot gliding beside the character/action
        const sideDist = 9.5 * distMult;
        const lead = 2.6 * distMult;
        camX = fx + rightX * sideDist + fwdX * lead;
        camZ = fz + rightZ * sideDist + fwdZ * lead;
        camY = Math.max(1.3, fy + 2.8 + altOff + Math.sin(t * 0.65) * 0.25);
        lookX = fx + fwdX * 1.6;
        lookZ = fz + fwdZ * 1.6;
        lookY = fy + 1.45;
        lerpSpeed = 7.0;
      }

      this.vCamDesired.set(camX, camY, camZ);
      this.vCamTarget.set(lookX, lookY, lookZ);
      if (c.snapPending) {
        camera.position.copy(this.vCamDesired);
        c.snapPending = false;
      } else {
        camera.position.lerp(this.vCamDesired, 1 - Math.exp(-lerpSpeed * dt));
      }
      camera.lookAt(this.vCamTarget);
    } else {
      // Smoothly damped zoom distance + zero-lag orbit + gentle pitch lift when a wall blocks behind player
      this.camDist = THREE.MathUtils.damp(this.camDist, this.camDistTarget, 12, dt);
      const effectivePitch = THREE.MathUtils.clamp(this.camPitch + this.camPitchOffset, 0.22, 1.14);
      const horiz = Math.cos(effectivePitch) * this.camDist;
      const vert = Math.sin(effectivePitch) * this.camDist + 1.4;
      this.vCamDesired.set(
        ctx.playerX + Math.sin(this.camYaw) * horiz,
        vert + ctx.playerY,
        ctx.playerZ + Math.cos(this.camYaw) * horiz
      );
      this.vCamTarget.set(ctx.playerX, 1.35 + ctx.playerY, ctx.playerZ);
      camera.position.lerp(this.vCamDesired, 1 - Math.exp(-22 * dt));
      camera.lookAt(this.vCamTarget);
    }

    // Subtle dynamic FOV kick while sprinting (or smooth telephoto/wide film FOV in cinematic mode)
    const desiredFovOffset = this.cinematic.active
      ? this.cinematic.shot === 'drone_flyover' || this.cinematic.shot === 'pull_back_reveal'
        ? 4.0
        : this.cinematic.shot === 'hero_push_in' || this.cinematic.shot === 'pan_horizontal'
          ? -5.5
          : -1.5
      : ctx.screen === 'playing' && !ctx.dialogueNpcId && ctx.moving && ctx.isSprinting
        ? 3.2
        : 0;
    const nextFovOffset = THREE.MathUtils.damp(this.currentFovOffset, desiredFovOffset, 6.5, dt);
    if (Math.abs(nextFovOffset - this.currentFovOffset) > 0.02) {
      this.currentFovOffset = nextFovOffset;
      camera.fov = this.baseFov + this.currentFovOffset;
      camera.updateProjectionMatrix();
    }
  }

  public updatePitchOffset(dt: number, isBlocked: boolean) {
    const desiredLift = isBlocked && this.camMode === 'normal' ? 0.26 : 0;
    this.camPitchOffset = THREE.MathUtils.damp(this.camPitchOffset, desiredLift, 5, dt);
  }

  public resetForWorldRebuild(roads: MapDataset['roads'], overrides: Record<string, BuildingOverride>) {
    this.colliders = [];
    this.walkableRoadSegs = [];
    for (const rd of roads) {
      if (rd.kind === 'saluran_air' || rd.kind === 'sungai' || rd.points.length < 2) continue;
      const rdId = rd.id.startsWith('road_') ? rd.id : `road_${rd.id}`;
      if (overrides[rdId]?.demolished) continue;
      const width = rd.width || 4.0;
      const hw = Math.max(3.5, width * 0.5 + 3.5);
      const hwSq = hw * hw;
      for (let i = 0; i < rd.points.length - 1; i++) {
        const a = rd.points[i];
        const b = rd.points[i + 1];
        this.walkableRoadSegs.push({
          ax: a.x,
          az: a.z,
          bx: b.x,
          bz: b.z,
          width,
          halfWidthSq: hwSq,
          minX: Math.min(a.x, b.x) - hw,
          maxX: Math.max(a.x, b.x) + hw,
          minZ: Math.min(a.z, b.z) - hw,
          maxZ: Math.max(a.z, b.z) + hw,
        });
      }
    }
    this.walkableMeshes = [];
    this.walkableSurfaces = [];
  }

  public rebuildWalkableIndex() {
    this.host.worldGroup.updateMatrixWorld(true);
    this.walkableSurfaces = [];
    for (let i = 0; i < this.walkableMeshes.length; i++) {
      const mesh = this.walkableMeshes[i];
      this.groundBoxTmp.setFromObject(mesh);
      if (!Number.isFinite(this.groundBoxTmp.min.x) || !Number.isFinite(this.groundBoxTmp.max.x)) continue;
      this.walkableSurfaces.push({
        mesh,
        minX: this.groundBoxTmp.min.x - 0.12,
        maxX: this.groundBoxTmp.max.x + 0.12,
        minZ: this.groundBoxTmp.min.z - 0.12,
        maxZ: this.groundBoxTmp.max.z + 0.12,
        maxY: this.groundBoxTmp.max.y,
      });
    }
  }

  public registerCampusWalkableMeshes(root: THREE.Object3D, baseY: number) {
    root.updateMatrixWorld(true);
    let added = false;
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || child instanceof THREE.Sprite) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      if (mats.length > 0 && mats.every((m) => m && m.transparent && m.opacity < 0.85)) return;
      this.groundBoxTmp.setFromObject(child);
      if (!Number.isFinite(this.groundBoxTmp.min.y) || !Number.isFinite(this.groundBoxTmp.max.y)) return;
      const relMinY = this.groundBoxTmp.min.y - baseY;
      const relMaxY = this.groundBoxTmp.max.y - baseY;
      const spanXZ = Math.max(
        this.groundBoxTmp.max.x - this.groundBoxTmp.min.x,
        this.groundBoxTmp.max.z - this.groundBoxTmp.min.z
      );
      // Include low slabs/plazas/steps and wide ground meshes combined with walls
      if (relMinY <= 1.8 && (relMaxY <= 2.8 || (spanXZ >= 10 && relMinY <= 0.9))) {
        child.userData.__campusFloor = true;
        if (!this.walkableMeshes.includes(child)) {
          this.walkableMeshes.push(child);
          added = true;
        }
      }
    });
    if (added) {
      this.rebuildWalkableIndex();
    }
  }

  public sampleWalkableGroundY(
    x: number,
    z: number,
    currentY: number,
    maxStepUp = 0.4
  ): number {
    const surfaces = this.walkableSurfaces;
    if (surfaces.length === 0) return 0;

    const candidates = this.groundCandidates;
    candidates.length = 0;
    const maxAllowedY = currentY + maxStepUp;
    const maxCampusAllowedY = Math.max(maxAllowedY, Math.min(2.2, currentY + 1.5));
    for (let i = 0; i < surfaces.length; i++) {
      const s = surfaces[i];
      if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
        candidates.push(s.mesh);
      }
    }
    if (candidates.length === 0) return 0;

    this.groundRayOrigin.set(x, Math.max(currentY, 0) + 2.5, z);
    this.groundRaycaster.set(this.groundRayOrigin, this.groundRayDir);
    this.groundRaycaster.near = 0.05;
    this.groundRaycaster.far = Math.max(6.5, this.groundRayOrigin.y + 2.0);
    const hits = this.groundRaycaster.intersectObjects(candidates, false);
    this.groundRaycaster.near = 0;
    this.groundRaycaster.far = Infinity;

    let bestY = -Infinity;
    for (let i = 0; i < hits.length; i++) {
      const hit = hits[i];
      const py = hit.point.y;
      const isCampusFloor = Boolean(hit.object.userData?.__campusFloor);
      const limitY = isCampusFloor ? maxCampusAllowedY : maxAllowedY;
      if (py > limitY || py <= bestY) continue;
      if (isCampusFloor && hit.face) {
        this.groundNormalTmp.copy(hit.face.normal);
        if (hit.object instanceof THREE.InstancedMesh && hit.instanceId !== undefined) {
          hit.object.getMatrixAt(hit.instanceId, this.groundInstMatTmp);
          this.groundMatTmp.multiplyMatrices(hit.object.matrixWorld, this.groundInstMatTmp);
          this.groundNormalTmp.transformDirection(this.groundMatTmp);
        } else {
          this.groundNormalTmp.transformDirection(hit.object.matrixWorld);
        }
        // Only treat horizontal floors, courtyards, plazas, and stairs/ramps as walkable ground
        if (Math.abs(this.groundNormalTmp.y) < 0.65) continue;
      }
      bestY = py;
    }
    return bestY > -Infinity ? bestY : 0;
  }

  public findUnstuckPosition(
    playerX: number,
    playerZ: number,
    preferRoad: boolean
  ): { x: number; z: number } | null {
    if (!this.collidersCheckSlide(playerX, playerZ)) return null;

    const map = this.host.getMap();

    // 1. Try snapping cleanly onto the closest free spot along a real OSM street/gang
    if (preferRoad && map.roads.length > 0) {
      let best: { dist: number; x: number; z: number } | null = null;
      for (const road of map.roads) {
        for (let i = 0; i < road.points.length - 1; i++) {
          const a = road.points[i];
          const b = road.points[i + 1];
          for (let s = 0; s <= 4; s++) {
            const t = s / 4;
            const px = a.x + (b.x - a.x) * t;
            const pz = a.z + (b.z - a.z) * t;
            if (!this.collidersCheckSlide(px, pz)) {
              const d = Math.hypot(px - playerX, pz - playerZ);
              if (!best || d < best.dist) best = { dist: d, x: px, z: pz };
            }
          }
        }
      }
      if (best) {
        return { x: best.x, z: best.z };
      }
    }

    // 2. Spiral search outward to guarantee player never stays trapped even inside huge landmarks
    const maxSearchRadius = Math.min(180, Math.max(40, map.radius * 0.6));
    let radius = 0.8;
    while (radius <= maxSearchRadius) {
      const steps = 16;
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const cx = playerX + Math.cos(ang) * radius;
        const cz = playerZ + Math.sin(ang) * radius;
        if (!this.collidersCheckSlide(cx, cz)) {
          return { x: cx, z: cz };
        }
      }
      radius += radius < 28 ? 1.0 : 3.5;
    }
    return null;
  }

  public findNearestRoadPoint(
    px: number,
    pz: number,
    maxDist: number
  ): { x: number; z: number; dist: number } | null {
    const segs = this.walkableRoadSegs;
    const maxDistSq = maxDist * maxDist;
    let bestScore = Infinity;
    let bestDistSq = maxDistSq;
    let bestX = 0;
    let bestZ = 0;
    let found = false;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const dx = s.bx - s.ax;
      const dz = s.bz - s.az;
      const lenSq = dx * dx + dz * dz;
      const t =
        lenSq < 1e-6 ? 0 : Math.max(0, Math.min(1, ((px - s.ax) * dx + (pz - s.az) * dz) / lenSq));
      const qx = s.ax + t * dx;
      const qz = s.az + t * dz;
      const dSq = (px - qx) * (px - qx) + (pz - qz) * (pz - qz);
      if (dSq > maxDistSq) continue;
      // Favor wider main roads over narrow kampung alleys behind a campus footprint
      const dist = Math.sqrt(dSq);
      const weight = s.width >= 5.5 ? 0.6 : s.width >= 4.2 ? 0.85 : 1.0;
      const score = dist * weight;
      if (score < bestScore) {
        bestScore = score;
        bestDistSq = dSq;
        bestX = qx;
        bestZ = qz;
        found = true;
      }
    }
    return found ? { x: bestX, z: bestZ, dist: Math.sqrt(bestDistSq) } : null;
  }

  public isPointOnWalkableRoad(x: number, z: number): boolean {
    const segs = this.walkableRoadSegs;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
      if (pointToSegmentDistSq(x, z, s.ax, s.az, s.bx, s.bz) <= s.halfWidthSq) return true;
    }
    return false;
  }

  public collidersCheckSlide(x: number, z: number): boolean {
    const pad = 0.34;
    if (Math.abs(x) > this.host.getMap().radius - 1 || Math.abs(z) > this.host.getMap().radius - 1) {
      return true;
    }
    const padSq = pad * pad;
    return this.colliders.some((c) => {
      if (x + pad < c.minX || x - pad > c.maxX || z + pad < c.minZ || z - pad > c.maxZ) {
        return false;
      }
      if (c.allowRoadPass && this.isPointOnWalkableRoad(x, z)) return false;
      if (c.kind === 'box') return true;
      if (pointInPolygon(x, z, c.points)) return true;
      const pts = c.points;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (pointToSegmentDistSq(x, z, a.x, a.z, b.x, b.z) < padSq) return true;
      }
      return false;
    });
  }
}

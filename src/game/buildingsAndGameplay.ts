import * as THREE from 'three';
import { type AdSlotInstance, buildAdSlotInstance } from './adRenderer';
import { disposeNonSharedResources, type InstancedBuildingMeta } from './asiaAssets';
import type { ControlsCameraCollisionController } from './controlsCameraCollision';
import type { EntitiesController } from './entitiesController';
import type {
  AdSlot,
  BuildingKind,
  BuildingOverride,
  FacilityDamage,
  InteractionPrompt,
  LandmarkAnchor,
  MapDataset,
  RoleId,
} from './types';

export interface OccluderEntry {
  root: THREE.Object3D;
  mats: Array<{ mat: THREE.Material; baseOpacity: number; baseTransparent: boolean }>;
  opacity: number;
  cx: number;
  cz: number;
  radius: number;
  meshes: THREE.Mesh[];
}

export interface IndoDetailGroupEntry {
  group: THREE.Object3D;
  cx: number;
  cz: number;
  maxDistSq: number;
}

export interface TransformPreviewState {
  buildingId: string;
  origX: number;
  origZ: number;
  origRotY: number;
  origRotDeg: number;
  curX: number;
  curZ: number;
  curRotDeg: number;
  width: number;
  depth: number;
  focusDist: number;
  prevCamDistTarget: number;
  prevCamPitch: number;
  objects: Array<{
    obj: THREE.Object3D;
    baseMatrix: THREE.Matrix4;
    origAutoUpdate: boolean;
  }>;
  instances: Array<{
    mesh: THREE.InstancedMesh;
    instanceId: number;
    baseMatrix: THREE.Matrix4;
  }>;
  guideGroup: THREE.Group;
  outlineMat: THREE.LineBasicMaterial;
  fillMat: THREE.MeshBasicMaterial;
}

export interface AdTransformPreviewState {
  slot: AdSlot;
  instance: AdSlotInstance;
  guideGroup: THREE.Group;
  ringMat: THREE.MeshBasicMaterial;
  hiddenAdId: string | null;
  prevCamDistTarget: number;
  prevCamPitch: number;
  focusDist: number;
}

export interface PromptGameplayState {
  screen: string;
  dialogueNpcId: string | null;
  phoneOpen: boolean;
  role: RoleId;
  minutes: number;
  damagedFacilities?: FacilityDamage[];
  gotCleaned: boolean[];
  rondaVisited: boolean[];
  hasKeyItem: boolean;
  needRolePickup?: boolean;
  jemuranDone: boolean;
  lampuDone: boolean;
  paketTaken: boolean;
}

export interface BuildingsAndGameplayHost {
  scene: THREE.Scene;
  worldGroup: THREE.Group;
  camera: THREE.PerspectiveCamera;
  domElement: HTMLCanvasElement;
  isMobileDevice: boolean;
  controls: ControlsCameraCollisionController;
  entities: EntitiesController;
  getMap: () => MapDataset;
  getWorldScale: () => number;
  getOverrides: () => Record<string, BuildingOverride>;
  getBuildingObjects: () => THREE.Object3D[];
  getRiverSegments: () => Array<{ ax: number; az: number; bx: number; bz: number; halfW: number }>;
  getAdInstances: () => AdSlotInstance[];
  getPlayerPosition: () => { x: number; z: number };
  getPromptState: () => PromptGameplayState;
  distPointToSegment: (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => number;
}

/**
 * Manages building/road picking & selection highlight ring, building/ad transform previews,
 * lot-fit/road-facing/river-elevation helpers, Indonesian detail LOD, X-ray camera occlusion,
 * and closest gameplay interaction prompt resolution.
 */
export class BuildingsAndGameplayController {
  private host: BuildingsAndGameplayHost;

  public occluders: OccluderEntry[] = [];
  public indoDetailGroups: IndoDetailGroupEntry[] = [];
  private occlusionCandidates: THREE.Mesh[] = [];
  private blockedSet = new Set<THREE.Object3D>();
  private occlusionTimer = 0;
  private lastCenterBlocked = false;
  private indoLodTimer = 0;

  private rayOrigin = new THREE.Vector3();
  private rayDir = new THREE.Vector3();
  private raySide = new THREE.Vector3();
  private rayUp = new THREE.Vector3(0, 1, 0);
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private readonly rayOrigOffsetTmp = new THREE.Vector3();
  private readonly tmpBox = new THREE.Box3();
  private readonly tmpCenter = new THREE.Vector3();
  private readonly tmpSize = new THREE.Vector3();
  private readonly tmpProj = new THREE.Vector3();

  private selectionRing: THREE.Mesh | null = null;
  private selectionRingTimer = 0;

  public transformPreview: TransformPreviewState | null = null;
  public adTransformPreview: AdTransformPreviewState | null = null;

  constructor(host: BuildingsAndGameplayHost) {
    this.host = host;
  }

  public resetForWorldRebuild() {
    this.occluders = [];
    this.blockedSet.clear();
    this.indoDetailGroups = [];
    this.indoLodTimer = 0;
  }

  public isFlatSurfaceTarget(id: string): boolean {
    return id.startsWith('road_') || id === 'starter_plaza';
  }

  public flashSelectionRing(
    obj: THREE.Object3D,
    color: number,
    centerOverride?: { x: number; z: number; radius: number }
  ) {
    if (!this.selectionRing) {
      this.selectionRing = new THREE.Mesh(
        new THREE.RingGeometry(0.82, 1.0, 40),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      this.selectionRing.rotation.x = -Math.PI / 2;
      this.selectionRing.renderOrder = 20;
      this.host.scene.add(this.selectionRing);
    }
    let radius = 2.0;
    if (centerOverride) {
      radius = Math.max(1.2, Math.min(26, centerOverride.radius));
      this.selectionRing.position.set(centerOverride.x, 0.14, centerOverride.z);
    } else {
      const box = this.tmpBox.setFromObject(obj);
      const center = this.tmpCenter;
      const size = this.tmpSize;
      if (box.isEmpty()) {
        obj.getWorldPosition(center);
        size.set(3, 3, 3);
      } else {
        box.getCenter(center);
        box.getSize(size);
      }
      radius = Math.max(1.2, Math.min(26, Math.hypot(size.x, size.z) * 0.55));
      this.selectionRing.position.set(center.x, 0.14, center.z);
    }
    this.selectionRing.scale.set(radius, radius, 1);
    const mat = this.selectionRing.material as THREE.MeshBasicMaterial;
    mat.color.setHex(color);
    mat.opacity = 0.92;
    this.selectionRing.visible = true;
    this.selectionRingTimer = 1.1;
  }

  public updateSelectionRing(dt: number) {
    // Fade selection highlight ring after picking a 3D building/object
    if (this.selectionRing && this.selectionRingTimer > 0) {
      this.selectionRingTimer = Math.max(0, this.selectionRingTimer - dt);
      const mat = this.selectionRing.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.min(0.92, this.selectionRingTimer * 1.1);
      if (this.selectionRingTimer <= 0) {
        this.selectionRing.visible = false;
      }
    }
  }

  private extractTargetFromHit(
    obj: THREE.Object3D,
    instanceId?: number
  ): {
    root: THREE.Object3D;
    id: string;
    label: string;
    kind: BuildingKind;
    centerOverride?: { x: number; z: number; radius: number };
  } | null {
    const instMeta = obj.userData?.__instancedMeta as InstancedBuildingMeta[] | undefined;
    if (instMeta && instanceId !== undefined && instanceId >= 0 && instanceId < instMeta.length) {
      const entry = instMeta[instanceId];
      return {
        root: obj,
        id: entry.id,
        label: entry.label || entry.id,
        kind: entry.kind,
        centerOverride: { x: entry.x, z: entry.z, radius: entry.radius },
      };
    }
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (typeof cur.userData?.buildingId === 'string') {
        const id = cur.userData.buildingId as string;
        const label =
          typeof cur.userData?.targetLabel === 'string' && cur.userData.targetLabel.trim()
            ? (cur.userData.targetLabel as string)
            : id;
        const kind = (cur.userData?.targetKind as BuildingKind | undefined) ?? 'house';
        return { root: cur, id, label, kind };
      }
      cur = cur.parent;
    }
    return null;
  }

  private pickNearestByScreen(
    clientX: number,
    clientY: number,
    maxPx: number,
    skipFlat: boolean
  ): { root: THREE.Object3D; id: string; label: string; kind: BuildingKind } | null {
    const rect = this.host.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const proj = this.tmpProj;
    const box = this.tmpBox;
    const center = this.tmpCenter;
    let best: { root: THREE.Object3D; id: string; label: string; kind: BuildingKind } | null = null;
    let bestScore = Infinity;

    const buildingObjects = this.host.getBuildingObjects();
    for (const obj of buildingObjects) {
      const id = obj.userData?.buildingId;
      if (typeof id !== 'string') continue;
      if (skipFlat && this.isFlatSurfaceTarget(id)) continue;
      if (!obj.visible) continue;
      box.setFromObject(obj);
      if (box.isEmpty()) {
        obj.getWorldPosition(center);
      } else {
        box.getCenter(center);
      }
      const distCam = center.distanceTo(this.host.camera.position);
      if (distCam > 240) continue;
      proj.copy(center).project(this.host.camera);
      if (proj.z < -1 || proj.z > 1) continue;
      const sx = rect.left + (proj.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-proj.y * 0.5 + 0.5) * rect.height;
      const pxDist = Math.hypot(sx - clientX, sy - clientY);
      if (pxDist <= maxPx) {
        const score = pxDist + distCam * 0.12;
        if (score < bestScore) {
          bestScore = score;
          const label =
            typeof obj.userData?.targetLabel === 'string' && obj.userData.targetLabel.trim()
              ? (obj.userData.targetLabel as string)
              : id;
          const kind = (obj.userData?.targetKind as BuildingKind | undefined) ?? 'house';
          best = { root: obj, id, label, kind };
        }
      }
    }
    return best;
  }

  public pickBuildingAtClientPoint(clientX: number, clientY: number): string | null {
    const rect = this.host.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.near = 0;
    this.raycaster.far = Infinity;
    this.raycaster.setFromCamera(this.ndc, this.host.camera);
    const hits = this.raycaster.intersectObjects(this.host.getBuildingObjects(), true);
    for (const hit of hits) {
      const target = this.extractTargetFromHit(hit.object, hit.instanceId);
      if (target && !this.isFlatSurfaceTarget(target.id)) {
        this.flashSelectionRing(target.root, 0xf2b705, target.centerOverride);
        return target.id;
      }
    }
    const fallback = this.pickNearestByScreen(clientX, clientY, 36, true);
    if (fallback) {
      this.flashSelectionRing(fallback.root, 0xf2b705);
      return fallback.id;
    }
    return null;
  }

  public pickRoadAtClientPoint(clientX: number, clientY: number): {
    id: string;
    rawId: string;
    label: string;
    kind: string;
    width: number;
  } | null {
    const rect = this.host.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.near = 0;
    this.raycaster.far = Infinity;
    this.raycaster.setFromCamera(this.ndc, this.host.camera);
    const hits = this.raycaster.intersectObjects(this.host.getBuildingObjects(), true);
    const roads = this.host.getMap().roads;
    for (const hit of hits) {
      const target = this.extractTargetFromHit(hit.object, hit.instanceId);
      if (!target || !target.id.startsWith('road_')) continue;
      const rawId = target.id.slice(5);
      const road = roads.find((r) => r.id === rawId || `road_${r.id}` === target.id);
      if (!road) continue;
      this.flashSelectionRing(target.root, 0x38bdf8, {
        x: hit.point.x,
        z: hit.point.z,
        radius: Math.max(1.8, Math.min(8, road.width * 0.55 + 0.6)),
      });
      return {
        id: target.id,
        rawId: road.id,
        label: road.name?.trim() || target.label || road.id,
        kind: road.kind,
        width: road.width,
      };
    }
    return null;
  }

  public pickDemolishTargetAtClientPoint(
    clientX: number,
    clientY: number
  ): { id: string; label: string; kind: BuildingKind } | null {
    const rect = this.host.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.near = 0;
    this.raycaster.far = Infinity;
    this.raycaster.setFromCamera(this.ndc, this.host.camera);
    const hits = this.raycaster.intersectObjects(this.host.getBuildingObjects(), true);
    let flatFallback: {
      root: THREE.Object3D;
      id: string;
      label: string;
      kind: BuildingKind;
      centerOverride?: { x: number; z: number; radius: number };
    } | null = null;
    for (const hit of hits) {
      const target = this.extractTargetFromHit(hit.object, hit.instanceId);
      if (!target) continue;
      if (!this.isFlatSurfaceTarget(target.id)) {
        this.flashSelectionRing(target.root, 0xef4444, target.centerOverride);
        return { id: target.id, label: target.label, kind: target.kind };
      }
      if (!flatFallback) flatFallback = target;
    }
    const nearSolid = this.pickNearestByScreen(clientX, clientY, 34, true);
    if (nearSolid) {
      this.flashSelectionRing(nearSolid.root, 0xef4444);
      return { id: nearSolid.id, label: nearSolid.label, kind: nearSolid.kind };
    }
    if (flatFallback) {
      this.flashSelectionRing(flatFallback.root, 0xef4444, flatFallback.centerOverride);
      return { id: flatFallback.id, label: flatFallback.label, kind: flatFallback.kind };
    }
    return null;
  }

  public startTransformPreview(input: {
    buildingId: string;
    rotDeg: number;
    fallbackWidth?: number;
    fallbackDepth?: number;
    fallbackHeight?: number;
  }): {
    worldX: number;
    worldZ: number;
    origRotDeg: number;
    worldScale: number;
    width: number;
    depth: number;
  } | null {
    this.endTransformPreview(true);
    const b = this.host.getMap().buildings.find((item) => item.id === input.buildingId);
    if (!b) return null;

    const poly0 = b.polygon[0];
    const poly1 = b.polygon[1];
    const poly2 = b.polygon[2];
    const poly01Len = poly0 && poly1 ? Math.hypot(poly1.x - poly0.x, poly1.z - poly0.z) : 0;
    const edgeW = poly0 && poly1 ? poly01Len : input.fallbackWidth ?? 6;
    const edgeD = poly1 && poly2 ? Math.hypot(poly2.x - poly1.x, poly2.z - poly1.z) : input.fallbackDepth ?? 6;
    const width = Math.max(0.8, edgeW);
    const depth = Math.max(0.8, edgeD);
    const height = Math.max(1.0, b.height || input.fallbackHeight || 4.0);
    const origRotY =
      poly0 && poly1 && poly01Len > 1e-4
        ? -Math.atan2(poly1.z - poly0.z, poly1.x - poly0.x)
        : -(input.rotDeg * Math.PI) / 180;
    const normDeg = (((-origRotY * 180) / Math.PI) % 360 + 360) % 360;

    // Gather matching top-level world objects (including river stilts, decor, labels & host groups)
    const objects: Array<{ obj: THREE.Object3D; baseMatrix: THREE.Matrix4; origAutoUpdate: boolean }> = [];
    for (const child of this.host.worldGroup.children) {
      if (child.userData?.buildingId === input.buildingId) {
        child.updateMatrix();
        objects.push({
          obj: child,
          baseMatrix: child.matrix.clone(),
          origAutoUpdate: child.matrixAutoUpdate,
        });
      }
    }

    // Also gather matching instances inside batched GPU InstancedMesh objects
    const instances: Array<{ mesh: THREE.InstancedMesh; instanceId: number; baseMatrix: THREE.Matrix4 }> = [];
    this.host.worldGroup.traverse((node) => {
      if (!(node instanceof THREE.InstancedMesh)) return;
      const meta = node.userData?.__instancedMeta as InstancedBuildingMeta[] | undefined;
      if (!meta) return;
      for (let i = 0; i < meta.length; i++) {
        if (meta[i]?.id === input.buildingId) {
          const mat = new THREE.Matrix4();
          node.getMatrixAt(i, mat);
          instances.push({ mesh: node, instanceId: i, baseMatrix: mat });
        }
      }
    });

    // Build crisp golden footprint outline + fill + front direction arrow
    const guideGroup = new THREE.Group();
    const pad = 0.4;
    const hw = width / 2 + pad;
    const hd = depth / 2 + pad;

    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xf2b705,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const fillPlane = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, hd * 2), fillMat);
    fillPlane.rotation.x = -Math.PI / 2;
    fillPlane.position.y = 0.12;
    guideGroup.add(fillPlane);

    const outlinePts = [
      new THREE.Vector3(-hw, 0.18, -hd),
      new THREE.Vector3(hw, 0.18, -hd),
      new THREE.Vector3(hw, 0.18, hd),
      new THREE.Vector3(-hw, 0.18, hd),
      new THREE.Vector3(-hw, 0.18, -hd),
    ];
    const outlineMat = new THREE.LineBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.95,
    });
    const outlineLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(outlinePts), outlineMat);
    guideGroup.add(outlineLine);

    // Direction arrow pointing toward +Z (front facade / local -hd/hd indicator)
    const arrowLen = Math.max(1.8, hd + 2.2);
    const arrowShaft = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.14, Math.max(1.2, arrowLen * 0.65)),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, depthWrite: false })
    );
    arrowShaft.position.set(0, 0.24, arrowLen * 0.45);
    guideGroup.add(arrowShaft);
    const arrowHead = new THREE.Mesh(
      new THREE.ConeGeometry(0.62, 1.3, 4),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, depthWrite: false })
    );
    arrowHead.rotation.x = Math.PI / 2;
    arrowHead.position.set(0, 0.24, arrowLen * 0.85 + 0.5);
    guideGroup.add(arrowHead);

    // Subtle vertical corner pins for depth readability from oblique angles
    const pinGeo = new THREE.BoxGeometry(0.18, Math.min(3.5, Math.max(1.4, height * 0.55)), 0.18);
    const pinMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const pinH = Math.min(3.5, Math.max(1.4, height * 0.55)) * 0.5 + 0.16;
    for (const [px, pz] of [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ]) {
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.set(px, pinH, pz);
      guideGroup.add(pin);
    }

    guideGroup.position.set(b.cx, 0, b.cz);
    guideGroup.rotation.y = origRotY;
    this.host.scene.add(guideGroup);

    const footprintSpan = Math.max(width, depth, height * 0.9);
    const focusDist = THREE.MathUtils.clamp(footprintSpan * 1.9 + 8.5, 13.5, 36.0);
    const prevCamDistTarget = this.host.controls.camDistTarget;
    const prevCamPitch = this.host.controls.camPitchTarget;
    this.host.controls.camDistTarget = focusDist;
    this.host.controls.camPitchTarget = Math.max(this.host.controls.camPitchTarget, 0.58);

    this.transformPreview = {
      buildingId: input.buildingId,
      origX: b.cx,
      origZ: b.cz,
      origRotY,
      origRotDeg: normDeg,
      curX: b.cx,
      curZ: b.cz,
      curRotDeg: normDeg,
      width,
      depth,
      focusDist,
      prevCamDistTarget,
      prevCamPitch,
      objects,
      instances,
      guideGroup,
      outlineMat,
      fillMat,
    };

    return {
      worldX: b.cx,
      worldZ: b.cz,
      origRotDeg: Math.round(normDeg * 10) / 10,
      worldScale: this.host.getWorldScale() || 1,
      width,
      depth,
    };
  }

  public updateTransformPreview(worldX: number, worldZ: number, rotDeg: number): void {
    const tp = this.transformPreview;
    if (!tp) return;
    tp.curX = worldX;
    tp.curZ = worldZ;
    tp.curRotDeg = rotDeg;

    const newRotY = -(rotDeg * Math.PI) / 180;
    const deltaRotY = newRotY - tp.origRotY;

    // Affine transform around original center: T(worldX, 0, worldZ) * Ry(deltaRotY) * T(-origX, 0, -origZ)
    const tNeg = new THREE.Matrix4().makeTranslation(-tp.origX, 0, -tp.origZ);
    const rMat = new THREE.Matrix4().makeRotationY(deltaRotY);
    const tPos = new THREE.Matrix4().makeTranslation(worldX, 0, worldZ);
    const deltaMat = new THREE.Matrix4().multiplyMatrices(tPos, rMat).multiply(tNeg);
    const tmpMat = new THREE.Matrix4();

    for (const item of tp.objects) {
      tmpMat.multiplyMatrices(deltaMat, item.baseMatrix);
      tmpMat.decompose(item.obj.position, item.obj.quaternion, item.obj.scale);
      item.obj.matrixAutoUpdate = true;
      item.obj.updateMatrix();
    }

    const touchedMeshes = new Set<THREE.InstancedMesh>();
    for (const inst of tp.instances) {
      tmpMat.multiplyMatrices(deltaMat, inst.baseMatrix);
      inst.mesh.setMatrixAt(inst.instanceId, tmpMat);
      touchedMeshes.add(inst.mesh);
    }
    for (const mesh of touchedMeshes) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }

    tp.guideGroup.position.set(worldX, 0, worldZ);
    tp.guideGroup.rotation.y = newRotY;
  }

  public endTransformPreview(restore: boolean): void {
    const tp = this.transformPreview;
    if (!tp) return;
    this.transformPreview = null;

    if (restore) {
      for (const item of tp.objects) {
        item.baseMatrix.decompose(item.obj.position, item.obj.quaternion, item.obj.scale);
        item.obj.updateMatrix();
        item.obj.matrixAutoUpdate = item.origAutoUpdate;
      }
      const touchedMeshes = new Set<THREE.InstancedMesh>();
      for (const inst of tp.instances) {
        inst.mesh.setMatrixAt(inst.instanceId, inst.baseMatrix);
        touchedMeshes.add(inst.mesh);
      }
      for (const mesh of touchedMeshes) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      }
    } else {
      for (const item of tp.objects) {
        item.obj.updateMatrix();
        item.obj.matrixAutoUpdate = item.origAutoUpdate;
      }
    }

    this.host.scene.remove(tp.guideGroup);
    disposeNonSharedResources(tp.guideGroup);
    this.host.controls.camDistTarget = tp.prevCamDistTarget;
    this.host.controls.camPitchTarget = tp.prevCamPitch;
  }

  private buildAdGuideGroup(width: number): {
    group: THREE.Group;
    ringMat: THREE.MeshBasicMaterial;
  } {
    const group = new THREE.Group();
    const radius = Math.max(1.5, Math.min(8, width * 0.52));
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfcd34d,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.14, radius, 40), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    group.add(ring);

    // Direction arrow pointing along +Z so user immediately knows where the front of the ad faces
    const arrowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 1.4), arrowMat);
    shaft.rotation.x = -Math.PI / 2;
    shaft.position.set(0, 0.09, radius + 0.65);
    group.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.78, 3), arrowMat);
    tip.rotation.x = Math.PI / 2;
    tip.rotation.z = Math.PI;
    tip.position.set(0, 0.1, radius + 1.5);
    group.add(tip);

    return { group, ringMat };
  }

  public startAdTransformPreview(slot: AdSlot): {
    x: number;
    z: number;
    y: number;
    rotY: number;
    width: number;
    height: number;
  } {
    this.endTransformPreview(true);
    this.endAdTransformPreview();

    const safeSlot: AdSlot = {
      ...slot,
      y: slot.y ?? 4.8,
    };
    const instance = buildAdSlotInstance(safeSlot);
    this.host.scene.add(instance.group);

    // Hide existing saved instance with same ID while dragging
    let hiddenAdId: string | null = null;
    for (const existing of this.host.getAdInstances()) {
      if (existing.slot.id === safeSlot.id && safeSlot.id && !safeSlot.id.startsWith('draft_')) {
        existing.group.visible = false;
        hiddenAdId = safeSlot.id;
      }
    }

    const { group: guideGroup, ringMat } = this.buildAdGuideGroup(safeSlot.width);
    guideGroup.position.set(safeSlot.x, 0, safeSlot.z);
    guideGroup.rotation.y = safeSlot.rotY;
    this.host.scene.add(guideGroup);

    const prevCamDistTarget = this.host.controls.camDistTarget;
    const prevCamPitch = this.host.controls.camPitchTarget;
    const focusDist = Math.max(10.5, Math.min(26, safeSlot.width * 1.9 + 6));
    this.host.controls.camDistTarget = focusDist;
    this.host.controls.camPitchTarget = 0.42;

    this.adTransformPreview = {
      slot: safeSlot,
      instance,
      guideGroup,
      ringMat,
      hiddenAdId,
      prevCamDistTarget,
      prevCamPitch,
      focusDist,
    };

    return {
      x: safeSlot.x,
      z: safeSlot.z,
      y: safeSlot.y ?? 4.8,
      rotY: safeSlot.rotY,
      width: safeSlot.width,
      height: safeSlot.height,
    };
  }

  public updateAdTransformPreview(next: {
    x: number;
    z: number;
    y: number;
    rotY: number;
    width: number;
    height: number;
  }): void {
    const ap = this.adTransformPreview;
    if (!ap) return;

    const needsRebuild =
      Math.abs(ap.slot.width - next.width) > 0.01 ||
      Math.abs(ap.slot.height - next.height) > 0.01 ||
      Math.abs((ap.slot.y ?? 4.8) - next.y) > 0.01;

    ap.slot = {
      ...ap.slot,
      x: next.x,
      z: next.z,
      y: next.y,
      rotY: next.rotY,
      width: next.width,
      height: next.height,
    };

    if (needsRebuild) {
      this.host.scene.remove(ap.instance.group);
      ap.instance.dispose();
      const rebuilt = buildAdSlotInstance(ap.slot);
      this.host.scene.add(rebuilt.group);
      ap.instance = rebuilt;

      this.host.scene.remove(ap.guideGroup);
      disposeNonSharedResources(ap.guideGroup);
      const { group: newGuide, ringMat: newRingMat } = this.buildAdGuideGroup(ap.slot.width);
      this.host.scene.add(newGuide);
      ap.guideGroup = newGuide;
      ap.ringMat = newRingMat;
    } else {
      ap.instance.group.position.set(next.x, 0, next.z);
      ap.instance.group.rotation.y = next.rotY;
    }

    ap.guideGroup.position.set(next.x, 0, next.z);
    ap.guideGroup.rotation.y = next.rotY;
  }

  public endAdTransformPreview(): void {
    const ap = this.adTransformPreview;
    if (!ap) return;
    this.adTransformPreview = null;

    this.host.scene.remove(ap.instance.group);
    ap.instance.dispose();
    this.host.scene.remove(ap.guideGroup);
    disposeNonSharedResources(ap.guideGroup);

    if (ap.hiddenAdId) {
      for (const existing of this.host.getAdInstances()) {
        if (existing.slot.id === ap.hiddenAdId) {
          existing.group.visible = true;
        }
      }
    }

    this.host.controls.camDistTarget = ap.prevCamDistTarget;
    this.host.controls.camPitchTarget = ap.prevCamPitch;
  }

  public findBuildingRoot(obj: THREE.Object3D): THREE.Object3D | null {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.userData && typeof cur.userData.buildingId === 'string') return cur;
      cur = cur.parent;
    }
    return null;
  }

  public getRiverElevateYForBuilding(b: MapDataset['buildings'][number]): number {
    const riverSegments = this.host.getRiverSegments();
    if (riverSegments.length === 0) return 0;
    for (let i = 0; i < riverSegments.length; i++) {
      const rs = riverSegments[i];
      const threshold = rs.halfW + 1.0;
      if (this.host.distPointToSegment(b.cx, b.cz, rs.ax, rs.az, rs.bx, rs.bz) <= threshold) {
        return 1.65;
      }
      if (b.polygon) {
        for (let j = 0; j < b.polygon.length; j++) {
          const pt = b.polygon[j];
          if (this.host.distPointToSegment(pt.x, pt.z, rs.ax, rs.az, rs.bx, rs.bz) <= threshold) {
            return 1.65;
          }
        }
      }
    }
    return 0;
  }

  public computeLotFitAndRoadFacing(
    b: MapDataset['buildings'][number],
    baseRotY: number,
    fallbackW: number,
    fallbackD: number
  ): { w: number; d: number; rotY: number } {
    // Measure exact edge-aligned bounding box around b.cx, b.cz without moving/resizing the lot
    let fitW = fallbackW;
    let fitD = fallbackD;
    if (b.polygon && b.polygon.length >= 3) {
      const ux = Math.cos(-baseRotY);
      const uz = Math.sin(-baseRotY);
      const vx = -uz;
      const vz = ux;
      let minU = Infinity;
      let maxU = -Infinity;
      let minV = Infinity;
      let maxV = -Infinity;
      for (const p of b.polygon) {
        const dx = p.x - b.cx;
        const dz = p.z - b.cz;
        const u = dx * ux + dz * uz;
        const v = dx * vx + dz * vz;
        if (u < minU) minU = u;
        if (u > maxU) maxU = u;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
      if (Number.isFinite(minU) && Number.isFinite(maxU)) {
        fitW = Math.max(3.6, maxU - minU);
        fitD = Math.max(3.6, maxV - minV);
      }
    }

    // Find closest road point so front gate/door/etalase faces the nearest road
    let bestRoadDistSq = Infinity;
    let roadDirX = 0;
    let roadDirZ = 1;
    const roads = this.host.getMap().roads;
    for (let i = 0; i < roads.length; i++) {
      const pts = roads[i].points;
      if (!pts || pts.length < 2) continue;
      for (let j = 0; j < pts.length - 1; j++) {
        const ax = pts[j].x;
        const az = pts[j].z;
        const bx = pts[j + 1].x;
        const bz = pts[j + 1].z;
        const dx = bx - ax;
        const dz = bz - az;
        const lenSq = dx * dx + dz * dz;
        const t =
          lenSq > 1e-6
            ? Math.max(0, Math.min(1, ((b.cx - ax) * dx + (b.cz - az) * dz) / lenSq))
            : 0;
        const qx = ax + t * dx;
        const qz = az + t * dz;
        const dSq = (qx - b.cx) * (qx - b.cx) + (qz - b.cz) * (qz - b.cz);
        if (dSq < bestRoadDistSq) {
          bestRoadDistSq = dSq;
          roadDirX = qx - b.cx;
          roadDirZ = qz - b.cz;
        }
      }
    }

    if (bestRoadDistSq === Infinity || bestRoadDistSq < 1e-4) {
      return { w: fitW, d: fitD, rotY: baseRotY };
    }

    const rLen = Math.hypot(roadDirX, roadDirZ);
    const nx = roadDirX / rLen;
    const nz = roadDirZ / rLen;

    // Test the 4 cardinal local +Z normals rotated by baseRotY + k * PI/2
    let bestK = 0;
    let bestDot = -Infinity;
    for (let k = 0; k < 4; k++) {
      const theta = baseRotY + k * (Math.PI * 0.5);
      const fx = Math.sin(theta);
      const fz = Math.cos(theta);
      const dot = fx * nx + fz * nz;
      if (dot > bestDot) {
        bestDot = dot;
        bestK = k;
      }
    }

    const swap = bestK % 2 === 1;
    return {
      w: swap ? fitD : fitW,
      d: swap ? fitW : fitD,
      rotY: baseRotY + bestK * (Math.PI * 0.5),
    };
  }

  public updateIndoDetailLod(dt: number) {
    if (this.indoDetailGroups.length === 0) return;
    this.indoLodTimer += dt;
    if (this.indoLodTimer < 0.18) return;
    this.indoLodTimer = 0;
    const camX = this.host.camera.position.x;
    const camZ = this.host.camera.position.z;
    for (let i = 0; i < this.indoDetailGroups.length; i++) {
      const entry = this.indoDetailGroups[i];
      const dx = entry.cx - camX;
      const dz = entry.cz - camZ;
      entry.group.visible = dx * dx + dz * dz <= entry.maxDistSq;
    }
  }

  public updateBuildingOcclusion(dt: number, active: boolean): boolean {
    let centerBlocked = this.lastCenterBlocked;

    if (active && this.occluders.length > 0) {
      this.occlusionTimer += dt;
      const interval = this.host.isMobileDevice ? 0.11 : 0.06;
      if (this.occlusionTimer >= interval) {
        this.occlusionTimer = 0;
        this.blockedSet.clear();
        centerBlocked = false;
        const p = this.host.getPlayerPosition();
        this.rayOrigin.set(p.x, 1.35, p.z);
        this.rayDir.copy(this.host.camera.position).sub(this.rayOrigin);
        const dist = this.rayDir.length();

        if (dist > 1.2) {
          // Spatial pre-filter: only raycast buildings within camera-to-player reach
          const candidates = this.occlusionCandidates;
          candidates.length = 0;
          const midX = (p.x + this.host.camera.position.x) * 0.5;
          const midZ = (p.z + this.host.camera.position.z) * 0.5;
          const reachBase = dist * 0.5 + 3.0;
          for (let i = 0; i < this.occluders.length; i++) {
            const occ = this.occluders[i];
            const dx = occ.cx - midX;
            const dz = occ.cz - midZ;
            const maxR = reachBase + occ.radius;
            if (dx * dx + dz * dz <= maxR * maxR) {
              for (let m = 0; m < occ.meshes.length; m++) {
                candidates.push(occ.meshes[m]);
              }
            }
          }

          if (candidates.length > 0) {
            this.rayDir.divideScalar(dist);
            this.raySide.crossVectors(this.rayDir, this.rayUp).normalize();
            const maxDist = Math.max(0.5, dist - 0.35);

            this.raycaster.camera = this.host.camera;
            const offsets = this.host.isMobileDevice ? [0] : [0, -0.55, 0.55];
            for (let i = 0; i < offsets.length; i++) {
              const orig =
                i === 0
                  ? this.rayOrigin
                  : this.rayOrigOffsetTmp.copy(this.rayOrigin).addScaledVector(this.raySide, offsets[i]);
              this.raycaster.set(orig, this.rayDir);
              this.raycaster.near = 0.25;
              this.raycaster.far = maxDist;
              const hits = this.raycaster.intersectObjects(candidates, false);
              for (let h = 0; h < hits.length; h++) {
                const root = this.findBuildingRoot(hits[h].object);
                if (root) {
                  this.blockedSet.add(root);
                  if (i === 0) centerBlocked = true;
                }
              }
            }
            this.raycaster.near = 0;
            this.raycaster.far = Infinity;
          }
        }
        this.lastCenterBlocked = centerBlocked;
      }
    } else {
      this.blockedSet.clear();
      centerBlocked = false;
      this.lastCenterBlocked = false;
      this.occlusionTimer = 1;
    }

    for (let i = 0; i < this.occluders.length; i++) {
      const rec = this.occluders[i];
      const blocked = this.blockedSet.has(rec.root);
      const target = blocked ? 0.18 : 1.0;
      const speed = blocked ? 13 : 8;
      if (Math.abs(rec.opacity - target) < 0.01 && !blocked && rec.opacity >= 0.99) continue;

      rec.opacity = THREE.MathUtils.damp(rec.opacity, target, speed, dt);
      const faded = rec.opacity < 0.99;

      for (let m = 0; m < rec.mats.length; m++) {
        const entry = rec.mats[m];
        const mat = entry.mat;
        const nextTransparent = faded || entry.baseTransparent;
        const nextOpacity = faded ? entry.baseOpacity * rec.opacity : entry.baseOpacity;
        const nextDepthWrite = !faded && !entry.baseTransparent;
        if (mat.transparent !== nextTransparent) {
          mat.transparent = nextTransparent;
          mat.depthWrite = nextDepthWrite;
          mat.needsUpdate = true;
        }
        mat.opacity = nextOpacity;
      }
    }

    return centerBlocked;
  }

  public findClosestPrompt(): InteractionPrompt | null {
    const st = this.host.getPromptState();
    if (st.screen !== 'playing' || st.dialogueNpcId || st.phoneOpen) {
      return null;
    }

    const { x: px, z: pz } = this.host.getPlayerPosition();
    let best: { dist: number; prompt: InteractionPrompt } | null = null;

    const consider = (dist: number, maxRange: number, prompt: InteractionPrompt) => {
      if (dist <= maxRange && (!best || dist < best.dist)) {
        best = { dist, prompt };
      }
    };

    const map = this.host.getMap();
    const overrides = this.host.getOverrides();
    const A = map.anchors;

    // Damaged public facilities repair prompt (high priority!)
    const damaged = st.damagedFacilities ?? [];
    for (const d of damaged) {
      const a = A[d.id as LandmarkAnchor['id']];
      if (!a) continue;
      consider(Math.hypot(px - a.x, pz - a.z), 5.0, {
        id: `repair_${d.id}`,
        label: `${d.label} (Rusak)`,
        actionText: 'Perbaiki',
        kind: 'repair',
        targetId: d.id,
        x: a.x,
        z: a.z,
      });
    }

    // NPCs
    for (const npc of this.host.entities.npcRigs) {
      const d = Math.hypot(px - npc.x, pz - npc.z);
      consider(d, 3.6, {
        id: `npc_${npc.id}`,
        label: npc.name,
        actionText:
          npc.id === 'mba_sri'
            ? 'Warung'
            : npc.id === 'cak_madura'
              ? 'Belanja 24 Jam'
              : npc.id === 'pak_rt'
                ? 'Lapor RT'
                : 'Ngobrol',
        kind: npc.id === 'mba_sri' ? 'warung' : 'npc',
        targetId: npc.id,
        x: npc.x,
        z: npc.z,
      });
    }

    const STARTER_OVERRIDE_KEYS: Partial<Record<string, string>> = {
      rumah_pemain: 'starter_rumah_pemain',
      poskamling: 'starter_poskamling',
      warung: 'starter_warung',
      musala: 'starter_musala',
    };
    const isCustomEmpty = map.source === 'custom_empty';
    const hasKind = (kind: string) => {
      let sawMatchingKind = false;
      for (let i = 0; i < map.buildings.length; i++) {
        const b = map.buildings[i];
        const ov = overrides[b.id];
        if (ov?.kind === kind) {
          sawMatchingKind = true;
          if (!ov?.demolished) return true;
        }
      }
      if (isCustomEmpty) return false;
      const starterKey = STARTER_OVERRIDE_KEYS[kind];
      if (starterKey) {
        return !overrides[starterKey]?.demolished;
      }
      return !sawMatchingKind;
    };

    // Got kerja bakti (only when legacy props are spawned)
    if (!isCustomEmpty) {
      (['got_1', 'got_2', 'got_3'] as LandmarkAnchor['id'][]).forEach((gid, idx) => {
        if (!st.gotCleaned[idx] && !overrides[`starter_got_${idx + 1}`]?.demolished) {
          const a = A[gid];
          consider(Math.hypot(px - a.x, pz - a.z), 3.4, {
            id: gid,
            label: a.label,
            actionText: 'Bersihkan',
            kind: 'got',
            targetId: gid,
            x: a.x,
            z: a.z,
          });
        }
      });
    }

    // Role-specific interactive spots
    if (hasKind('warung') && st.role === 'bapak' && !st.hasKeyItem && st.needRolePickup) {
      const w = A.warung_sri;
      consider(Math.hypot(px - w.x - 2.4, pz - w.z), 4.2, {
        id: 'pickup_lpg',
        label: 'Gas LPG 3 kg',
        actionText: 'Beli Gas',
        kind: 'role_pickup',
        targetId: 'warung_sri',
        x: w.x,
        z: w.z,
      });
    }
    if (hasKind('rumah_pemain') && st.role === 'bapak' && st.hasKeyItem) {
      const r = A.rumah_pemain;
      consider(Math.hypot(px - (r.x + 2.2), pz - (r.z + 3.2)), 4.0, {
        id: 'deliver_lpg',
        label: 'Dapur Rumah',
        actionText: 'Pasang Gas',
        kind: 'role_deliver',
        targetId: 'rumah_pemain',
        x: r.x,
        z: r.z,
      });
    }
    if (hasKind('rumah_pemain') && st.role === 'ibu' && !st.jemuranDone && !overrides.prop_jemuran?.demolished) {
      const j = A.jemuran;
      consider(Math.hypot(px - j.x, pz - j.z), 3.6, {
        id: 'task_jemuran',
        label: 'Jemuran Teras',
        actionText: 'Angkat',
        kind: 'role_deliver',
        targetId: 'jemuran',
        x: j.x,
        z: j.z,
      });
    }
    if (!isCustomEmpty && st.role === 'pemuda' && !st.lampuDone) {
      const l = A.lampu_gang;
      consider(Math.hypot(px - l.x, pz - l.z), 3.6, {
        id: 'task_lampu',
        label: 'Lampu Gang',
        actionText: 'Betulkan',
        kind: 'role_deliver',
        targetId: 'lampu_gang',
        x: l.x,
        z: l.z,
      });
    }
    if (!isCustomEmpty && st.role === 'mbak' && !st.paketTaken && st.needRolePickup && !overrides.prop_paket_cod?.demolished) {
      const p = A.paket_cod;
      consider(Math.hypot(px - p.x, pz - p.z), 3.5, {
        id: 'pickup_paket',
        label: 'Paket COD',
        actionText: 'Ambil',
        kind: 'role_pickup',
        targetId: 'paket_cod',
        x: p.x,
        z: p.z,
      });
    }
    if (hasKind('rumah_pemain') && st.role === 'mbak' && st.hasKeyItem) {
      const r = A.rumah_pemain;
      consider(Math.hypot(px - r.x, pz - (r.z + 3.0)), 4.0, {
        id: 'deliver_paket',
        label: 'Rumah Anda',
        actionText: 'Taruh Paket',
        kind: 'role_deliver',
        targetId: 'rumah_pemain',
        x: r.x,
        z: r.z,
      });
    }
    if (hasKind('warung') && st.role === 'anak' && !st.hasKeyItem && st.needRolePickup) {
      const w = A.warung_sri;
      consider(Math.hypot(px - w.x - 2.4, pz - w.z), 4.2, {
        id: 'pickup_kecap',
        label: 'Kecap Manis',
        actionText: 'Beli Kecap',
        kind: 'role_pickup',
        targetId: 'warung_sri',
        x: w.x,
        z: w.z,
      });
    }
    if (hasKind('rumah_pemain') && st.role === 'anak' && st.hasKeyItem) {
      const r = A.rumah_pemain;
      consider(Math.hypot(px - r.x, pz - (r.z + 3.0)), 4.0, {
        id: 'deliver_kecap',
        label: 'Dapur Ibu',
        actionText: 'Kasih Ibu',
        kind: 'role_deliver',
        targetId: 'rumah_pemain',
        x: r.x,
        z: r.z,
      });
    }

    // Ronda points & kentongan (active sore/malam when poskamling exists)
    if (st.minutes >= 17 * 60 && hasKind('poskamling')) {
      if (!isCustomEmpty) {
        (['ronda_1', 'ronda_2'] as LandmarkAnchor['id'][]).forEach((rid, idx) => {
          if (!st.rondaVisited[idx]) {
            const a = A[rid];
            consider(Math.hypot(px - a.x, pz - a.z), 3.8, {
              id: rid,
              label: a.label,
              actionText: 'Cek Ronda',
              kind: 'ronda',
              targetId: rid,
              x: a.x,
              z: a.z,
            });
          }
        });
      }
      const pk = A.poskamling;
      consider(Math.hypot(px - pk.x, pz - (pk.z + 1.8)), 3.9, {
        id: 'kentongan_pos',
        label: 'Kentongan Poskamling',
        actionText: 'Pukul!',
        kind: 'kentongan',
        targetId: 'poskamling',
        x: pk.x,
        z: pk.z,
      });
    }

    // Balai RT entrance prompt (Karambol & Catur)
    if (hasKind('balai_rt')) {
      const br = A.balai_rt;
      consider(Math.hypot(px - br.x, pz - (br.z + 3.2)), 6.2, {
        id: 'enter_balai_rt',
        label: br.label || 'Balai RT',
        actionText: 'Main Game',
        kind: 'balai_rt',
        targetId: 'balai_rt',
        x: br.x,
        z: br.z,
      });
    }

    // Placed ad / videotron inspection prompt
    for (const inst of this.host.getAdInstances()) {
      if (!inst.group.visible) continue;
      const s = inst.slot;
      consider(Math.hypot(px - s.x, pz - s.z), Math.max(4.5, s.width * 0.6 + 2.5), {
        id: `ad_slot_${s.id}`,
        label: s.title,
        actionText: s.kind === 'videotron' ? 'Info Videotron' : 'Info Iklan',
        kind: 'ad_info',
        targetId: s.id,
        x: s.x,
        z: s.z,
      });
    }

    // Nearby remote player prompt (private 1-on-1 speech bubble chat)
    for (const [id, entry] of this.host.entities.peerMeshes.entries()) {
      consider(Math.hypot(px - entry.curX, pz - entry.curZ), 5.6, {
        id: `peer_chat_${id}`,
        label: entry.name || 'Warga',
        actionText: 'Ngobrol',
        kind: 'peer',
        targetId: id,
        x: entry.curX,
        z: entry.curZ,
      });
    }

    return best ? (best as { dist: number; prompt: InteractionPrompt }).prompt : null;
  }
}

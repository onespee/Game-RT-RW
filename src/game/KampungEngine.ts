import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as SunCalc from 'suncalc';
import {
  AtmosphereParticlesHandle,
  buildSkyEnvironmentTexture,
  ColorGradeShader,
  createAtmosphereParticles,
  createSkyDome,
  SkyDomeHandle,
} from './atmosphere';
import {
  createHorizonMountains,
  HorizonDebugFrame,
  HorizonMountainsHandle,
} from './horizonTerrain';
import {
  AdSlot,
  AnyNpcId,
  BuildingKind,
  BuildingOverride,
  CharacterAppearance,
  FacilityDamage,
  FacilityLevels,
  GraphicsQuality,
  InteractionPrompt,
  LandmarkAnchor,
  MapDataset,
  MapRoad,
  PeerPlayer,
  RoleId,
  TerritoryPoint,
  WeatherCondition,
} from './types';
import { latLonToLocalMeters, MIN_BOUNDARY_POINTS } from './territory';
import { computeThreatReadiness, ROLES_BY_ID, ThreatReadiness } from './roles';
import { NPC_PROFILES } from './dialogues';
import {
  ASIA_MODEL_URLS,
  CatalogInstanceEntry,
  createAsiaPropGroup,
  createCatalogModelGroup,
  createInstancedCatalogBatch,
  disposeNonSharedResources,
  getCachedCatalogBaseSize,
  InstancedBuildingMeta,
} from './asiaAssets';
import {
  ALLEY_NON_CAR_MODELS,
  CAR_VEHICLE_MODELS,
  createAsiaVehicleSlot,
  createCustomVehicleSlot,
  type CustomTrafficVehicleSpec,
  inferStandardVehicleDimensions,
  MAIN_ROAD_NON_CAR_MODELS,
  MAX_ACTIVE_VEHICLES,
  type VehicleAssetHandle,
  type VehicleModelName,
} from './vehicleAssets';
import { getCatalogModel } from './modelCatalog';
import {
  buildCommercialBuilding,
  COMMERCIAL_META,
  isCommercialKind,
} from './commercialModels';
import { getTrafficScheduleInfo } from './dinoyoEnv';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  buildIndonesianHouse,
  buildIndonesianRuko,
  IndoInstanceCollector,
  IndoMaterialPool,
  pickHouseConfig,
  pickRukoConfig,
} from './indoBuildings';
import {
  applyGapuraWidthsToMouths,
  buildContinuousGangRibbonGeo,
  buildGangMouthApronGeo,
  classifyRoadKind,
  createHexPavingMaterial,
  detectGangMouths,
  GangMouth,
  GapuraFootprint,
  getMainRoadSideCutsForSegment,
  getTrotoarCutsForSegment,
  HexPavingResources,
  relocateFurnitureDistance,
  RoadSegRef,
  subtractCutIntervals,
} from './pavingAndApron';
import { applyAppearanceToCostume, appearanceSignature } from './appearance';
import {
  attachPresetAvatarToRig,
  AvatarLoadStatus,
  disposeUnusedPresetAssets,
  LOW_RAM_NPC_MAX_TEX_SIZE,
  LOW_RAM_PLAYER_MAX_TEX_SIZE,
  setLowMemoryCharCache,
} from './charPresets';
import { detectDeviceGraphicsProfile } from './deviceProfile';
import { audio, FootstepSurface } from './audio';
import { AdSlotInstance, attachVehicleAdWrap, buildAdSlotInstance } from './adRenderer';
import {
  buildBalaiRt,
  buildBillboard,
  buildBuildingLabelSprite,
  buildCat,
  buildCharacterRig,
  buildDamageMarkerSprite,
  buildDomeLandmark,
  buildFacilityBeautification,
  buildGapura,
  buildGotSpot,
  buildJembatan,
  buildJembatanPenyeberangan,
  buildJemuran,
  buildKerambaIkan,
  buildLandmarkZone,
  buildMallLandmark,
  buildMinimarket,
  buildMotorMatic,
  buildMusala,
  buildNpcGroup,
  buildPju,
  buildPortalGang,
  buildPoskamling,
  buildRiverStiltsFoundation,
  buildRoadLabelSprite,
  buildSidewalkBench,
  buildSidewalkBollard,
  buildSidewalkFlowerBox,
  buildStreetLamp,
  buildTanamanHias,
  buildTanamanSayur,
  buildTroublemakerRig,
  buildVehicleMesh,
  buildWarungMadura,
  buildWarungMbaSri,
  CharacterRig,
  createRiverTexture,
} from './models';
import {
  InstancedTreeSystem,
  pickTreeSpeciesFromSeed,
} from './treeSystem';
import {
  GardenPlantKind,
  InstancedGardenSystem,
} from './gardenSystem';
import {
  InstancedLitterSystem,
} from './litterSystem';

export interface ThreatEventPayload {
  type: 'spawned' | 'hit' | 'defeated' | 'escaped';
  kind: 'maling' | 'preman';
  reward?: number;
  heavy?: boolean;
}

export interface TrafficEventPayload {
  type: 'hit' | 'near_miss';
  vehicle: 'mobil' | 'motor';
}

export type SpeechBubbleAnchor =
  | { kind: 'player' }
  | { kind: 'npc'; id: string }
  | { kind: 'peer'; id: string };

export interface SpeechBubbleProjection {
  x: number;
  y: number;
  visible: boolean;
}

export interface EngineCallbacks {
  onPromptChange: (prompt: InteractionPrompt | null) => void;
  onTelemetry: (data: {
    x: number;
    z: number;
    yaw: number;
    sprinting: boolean;
    activeThreat: { kind: 'maling' | 'preman'; x: number; z: number } | null;
  }) => void;
  onContextLost: (lost: boolean) => void;
  onThreatEvent?: (event: ThreatEventPayload) => void;
  onTrafficEvent?: (event: TrafficEventPayload) => void;
  onFloodChange?: (status: {
    raining: boolean;
    flooded: boolean;
    hasRiver: boolean;
    totalDrains: number;
    connectedDrains: number;
  }) => void;
  onFpsUpdate?: (fps: number) => void;
  onPerfStats?: (stats: PerfDebugStats | null) => void;
  onGraphicsQualityAutoChange?: (quality: GraphicsQuality) => void;
  onAvatarLoadState?: (state: { status: 'idle' | AvatarLoadStatus; presetId: string | null }) => void;
  onHorizonDebugFrame?: (frame: HorizonDebugFrame | null) => void;
}

export interface PerfDebugStats {
  fps: number;
  frameMs: number;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  pixelRatio: number;
  usingComposer: boolean;
}

export interface EngineStateSync {
  screen: 'title' | 'playing' | 'summary';
  role: RoleId;
  appearance?: CharacterAppearance;
  minutes: number;
  kasRT01: number;
  gotCleaned: boolean[];
  rondaVisited: boolean[];
  jemuranDone: boolean;
  paketTaken: boolean;
  bolaDone: boolean;
  lampuDone: boolean;
  hasKeyItem: boolean;
  phoneOpen: boolean;
  phoneAlertPulse: boolean;
  dialogueNpcId: AnyNpcId | null;
  beaconTarget: { x: number; z: number; label: string } | null;
  needRolePickup: boolean;
  modalOpen?: boolean;
  weatherCondition?: WeatherCondition;
  cloudCover?: number;
  windKmh?: number;
  sunriseMinutes?: number;
  sunsetMinutes?: number;
  regionLat?: number;
  regionLon?: number;
  horizonDebug?: boolean;
  perfDebug?: boolean;
  debugOverrideCoords?: { lat: number; lon: number } | null;
  damagedFacilities?: FacilityDamage[];
  stolenProps?: string[];
  isRawan?: boolean;
  adSlots?: AdSlot[];
  headlampMode?: 'auto' | 'on' | 'off';
  dofEnabled?: boolean;
  hideBuildingLabels?: boolean;
  hideCharacterLabels?: boolean;
  charPreview?: boolean;
  graphicsQuality?: GraphicsQuality;
}

interface BoxCollider {
  kind: 'box';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  allowRoadPass?: boolean;
}

interface PolyCollider {
  kind: 'poly';
  points: Array<{ x: number; z: number }>;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  allowRoadPass?: boolean;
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

type WorldCollider = BoxCollider | PolyCollider;

function pointToSegmentDistSq(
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

function pointInPolygon(px: number, pz: number, poly: Array<{ x: number; z: number }>): boolean {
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

// Pre-allocated math helpers (zero GC inside animation loop)
const _vFwd = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vMove = new THREE.Vector3();
const _vCamTarget = new THREE.Vector3();
const _vCamDesired = new THREE.Vector3();
const _groundRayOrigin = new THREE.Vector3();
const _groundRayDir = new THREE.Vector3(0, -1, 0);
const _groundBoxTmp = new THREE.Box3();
const _groundNormalTmp = new THREE.Vector3();
const _groundMatTmp = new THREE.Matrix4();
const _groundInstMatTmp = new THREE.Matrix4();
const _skyMorning = new THREE.Color('#8ac4e6');
const _skyNoon = new THREE.Color('#73bce8');
const _skyEvening = new THREE.Color('#e6945d');
const _skyNight = new THREE.Color('#132038');
const _skyOvercastDay = new THREE.Color('#768594');
const _skyOvercastNight = new THREE.Color('#121a29');
const _skyRainDay = new THREE.Color('#b6c2ce');
const _skyRainNight = new THREE.Color('#0c1320');
const _skyTmp = new THREE.Color();

const _zenithMorning = new THREE.Color('#2c6eaa');
const _zenithNoon = new THREE.Color('#1e64b0');
const _zenithEvening = new THREE.Color('#3a3e73');
const _zenithNight = new THREE.Color('#060c1b');
const _zenithOvercastDay = new THREE.Color('#7c8b99');
const _zenithRainDay = new THREE.Color('#8e9dad');
const _zenithTmp = new THREE.Color();

const _groundDay = new THREE.Color('#5a6b48');
const _groundNight = new THREE.Color('#0f161f');
const _groundTmp = new THREE.Color();

const _cloudDay = new THREE.Color('#ffffff');
const _cloudEvening = new THREE.Color('#ffcca1');
const _cloudNight = new THREE.Color('#2a3954');
const _cloudRain = new THREE.Color('#ccd5de');
const _cloudShadowDay = new THREE.Color('#97aec4');
const _cloudShadowRain = new THREE.Color('#929fae');
const _cloudShadowNight = new THREE.Color('#0d1524');
const _cloudTmp = new THREE.Color();
const _cloudShadowTmp = new THREE.Color();

const _sunWarm = new THREE.Color('#fff4e0');
const _sunEvening = new THREE.Color('#ffad66');
const _sunNight = new THREE.Color('#a4c4f5');
const _sunTmp = new THREE.Color();

const _gradeTintDay = new THREE.Color('#fffdf8');
const _gradeTintEvening = new THREE.Color('#ffe8cf');
const _gradeTintRain = new THREE.Color('#e2ebf5');
const _gradeTintNight = new THREE.Color('#e4eeff');
const _gradeTintTmp = new THREE.Color();
const _gradeShadowDay = new THREE.Color('#132234');
const _gradeShadowNight = new THREE.Color('#142c47');
const _gradeShadowTmp = new THREE.Color();

const _hemiSkyDay = new THREE.Color('#87ceeb');
const _hemiSkyRain = new THREE.Color('#8ba3ba');
const _hemiSkyNight = new THREE.Color('#5a7db2');
const _hemiGroundDay = new THREE.Color('#d2b48c');
const _hemiGroundRain = new THREE.Color('#5c6066');
const _hemiGroundNight = new THREE.Color('#3b4358');
const _hemiSkyTmp = new THREE.Color();
const _hemiGroundTmp = new THREE.Color();

const _sunOffsetTmp = new THREE.Vector3(28, 34, 22);
const _sunDirTmp = new THREE.Vector3(0.5, 0.7, 0.4);
const _sunDirRealTmp = new THREE.Vector3(0.5, 0.7, 0.4);
const _moonDirRealTmp = new THREE.Vector3(-0.5, 0.5, -0.4);

export class KampungEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private envBucket = '';
  private textures: ProceduralTextures;
  private skyDome: SkyDomeHandle;
  private horizonMountains: HorizonMountainsHandle;
  private atmosphereParticles: AtmosphereParticlesHandle;
  private treeSystem: InstancedTreeSystem;
  private gardenSystem: InstancedGardenSystem;
  private litterSystem: InstancedLitterSystem;
  private hexPaving: HexPavingResources;
  private currentGangMouths: GangMouth[] = [];
  private currentGapuraSizes: Array<{
    x: number;
    z: number;
    spanDirX: number;
    spanDirZ: number;
    innerWidth: number;
  }> = [];
  private roadWidthOverrideIds = new Set<string>();
  private roadWidthGuideGroup = new THREE.Group();
  private activeGuideRoadId: string | null = null;
  private cloudDrift = 0;
  private sunCalcTimer = 999;
  private cachedSunAltDeg = 45;
  private cachedSunAzDeg = 90;
  private cachedMoonAltDeg = -20;
  private cachedMoonAzDeg = 270;
  private cachedMoonPhase = 0.5;
  private horizonDebugTimer = 0;
  private prevHorizonDebug = false;
  private prevPerfDebug = false;
  private perfDebugTimer = 0;
  private perfDebugAccumTime = 0;
  private perfDebugAccumFrames = 0;
  private lowFpsDowngradeAccum = 0;
  private lowFpsDowngradeCooldown = 6.0;
  private composer: EffectComposer | null = null;
  private bokehPass: BokehPass | null = null;
  private dofFocusCurrent = 11.5;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private steamGroup = new THREE.Group();
  private damageSmokeGroup = new THREE.Group();
  private steamParticles: Array<{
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
  }> = [];
  private damageSmokeParticles: Array<{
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
  }> = [];
  private isSoftwareGl: boolean;
  private isMobileDevice: boolean;
  private isLowRamMobile: boolean;
  private graphicsQuality: GraphicsQuality = 'sedang';
  private lodDistance = 145;
  private shadowFrustumHalf = 38;
  private shadowMapRes = 1024;
  private basePixelRatio = 1;
  private pixelRatioScale = 1;
  private emaFrameMs = 16.6;
  private perfBadAccum = 0;
  private perfGoodAccum = 0;
  private perfCooldown = 2.0;
  private fpsAccumTime = 0;
  private fpsAccumFrames = 0;
  private lodTimer = 0;
  private baseFov = 54;
  private currentFovOffset = 0;
  private playerMoveSpeedCurrent = 0;
  private playerTurnBank = 0;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private ambientLight: THREE.AmbientLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private playerFillLight: THREE.PointLight;
  private nightLightAnchors: Array<{
    x: number;
    y: number;
    z: number;
    color: number;
    distance: number;
    decay: number;
    scale: number;
  }> = [];
  private nightLightPool: THREE.PointLight[] = [];
  private nightPoolTimer = 0;
  private lastLampStateKey = '';
  private poolPickedIdx: number[] = [];
  private poolPickedDist: number[] = [];
  private lampBulbMats: THREE.MeshStandardMaterial[] = [];
  private lampBulbScales = new WeakMap<THREE.MeshStandardMaterial, number>();
  private windowMats: THREE.MeshStandardMaterial[] = [];
  private windowMatScales = new WeakMap<THREE.MeshStandardMaterial, number>();
  private indoMatPool!: IndoMaterialPool;
  private indoDetailGroups: Array<{
    group: THREE.Object3D;
    cx: number;
    cz: number;
    maxDistSq: number;
  }> = [];
  private indoLodTimer = 0;
  // Pooled & instanced exterior porch/gate/sign lights (17:30–05:30 schedule, minimal draw calls & GPU lights)
  private extGlowTex: THREE.CanvasTexture | null = null;
  private extBracketMat: THREE.MeshStandardMaterial | null = null;
  private extPostMat: THREE.MeshStandardMaterial | null = null;
  private extBulbMat: THREE.MeshStandardMaterial | null = null;
  private extSignMat: THREE.MeshStandardMaterial | null = null;
  private extGroundGlowMat: THREE.MeshBasicMaterial | null = null;
  private extWallGlowMat: THREE.MeshBasicMaterial | null = null;
  private extBracketGeo: THREE.BoxGeometry | null = null;
  private extCapGeo: THREE.CylinderGeometry | null = null;
  private extBulbGeo: THREE.SphereGeometry | null = null;
  private extPostGeo: THREE.BoxGeometry | null = null;
  private extGateCapGeo: THREE.BoxGeometry | null = null;
  private extSignBarGeo: THREE.BoxGeometry | null = null;
  private extGroundGlowGeo: THREE.PlaneGeometry | null = null;
  private extWallGlowGeo: THREE.PlaneGeometry | null = null;
  private extLightAnchors: Array<{ x: number; y: number; z: number; power: number }> = [];
  private extLightPool: THREE.PointLight[] = [];
  private extPoolTimer = 0;
  private extLastFactor = -1;
  private extBatches: Record<
    'bracket' | 'cap' | 'bulb' | 'post' | 'gateCap' | 'signBar' | 'groundGlow' | 'wallGlow',
    number[]
  > = {
    bracket: [],
    cap: [],
    bulb: [],
    post: [],
    gateCap: [],
    signBar: [],
    groundGlow: [],
    wallGlow: [],
  };
  private extParentDummy = new THREE.Object3D();
  private extChildDummy = new THREE.Object3D();
  private extMatTmp = new THREE.Matrix4();
  private roadArrowTex: THREE.CanvasTexture | null = null;
  private wetRoadMats: THREE.MeshPhysicalMaterial[] = [];
  private wetRoadBaseRoughness: number[] = [];
  private wetRoadBaseColors: THREE.Color[] = [];
  private riverWaterMat: THREE.MeshPhysicalMaterial | null = null;
  private grassTuftInstA: THREE.InstancedMesh | null = null;
  private grassTuftInstB: THREE.InstancedMesh | null = null;
  private grassTuftMaxCount = 0;
  private roadWetness = 0;
  private floodMesh: THREE.Mesh | null = null;
  private floodMat: THREE.MeshPhysicalMaterial | null = null;
  private floodLevel = 0;
  private floodActive = false;
  private lastFloodEmitKey = '';
  private drainageInfo = { hasRiver: false, totalDrains: 0, connectedDrains: 0 };
  private riverSegments: Array<{ ax: number; az: number; bx: number; bz: number; halfW: number }> = [];

  private worldGroup = new THREE.Group();
  private boundaryGroup = new THREE.Group();
  private boundary: TerritoryPoint[] = [];
  private peerGroup = new THREE.Group();
  private playerRig: CharacterRig | null = null;
  private playerRole: RoleId = 'bapak';
  private playerAppearance?: CharacterAppearance;
  private playerAppearanceSig = '';
  private founderId: string | null = null;
  private peerMeshes = new Map<
    string,
    {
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
  >();
  private npcRigs: Array<{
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
  }> = [];

  private gotTrashGroups: THREE.Group[] = [];
  private jemuranClothes: THREE.Group | null = null;
  private kentonganMesh: THREE.Mesh | null = null;
  private kentonganSwing = 0;
  private paketMesh: THREE.Mesh | null = null;
  private motor1Mesh: THREE.Object3D | null = null;
  private motor2Mesh: THREE.Object3D | null = null;
  private beaconGroup: THREE.Group;
  private beaconRing: THREE.Mesh;
  private beaconArrow: THREE.Mesh;
  private guideArrow: THREE.Group;
  private catGroup: THREE.Group;
  private catPhase = 0;

  private particles: Array<{
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    life: number;
  }> = [];

  private colliders: WorldCollider[] = [];
  private walkableRoadSegs: Array<{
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
  }> = [];
  private buildingObjects: THREE.Object3D[] = [];
  private walkableMeshes: THREE.Object3D[] = [];
  private walkableSurfaces: Array<{
    mesh: THREE.Object3D;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    maxY: number;
  }> = [];
  private groundCandidates: THREE.Object3D[] = [];
  private groundRaycaster = new THREE.Raycaster();
  private occlusionCandidates: THREE.Mesh[] = [];
  private occluders: Array<{
    root: THREE.Object3D;
    mats: Array<{ mat: THREE.Material; baseOpacity: number; baseTransparent: boolean }>;
    opacity: number;
    cx: number;
    cz: number;
    radius: number;
    meshes: THREE.Mesh[];
  }> = [];
  private blockedSet = new Set<THREE.Object3D>();
  private rayOrigin = new THREE.Vector3();
  private rayDir = new THREE.Vector3();
  private raySide = new THREE.Vector3();
  private rayUp = new THREE.Vector3(0, 1, 0);
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private selectionRing: THREE.Mesh | null = null;
  private selectionRingTimer = 0;
  private transformGroundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private transformPreview: {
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
  } | null = null;
  private map: MapDataset;
  private worldScale = 1;
  private overrides: Record<string, BuildingOverride> = {};
  private facilityLevels: FacilityLevels = {
    musala: 1,
    poskamling: 1,
    jalan: 1,
    penerangan: 1,
    gapura: 1,
  };

  // Player kinematics
  private playerX = 0;
  private playerY = 0;
  private playerZ = 4.5;
  private playerYaw = Math.PI;
  private walkTime = 0;
  private camYaw = 0;
  private camYawTarget = 0;
  private camPitch = 0.42;
  private camPitchTarget = 0.42;
  private camPitchOffset = 0;
  private camDist = 9.8;
  private camDistTarget = 9.8;
  private camMode: 'normal' | 'alley' = 'normal';
  private titleOrbit = 0;
  private charPreviewYaw = 0.2;
  private charPreviewYawTarget = 0.2;
  private charPreviewPitch = 0.08;
  private charPreviewPitchTarget = 0.08;
  private charPreviewDist = 3.85;
  private charPreviewDistTarget = 3.85;
  private charPreviewIdleTimer = 0;
  private prevCharPreview = false;
  private cinematic: {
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
  } = {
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
  private resizeObserver: ResizeObserver | null = null;

  // Inputs
  private joyX = 0;
  private joyY = 0;
  private keys = new Set<string>();
  private sprintHeld = false;

  // Combat & troublemaker state
  private punchTimer = 0;
  private slideTimer = 0;
  private slideDirX = 0;
  private slideDirZ = 1;
  private threatGroup = new THREE.Group();
  private threatSpawnCooldown = 62;
  private threatReadiness: ThreatReadiness = {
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
  private activeThreat: {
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
  } | null = null;

  // Weather rain streaks
  private rainLines: THREE.LineSegments | null = null;
  private rainPositions: Float32Array | null = null;
  private rainTotalCount = 0;

  // River & fish pond animation state
  private riverTex: THREE.CanvasTexture | null = null;
  private swimmingFish: Array<{
    mesh: THREE.Object3D;
    rx: number;
    rz: number;
    speed: number;
    phase: number;
  }> = [];

  // Traffic (mobil & motor on main roads / motor only on gang sedang)
  private trafficGroup = new THREE.Group();
  private trafficSegments: Array<{
    ax: number;
    az: number;
    bx: number;
    bz: number;
    dx: number;
    dz: number;
    len: number;
    allowCars: boolean;
    roadWidth: number;
  }> = [];
  private vehicles: Array<{
    kind: 'mobil' | 'motor';
    group: THREE.Group;
    headlightMat: THREE.MeshStandardMaterial;
    asset?: VehicleAssetHandle;
    segIdx: number;
    dir: 1 | -1;
    t: number;
    speed: number;
    laneOffset: number;
    x: number;
    z: number;
    yaw: number;
    hornCooldown: number;
    passSoundCooldown: number;
  }> = [];
  private parkedVehicleAssets: Array<{ handle: VehicleAssetHandle; x: number; z: number }> = [];
  private customTrafficVehicles: CustomTrafficVehicleSpec[] = [];
  private lastCustomTrafficSig = '';
  private playerHitCooldown = 0;
  private playerStaggerTimer = 0;
  private knockVx = 0;
  private knockVz = 0;

  // Spatial audio & footstep sync
  private baksoPos: { x: number; z: number } | null = null;
  private ambienceTimer = 0;
  private lastWalkStepIdx = 0;
  private cachedSurface: FootstepSurface = 'grass';

  // Damaged facilities floating badges
  private damageGroup = new THREE.Group();
  private lastDamageSig = '';
  private damageSprites: THREE.Sprite[] = [];
  private lastNightFactor = 0;
  private lastHideBuildingLabels: boolean | null = null;
  private lastHideCharacterLabels: boolean | null = null;
  private frameCaptureCb: ((canvas: HTMLCanvasElement) => void) | null = null;
  private pendingSnapshotCbs: Array<(canvas: HTMLCanvasElement) => void> = [];
  private speechUpdateCb: (() => void) | null = null;
  private readonly _bubbleVec3 = new THREE.Vector3();

  // Multi-slot Ads & Videotron LED screens
  private adGroup = new THREE.Group();
  private adInstances: AdSlotInstance[] = [];
  private vehicleWrapCleanups: Array<() => void> = [];
  private lastAdSig = '';
  private lastVehicleAdSig = '';
  private lastAdSlotsRef: AdSlot[] | undefined = undefined;
  private lastAdExpireCheck = 0;
  private lastAdVehicleCount = -1;
  private cachedPlacedSlots: AdSlot[] = [];
  private cachedVehicleSlots: AdSlot[] = [];
  private adTransformPreview: {
    slot: AdSlot;
    instance: AdSlotInstance;
    guideGroup: THREE.Group;
    ringMat: THREE.MeshBasicMaterial;
    hiddenAdId: string | null;
    prevCamDistTarget: number;
    prevCamPitch: number;
    focusDist: number;
  } | null = null;

  private state: EngineStateSync;
  private callbacks: EngineCallbacks;
  private lastPromptKey = '';
  private telemetryTimer = 0;
  private lastTelemetryKey = '';
  private occlusionTimer = 0;
  private lastCenterBlocked = false;

  constructor(
    container: HTMLElement,
    initialMap: MapDataset,
    initialState: EngineStateSync,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.map = this.expandMapForPlayability(initialMap);
    this.state = { ...initialState };
    this.playerRole = initialState.role;
    this.callbacks = callbacks;

    const deviceProfile = detectDeviceGraphicsProfile();
    this.isSoftwareGl = deviceProfile.isSoftwareGl;
    this.isMobileDevice = deviceProfile.isMobile;
    this.isLowRamMobile = deviceProfile.isLowRamMobile;
    setLowMemoryCharCache(this.isLowRamMobile);

    // Apply initial graphics quality preset early so renderer/composer match from frame 0
    this.graphicsQuality =
      initialState.graphicsQuality ??
      (this.isLowRamMobile ? 'rendah' : this.isMobileDevice ? 'sedang' : 'tinggi');
    const skipHeavyInit = this.isSoftwareGl || this.isLowRamMobile;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !skipHeavyInit,
      stencil: !this.isLowRamMobile,
      powerPreference: this.isLowRamMobile ? 'default' : 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    const maxPixelRatio = this.isSoftwareGl
      ? 1
      : this.isLowRamMobile && this.graphicsQuality === 'rendah'
        ? 0.85
        : this.graphicsQuality === 'rendah'
          ? 1
          : this.isMobileDevice
            ? 1.5
            : 2;
    this.basePixelRatio = Math.min(window.devicePixelRatio || 1, maxPixelRatio);
    this.renderer.setPixelRatio(this.basePixelRatio);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.graphicsQuality !== 'rendah';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || 390, container.clientHeight || 720);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#8ecae6');
    this.scene.fog = new THREE.Fog('#8ecae6', 105, 480);

    const initW = container.clientWidth || window.innerWidth || 390;
    const initH = container.clientHeight || window.innerHeight || 720;
    this.baseFov = this.computeCameraFov(initW, initH);
    this.camera = new THREE.PerspectiveCamera(
      this.baseFov,
      initW / initH,
      0.2,
      2000
    );

    // Dynamic sky-matched PMREM environment reflections
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    _sunDirTmp.set(28, 34, 22).normalize();
    this.envTarget = buildSkyEnvironmentTexture(
      this.pmrem,
      _zenithMorning,
      _skyMorning,
      _groundDay,
      _sunWarm,
      1.6,
      _sunDirTmp
    );
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.42;
    this.envBucket = 'morning';

    // Procedural HDRI-like Sky Dome + real-terrain 3-layer mountain horizon + atmospheric particles
    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome.mesh);
    this.horizonMountains = createHorizonMountains();
    this.scene.add(this.horizonMountains.group);
    this.atmosphereParticles = createAtmosphereParticles(
      this.isLowRamMobile ? 6 : this.isMobileDevice ? 12 : 24
    );
    this.scene.add(this.atmosphereParticles.points);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const texAniso = this.isLowRamMobile
      ? Math.min(2, maxAniso)
      : this.isMobileDevice
        ? Math.min(4, maxAniso)
        : Math.min(8, maxAniso);
    this.textures = createProceduralTextures(texAniso, { lowMem: this.isLowRamMobile });
    this.indoMatPool = new IndoMaterialPool(this.textures, texAniso);
    this.treeSystem = new InstancedTreeSystem(texAniso);
    this.treeSystem.setLodConfig({
      nearDist: this.isLowRamMobile ? 20 : 48,
      farDist: this.isLowRamMobile ? 72 : 175,
      castShadow: !this.isSoftwareGl && this.graphicsQuality !== 'rendah',
    });
    this.scene.add(this.treeSystem.group);
    this.scene.add(this.treeSystem.proxyGroup);
    this.gardenSystem = new InstancedGardenSystem(texAniso);
    this.gardenSystem.setConfig({
      maxDist: this.isLowRamMobile ? 14 : 30,
      densityRatio: this.isLowRamMobile ? 0.25 : 1.0,
    });
    this.scene.add(this.gardenSystem.group);
    this.litterSystem = new InstancedLitterSystem(texAniso);
    this.litterSystem.setConfig({
      maxDist: this.isLowRamMobile ? 18 : 40,
      densityRatio: this.isLowRamMobile ? 0.25 : 1.0,
    });
    this.scene.add(this.litterSystem.group);
    this.hexPaving = createHexPavingMaterial(this.isLowRamMobile ? Math.min(2, maxAniso) : Math.min(8, maxAniso), {
      lowMem: this.isLowRamMobile,
    });
    this.hexPaving.material.userData.__sharedCache = true;
    this.hexPaving.albedoTex.userData.__sharedCache = true;
    this.hexPaving.normalTex.userData.__sharedCache = true;

    // Tropical daylight rig (warm sunlight key + bright sky / warm ground bounce fill)
    this.ambientLight = new THREE.AmbientLight(0x9ab8e8, 0.1);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x87ceeb, 0xd2b48c, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4e0, 2.55);
    this.sunLight.position.set(28, 34, 22);
    this.shadowMapRes = this.isMobileDevice ? 1024 : 2048;
    this.shadowFrustumHalf = this.isMobileDevice ? 42 : 56;
    this.sunLight.shadow.mapSize.width = this.shadowMapRes;
    this.sunLight.shadow.mapSize.height = this.shadowMapRes;
    this.sunLight.shadow.radius = this.isMobileDevice ? 1.8 : 2.6;
    const d = this.shadowFrustumHalf;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    if (!this.isSoftwareGl && this.graphicsQuality !== 'rendah') {
      this.sunLight.castShadow = true;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle opposite rim/backlight for crisp architectural & character silhouette depth (zero shadows)
    this.rimLight = new THREE.DirectionalLight(0xa5d8ff, 0.42);
    this.rimLight.position.set(-24, 18, -22);
    this.scene.add(this.rimLight);

    // Soft cool-white fill hovering around player so character & path stay clear at night
    this.playerFillLight = new THREE.PointLight(0xdcebff, 0, 12.5, 1.55);
    this.playerFillLight.position.set(this.playerX, 2.7, this.playerZ);
    this.scene.add(this.playerFillLight);

    this.initExteriorLightResources();

    // Allocate GPU post-processing pipeline only when active (skips FBO VRAM on low-RAM/Rendah)
    if (this.shouldUsePostProcessing(this.graphicsQuality)) {
      this.ensurePostProcessing();
    }

    this.scene.add(this.worldGroup);
    this.scene.add(this.boundaryGroup);
    this.scene.add(this.peerGroup);
    this.scene.add(this.roadWidthGuideGroup);
    this.scene.add(this.threatGroup);
    this.scene.add(this.trafficGroup);
    this.scene.add(this.damageGroup);
    this.scene.add(this.steamGroup);
    this.scene.add(this.damageSmokeGroup);
    this.scene.add(this.adGroup);
    this.initRainSystem();

    // Active mission ground beacon
    this.beaconGroup = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(0.95, 1.32, 28);
    ringGeo.rotateX(-Math.PI / 2);
    this.beaconRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf2b705,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.beaconRing.position.y = 0.09;
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.45, 11.5, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf2b705,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    pillar.position.y = 5.75;

    // Floating inverted chevron/arrow high above the destination (visible over rooftops)
    this.beaconArrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.62, 1.3, 4),
      new THREE.MeshStandardMaterial({
        color: 0xf2b705,
        emissive: 0xf2b705,
        emissiveIntensity: 0.65,
        roughness: 0.25,
      })
    );
    this.beaconArrow.rotation.x = Math.PI;
    this.beaconArrow.position.y = 5.6;

    this.beaconGroup.add(this.beaconRing, pillar, this.beaconArrow);
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);

    // Compact semi-transparent 3D GPS Directional Arrow floating above the player's head
    this.guideArrow = new THREE.Group();
    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0xf2b705,
      emissive: 0xd99b00,
      emissiveIntensity: 0.36,
      roughness: 0.3,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.042, 0.28), arrowMat);
    shaft.position.z = 0.02;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.26, 4), arrowMat);
    head.rotation.x = Math.PI / 2;
    head.position.z = 0.27;
    shaft.renderOrder = 10;
    head.renderOrder = 10;
    this.guideArrow.add(shaft, head);
    this.guideArrow.visible = false;
    this.scene.add(this.guideArrow);

    // Cute wandering orange cat
    this.catGroup = buildCat();
    this.scene.add(this.catGroup);

    this.buildWorld();
    this.rebuildPlayer(this.playerRole);
    this.applyGraphicsQuality(this.graphicsQuality);

    if (!this.isSoftwareGl && !(this.isLowRamMobile && this.graphicsQuality === 'rendah')) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);

    this.tick();
  }

  private computeCameraFov(w: number, h: number): number {
    const aspect = w / Math.max(1, h);
    if (aspect >= 1) return 50;
    return THREE.MathUtils.clamp(52 + (1 - aspect) * 12, 52, 60);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = () => {
    this.callbacks.onContextLost(false);
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth || 390;
    const h = this.container.clientHeight || window.innerHeight || 720;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.baseFov = this.computeCameraFov(w, h);
    this.camera.fov = this.baseFov + this.currentFovOffset;
    this.camera.updateProjectionMatrix();
    const clampedPr = this.getTargetPixelRatio();
    this.renderer.setPixelRatio(clampedPr);
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(clampedPr);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(96, Math.floor(w * 0.35)),
        Math.max(96, Math.floor(h * 0.35))
      );
    }
  };

  private shouldUsePostProcessing(quality: GraphicsQuality): boolean {
    if (this.isSoftwareGl) return false;
    if (this.state.dofEnabled) return true;
    return quality !== 'rendah' && !this.isMobileDevice;
  }

  private ensurePostProcessing(): void {
    if (this.composer || this.isSoftwareGl) return;
    const cw = this.container.clientWidth || window.innerWidth || 390;
    const ch = this.container.clientHeight || window.innerHeight || 720;
    const composer = new EffectComposer(this.renderer);
    composer.setPixelRatio(this.getTargetPixelRatio());
    composer.setSize(cw, ch);
    composer.addPass(new RenderPass(this.scene, this.camera));

    // Optional Depth of Field (disabled by default to keep mobile FPS smooth)
    const bokehPass = new BokehPass(this.scene, this.camera, {
      focus: 11.5,
      aperture: 0.00018,
      maxblur: 0.006,
    });
    bokehPass.enabled = Boolean(this.state.dofEnabled);
    composer.addPass(bokehPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(96, Math.floor(cw * 0.35)), Math.max(96, Math.floor(ch * 0.35))),
      0.16,
      0.42,
      0.88
    );
    bloomPass.enabled = !this.isMobileDevice;
    composer.addPass(bloomPass);

    const gradePass = new ShaderPass(ColorGradeShader);
    composer.addPass(gradePass);
    composer.addPass(new OutputPass());

    this.composer = composer;
    this.bokehPass = bokehPass;
    this.bloomPass = bloomPass;
    this.gradePass = gradePass;
  }

  private getTargetPixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    const cap =
      this.graphicsQuality === 'rendah'
        ? this.isLowRamMobile
          ? 0.85
          : 1.0
        : this.graphicsQuality === 'sedang'
          ? 1.5
          : this.isMobileDevice
            ? 1.5
            : 2.0;
    return Math.min(2.0, Math.max(0.75, Math.min(dpr, cap) * this.pixelRatioScale));
  }

  public setGraphicsQuality(quality: GraphicsQuality) {
    if (this.graphicsQuality === quality) return;
    this.graphicsQuality = quality;
    this.pixelRatioScale = 1.0;
    this.lowFpsDowngradeAccum = 0;
    this.lowFpsDowngradeCooldown = 6.0;
    this.applyGraphicsQuality(quality);
  }

  private applyGraphicsQuality(quality: GraphicsQuality) {
    const useShadows = !this.isSoftwareGl && quality !== 'rendah';
    this.renderer.shadowMap.enabled = useShadows;
    this.sunLight.castShadow = useShadows;
    if (useShadows) {
      const nextRes =
        quality === 'tinggi' && !this.isMobileDevice
          ? 2048
          : 1024;
      const nextHalf =
        quality === 'tinggi'
          ? this.isMobileDevice
            ? 46
            : 58
          : 38;
      if (nextRes !== this.shadowMapRes || nextHalf !== this.shadowFrustumHalf) {
        this.shadowMapRes = nextRes;
        this.shadowFrustumHalf = nextHalf;
        this.sunLight.shadow.mapSize.set(nextRes, nextRes);
        this.sunLight.shadow.camera.left = -nextHalf;
        this.sunLight.shadow.camera.right = nextHalf;
        this.sunLight.shadow.camera.top = nextHalf;
        this.sunLight.shadow.camera.bottom = -nextHalf;
        this.sunLight.shadow.camera.updateProjectionMatrix();
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    this.renderer.shadowMap.needsUpdate = true;
    const ultraLight = this.isLowRamMobile && quality === 'rendah';
    this.lodDistance = ultraLight
      ? 72
      : quality === 'rendah'
        ? 95
        : quality === 'sedang' || this.isMobileDevice
          ? 145
          : 220;

    if (this.shouldUsePostProcessing(quality)) {
      this.ensurePostProcessing();
    }

    // Sync Tree, Garden (<= 30m), and Litter (<= 40m) LOD, density, distance, and shadow casting
    this.treeSystem.setLodConfig({
      nearDist: ultraLight ? 20 : quality === 'rendah' ? 28 : quality === 'sedang' ? 40 : 56,
      farDist: ultraLight ? 72 : quality === 'rendah' ? 95 : quality === 'sedang' ? 145 : 185,
      castShadow: useShadows,
    });
    this.gardenSystem.setConfig({
      maxDist: ultraLight ? 14 : quality === 'rendah' ? 20 : quality === 'sedang' ? 26 : 30,
      densityRatio: ultraLight
        ? 0.25
        : quality === 'rendah'
          ? 0.45
          : quality === 'sedang' || this.isMobileDevice
            ? 0.75
            : 1.0,
    });
    this.litterSystem.setConfig({
      maxDist: ultraLight ? 18 : quality === 'rendah' ? 25 : quality === 'sedang' ? 32 : 40,
      densityRatio: ultraLight
        ? 0.25
        : quality === 'rendah'
          ? 0.5
          : quality === 'sedang' || this.isMobileDevice
            ? 0.8
            : 1.0,
    });

    // Scale instanced grass tufts count smoothly with zero rebuild (legacy fallback if present)
    if (this.grassTuftMaxCount > 0) {
      const ratio = quality === 'rendah' ? 0.3 : quality === 'sedang' ? 0.65 : 1.0;
      const nextCount = Math.max(0, Math.round(this.grassTuftMaxCount * ratio));
      if (this.grassTuftInstA) this.grassTuftInstA.count = nextCount;
      if (this.grassTuftInstB) this.grassTuftInstB.count = nextCount;
    }

    // Scale rain streak draw count
    if (this.rainLines && this.rainTotalCount > 0) {
      const ratio = quality === 'rendah' ? 0.42 : quality === 'sedang' ? 0.72 : 1.0;
      this.rainLines.geometry.setDrawRange(0, Math.max(20, Math.round(this.rainTotalCount * ratio)) * 2);
    }

    const pr = this.getTargetPixelRatio();
    this.renderer.setPixelRatio(pr);
    if (this.composer) {
      this.composer.setPixelRatio(pr);
    }
    this.handleResize();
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

  public triggerPunch() {
    if (this.punchTimer > 0.05 || this.slideTimer > 0.08) return;
    if (
      this.state.screen !== 'playing' ||
      this.state.dialogueNpcId ||
      this.state.phoneOpen ||
      this.state.modalOpen
    ) {
      return;
    }
    this.punchTimer = 0.36;
    const fx = Math.sin(this.playerYaw);
    const fz = Math.cos(this.playerYaw);
    this.triggerBurst(this.playerX + fx * 0.9, 1.35, this.playerZ + fz * 0.9, 0xfef08a, 5);
    this.checkThreatHit(2.85, 1, false);
  }

  public triggerSlide() {
    if (this.slideTimer > 0.08) return;
    if (
      this.state.screen !== 'playing' ||
      this.state.dialogueNpcId ||
      this.state.phoneOpen ||
      this.state.modalOpen
    ) {
      return;
    }
    this.slideTimer = 0.56;
    this.slideDirX = Math.sin(this.playerYaw);
    this.slideDirZ = Math.cos(this.playerYaw);
    this.triggerBurst(this.playerX, 0.25, this.playerZ, 0xd6d3d1, 8);
    this.checkThreatHit(3.45, 2, true);
  }

  public spawnTroublemaker(forcedKind?: 'maling' | 'preman') {
    if (this.activeThreat) {
      // Guide player to existing troublemaker
      this.callbacks.onThreatEvent?.({ type: 'spawned', kind: this.activeThreat.kind });
      return;
    }
    if (!forcedKind && !this.threatReadiness.canSpawnMaling && !this.threatReadiness.canSpawnPreman) {
      return;
    }
    const kind: 'maling' | 'preman' =
      forcedKind ??
      (this.threatReadiness.canSpawnPreman
        ? Math.random() < 0.52
          ? 'maling'
          : 'preman'
        : 'maling');
    const built = buildTroublemakerRig(kind, this.textures);
    let sx = this.playerX + Math.cos(Math.random() * Math.PI * 2) * 14;
    let sz = this.playerZ + Math.sin(Math.random() * Math.PI * 2) * 14;
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const cx = this.playerX + Math.cos(ang) * 14;
      const cz = this.playerZ + Math.sin(ang) * 14;
      if (!this.collidersCheckSlide(cx, cz)) {
        sx = cx;
        sz = cz;
        break;
      }
    }
    const spawnY = this.sampleWalkableGroundY(sx, sz, 0, 0.8);
    built.rig.root.position.set(sx, spawnY, sz);
    this.threatGroup.add(built.rig.root);
    built.marker.visible = !this.state.hideCharacterLabels;
    this.activeThreat = {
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
    this.callbacks.onThreatEvent?.({ type: 'spawned', kind });
  }

  private clearActiveThreat() {
    if (!this.activeThreat) return;
    this.threatGroup.remove(this.activeThreat.rig.root);
    this.activeThreat.marker.material.map?.dispose();
    this.activeThreat.marker.material.dispose();
    this.activeThreat = null;
  }

  private checkThreatHit(range: number, dmg: number, knockdown: boolean) {
    const t = this.activeThreat;
    if (!t) return;
    const dist = Math.hypot(t.x - this.playerX, t.z - this.playerZ);
    if (dist > range) return;

    t.hp -= dmg;
    t.hitFlash = 0.25;
    const dx = t.x - this.playerX;
    const dz = t.z - this.playerZ;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const push = knockdown ? 7.5 : 4.2;
    t.vx = (dx / len) * push;
    t.vz = (dz / len) * push;
    if (knockdown) {
      t.stunTimer = 2.2;
    }
    this.triggerBurst(t.x, 1.35, t.z, knockdown ? 0x38bdf8 : 0xef4444, knockdown ? 14 : 10);

    if (t.hp <= 0) {
      const kind = t.kind;
      const reward = kind === 'preman' ? 35000 : 25000;
      this.triggerBurst(t.x, 1.2, t.z, 0xf2b705, 18);
      this.clearActiveThreat();
      this.threatSpawnCooldown = this.threatReadiness.hasPoskamling
        ? 68 + Math.random() * 24
        : 48 + Math.random() * 18;
      this.callbacks.onThreatEvent?.({ type: 'defeated', kind, reward, heavy: knockdown });
    } else {
      this.callbacks.onThreatEvent?.({ type: 'hit', kind: t.kind, heavy: knockdown });
    }
  }

  public rotateCamera(deltaYaw: number, deltaPitch: number) {
    if (this.state.screen === 'title' && this.state.charPreview) {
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
    if (this.state.screen === 'title' && this.state.charPreview) {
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
    const activeFocus = this.transformPreview?.focusDist ?? this.adTransformPreview?.focusDist;
    const maxDist = activeFocus ? Math.max(38, activeFocus * 2.4) : 26.0;
    const minDist = activeFocus ? 5.5 : 4.8;
    this.camDistTarget = THREE.MathUtils.clamp(this.camDistTarget + deltaDist, minDist, maxDist);
    if (this.transformPreview) {
      this.transformPreview.focusDist = this.camDistTarget;
    } else if (this.adTransformPreview) {
      this.adTransformPreview.focusDist = this.camDistTarget;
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

  public getCanvasElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public setFrameCaptureCallback(cb: ((canvas: HTMLCanvasElement) => void) | null) {
    this.frameCaptureCb = cb;
  }

  public setSpeechUpdateCallback(cb: (() => void) | null) {
    this.speechUpdateCb = cb;
  }

  public getPeerDistance(peerId: string): number | null {
    const entry = this.peerMeshes.get(peerId);
    if (!entry) return null;
    return Math.hypot(entry.curX - this.playerX, entry.curZ - this.playerZ);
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
      wx = this.playerX;
      wy = this.playerY + 2.25;
      wz = this.playerZ;
      found = true;
    } else if (anchor.kind === 'npc') {
      const npc = this.npcRigs.find((n) => n.id === anchor.id);
      if (npc) {
        wx = npc.x;
        wy = npc.y + 2.25;
        wz = npc.z;
        found = true;
      }
    } else if (anchor.kind === 'peer') {
      const peer = this.peerMeshes.get(anchor.id);
      if (peer) {
        wx = peer.curX;
        wy = peer.curY + 2.25;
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
    v.project(this.camera);
    if (v.z < -1 || v.z > 1) {
      out.visible = false;
      return out;
    }
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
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

  public captureNextFrame(cb: (canvas: HTMLCanvasElement) => void) {
    this.pendingSnapshotCbs.push(cb);
  }

  public setCinematicMode(next: Partial<CinematicShotConfig> & { active: boolean }) {
    const wasActive = this.cinematic.active;
    const prevShot = this.cinematic.shot;
    const prevLock = this.cinematic.lockAnchor;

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
      this.cinematic.anchorX = this.playerX;
      this.cinematic.anchorY = this.playerY;
      this.cinematic.anchorZ = this.playerZ;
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
      this.cinematic.anchorX = this.playerX;
      this.cinematic.anchorY = this.playerY;
      this.cinematic.anchorZ = this.playerZ;
    }
  }

  public restartCinematicShot() {
    this.cinematic.time = 0;
    if (!this.cinematic.lockAnchor) {
      this.cinematic.baseYaw = this.camYaw;
    }
  }

  public lockCinematicAnchorToPlayer() {
    this.cinematic.anchorX = this.playerX;
    this.cinematic.anchorY = this.playerY;
    this.cinematic.anchorZ = this.playerZ;
    this.cinematic.baseYaw = this.camYaw;
  }

  private isFlatSurfaceTarget(id: string): boolean {
    return id.startsWith('road_') || id === 'starter_plaza';
  }

  private flashSelectionRing(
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
      this.scene.add(this.selectionRing);
    }
    let radius = 2.0;
    if (centerOverride) {
      radius = Math.max(1.2, Math.min(26, centerOverride.radius));
      this.selectionRing.position.set(centerOverride.x, 0.14, centerOverride.z);
    } else {
      const box = new THREE.Box3().setFromObject(obj);
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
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
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const proj = new THREE.Vector3();
    const box = new THREE.Box3();
    const center = new THREE.Vector3();
    let best: { root: THREE.Object3D; id: string; label: string; kind: BuildingKind } | null = null;
    let bestScore = Infinity;

    for (const obj of this.buildingObjects) {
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
      const distCam = center.distanceTo(this.camera.position);
      if (distCam > 240) continue;
      proj.copy(center).project(this.camera);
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
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.near = 0;
    this.raycaster.far = Infinity;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.buildingObjects, true);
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
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.near = 0;
    this.raycaster.far = Infinity;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.buildingObjects, true);
    for (const hit of hits) {
      const target = this.extractTargetFromHit(hit.object, hit.instanceId);
      if (!target || !target.id.startsWith('road_')) continue;
      const rawId = target.id.slice(5);
      const road = this.map.roads.find((r) => r.id === rawId || `road_${r.id}` === target.id);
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
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.near = 0;
    this.raycaster.far = Infinity;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.buildingObjects, true);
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
    const b = this.map.buildings.find((item) => item.id === input.buildingId);
    if (!b) return null;

    const poly0 = b.polygon[0];
    const poly1 = b.polygon[1];
    const poly2 = b.polygon[2];
    const edgeW = poly0 && poly1 ? Math.hypot(poly1.x - poly0.x, poly1.z - poly0.z) : input.fallbackWidth ?? 6;
    const edgeD = poly1 && poly2 ? Math.hypot(poly2.x - poly1.x, poly2.z - poly1.z) : input.fallbackDepth ?? 6;
    const width = Math.max(0.8, edgeW);
    const depth = Math.max(0.8, edgeD);
    const height = Math.max(1.0, b.height || input.fallbackHeight || 4.0);
    const origRotY =
      poly0 && poly1 ? -Math.atan2(poly1.z - poly0.z, poly1.x - poly0.x) : -(input.rotDeg * Math.PI) / 180;
    const normDeg = (((-origRotY * 180) / Math.PI) % 360 + 360) % 360;

    // Gather matching top-level world objects (including river stilts, decor, labels & host groups)
    const objects: Array<{ obj: THREE.Object3D; baseMatrix: THREE.Matrix4; origAutoUpdate: boolean }> = [];
    for (const child of this.worldGroup.children) {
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
    this.worldGroup.traverse((node) => {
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
    this.scene.add(guideGroup);

    const footprintSpan = Math.max(width, depth, height * 0.9);
    const focusDist = THREE.MathUtils.clamp(footprintSpan * 1.9 + 8.5, 13.5, 36.0);
    const prevCamDistTarget = this.camDistTarget;
    const prevCamPitch = this.camPitchTarget;
    this.camDistTarget = focusDist;
    this.camPitchTarget = Math.max(this.camPitchTarget, 0.58);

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
      worldScale: this.worldScale || 1,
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

    this.scene.remove(tp.guideGroup);
    disposeNonSharedResources(tp.guideGroup);
    this.camDistTarget = tp.prevCamDistTarget;
    this.camPitchTarget = tp.prevCamPitch;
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
    this.scene.add(instance.group);

    // Hide existing saved instance with same ID while dragging
    let hiddenAdId: string | null = null;
    for (const existing of this.adInstances) {
      if (existing.slot.id === safeSlot.id && safeSlot.id && !safeSlot.id.startsWith('draft_')) {
        existing.group.visible = false;
        hiddenAdId = safeSlot.id;
      }
    }

    const { group: guideGroup, ringMat } = this.buildAdGuideGroup(safeSlot.width);
    guideGroup.position.set(safeSlot.x, 0, safeSlot.z);
    guideGroup.rotation.y = safeSlot.rotY;
    this.scene.add(guideGroup);

    const prevCamDistTarget = this.camDistTarget;
    const prevCamPitch = this.camPitchTarget;
    const focusDist = Math.max(10.5, Math.min(26, safeSlot.width * 1.9 + 6));
    this.camDistTarget = focusDist;
    this.camPitchTarget = 0.42;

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
      this.scene.remove(ap.instance.group);
      ap.instance.dispose();
      const rebuilt = buildAdSlotInstance(ap.slot);
      this.scene.add(rebuilt.group);
      ap.instance = rebuilt;

      this.scene.remove(ap.guideGroup);
      disposeNonSharedResources(ap.guideGroup);
      const { group: newGuide, ringMat: newRingMat } = this.buildAdGuideGroup(ap.slot.width);
      this.scene.add(newGuide);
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

    this.scene.remove(ap.instance.group);
    ap.instance.dispose();
    this.scene.remove(ap.guideGroup);
    disposeNonSharedResources(ap.guideGroup);

    if (ap.hiddenAdId) {
      for (const existing of this.adInstances) {
        if (existing.slot.id === ap.hiddenAdId) {
          existing.group.visible = true;
        }
      }
    }

    this.camDistTarget = ap.prevCamDistTarget;
    this.camPitchTarget = ap.prevCamPitch;
  }

  public screenPointToGround(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.near = 0;
    this.raycaster.far = Infinity;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.transformGroundPlane, hit)) return null;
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

  private getRoadWidthMultiplier(kind: string, isScaled: boolean): number {
    if (kind === 'trunk' || kind === 'primary' || kind === 'secondary' || kind === 'jalan_raya') {
      return isScaled ? 1.5 : 1.25;
    }
    if (kind === 'tertiary') return isScaled ? 1.35 : 1.2;
    if (kind === 'trotoar') return isScaled ? 1.2 : 1.05;
    if (kind === 'saluran_air') return isScaled ? 1.15 : 1.0;
    if (kind === 'sungai') return isScaled ? 1.3 : 1.1;
    if (
      kind === 'gang_kecil' ||
      kind === 'service' ||
      kind === 'living_street' ||
      kind === 'footway' ||
      kind === 'path' ||
      kind === 'pedestrian' ||
      kind === 'alley'
    ) {
      return isScaled ? 1.12 : 1.0;
    }
    return isScaled ? 1.15 : 1.0;
  }

  private computeExpandedRoadWidth(
    r: MapRoad,
    isScaled: boolean,
    isExplicitlyResized: boolean
  ): number {
    const k = r.kind;
    const mult = this.getRoadWidthMultiplier(k, isScaled);
    if (isExplicitlyResized) {
      const minW = k === 'saluran_air' ? 0.8 : 1.5;
      const maxW = k === 'sungai' ? 22.0 : 20.0;
      return Math.min(maxW, Math.max(minW, r.width * mult));
    }
    if (k === 'trunk' || k === 'primary' || k === 'secondary' || k === 'jalan_raya') {
      return Math.min(18.0, Math.max(13.0, r.width * mult));
    }
    if (k === 'tertiary') {
      return Math.min(13.5, Math.max(9.6, r.width * mult));
    }
    if (k === 'trotoar') {
      return Math.min(4.8, Math.max(2.0, r.width * mult));
    }
    if (k === 'saluran_air') {
      return Math.min(4.5, Math.max(1.2, r.width * mult));
    }
    if (k === 'sungai') {
      return Math.min(18.0, Math.max(4.0, r.width * mult));
    }
    if (
      k === 'gang_kecil' ||
      k === 'service' ||
      k === 'living_street' ||
      k === 'footway' ||
      k === 'path' ||
      k === 'pedestrian' ||
      k === 'alley'
    ) {
      return Math.min(4.6, Math.max(3.2, r.width * mult));
    }
    return Math.min(6.8, Math.max(4.8, r.width * mult));
  }

  private expandMapForPlayability(raw: MapDataset): MapDataset {
    // Expand tight real-world kampung alleys in 3D space while keeping Google Maps/OSM 1:1 accurate
    const isScaled = raw.source === 'osm_live' || raw.source === 'custom_empty';
    const scale = isScaled ? 1.55 : 1;
    const footprintScale = raw.source === 'osm_live' ? 0.78 : 1;
    this.worldScale = scale;

    const roads = raw.roads.map((r) => {
      const isExplicitlyResized =
        r.id.startsWith('cr_') || this.roadWidthOverrideIds.has(r.id);
      const width = this.computeExpandedRoadWidth(r, isScaled, isExplicitlyResized);
      return {
        ...r,
        width,
        points: r.points.map((p) => ({ x: p.x * scale, z: p.z * scale })),
      };
    });

    const buildings = raw.buildings.map((b) => {
      const cx = b.cx * scale;
      const cz = b.cz * scale;
      const ov = this.overrides[b.id];
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const p of b.polygon) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
      }
      const maxPolySpan = b.polygon.length > 0 ? Math.max(maxX - minX, maxZ - minZ) : 0;
      const labelHint = `${ov?.label ?? ''} ${b.name ?? ''} ${ov?.style ?? ''}`.toLowerCase();
      // Only expand UNISMA / giant campus buildings (>=45m) 1:1 with the 1.55x world so neighboring shops stay aligned
      const isUnismaCampus =
        b.id.startsWith('cb_') &&
        (ov?.kind === 'unisma' || labelHint.includes('unisma') || maxPolySpan >= 45);
      const fpScale = isUnismaCampus ? scale : b.landmarkType ? 1.0 : footprintScale;
      const height = isUnismaCampus ? b.height * scale : b.height;
      return {
        ...b,
        cx,
        cz,
        height,
        polygon: b.polygon.map((p) => ({
          x: cx + (p.x - b.cx) * fpScale,
          z: cz + (p.z - b.cz) * fpScale,
        })),
      };
    });

    const anchors = { ...raw.anchors };
    (Object.keys(anchors) as Array<keyof MapDataset['anchors']>).forEach((k) => {
      const a = anchors[k];
      anchors[k] = { ...a, x: a.x * scale, z: a.z * scale };
    });

    return {
      ...raw,
      radius: raw.radius * scale,
      roads,
      buildings,
      anchors,
    };
  }

  private rebuildWorldPreservingPlayer() {
    const savedRoot = this.playerRig?.root ?? null;
    if (savedRoot && savedRoot.parent) {
      savedRoot.parent.remove(savedRoot);
    }
    this.buildWorld();
    if (this.playerRig && savedRoot) {
      const nextY = this.sampleWalkableGroundY(this.playerX, this.playerZ, this.playerY, 0.8);
      this.playerY = Number.isFinite(nextY) ? Math.max(0, nextY) : 0;
      savedRoot.position.set(this.playerX, this.playerY, this.playerZ);
      savedRoot.rotation.y = this.playerYaw;
      savedRoot.visible = true;
      this.worldGroup.add(savedRoot);
    } else {
      this.rebuildPlayer(this.playerRole);
    }
    if (this.activeGuideRoadId) {
      this.rebuildRoadWidthGuide(this.activeGuideRoadId);
    }
  }

  public updateMap(
    nextMap: MapDataset,
    nextOverrides?: Record<string, BuildingOverride>,
    explicitRoadWidthIds?: string[]
  ) {
    if (explicitRoadWidthIds) {
      this.roadWidthOverrideIds = new Set(explicitRoadWidthIds);
    }
    if (nextOverrides) this.overrides = { ...nextOverrides };
    this.map = this.expandMapForPlayability(nextMap);
    this.rebuildWorldPreservingPlayer();
    this.rebuildBoundaryVisuals();
  }

  public getRawRoadWidthFromDisplayed(kind: string, displayedWidth: number): number {
    const isScaled = this.map.source === 'osm_live' || this.map.source === 'custom_empty';
    const mult = this.getRoadWidthMultiplier(kind, isScaled);
    const minW = kind === 'saluran_air' ? 0.8 : 1.5;
    return Math.round(Math.min(14, Math.max(minW, displayedWidth / mult)) * 10) / 10;
  }

  public getSuggestedGapuraWidthForRoad(roadId: string): number | null {
    const rawId = roadId.startsWith('road_') ? roadId.slice(5) : roadId;
    const road = this.map.roads.find((r) => r.id === rawId);
    if (!road || road.points.length < 2 || this.currentGapuraSizes.length === 0) return null;

    let bestDist = Infinity;
    let bestInner = -1;
    const maxDist = Math.max(5.0, road.width * 0.75 + 2.8);

    for (const g of this.currentGapuraSizes) {
      for (let i = 0; i < road.points.length - 1; i++) {
        const a = road.points[i];
        const b = road.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const lenSq = dx * dx + dz * dz;
        if (lenSq < 1e-6) continue;
        const t = Math.max(0, Math.min(1, ((g.x - a.x) * dx + (g.z - a.z) * dz) / lenSq));
        const px = a.x + dx * t;
        const pz = a.z + dz * t;
        const d = Math.hypot(g.x - px, g.z - pz);
        if (d <= maxDist && d < bestDist) {
          bestDist = d;
          bestInner = g.innerWidth;
        }
      }
    }
    if (bestInner <= 0) return null;
    return this.getRawRoadWidthFromDisplayed(road.kind, bestInner);
  }

  public setRoadWidthGuide(roadId: string | null) {
    this.activeGuideRoadId = roadId ? (roadId.startsWith('road_') ? roadId.slice(5) : roadId) : null;
    if (!this.activeGuideRoadId) {
      this.clearGroup(this.roadWidthGuideGroup);
      return;
    }
    this.rebuildRoadWidthGuide(this.activeGuideRoadId);
  }

  private rebuildRoadWidthGuide(rawId: string) {
    this.clearGroup(this.roadWidthGuideGroup);
    const road = this.map.roads.find((r) => r.id === rawId);
    if (!road || road.points.length < 2) return;
    const halfW = road.width * 0.5;
    const edgeMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const tickMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const stripH = 0.14;
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.1) continue;
      const ux = dx / len;
      const uz = dz / len;
      const nx = -uz;
      const nz = ux;
      const midX = (a.x + b.x) * 0.5;
      const midZ = (a.z + b.z) * 0.5;
      const angle = Math.atan2(dx, dz);

      for (const side of [-1, 1]) {
        const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.16, len), edgeMat);
        edge.rotation.order = 'YXZ';
        edge.rotation.y = angle;
        edge.rotation.x = -Math.PI / 2;
        edge.position.set(midX + nx * side * halfW, stripH, midZ + nz * side * halfW);
        edge.renderOrder = 18;
        this.roadWidthGuideGroup.add(edge);
      }

      const tickCount = Math.floor(len / 2.2);
      for (let t = 0; t <= tickCount; t++) {
        const dist = Math.min(len, t * 2.2);
        const tx = a.x + ux * dist;
        const tz = a.z + uz * dist;
        const tick = new THREE.Mesh(new THREE.PlaneGeometry(road.width, 0.06), tickMat);
        tick.rotation.order = 'YXZ';
        tick.rotation.y = angle;
        tick.rotation.x = -Math.PI / 2;
        tick.position.set(tx, stripH - 0.005, tz);
        tick.renderOrder = 17;
        this.roadWidthGuideGroup.add(tick);
      }
    }
  }

  public updateRoadWidthPreview(roadId: string, rawWidth: number): boolean {
    const rawId = roadId.startsWith('road_') ? roadId.slice(5) : roadId;
    const idx = this.map.roads.findIndex((r) => r.id === rawId);
    if (idx === -1) return false;
    const isScaled = this.map.source === 'osm_live' || this.map.source === 'custom_empty';
    const prev = this.map.roads[idx];
    const minW = prev.kind === 'saluran_air' ? 0.8 : 1.5;
    const clampedRaw = Math.round(Math.min(14, Math.max(minW, rawWidth)) * 10) / 10;
    const nextWidth = this.computeExpandedRoadWidth({ ...prev, width: clampedRaw }, isScaled, true);
    if (Math.abs(prev.width - nextWidth) < 0.01) {
      if (this.activeGuideRoadId !== rawId) this.setRoadWidthGuide(rawId);
      return true;
    }
    const nextRoads = [...this.map.roads];
    nextRoads[idx] = { ...prev, width: nextWidth };
    this.roadWidthOverrideIds.add(rawId);
    this.activeGuideRoadId = rawId;
    this.map = { ...this.map, roads: nextRoads };
    this.rebuildWorldPreservingPlayer();
    return true;
  }

  public updateBoundary(boundary?: TerritoryPoint[] | null) {
    this.boundary =
      Array.isArray(boundary) && boundary.length >= MIN_BOUNDARY_POINTS
        ? boundary.map((p) => ({ lat: p.lat, lon: p.lon }))
        : [];
    this.rebuildBoundaryVisuals();
  }

  private rebuildBoundaryVisuals() {
    const disposedGeo = new Set<THREE.BufferGeometry>();
    const disposedMat = new Set<THREE.Material>();
    this.boundaryGroup.traverse((obj) => {
      const m = obj as THREE.Mesh | THREE.Line;
      if (m.geometry && !disposedGeo.has(m.geometry)) {
        disposedGeo.add(m.geometry);
        m.geometry.dispose();
      }
      if (m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          if (!disposedMat.has(mat)) {
            disposedMat.add(mat);
            mat.dispose();
          }
        }
      }
    });
    this.clearGroup(this.boundaryGroup);
    if (this.boundary.length < MIN_BOUNDARY_POINTS) return;

    const scale = this.worldScale || 1;
    const origin = this.map.center;
    const pts = this.boundary.map((pt) => {
      const local = latLonToLocalMeters(pt, origin);
      return new THREE.Vector3(local.x * scale, 0.11, local.z * scale);
    });

    // Subtle glowing gold ground border line
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xf2b705,
      transparent: true,
      opacity: 0.72,
    });
    const loop = new THREE.LineLoop(lineGeo, lineMat);
    this.boundaryGroup.add(loop);

    // Thin translucent ground ribbon along each edge for readability from street angle
    const ribbonMat = new THREE.MeshBasicMaterial({
      color: 0xf2b705,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const len = a.distanceTo(b);
      if (len < 0.2) continue;
      const stripGeo = new THREE.PlaneGeometry(len, 0.24);
      const strip = new THREE.Mesh(stripGeo, ribbonMat);
      strip.rotation.x = -Math.PI / 2;
      strip.rotation.z = -Math.atan2(b.z - a.z, b.x - a.x);
      strip.position.set((a.x + b.x) / 2, 0.045, (a.z + b.z) / 2);
      this.boundaryGroup.add(strip);
    }

    // Corner stakes (patok batas)
    const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.9, 10);
    const capGeo = new THREE.CylinderGeometry(0.135, 0.135, 0.18, 10);
    const postMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.7,
      metalness: 0.15,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xf2b705,
      emissive: 0x6b4e00,
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.3,
    });
    for (const p of pts) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(p.x, 0.45, p.z);
      post.castShadow = false;
      this.boundaryGroup.add(post);

      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(p.x, 0.92, p.z);
      this.boundaryGroup.add(cap);
    }
  }

  public setBuildingOverrides(nextOverrides: Record<string, BuildingOverride>) {
    this.overrides = { ...nextOverrides };
    this.buildWorld();
    this.rebuildPlayer(this.playerRole);
  }

  public updateFacilityLevels(levels: FacilityLevels) {
    const next: FacilityLevels = {
      musala: Math.max(1, Math.min(3, Math.floor(levels.musala || 1))),
      poskamling: Math.max(1, Math.min(3, Math.floor(levels.poskamling || 1))),
      jalan: Math.max(1, Math.min(3, Math.floor(levels.jalan || 1))),
      penerangan: Math.max(1, Math.min(3, Math.floor(levels.penerangan || 1))),
      gapura: Math.max(1, Math.min(3, Math.floor(levels.gapura || 1))),
    };
    const prev = this.facilityLevels;
    if (
      prev.musala === next.musala &&
      prev.poskamling === next.poskamling &&
      prev.jalan === next.jalan &&
      prev.penerangan === next.penerangan &&
      prev.gapura === next.gapura
    ) {
      return;
    }
    this.facilityLevels = next;
    this.buildWorld();
    this.rebuildPlayer(this.playerRole);
  }

  public syncState(next: EngineStateSync) {
    const roleChanged = next.role !== this.playerRole;
    const nextAppSig = appearanceSignature(next.appearance);
    const appChanged = nextAppSig !== this.playerAppearanceSig;
    const nowFrozen =
      next.screen !== 'playing' ||
      next.dialogueNpcId !== null ||
      next.phoneOpen ||
      Boolean(next.modalOpen);
    if (nowFrozen) {
      this.joyX = 0;
      this.joyY = 0;
      this.sprintHeld = false;
    }
    const enteringCharPreview = Boolean(next.charPreview) && !this.prevCharPreview;
    this.prevCharPreview = Boolean(next.charPreview);
    if (enteringCharPreview) {
      this.charPreviewYaw = 0.2;
      this.charPreviewYawTarget = 0.2;
      this.charPreviewPitch = 0.08;
      this.charPreviewPitchTarget = 0.08;
      this.charPreviewDist = 3.85;
      this.charPreviewDistTarget = 3.85;
      this.charPreviewIdleTimer = 1.6;
    }
    this.state = { ...next };
    if (next.graphicsQuality && next.graphicsQuality !== this.graphicsQuality) {
      this.setGraphicsQuality(next.graphicsQuality);
    }
    if (next.dofEnabled && !this.isSoftwareGl) {
      this.ensurePostProcessing();
    }
    if (this.bokehPass) {
      this.bokehPass.enabled = Boolean(next.dofEnabled);
    }
    if (roleChanged || appChanged) {
      this.playerRole = next.role;
      this.playerAppearance = next.appearance;
      this.playerAppearanceSig = nextAppSig;
      this.rebuildPlayer(next.role);
    }
    this.applyTaskVisuals();
    this.applyLabelVisibility(false);
  }

  public setLabelVisibility(hideBuildings: boolean, hideChars: boolean) {
    this.state.hideBuildingLabels = Boolean(hideBuildings);
    this.state.hideCharacterLabels = Boolean(hideChars);
    this.applyLabelVisibility(true);
  }

  private applyLabelVisibility(force = false) {
    const hideBuildings = Boolean(this.state.hideBuildingLabels);
    const hideChars = Boolean(this.state.hideCharacterLabels);
    if (
      !force &&
      this.lastHideBuildingLabels === hideBuildings &&
      this.lastHideCharacterLabels === hideChars
    ) {
      return;
    }
    this.lastHideBuildingLabels = hideBuildings;
    this.lastHideCharacterLabels = hideChars;

    this.scene.traverse((obj) => {
      const kind = obj.userData?.labelKind;
      if (kind === 'building') {
        obj.visible = !hideBuildings;
      } else if (kind === 'character') {
        obj.visible = !hideChars;
      } else if (obj instanceof THREE.Sprite && !obj.userData?.isParticle) {
        obj.visible = !hideBuildings;
      }
    });
    for (const sp of this.damageSprites) {
      sp.visible = !hideBuildings;
    }
    for (const npc of this.npcRigs) {
      npc.marker.visible = !hideChars;
    }
    for (const entry of this.peerMeshes.values()) {
      entry.label.visible = !hideChars;
    }
    if (this.activeThreat) {
      this.activeThreat.marker.visible = !hideChars;
    }
    if (hideChars) {
      this.guideArrow.visible = false;
    }
    if (hideBuildings) {
      this.beaconGroup.visible = false;
    }
  }

  public triggerBurst(x: number, y: number, z: number, color: number, count = 12) {
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 4.2,
        vy: 2.2 + Math.random() * 2.8,
        vz: (Math.random() - 0.5) * 4.2,
        life: 0.75 + Math.random() * 0.35,
      });
    }
  }

  public triggerKentonganHit() {
    this.kentonganSwing = 1.0;
    const p = this.map.anchors.poskamling;
    this.triggerBurst(p.x - 1.35, 2.2, p.z + 1.35, 0xf2b705, 8);
  }

  public resetPlayerPosition() {
    this.playerX = 0;
    this.playerZ = 4.5;
    this.playerYaw = Math.PI;
    this.camYaw = 0;
    this.camYawTarget = 0;
    this.ensurePlayerUnstuck(true);
    this.playerY = this.sampleWalkableGroundY(this.playerX, this.playerZ, 0, 0.8);
    if (this.playerRig) {
      this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    }
  }

  public setPlayerTransform(x: number, z: number, yaw: number) {
    if (Number.isFinite(x)) this.playerX = x;
    if (Number.isFinite(z)) this.playerZ = z;
    if (Number.isFinite(yaw)) this.playerYaw = yaw;
    this.ensurePlayerUnstuck(true);
    this.playerY = this.sampleWalkableGroundY(this.playerX, this.playerZ, this.playerY, 0.8);
    if (this.playerRig) {
      this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerRig.root.rotation.y = this.playerYaw;
    }
  }

  private clearGroup(g: THREE.Group) {
    disposeNonSharedResources(g);
    while (g.children.length > 0) {
      g.remove(g.children[0]);
    }
  }

  private initExteriorLightResources() {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(
        size / 2,
        size / 2,
        0,
        size / 2,
        size / 2,
        size / 2
      );
      grad.addColorStop(0.0, 'rgba(255, 224, 138, 1.0)');
      grad.addColorStop(0.28, 'rgba(255, 194, 88, 0.62)');
      grad.addColorStop(0.62, 'rgba(255, 156, 48, 0.18)');
      grad.addColorStop(1.0, 'rgba(255, 140, 30, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.extGlowTex = tex;

    const markShared = <T extends THREE.BufferGeometry | THREE.Material>(obj: T): T => {
      obj.userData.__sharedCache = true;
      return obj;
    };

    this.extBracketMat = markShared(
      new THREE.MeshStandardMaterial({ color: 0x2a2e36, roughness: 0.55, metalness: 0.45 })
    );
    this.extPostMat = markShared(
      new THREE.MeshStandardMaterial({ color: 0x454a54, roughness: 0.72, metalness: 0.15 })
    );
    this.extBulbMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0xfff3c4,
        emissive: 0xffc645,
        emissiveIntensity: 0.06,
        roughness: 0.25,
      })
    );
    this.extSignMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0xfff1c7,
        emissive: 0xffbd3d,
        emissiveIntensity: 0.06,
        roughness: 0.32,
      })
    );
    this.extGroundGlowMat = markShared(
      new THREE.MeshBasicMaterial({
        map: tex,
        color: 0xffcf70,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    this.extWallGlowMat = markShared(
      new THREE.MeshBasicMaterial({
        map: tex,
        color: 0xffc864,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    this.extBracketGeo = markShared(new THREE.BoxGeometry(0.14, 0.12, 0.28));
    this.extCapGeo = markShared(new THREE.CylinderGeometry(0.11, 0.22, 0.13, 8));
    this.extBulbGeo = markShared(new THREE.SphereGeometry(0.11, 8, 6));
    this.extPostGeo = markShared(new THREE.BoxGeometry(0.16, 1.32, 0.16));
    this.extGateCapGeo = markShared(new THREE.BoxGeometry(0.24, 0.06, 0.24));
    this.extSignBarGeo = markShared(new THREE.BoxGeometry(1.0, 0.18, 0.2));
    const groundGeo = new THREE.PlaneGeometry(1, 1);
    groundGeo.rotateX(-Math.PI / 2);
    this.extGroundGlowGeo = markShared(groundGeo);
    this.extWallGlowGeo = markShared(new THREE.PlaneGeometry(1, 1));

    // Fixed reusable PointLight pools assigned dynamically to nearest lights/buildings (zero shadows, zero shader recompiles)
    this.extLightPool = [];
    for (let i = 0; i < 4; i++) {
      const pt = new THREE.PointLight(0xffcb66, 0, 15.5, 1.55);
      pt.position.set(0, -100, 0);
      this.scene.add(pt);
      this.extLightPool.push(pt);
    }
    this.nightLightPool = [];
    for (let i = 0; i < 6; i++) {
      const pt = new THREE.PointLight(0xffcf70, 0, 18, 1.6);
      pt.position.set(0, -100, 0);
      this.scene.add(pt);
      this.nightLightPool.push(pt);
    }
  }

  private registerNightLightAnchor(
    x: number,
    y: number,
    z: number,
    color: number,
    distance: number,
    decay: number,
    scale = 1.0
  ) {
    this.nightLightAnchors.push({ x, y, z, color, distance, decay, scale });
  }

  private registerLocalNightLight(
    cx: number,
    cy: number,
    cz: number,
    rotY: number,
    sx: number,
    sy: number,
    sz: number,
    lx: number,
    ly: number,
    lz: number,
    color: number,
    distance: number,
    decay: number,
    scale = 1.0
  ) {
    const px = lx * sx;
    const pz = lz * sz;
    const sinR = Math.sin(rotY);
    const cosR = Math.cos(rotY);
    this.nightLightAnchors.push({
      x: cx + px * cosR + pz * sinR,
      y: cy + ly * sy,
      z: cz - px * sinR + pz * cosR,
      color,
      distance,
      decay,
      scale,
    });
  }

  private updateNightLightPool(dt: number, targetLamp: number) {
    if (this.nightLightPool.length === 0) return;
    if (targetLamp <= 0.01 || this.nightLightAnchors.length === 0) {
      for (let i = 0; i < this.nightLightPool.length; i++) {
        this.nightLightPool[i].intensity = 0;
      }
      return;
    }

    this.nightPoolTimer -= dt;
    if (this.nightPoolTimer > 0) {
      return;
    }
    this.nightPoolTimer = 0.22;

    const poolLimit =
      this.graphicsQuality === 'rendah' ? 2 : this.graphicsQuality === 'sedang' ? 4 : 6;
    const anchors = this.nightLightAnchors;
    const picked = this.poolPickedIdx;
    const pickedDist = this.poolPickedDist;
    picked.length = 0;
    pickedDist.length = 0;

    const maxDistSq = 82 * 82;
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const dx = a.x - this.playerX;
      const dz = a.z - this.playerZ;
      const d2 = dx * dx + dz * dz;
      if (d2 > maxDistSq) continue;
      let insertAt = -1;
      for (let j = 0; j < picked.length; j++) {
        if (d2 < pickedDist[j]) {
          insertAt = j;
          break;
        }
      }
      if (insertAt !== -1) {
        picked.splice(insertAt, 0, i);
        pickedDist.splice(insertAt, 0, d2);
        if (picked.length > poolLimit) {
          picked.pop();
          pickedDist.pop();
        }
      } else if (picked.length < poolLimit) {
        picked.push(i);
        pickedDist.push(d2);
      }
    }

    for (let i = 0; i < this.nightLightPool.length; i++) {
      const pt = this.nightLightPool[i];
      if (i < picked.length) {
        const a = anchors[picked[i]];
        pt.position.set(a.x, a.y, a.z);
        pt.color.setHex(a.color);
        pt.distance = a.distance;
        pt.decay = a.decay;
        pt.intensity = targetLamp * a.scale;
      } else {
        pt.intensity = 0;
      }
    }
  }

  private pushExtInstance(
    bucket: 'bracket' | 'cap' | 'bulb' | 'post' | 'gateCap' | 'signBar' | 'groundGlow' | 'wallGlow',
    lx: number,
    ly: number,
    lz: number,
    sx = 1,
    sy = 1,
    sz = 1
  ) {
    this.extChildDummy.position.set(lx, ly, lz);
    this.extChildDummy.rotation.set(0, 0, 0);
    this.extChildDummy.scale.set(sx, sy, sz);
    this.extChildDummy.updateMatrix();
    this.extMatTmp.multiplyMatrices(this.extParentDummy.matrix, this.extChildDummy.matrix);
    const arr = this.extBatches[bucket];
    const e = this.extMatTmp.elements;
    for (let i = 0; i < 16; i++) arr.push(e[i]);
  }

  private attachExteriorBuildingLights(
    cx: number,
    baseY: number,
    cz: number,
    rotY: number,
    width: number,
    depth: number,
    height: number,
    kind: BuildingKind
  ) {
    if (!this.extBracketGeo) return;

    const w = THREE.MathUtils.clamp(width, 3.2, 24);
    const d = THREE.MathUtils.clamp(depth, 3.2, 22);
    const h = THREE.MathUtils.clamp(height, 2.8, 12);
    const isCommercial =
      kind === 'warung' ||
      kind === 'warung_madura' ||
      kind === 'ruko' ||
      kind === 'minimarket' ||
      kind === 'poskamling' ||
      isCommercialKind(kind);

    this.extParentDummy.position.set(cx, baseY, cz);
    this.extParentDummy.rotation.set(0, rotY, 0);
    this.extParentDummy.scale.set(1, 1, 1);
    this.extParentDummy.updateMatrix();

    const frontZ = d * 0.5 + 0.08;
    const porchY = Math.min(2.55, h * 0.72);

    // 1. Lampu teras (warm porch wall sconce + wall wash + ground halo)
    this.pushExtInstance('bracket', 0, porchY + 0.14, frontZ + 0.1);
    this.pushExtInstance('cap', 0, porchY + 0.06, frontZ + 0.22);
    this.pushExtInstance('bulb', 0, porchY - 0.03, frontZ + 0.22);
    this.pushExtInstance(
      'wallGlow',
      0,
      porchY * 0.52,
      frontZ + 0.12,
      Math.min(4.6, w * 0.85),
      Math.min(2.8, porchY + 0.5),
      1
    );
    const porchSpread = isCommercial ? Math.min(6.4, w + 1.8) : Math.min(4.8, w * 0.95 + 1.2);
    this.pushExtInstance('groundGlow', 0, 0.06 - baseY, frontZ + 1.05, porchSpread, 1, porchSpread * 0.85);

    if (isCommercial) {
      // 2. Lampu papan nama warung / toko (warm fascia sign bar + wide storefront glow)
      const signW = THREE.MathUtils.clamp(w * 0.78, 2.2, 11.5);
      const signY = Math.min(3.35, Math.max(2.65, h * 0.78));
      this.pushExtInstance('signBar', 0, signY, frontZ + 0.24, signW, 1, 1);
      this.pushExtInstance('groundGlow', 0, 0.065 - baseY, frontZ + 1.5, signW + 2.4, 1, 4.4);
    } else {
      // 3. Lampu pagar (two warm gate-post lamps flanking the front yard)
      const gateOffsetX = Math.min(3.1, Math.max(1.35, w * 0.38));
      const gateZ = frontZ + 1.35;
      for (const side of [-1, 1] as const) {
        const px = side * gateOffsetX;
        this.pushExtInstance('post', px, 0.66, gateZ);
        this.pushExtInstance('bulb', px, 1.4, gateZ, 1.08, 1.08, 1.08);
        this.pushExtInstance('gateCap', px, 1.54, gateZ);
        this.pushExtInstance('groundGlow', px, 0.062 - baseY, gateZ, 2.8, 1, 2.8);
      }
    }

    // Register world-space anchor for the pooled PointLights
    const sinR = Math.sin(rotY);
    const cosR = Math.cos(rotY);
    const localZ = frontZ + 1.1;
    this.extLightAnchors.push({
      x: cx + sinR * localZ,
      y: baseY + porchY + 0.15,
      z: cz + cosR * localZ,
      power: isCommercial ? 1.25 : 0.95,
    });
  }

  private flushExteriorLightInstances() {
    const specs: Array<{
      key: 'bracket' | 'cap' | 'bulb' | 'post' | 'gateCap' | 'signBar' | 'groundGlow' | 'wallGlow';
      geo: THREE.BufferGeometry | null;
      mat: THREE.Material | null;
      renderOrder?: number;
    }> = [
      { key: 'bracket', geo: this.extBracketGeo, mat: this.extBracketMat },
      { key: 'cap', geo: this.extCapGeo, mat: this.extBracketMat },
      { key: 'bulb', geo: this.extBulbGeo, mat: this.extBulbMat },
      { key: 'post', geo: this.extPostGeo, mat: this.extPostMat },
      { key: 'gateCap', geo: this.extGateCapGeo, mat: this.extBracketMat },
      { key: 'signBar', geo: this.extSignBarGeo, mat: this.extSignMat },
      { key: 'groundGlow', geo: this.extGroundGlowGeo, mat: this.extGroundGlowMat, renderOrder: 2 },
      { key: 'wallGlow', geo: this.extWallGlowGeo, mat: this.extWallGlowMat, renderOrder: 3 },
    ];

    for (const s of specs) {
      const data = this.extBatches[s.key];
      const count = data.length / 16;
      if (count <= 0 || !s.geo || !s.mat) continue;
      const inst = new THREE.InstancedMesh(s.geo, s.mat, count);
      for (let i = 0; i < count; i++) {
        this.extMatTmp.fromArray(data, i * 16);
        inst.setMatrixAt(i, this.extMatTmp);
      }
      inst.count = count;
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.castShadow = false;
      inst.receiveShadow = false;
      inst.frustumCulled = false;
      inst.matrixAutoUpdate = false;
      inst.updateMatrix();
      if (s.renderOrder !== undefined) inst.renderOrder = s.renderOrder;
      this.worldGroup.add(inst);
    }
  }

  private getRoadArrowTexture(): THREE.CanvasTexture {
    if (this.roadArrowTex) return this.roadArrowTex;
    const w = 128;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      // Draw straight directional arrow pointing DOWN (+Z after PlaneGeometry rotateX(-PI/2))
      ctx.fillStyle = 'rgba(241, 245, 249, 0.94)';
      ctx.beginPath();
      ctx.moveTo(w * 0.36, 18);
      ctx.lineTo(w * 0.64, 18);
      ctx.lineTo(w * 0.64, 146);
      ctx.lineTo(w * 0.92, 146);
      ctx.lineTo(w * 0.5, 238);
      ctx.lineTo(w * 0.08, 146);
      ctx.lineTo(w * 0.36, 146);
      ctx.closePath();
      ctx.fill();
      // Subtle weathered asphalt stipple for natural painted thermoplastic look
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.09)';
      for (let i = 0; i < 90; i++) {
        const px = ((i * 37) % w);
        const py = ((i * 53) % h);
        ctx.fillRect(px, py, 3, 2);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    tex.anisotropy = this.isMobileDevice ? Math.min(4, maxAniso) : Math.min(8, maxAniso);
    tex.userData.__sharedCache = true;
    this.roadArrowTex = tex;
    return tex;
  }

  private rebuildWalkableIndex() {
    this.worldGroup.updateMatrixWorld(true);
    this.walkableSurfaces = [];
    for (let i = 0; i < this.walkableMeshes.length; i++) {
      const mesh = this.walkableMeshes[i];
      _groundBoxTmp.setFromObject(mesh);
      if (!Number.isFinite(_groundBoxTmp.min.x) || !Number.isFinite(_groundBoxTmp.max.x)) continue;
      this.walkableSurfaces.push({
        mesh,
        minX: _groundBoxTmp.min.x - 0.12,
        maxX: _groundBoxTmp.max.x + 0.12,
        minZ: _groundBoxTmp.min.z - 0.12,
        maxZ: _groundBoxTmp.max.z + 0.12,
        maxY: _groundBoxTmp.max.y,
      });
    }
  }

  private registerCampusWalkableMeshes(root: THREE.Object3D, baseY: number) {
    root.updateMatrixWorld(true);
    let added = false;
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || child instanceof THREE.Sprite) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      if (mats.length > 0 && mats.every((m) => m && m.transparent && m.opacity < 0.85)) return;
      _groundBoxTmp.setFromObject(child);
      if (!Number.isFinite(_groundBoxTmp.min.y) || !Number.isFinite(_groundBoxTmp.max.y)) return;
      const relMinY = _groundBoxTmp.min.y - baseY;
      const relMaxY = _groundBoxTmp.max.y - baseY;
      const spanXZ = Math.max(
        _groundBoxTmp.max.x - _groundBoxTmp.min.x,
        _groundBoxTmp.max.z - _groundBoxTmp.min.z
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

  private sampleWalkableGroundY(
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

    _groundRayOrigin.set(x, Math.max(currentY, 0) + 2.5, z);
    this.groundRaycaster.set(_groundRayOrigin, _groundRayDir);
    this.groundRaycaster.near = 0.05;
    this.groundRaycaster.far = Math.max(6.5, _groundRayOrigin.y + 2.0);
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
        _groundNormalTmp.copy(hit.face.normal);
        if (hit.object instanceof THREE.InstancedMesh && hit.instanceId !== undefined) {
          hit.object.getMatrixAt(hit.instanceId, _groundInstMatTmp);
          _groundMatTmp.multiplyMatrices(hit.object.matrixWorld, _groundInstMatTmp);
          _groundNormalTmp.transformDirection(_groundMatTmp);
        } else {
          _groundNormalTmp.transformDirection(hit.object.matrixWorld);
        }
        // Only treat horizontal floors, courtyards, plazas, and stairs/ramps as walkable ground
        if (Math.abs(_groundNormalTmp.y) < 0.65) continue;
      }
      bestY = py;
    }
    return bestY > -Infinity ? bestY : 0;
  }

  private updateExteriorLights(dt: number) {
    if (!this.extBulbMat || !this.extSignMat || !this.extGroundGlowMat || !this.extWallGlowMat) {
      return;
    }
    const m = ((this.state.minutes % 1440) + 1440) % 1440;
    const factor = this.getSunriseSunsetLampFactor(m);

    if (Math.abs(factor - this.extLastFactor) > 0.005) {
      this.extLastFactor = factor;
      this.extBulbMat.emissiveIntensity = 0.06 + factor * 2.15;
      this.extSignMat.emissiveIntensity = 0.06 + factor * 1.45;
      this.extGroundGlowMat.opacity = factor * 0.24;
      this.extWallGlowMat.opacity = factor * 0.16;
    }

    if (this.extLightPool.length === 0) return;
    if (factor <= 0.01 || this.extLightAnchors.length === 0) {
      for (const pt of this.extLightPool) {
        pt.intensity = 0;
      }
      return;
    }

    this.extPoolTimer -= dt;
    if (this.extPoolTimer > 0) {
      return;
    }
    this.extPoolTimer = 0.25;

    const poolLimit =
      this.graphicsQuality === 'rendah' ? 2 : this.graphicsQuality === 'sedang' ? 3 : 4;
    const anchors = this.extLightAnchors;
    const picked = this.poolPickedIdx;
    const pickedDist = this.poolPickedDist;
    picked.length = 0;
    pickedDist.length = 0;

    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const dx = a.x - this.playerX;
      const dz = a.z - this.playerZ;
      const d2 = dx * dx + dz * dz;
      if (d2 > 55 * 55) continue;
      let insertAt = -1;
      for (let j = 0; j < picked.length; j++) {
        if (d2 < pickedDist[j]) {
          insertAt = j;
          break;
        }
      }
      if (insertAt !== -1) {
        picked.splice(insertAt, 0, i);
        pickedDist.splice(insertAt, 0, d2);
        if (picked.length > poolLimit) {
          picked.pop();
          pickedDist.pop();
        }
      } else if (picked.length < poolLimit) {
        picked.push(i);
        pickedDist.push(d2);
      }
    }

    for (let i = 0; i < this.extLightPool.length; i++) {
      const pt = this.extLightPool[i];
      if (i < picked.length) {
        const a = anchors[picked[i]];
        pt.position.set(a.x, a.y, a.z);
        pt.intensity = factor * 10.5 * a.power;
      } else {
        pt.intensity = 0;
      }
    }
  }

  private buildWorld() {
    this.endTransformPreview(false);
    const prevUnlocked =
      this.threatReadiness.canSpawnMaling || this.threatReadiness.canSpawnPreman;
    this.threatReadiness = computeThreatReadiness(
      this.map.roads,
      this.map.buildings,
      this.overrides
    );
    const nextUnlocked =
      this.threatReadiness.canSpawnMaling || this.threatReadiness.canSpawnPreman;
    if (!nextUnlocked) {
      this.clearActiveThreat();
      this.threatSpawnCooldown = 62;
    } else if (!prevUnlocked) {
      this.threatSpawnCooldown = 58 + Math.random() * 20;
    }
    this.clearGroup(this.worldGroup);
    this.treeSystem.clear();
    this.gardenSystem.clear();
    this.litterSystem.clear();
    this.colliders = [];
    this.walkableRoadSegs = [];
    for (const rd of this.map.roads) {
      if (rd.kind === 'saluran_air' || rd.kind === 'sungai' || rd.points.length < 2) continue;
      const rdId = rd.id.startsWith('road_') ? rd.id : `road_${rd.id}`;
      if (this.overrides[rdId]?.demolished) continue;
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
    this.buildingObjects = [];
    this.walkableMeshes = [];
    this.walkableSurfaces = [];
    this.occluders = [];
    this.blockedSet.clear();
    this.npcRigs = [];
    this.nightLightAnchors = [];
    this.nightPoolTimer = 0;
    this.lastLampStateKey = '';
    this.lampBulbMats = [];
    this.windowMats = [this.indoMatPool.windowGlassMat];
    this.windowMatScales.set(this.indoMatPool.windowGlassMat, 0.72);
    this.indoDetailGroups = [];
    this.indoLodTimer = 0;
    this.extLightAnchors = [];
    this.extPoolTimer = 0;
    this.extBatches.bracket.length = 0;
    this.extBatches.cap.length = 0;
    this.extBatches.bulb.length = 0;
    this.extBatches.post.length = 0;
    this.extBatches.gateCap.length = 0;
    this.extBatches.signBar.length = 0;
    this.extBatches.groundGlow.length = 0;
    this.extBatches.wallGlow.length = 0;
    this.wetRoadMats = [];
    this.wetRoadBaseRoughness = [];
    this.wetRoadBaseColors = [];
    this.grassTuftInstA = null;
    this.grassTuftInstB = null;
    this.grassTuftMaxCount = 0;
    this.riverWaterMat = null;
    this.floodMesh = null;
    this.floodMat = null;
    this.riverSegments = [];
    this.gotTrashGroups = [];
    this.kentonganMesh = null;
    this.jemuranClothes = null;
    this.paketMesh = null;
    this.motor1Mesh = null;
    this.motor2Mesh = null;
    this.baksoPos = null;
    for (const pv of this.parkedVehicleAssets) pv.handle.dispose();
    this.parkedVehicleAssets = [];
    this.swimmingFish = [];
    this.clearSteamParticles();

    // Ground plane extending beyond playable zone to horizon fog (full PBR maps)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1500, 1500),
      new THREE.MeshStandardMaterial({
        map: this.textures.grass,
        normalMap: this.textures.grassNormal,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughnessMap: this.textures.grassRoughness,
        aoMap: this.textures.grassAo,
        aoMapIntensity: 0.55,
        roughness: 1.0,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.worldGroup.add(ground);
    this.walkableMeshes.push(ground);

    // Walkable roads & alleys from MapDataset upgraded by `jalan` level (Lv 1-3)
    const jalanLv = this.facilityLevels.jalan;
    const registerWetRoad = (mat: THREE.MeshPhysicalMaterial, baseRough: number) => {
      this.wetRoadMats.push(mat);
      this.wetRoadBaseRoughness.push(baseRough);
      this.wetRoadBaseColors.push(mat.color.clone());
      return mat;
    };
    const roadBaseR = jalanLv === 3 ? 0.92 : jalanLv === 2 ? 0.95 : 0.98;
    const roadMat = registerWetRoad(
      new THREE.MeshPhysicalMaterial({
        color: jalanLv === 3 ? 0x66707c : jalanLv === 2 ? 0x9fa8b4 : 0xffffff,
        map: this.textures.asphalt,
        normalMap: this.textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughnessMap: this.textures.asphaltRoughness,
        aoMap: this.textures.asphaltAo,
        aoMapIntensity: 0.52,
        roughness: roadBaseR,
        clearcoat: 0.0,
        clearcoatRoughness: 0.9,
        envMapIntensity: 0.42,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      roadBaseR
    );
    const customBaseR = jalanLv === 3 ? 0.92 : jalanLv === 2 ? 0.95 : 0.98;
    const customRoadMat = registerWetRoad(
      new THREE.MeshPhysicalMaterial({
        color: jalanLv === 3 ? 0x5c6672 : jalanLv === 2 ? 0x96a0ac : 0xf4f7fa,
        map: this.textures.asphalt,
        normalMap: this.textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.26, 0.26),
        roughnessMap: this.textures.asphaltRoughness,
        aoMap: this.textures.asphaltAo,
        aoMapIntensity: 0.48,
        roughness: customBaseR,
        clearcoat: 0.0,
        clearcoatRoughness: 0.9,
        envMapIntensity: 0.42,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      customBaseR
    );
    const curbMat =
      jalanLv >= 2
        ? new THREE.MeshStandardMaterial({
            color: 0xd9dde2,
            map: this.textures.concrete,
            normalMap: this.textures.concreteNormal,
            normalScale: new THREE.Vector2(0.45, 0.45),
            roughnessMap: this.textures.concreteRoughness,
            aoMap: this.textures.concreteAo,
            aoMapIntensity: 0.45,
            roughness: 1.0,
          })
        : null;
    const stripeMat =
      jalanLv === 3
        ? new THREE.MeshBasicMaterial({
            color: 0xf8fafc,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -4,
            polygonOffsetUnits: -4,
          })
        : null;
    const placedRoadLabels: Array<{ name: string; x: number; z: number }> = [];
    const genericRoadNames = new Set(['Jalan Dinoyo', 'Gang Dinoyo', '']);

    // Retroreflective thermoplastic road marking materials (batched into InstancedMeshes for high FPS)
    const whiteMarkingMat = new THREE.MeshStandardMaterial({
      color: 0xeef2f6,
      roughness: 0.6,
      metalness: 0.04,
      emissive: 0x333c48,
      emissiveIntensity: 0.2,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    });
    const yellowMarkingMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.56,
      metalness: 0.05,
      emissive: 0x5c4300,
      emissiveIntensity: 0.24,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -6,
    });
    const arrowMarkingMat = new THREE.MeshStandardMaterial({
      map: this.getRoadArrowTexture(),
      color: 0xf1f5f9,
      transparent: true,
      alphaTest: 0.15,
      roughness: 0.62,
      metalness: 0.02,
      emissive: 0x333c48,
      emissiveIntensity: 0.18,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -7,
    });
    const kanstinWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xe2e6eb,
      roughness: 0.93,
      metalness: 0.0,
      envMapIntensity: 0.4,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const kanstinDarkMat = new THREE.MeshStandardMaterial({
      color: 0x1e242c,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const roadStudMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.25,
      metalness: 0.35,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.lampBulbMats.push(roadStudMat);
    this.lampBulbScales.set(roadStudMat, 0.42);
    const whiteMarkingMats: number[] = [];
    const yellowMarkingMats: number[] = [];
    const arrowMarkingMats: number[] = [];
    const kanstinWhiteMats: number[] = [];
    const kanstinDarkMats: number[] = [];
    const roadStudMats: number[] = [];
    const markDummy = new THREE.Object3D();
    const markMatTmp = new THREE.Matrix4();
    const pushMark = (
      arr: number[],
      x: number,
      y: number,
      z: number,
      rotY: number,
      sx: number,
      sy: number,
      sz: number
    ) => {
      markDummy.position.set(x, y, z);
      markDummy.rotation.set(0, rotY, 0);
      markDummy.scale.set(sx, sy, sz);
      markDummy.updateMatrix();
      const e = markDummy.matrix.elements;
      for (let k = 0; k < 16; k++) arr.push(e[k]);
    };
    // Gangs share a single 512px seamless hexagon paving material (`this.hexPaving.material`).
    const trotoarMat = registerWetRoad(
      new THREE.MeshPhysicalMaterial({
        color: 0xe2e8f0,
        map: this.textures.concrete,
        normalMap: this.textures.concreteNormal,
        normalScale: new THREE.Vector2(0.26, 0.26),
        roughnessMap: this.textures.concreteRoughness,
        aoMap: this.textures.concreteAo,
        aoMapIntensity: 0.5,
        roughness: 0.94,
        clearcoat: 0.0,
        clearcoatRoughness: 0.9,
        envMapIntensity: 0.4,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -4,
      }),
      0.94
    );
    const trotoarCurbMat = new THREE.MeshStandardMaterial({
      color: 0x3b4859,
      map: this.textures.concrete,
      normalMap: this.textures.concreteNormal,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: this.textures.concreteRoughness,
      roughness: 0.95,
      envMapIntensity: 0.38,
    });
    const riverBankMat = new THREE.MeshStandardMaterial({
      color: 0x707f91,
      map: this.textures.concrete,
      normalMap: this.textures.concreteNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: this.textures.concreteRoughness,
      roughness: 0.92,
    });
    if (!this.riverTex) {
      this.riverTex = createRiverTexture();
    }
    const riverWaterMat = new THREE.MeshPhysicalMaterial({
      map: this.riverTex,
      normalMap: this.textures.riverNormal,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughness: 0.12,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 1.0,
      envMapIntensity: 1.65,
      transparent: true,
      opacity: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.riverWaterMat = riverWaterMat;
    const riverBedMat = new THREE.MeshStandardMaterial({
      color: 0x0e3340,
      roughness: 0.96,
      metalness: 0.02,
    });
    const highwayMat = registerWetRoad(
      new THREE.MeshPhysicalMaterial({
        color: 0x2f3640,
        map: this.textures.asphalt,
        normalMap: this.textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughnessMap: this.textures.asphaltRoughness,
        aoMap: this.textures.asphaltAo,
        aoMapIntensity: 0.48,
        roughness: 0.92,
        clearcoat: 0.0,
        clearcoatRoughness: 0.9,
        envMapIntensity: 0.44,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      }),
      0.92
    );

    const activeVehicleRoads = this.map.roads
      .filter((rd) => {
        const rdId = rd.id.startsWith('road_') ? rd.id : `road_${rd.id}`;
        if (this.overrides[rdId]?.demolished) return false;
        return (
          rd.kind !== 'trotoar' &&
          rd.kind !== 'sungai' &&
          rd.kind !== 'saluran_air' &&
          rd.kind !== 'gang_kecil'
        );
      })
      .map((rd) => {
        const isMain =
          rd.kind === 'jalan_raya' ||
          rd.kind === 'primary' ||
          rd.kind === 'trunk' ||
          rd.kind === 'secondary' ||
          rd.kind === 'tertiary' ||
          (rd.width || 0) >= 6.0;
        return { id: rd.id, width: rd.width || 4.5, points: rd.points, isMain };
      });
    const activeBuildingCenters = this.map.buildings
      .filter((b) => !this.overrides[b.id]?.demolished)
      .map((b) => ({ x: b.cx, z: b.cz }));

    // Pre-detect main road intersections so zebra crossings & stop lines snap cleanly to junctions
    const intersections: Array<{ x: number; z: number; radius: number }> = [];
    const registerJunction = (x: number, z: number, radius: number) => {
      for (let k = 0; k < intersections.length; k++) {
        const j = intersections[k];
        if (Math.hypot(j.x - x, j.z - z) < 5.8) {
          j.radius = Math.max(j.radius, radius);
          return;
        }
      }
      intersections.push({ x, z, radius });
    };
    const pointToSegDistLocal = (
      px: number,
      pz: number,
      ax: number,
      az: number,
      bx: number,
      bz: number
    ) => {
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz;
      if (l2 < 1e-4) return Math.hypot(px - ax, pz - az);
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
      return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
    };
    for (let i = 0; i < activeVehicleRoads.length; i++) {
      const ra = activeVehicleRoads[i];
      if (!ra.isMain || ra.points.length < 2) continue;
      for (let pi = 0; pi < ra.points.length; pi++) {
        const pt = ra.points[pi];
        for (let j = 0; j < activeVehicleRoads.length; j++) {
          if (i === j) continue;
          const rb = activeVehicleRoads[j];
          const thresh = (ra.width + rb.width) * 0.52 + 0.9;
          for (let s = 0; s < rb.points.length - 1; s++) {
            const p0 = rb.points[s];
            const p1 = rb.points[s + 1];
            if (pointToSegDistLocal(pt.x, pt.z, p0.x, p0.z, p1.x, p1.z) <= thresh) {
              registerJunction(pt.x, pt.z, Math.max(ra.width, rb.width) * 0.55 + 1.2);
              break;
            }
          }
        }
      }
      // Also check where non-main road endpoints meet this main road (T-junctions)
      for (let j = 0; j < activeVehicleRoads.length; j++) {
        if (i === j) continue;
        const rb = activeVehicleRoads[j];
        if (rb.isMain || rb.points.length < 2) continue;
        const ends = [rb.points[0], rb.points[rb.points.length - 1]];
        const thresh = (ra.width + rb.width) * 0.52 + 0.9;
        for (const ep of ends) {
          for (let s = 0; s < ra.points.length - 1; s++) {
            const p0 = ra.points[s];
            const p1 = ra.points[s + 1];
            if (pointToSegDistLocal(ep.x, ep.z, p0.x, p0.z, p1.x, p1.z) <= thresh) {
              registerJunction(ep.x, ep.z, ra.width * 0.55 + 1.1);
              break;
            }
          }
        }
      }
    }

    const detectKampungSide = (
      selfId: string,
      mx: number,
      mz: number,
      ux: number,
      uz: number,
      nx: number,
      nz: number,
      halfW: number
    ): 1 | -1 => {
      const probeDist = Math.max(2.0, halfW + 1.5);
      const pxPlus = mx + nx * probeDist;
      const pzPlus = mz + nz * probeDist;
      const pxMinus = mx - nx * probeDist;
      const pzMinus = mz - nz * probeDist;

      let bestMainPlus = Infinity;
      let bestMainMinus = Infinity;
      let bestAnyPlus = Infinity;
      let bestAnyMinus = Infinity;

      for (const rd of activeVehicleRoads) {
        if (rd.id === selfId) continue;
        const hw = rd.width * 0.5;
        for (let k = 0; k < rd.points.length - 1; k++) {
          const p0 = rd.points[k];
          const p1 = rd.points[k + 1];
          const sdx = p1.x - p0.x;
          const sdz = p1.z - p0.z;
          const slen = Math.hypot(sdx, sdz);
          if (slen < 0.8) continue;
          // Ignore nearly perpendicular cross-streets so they don't flip side detection
          const parallel = Math.abs((sdx / slen) * ux + (sdz / slen) * uz);
          if (parallel < 0.45) continue;

          const dPlus = Math.sqrt(pointToSegmentDistSq(pxPlus, pzPlus, p0.x, p0.z, p1.x, p1.z)) - hw;
          const dMinus = Math.sqrt(pointToSegmentDistSq(pxMinus, pzMinus, p0.x, p0.z, p1.x, p1.z)) - hw;

          if (rd.isMain) {
            if (dPlus < bestMainPlus) bestMainPlus = dPlus;
            if (dMinus < bestMainMinus) bestMainMinus = dMinus;
          }
          if (dPlus < bestAnyPlus) bestAnyPlus = dPlus;
          if (dMinus < bestAnyMinus) bestAnyMinus = dMinus;
        }
      }

      // 1) Nearest parallel main road (jalan raya / primary / secondary / wide road)
      if (Math.min(bestMainPlus, bestMainMinus) < 24 && Math.abs(bestMainPlus - bestMainMinus) > 0.35) {
        // Road is on the closer side -> kampung is on the opposite side
        return bestMainPlus < bestMainMinus ? -1 : 1;
      }

      // 2) Nearest parallel vehicle road
      if (Math.min(bestAnyPlus, bestAnyMinus) < 18 && Math.abs(bestAnyPlus - bestAnyMinus) > 0.35) {
        return bestAnyPlus < bestAnyMinus ? -1 : 1;
      }

      // 3) Side with more / closer kampung buildings
      let plusScore = 0;
      let minusScore = 0;
      for (const b of activeBuildingCenters) {
        const bx = b.x - mx;
        const bz = b.z - mz;
        const dist = Math.hypot(bx, bz);
        if (dist > 36) continue;
        const proj = bx * nx + bz * nz;
        if (Math.abs(proj) < 1.0) continue;
        const w = 1 / (dist + 4);
        if (proj > 0) plusScore += w;
        else minusScore += w;
      }
      if (Math.abs(plusScore - minusScore) > 0.01) {
        return plusScore > minusScore ? 1 : -1;
      }

      // 4) Fallback: side closer to kampung center (0, 0)
      return Math.hypot(pxPlus, pzPlus) <= Math.hypot(pxMinus, pzMinus) ? 1 : -1;
    };

    // Pre-detect every gang <-> main road junction (works automatically for player-drawn gangs too!)
    const mainSegsForMouths: RoadSegRef[] = [];
    const gangRoadsForMouths: Array<{ road: MapRoad; topY: number }> = [];
    for (const rd of this.map.roads) {
      const rdId = rd.id.startsWith('road_') ? rd.id : `road_${rd.id}`;
      if (this.overrides[rdId]?.demolished || rd.points.length < 2) continue;
      const cls = classifyRoadKind(rd);
      if (cls.isJalanRaya) {
        const hw = rd.width || 6.0;
        for (let si = 0; si < rd.points.length - 1; si++) {
          const p0 = rd.points[si];
          const p1 = rd.points[si + 1];
          const sdx = p1.x - p0.x;
          const sdz = p1.z - p0.z;
          const slen = Math.hypot(sdx, sdz);
          if (slen < 0.5) continue;
          const ux = sdx / slen;
          const uz = sdz / slen;
          mainSegsForMouths.push({
            roadId: rd.id,
            ax: p0.x,
            az: p0.z,
            bx: p1.x,
            bz: p1.z,
            ux,
            uz,
            nx: uz,
            nz: -ux,
            len: slen,
            width: hw,
            topY: 0.054 + 0.04,
          });
        }
      } else if (cls.isGang) {
        const isGk = rd.kind === 'gang_kecil';
        const isCustomGang = rd.kind === 'gang_sedang' || rd.kind === 'custom_gang';
        const gTopY = (isGk ? 0.042 : isCustomGang ? 0.048 : 0.04) + 0.04;
        gangRoadsForMouths.push({ road: rd, topY: gTopY });
      }
    }
    const gangMouths = detectGangMouths(mainSegsForMouths, gangRoadsForMouths);

    // Collect actual gapura footprints so gang-mouth cutouts (trotoar, kanstin, marka tepi, apron)
    // match the real gapura pillar width rather than cutting inside the pillars!
    const gapuraFootprints: GapuraFootprint[] = [];
    const gapuraSizes: Array<{
      x: number;
      z: number;
      spanDirX: number;
      spanDirZ: number;
      innerWidth: number;
    }> = [];
    const gapuraLv = Math.max(1, Math.min(3, Math.floor(this.facilityLevels.gapura || 1)));
    const gapuraWScale = gapuraLv >= 2 ? 1.12 : 1.0;
    for (const b of this.map.buildings) {
      const ov = this.overrides[b.id];
      if (ov?.demolished || ov?.kind !== 'gapura') continue;
      const p0 = b.polygon[0];
      const p1 = b.polygon[1];
      let edgeW = 6.4;
      let spanDirX = 1;
      let spanDirZ = 0;
      if (p0 && p1) {
        const pdx = p1.x - p0.x;
        const pdz = p1.z - p0.z;
        const plen = Math.hypot(pdx, pdz);
        if (plen > 0.1) {
          edgeW = plen;
          spanDirX = pdx / plen;
          spanDirZ = pdz / plen;
        }
      }
      const span = Math.min(13.5, Math.max(6.2, Math.max(6.4, edgeW * 0.95)));
      const half = span * 0.5;
      const outerHalf = gapuraLv === 3 ? half + 1.35 + 0.46 * 0.82 : half + 0.46 * gapuraWScale;
      gapuraFootprints.push({
        x: b.cx,
        z: b.cz,
        spanDirX,
        spanDirZ,
        halfWidth: outerHalf + 0.15,
      });
      gapuraSizes.push({
        x: b.cx,
        z: b.cz,
        spanDirX,
        spanDirZ,
        innerWidth: Math.max(2.0, span - 0.65),
      });
    }
    if (this.map.source !== 'custom_empty' && !this.overrides.starter_gapura?.demolished) {
      // buildPortalGang: poles at ±2.9m (width 0.32m -> outer 3.06m), beam 6.4m (±3.20m)
      gapuraFootprints.push({
        x: 0,
        z: 21.8,
        spanDirX: 1,
        spanDirZ: 0,
        halfWidth: 3.2,
      });
      gapuraSizes.push({
        x: 0,
        z: 21.8,
        spanDirX: 1,
        spanDirZ: 0,
        innerWidth: 5.48,
      });
    }
    applyGapuraWidthsToMouths(gangMouths, gapuraFootprints);

    this.currentGangMouths = gangMouths;
    this.currentGapuraSizes = gapuraSizes;
    const relocateOutsideGangMouths = (
      x: number,
      z: number,
      clearance = 0.65
    ): { x: number; z: number } => {
      let rx = x;
      let rz = z;
      for (const m of gangMouths) {
        const dxm = rx - m.x;
        const dzm = rz - m.z;
        const along = dxm * m.roadDirX + dzm * m.roadDirZ;
        const out = dxm * m.sideDirX + dzm * m.sideDirZ;
        if (
          Math.abs(along) < m.cutHalfAlongRoad + clearance &&
          out >= m.roadHalfWidth - 0.5 &&
          out <= m.roadHalfWidth + 4.4
        ) {
          const shiftSign = along >= 0 ? 1 : -1;
          const targetAlong = shiftSign * (m.cutHalfAlongRoad + clearance + 0.25);
          const delta = targetAlong - along;
          rx += m.roadDirX * delta;
          rz += m.roadDirZ * delta;
        }
      }
      return { x: rx, z: rz };
    };

    for (const r of this.map.roads) {
      const roadTargetId = r.id.startsWith('road_') ? r.id : `road_${r.id}`;
      if (this.overrides[roadTargetId]?.demolished) continue;
      const roadCls = classifyRoadKind(r);
      const isTrotoar = roadCls.isTrotoar;
      const isSungai = roadCls.isSungai;
      const isSaluran = roadCls.isSaluran;
      const isGangKecil = r.kind === 'gang_kecil';
      const isJalanRaya = roadCls.isJalanRaya;
      const isArterial = roadCls.isArterial;
      const isGang = roadCls.isGang;
      const roadLabel =
        r.name?.trim() ||
        (isSungai
          ? 'Sungai'
          : isSaluran
            ? 'Saluran Air'
            : isTrotoar
              ? 'Trotoar'
              : isJalanRaya
                ? 'Jalan Raya'
                : isGangKecil
                  ? 'Gang Kecil'
                  : 'Jalan / Gang');
      const roadGroup = new THREE.Group();
      roadGroup.userData = {
        buildingId: roadTargetId,
        targetLabel: roadLabel,
        targetKind: 'house' as BuildingKind,
      };
      const safeRoadKey = r.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
      let trotoarPotCount = 0;
      let trotoarLampCount = 0;
      let trotoarBenchCount = 0;
      const isCustom =
        r.kind === 'custom_gang' ||
        isJalanRaya ||
        r.kind === 'gang_sedang' ||
        isGangKecil ||
        isTrotoar ||
        isSungai ||
        isSaluran;

      const baseSegMat = isSungai || isSaluran
        ? riverWaterMat
        : isTrotoar
          ? trotoarMat
          : isGang
            ? this.hexPaving.material
            : isJalanRaya
              ? highwayMat
              : isCustom
                ? customRoadMat
                : roadMat;
      const validRoadHex =
        !isSungai && !isSaluran && r.color && /^#[0-9a-fA-F]{6}$/.test(r.color.trim())
          ? r.color.trim()
          : null;
      const segMat = validRoadHex
        ? (() => {
            const tinted = baseSegMat.clone();
            tinted.color = new THREE.Color(validRoadHex);
            if (tinted instanceof THREE.MeshPhysicalMaterial) {
              registerWetRoad(tinted, tinted.roughness ?? 0.88);
            }
            return tinted;
          })()
        : baseSegMat;
      const segYBase = isSungai
        ? 0.03
        : isSaluran
          ? 0.028
          : isTrotoar
            ? 0.11
            : isJalanRaya
              ? 0.054
              : isGangKecil
                ? 0.042
                : isCustom
                  ? 0.048
                  : 0.04;
      const segHeight = isTrotoar ? 0.18 : isSungai || isSaluran ? 0.06 : 0.08;
      let bestSegMid: { x: number; z: number; len: number } | null = null;

      // Continuous distortion-free hexagon paving ribbon for all gang alleys
      if (isGang) {
        const gangTopY = segYBase + segHeight * 0.5;
        const ribbonGeo = buildContinuousGangRibbonGeo(r.points, r.width, gangTopY);
        if (ribbonGeo) {
          const ribbonMesh = new THREE.Mesh(ribbonGeo, segMat);
          ribbonMesh.receiveShadow = true;
          roadGroup.add(ribbonMesh);
          this.walkableMeshes.push(ribbonMesh);
        }
        for (let i = 0; i < r.points.length - 1; i++) {
          const a = r.points[i];
          const b = r.points[i + 1];
          const len = Math.hypot(b.x - a.x, b.z - a.z);
          if (len >= 0.5 && (!bestSegMid || len > bestSegMid.len)) {
            bestSegMid = { x: (a.x + b.x) * 0.5, z: (a.z + b.z) * 0.5, len };
          }
        }
        const trimmedName = (r.name ?? '').trim();
        if (bestSegMid && !genericRoadNames.has(trimmedName) && (isCustom || bestSegMid.len >= 5)) {
          const tooClose = placedRoadLabels.some(
            (pl) =>
              pl.name.toLowerCase() === trimmedName.toLowerCase() &&
              Math.hypot(pl.x - bestSegMid!.x, pl.z - bestSegMid!.z) < 28
          );
          if (!tooClose) {
            placedRoadLabels.push({ name: trimmedName, x: bestSegMid.x, z: bestSegMid.z });
            const sprite = buildRoadLabelSprite(trimmedName, isCustom);
            sprite.position.set(bestSegMid.x, isCustom ? 2.4 : 2.1, bestSegMid.z);
            roadGroup.add(sprite);
          }
        }
        this.worldGroup.add(roadGroup);
        this.buildingObjects.push(roadGroup);
        continue;
      }

      for (let i = 0; i < r.points.length - 1; i++) {
        const a = r.points[i];
        const b = r.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 0.5) continue;
        const mx = (a.x + b.x) / 2;
        const mz = (a.z + b.z) / 2;
        const angle = Math.atan2(dx, dz);
        const segY = segYBase + (isSungai || isSaluran ? 0 : (i % 2) * 0.0006);

        // Non-trotoar segments render intact; trotoar segments are split cleanly at gang mouths below
        if (!isTrotoar) {
          const seg = new THREE.Mesh(
            new THREE.BoxGeometry(r.width, segHeight, len + r.width * 0.45),
            segMat
          );
          seg.position.set(mx, segY, mz);
          seg.rotation.y = angle;
          seg.receiveShadow = true;
          roadGroup.add(seg);
          if (!isSungai && !isSaluran) {
            this.walkableMeshes.push(seg);
          }
        }

        // Riverbed under translucent water for realistic depth + stone embankments
        if (isSungai && len >= 1.5) {
          const bed = new THREE.Mesh(
            new THREE.BoxGeometry(r.width + 0.08, 0.015, len + r.width * 0.45),
            riverBedMat
          );
          bed.rotation.y = angle;
          bed.position.set(mx, segY + 0.012, mz);
          roadGroup.add(bed);
          const nx = dz / len;
          const nz = -dx / len;
          const bankOffset = r.width / 2 + 0.24;
          [-1, 1].forEach((side) => {
            const bank = new THREE.Mesh(
              new THREE.BoxGeometry(0.48, 0.34, len + 0.4),
              riverBankMat
            );
            bank.position.set(mx + nx * bankOffset * side, 0.12, mz + nz * bankOffset * side);
            bank.rotation.y = angle;
            bank.castShadow = true;
            bank.receiveShadow = true;
            roadGroup.add(bank);
          });
        }

        // Collect river segments for building auto-elevation and drainage connectivity
        if (isSungai) {
          this.riverSegments.push({
            ax: a.x,
            az: a.z,
            bx: b.x,
            bz: b.z,
            halfW: (r.width || 4.6) * 0.5,
          });
        }

        // Drainage channel concrete side walls, bed & periodic steel grates
        if (isSaluran && len >= 1.2) {
          const bed = new THREE.Mesh(
            new THREE.BoxGeometry(r.width + 0.06, 0.014, len + r.width * 0.35),
            riverBedMat
          );
          bed.rotation.y = angle;
          bed.position.set(mx, segY + 0.008, mz);
          roadGroup.add(bed);
          const nx = dz / len;
          const nz = -dx / len;
          const wallOffset = r.width / 2 + 0.09;
          [-1, 1].forEach((side) => {
            const wall = new THREE.Mesh(
              new THREE.BoxGeometry(0.18, 0.18, len + 0.2),
              riverBankMat
            );
            wall.position.set(mx + nx * wallOffset * side, 0.08, mz + nz * wallOffset * side);
            wall.rotation.y = angle;
            wall.receiveShadow = true;
            roadGroup.add(wall);
          });
          const grateMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.42 });
          const ux = dx / len;
          const uz = dz / len;
          for (let d = 1.2; d < len - 0.6; d += 2.6) {
            const grate = new THREE.Mesh(
              new THREE.BoxGeometry(r.width + 0.08, 0.03, 0.14),
              grateMat
            );
            grate.position.set(a.x + ux * d, 0.14, a.z + uz * d);
            grate.rotation.y = angle;
            roadGroup.add(grate);
          }
        }

        // Trotoar deck + side curb trim + neat cut end caps + relocated furniture at gang mouths
        if (isTrotoar && len >= 0.5) {
          const ux = dx / len;
          const uz = dz / len;
          const nx = dz / len;
          const nz = -dx / len;
          const cuts = getTrotoarCutsForSegment(
            a.x,
            a.z,
            ux,
            uz,
            nx,
            nz,
            len,
            r.width,
            gangMouths,
            gangRoadsForMouths,
            gapuraFootprints
          );
          const spans = subtractCutIntervals(0, len, cuts, 0.25);
          const kampungSide = detectKampungSide(r.id, mx, mz, ux, uz, nx, nz, r.width * 0.5);
          const roadSide: 1 | -1 = kampungSide === 1 ? -1 : 1;
          const edgeOffset = r.width / 2 + 0.08;
          const tStyle = r.style ?? 'standar';
          const tactileMat =
            tStyle === 'lengkap'
              ? new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 })
              : null;

          for (const sp of spans) {
            const spStart = sp.cutStart ? sp.start : sp.start - Math.min(0.18, r.width * 0.18);
            const spEnd = sp.cutEnd ? sp.end : sp.end + Math.min(0.18, r.width * 0.18);
            const spLen = Math.max(0.12, spEnd - spStart);
            const spMid = (spStart + spEnd) * 0.5;
            const smx = a.x + ux * spMid;
            const smz = a.z + uz * spMid;

            const deck = new THREE.Mesh(
              new THREE.BoxGeometry(r.width, segHeight, spLen),
              segMat
            );
            deck.position.set(smx, segY, smz);
            deck.rotation.y = angle;
            deck.receiveShadow = true;
            roadGroup.add(deck);
            this.walkableMeshes.push(deck);

            if (len >= 1.5) {
              const curbStart = sp.cutStart ? sp.start : sp.start - 0.05;
              const curbEnd = sp.cutEnd ? sp.end : sp.end + 0.05;
              const curbLen = Math.max(0.12, curbEnd - curbStart);
              const cmx = a.x + ux * ((curbStart + curbEnd) * 0.5);
              const cmz = a.z + uz * ((curbStart + curbEnd) * 0.5);
              ([-1, 1] as const).forEach((side) => {
                const edge = new THREE.Mesh(
                  new THREE.BoxGeometry(0.16, 0.22, curbLen),
                  tactileMat && side === roadSide ? tactileMat : trotoarCurbMat
                );
                edge.position.set(cmx + nx * edgeOffset * side, 0.11, cmz + nz * edgeOffset * side);
                edge.rotation.y = angle;
                edge.receiveShadow = true;
                roadGroup.add(edge);
              });

              // Neat concrete end cap sealing every freshly cut trotoar edge at a gang mouth
              if (sp.cutStart) {
                const cap = new THREE.Mesh(
                  new THREE.BoxGeometry(r.width + 0.32, 0.22, 0.14),
                  trotoarCurbMat
                );
                cap.position.set(a.x + ux * (sp.start + 0.07), 0.11, a.z + uz * (sp.start + 0.07));
                cap.rotation.y = angle;
                cap.receiveShadow = true;
                roadGroup.add(cap);
              }
              if (sp.cutEnd) {
                const cap = new THREE.Mesh(
                  new THREE.BoxGeometry(r.width + 0.32, 0.22, 0.14),
                  trotoarCurbMat
                );
                cap.position.set(a.x + ux * (sp.end - 0.07), 0.11, a.z + uz * (sp.end - 0.07));
                cap.rotation.y = angle;
                cap.receiveShadow = true;
                roadGroup.add(cap);
              }
            }
          }

          if ((tStyle === 'bunga' || tStyle === 'lampu_bangku' || tStyle === 'lengkap') && len >= 3.2) {
            // Bunga & kursi taman selalu di sisi yang dekat kampung (bukan sisi jalan raya)
            const outerOffset = r.width / 2 + 0.28;
            if (tStyle === 'bunga' || tStyle === 'lengkap') {
              for (let d = 2.0; d < len - 1.2; d += 5.5) {
                const potIdx = trotoarPotCount++;
                const potId = `tpot_${safeRoadKey}_${potIdx}`;
                if (this.overrides[potId]?.demolished) continue;
                const safeD = relocateFurnitureDistance(d, len, cuts, 0.65);
                if (safeD === null) continue;
                const planter = buildSidewalkFlowerBox();
                planter.position.set(
                  a.x + ux * safeD + nx * outerOffset * kampungSide,
                  0.04,
                  a.z + uz * safeD + nz * outerOffset * kampungSide
                );
                planter.rotation.y = angle;
                planter.userData = {
                  buildingId: potId,
                  targetLabel: `Pot Taman #${potIdx + 1}`,
                  targetKind: 'tanaman_hias' as BuildingKind,
                };
                roadGroup.add(planter);
                this.buildingObjects.push(planter);
              }
            }
            if (tStyle === 'lampu_bangku' || tStyle === 'lengkap') {
              for (let d = 3.2; d < len - 1.5; d += 8.2) {
                const lampIdx = trotoarLampCount++;
                const bollardId = `tlamp_${safeRoadKey}_${lampIdx}`;
                if (!this.overrides[bollardId]?.demolished) {
                  const safeD = relocateFurnitureDistance(d, len, cuts, 0.65);
                  if (safeD !== null) {
                    // Lampu bollard di sisi jalan raya untuk menerangi tepi jalan
                    const bollard = buildSidewalkBollard();
                    bollard.group.position.set(
                      a.x + ux * safeD + nx * (r.width / 2 - 0.18) * roadSide,
                      0.18,
                      a.z + uz * safeD + nz * (r.width / 2 - 0.18) * roadSide
                    );
                    bollard.group.userData = {
                      buildingId: bollardId,
                      targetLabel: `Lampu Trotoar #${lampIdx + 1}`,
                      targetKind: 'pju' as BuildingKind,
                    };
                    this.lampBulbMats.push(bollard.bulbMat);
                    roadGroup.add(bollard.group);
                    this.buildingObjects.push(bollard.group);
                  }
                }
                if (len >= 6.0 && d + 3.2 < len) {
                  const benchIdx = trotoarBenchCount++;
                  const benchId = `tbench_${safeRoadKey}_${benchIdx}`;
                  if (!this.overrides[benchId]?.demolished) {
                    const safeBenchD = relocateFurnitureDistance(d + 2.8, len, cuts, 1.0);
                    if (safeBenchD !== null) {
                      // Kursi taman di sisi kampung, menghadap ke trotoar/jalan raya
                      const bench = buildSidewalkBench();
                      bench.position.set(
                        a.x + ux * safeBenchD + nx * (r.width / 2 - 0.26) * kampungSide,
                        0.18,
                        a.z + uz * safeBenchD + nz * (r.width / 2 - 0.26) * kampungSide
                      );
                      bench.rotation.y = kampungSide === 1 ? angle + Math.PI : angle;
                      bench.userData = {
                        buildingId: benchId,
                        targetLabel: `Kursi Trotoar #${benchIdx + 1}`,
                        targetKind: 'house' as BuildingKind,
                      };
                      roadGroup.add(bench);
                      this.buildingObjects.push(bench);
                    }
                  }
                }
              }
            }
          }
        }

        // Gather side-specific cutouts for this main road segment across ALL gangs, mouths, and cross-roads
        const mainSegSideCuts: Record<-1 | 1, Array<[number, number]>> = { [-1]: [], [1]: [] };
        if (isJalanRaya && len >= 3.2) {
          const uxCut = dx / len;
          const uzCut = dz / len;
          const nxCut = uzCut;
          const nzCut = -uxCut;
          const curbOffset = r.width / 2 + 0.14;
          for (const side of [-1, 1] as const) {
            mainSegSideCuts[side] = getMainRoadSideCutsForSegment(
              r.id,
              a.x,
              a.z,
              uxCut,
              uzCut,
              nxCut,
              nzCut,
              len,
              curbOffset,
              side,
              gangMouths,
              gangRoadsForMouths,
              mainSegsForMouths,
              gapuraFootprints
            );
          }
        }

        // Curbs: iconic black-and-white painted `kanstin` rebuilt strictly inside kept spans (zero overhang into gang mouths!)
        if (isJalanRaya && len >= 3.2) {
          const nx = dz / len;
          const nz = -dx / len;
          const curbOffset = r.width / 2 + 0.14;
          const blockLen = 1.15;
          const ux = dx / len;
          const uz = dz / len;
          for (const side of [-1, 1] as const) {
            const curbSpans = subtractCutIntervals(0, len, mainSegSideCuts[side], 0.28);
            let blockCounter = 0;
            for (const sp of curbSpans) {
              const spLen = sp.end - sp.start;
              const nBlocks = Math.max(1, Math.round(spLen / blockLen));
              const actualLen = spLen / nBlocks;
              for (let bi = 0; bi < nBlocks; bi++) {
                const dMid = sp.start + (bi + 0.5) * actualLen;
                const cx = a.x + ux * dMid + nx * curbOffset * side;
                const cz = a.z + uz * dMid + nz * curbOffset * side;
                const isWhiteBlock = isArterial ? blockCounter % 2 === 0 : blockCounter % 3 === 0;
                blockCounter++;
                pushMark(
                  isWhiteBlock ? kanstinWhiteMats : kanstinDarkMats,
                  cx,
                  segY + 0.055,
                  cz,
                  angle,
                  0.28,
                  0.15,
                  actualLen
                );
              }
            }
          }
        }

        // Authentic Indonesian road markings (`marka jalan`), all batched into InstancedMeshes
        const topY = segY + segHeight * 0.5 + 0.012;
        if (isJalanRaya && len >= 3.5) {
          const ux = dx / len;
          const uz = dz / len;
          const nx = uz;
          const nz = -ux;
          const halfW = r.width * 0.5;
          const edgeOffset = Math.max(0.8, halfW - 0.34);

          // Check whether segment start (a) or end (b) touches a detected intersection
          let startTrim = 0;
          let endTrim = 0;
          for (let ji = 0; ji < intersections.length; ji++) {
            const jn = intersections[ji];
            if (Math.hypot(a.x - jn.x, a.z - jn.z) < jn.radius + 1.8) {
              startTrim = Math.max(startTrim, Math.min(len * 0.35, jn.radius * 0.85));
            }
            if (Math.hypot(b.x - jn.x, b.z - jn.z) < jn.radius + 1.8) {
              endTrim = Math.max(endTrim, Math.min(len * 0.35, jn.radius * 0.85));
            }
          }
          const usableLen = len - startTrim - endTrim;

          // 1. Marka tepi (solid white outer edge lines on both sides, split cleanly at gang mouths)
          if (usableLen >= 2.0) {
            for (const side of [-1, 1] as const) {
              const edgeSpans = subtractCutIntervals(
                startTrim,
                len - endTrim,
                mainSegSideCuts[side],
                0.5
              );
              for (const es of edgeSpans) {
                const esLen = es.end - es.start;
                const esMid = (es.start + es.end) * 0.5;
                pushMark(
                  whiteMarkingMats,
                  a.x + ux * esMid + nx * edgeOffset * side,
                  topY,
                  a.z + uz * esMid + nz * edgeOffset * side,
                  angle,
                  0.15,
                  1,
                  esLen
                );
              }
            }
          }

          // 2. Zebra crossing + garis henti (stop line on left-hand approach lane, Indonesia LHT)
          const zebraLen = 2.25;
          const zebraWidth = Math.max(2.6, r.width - 1.15);
          const barCount = Math.max(4, Math.floor(zebraWidth / 0.82));
          const barPitch = zebraWidth / barCount;
          if (startTrim > 0 && len >= 9.0) {
            const zDist = Math.min(len * 0.25, startTrim + 1.15);
            const zx = a.x + ux * zDist;
            const zz = a.z + uz * zDist;
            for (let bi = 0; bi < barCount; bi++) {
              const off = -zebraWidth * 0.5 + (bi + 0.5) * barPitch;
              pushMark(
                whiteMarkingMats,
                zx + nx * off,
                topY + 0.002,
                zz + nz * off,
                angle,
                barPitch * 0.5,
                1,
                zebraLen
              );
            }
            // Stop line for b -> a traffic approaching start junction (left lane = -normal)
            const stopDist = zDist + zebraLen * 0.5 + 1.15;
            if (stopDist < len - 1.0) {
              const laneW = Math.max(1.4, halfW - 0.55);
              pushMark(
                whiteMarkingMats,
                a.x + ux * stopDist - nx * (laneW * 0.5 + 0.12),
                topY + 0.002,
                a.z + uz * stopDist - nz * (laneW * 0.5 + 0.12),
                angle,
                laneW,
                1,
                0.38
              );
            }
          }
          if (endTrim > 0 && len >= 9.0) {
            const zDist = Math.max(len * 0.75, len - endTrim - 1.15);
            const zx = a.x + ux * zDist;
            const zz = a.z + uz * zDist;
            for (let bi = 0; bi < barCount; bi++) {
              const off = -zebraWidth * 0.5 + (bi + 0.5) * barPitch;
              pushMark(
                whiteMarkingMats,
                zx + nx * off,
                topY + 0.002,
                zz + nz * off,
                angle,
                barPitch * 0.5,
                1,
                zebraLen
              );
            }
            // Stop line for a -> b traffic approaching end junction (left lane = +normal)
            const stopDist = zDist - zebraLen * 0.5 - 1.15;
            if (stopDist > 1.0) {
              const laneW = Math.max(1.4, halfW - 0.55);
              pushMark(
                whiteMarkingMats,
                a.x + ux * stopDist + nx * (laneW * 0.5 + 0.12),
                topY + 0.002,
                a.z + uz * stopDist + nz * (laneW * 0.5 + 0.12),
                angle,
                laneW,
                1,
                0.38
              );
            }
          }

          // 3. Marka tengah: double solid yellow near junctions, dashed yellow on arterial straights, white on tertiary
          const cStart = startTrim + (startTrim > 0 && len >= 9.0 ? zebraLen + 2.4 : 0.4);
          const cEnd = len - endTrim - (endTrim > 0 && len >= 9.0 ? zebraLen + 2.4 : 0.4);
          const cSpan = cEnd - cStart;
          if (cSpan >= 1.8) {
            const solidMargin = Math.min(cSpan * 0.25, 4.2);
            const centerArr = isArterial ? yellowMarkingMats : whiteMarkingMats;
            if (isArterial && cSpan > 5.0) {
              // Double solid yellow near start/end intersection approaches
              if (startTrim > 0) {
                const sm = cStart + solidMargin * 0.5;
                for (const off of [-0.14, 0.14] as const) {
                  pushMark(centerArr, a.x + ux * sm + nx * off, topY + 0.001, a.z + uz * sm + nz * off, angle, 0.12, 1, solidMargin);
                }
              }
              if (endTrim > 0) {
                const em = cEnd - solidMargin * 0.5;
                for (const off of [-0.14, 0.14] as const) {
                  pushMark(centerArr, a.x + ux * em + nx * off, topY + 0.001, a.z + uz * em + nz * off, angle, 0.12, 1, solidMargin);
                }
              }
            }
            const dashFrom = isArterial && startTrim > 0 && cSpan > 5.0 ? cStart + solidMargin + 1.0 : cStart;
            const dashTo = isArterial && endTrim > 0 && cSpan > 5.0 ? cEnd - solidMargin - 1.0 : cEnd;
            const dashStep = 4.6;
            const dashLen = 2.25;
            for (let d = dashFrom + 0.9; d < dashTo - 0.6; d += dashStep) {
              const dl = Math.min(dashLen, dashTo - d);
              if (dl < 0.7) break;
              const dMid = d + dl * 0.5;
              pushMark(
                centerArr,
                a.x + ux * dMid,
                topY + 0.001,
                a.z + uz * dMid,
                angle,
                isArterial ? 0.16 : 0.14,
                1,
                dl
              );
              // Amber cat's-eye reflector (`mata kucing`) in the gap between yellow dashes
              if (isArterial && d + dashStep - 0.4 < dashTo) {
                const sd = d + dl + (dashStep - dashLen) * 0.5;
                if (sd < dashTo) {
                  pushMark(
                    roadStudMats,
                    a.x + ux * sd,
                    topY + 0.008,
                    a.z + uz * sd,
                    angle,
                    0.12,
                    0.024,
                    0.12
                  );
                }
              }
            }

            // 4. Marka pembagi lajur (dashed white lane divider lines on wide roads >= 9.0m)
            if (r.width >= 9.0) {
              const laneDivOffset = r.width * 0.25;
              for (let d = dashFrom + 1.2; d < dashTo - 0.8; d += 5.0) {
                const dl = Math.min(2.0, dashTo - d);
                if (dl < 0.7) break;
                const dMid = d + dl * 0.5;
                for (const side of [-1, 1] as const) {
                  pushMark(
                    whiteMarkingMats,
                    a.x + ux * dMid + nx * laneDivOffset * side,
                    topY,
                    a.z + uz * dMid + nz * laneDivOffset * side,
                    angle,
                    0.12,
                    1,
                    dl
                  );
                }
              }
            }

            // 5. Panah arah lajur (directional lane arrows in Indonesia LHT lanes)
            if (cSpan >= 16) {
              const arrowLaneOffset = r.width >= 9.0 ? r.width * 0.125 : Math.max(1.25, halfW * 0.48);
              const arrowSpacing = 24;
              for (let ad = cStart + 8; ad < cEnd - 6; ad += arrowSpacing) {
                const axPos = a.x + ux * ad;
                const azPos = a.z + uz * ad;
                // Left-hand lane traveling a -> b (+normal, arrow points along +angle)
                pushMark(
                  arrowMarkingMats,
                  axPos + nx * arrowLaneOffset,
                  topY + 0.002,
                  azPos + nz * arrowLaneOffset,
                  angle,
                  1.1,
                  1,
                  2.9
                );
                // Left-hand lane traveling b -> a (-normal, arrow points along angle + PI)
                pushMark(
                  arrowMarkingMats,
                  axPos - nx * arrowLaneOffset,
                  topY + 0.002,
                  azPos - nz * arrowLaneOffset,
                  angle + Math.PI,
                  1.1,
                  1,
                  2.9
                );
              }
            }
          }
        } else if (stripeMat && !isSungai && !isSaluran && !isTrotoar && !isGangKecil && len >= 4.0) {
          // Lv 3 regular kampung asphalt roads also use the batched white InstancedMesh
          const ux = dx / len;
          const uz = dz / len;
          const step = 4.2;
          for (let d = 1.6; d < len - 1.2; d += step) {
            const dl = Math.min(1.9, len - d);
            const dMid = d + dl * 0.5;
            pushMark(
              whiteMarkingMats,
              a.x + ux * dMid,
              topY,
              a.z + uz * dMid,
              angle,
              0.14,
              1,
              dl
            );
          }
        }

        if (!bestSegMid || len > bestSegMid.len) {
          bestSegMid = { x: mx, z: mz, len };
        }
      }

      const trimmedName = (r.name ?? '').trim();
      if (bestSegMid && !genericRoadNames.has(trimmedName) && (isCustom || bestSegMid.len >= 5)) {
        const tooClose = placedRoadLabels.some(
          (pl) =>
            pl.name.toLowerCase() === trimmedName.toLowerCase() &&
            Math.hypot(pl.x - bestSegMid!.x, pl.z - bestSegMid!.z) < 28
        );
        if (!tooClose) {
          placedRoadLabels.push({ name: trimmedName, x: bestSegMid.x, z: bestSegMid.z });
          const sprite = buildRoadLabelSprite(trimmedName, isCustom);
          sprite.position.set(bestSegMid.x, isCustom ? 2.4 : 2.1, bestSegMid.z);
          roadGroup.add(sprite);
        }
      }

      this.worldGroup.add(roadGroup);
      this.buildingObjects.push(roadGroup);
    }

    // Smooth sloped hexagon-paved apron ramps connecting every gang mouth seamlessly to asphalt edge
    if (gangMouths.length > 0) {
      const apronGroup = new THREE.Group();
      apronGroup.name = 'gang_mouth_aprons';
      const baseApronLen = this.worldScale > 1.2 ? 4.8 : 3.2;
      for (const gm of gangMouths) {
        // Measure distance from asphalt edge to nearest gang vertex so there is zero gap even for offset gangs
        let reach = baseApronLen;
        for (const { road } of gangRoadsForMouths) {
          for (const pt of road.points) {
            const rx = pt.x - gm.x;
            const rz = pt.z - gm.z;
            const along = Math.abs(rx * gm.roadDirX + rz * gm.roadDirZ);
            if (along > gm.cutHalfAlongRoad + 1.5) continue;
            const out = rx * gm.sideDirX + rz * gm.sideDirZ;
            if (out > gm.roadHalfWidth + 0.2 && out < gm.roadHalfWidth + 7.5) {
              reach = Math.max(reach, out - gm.roadHalfWidth + 0.8);
            }
          }
        }
        const apronGeo = buildGangMouthApronGeo(gm, Math.min(8.2, reach));
        const apronMesh = new THREE.Mesh(apronGeo, this.hexPaving.material);
        apronMesh.receiveShadow = true;
        apronGroup.add(apronMesh);
        this.walkableMeshes.push(apronMesh);
      }
      this.worldGroup.add(apronGroup);
    }

    // Emit GPU-instanced road markings & kanstin curbs (only ~6 draw calls for the entire town!)
    const flatMarkGeo = new THREE.PlaneGeometry(1, 1);
    flatMarkGeo.rotateX(-Math.PI / 2);
    const curbBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const emitMarkBatch = (
      data: number[],
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      renderOrder = 1
    ) => {
      const count = data.length / 16;
      if (count <= 0) return;
      const inst = new THREE.InstancedMesh(geo, mat, count);
      for (let i = 0; i < count; i++) {
        markMatTmp.fromArray(data, i * 16);
        inst.setMatrixAt(i, markMatTmp);
      }
      inst.count = count;
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.castShadow = false;
      inst.receiveShadow = true;
      inst.frustumCulled = false;
      inst.matrixAutoUpdate = false;
      inst.updateMatrix();
      inst.renderOrder = renderOrder;
      this.worldGroup.add(inst);
    };
    emitMarkBatch(whiteMarkingMats, flatMarkGeo, whiteMarkingMat, 1);
    emitMarkBatch(yellowMarkingMats, flatMarkGeo, yellowMarkingMat, 1);
    emitMarkBatch(arrowMarkingMats, flatMarkGeo, arrowMarkingMat, 2);
    emitMarkBatch(kanstinWhiteMats, curbBoxGeo, kanstinWhiteMat, 0);
    emitMarkBatch(kanstinDarkMats, curbBoxGeo, kanstinDarkMat, 0);
    emitMarkBatch(roadStudMats, curbBoxGeo, roadStudMat, 2);

    // Evaluate drainage-to-river connectivity & create dynamic floodwater plane
    this.drainageInfo = this.evaluateDrainageConnectivity();
    const floodMat = new THREE.MeshPhysicalMaterial({
      color: 0x3f6d88,
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const floodMesh = new THREE.Mesh(new THREE.PlaneGeometry(340, 340), floodMat);
    floodMesh.rotation.x = -Math.PI / 2;
    floodMesh.position.y = 0.02;
    floodMesh.visible = false;
    floodMesh.renderOrder = 2;
    this.worldGroup.add(floodMesh);
    this.floodMat = floodMat;
    this.floodMesh = floodMesh;
    this.lastFloodEmitKey = '';

    const isCustomEmpty = this.map.source === 'custom_empty';

    // Subtle origin marker when land is completely empty so starting spot feels intentional
    if (isCustomEmpty && this.map.roads.length === 0 && this.map.buildings.length === 0) {
      const originRing = new THREE.Mesh(
        new THREE.RingGeometry(1.8, 2.15, 36),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      originRing.rotation.x = -Math.PI / 2;
      originRing.position.set(0, 0.03, 0);
      this.worldGroup.add(originRing);

      const gridHelper = new THREE.GridHelper(120, 24, 0xffffff, 0xffffff);
      const gm = gridHelper.material as THREE.Material;
      gm.transparent = true;
      gm.opacity = 0.14;
      gridHelper.position.y = 0.02;
      this.worldGroup.add(gridHelper);
    }

    // Lapangan Mini / Teras walkable gray marking only in legacy preset/OSM mode (demolishable!)
    if (!isCustomEmpty && !this.overrides.starter_plaza?.demolished) {
      const plaza = new THREE.Mesh(
        new THREE.PlaneGeometry(10.5, 9.5),
        new THREE.MeshStandardMaterial({
          color: 0xb0b6be,
          roughness: 0.94,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -3,
        })
      );
      plaza.rotation.x = -Math.PI / 2;
      plaza.position.set(0, 0.04, 5.5);
      plaza.receiveShadow = true;
      plaza.userData = {
        buildingId: 'starter_plaza',
        targetLabel: 'Teras / Lapangan Awal',
        targetKind: 'house' as BuildingKind,
      };
      this.worldGroup.add(plaza);
      this.buildingObjects.push(plaza);
      this.walkableMeshes.push(plaza);
    }

    // Track which landmark kinds were explicitly placed by user / Admin
    const overriddenKinds = new Set<string>();
    for (const b of this.map.buildings) {
      const ov = this.overrides[b.id];
      if (ov && !ov.demolished && ov.kind !== 'house') overriddenKinds.add(ov.kind);
    }

    // Group repeated catalog GLB placements so >=2 copies share one GPU InstancedMesh per sub-mesh
    const catalogBatchMap = new Map<
      string,
      {
        spec: NonNullable<ReturnType<typeof getCatalogModel>>;
        entries: CatalogInstanceEntry[];
      }
    >();
    const catalogColliderRefits = new Map<string, Array<() => void>>();
    const indoCollector = new IndoInstanceCollector();
    const indoDetailDistSq = this.isLowRamMobile
      ? 26 * 26
      : this.isMobileDevice
        ? 40 * 40
        : 58 * 58;

    // Extruded kampung houses from OSM / fallback — transformed live by Admin overrides & recorded place kinds!
    for (const b of this.map.buildings) {
      const ov = this.overrides[b.id];
      if (ov?.demolished) continue;
      const effectiveKind = ov?.kind ?? b.suggestedKind;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const p of b.polygon) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
      }
      const bw = Math.max(3.6, maxX - minX);
      const bd = Math.max(3.6, maxZ - minZ);
      const poly0 = b.polygon[0];
      const poly1 = b.polygon[1];
      const buildingRotY = poly0 && poly1 ? -Math.atan2(poly1.z - poly0.z, poly1.x - poly0.x) : 0;

      let obj: THREE.Group;
      let badgeColor = '#f2b705';
      let isWorldOriginMesh = false;
      let isWalkableZone = false;

      if (ov?.kind === 'poskamling') {
        const pk = buildPoskamling(
          this.textures,
          this.facilityLevels.poskamling,
          ov?.label || b.name || undefined
        );
        pk.group.position.set(b.cx, 0, b.cz);
        pk.group.rotation.y = buildingRotY;
        if (b.polygon.length === 4 && (bw > 14 || bd > 12)) {
          const s = Math.min(2.2, Math.max(0.75, Math.min(bw / 8.5, bd / 7)));
          pk.group.scale.set(s, Math.min(1.4, Math.max(0.85, s * 0.9)), s);
        }
        this.kentonganMesh = pk.kentonganMesh;
        this.lampBulbMats.push(pk.lampBulb);
        const pkScale =
          b.polygon.length === 4 && (bw > 14 || bd > 12)
            ? Math.min(2.2, Math.max(0.75, Math.min(bw / 8.5, bd / 7)))
            : 1;
        const pkScaleY = pkScale !== 1 ? Math.min(1.4, Math.max(0.85, pkScale * 0.9)) : 1;
        this.registerLocalNightLight(
          b.cx,
          0,
          b.cz,
          buildingRotY,
          pkScale,
          pkScaleY,
          pkScale,
          0,
          this.facilityLevels.poskamling === 3 ? 4.4 : 2.8,
          0.8,
          0xffcf6e,
          this.facilityLevels.poskamling === 3 ? 18 : 14,
          1.7
        );
        obj = pk.group;
        badgeColor = '#a3e635';
      } else if (ov?.kind === 'warung') {
        const w = buildWarungMbaSri(this.textures, ov?.label || b.name || undefined);
        w.group.position.set(b.cx, 0, b.cz);
        w.group.rotation.y = buildingRotY;
        if (b.polygon.length === 4 && (bw > 14 || bd > 12)) {
          const s = Math.min(2.1, Math.max(0.75, Math.min(bw / 8.5, bd / 7)));
          w.group.scale.set(s, Math.min(1.4, Math.max(0.85, s * 0.9)), s);
        }
        this.lampBulbMats.push(w.lampBulb);
        const wScale =
          b.polygon.length === 4 && (bw > 14 || bd > 12)
            ? Math.min(2.1, Math.max(0.75, Math.min(bw / 8.5, bd / 7)))
            : 1;
        const wScaleY = wScale !== 1 ? Math.min(1.4, Math.max(0.85, wScale * 0.9)) : 1;
        this.registerLocalNightLight(
          b.cx,
          0,
          b.cz,
          buildingRotY,
          wScale,
          wScaleY,
          wScale,
          2,
          2.4,
          0,
          0xffd27d,
          13,
          1.8
        );
        this.spawnSteamEmitter(
          this.steamGroup,
          this.steamParticles,
          b.cx + Math.cos(buildingRotY) * 0.9,
          2.05,
          b.cz - Math.sin(buildingRotY) * 0.9,
          4,
          'steam'
        );
        obj = w.group;
        badgeColor = '#fb923c';
      } else if (ov?.kind === 'warung_madura') {
        const wm = buildWarungMadura(
          this.textures,
          ov?.label || b.name || undefined,
          ov?.color
        );
        wm.group.position.set(b.cx, 0, b.cz);
        wm.group.rotation.y = buildingRotY;
        const wmScale =
          b.polygon.length === 4 && (bw > 14 || bd > 12)
            ? Math.min(2.0, Math.max(0.85, Math.min(bw / 8.5, bd / 7)))
            : 1;
        if (wmScale !== 1) {
          wm.group.scale.set(wmScale, Math.min(1.4, Math.max(0.85, wmScale * 0.9)), wmScale);
        }
        wm.lampBulbs.forEach((m) => this.lampBulbMats.push(m));
        const wmScaleY = wmScale !== 1 ? Math.min(1.4, Math.max(0.85, wmScale * 0.9)) : 1;
        this.registerLocalNightLight(
          b.cx,
          0,
          b.cz,
          buildingRotY,
          wmScale,
          wmScaleY,
          wmScale,
          0,
          2.5,
          3.2,
          0xfff4d6,
          16,
          1.5
        );
        // Spawn Cak Mat (Warung Madura NPC) right in front of the counter facing outward!
        const cakProfile = NPC_PROFILES.find((n) => n.id === 'cak_madura');
        if (cakProfile) {
          const built = buildNpcGroup(cakProfile, this.textures);
          const localFrontDist = 3.55 * wmScale;
          const npcX = b.cx + Math.sin(buildingRotY) * localFrontDist;
          const npcZ = b.cz + Math.cos(buildingRotY) * localFrontDist;
          built.rig.root.position.set(npcX, 0, npcZ);
          built.rig.root.rotation.y = buildingRotY;
          this.worldGroup.add(built.rig.root);
          this.npcRigs.push({
            id: cakProfile.id,
            name: cakProfile.name,
            x: npcX,
            y: 0,
            targetY: 0,
            groundTimer: Math.random() * 0.25,
            z: npcZ,
            baseRotY: buildingRotY,
            rig: built.rig,
            marker: built.marker,
          });
        }
        obj = wm.group;
        badgeColor = '#e11d48';
      } else if (effectiveKind === 'musala' || (!ov && b.landmarkType === 'masjid')) {
        const isBigMasjid = Math.max(bw, bd) >= 22;
        obj = buildMusala(
          this.textures,
          Math.max(this.facilityLevels.musala, isBigMasjid ? 3 : 2),
          ov?.label || b.name || undefined,
          ov?.color
        );
        const minSide = Math.min(bw, bd);
        const baseScale = minSide / 11;
        if (minSide >= 16 || minSide <= 6.2 || isBigMasjid) {
          const s = Math.min(3.2, Math.max(0.62, baseScale));
          obj.scale.set(s, Math.min(2.4, Math.max(0.72, b.height / 5.4)), s);
        }
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = buildingRotY;
        badgeColor = '#34d399';
      } else if (effectiveKind === 'balai_rt') {
        const br = buildBalaiRt(ov?.label || b.name || 'BALAI RT', this.textures);
        if (bw >= 18 || bd >= 15 || bw <= 6.5) {
          const s = Math.min(2.6, Math.max(0.68, Math.min(bw / 10, bd / 8.5)));
          br.group.scale.set(s, Math.min(1.6, Math.max(0.8, b.height / 5.0)), s);
        }
        br.group.position.set(b.cx, 0, b.cz);
        br.group.rotation.y = buildingRotY;
        this.lampBulbMats.push(br.lampBulb);
        const brSx =
          bw >= 18 || bd >= 15 || bw <= 6.5
            ? Math.min(2.6, Math.max(0.68, Math.min(bw / 10, bd / 8.5)))
            : 1;
        const brSy = brSx !== 1 ? Math.min(1.6, Math.max(0.8, b.height / 5.0)) : 1;
        this.registerLocalNightLight(
          b.cx,
          0,
          b.cz,
          buildingRotY,
          brSx,
          brSy,
          brSx,
          0,
          3.0,
          1.0,
          0xffd27d,
          18,
          1.6
        );
        obj = br.group;
        badgeColor = '#eab308';
      } else if (!ov && b.landmarkType === 'dome') {
        obj = buildDomeLandmark(b, this.textures);
        isWorldOriginMesh = true;
        badgeColor = '#0ea5e9';
      } else if (!ov && b.landmarkType === 'mall') {
        obj = buildMallLandmark(b, 0xf1f5f9, 0xf59e0b, this.textures, this.windowMats);
        isWorldOriginMesh = true;
        badgeColor = '#f59e0b';
      } else if (!ov && b.landmarkType === 'pasar') {
        obj = buildMallLandmark(b, 0xf7efe4, 0xf97316, this.textures, this.windowMats);
        isWorldOriginMesh = true;
        badgeColor = '#fb923c';
      } else if (!ov && b.landmarkType === 'kampus') {
        if (b.height < 1) {
          obj = buildLandmarkZone(b, 0x0d9488, 0x14b8a6);
          isWalkableZone = true;
        } else {
          obj = buildMallLandmark(b, 0xeef5f4, 0x0f766e, this.textures, this.windowMats);
        }
        isWorldOriginMesh = true;
        badgeColor = '#14b8a6';
      } else if (!ov && b.landmarkType === 'sekolah') {
        if (b.height < 1) {
          obj = buildLandmarkZone(b, 0x6366f1, 0x818cf8);
          isWalkableZone = true;
        } else {
          obj = buildMallLandmark(b, 0xf4f4f8, 0x6366f1, this.textures, this.windowMats);
        }
        isWorldOriginMesh = true;
        badgeColor = '#818cf8';
      } else if (!ov && b.landmarkType === 'ibadah') {
        obj = buildMallLandmark(b, 0xf5f3ff, 0x9333ea, this.textures, this.windowMats);
        isWorldOriginMesh = true;
        badgeColor = '#c084fc';
      } else if (ov?.kind === 'rumah_pemain') {
        const fit = this.computeLotFitAndRoadFacing(b, buildingRotY, bw, bd);
        const preRiverY = this.getRiverElevateYForBuilding(b);
        const hCfg = pickHouseConfig(b, ov, { isPlayerHome: true });
        const builtH = buildIndonesianHouse({
          width: fit.w,
          depth: fit.d,
          height: b.height || 3.8,
          config: hCfg,
          pool: this.indoMatPool,
          collector: indoCollector,
          worldX: b.cx,
          worldY: preRiverY,
          worldZ: b.cz,
          rotY: fit.rotY,
        });
        obj = builtH.group;
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = fit.rotY;
        this.indoDetailGroups.push({
          group: builtH.detailGroup,
          cx: b.cx,
          cz: b.cz,
          maxDistSq: indoDetailDistSq,
        });
        badgeColor = '#4ade80';
      } else if (effectiveKind === 'ruko' || (effectiveKind === 'warung' && !ov)) {
        const fit = this.computeLotFitAndRoadFacing(b, buildingRotY, bw, bd);
        const preRiverY = this.getRiverElevateYForBuilding(b);
        const rCfg = pickRukoConfig(b, ov);
        const builtR = buildIndonesianRuko({
          width: fit.w,
          depth: fit.d,
          height: b.height,
          config: rCfg,
          pool: this.indoMatPool,
          collector: indoCollector,
          worldX: b.cx,
          worldY: preRiverY,
          worldZ: b.cz,
          rotY: fit.rotY,
        });
        obj = builtR.group;
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = fit.rotY;
        this.indoDetailGroups.push({
          group: builtR.detailGroup,
          cx: b.cx,
          cz: b.cz,
          maxDistSq: indoDetailDistSq + 18 * 18,
        });
        badgeColor = effectiveKind === 'warung' ? '#fb923c' : '#38bdf8';
      } else if (ov?.kind === 'gapura') {
        const p0 = b.polygon[0];
        const p1 = b.polygon[1];
        const span = p0 && p1 ? Math.hypot(p1.x - p0.x, p1.z - p0.z) : bw;
        const rotY = p0 && p1 ? -Math.atan2(p1.z - p0.z, p1.x - p0.x) : 0;
        obj = buildGapura(
          ov.label || b.name || 'GAPURA',
          Math.max(6.4, span * 0.95),
          this.facilityLevels.gapura
        );
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = rotY;
        badgeColor = '#ef4444';
      } else if (effectiveKind === 'minimarket') {
        const p0 = b.polygon[0];
        const p1 = b.polygon[1];
        const p2 = b.polygon[2];
        const edgeW = p0 && p1 ? Math.hypot(p1.x - p0.x, p1.z - p0.z) : bw;
        const edgeD = p1 && p2 ? Math.hypot(p2.x - p1.x, p2.z - p1.z) : bd;
        const rotY = p0 && p1 ? -Math.atan2(p1.z - p0.z, p1.x - p0.x) : 0;
        const mm = buildMinimarket(
          edgeW,
          edgeD,
          b.height,
          ov?.label || b.name || 'INDOMARET',
          this.textures,
          this.renderer.capabilities.getMaxAnisotropy()
        );
        if (mm.lampBulbs[0]) {
          this.windowMats.push(mm.lampBulbs[0]);
          this.windowMatScales.set(mm.lampBulbs[0], 0.85 + ((Math.abs(Math.round(b.cx + b.cz)) % 5) * 0.1));
        }
        mm.lampBulbs.slice(1).forEach((m) => this.lampBulbMats.push(m));
        this.registerLocalNightLight(
          b.cx,
          0,
          b.cz,
          rotY,
          1,
          1,
          1,
          0,
          3.2,
          edgeD / 2 + 1.8,
          0xfff4d4,
          16,
          1.6
        );
        obj = mm.group;
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = rotY;
        badgeColor = '#0b5cab';
      } else if (isCommercialKind(effectiveKind)) {
        const p0 = b.polygon[0];
        const p1 = b.polygon[1];
        const p2 = b.polygon[2];
        const edgeW = p0 && p1 ? Math.hypot(p1.x - p0.x, p1.z - p0.z) : bw;
        const edgeD = p1 && p2 ? Math.hypot(p2.x - p1.x, p2.z - p1.z) : bd;
        const rotY = p0 && p1 ? -Math.atan2(p1.z - p0.z, p1.x - p0.x) : 0;
        const cm = buildCommercialBuilding(
          effectiveKind,
          edgeW,
          edgeD,
          b.height,
          this.textures,
          ov?.label || b.name || undefined,
          ov?.color,
          this.renderer.capabilities.getMaxAnisotropy()
        );
        cm.lampBulbs.forEach((m) => this.lampBulbMats.push(m));
        this.registerLocalNightLight(
          b.cx,
          0,
          b.cz,
          rotY,
          1,
          1,
          1,
          0,
          3.0,
          Math.max(edgeD, 4.8) / 2 + 1.8,
          cm.lightHex,
          16,
          1.5
        );
        obj = cm.group;
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = rotY;
        badgeColor =
          ov?.color && /^#[0-9a-fA-F]{6}$/.test(ov.color.trim())
            ? ov.color.trim()
            : COMMERCIAL_META[effectiveKind].accentHex;
      } else if (ov?.kind === 'billboard') {
        const p0 = b.polygon[0];
        const p1 = b.polygon[1];
        const edgeW = p0 && p1 ? Math.hypot(p1.x - p0.x, p1.z - p0.z) : bw;
        const rotY = p0 && p1 ? -Math.atan2(p1.z - p0.z, p1.x - p0.x) : 0;
        const bb = buildBillboard(
          edgeW,
          b.height,
          ov.label || b.name || 'PASANG IKLAN',
          ov.imageUrl,
          this.renderer.capabilities.getMaxAnisotropy()
        );
        if (bb.lampBulbs[0]) this.windowMats.push(bb.lampBulbs[0]);
        bb.lampBulbs.slice(1).forEach((m) => this.lampBulbMats.push(m));
        obj = bb.group;
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = rotY;
        badgeColor = '#f59e0b';
      } else if (ov?.kind === 'jembatan') {
        const p1 = b.polygon[1];
        const p2 = b.polygon[2];
        const edgeW = poly0 && p1 ? Math.hypot(p1.x - poly0.x, p1.z - poly0.z) : bw;
        const edgeD = p1 && p2 ? Math.hypot(p2.x - p1.x, p2.z - p1.z) : bd;
        const jm = buildJembatan(edgeW, edgeD, ov.label || b.name, ov.style);
        jm.lampBulbs.forEach((m) => this.lampBulbMats.push(m));
        if (jm.lampBulbs.length > 0) {
          this.registerNightLightAnchor(
            b.cx,
            2.4,
            b.cz,
            ov.style === 'modern_led' ? 0x7dd3fc : 0xffe8a3,
            18,
            1.4
          );
        }
        obj = jm.group;
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = buildingRotY;
        badgeColor =
          ov.style === 'modern_led'
            ? '#38bdf8'
            : ov.style === 'bambu_taman'
              ? '#4ade80'
              : ov.style === 'lengkung_cantik'
                ? '#fbbf24'
                : '#f87171';
      } else if (ov?.kind === 'jembatan_penyeberangan') {
        const p1 = b.polygon[1];
        const p2 = b.polygon[2];
        const edgeW = poly0 && p1 ? Math.hypot(p1.x - poly0.x, p1.z - poly0.z) : bw;
        const edgeD = p1 && p2 ? Math.hypot(p2.x - p1.x, p2.z - p1.z) : bd;
        const jpo = buildJembatanPenyeberangan(
          edgeW,
          edgeD,
          b.height || 4.6,
          ov.label || b.name,
          ov.style
        );
        jpo.lampBulbs.forEach((m) => this.lampBulbMats.push(m));
        this.registerNightLightAnchor(
          b.cx,
          Math.max(3.6, Math.min(7.0, b.height || 4.6)) + 1.8,
          b.cz,
          ov.style === 'modern_led' ? 0x7dd3fc : 0xffe8a3,
          22,
          1.35
        );
        obj = jpo.group;
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = buildingRotY;
        badgeColor =
          ov.style === 'modern_led'
            ? '#38bdf8'
            : ov.style === 'bambu_taman'
              ? '#4ade80'
              : ov.style === 'lengkung_cantik'
                ? '#fbbf24'
                : '#60a5fa';
      } else if (ov?.kind === 'keramba_ikan') {
        const p1 = b.polygon[1];
        const p2 = b.polygon[2];
        const edgeW = poly0 && p1 ? Math.hypot(p1.x - poly0.x, p1.z - poly0.z) : bw;
        const edgeD = p1 && p2 ? Math.hypot(p2.x - p1.x, p2.z - p1.z) : bd;
        const km = buildKerambaIkan(edgeW, edgeD, ov.label || b.name);
        obj = km.group;
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = buildingRotY;
        this.swimmingFish.push(...km.fishList);
        badgeColor = '#06b6d4';
      } else if (ov?.kind === 'tanaman_sayur') {
        const p1 = b.polygon[1];
        const p2 = b.polygon[2];
        const edgeW = poly0 && p1 ? Math.hypot(p1.x - poly0.x, p1.z - poly0.z) : bw;
        const edgeD = p1 && p2 ? Math.hypot(p2.x - p1.x, p2.z - p1.z) : bd;
        obj = buildTanamanSayur(edgeW, edgeD);
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = buildingRotY;
        badgeColor = '#22c55e';
      } else if (ov?.kind === 'tanaman_hias') {
        const p1 = b.polygon[1];
        const p2 = b.polygon[2];
        const edgeW = poly0 && p1 ? Math.hypot(p1.x - poly0.x, p1.z - poly0.z) : bw;
        const edgeD = p1 && p2 ? Math.hypot(p2.x - p1.x, p2.z - p1.z) : bd;
        obj = buildTanamanHias(edgeW, edgeD);
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = buildingRotY;
        badgeColor = '#ec4899';
      } else if (ov?.kind === 'pju') {
        const pju = buildPju(b.height || 6.2);
        pju.group.position.set(b.cx, 0, b.cz);
        pju.group.rotation.y = buildingRotY;
        this.lampBulbMats.push(pju.lampBulb);
        this.lampBulbScales.set(pju.lampBulb, pju.spec.bulbScale);
        const headZ =
          pju.spec.id === 'super'
            ? 2.12
            : pju.spec.id === 'besar'
              ? 1.98
              : pju.spec.id === 'kecil'
                ? 1.12
                : 1.55;
        this.registerLocalNightLight(
          b.cx,
          0,
          b.cz,
          buildingRotY,
          1,
          1,
          1,
          0,
          pju.spec.height + 0.12,
          headZ,
          pju.spec.id === 'super'
            ? 0xfff8e1
            : pju.spec.id === 'besar'
              ? 0xfff0c2
              : 0xffe8a3,
          pju.spec.distance,
          pju.spec.decay,
          pju.spec.intensityScale
        );
        obj = pju.group;
        badgeColor = '#facc15';
      } else if (ov?.kind === 'aset_3d') {
        const rawStyle = typeof ov.style === 'string' ? ov.style.trim() : '';
        const modelId = rawStyle.startsWith('glb:') ? rawStyle.slice(4) : rawStyle;
        const spec = getCatalogModel(modelId);
        const p1 = b.polygon[1];
        const p2 = b.polygon[2];
        const edgeW = poly0 && p1 ? Math.hypot(p1.x - poly0.x, p1.z - poly0.z) : bw;
        const edgeD = p1 && p2 ? Math.hypot(p2.x - p1.x, p2.z - p1.z) : bd;
        if (spec) {
          const targetH = Math.max(0.22, b.height || spec.height);
          isWalkableZone = Boolean(spec.walkable);
          obj = new THREE.Group();
          obj.userData.__isInstancedCatalogHost = true;
          if (
            spec.id === 'k_road_lamp' ||
            spec.id === 'traffic_light' ||
            spec.id === 'fuel_station' ||
            spec.id === 'pecel_lele_tent' ||
            spec.id === 'coffee_shop_glass'
          ) {
            this.registerNightLightAnchor(
              b.cx,
              Math.min(targetH * 0.9, 5.5),
              b.cz,
              spec.id === 'traffic_light' ? 0xffe8a3 : 0xfff0cc,
              spec.id === 'fuel_station' ? 24 : 16,
              1.45
            );
          }
          obj.position.set(b.cx, isWalkableZone ? 0.03 : 0, b.cz);
          obj.rotation.y = buildingRotY;
          badgeColor = spec.color;
          const batch = catalogBatchMap.get(spec.id) ?? { spec, entries: [] };
          batch.entries.push({
            buildingId: b.id,
            targetLabel: ov.label || b.name || spec.label,
            targetKind: 'aset_3d',
            x: b.cx,
            y: isWalkableZone ? 0.03 : 0,
            z: b.cz,
            rotY: buildingRotY,
            width: Math.max(0.6, edgeW || spec.width),
            depth: Math.max(0.6, edgeD || spec.depth),
            height: targetH,
            fitMode: spec.fitMode ?? 'contain',
          });
          catalogBatchMap.set(spec.id, batch);
        } else {
          const fit = this.computeLotFitAndRoadFacing(b, buildingRotY, bw, bd);
          const preRiverY = this.getRiverElevateYForBuilding(b);
          const hCfg = pickHouseConfig(b, ov);
          const builtH = buildIndonesianHouse({
            width: fit.w,
            depth: fit.d,
            height: b.height || 3.6,
            config: hCfg,
            pool: this.indoMatPool,
            collector: indoCollector,
            worldX: b.cx,
            worldY: preRiverY,
            worldZ: b.cz,
            rotY: fit.rotY,
          });
          obj = builtH.group;
          obj.position.set(b.cx, 0, b.cz);
          obj.rotation.y = fit.rotY;
          this.indoDetailGroups.push({
            group: builtH.detailGroup,
            cx: b.cx,
            cz: b.cz,
            maxDistSq: indoDetailDistSq,
          });
        }
      } else {
        const fit = this.computeLotFitAndRoadFacing(b, buildingRotY, bw, bd);
        const preRiverY = this.getRiverElevateYForBuilding(b);
        const hCfg = pickHouseConfig(b, ov);
        const builtH = buildIndonesianHouse({
          width: fit.w,
          depth: fit.d,
          height: b.height || 3.6,
          config: hCfg,
          pool: this.indoMatPool,
          collector: indoCollector,
          worldX: b.cx,
          worldY: preRiverY,
          worldZ: b.cz,
          rotY: fit.rotY,
        });
        obj = builtH.group;
        obj.position.set(b.cx, 0, b.cz);
        obj.rotation.y = fit.rotY;
        this.indoDetailGroups.push({
          group: builtH.detailGroup,
          cx: b.cx,
          cz: b.cz,
          maxDistSq: indoDetailDistSq,
        });
      }

      const displayLabel = ov?.label || b.name;
      if (
        displayLabel &&
        effectiveKind !== 'gapura' &&
        effectiveKind !== 'minimarket' &&
        !isCommercialKind(effectiveKind) &&
        effectiveKind !== 'billboard' &&
        effectiveKind !== 'jembatan' &&
        effectiveKind !== 'jembatan_penyeberangan' &&
        effectiveKind !== 'keramba_ikan'
      ) {
        const sprite = buildBuildingLabelSprite(displayLabel, badgeColor);
        const isMajorLandmark = Boolean(b.landmarkType && !ov);
        const labelScale = isMajorLandmark ? (isWalkableZone ? 3.2 : 2.35) : 1.0;
        sprite.scale.multiplyScalar(labelScale);
        const labelY = isWalkableZone
          ? 24
          : isMajorLandmark
            ? Math.max(18, b.height + 11)
            : Math.max(5.8, b.height + 2.8);
        sprite.position.set(0, labelY, 0);
        if (!isWorldOriginMesh) {
          obj.add(sprite);
        } else {
          sprite.position.set(b.cx, labelY, b.cz);
          this.worldGroup.add(sprite);
        }
      }

      const fallbackTargetLabel =
        effectiveKind === 'pju'
          ? 'Lampu Jalan (PJU)'
          : effectiveKind === 'tanaman_hias'
            ? 'Tanaman Hias'
            : effectiveKind === 'tanaman_sayur'
              ? 'Tanaman Sayur'
              : effectiveKind === 'jembatan'
                ? 'Jembatan'
                : effectiveKind === 'jembatan_penyeberangan'
                  ? 'Jembatan Penyeberangan (JPO)'
                  : effectiveKind === 'keramba_ikan'
                  ? 'Ternak Ikan'
                    : effectiveKind === 'warung_madura'
                    ? 'Warung Madura 24 Jam'
                    : isCommercialKind(effectiveKind)
                      ? COMMERCIAL_META[effectiveKind].defaultLabel
                      : effectiveKind === 'warung'
                    ? 'Warung'
                    : effectiveKind === 'musala'
                      ? 'Musala'
                      : effectiveKind === 'poskamling'
                        ? 'Poskamling'
                        : effectiveKind === 'gapura'
                          ? 'Gapura'
                          : effectiveKind === 'balai_rt'
                            ? 'Balai RT'
                            : effectiveKind === 'aset_3d'
                              ? getCatalogModel(ov?.style?.replace(/^glb:/, ''))?.label || 'Aset 3D'
                              : b.id;
      // Render custom polygon foundation plaza when user drew an irregular footprint (>4 vertices) for a public facility
      if (
        b.polygon.length > 4 &&
        !isWalkableZone &&
        (effectiveKind === 'musala' ||
          effectiveKind === 'balai_rt' ||
          effectiveKind === 'poskamling' ||
          effectiveKind === 'warung' ||
          effectiveKind === 'warung_madura' ||
          isCommercialKind(effectiveKind) ||
          effectiveKind === 'rumah_pemain' ||
          effectiveKind === 'minimarket')
      ) {
        const padShape = new THREE.Shape();
        padShape.moveTo(b.polygon[0].x, -b.polygon[0].z);
        for (let i = 1; i < b.polygon.length; i++) {
          padShape.lineTo(b.polygon[i].x, -b.polygon[i].z);
        }
        padShape.closePath();
        const padGeo = new THREE.ExtrudeGeometry(padShape, {
          depth: 0.24,
          bevelEnabled: false,
        });
        padGeo.rotateX(-Math.PI / 2);
        const padColor =
          effectiveKind === 'musala'
            ? 0xd6e8df
            : effectiveKind === 'balai_rt'
              ? 0xe8e1cf
              : effectiveKind === 'warung'
                ? 0xead8c8
                : 0xd9dde2;
        const padMesh = new THREE.Mesh(
          padGeo,
          new THREE.MeshStandardMaterial({ color: padColor, roughness: 0.9 })
        );
        padMesh.receiveShadow = true;
        padMesh.userData.buildingId = b.id;
        padMesh.userData.targetLabel = displayLabel || b.name || fallbackTargetLabel;
        padMesh.userData.targetKind = effectiveKind;
        this.worldGroup.add(padMesh);
        this.buildingObjects.push(padMesh);
      }

      // Auto-elevate buildings when a river passes underneath or through them (riverside stilt foundation)
      let riverElevateY = 0;
      const canElevateOverRiver =
        !isWalkableZone &&
        effectiveKind !== 'jembatan' &&
        effectiveKind !== 'jembatan_penyeberangan' &&
        effectiveKind !== 'keramba_ikan' &&
        effectiveKind !== 'tanaman_sayur' &&
        effectiveKind !== 'tanaman_hias' &&
        effectiveKind !== 'pju' &&
        effectiveKind !== 'gapura' &&
        effectiveKind !== 'billboard';
      if (canElevateOverRiver && this.riverSegments.length > 0) {
        const overlapsRiver = this.riverSegments.some((rs) => {
          const threshold = rs.halfW + 1.0;
          if (this.distPointToSegment(b.cx, b.cz, rs.ax, rs.az, rs.bx, rs.bz) <= threshold) {
            return true;
          }
          for (const pt of b.polygon) {
            if (this.distPointToSegment(pt.x, pt.z, rs.ax, rs.az, rs.bx, rs.bz) <= threshold) {
              return true;
            }
          }
          return false;
        });
        if (overlapsRiver) {
          riverElevateY = 1.65;
          obj.position.y += riverElevateY;
          const stiltsW =
            poly0 && poly1 ? Math.hypot(poly1.x - poly0.x, poly1.z - poly0.z) : bw;
          const poly2 = b.polygon[2];
          const stiltsD =
            poly1 && poly2 ? Math.hypot(poly2.x - poly1.x, poly2.z - poly1.z) : bd;
          const stilts = buildRiverStiltsFoundation(stiltsW, stiltsD, riverElevateY);
          stilts.position.set(b.cx, 0, b.cz);
          stilts.rotation.y = buildingRotY;
          stilts.userData.buildingId = b.id;
          stilts.userData.targetLabel = displayLabel || b.name || fallbackTargetLabel;
          stilts.userData.targetKind = effectiveKind;
          this.worldGroup.add(stilts);
          this.buildingObjects.push(stilts);
        }
      }

      // Facility & building beautification: teras/serambi, taman/bunga, or both
      if (
        canElevateOverRiver &&
        (ov?.style === 'teras' || ov?.style === 'taman' || ov?.style === 'lengkap')
      ) {
        const edgeW =
          poly0 && poly1 ? Math.hypot(poly1.x - poly0.x, poly1.z - poly0.z) : bw;
        const poly2 = b.polygon[2];
        const edgeD =
          poly1 && poly2 ? Math.hypot(poly2.x - poly1.x, poly2.z - poly1.z) : bd;
        const decor = buildFacilityBeautification(edgeW, edgeD, ov.style);
        decor.lampBulbs.forEach((m) => this.lampBulbMats.push(m));
        decor.group.position.set(b.cx, riverElevateY, b.cz);
        decor.group.rotation.y = buildingRotY;
        decor.group.userData.buildingId = b.id;
        decor.group.userData.targetLabel = displayLabel || b.name || fallbackTargetLabel;
        decor.group.userData.targetKind = effectiveKind;
        this.worldGroup.add(decor.group);
        this.buildingObjects.push(decor.group);
      }

      // Apply user-selected custom color to Masjid (badge) and other public facilities/buildings
      const validCustomHex =
        ov?.color && /^#[0-9a-fA-F]{6}$/.test(ov.color.trim()) ? ov.color.trim() : null;
      if (validCustomHex) {
        badgeColor = validCustomHex;
        if (
          effectiveKind !== 'musala' &&
          effectiveKind !== 'warung_madura' &&
          !isCommercialKind(effectiveKind) &&
          effectiveKind !== 'aset_3d' &&
          !isWalkableZone
        ) {
          const targetCol = new THREE.Color(validCustomHex);
          const clonedMap = new Map<THREE.Material, THREE.Material>();
          obj.traverse((child) => {
            if (!(child instanceof THREE.Mesh) || child instanceof THREE.Sprite) return;
            const tintMat = (m: THREE.Material): THREE.Material => {
              if (!(m instanceof THREE.MeshStandardMaterial)) return m;
              // Skip glowing bulbs/windows, transparent glass, and metallic gold accents
              if (m.transparent && m.opacity < 0.9) return m;
              if (m.emissiveIntensity > 0.08 && m.emissive.getHex() !== 0x000000) return m;
              if (m.metalness >= 0.6) return m;
              if (this.lampBulbMats.includes(m) || this.windowMats.includes(m)) return m;
              // Tint primary wall/plaster/light-colored painted surfaces while leaving very dark iron/tires untouched
              const hsl = { h: 0, s: 0, l: 0 };
              m.color.getHSL(hsl);
              const isPlaster = m.map === this.textures.plaster;
              if (!isPlaster && (hsl.l < 0.2 || hsl.l > 0.97)) return m;
              if (clonedMap.has(m)) return clonedMap.get(m)!;
              const clone = m.clone();
              // Preserve subtle luminance variation across wall vs trim
              clone.color.copy(targetCol).lerp(m.color, isPlaster ? 0.14 : 0.28);
              clonedMap.set(m, clone);
              return clone;
            };
            child.material = Array.isArray(child.material)
              ? child.material.map(tintMat)
              : tintMat(child.material);
          });
        }
      }

      obj.userData.buildingId = b.id;
      obj.userData.targetLabel = displayLabel || b.name || fallbackTargetLabel;
      obj.userData.targetKind = effectiveKind;
      this.worldGroup.add(obj);
      if (ov?.kind === 'jembatan' || ov?.kind === 'jembatan_penyeberangan') {
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh && child.userData?.walkable) {
            this.walkableMeshes.push(child);
          }
        });
      } else if (effectiveKind === 'unisma') {
        this.registerCampusWalkableMeshes(obj, obj.position.y);
      }
      if (!isWalkableZone && !obj.userData.__isInstancedCatalogHost) {
        this.buildingObjects.push(obj);
      }

      // Attach warm exterior porch / gate / sign-board lights to every real building (17:30–05:30)
      if (
        canElevateOverRiver &&
        effectiveKind !== 'aset_3d' &&
        !isWalkableZone &&
        Number.isFinite(b.cx) &&
        Number.isFinite(b.cz)
      ) {
        const extW =
          poly0 && poly1 ? Math.hypot(poly1.x - poly0.x, poly1.z - poly0.z) : bw;
        const poly2 = b.polygon[2];
        const extD =
          poly1 && poly2 ? Math.hypot(poly2.x - poly1.x, poly2.z - poly1.z) : bd;
        this.attachExteriorBuildingLights(
          b.cx,
          riverElevateY,
          b.cz,
          buildingRotY,
          extW,
          extD,
          b.height || 4.0,
          effectiveKind
        );
      }

      // Register unique opaque materials so walls fade see-through when blocking the camera in narrow alleys
      if (!isWalkableZone && !obj.userData.__isInstancedCatalogHost) {
        const seenMats = new Set<THREE.Material>();
        const recMats: Array<{ mat: THREE.Material; baseOpacity: number; baseTransparent: boolean }> = [];
        const recMeshes: THREE.Mesh[] = [];
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh && !(child instanceof THREE.Sprite)) {
            recMeshes.push(child);
            const list = Array.isArray(child.material) ? child.material : [child.material];
            for (const m of list) {
              if (!m || seenMats.has(m) || m.userData?.isSharedIndoMat) continue;
              seenMats.add(m);
              recMats.push({
                mat: m,
                baseOpacity: m.opacity ?? 1,
                baseTransparent: m.transparent,
              });
            }
          }
        });
        if (recMats.length > 0) {
          const halfDiag = Math.hypot(bw, bd) * 0.5 + 1.5;
          this.occluders.push({
            root: obj,
            mats: recMats,
            opacity: 1,
            cx: b.cx,
            cz: b.cz,
            radius: halfDiag,
            meshes: recMeshes,
          });
        }
      }

      const validBounds =
        Number.isFinite(minX) &&
        Number.isFinite(maxX) &&
        Number.isFinite(minZ) &&
        Number.isFinite(maxZ) &&
        Number.isFinite(b.cx) &&
        Number.isFinite(b.cz);

      // Exact polygon collision — never block players inside walkable campus/school zones, Poskamling, Gapura, or Jembatan
      if (
        validBounds &&
        !isWalkableZone &&
        ov?.kind !== 'poskamling' &&
        ov?.kind !== 'gapura' &&
        ov?.kind !== 'jembatan' &&
        ov?.kind !== 'jembatan_penyeberangan'
      ) {
        if (ov?.kind === 'billboard') {
          // Narrow concrete monopole footing so players can walk smoothly past roadside billboards
          this.colliders.push({
            kind: 'box',
            minX: b.cx - 0.78,
            maxX: b.cx + 0.78,
            minZ: b.cz - 0.78,
            maxZ: b.cz + 0.78,
          });
        } else if (ov?.kind === 'pju') {
          // Narrow streetlamp pole footing
          this.colliders.push({
            kind: 'box',
            minX: b.cx - 0.35,
            maxX: b.cx + 0.35,
            minZ: b.cz - 0.35,
            maxZ: b.cz + 0.35,
          });
        } else if (
          b.polygon.length <= 4 &&
          (ov?.kind === 'rumah_pemain' ||
            ov?.kind === 'warung' ||
            ov?.kind === 'warung_madura' ||
            ov?.kind === 'musala' ||
            ov?.kind === 'balai_rt')
        ) {
          const halfW = ov.kind === 'balai_rt' ? Math.max(4.2, bw * 0.42) : Math.max(2.3, bw * 0.36);
          const halfD = ov.kind === 'balai_rt' ? Math.max(3.5, bd * 0.42) : Math.max(2.0, bd * 0.36);
          const cos = Math.cos(-buildingRotY);
          const sin = Math.sin(-buildingRotY);
          const rotPts = [
            { x: -halfW, z: -halfD },
            { x: halfW, z: -halfD },
            { x: halfW, z: halfD },
            { x: -halfW, z: halfD },
          ].map((c) => ({
            x: b.cx + (c.x * cos - c.z * sin),
            z: b.cz + (c.x * sin + c.z * cos),
          }));
          let pMinX = Infinity;
          let pMaxX = -Infinity;
          let pMinZ = Infinity;
          let pMaxZ = -Infinity;
          for (const rp of rotPts) {
            if (rp.x < pMinX) pMinX = rp.x;
            if (rp.x > pMaxX) pMaxX = rp.x;
            if (rp.z < pMinZ) pMinZ = rp.z;
            if (rp.z > pMaxZ) pMaxZ = rp.z;
          }
          this.colliders.push({
            kind: 'poly',
            points: rotPts,
            minX: pMinX,
            maxX: pMaxX,
            minZ: pMinZ,
            maxZ: pMaxZ,
          });
        } else if (
          effectiveKind === 'unisma' ||
          (ov?.kind === 'aset_3d' &&
            (() => {
              const rawStyle = typeof ov.style === 'string' ? ov.style.trim() : '';
              const modelId = rawStyle.startsWith('glb:') ? rawStyle.slice(4) : rawStyle;
              const spec = getCatalogModel(modelId);
              const labelHint = `${ov.label ?? ''} ${b.name ?? ''} ${modelId}`.toLowerCase();
              return Boolean(
                rawStyle.startsWith('glb:') ||
                  labelHint.includes('unisma') ||
                  (spec && (spec.custom || spec.category === 'gedung'))
              );
            })())
        ) {
          const isUnismaKind = effectiveKind === 'unisma';
          const rawStyle = typeof ov?.style === 'string' ? ov.style.trim() : '';
          const modelId = rawStyle.startsWith('glb:') ? rawStyle.slice(4) : rawStyle;
          const spec = ov?.kind === 'aset_3d' ? getCatalogModel(modelId) : undefined;
          const labelHint = `${ov?.label ?? ''} ${b.name ?? ''} ${modelId}`.toLowerCase();

          const isRectPoly = b.polygon.length === 4;
          const poly2 = b.polygon[2];
          const edgeW =
            isRectPoly && poly0 && poly1 ? Math.hypot(poly1.x - poly0.x, poly1.z - poly0.z) : bw;
          const edgeD =
            isRectPoly && poly1 && poly2 ? Math.hypot(poly2.x - poly1.x, poly2.z - poly1.z) : bd;
          const effRotY = isRectPoly ? buildingRotY : 0;
          const cos = Math.cos(-effRotY);
          const sin = Math.sin(-effRotY);

          // Fit collider to the actual rendered contain-mode GLB footprint so empty padding stays walkable
          let visW = edgeW;
          let visD = edgeD;
          if (spec && spec.fitMode !== 'stretch') {
            const baseSize = getCachedCatalogBaseSize(spec.url);
            if (baseSize) {
              const targetH = Math.max(0.22, b.height || spec.height);
              const fitS = Math.min(edgeW / baseSize.x, targetH / baseSize.y, edgeD / baseSize.z);
              if (Number.isFinite(fitS) && fitS > 0) {
                visW = Math.min(edgeW, baseSize.x * fitS);
                visD = Math.min(edgeD, baseSize.z * fitS);
              }
            }
          }

          const isCampusHero =
            isUnismaKind || labelHint.includes('unisma') || edgeW >= 45 || edgeD >= 45;

          const computePolyForDims = (visW: number, visD: number) => {
            let halfW: number;
            let halfD: number;
            let shiftX = 0;
            let shiftZ = 0;

            if (isCampusHero) {
              // Keep front roads, sidewalks, gates, and courtyards walkable for UNISMA and giant campuses
              halfW = Math.max(3.5, visW * (isUnismaKind ? 0.40 : 0.34));
              halfD = Math.max(3.0, visD * 0.20);
              shiftZ = -visD * 0.18;

              const nearestRoad = this.findNearestRoadPoint(
                b.cx,
                b.cz,
                Math.max(edgeW, edgeD) * 0.95 + 28
              );
              if (nearestRoad) {
                const wx = nearestRoad.x - b.cx;
                const wz = nearestRoad.z - b.cz;
                const localX = wx * cos + wz * sin;
                const localZ = -wx * sin + wz * cos;
                if (Math.abs(localX) > Math.abs(localZ)) {
                  halfW = Math.max(3.0, visW * 0.20);
                  halfD = Math.max(3.5, visD * (isUnismaKind ? 0.40 : 0.34));
                  shiftX = localX >= 0 ? -visW * 0.18 : visW * 0.18;
                  shiftZ = 0;
                } else {
                  shiftX = 0;
                  shiftZ = localZ >= 0 ? -visD * 0.18 : visD * 0.18;
                }
              }
            } else {
              // Keep normal GLB building colliders strictly centered on the visible mesh (no invisible rear walls)
              halfW = Math.max(1.5, visW * 0.40);
              halfD = Math.max(1.5, visD * 0.40);
            }

            const rotPts = [
              { x: shiftX - halfW, z: shiftZ - halfD },
              { x: shiftX + halfW, z: shiftZ - halfD },
              { x: shiftX + halfW, z: shiftZ + halfD },
              { x: shiftX - halfW, z: shiftZ + halfD },
            ].map((c) => ({
              x: b.cx + (c.x * cos - c.z * sin),
              z: b.cz + (c.x * sin + c.z * cos),
            }));
            let pMinX = Infinity;
            let pMaxX = -Infinity;
            let pMinZ = Infinity;
            let pMaxZ = -Infinity;
            for (const rp of rotPts) {
              if (rp.x < pMinX) pMinX = rp.x;
              if (rp.x > pMaxX) pMaxX = rp.x;
              if (rp.z < pMinZ) pMinZ = rp.z;
              if (rp.z > pMaxZ) pMaxZ = rp.z;
            }
            return { points: rotPts, minX: pMinX, maxX: pMaxX, minZ: pMinZ, maxZ: pMaxZ };
          };

          const initPoly = computePolyForDims(visW, visD);
          const collider: PolyCollider = {
            kind: 'poly',
            ...initPoly,
            allowRoadPass: true,
          };
          this.colliders.push(collider);

          if (spec && spec.fitMode !== 'stretch' && !getCachedCatalogBaseSize(spec.url)) {
            const targetUrl = spec.url;
            const targetH = Math.max(0.22, b.height || spec.height);
            const list = catalogColliderRefits.get(targetUrl) ?? [];
            list.push(() => {
              const baseSize = getCachedCatalogBaseSize(targetUrl);
              if (!baseSize || !this.colliders.includes(collider)) return;
              const fitS = Math.min(edgeW / baseSize.x, targetH / baseSize.y, edgeD / baseSize.z);
              if (!Number.isFinite(fitS) || fitS <= 0) return;
              const nextPoly = computePolyForDims(
                Math.min(edgeW, baseSize.x * fitS),
                Math.min(edgeD, baseSize.z * fitS)
              );
              collider.points = nextPoly.points;
              collider.minX = nextPoly.minX;
              collider.maxX = nextPoly.maxX;
              collider.minZ = nextPoly.minZ;
              collider.maxZ = nextPoly.maxZ;
            });
            catalogColliderRefits.set(targetUrl, list);
          }
        } else if (b.polygon.length >= 3) {
          this.colliders.push({
            kind: 'poly',
            points: b.polygon,
            minX,
            maxX,
            minZ,
            maxZ,
          });
        } else {
          this.colliders.push({ kind: 'box', minX, maxX, minZ, maxZ });
        }
      }
    }

    const A = this.map.anchors;

    if (isCustomEmpty) {
      // Custom-built world: only spawn props & NPCs beside landmarks actually built by the user!
      if (overriddenKinds.has('rumah_pemain') && !this.overrides.prop_jemuran?.demolished) {
        const jemuran = buildJemuran();
        jemuran.group.position.set(A.jemuran.x, 0, A.jemuran.z);
        jemuran.group.userData = {
          buildingId: 'prop_jemuran',
          targetLabel: 'Jemuran Baju',
          targetKind: 'house' as BuildingKind,
        };
        this.worldGroup.add(jemuran.group);
        this.buildingObjects.push(jemuran.group);
        this.jemuranClothes = jemuran.clothesGroup;
      }

      if (overriddenKinds.has('poskamling')) {
        if (!this.overrides.prop_motor_1?.demolished) {
          const pv = createAsiaVehicleSlot('maxi_scooter_sport', {
            fallback: buildMotorMatic(0xd94e4e),
          });
          const motor1 = pv.group;
          motor1.position.set(A.poskamling.x - 3.6, 0, A.poskamling.z + 2.4);
          motor1.rotation.y = 0.6;
          motor1.userData = {
            buildingId: 'prop_motor_1',
            targetLabel: 'Motor Matic (Skuter)',
            targetKind: 'house' as BuildingKind,
          };
          this.worldGroup.add(motor1);
          this.buildingObjects.push(motor1);
          this.motor1Mesh = motor1;
          this.parkedVehicleAssets.push({ handle: pv, x: motor1.position.x, z: motor1.position.z });
        }
        const pakJai = NPC_PROFILES.find((n) => n.id === 'pak_jai');
        if (pakJai) {
          const built = buildNpcGroup(pakJai, this.textures);
          this.worldGroup.add(built.rig.root);
          this.npcRigs.push({
            id: pakJai.id,
            name: pakJai.name,
            x: A.poskamling.x + 2.2,
            y: 0,
            targetY: 0,
            groundTimer: Math.random() * 0.25,
            z: A.poskamling.z + 2.6,
            baseRotY: Math.PI,
            rig: built.rig,
            marker: built.marker,
          });
        }
      }

      if (overriddenKinds.has('warung')) {
        if (!this.overrides.prop_motor_2?.demolished) {
          const pv = createAsiaVehicleSlot('underbone_motorcycle', {
            fallback: buildMotorMatic(0x2b50aa),
          });
          const motor2 = pv.group;
          motor2.position.set(A.warung_sri.x + 3.6, 0, A.warung_sri.z + 2.0);
          motor2.rotation.y = -1.1;
          motor2.userData = {
            buildingId: 'prop_motor_2',
            targetLabel: 'Motor Bebek',
            targetKind: 'house' as BuildingKind,
          };
          this.worldGroup.add(motor2);
          this.buildingObjects.push(motor2);
          this.motor2Mesh = motor2;
          this.parkedVehicleAssets.push({ handle: pv, x: motor2.position.x, z: motor2.position.z });
        }
        if (!this.overrides.prop_bakso_cart?.demolished) {
          const pv = createAsiaVehicleSlot('bakso_cart', {
            onAllFailed: (slot) => {
              slot.add(createAsiaPropGroup(ASIA_MODEL_URLS.baksoCart, 1.72));
            },
          });
          const bakso = pv.group;
          bakso.position.set(A.warung_sri.x - 4.4, 0, A.warung_sri.z + 3.0);
          bakso.rotation.y = 0.4;
          bakso.userData = {
            buildingId: 'prop_bakso_cart',
            targetLabel: 'Gerobak Bakso Malang',
            targetKind: 'warung' as BuildingKind,
          };
          this.worldGroup.add(bakso);
          this.buildingObjects.push(bakso);
          this.baksoPos = { x: bakso.position.x, z: bakso.position.z };
          this.parkedVehicleAssets.push({ handle: pv, x: bakso.position.x, z: bakso.position.z });
          this.spawnSteamEmitter(
            this.steamGroup,
            this.steamParticles,
            bakso.position.x,
            1.62,
            bakso.position.z,
            5,
            'steam'
          );
        }
        if (!this.overrides.prop_gas_lpg?.demolished) {
          const gas = createAsiaPropGroup(ASIA_MODEL_URLS.gasCylinder, 0.58);
          gas.position.set(A.warung_sri.x + 2.2, 0, A.warung_sri.z - 1.5);
          gas.userData = {
            buildingId: 'prop_gas_lpg',
            targetLabel: 'Tabung Gas LPG',
            targetKind: 'house' as BuildingKind,
          };
          this.worldGroup.add(gas);
          this.buildingObjects.push(gas);
        }
        if (!this.overrides.prop_galon_air?.demolished) {
          const galon = createAsiaPropGroup(ASIA_MODEL_URLS.waterGallon, 0.52);
          galon.position.set(A.warung_sri.x + 2.8, 0, A.warung_sri.z - 1.4);
          galon.userData = {
            buildingId: 'prop_galon_air',
            targetLabel: 'Galon Air',
            targetKind: 'house' as BuildingKind,
          };
          this.worldGroup.add(galon);
          this.buildingObjects.push(galon);
        }
        const mbaSri = NPC_PROFILES.find((n) => n.id === 'mba_sri');
        if (mbaSri) {
          const built = buildNpcGroup(mbaSri, this.textures);
          this.worldGroup.add(built.rig.root);
          this.npcRigs.push({
            id: mbaSri.id,
            name: mbaSri.name,
            x: A.warung_sri.x - 2.6,
            y: 0,
            targetY: 0,
            groundTimer: Math.random() * 0.25,
            z: A.warung_sri.z + 1.8,
            baseRotY: 0,
            rig: built.rig,
            marker: built.marker,
          });
        }
      }

      if (overriddenKinds.has('musala')) {
        const pakHasan = NPC_PROFILES.find((n) => n.id === 'pak_hasan');
        if (pakHasan) {
          const built = buildNpcGroup(pakHasan, this.textures);
          this.worldGroup.add(built.rig.root);
          this.npcRigs.push({
            id: pakHasan.id,
            name: pakHasan.name,
            x: A.musala.x + 2.8,
            y: 0,
            targetY: 0,
            groundTimer: Math.random() * 0.25,
            z: A.musala.z + 2.8,
            baseRotY: -Math.PI / 2,
            rig: built.rig,
            marker: built.marker,
          });
        }
      }

      // Dynamic roadside street lamps in custom_empty mode scaled by `penerangan` level
      const lampLv = this.facilityLevels.penerangan;
      const lampSpacing = lampLv === 3 ? 18 : lampLv === 2 ? 24 : 36;
      const placedLamps: Array<{ x: number; z: number }> = [];
      const maxDynLights = lampLv === 3 ? 9 : lampLv === 2 ? 7 : 5;
      let dynLightCount = 0;

      for (const r of this.map.roads) {
        for (let i = 0; i < r.points.length - 1; i++) {
          const a = r.points[i];
          const b = r.points[i + 1];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const len = Math.hypot(dx, dz);
          if (len < 12) continue;
          const ux = dx / len;
          const uz = dz / len;
          const nx = uz;
          const nz = -ux;
          const edgeOffset = r.width / 2 + 0.85;
          const rotY = -Math.atan2(dz, dx) + Math.PI / 2;

          for (let d = 6; d < len - 4; d += lampSpacing) {
            const side = placedLamps.length % 2 === 0 ? 1 : -1;
            const rawLx = a.x + ux * d + nx * edgeOffset * side;
            const rawLz = a.z + uz * d + nz * edgeOffset * side;
            const safeLamp = relocateOutsideGangMouths(rawLx, rawLz, 0.7);
            const lx = safeLamp.x;
            const lz = safeLamp.z;
            if (Math.abs(lx) > 130 || Math.abs(lz) > 130) continue;
            const tooCloseLamp = placedLamps.some((p) => Math.hypot(p.x - lx, p.z - lz) < lampSpacing * 0.6);
            if (tooCloseLamp) continue;
            const hitsBuilding = this.map.buildings.some((mb) => Math.hypot(mb.cx - lx, mb.cz - lz) < 4.5);
            if (hitsBuilding) continue;

            const lampIndex = placedLamps.length;
            placedLamps.push({ x: lx, z: lz });
            const lampId = `auto_lamp_${lampIndex}`;
            if (this.overrides[lampId]?.demolished) continue;
            const lamp = buildStreetLamp(lampLv);
            lamp.group.position.set(lx, 0, lz);
            lamp.group.rotation.y = side === 1 ? rotY : rotY + Math.PI;
            lamp.group.userData = {
              buildingId: lampId,
              targetLabel: `Lampu Jalan #${lampIndex + 1}`,
              targetKind: 'pju' as BuildingKind,
            };
            this.worldGroup.add(lamp.group);
            this.buildingObjects.push(lamp.group);
            this.lampBulbMats.push(lamp.bulbMat);

            if (dynLightCount < maxDynLights && Math.hypot(lx, lz) < 75) {
              this.registerNightLightAnchor(
                lx,
                lampLv === 3 ? 5.2 : 4.2,
                lz,
                lampLv >= 2 ? 0xffdd94 : 0xffcf70,
                lampLv === 3 ? 22 : lampLv === 2 ? 18 : 14,
                1.6
              );
              dynLightCount++;
            }
            if (placedLamps.length >= 24) break;
          }
          if (placedLamps.length >= 24) break;
        }
        if (placedLamps.length >= 24) break;
      }

      // Distant soft horizon trees well outside the buildable RT area
      const horizonTrees: Array<[number, number, number]> = [
        [-130, -90, 1.9],
        [-75, -135, 2.0],
        [15, -140, 1.85],
        [95, -115, 2.1],
        [138, -40, 1.9],
        [136, 55, 2.0],
        [88, 128, 1.9],
        [0, 142, 2.1],
        [-92, 122, 1.85],
        [-136, 40, 2.0],
      ];
      for (let idx = 0; idx < horizonTrees.length; idx++) {
        const treeId = `auto_tree_h_${idx}`;
        if (this.overrides[treeId]?.demolished) continue;
        const [tx, tz, ts] = horizonTrees[idx];
        const proxy = this.treeSystem.addTree({
          id: treeId,
          label: `Pohon #${idx + 1}`,
          species: pickTreeSpeciesFromSeed(idx + 100, false),
          x: tx,
          z: tz,
          scale: ts * 0.85,
          seed: idx + 100,
        });
        this.buildingObjects.push(proxy);
      }

      this.treeSystem.finalize(this.playerX, this.playerZ);
      this.flushExteriorLightInstances();
      this.applyTaskVisuals();
      this.applyLabelVisibility(true);
      this.rebuildTraffic();
      this.ensurePlayerUnstuck(false);
      return;
    }

    // Default fallback landmarks if not yet mapped to an OSM building by Admin
    if (!overriddenKinds.has('rumah_pemain') && !this.overrides.starter_rumah_pemain?.demolished) {
      const starterCfg = pickHouseConfig(
        { id: 'starter_rumah_pemain', height: 4.0 },
        this.overrides.starter_rumah_pemain,
        { isPlayerHome: true }
      );
      const builtStarter = buildIndonesianHouse({
        width: 5.8,
        depth: 4.8,
        height: 4.0,
        config: starterCfg,
        pool: this.indoMatPool,
        collector: indoCollector,
        worldX: A.rumah_pemain.x,
        worldY: 0,
        worldZ: A.rumah_pemain.z,
        rotY: 0,
      });
      const rumahPemain = builtStarter.group;
      rumahPemain.position.set(A.rumah_pemain.x, 0, A.rumah_pemain.z);
      rumahPemain.userData = {
        buildingId: 'starter_rumah_pemain',
        targetLabel: 'Rumah Warga (Awal)',
        targetKind: 'rumah_pemain' as BuildingKind,
      };
      this.worldGroup.add(rumahPemain);
      this.buildingObjects.push(rumahPemain);
      this.indoDetailGroups.push({
        group: builtStarter.detailGroup,
        cx: A.rumah_pemain.x,
        cz: A.rumah_pemain.z,
        maxDistSq: indoDetailDistSq,
      });
      this.attachExteriorBuildingLights(
        A.rumah_pemain.x,
        0,
        A.rumah_pemain.z,
        0,
        5.8,
        4.4,
        3.8,
        'rumah_pemain'
      );
      this.colliders.push({
        kind: 'box',
        minX: A.rumah_pemain.x - 2.8,
        maxX: A.rumah_pemain.x + 2.8,
        minZ: A.rumah_pemain.z - 2.1,
        maxZ: A.rumah_pemain.z + 2.1,
      });
    }

    if (!overriddenKinds.has('poskamling') && !this.overrides.starter_poskamling?.demolished) {
      const pkCustomLabel = this.overrides.starter_poskamling?.label?.trim() || undefined;
      const poskamling = buildPoskamling(
        this.textures,
        this.facilityLevels.poskamling,
        pkCustomLabel
      );
      poskamling.group.position.set(A.poskamling.x, 0, A.poskamling.z);
      poskamling.group.userData = {
        buildingId: 'starter_poskamling',
        targetLabel: pkCustomLabel || 'Poskamling (Awal)',
        targetKind: 'poskamling' as BuildingKind,
      };
      this.worldGroup.add(poskamling.group);
      this.buildingObjects.push(poskamling.group);
      if (pkCustomLabel) {
        const sp = buildBuildingLabelSprite(pkCustomLabel, '#a3e635');
        sp.position.set(A.poskamling.x, this.facilityLevels.poskamling === 3 ? 8.8 : 5.4, A.poskamling.z);
        this.worldGroup.add(sp);
      }
      this.kentonganMesh = poskamling.kentonganMesh;
      this.lampBulbMats.push(poskamling.lampBulb);
      this.registerNightLightAnchor(
        A.poskamling.x,
        this.facilityLevels.poskamling === 3 ? 4.4 : 2.8,
        A.poskamling.z + 0.5,
        0xffcf6e,
        this.facilityLevels.poskamling === 3 ? 18 : 14,
        1.7
      );
    }

    if (!overriddenKinds.has('warung') && !this.overrides.starter_warung?.demolished) {
      const wCustomLabel = this.overrides.starter_warung?.label?.trim() || undefined;
      const warung = buildWarungMbaSri(this.textures, wCustomLabel);
      warung.group.position.set(A.warung_sri.x, 0, A.warung_sri.z);
      warung.group.rotation.y = A.warung_sri.rotY;
      warung.group.userData = {
        buildingId: 'starter_warung',
        targetLabel: wCustomLabel || 'Warung Mba Sri (Awal)',
        targetKind: 'warung' as BuildingKind,
      };
      this.worldGroup.add(warung.group);
      this.buildingObjects.push(warung.group);
      this.attachExteriorBuildingLights(
        A.warung_sri.x,
        0,
        A.warung_sri.z,
        A.warung_sri.rotY,
        4.2,
        3.6,
        3.2,
        'warung'
      );
      if (wCustomLabel) {
        const sp = buildBuildingLabelSprite(wCustomLabel, '#fb923c');
        sp.position.set(A.warung_sri.x, 5.2, A.warung_sri.z);
        this.worldGroup.add(sp);
      }
      this.lampBulbMats.push(warung.lampBulb);
      this.registerNightLightAnchor(
        A.warung_sri.x + 2.2,
        2.4,
        A.warung_sri.z,
        0xffd27d,
        13,
        1.8
      );
      this.spawnSteamEmitter(
        this.steamGroup,
        this.steamParticles,
        A.warung_sri.x + Math.cos(A.warung_sri.rotY) * 0.9,
        2.05,
        A.warung_sri.z - Math.sin(A.warung_sri.rotY) * 0.9,
        4,
        'steam'
      );
      this.colliders.push({
        kind: 'box',
        minX: A.warung_sri.x - 1.6,
        maxX: A.warung_sri.x + 1.6,
        minZ: A.warung_sri.z - 2.2,
        maxZ: A.warung_sri.z + 2.2,
      });
    }

    if (
      !overriddenKinds.has('warung_madura') &&
      !this.overrides.starter_warung_madura?.demolished
    ) {
      const wmCustomLabel = this.overrides.starter_warung_madura?.label?.trim() || undefined;
      const wmCustomColor = this.overrides.starter_warung_madura?.color;
      const wmX = 13;
      const wmZ = 16.5;
      const wmRotY = 0;
      const wm = buildWarungMadura(this.textures, wmCustomLabel, wmCustomColor);
      wm.group.position.set(wmX, 0, wmZ);
      wm.group.rotation.y = wmRotY;
      wm.group.userData = {
        buildingId: 'starter_warung_madura',
        targetLabel: wmCustomLabel || 'Warung Madura 24 Jam',
        targetKind: 'warung_madura' as BuildingKind,
      };
      this.worldGroup.add(wm.group);
      this.buildingObjects.push(wm.group);
      this.attachExteriorBuildingLights(wmX, 0, wmZ, wmRotY, 5.8, 4.4, 3.6, 'warung_madura');
      wm.lampBulbs.forEach((m) => this.lampBulbMats.push(m));
      this.registerNightLightAnchor(wmX, 2.5, wmZ + 3.2, 0xfff4d6, 16, 1.5);
      this.colliders.push({
        kind: 'box',
        minX: wmX - 2.9,
        maxX: wmX + 2.9,
        minZ: wmZ - 2.2,
        maxZ: wmZ + 2.2,
      });
      const cakProfile = NPC_PROFILES.find((n) => n.id === 'cak_madura');
      if (cakProfile) {
        const built = buildNpcGroup(cakProfile, this.textures);
        const npcX = wmX;
        const npcZ = wmZ + 3.55;
        built.rig.root.position.set(npcX, 0, npcZ);
        built.rig.root.rotation.y = wmRotY;
        this.worldGroup.add(built.rig.root);
        this.npcRigs.push({
          id: cakProfile.id,
          name: cakProfile.name,
          x: npcX,
          y: 0,
          targetY: 0,
          groundTimer: Math.random() * 0.25,
          z: npcZ,
          baseRotY: wmRotY,
          rig: built.rig,
          marker: built.marker,
        });
      }
    }

    if (!overriddenKinds.has('musala') && !this.overrides.starter_musala?.demolished) {
      const mCustomLabel = this.overrides.starter_musala?.label?.trim() || undefined;
      const musala = buildMusala(this.textures, this.facilityLevels.musala, mCustomLabel);
      musala.position.set(A.musala.x, 0, A.musala.z);
      musala.rotation.y = A.musala.rotY;
      musala.userData = {
        buildingId: 'starter_musala',
        targetLabel: mCustomLabel || 'Musala (Awal)',
        targetKind: 'musala' as BuildingKind,
      };
      this.worldGroup.add(musala);
      this.buildingObjects.push(musala);
      this.attachExteriorBuildingLights(
        A.musala.x,
        0,
        A.musala.z,
        A.musala.rotY,
        5.8,
        5.8,
        4.6,
        'musala'
      );
      if (mCustomLabel) {
        const sp = buildBuildingLabelSprite(mCustomLabel, '#34d399');
        sp.position.set(A.musala.x, this.facilityLevels.musala >= 3 ? 11.2 : 8.2, A.musala.z);
        this.worldGroup.add(sp);
      }
      this.colliders.push({
        kind: 'box',
        minX: A.musala.x - 2.6,
        maxX: A.musala.x + 2.6,
        minZ: A.musala.z - 2.9,
        maxZ: A.musala.z + 2.9,
      });
    }

    // Portal / Gapura Gang Dinoyo RT 1 / RW 5
    if (!this.overrides.starter_gapura?.demolished) {
      const gCustomLabel = this.overrides.starter_gapura?.label?.trim() || undefined;
      const portal = buildPortalGang(this.textures, gCustomLabel);
      portal.position.set(0, 0, 21.8);
      portal.userData = {
        buildingId: 'starter_gapura',
        targetLabel: gCustomLabel || 'Gapura Gang Dinoyo',
        targetKind: 'gapura' as BuildingKind,
      };
      this.worldGroup.add(portal);
      this.buildingObjects.push(portal);
    }

    // 3 Got / Saluran Air spots
    (['got_1', 'got_2', 'got_3'] as LandmarkAnchor['id'][]).forEach((gid, idx) => {
      const gotId = `starter_got_${idx + 1}`;
      if (this.overrides[gotId]?.demolished) return;
      const got = buildGotSpot();
      got.group.position.set(A[gid].x, 0, A[gid].z);
      if (idx === 2) got.group.rotation.y = Math.PI / 2;
      got.group.userData = {
        buildingId: gotId,
        targetLabel: `Saluran Air / Got #${idx + 1}`,
        targetKind: 'jembatan' as BuildingKind,
      };
      this.worldGroup.add(got.group);
      this.buildingObjects.push(got.group);
      this.gotTrashGroups.push(got.trashGroup);
      this.litterSystem.scatterGotCluster(
        idx,
        A[gid].x,
        A[gid].z,
        idx === 2 ? Math.PI / 2 : 0,
        22
      );
    });

    // Ibu's Jemuran
    if (!this.overrides.prop_jemuran?.demolished) {
      const jemuran = buildJemuran();
      jemuran.group.position.set(A.jemuran.x, 0, A.jemuran.z);
      jemuran.group.userData = {
        buildingId: 'prop_jemuran',
        targetLabel: 'Jemuran Baju',
        targetKind: 'house' as BuildingKind,
      };
      this.worldGroup.add(jemuran.group);
      this.buildingObjects.push(jemuran.group);
      this.jemuranClothes = jemuran.clothesGroup;
    }

    // Mbak-mbak's COD package box
    if (!this.overrides.prop_paket_cod?.demolished) {
      this.paketMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.45, 0.5),
        new THREE.MeshStandardMaterial({ color: 0xc69c6d, roughness: 0.85 })
      );
      this.paketMesh.position.set(A.paket_cod.x, 0.225, A.paket_cod.z);
      this.paketMesh.castShadow = true;
      this.paketMesh.userData = {
        buildingId: 'prop_paket_cod',
        targetLabel: 'Paket COD',
        targetKind: 'house' as BuildingKind,
      };
      this.worldGroup.add(this.paketMesh);
      this.buildingObjects.push(this.paketMesh);
    }

    // Parked authentic Indonesian vehicles & props (Asia 3D Assets GLB URL with LOD & fallback)
    if (!this.overrides.prop_motor_1?.demolished) {
      const pv = createAsiaVehicleSlot('maxi_scooter_sport', {
        fallback: buildMotorMatic(0xd94e4e),
      });
      const motor1 = pv.group;
      motor1.position.set(A.poskamling.x - 3.2, 0, A.poskamling.z + 2.2);
      motor1.rotation.y = 0.6;
      motor1.userData = {
        buildingId: 'prop_motor_1',
        targetLabel: 'Motor Matic (Skuter)',
        targetKind: 'house' as BuildingKind,
      };
      this.worldGroup.add(motor1);
      this.buildingObjects.push(motor1);
      this.motor1Mesh = motor1;
      this.parkedVehicleAssets.push({ handle: pv, x: motor1.position.x, z: motor1.position.z });
    }

    if (!this.overrides.prop_motor_2?.demolished) {
      const pv = createAsiaVehicleSlot('underbone_motorcycle', {
        fallback: buildMotorMatic(0x2b50aa),
      });
      const motor2 = pv.group;
      motor2.position.set(A.warung_sri.x + 3.2, 0, A.warung_sri.z + 1.8);
      motor2.rotation.y = -1.1;
      motor2.userData = {
        buildingId: 'prop_motor_2',
        targetLabel: 'Motor Bebek',
        targetKind: 'house' as BuildingKind,
      };
      this.worldGroup.add(motor2);
      this.buildingObjects.push(motor2);
      this.motor2Mesh = motor2;
      this.parkedVehicleAssets.push({ handle: pv, x: motor2.position.x, z: motor2.position.z });
    }

    if (!this.overrides.prop_angkot?.demolished) {
      const pv = createAsiaVehicleSlot('angkot', {
        onAllFailed: (slot) => {
          slot.add(
            createAsiaPropGroup(ASIA_MODEL_URLS.angkot, 1.98, {
              fallback: buildVehicleMesh('mobil', 0x0284c7).group,
            })
          );
        },
      });
      const angkot = pv.group;
      angkot.position.set(A.poskamling.x - 6.8, 0, A.poskamling.z + 10.5);
      angkot.rotation.y = Math.PI * 0.5;
      angkot.userData = {
        buildingId: 'prop_angkot',
        targetLabel: 'Angkot Malang',
        targetKind: 'house' as BuildingKind,
      };
      this.worldGroup.add(angkot);
      this.buildingObjects.push(angkot);
      this.parkedVehicleAssets.push({ handle: pv, x: angkot.position.x, z: angkot.position.z });
    }

    if (!this.overrides.prop_becak?.demolished) {
      const pv = createAsiaVehicleSlot('becak', {
        onAllFailed: (slot) => {
          slot.add(createAsiaPropGroup(ASIA_MODEL_URLS.becak, 1.55));
        },
      });
      const becak = pv.group;
      becak.position.set(A.warung_sri.x + 5.2, 0, A.warung_sri.z + 3.6);
      becak.rotation.y = -0.8;
      becak.userData = {
        buildingId: 'prop_becak',
        targetLabel: 'Becak Kampung',
        targetKind: 'house' as BuildingKind,
      };
      this.worldGroup.add(becak);
      this.buildingObjects.push(becak);
      this.parkedVehicleAssets.push({ handle: pv, x: becak.position.x, z: becak.position.z });
    }

    if (!this.overrides.prop_bakso_cart?.demolished) {
      const pv = createAsiaVehicleSlot('bakso_cart', {
        onAllFailed: (slot) => {
          slot.add(createAsiaPropGroup(ASIA_MODEL_URLS.baksoCart, 1.72));
        },
      });
      const bakso = pv.group;
      bakso.position.set(A.warung_sri.x - 4.4, 0, A.warung_sri.z + 3.2);
      bakso.rotation.y = 0.45;
      bakso.userData = {
        buildingId: 'prop_bakso_cart',
        targetLabel: 'Gerobak Bakso Malang',
        targetKind: 'warung' as BuildingKind,
      };
      this.worldGroup.add(bakso);
      this.buildingObjects.push(bakso);
      this.baksoPos = { x: bakso.position.x, z: bakso.position.z };
      this.parkedVehicleAssets.push({ handle: pv, x: bakso.position.x, z: bakso.position.z });
      this.spawnSteamEmitter(
        this.steamGroup,
        this.steamParticles,
        bakso.position.x,
        1.62,
        bakso.position.z,
        5,
        'steam'
      );
    }

    if (!this.overrides.prop_gas_lpg?.demolished) {
      const gas = createAsiaPropGroup(ASIA_MODEL_URLS.gasCylinder, 0.58);
      gas.position.set(A.warung_sri.x + 2.2, 0, A.warung_sri.z - 1.5);
      gas.userData = {
        buildingId: 'prop_gas_lpg',
        targetLabel: 'Tabung Gas LPG',
        targetKind: 'house' as BuildingKind,
      };
      this.worldGroup.add(gas);
      this.buildingObjects.push(gas);
    }

    if (!this.overrides.prop_galon_air?.demolished) {
      const galon = createAsiaPropGroup(ASIA_MODEL_URLS.waterGallon, 0.52);
      galon.position.set(A.warung_sri.x + 2.8, 0, A.warung_sri.z - 1.4);
      galon.userData = {
        buildingId: 'prop_galon_air',
        targetLabel: 'Galon Air',
        targetKind: 'house' as BuildingKind,
      };
      this.worldGroup.add(galon);
      this.buildingObjects.push(galon);
    }

    const bananaSpots: Array<[number, number, number, number]> = [
      [A.rumah_pemain.x - 5.2, A.rumah_pemain.z + 2.8, 3.3, 0.4],
      [A.musala.x + 5.6, A.musala.z + 2.4, 3.6, 1.9],
      [A.warung_sri.x - 6.0, A.warung_sri.z - 3.6, 3.1, 2.7],
    ];
    bananaSpots.forEach(([bx, bz, bh, br], idx) => {
      const pid = `prop_pisang_${idx + 1}`;
      if (this.overrides[pid]?.demolished) return;
      const proxy = this.treeSystem.addTree({
        id: pid,
        label: `Pohon Pisang #${idx + 1}`,
        species: 'pisang',
        x: bx,
        z: bz,
        scale: Math.max(0.75, bh / 3.15),
        rotY: br,
        seed: 500 + idx,
      });
      this.buildingObjects.push(proxy);
    });

    // Street lamps (key center lamp doubles as Pemuda's role task!)
    const lampSpots: Array<[number, number]> = [
      [A.lampu_gang.x, A.lampu_gang.z],
      [-12, 2.5],
      [12, 2.5],
      [0, -15],
      [18, 22],
    ];
    lampSpots.forEach(([rawLx, rawLz], i) => {
      const lampId = `auto_lamp_${i}`;
      if (this.overrides[lampId]?.demolished) return;
      const safeLamp = relocateOutsideGangMouths(rawLx, rawLz, 0.7);
      const lx = safeLamp.x;
      const lz = safeLamp.z;
      const lamp = buildStreetLamp(this.facilityLevels.penerangan);
      lamp.group.position.set(lx, 0, lz);
      lamp.group.userData = {
        buildingId: lampId,
        targetLabel: `Lampu Gang #${i + 1}`,
        targetKind: 'pju' as BuildingKind,
      };
      this.worldGroup.add(lamp.group);
      this.buildingObjects.push(lamp.group);
      this.lampBulbMats.push(lamp.bulbMat);
      if (i < (this.facilityLevels.penerangan >= 2 ? 5 : 3)) {
        this.registerNightLightAnchor(
          lx + 0.8,
          this.facilityLevels.penerangan === 3 ? 5.0 : 3.8,
          lz,
          0xffcf70,
          this.facilityLevels.penerangan === 3 ? 20 : this.facilityLevels.penerangan === 2 ? 17 : 15,
          1.7
        );
      }
    });

    // Natural outdoor perimeter trees (fading into horizon fog)
    const treeRing: Array<[number, number, number]> = [
      [-40, -28, 1.2],
      [-26, -34, 1.35],
      [-10, -35, 1.1],
      [8, -34, 1.25],
      [28, -33, 1.3],
      [42, -20, 1.15],
      [44, 0, 1.3],
      [43, 18, 1.15],
      [42, 34, 1.2],
      [-44, -8, 1.25],
      [-44, 12, 1.15],
      [-42, 32, 1.25],
      [9, 10, 0.92],
      [-8, -1, 0.88],
      [24, 9, 1.0],
    ];
    for (let idx = 0; idx < treeRing.length; idx++) {
      const treeId = `auto_tree_r_${idx}`;
      if (this.overrides[treeId]?.demolished) continue;
      const [tx, tz, ts] = treeRing[idx];
      const proxy = this.treeSystem.addTree({
        id: treeId,
        label: `Pohon #${idx + 1}`,
        species: pickTreeSpeciesFromSeed(idx + 1, true),
        x: tx,
        z: tz,
        scale: ts,
        seed: idx + 1,
      });
      this.buildingObjects.push(proxy);
    }
    this.treeSystem.finalize(this.playerX, this.playerZ);

    // GPU-instanced garden system (rumpun rumput, kembang sepatu, bougenville, melati in pots/beds, <= 30m culling)
    {
      const isOnAnyRoad = (gx: number, gz: number, pad = 0.65) =>
        this.map.roads.some((rd) => {
          const hw = (rd.width || 3) * 0.5 + pad;
          for (let i = 0; i < rd.points.length - 1; i++) {
            const a = rd.points[i];
            const b = rd.points[i + 1];
            if (pointToSegmentDistSq(gx, gz, a.x, a.z, b.x, b.z) < hw * hw) return true;
          }
          return false;
        });

      const grassMax = 260;
      const grassTints = [0xffffff, 0xe8f7c4, 0xd4eda4, 0xf2f7d4, 0xc4e095];
      let placedGrass = 0;
      const maxR = Math.min(115, Math.max(46, this.map.radius * 0.85));
      for (let attempt = 0; attempt < grassMax * 4 && placedGrass < grassMax; attempt++) {
        const s1 = Math.sin(attempt * 12.9898 + 1.23) * 43758.5453;
        const r1 = s1 - Math.floor(s1);
        const s2 = Math.sin(attempt * 78.233 + 4.56) * 43758.5453;
        const r2 = s2 - Math.floor(s2);
        const s3 = Math.sin(attempt * 37.719 + 7.89) * 43758.5453;
        const r3 = s3 - Math.floor(s3);
        const ang = r1 * Math.PI * 2;
        const rad = 10 + Math.sqrt(r2) * (maxR - 10);
        const gx = Math.cos(ang) * rad;
        const gz = Math.sin(ang) * rad;
        if (this.collidersCheckSlide(gx, gz)) continue;
        if (isOnAnyRoad(gx, gz, 0.65)) continue;

        this.gardenSystem.addPlant({
          plant: 'rumput',
          container: 'none',
          x: gx,
          y: 0,
          z: gz,
          scale: 0.72 + r3 * 0.68,
          rotY: r1 * Math.PI * 2,
          tintHex: grassTints[placedGrass % grassTints.length],
        });
        placedGrass++;
      }

      const flowerKinds: GardenPlantKind[] = ['kembang_sepatu', 'bougenville', 'melati'];
      const flowerTints = [0xffffff, 0xf8f0ea, 0xeef7e8, 0xfff7e6];
      let flowerIdx = 0;

      const tryAddGardenShrub = (
        gx: number,
        gz: number,
        container: 'pot' | 'bedengan',
        rotY: number,
        scale: number
      ) => {
        if (this.collidersCheckSlide(gx, gz)) return false;
        if (isOnAnyRoad(gx, gz, 0.9)) return false;
        this.gardenSystem.addPlant({
          plant: flowerKinds[flowerIdx % flowerKinds.length],
          container,
          x: gx,
          y: 0,
          z: gz,
          scale,
          rotY,
          tintHex: flowerTints[flowerIdx % flowerTints.length],
        });
        flowerIdx++;
        return true;
      };

      // Small pots & soil beds tucked near existing landmark margins (no collision or position shift)
      const landmarkSpots: Array<[number, number, 'pot' | 'bedengan', number]> = [
        [A.rumah_pemain.x - 3.6, A.rumah_pemain.z + 1.8, 'bedengan', 0],
        [A.rumah_pemain.x + 3.4, A.rumah_pemain.z + 2.2, 'pot', 0.4],
        [A.rumah_pemain.x + 4.3, A.rumah_pemain.z + 1.9, 'pot', 1.8],
        [A.warung_sri.x - 3.6, A.warung_sri.z + 2.4, 'pot', 0.9],
        [A.warung_sri.x + 3.8, A.warung_sri.z + 2.1, 'bedengan', 0.2],
        [A.musala.x - 4.4, A.musala.z + 3.1, 'bedengan', Math.PI * 0.5],
        [A.musala.x + 4.2, A.musala.z + 2.8, 'pot', 2.2],
        [A.poskamling.x - 2.6, A.poskamling.z + 1.8, 'pot', 1.1],
        [A.poskamling.x + 2.5, A.poskamling.z + 1.6, 'pot', 2.7],
      ];
      for (const [lx, lz, cont, rot] of landmarkSpots) {
        tryAddGardenShrub(lx, lz, cont, rot, cont === 'bedengan' ? 1.0 : 1.05);
      }

      // Potted / bedded flowering shrubs scattered alongside perimeter trees & yard margins
      for (let i = 0; i < treeRing.length; i++) {
        const [tx, tz] = treeRing[i];
        const ang = (i * 2.1 + 0.5) % (Math.PI * 2);
        const cont: 'pot' | 'bedengan' = i % 3 === 0 ? 'bedengan' : 'pot';
        tryAddGardenShrub(
          tx + Math.cos(ang) * 1.9,
          tz + Math.sin(ang) * 1.9,
          cont,
          ang,
          0.95 + (i % 3) * 0.1
        );
      }

      for (let attempt = 0; attempt < 220 && flowerIdx < 76; attempt++) {
        const s1 = Math.sin(attempt * 31.7 + 2.1) * 43758.5453;
        const r1 = s1 - Math.floor(s1);
        const s2 = Math.sin(attempt * 59.3 + 5.7) * 43758.5453;
        const r2 = s2 - Math.floor(s2);
        const ang = r1 * Math.PI * 2;
        const rad = 7 + Math.sqrt(r2) * 42;
        const gx = Math.cos(ang) * rad;
        const gz = Math.sin(ang) * rad;
        const cont: 'pot' | 'bedengan' = attempt % 4 === 0 ? 'bedengan' : 'pot';
        tryAddGardenShrub(gx, gz, cont, r1 * Math.PI * 2, 0.88 + r2 * 0.28);
      }

      this.gardenSystem.finalize(this.playerX, this.playerZ);

      // Ambient scattered litter: heavy in corners, drain/road edges, and dry leaves under trees (<= 40m culling)
      const cornerSpots: Array<[number, number, number, number]> = [
        [A.warung_sri.x - 3.2, A.warung_sri.z + 2.8, 2.1, 10],
        [A.warung_sri.x + 3.1, A.warung_sri.z - 2.4, 1.9, 8],
        [A.rumah_pemain.x + 3.6, A.rumah_pemain.z + 2.5, 2.0, 7],
        [A.poskamling.x - 2.4, A.poskamling.z + 1.9, 1.8, 8],
        [A.poskamling.x + 2.4, A.poskamling.z - 1.6, 1.8, 6],
        [A.musala.x + 4.0, A.musala.z + 2.6, 2.1, 6],
      ];
      cornerSpots.forEach(([cx, cz, rad, cnt], i) => {
        this.litterSystem.scatterCornerCluster(cx, cz, rad, cnt, 8100 + i * 73, false);
      });

      // Roadside edges / curb litter
      let roadEdgeSeed = 9200;
      for (const rd of this.map.roads) {
        if (rd.points.length < 2) continue;
        const hw = (rd.width || 3) * 0.5 + 0.4;
        const p0 = rd.points[0];
        const p1 = rd.points[1];
        const dx = p1.x - p0.x;
        const dz = p1.z - p0.z;
        const len = Math.hypot(dx, dz) || 1;
        const nx = -dz / len;
        const nz = dx / len;
        const mx = (p0.x + p1.x) * 0.5;
        const mz = (p0.z + p1.z) * 0.5;
        const side = roadEdgeSeed % 2 === 0 ? 1 : -1;
        this.litterSystem.scatterCornerCluster(mx + nx * hw * side, mz + nz * hw * side, 1.6, 5, roadEdgeSeed, false);
        roadEdgeSeed += 41;
        if (roadEdgeSeed > 9700) break;
      }

      // Dry leaves around tree bases
      treeRing.forEach(([tx, tz], i) => {
        this.litterSystem.scatterCornerCluster(tx, tz, 2.4, 7, 10200 + i * 59, true);
      });

      this.litterSystem.setGotCleaned(this.state.gotCleaned);
      this.litterSystem.finalize(this.playerX, this.playerZ);
    }

    // Spawn 4 julid NPCs + Mba Sri
    for (const npc of NPC_PROFILES) {
      const built = buildNpcGroup(npc, this.textures);
      this.worldGroup.add(built.rig.root);
      this.npcRigs.push({
        id: npc.id,
        name: npc.name,
        x: npc.x,
        y: 0,
        targetY: 0,
        groundTimer: Math.random() * 0.25,
        z: npc.z,
        baseRotY: npc.rotY,
        rig: built.rig,
        marker: built.marker,
      });
    }

    // Emit GPU-instanced catalog batches (1 draw call per sub-mesh for repeated models)
    for (const batch of catalogBatchMap.values()) {
      const { spec, entries } = batch;
      const fallbackHex = Number.parseInt(spec.color.replace('#', ''), 16) || 0x94a3b8;
      const refitList = catalogColliderRefits.get(spec.url);
      const shouldWalkOnCampus = Boolean(
        spec.walkable ||
          spec.custom ||
          spec.category === 'gedung' ||
          spec.label.toLowerCase().includes('unisma')
      );
      const onModelReady = (readyGroup: THREE.Group) => {
        if (this.disposed) return;
        if (refitList) {
          for (const fn of refitList) fn();
        }
        if (shouldWalkOnCampus) {
          this.registerCampusWalkableMeshes(readyGroup, spec.walkable ? 0.03 : 0);
        }
      };
      if (entries.length >= 2) {
        const instGroup = createInstancedCatalogBatch(spec.url, entries, {
          fallbackColor: fallbackHex,
          walkable: spec.walkable,
          onReady: onModelReady,
        });
        this.worldGroup.add(instGroup);
        this.buildingObjects.push(instGroup);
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
        this.worldGroup.add(single);
        this.buildingObjects.push(single);
      }
    }

    this.flushExteriorLightInstances();
    const indoInsts = indoCollector.flushToGroup(this.worldGroup, this.indoMatPool);
    for (const im of indoInsts) this.buildingObjects.push(im);

    // Freeze static world matrices & enforce frustum culling (skipping dynamic NPCs/fish/props)
    const dynamicNodes = new Set<THREE.Object3D>();
    for (const n of this.npcRigs) dynamicNodes.add(n.rig.root);
    for (const g of this.gotTrashGroups) dynamicNodes.add(g);
    for (const f of this.swimmingFish) dynamicNodes.add(f.mesh);
    if (this.kentonganMesh) dynamicNodes.add(this.kentonganMesh);
    if (this.jemuranClothes) dynamicNodes.add(this.jemuranClothes);
    if (this.paketMesh) dynamicNodes.add(this.paketMesh);
    if (this.motor1Mesh) dynamicNodes.add(this.motor1Mesh);
    if (this.motor2Mesh) dynamicNodes.add(this.motor2Mesh);
    if (this.floodMesh) dynamicNodes.add(this.floodMesh);
    for (const obj of this.buildingObjects) {
      if (dynamicNodes.has(obj)) continue;
      obj.traverse((child) => {
        if (dynamicNodes.has(child)) return;
        if (child instanceof THREE.Mesh || child instanceof THREE.Group) {
          if (child instanceof THREE.Mesh) child.frustumCulled = true;
          child.matrixAutoUpdate = false;
          child.updateMatrix();
        }
      });
    }

    this.rebuildWalkableIndex();
    for (let i = 0; i < this.npcRigs.length; i++) {
      const n = this.npcRigs[i];
      n.y = n.targetY = this.sampleWalkableGroundY(n.x, n.z, 0, 0.8);
      n.rig.root.position.set(n.x, n.y, n.z);
    }

    this.applyTaskVisuals();
    this.applyLabelVisibility(true);
    this.rebuildTraffic();
    this.ensurePlayerUnstuck(this.map.source === 'osm_live');
    this.playerY = this.sampleWalkableGroundY(this.playerX, this.playerZ, this.playerY, 0.8);
    if (this.playerRig) {
      this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    }
  }

  private initRainSystem() {
    const count = this.isLowRamMobile ? 100 : this.isMobileDevice ? 200 : 420;
    const positions = new Float32Array(count * 2 * 3);
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * 44;
      const ry = Math.random() * 22;
      const rz = (Math.random() - 0.5) * 44;
      const idx = i * 6;
      positions[idx] = rx;
      positions[idx + 1] = ry;
      positions[idx + 2] = rz;
      positions[idx + 3] = rx + 0.14;
      positions[idx + 4] = ry - 0.95;
      positions[idx + 5] = rz + 0.08;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xcbe3f7,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.rainTotalCount = count;
    const rainRatio =
      this.graphicsQuality === 'rendah' ? 0.42 : this.graphicsQuality === 'sedang' ? 0.72 : 1.0;
    geo.setDrawRange(0, Math.max(20, Math.round(count * rainRatio)) * 2);
    this.rainPositions = positions;
    this.scene.add(this.rainLines);
  }

  private evaluateDrainageConnectivity(): {
    hasRiver: boolean;
    totalDrains: number;
    connectedDrains: number;
  } {
    const drains = this.map.roads.filter((r) => {
      if (r.kind !== 'saluran_air' || r.points.length < 2) return false;
      const roadTargetId = r.id.startsWith('road_') ? r.id : `road_${r.id}`;
      return !this.overrides[roadTargetId]?.demolished;
    });
    const hasRiver = this.riverSegments.length > 0;
    if (!hasRiver || drains.length === 0) {
      return { hasRiver, totalDrains: drains.length, connectedDrains: 0 };
    }

    const connected = new Array<boolean>(drains.length).fill(false);
    const queue: number[] = [];

    for (let i = 0; i < drains.length; i++) {
      const pts = drains[i].points;
      const touchesRiver = pts.some((p) =>
        this.riverSegments.some(
          (rs) => this.distPointToSegment(p.x, p.z, rs.ax, rs.az, rs.bx, rs.bz) <= rs.halfW + 8.0
        )
      );
      if (touchesRiver) {
        connected[i] = true;
        queue.push(i);
      }
    }

    // BFS propagation for linked drainage branches
    while (queue.length > 0) {
      const curIdx = queue.shift()!;
      const curPts = drains[curIdx].points;
      for (let j = 0; j < drains.length; j++) {
        if (connected[j]) continue;
        const otherPts = drains[j].points;
        let linked = false;
        for (const p of otherPts) {
          for (let s = 0; s < curPts.length - 1; s++) {
            if (
              this.distPointToSegment(p.x, p.z, curPts[s].x, curPts[s].z, curPts[s + 1].x, curPts[s + 1].z) <= 6.5
            ) {
              linked = true;
              break;
            }
          }
          if (linked) break;
        }
        if (linked) {
          connected[j] = true;
          queue.push(j);
        }
      }
    }

    return {
      hasRiver,
      totalDrains: drains.length,
      connectedDrains: connected.filter(Boolean).length,
    };
  }

  private updateRain(dt: number) {
    if (!this.rainLines || !this.rainPositions) return;
    const cond = this.state.weatherCondition ?? 'cerah';
    const isRain = cond === 'hujan' || cond === 'deras';
    const isHeavy = cond === 'deras';
    this.rainLines.visible = isRain;

    // Update dynamic floodwater depending on rain + river-connected drainage
    // Flooding only appears once a river has been created and lacks connected drains.
    const needsFlood =
      isRain && this.drainageInfo.hasRiver && this.drainageInfo.connectedDrains === 0;
    const targetFloodLevel = needsFlood ? (isHeavy ? 0.25 : 0.17) : 0;
    this.floodLevel = THREE.MathUtils.lerp(
      this.floodLevel,
      targetFloodLevel,
      Math.min(1, dt * (needsFlood ? 0.35 : 0.65))
    );
    this.floodActive = needsFlood && this.floodLevel > 0.04;
    if (this.floodMesh && this.floodMat) {
      const visible = this.floodLevel > 0.015;
      this.floodMesh.visible = visible;
      if (visible) {
        this.floodMesh.position.y = this.floodLevel;
        this.floodMat.opacity = Math.min(isHeavy ? 0.54 : 0.42, this.floodLevel * 2.15);
      }
    }
    const emitKey = `${isRain ? 1 : 0}:${needsFlood ? 1 : 0}:${this.drainageInfo.hasRiver ? 1 : 0}:${this.drainageInfo.connectedDrains}:${this.drainageInfo.totalDrains}`;
    if (emitKey !== this.lastFloodEmitKey) {
      this.lastFloodEmitKey = emitKey;
      this.callbacks.onFloodChange?.({
        raining: isRain,
        flooded: needsFlood,
        hasRiver: this.drainageInfo.hasRiver,
        totalDrains: this.drainageInfo.totalDrains,
        connectedDrains: this.drainageInfo.connectedDrains,
      });
    }

    if (!isRain) return;

    const mat = this.rainLines.material as THREE.LineBasicMaterial;
    mat.opacity = isHeavy ? 0.58 : 0.36;
    const dropLen = isHeavy ? 1.4 : 0.9;
    const speed = isHeavy ? 28 : 20;
    const windX = isHeavy ? 3.8 : 2.1;

    this.rainLines.position.set(this.playerX, 0, this.playerZ);
    const pos = this.rainPositions;
    for (let i = 0; i < pos.length; i += 6) {
      let x = pos[i] + windX * dt;
      let y = pos[i + 1] - speed * dt;
      let z = pos[i + 2];
      if (y < 0) {
        y = 20 + Math.random() * 4;
        x = (Math.random() - 0.5) * 44;
        z = (Math.random() - 0.5) * 44;
      }
      if (x > 22) x -= 44;
      if (x < -22) x += 44;
      pos[i] = x;
      pos[i + 1] = y;
      pos[i + 2] = z;
      pos[i + 3] = x + windX * 0.055;
      pos[i + 4] = y - dropLen;
      pos[i + 5] = z + 0.06;
    }
    (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  public setCustomTrafficVehicles(list: CustomTrafficVehicleSpec[]) {
    const sig = list
      .map((m) => `${m.id}|${m.url}|${m.width ?? ''}|${m.depth ?? ''}|${m.height ?? ''}`)
      .join(';;');
    if (sig === this.lastCustomTrafficSig) return;
    this.lastCustomTrafficSig = sig;
    this.customTrafficVehicles = list;
    if (this.trafficSegments.length > 0 || this.map.roads.length > 0) {
      this.rebuildTraffic();
    }
  }

  private rebuildTraffic() {
    for (const v of this.vehicles) v.asset?.dispose();
    this.clearGroup(this.trafficGroup);
    this.vehicles = [];
    this.trafficSegments = [];

    const carAllowedKinds = new Set([
      'jalan_raya',
      'primary',
      'secondary',
      'tertiary',
      'trunk',
      'primary_link',
      'secondary_link',
      'unclassified',
    ]);
    const motorOnlyKinds = new Set([
      'gang_sedang',
      'custom_gang',
      'residential',
      'service',
      'living_street',
    ]);

    const candidates: Array<{
      ax: number;
      az: number;
      bx: number;
      bz: number;
      dx: number;
      dz: number;
      len: number;
      allowCars: boolean;
      roadWidth: number;
      score: number;
    }> = [];

    for (const r of this.map.roads) {
      const roadTargetId = r.id.startsWith('road_') ? r.id : `road_${r.id}`;
      if (this.overrides[roadTargetId]?.demolished) continue;
      const allowCars = carAllowedKinds.has(r.kind);
      const allowMotor = allowCars || motorOnlyKinds.has(r.kind);
      // gang_kecil, trotoar, sungai, footway, path, pedestrian, alley -> WALKING ONLY (no vehicles!)
      if (!allowMotor) continue;

      const isCustomVehicleRoad = r.kind === 'jalan_raya' || r.kind === 'gang_sedang' || r.kind === 'custom_gang';
      const minLen = isCustomVehicleRoad ? 10 : 18;
      const weight =
        (r.kind === 'jalan_raya' || r.kind === 'primary' || r.kind === 'trunk'
          ? 3.2
          : r.kind === 'secondary'
            ? 2.4
            : allowCars
              ? 1.8
              : 1.1) * Math.max(1, r.width / 4);
      for (let i = 0; i < r.points.length - 1; i++) {
        const a = r.points[i];
        const b = r.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len >= minLen) {
          candidates.push({
            ax: a.x,
            az: a.z,
            bx: b.x,
            bz: b.z,
            dx: dx / len,
            dz: dz / len,
            len,
            allowCars,
            roadWidth: r.width || 6.0,
            score: len * weight,
          });
        }
      }
    }

    candidates.sort((u, v) => v.score - u.score);
    const hasCustomVehicles = this.customTrafficVehicles.length > 0;
    const picked = candidates.slice(0, 14);
    if (hasCustomVehicles) {
      // Ensure the closest main-road (or fallback vehicle) segments to the player are included
      const nearestCandidates = [...candidates].sort((u, v) => {
        const uCar = u.allowCars ? 0 : 1;
        const vCar = v.allowCars ? 0 : 1;
        if (uCar !== vCar) return uCar - vCar;
        const du = this.distPointToSegment(this.playerX, this.playerZ, u.ax, u.az, u.bx, u.bz);
        const dv = this.distPointToSegment(this.playerX, this.playerZ, v.ax, v.az, v.bx, v.bz);
        return du - dv;
      });
      for (let k = 0; k < Math.min(3, nearestCandidates.length); k++) {
        const cand = nearestCandidates[k];
        if (!picked.includes(cand)) {
          if (picked.length >= 14) picked.pop();
          picked.unshift(cand);
        }
      }
    }
    for (const s of picked) {
      this.trafficSegments.push({
        ax: s.ax,
        az: s.az,
        bx: s.bx,
        bz: s.bz,
        dx: s.dx,
        dz: s.dz,
        len: s.len,
        allowCars: s.allowCars,
        roadWidth: s.roadWidth,
      });
    }

    if (this.trafficSegments.length === 0) return;

    const carColors = [0xdc2626, 0xe2e8f0, 0x2563eb, 0x0284c7, 0x334155, 0xd97706, 0x059669, 0xf8fafc];
    const bikeColors = [0x111827, 0xb91c1c, 0x0284c7, 0x4b5563, 0xeab308, 0x16a34a];
    const mainSegIndices = this.trafficSegments
      .map((s, idx) => (s.allowCars ? idx : -1))
      .filter((idx) => idx >= 0);
    // Order custom vehicle spawn segments closest-first so uploaded vehicles pass near the player right away
    const customSegOrder = (
      mainSegIndices.length > 0
        ? [...mainSegIndices]
        : this.trafficSegments.map((_, idx) => idx)
    ).sort((ia, ib) => {
      const sa = this.trafficSegments[ia];
      const sb = this.trafficSegments[ib];
      const da = this.distPointToSegment(this.playerX, this.playerZ, sa.ax, sa.az, sa.bx, sa.bz);
      const db = this.distPointToSegment(this.playerX, this.playerZ, sb.ax, sb.az, sb.bx, sb.bz);
      return da - db;
    });
    // Guarantee at least 2 appearances of uploaded custom vehicles (when <= 2 models) while staying capped at 10
    const customQuota = hasCustomVehicles
      ? Math.min(
          Math.max(2, this.customTrafficVehicles.length),
          Math.max(2, MAX_ACTIVE_VEHICLES - 2)
        )
      : 0;
    // Larger pool capped at MAX_ACTIVE_VEHICLES (10)
    const basePool = Math.max(this.trafficSegments.length * 2, mainSegIndices.length > 0 ? 18 : 10);
    const vehicleCount = Math.min(MAX_ACTIVE_VEHICLES, basePool);
    let carModelIdx = 0;
    let customCarIdx = 0;
    let mainNonCarIdx = 0;
    let alleyNonCarIdx = 0;

    for (let i = 0; i < vehicleCount; i++) {
      const needCustom = customCarIdx < customQuota && customSegOrder.length > 0;
      // Heavily favor Jalan Raya / main road segments for extra rush-hour vehicles
      const useMainBias = mainSegIndices.length > 0 && (i % 3 !== 2 || mainSegIndices.length === this.trafficSegments.length);
      const segIdx = needCustom
        ? customSegOrder[customCarIdx % customSegOrder.length]
        : useMainBias
          ? mainSegIndices[i % mainSegIndices.length]
          : i % this.trafficSegments.length;
      const seg = this.trafficSegments[segIdx];
      const customSlotSpec = needCustom
        ? this.customTrafficVehicles[customCarIdx % this.customTrafficVehicles.length]
        : null;
      const customInferred = customSlotSpec
        ? inferStandardVehicleDimensions(customSlotSpec.label)
        : null;
      // Strict rule: cars ONLY on Jalan Raya / main roads! Gang Sedang = motor only (unless no main road exists for custom vehicle)!
      const isCar = customInferred ? customInferred.kind === 'mobil' : seg.allowCars && i % 2 === 0;
      const kind: 'mobil' | 'motor' = isCar ? 'mobil' : 'motor';
      const palette = isCar ? carColors : bikeColors;
      const color = palette[i % palette.length];
      const built = buildVehicleMesh(kind, color);
      const vScale = isCar ? 0.95 + (i % 5) * 0.025 : 0.94 + (i % 4) * 0.035;
      built.group.scale.setScalar(vScale);
      const asset: VehicleAssetHandle = customSlotSpec
        ? createCustomVehicleSlot(customSlotSpec, {
            fallback: built.group,
            loadImmediately: true,
          })
        : createAsiaVehicleSlot(
            isCar
              ? CAR_VEHICLE_MODELS[carModelIdx++ % CAR_VEHICLE_MODELS.length]
              : seg.allowCars
                ? MAIN_ROAD_NON_CAR_MODELS[mainNonCarIdx++ % MAIN_ROAD_NON_CAR_MODELS.length]
                : ALLEY_NON_CAR_MODELS[alleyNonCarIdx++ % ALLEY_NON_CAR_MODELS.length],
            {
              fallback: built.group,
            }
          );
      if (needCustom) customCarIdx += 1;
      const dir: 1 | -1 = i % 4 < 2 ? 1 : -1;
      let t = (i * 0.381966) % 1;
      if (needCustom) {
        const lenSq = Math.max(1e-4, seg.len * seg.len);
        const projT =
          ((this.playerX - seg.ax) * (seg.bx - seg.ax) +
            (this.playerZ - seg.az) * (seg.bz - seg.az)) /
          lenSq;
        const approachOffset = (16 + (i % 2) * 14) / Math.max(1, seg.len);
        t = Math.max(0.08, Math.min(0.92, projT - dir * approachOffset));
      }
      const rw = seg.roadWidth;
      const laneOffset = isCar
        ? rw >= 11.0
          ? i % 4 < 2
            ? rw * 0.14
            : rw * 0.34
          : Math.max(1.65, rw * 0.24)
        : seg.allowCars
          ? Math.max(1.35, rw * (rw >= 11.0 ? 0.38 : 0.28))
          : Math.min(1.35, rw * 0.24);
      const speed = isCar ? 6.0 + (i % 3) * 1.3 : 6.8 + (i % 3) * 1.3;
      const initYaw = Math.atan2(seg.dx * dir, seg.dz * dir);
      asset.group.rotation.y = initYaw;
      this.trafficGroup.add(asset.group);
      this.vehicles.push({
        kind,
        group: asset.group,
        headlightMat: built.headlightMat,
        asset,
        segIdx,
        dir,
        t,
        speed,
        laneOffset,
        x: seg.ax,
        z: seg.az,
        yaw: initYaw,
        hornCooldown: 0,
        passSoundCooldown: 1 + (i % 4) * 0.4,
      });
    }
  }

  private updateTraffic(dt: number, nightFactor: number, isRain: boolean) {
    const camX = this.camera.position.x;
    const camY = this.camera.position.y;
    const camZ = this.camera.position.z;
    for (let pi = 0; pi < this.parkedVehicleAssets.length; pi++) {
      const pv = this.parkedVehicleAssets[pi];
      if (!pv.handle.group.parent) continue;
      const dx = camX - pv.x;
      const dz = camZ - pv.z;
      if (dx * dx + dz * dz <= this.lodDistance * this.lodDistance) {
        pv.handle.update(Math.hypot(dx, camY, dz));
      }
    }

    if (this.vehicles.length === 0 || this.trafficSegments.length === 0) return;
    if (this.playerHitCooldown > 0) this.playerHitCooldown = Math.max(0, this.playerHitCooldown - dt);
    if (this.playerStaggerTimer > 0) this.playerStaggerTimer = Math.max(0, this.playerStaggerTimer - dt);

    const isPlaying =
      this.state.screen === 'playing' &&
      !this.state.dialogueNpcId &&
      !this.state.phoneOpen &&
      !this.state.modalOpen;
    const beamGlow = Math.max(nightFactor * 2.4, isRain ? 1.35 : 0.25);
    const trafficProfile = getTrafficScheduleInfo(this.state.minutes, this.state.weatherCondition);
    const activeCount = Math.min(
      MAX_ACTIVE_VEHICLES,
      Math.max(2, Math.round(this.vehicles.length * trafficProfile.densityRatio))
    );
    const speedMult = trafficProfile.speedFactor;

    for (let vi = 0; vi < this.vehicles.length; vi++) {
      const v = this.vehicles[vi];
      const isActive = vi < activeCount;
      v.group.visible = isActive;
      if (!isActive) continue;

      const seg = this.trafficSegments[v.segIdx];
      if (!seg) continue;
      if (v.hornCooldown > 0) v.hornCooldown = Math.max(0, v.hornCooldown - dt);
      if (v.passSoundCooldown > 0) v.passSoundCooldown = Math.max(0, v.passSoundCooldown - dt);

      const prevT = v.t;
      v.t += (v.speed * speedMult * dt * v.dir) / Math.max(1, seg.len);
      if (v.t > 1) {
        v.t = 1;
        v.dir = -1;
      } else if (v.t < 0) {
        v.t = 0;
        v.dir = 1;
      }
      const travelDist = Math.abs(v.t - prevT) * seg.len;

      const vxDir = seg.dx * v.dir;
      const vzDir = seg.dz * v.dir;
      // Left-hand side traffic (Indonesia): normal rotated 90° left of travel direction
      const leftX = vzDir;
      const leftZ = -vxDir;
      const px = seg.ax + (seg.bx - seg.ax) * v.t + leftX * v.laneOffset;
      const pz = seg.az + (seg.bz - seg.az) * v.t + leftZ * v.laneOffset;
      v.x = px;
      v.z = pz;
      const dxLod = px - this.playerX;
      const dzLod = pz - this.playerZ;
      const inLod = dxLod * dxLod + dzLod * dzLod <= this.lodDistance * this.lodDistance;
      v.group.visible = inLod;
      if (!inLod) continue;
      v.group.position.set(px, 0, pz);
      const targetYaw = Math.atan2(vxDir, vzDir);
      let yawDiff = targetYaw - v.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      v.yaw += yawDiff * (1 - Math.exp(-9 * dt));
      v.group.rotation.y = v.yaw;
      v.headlightMat.emissiveIntensity = beamGlow;
      v.asset?.update(Math.hypot(camX - px, camY, camZ - pz), travelDist);

      if (isPlaying) {
        const dxp = this.playerX - px;
        const dzp = this.playerZ - pz;
        const dist = Math.hypot(dxp, dzp);
        const hitDist = v.kind === 'mobil' ? 1.95 : 1.1;
        const hearDist = v.kind === 'mobil' ? 16.5 : 14.0;

        if (dist < hearDist && v.passSoundCooldown <= 0) {
          const proximity = Math.max(0.15, 1 - dist / hearDist);
          audio.playVehiclePass(v.kind, proximity, isRain);
          v.passSoundCooldown = 2.6 + Math.random() * 1.4;
        }

        if (dist < hitDist && this.playerHitCooldown <= 0) {
          this.playerHitCooldown = 2.4;
          this.playerStaggerTimer = 0.72;
          const inv = dist > 0.01 ? 1 / dist : 1;
          const pushX = dist > 0.01 ? dxp * inv : leftX;
          const pushZ = dist > 0.01 ? dzp * inv : leftZ;
          this.knockVx = pushX * 7.5 + vxDir * 2.5;
          this.knockVz = pushZ * 7.5 + vzDir * 2.5;
          this.triggerBurst(this.playerX, 0.9, this.playerZ, 0xfbbf24, 12);
          this.callbacks.onTrafficEvent?.({ type: 'hit', vehicle: v.kind });
        } else if (dist < hitDist + 3.0 && v.hornCooldown <= 0) {
          // Only honk when player is roughly ahead of the vehicle
          const dot = dxp * vxDir + dzp * vzDir;
          if (dot > 0.4) {
            v.hornCooldown = 4.5;
            this.callbacks.onTrafficEvent?.({ type: 'near_miss', vehicle: v.kind });
          }
        }
      }
    }
  }

  private distPointToSegment(
    px: number,
    pz: number,
    ax: number,
    az: number,
    bx: number,
    bz: number
  ): number {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 1e-4) return Math.hypot(px - ax, pz - az);
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
    return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
  }

  private sampleEnvironmentProximity(): {
    riverProximity: number;
    roadProximity: number;
    baksoProximity: number;
    surface: FootstepSurface;
  } {
    let minRiverDist = Infinity;
    let minRoadDist = Infinity;
    let surface: FootstepSurface = 'grass';
    let surfacePriority = 0;

    for (const r of this.map.roads) {
      const halfW = (r.width || 3) * 0.5;
      const isRiver = r.kind === 'sungai';
      const isMainRoad = r.kind === 'jalan_raya' || r.kind === 'gang_sedang' || r.kind === 'road';
      const isPaving = r.kind === 'trotoar' || r.kind === 'gang_kecil' || r.kind === 'custom_gang';

      for (let i = 0; i < r.points.length - 1; i++) {
        const a = r.points[i];
        const b = r.points[i + 1];
        const d = this.distPointToSegment(this.playerX, this.playerZ, a.x, a.z, b.x, b.z);
        const edgeDist = Math.max(0, d - halfW);

        if (isRiver && edgeDist < minRiverDist) {
          minRiverDist = edgeDist;
        }
        if (isMainRoad && edgeDist < minRoadDist) {
          minRoadDist = edgeDist;
        }
        if (d <= halfW + 0.3) {
          if (isRiver && surfacePriority < 3) {
            surface = 'water';
            surfacePriority = 3;
          } else if (isPaving && surfacePriority < 2) {
            surface = 'paving';
            surfacePriority = 2;
          } else if (isMainRoad && surfacePriority < 1) {
            surface = 'asphalt';
            surfacePriority = 1;
          }
        }
      }
    }

    const riverProximity = minRiverDist < 28 ? Math.max(0, 1 - minRiverDist / 28) : 0;
    const roadProximity = minRoadDist < 24 ? Math.max(0, 1 - minRoadDist / 24) : 0;
    const baksoProximity = this.baksoPos
      ? Math.max(0, 1 - Math.hypot(this.playerX - this.baksoPos.x, this.playerZ - this.baksoPos.z) / 22)
      : 0;

    return { riverProximity, roadProximity, baksoProximity, surface };
  }

  private syncDamageMarkers(elapsed: number) {
    const list = this.state.damagedFacilities ?? [];
    const sig = list.map((d) => d.id).sort().join(',');
    if (sig !== this.lastDamageSig) {
      this.lastDamageSig = sig;
      this.clearGroup(this.damageGroup);
      this.clearDamageSmokeParticles();
      this.damageSprites = [];
      const A = this.map.anchors;
      for (const d of list) {
        const a = A[d.id as LandmarkAnchor['id']];
        if (!a) continue;
        const sprite = buildDamageMarkerSprite(`RUSAK: ${d.label.split(' ')[0]}`);
        sprite.position.set(a.x, d.id === 'lampu_gang' ? 4.8 : d.id === 'got_1' ? 2.1 : 5.4, a.z);
        sprite.visible = !this.state.hideBuildingLabels;
        this.damageGroup.add(sprite);
        this.damageSprites.push(sprite);
        this.spawnSteamEmitter(
          this.damageSmokeGroup,
          this.damageSmokeParticles,
          a.x,
          d.id === 'got_1' ? 0.55 : 2.1,
          a.z,
          4,
          'smoke'
        );
      }
      this.applyLabelVisibility(true);
    }
    for (let i = 0; i < this.damageSprites.length; i++) {
      const sp = this.damageSprites[i];
      sp.position.y += Math.sin(elapsed * 4 + i) * 0.008;
    }
  }

  public getPlayerPose(): { x: number; z: number; yaw: number } {
    return {
      x: Number(this.playerX.toFixed(1)),
      z: Number(this.playerZ.toFixed(1)),
      yaw: Number(this.playerYaw.toFixed(2)),
    };
  }

  private clearAdInstances() {
    for (const inst of this.adInstances) {
      this.adGroup.remove(inst.group);
      inst.dispose();
    }
    this.adInstances = [];
  }

  private clearVehicleWraps() {
    for (const cleanup of this.vehicleWrapCleanups) cleanup();
    this.vehicleWrapCleanups = [];
  }

  private syncAdSlots(elapsed: number, dt: number, isRain: boolean) {
    const allSlots = this.state.adSlots ?? [];
    const now = Date.now();
    const needsAdReconcile =
      allSlots !== this.lastAdSlotsRef ||
      this.vehicles.length !== this.lastAdVehicleCount ||
      now - this.lastAdExpireCheck > 1000;
    if (needsAdReconcile) {
      this.lastAdSlotsRef = allSlots;
      this.lastAdVehicleCount = this.vehicles.length;
      this.lastAdExpireCheck = now;
      this.cachedPlacedSlots = [];
      this.cachedVehicleSlots = [];
      for (let i = 0; i < allSlots.length; i++) {
        const s = allSlots[i];
        if (!s.enabled || (s.expiresAt && s.expiresAt < now)) continue;
        if (s.kind === 'kendaraan') this.cachedVehicleSlots.push(s);
        else this.cachedPlacedSlots.push(s);
      }
      const placedSlots = this.cachedPlacedSlots;
      const vehicleSlots = this.cachedVehicleSlots;

      const placedSig = placedSlots
        .map(
          (s) =>
            `${s.id}:${s.updatedAt}:${s.kind}:${s.style}:${s.mediaType}:${s.x}:${s.z}:${s.y ?? ''}:${s.rotY}:${s.width}:${s.height}:${s.opacity}:${s.mediaUrl}:${(s.slideUrls ?? []).join(',')}`
        )
        .join('|');
      if (placedSig !== this.lastAdSig) {
        this.lastAdSig = placedSig;
        this.clearAdInstances();
        for (const slot of placedSlots) {
          const inst = buildAdSlotInstance(slot);
          this.adGroup.add(inst.group);
          this.adInstances.push(inst);
        }
      }

      const vehSig = `${this.vehicles.length}#${vehicleSlots
        .map((s) => `${s.id}:${s.updatedAt}:${s.mediaUrl}`)
        .join('|')}`;
      if (vehSig !== this.lastVehicleAdSig) {
        this.lastVehicleAdSig = vehSig;
        this.clearVehicleWraps();
        if (vehicleSlots.length > 0 && this.vehicles.length > 0) {
          this.vehicles.forEach((v, idx) => {
            // Wrap cars & half of motorcycles so streets look vibrant and authentic
            if (v.kind === 'mobil' || idx % 2 === 0) {
              const slot = vehicleSlots[idx % vehicleSlots.length];
              this.vehicleWrapCleanups.push(attachVehicleAdWrap(v.group, v.kind, slot));
            }
          });
        }
      }
    }

    for (const inst of this.adInstances) {
      if (this.adTransformPreview?.hiddenAdId === inst.slot.id) {
        inst.group.visible = false;
      }
      const dist = Math.hypot(this.playerX - inst.slot.x, this.playerZ - inst.slot.z);
      inst.update(elapsed, dt, dist, this.lastNightFactor, isRain);
    }
    if (this.adTransformPreview) {
      const ap = this.adTransformPreview;
      const dist = Math.hypot(this.playerX - ap.slot.x, this.playerZ - ap.slot.z);
      ap.instance.update(elapsed, dt, dist, this.lastNightFactor, isRain);
    }
  }

  private rebuildPlayer(role: RoleId) {
    if (this.playerRig) {
      this.playerRig.disposeExternal?.();
      this.worldGroup.remove(this.playerRig.root);
    }
    const profile = ROLES_BY_ID[role];
    const effectiveCostume = applyAppearanceToCostume(profile.costume, this.playerAppearance);
    const rig = buildCharacterRig(effectiveCostume, this.textures, true);
    this.playerRig = rig;
    const activePreset = this.playerAppearance?.modelPreset;
    if (activePreset) {
      attachPresetAvatarToRig(
        rig,
        activePreset,
        0xffffff,
        () => !this.disposed && this.playerRig === rig,
        {
          isNpc: false,
          maxTexOverride: this.isLowRamMobile ? LOW_RAM_PLAYER_MAX_TEX_SIZE : undefined,
          onStatus: (status) => {
            if (!this.disposed && this.playerRig === rig) {
              this.callbacks.onAvatarLoadState?.({ status, presetId: activePreset });
            }
          },
        }
      );
    } else {
      this.callbacks.onAvatarLoadState?.({ status: 'idle', presetId: null });
    }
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
    halo.visible = !this.state.hideCharacterLabels;
    rig.root.add(halo);
    this.playerY = this.sampleWalkableGroundY(this.playerX, this.playerZ, this.playerY, 0.8);
    rig.root.position.set(this.playerX, this.playerY, this.playerZ);
    rig.root.rotation.y = this.playerYaw;
    this.worldGroup.add(rig.root);
    this.applyTaskVisuals();
    this.applyLabelVisibility(true);
  }

  public setFounderId(id: string | null) {
    this.founderId = id ? String(id) : null;
  }

  public syncRemotePlayers(peers: PeerPlayer[]) {
    const activeIds = new Set<string>();
    for (const p of peers) {
      activeIds.add(p.id);
      const roleId: RoleId = p.role in ROLES_BY_ID ? p.role : 'bapak';
      const wx = p.x * this.worldScale;
      const wz = p.z * this.worldScale;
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
        const rig = buildCharacterRig(peerCostume, this.textures, false);
        const peerPreset = p.appearance?.modelPreset;
        if (peerPreset) {
          attachPresetAvatarToRig(
            rig,
            peerPreset,
            0xffffff,
            () => !this.disposed && this.peerMeshes.get(p.id)?.rig === rig,
            {
              isNpc: true,
              maxTexOverride: this.isLowRamMobile ? LOW_RAM_NPC_MAX_TEX_SIZE : undefined,
            }
          );
        }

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
        halo.visible = !this.state.hideCharacterLabels;
        rig.root.add(halo);

        const labelText = isFounder ? `★ Pendiri · ${p.name}` : p.name;
        const label = buildBuildingLabelSprite(labelText, isFounder ? '#f2b705' : '#38bdf8');
        label.scale.set(isFounder ? 4.3 : 3.4, 0.72, 1);
        label.position.set(0, 2.55, 0);
        label.userData.labelKind = 'character';
        label.visible = !this.state.hideCharacterLabels;
        rig.root.add(label);

        const startX = existing ? existing.curX : wx;
        const startZ = existing ? existing.curZ : wz;
        const startY = existing ? existing.curY : this.sampleWalkableGroundY(startX, startZ, 0, 0.8);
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
        this.applyLabelVisibility(true);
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

  private findBuildingRoot(obj: THREE.Object3D): THREE.Object3D | null {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.userData && typeof cur.userData.buildingId === 'string') return cur;
      cur = cur.parent;
    }
    return null;
  }

  private getRiverElevateYForBuilding(b: MapDataset['buildings'][number]): number {
    if (this.riverSegments.length === 0) return 0;
    for (let i = 0; i < this.riverSegments.length; i++) {
      const rs = this.riverSegments[i];
      const threshold = rs.halfW + 1.0;
      if (this.distPointToSegment(b.cx, b.cz, rs.ax, rs.az, rs.bx, rs.bz) <= threshold) {
        return 1.65;
      }
      if (b.polygon) {
        for (let j = 0; j < b.polygon.length; j++) {
          const pt = b.polygon[j];
          if (this.distPointToSegment(pt.x, pt.z, rs.ax, rs.az, rs.bx, rs.bz) <= threshold) {
            return 1.65;
          }
        }
      }
    }
    return 0;
  }

  private computeLotFitAndRoadFacing(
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
    const roads = this.map.roads;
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

  private updateIndoDetailLod(dt: number) {
    if (this.indoDetailGroups.length === 0) return;
    this.indoLodTimer += dt;
    if (this.indoLodTimer < 0.18) return;
    this.indoLodTimer = 0;
    const camX = this.camera.position.x;
    const camZ = this.camera.position.z;
    for (let i = 0; i < this.indoDetailGroups.length; i++) {
      const entry = this.indoDetailGroups[i];
      const dx = entry.cx - camX;
      const dz = entry.cz - camZ;
      entry.group.visible = dx * dx + dz * dz <= entry.maxDistSq;
    }
  }

  private updateBuildingOcclusion(dt: number, active: boolean): boolean {
    let centerBlocked = this.lastCenterBlocked;

    if (active && this.occluders.length > 0) {
      this.occlusionTimer += dt;
      const interval = this.isMobileDevice ? 0.11 : 0.06;
      if (this.occlusionTimer >= interval) {
        this.occlusionTimer = 0;
        this.blockedSet.clear();
        centerBlocked = false;
        this.rayOrigin.set(this.playerX, 1.35, this.playerZ);
        this.rayDir.copy(this.camera.position).sub(this.rayOrigin);
        const dist = this.rayDir.length();

        if (dist > 1.2) {
          // Spatial pre-filter: only raycast buildings within camera-to-player reach
          const candidates = this.occlusionCandidates;
          candidates.length = 0;
          const midX = (this.playerX + this.camera.position.x) * 0.5;
          const midZ = (this.playerZ + this.camera.position.z) * 0.5;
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

            this.raycaster.camera = this.camera;
            const offsets = [0, -0.55, 0.55];
            for (let i = 0; i < offsets.length; i++) {
              const orig =
                i === 0
                  ? this.rayOrigin
                  : _vCamTarget.copy(this.rayOrigin).addScaledVector(this.raySide, offsets[i]);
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

  private applyTaskVisuals() {
    const stolen = new Set(this.state.stolenProps ?? []);
    this.gotTrashGroups.forEach((tg, i) => {
      tg.visible = !this.state.gotCleaned[i];
    });
    this.litterSystem.setGotCleaned(this.state.gotCleaned);
    if (this.jemuranClothes) {
      this.jemuranClothes.visible = !this.state.jemuranDone && !stolen.has('jemuran');
    }
    if (this.paketMesh) {
      this.paketMesh.visible = !this.state.paketTaken && !stolen.has('paket_cod');
    }
    if (this.motor1Mesh) {
      this.motor1Mesh.visible = !stolen.has('motor_1');
    }
    if (this.motor2Mesh) {
      this.motor2Mesh.visible = !stolen.has('motor_2');
    }
    if (this.playerRig?.carriedProp) {
      this.playerRig.carriedProp.visible = this.state.hasKeyItem;
      const mat = this.playerRig.carriedProp.material as THREE.MeshStandardMaterial;
      if (this.state.role === 'bapak') {
        mat.color.setHex(0x43a047); // melon LPG 3kg
      } else if (this.state.role === 'mbak') {
        mat.color.setHex(0xc69c6d); // COD box
      } else {
        mat.color.setHex(0x8d3b2b); // kecap bottle
      }
    }
  }

  private findClosestPrompt(): InteractionPrompt | null {
    if (this.state.screen !== 'playing' || this.state.dialogueNpcId || this.state.phoneOpen) {
      return null;
    }

    const px = this.playerX;
    const pz = this.playerZ;
    let best: { dist: number; prompt: InteractionPrompt } | null = null;

    const consider = (dist: number, maxRange: number, prompt: InteractionPrompt) => {
      if (dist <= maxRange && (!best || dist < best.dist)) {
        best = { dist, prompt };
      }
    };

    const A = this.map.anchors;

    // Damaged public facilities repair prompt (high priority!)
    const damaged = this.state.damagedFacilities ?? [];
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
    for (const npc of this.npcRigs) {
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

    const isCustomEmpty = this.map.source === 'custom_empty';
    const hasKind = (kind: string) =>
      !isCustomEmpty ||
      this.map.buildings.some((b) => this.overrides[b.id]?.kind === kind);

    // Got kerja bakti (only when legacy props are spawned)
    if (!isCustomEmpty) {
      (['got_1', 'got_2', 'got_3'] as LandmarkAnchor['id'][]).forEach((gid, idx) => {
        if (!this.state.gotCleaned[idx]) {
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
    if (hasKind('warung') && this.state.role === 'bapak' && !this.state.hasKeyItem && this.state.needRolePickup) {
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
    if (hasKind('rumah_pemain') && this.state.role === 'bapak' && this.state.hasKeyItem) {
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
    if (hasKind('rumah_pemain') && this.state.role === 'ibu' && !this.state.jemuranDone) {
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
    if (!isCustomEmpty && this.state.role === 'pemuda' && !this.state.lampuDone) {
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
    if (!isCustomEmpty && this.state.role === 'mbak' && !this.state.paketTaken && this.state.needRolePickup) {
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
    if (hasKind('rumah_pemain') && this.state.role === 'mbak' && this.state.hasKeyItem) {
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
    if (hasKind('warung') && this.state.role === 'anak' && !this.state.hasKeyItem && this.state.needRolePickup) {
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
    if (hasKind('rumah_pemain') && this.state.role === 'anak' && this.state.hasKeyItem) {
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
    if (this.state.minutes >= 17 * 60 && hasKind('poskamling')) {
      if (!isCustomEmpty) {
        (['ronda_1', 'ronda_2'] as LandmarkAnchor['id'][]).forEach((rid, idx) => {
          if (!this.state.rondaVisited[idx]) {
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
    for (const inst of this.adInstances) {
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
    for (const [id, entry] of this.peerMeshes.entries()) {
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

  private getSunriseSunsetLampFactor(minutes: number): number {
    const m = ((minutes % 1440) + 1440) % 1440;
    const sunrise = this.state.sunriseMinutes ?? 5 * 60 + 25;
    const sunset = this.state.sunsetMinutes ?? 17 * 60 + 45;
    const ramp = 15;
    if (m >= sunset + ramp || m < sunrise - ramp) return 1.0;
    if (m >= sunset - ramp && m < sunset + ramp) {
      return (m - (sunset - ramp)) / (ramp * 2);
    }
    if (m >= sunrise - ramp && m < sunrise + ramp) {
      return 1.0 - (m - (sunrise - ramp)) / (ramp * 2);
    }
    return 0.0;
  }

  private getActiveHorizonCoords(): { lat: number; lon: number } {
    const override = this.state.debugOverrideCoords;
    if (override && Number.isFinite(override.lat) && Number.isFinite(override.lon)) {
      return override;
    }
    const lat = this.state.regionLat ?? this.map.center.lat;
    const lon = this.state.regionLon ?? this.map.center.lon;
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      return { lat, lon };
    }
    return { lat: -7.98, lon: 112.63 };
  }

  private updateLighting(dt: number, elapsed: number) {
    const coords = this.getActiveHorizonCoords();
    this.horizonMountains.setLocation(coords.lat, coords.lon);

    // Refresh real SunCalc sun & moon ephemeris ~every 2s (zero frame cost)
    this.sunCalcTimer += dt;
    if (this.sunCalcTimer >= 2.0) {
      this.sunCalcTimer = 0;
      const now = new Date();
      const sunPos = SunCalc.getPosition(now, coords.lat, coords.lon);
      const moonPos = SunCalc.getMoonPosition(now, coords.lat, coords.lon);
      const moonIllum = SunCalc.getMoonIllumination(now);

      const sunHoriz = Math.cos(sunPos.altitude);
      _sunDirRealTmp
        .set(
          -sunHoriz * Math.sin(sunPos.azimuth),
          Math.sin(sunPos.altitude),
          sunHoriz * Math.cos(sunPos.azimuth)
        )
        .normalize();

      const moonHoriz = Math.cos(moonPos.altitude);
      _moonDirRealTmp
        .set(
          -moonHoriz * Math.sin(moonPos.azimuth),
          Math.sin(moonPos.altitude),
          moonHoriz * Math.cos(moonPos.azimuth)
        )
        .normalize();

      this.cachedSunAltDeg = (sunPos.altitude * 180) / Math.PI;
      this.cachedSunAzDeg = (((sunPos.azimuth + Math.PI) * 180) / Math.PI + 360) % 360;
      this.cachedMoonAltDeg = (moonPos.altitude * 180) / Math.PI;
      this.cachedMoonAzDeg = (((moonPos.azimuth + Math.PI) * 180) / Math.PI + 360) % 360;
      this.cachedMoonPhase = moonIllum.phase;
    }

    // Derive sky lighting seamlessly from actual SunCalc solar altitude
    const sunAltDeg = this.cachedSunAltDeg;
    const nightFactor = THREE.MathUtils.clamp((1.5 - sunAltDeg) / 9.5, 0, 1);
    const eveningFactor = Math.max(0, 1 - Math.abs(sunAltDeg - 4) / 11);
    let timeBucket = 'morning';

    if (nightFactor >= 0.96) {
      _skyTmp.copy(_skyNight);
      _zenithTmp.copy(_zenithNight);
      _cloudTmp.copy(_cloudNight);
      _cloudShadowTmp.copy(_cloudShadowNight);
      _sunTmp.copy(_sunNight);
      this.sunLight.intensity = 1.15;
      _sunOffsetTmp.set(
        _moonDirRealTmp.x * 36,
        Math.max(18, Math.abs(_moonDirRealTmp.y) * 38),
        _moonDirRealTmp.z * 36
      );
      timeBucket = 'night';
    } else if (sunAltDeg < 18) {
      const t = THREE.MathUtils.clamp((sunAltDeg + 8) / 26, 0, 1);
      _skyTmp.copy(_skyNight).lerp(_skyEvening, Math.min(1, t * 1.45));
      if (t > 0.55) {
        _skyTmp.lerp(_skyMorning, (t - 0.55) / 0.45);
      }
      _zenithTmp.copy(_zenithNight).lerp(_zenithEvening, Math.min(1, t * 1.35));
      if (t > 0.55) {
        _zenithTmp.lerp(_zenithMorning, (t - 0.55) / 0.45);
      }
      _cloudTmp.copy(_cloudNight).lerp(_cloudEvening, Math.min(1, t * 1.4));
      _cloudShadowTmp.copy(_cloudShadowNight).lerp(_cloudShadowDay, t);
      _sunTmp.copy(_sunNight).lerp(_sunEvening, Math.min(1, t * 1.5));
      this.sunLight.intensity = THREE.MathUtils.lerp(0.68, 2.25, t);
      _sunOffsetTmp.set(
        _sunDirRealTmp.x * 42,
        Math.max(13, Math.abs(_sunDirRealTmp.y) * 42),
        _sunDirRealTmp.z * 42
      );
      timeBucket = t > 0.5 ? 'morning' : 'evening';
    } else {
      const noonT = THREE.MathUtils.clamp((sunAltDeg - 18) / 50, 0, 1);
      _skyTmp.copy(_skyMorning).lerp(_skyNoon, noonT);
      _zenithTmp.copy(_zenithMorning).lerp(_zenithNoon, noonT);
      _cloudTmp.copy(_cloudDay);
      _cloudShadowTmp.copy(_cloudShadowDay);
      _sunTmp.copy(_sunWarm);
      this.sunLight.intensity = 2.25 + noonT * 0.42;
      _sunOffsetTmp.set(
        _sunDirRealTmp.x * 42,
        Math.max(18, _sunDirRealTmp.y * 44),
        _sunDirRealTmp.z * 42
      );
      timeBucket = noonT > 0.45 ? 'noon' : 'morning';
    }

    const cond = this.state.weatherCondition ?? 'cerah';
    const isRain = cond === 'hujan' || cond === 'deras';
    const isOvercast = cond === 'mendung';
    const cloudCover01 = THREE.MathUtils.clamp(
      (this.state.cloudCover ?? (isRain ? 92 : isOvercast ? 70 : 30)) / 100,
      0,
      1
    );
    const windKmh = Math.max(0, this.state.windKmh ?? 6);
    this.cloudDrift += dt * (0.002 + Math.min(60, windKmh) * 0.0014);
    let targetRain = 0;

    if (isRain) {
      targetRain = cond === 'deras' ? 1.0 : 0.72;
      // Keep rainy daytime bright light-grey (never dark like night)
      _skyTmp.copy(_skyRainDay).lerp(_skyRainNight, nightFactor);
      _zenithTmp.copy(_zenithRainDay).lerp(_zenithNight, nightFactor);
      _cloudTmp.copy(_cloudRain).lerp(_cloudNight, nightFactor * 0.72);
      _cloudShadowTmp.copy(_cloudShadowRain).lerp(_cloudShadowNight, nightFactor * 0.72);
      this.sunLight.intensity *= cond === 'deras' ? 0.56 : 0.68;
      const fog = this.scene.fog as THREE.Fog;
      fog.near = THREE.MathUtils.lerp(fog.near, 58, Math.min(1, dt * 1.5));
      fog.far = THREE.MathUtils.lerp(fog.far, 280, Math.min(1, dt * 1.5));
      timeBucket = nightFactor > 0.5 ? 'rain_night' : 'rain_day';
    } else if (isOvercast) {
      _skyTmp.copy(_skyOvercastDay).lerp(_skyOvercastNight, nightFactor);
      _zenithTmp.copy(_zenithOvercastDay).lerp(_zenithNight, nightFactor);
      _cloudTmp.copy(_cloudRain).lerp(_cloudNight, nightFactor * 0.65);
      _cloudShadowTmp.copy(_cloudShadowRain).lerp(_cloudShadowNight, nightFactor * 0.5);
      this.sunLight.intensity *= 0.6;
      const fog = this.scene.fog as THREE.Fog;
      fog.near = THREE.MathUtils.lerp(fog.near, 72, Math.min(1, dt * 1.5));
      fog.far = THREE.MathUtils.lerp(fog.far, 320, Math.min(1, dt * 1.5));
      timeBucket = nightFactor > 0.5 ? 'overcast_night' : 'overcast_day';
    } else {
      const fog = this.scene.fog as THREE.Fog;
      const baseNear = THREE.MathUtils.lerp(96 - eveningFactor * 20, 62, nightFactor);
      const baseFar = THREE.MathUtils.lerp(430 - eveningFactor * 80, 290, nightFactor);
      fog.near = THREE.MathUtils.lerp(fog.near, baseNear, Math.min(1, dt * 1.5));
      fog.far = THREE.MathUtils.lerp(fog.far, baseFar, Math.min(1, dt * 1.5));
    }

    (this.scene.background as THREE.Color).lerp(_skyTmp, Math.min(1, dt * 2.5));
    (this.scene.fog as THREE.Fog).color.copy(this.scene.background as THREE.Color);
    this.sunLight.color.copy(_sunTmp);
    // Soften directional shadow penumbra at dawn/dusk/night for natural daylight feel
    if (this.sunLight.castShadow) {
      const targetShadowRadius =
        this.graphicsQuality === 'tinggi'
          ? THREE.MathUtils.lerp(2.4 + eveningFactor * 1.3, 4.2, nightFactor)
          : THREE.MathUtils.lerp(1.9 + eveningFactor * 0.9, 3.0, nightFactor);
      this.sunLight.shadow.radius = THREE.MathUtils.damp(
        this.sunLight.shadow.radius,
        targetShadowRadius,
        3,
        dt
      );
    }

    // Move sun shadow frustum in exact shadow-texel increments to eliminate shadow swimming
    const texelSize = (this.shadowFrustumHalf * 2) / Math.max(1, this.shadowMapRes);
    const sx = Math.round(this.playerX / texelSize) * texelSize;
    const sz = Math.round(this.playerZ / texelSize) * texelSize;
    this.sunLight.target.position.set(sx, 0, sz);
    this.sunLight.position.set(sx + _sunOffsetTmp.x, _sunOffsetTmp.y, sz + _sunOffsetTmp.z);
    this.sunLight.target.updateMatrixWorld();

    // Rim backlight opposite the sun/moon for crisp 3D silhouette depth
    this.rimLight.position.set(sx - _sunOffsetTmp.x * 0.75, Math.max(14, _sunOffsetTmp.y * 0.6), sz - _sunOffsetTmp.z * 0.75);
    this.rimLight.color.lerp(nightFactor > 0.5 ? _hemiSkyNight : isRain ? _hemiSkyRain : _hemiSkyDay, Math.min(1, dt * 2));
    this.rimLight.intensity = THREE.MathUtils.lerp(
      isRain ? 0.3 : 0.44 + eveningFactor * 0.14,
      0.52,
      nightFactor
    );

    // Dynamic ambient + sky/ground hemisphere fill so night stays blue-night & rainy day stays bright grey
    this.ambientLight.intensity = THREE.MathUtils.lerp(
      isRain ? 0.28 : 0.1,
      isRain ? 0.40 : 0.48,
      nightFactor
    );
    _hemiSkyTmp.copy(isRain ? _hemiSkyRain : _hemiSkyDay).lerp(_hemiSkyNight, nightFactor);
    _hemiGroundTmp.copy(isRain ? _hemiGroundRain : _hemiGroundDay).lerp(_hemiGroundNight, nightFactor);
    this.hemiLight.color.lerp(_hemiSkyTmp, Math.min(1, dt * 2.2));
    this.hemiLight.groundColor.lerp(_hemiGroundTmp, Math.min(1, dt * 2.2));
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      isRain ? 0.96 : isOvercast ? 0.82 : 0.88,
      isRain ? 0.78 : 0.96,
      nightFactor
    );
    // Soft fill light following player character at night/rain for crystal readability
    this.playerFillLight.position.set(this.playerX, this.playerY + 2.7, this.playerZ);
    const targetPlayerFill = isRain ? Math.max(2.2, nightFactor * 4.8) : nightFactor * 4.5;
    this.playerFillLight.intensity = THREE.MathUtils.lerp(
      this.playerFillLight.intensity,
      targetPlayerFill,
      Math.min(1, dt * 3.0)
    );
    const targetEnvIntensity = THREE.MathUtils.lerp(
      isRain ? 0.52 : 0.48,
      0.52,
      nightFactor
    );
    this.scene.environmentIntensity = THREE.MathUtils.lerp(
      this.scene.environmentIntensity,
      targetEnvIntensity,
      Math.min(1, dt * 1.6)
    );
    const targetExposure = isRain
      ? THREE.MathUtils.lerp(1.16, 1.06, nightFactor)
      : 1.04 + eveningFactor * 0.03 + nightFactor * 0.12;
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
      this.renderer.toneMappingExposure,
      targetExposure,
      Math.min(1, dt * 1.8)
    );
    _groundTmp.copy(_groundDay).lerp(_groundNight, nightFactor);

    // Sync lightweight sky dome uniforms (SunCalc sun/moon + wind-driven cloud_cover)
    const su = this.skyDome.uniforms;
    su.uHorizonColor.value.copy(this.scene.background as THREE.Color);
    su.uZenithColor.value.lerp(_zenithTmp, Math.min(1, dt * 2.5));
    su.uGroundColor.value.lerp(_groundTmp, Math.min(1, dt * 2.5));
    su.uSunDir.value.copy(_sunDirRealTmp);
    su.uSunColor.value.copy(_sunTmp);
    su.uMoonDir.value.copy(_moonDirRealTmp);
    su.uMoonPhase.value = this.cachedMoonPhase;
    su.uCloudColor.value.lerp(_cloudTmp, Math.min(1, dt * 2.5));
    su.uCloudShadowColor.value.lerp(_cloudShadowTmp, Math.min(1, dt * 2.5));
    su.uCloudCoverage.value = THREE.MathUtils.lerp(
      su.uCloudCoverage.value,
      cloudCover01,
      Math.min(1, dt * 1.4)
    );
    su.uCloudDrift.value = this.cloudDrift;
    su.uNightFactor.value = nightFactor;
    su.uRainFactor.value = THREE.MathUtils.lerp(su.uRainFactor.value, targetRain, Math.min(1, dt * 1.5));
    su.uTime.value = elapsed;
    this.skyDome.mesh.position.set(this.camera.position.x, this.camera.position.y, this.camera.position.z);

    // Sync real-terrain 3-layer mountain silhouettes (centered on camera so angles stay exact)
    this.horizonMountains.update(
      this.camera.position,
      _sunDirRealTmp,
      _sunTmp,
      this.scene.background as THREE.Color,
      nightFactor,
      su.uRainFactor.value
    );
    _sunDirTmp.copy(_sunDirRealTmp);

    // Refresh PMREM environment map aligned with the actual sun direction when bucket shifts
    if (timeBucket !== this.envBucket) {
      this.envBucket = timeBucket;
      const oldRt = this.envTarget;
      this.envTarget = buildSkyEnvironmentTexture(
        this.pmrem,
        _zenithTmp,
        _skyTmp,
        _groundTmp,
        _sunTmp,
        this.sunLight.intensity,
        _sunDirTmp
      );
      this.scene.environment = this.envTarget.texture;
      oldRt?.dispose();
    }

    // Subtle damp-road darkening during rain without water-like mirror glare
    const targetWet = isRain ? (cond === 'deras' ? 1.0 : 0.72) : 0.0;
    if (Math.abs(targetWet - this.roadWetness) > 0.002) {
      this.roadWetness = THREE.MathUtils.lerp(this.roadWetness, targetWet, Math.min(1, dt * 0.9));
      const darken = THREE.MathUtils.lerp(1.0, 0.8, this.roadWetness);
      for (let i = 0; i < this.wetRoadMats.length; i++) {
        const m = this.wetRoadMats[i];
        const baseR = this.wetRoadBaseRoughness[i];
        const baseCol = this.wetRoadBaseColors[i];
        if (baseCol) {
          m.color.setRGB(baseCol.r * darken, baseCol.g * darken, baseCol.b * darken);
        }
        m.roughness = THREE.MathUtils.lerp(baseR, Math.max(0.68, baseR - 0.18), this.roadWetness);
        m.clearcoat = THREE.MathUtils.lerp(0.0, 0.12, this.roadWetness);
        m.clearcoatRoughness = THREE.MathUtils.lerp(0.9, 0.58, this.roadWetness);
        m.envMapIntensity = THREE.MathUtils.lerp(0.42, 0.65, this.roadWetness);
      }
    }
    if (this.riverWaterMat) {
      this.riverWaterMat.envMapIntensity = isRain ? 1.35 : 1.85;
    }

    // Atmospheric particles (sunlit dust / night fireflies / rain mist)
    this.atmosphereParticles.update(
      elapsed,
      dt,
      this.playerX,
      this.playerZ,
      nightFactor,
      isRain,
      isOvercast
    );

    // Animated sprite-sequence steam/smoke wisps (warung, bakso cart, damaged facilities)
    this.updateSteamParticles(dt, elapsed);

    // Instanced trees wind sway shader uniform & 3-tier distance LOD
    this.treeSystem.update(elapsed, this.playerX, this.playerZ, dt, this.state.windKmh ?? 12);

    // Instanced garden wind sway & strict 30m distance culling
    this.gardenSystem.update(elapsed, this.playerX, this.playerZ, dt, this.state.windKmh ?? 12);

    // Instanced litter strict 40m distance culling
    this.litterSystem.update(this.playerX, this.playerZ, dt);

    // Sync subtle bloom & cinematic color grading
    if (this.bloomPass) {
      const targetStrength = isRain
        ? 0.28 + nightFactor * 0.12
        : 0.14 + nightFactor * 0.22 + eveningFactor * 0.08;
      this.bloomPass.strength = THREE.MathUtils.lerp(
        this.bloomPass.strength,
        targetStrength,
        Math.min(1, dt * 2.5)
      );
    }
    if (this.gradePass) {
      const gu = this.gradePass.uniforms;
      _gradeTintTmp.copy(_gradeTintDay);
      if (isRain) {
        _gradeTintTmp.lerp(_gradeTintRain, 0.85);
      } else if (nightFactor > 0.35) {
        _gradeTintTmp.lerp(_gradeTintNight, nightFactor * 0.7);
      } else if (eveningFactor > 0.1) {
        _gradeTintTmp.lerp(_gradeTintEvening, eveningFactor * 0.8);
      }
      _gradeShadowTmp.copy(_gradeShadowDay).lerp(_gradeShadowNight, nightFactor);
      (gu.uTint.value as THREE.Color).lerp(_gradeTintTmp, Math.min(1, dt * 2.5));
      (gu.uShadowTint.value as THREE.Color).lerp(_gradeShadowTmp, Math.min(1, dt * 2.5));
      gu.uShadowStrength.value = THREE.MathUtils.lerp(0.04, 0.11, nightFactor);
      gu.uSaturation.value = THREE.MathUtils.lerp(
        gu.uSaturation.value,
        isRain ? 0.94 : isOvercast ? 1.0 : 1.13 + eveningFactor * 0.06,
        Math.min(1, dt * 2.0)
      );
      gu.uContrast.value = THREE.MathUtils.lerp(
        gu.uContrast.value,
        isRain ? 1.08 : 1.06 + nightFactor * 0.04,
        Math.min(1, dt * 2.0)
      );
      gu.uVignette.value = THREE.MathUtils.lerp(0.19, 0.3, Math.max(nightFactor, targetRain * 0.6));
      gu.uTime.value = elapsed;
    }

    // Street lights strictly follow Open-Meteo sunrise/sunset schedule (+ slight boost during rain)
    const kasBonus = THREE.MathUtils.clamp(this.state.kasRT01 / 120000, 0.65, 1.35);
    const lampUpgradeBonus =
      this.facilityLevels.penerangan === 3 ? 1.55 : this.facilityLevels.penerangan === 2 ? 1.25 : 1.0;
    const scheduleLamp = this.getSunriseSunsetLampFactor(this.state.minutes);
    const lampFactor = isRain ? Math.max(scheduleLamp, 0.35) : scheduleLamp;
    const targetLamp = lampFactor * 18 * kasBonus * lampUpgradeBonus;
    this.updateNightLightPool(dt, targetLamp);
    const lampStateKey = `${lampFactor.toFixed(3)}_${kasBonus.toFixed(3)}_${lampUpgradeBonus.toFixed(2)}`;
    if (lampStateKey !== this.lastLampStateKey) {
      this.lastLampStateKey = lampStateKey;
      for (const bm of this.lampBulbMats) {
        const bScale = this.lampBulbScales.get(bm) ?? 1.0;
        bm.emissiveIntensity = (0.1 + lampFactor * 2.2 * kasBonus * lampUpgradeBonus) * bScale;
      }
      for (const wm of this.windowMats) {
        const wScale = this.windowMatScales.get(wm) ?? 1.0;
        wm.emissiveIntensity = (0.06 + lampFactor * 1.22) * wScale;
      }
    }
    // Update exterior porch / gate / sign-board lights strictly on 17:30–05:30 schedule
    this.updateExteriorLights(dt);
    // Forehead LED Headlamp (auto at dusk/night/rain, or manually forced ON/OFF; cone removed)
    const hm = this.state.headlampMode ?? 'auto';
    const isPlaying = this.state.screen === 'playing';
    const isDarkOrRain = nightFactor > 0.3 || isRain;
    const headlampLit = isPlaying && (hm === 'on' || (hm === 'auto' && isDarkOrRain));
    const headlampStrength = headlampLit ? (isDarkOrRain ? 1.0 : 0.42) : 0;
    if (this.playerRig?.headlampCone) {
      this.playerRig.headlampCone.visible = false;
    }
    if (this.playerRig?.headlampSpot) {
      this.playerRig.headlampSpot.intensity = headlampStrength * (isDarkOrRain ? 28 : 10);
    }
    if (this.playerRig?.headlampLensMat) {
      this.playerRig.headlampLensMat.emissiveIntensity = headlampLit ? 2.4 : 0.08;
    }
    this.lastNightFactor = nightFactor;
  }

  private tick = () => {
    if (this.disposed) return;
    try {
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      const elapsed = this.clock.getElapsedTime();

      // Lightweight FPS emitter (~2x/sec) for graphics settings / performance readout
      this.fpsAccumTime += rawDt;
      this.fpsAccumFrames += 1;
      if (this.fpsAccumTime >= 0.5) {
        const fps = Math.max(1, Math.min(144, Math.round(this.fpsAccumFrames / this.fpsAccumTime)));
        this.fpsAccumTime = 0;
        this.fpsAccumFrames = 0;
        this.callbacks.onFpsUpdate?.(fps);
      }

      // Quiet adaptive pixel-ratio governor for smooth FPS on lower-end phones
      if (!this.isSoftwareGl && document.visibilityState === 'visible' && rawDt > 0.002 && rawDt < 0.25) {
        const frameMs = rawDt * 1000;
        this.emaFrameMs = this.emaFrameMs * 0.92 + frameMs * 0.08;
        if (this.perfCooldown > 0) {
          this.perfCooldown -= rawDt;
        } else {
          if (this.emaFrameMs > 29) {
            this.perfBadAccum += rawDt;
            this.perfGoodAccum = 0;
          } else if (this.emaFrameMs < 18.5) {
            this.perfGoodAccum += rawDt;
            this.perfBadAccum = 0;
          } else {
            this.perfBadAccum = Math.max(0, this.perfBadAccum - rawDt * 0.5);
            this.perfGoodAccum = Math.max(0, this.perfGoodAccum - rawDt * 0.5);
          }

          const minScale = this.graphicsQuality === 'rendah' ? 0.72 : this.isMobileDevice ? 0.76 : 0.82;
          let nextScale = this.pixelRatioScale;
          if (this.perfBadAccum >= 2.0 && this.pixelRatioScale > minScale) {
            nextScale = Math.max(minScale, this.pixelRatioScale - 0.12);
            this.perfBadAccum = 0;
            this.perfCooldown = 3.5;
          } else if (this.perfGoodAccum >= 4.5 && this.pixelRatioScale < 1.0) {
            nextScale = Math.min(1.0, this.pixelRatioScale + 0.1);
            this.perfGoodAccum = 0;
            this.perfCooldown = 4.0;
          }
          if (Math.abs(nextScale - this.pixelRatioScale) > 0.01) {
            this.pixelRatioScale = nextScale;
            const pr = this.getTargetPixelRatio();
            this.renderer.setPixelRatio(pr);
            if (this.composer) this.composer.setPixelRatio(pr);
          }
        }

        // Auto-downgrade graphics preset if sustained FPS stays below 30 on mobile (frameMs > 33.3ms) or 25 on desktop (> 40ms)
        if (this.lowFpsDowngradeCooldown > 0) {
          this.lowFpsDowngradeCooldown -= rawDt;
          this.lowFpsDowngradeAccum = 0;
        } else if (this.graphicsQuality !== 'rendah') {
          const downgradeThresholdMs = this.isMobileDevice ? 1000 / 30 : 40;
          if (this.emaFrameMs > downgradeThresholdMs) {
            this.lowFpsDowngradeAccum += rawDt;
            if (this.lowFpsDowngradeAccum >= 3.5) {
              const nextQuality: GraphicsQuality =
                this.graphicsQuality === 'tinggi' ? 'sedang' : 'rendah';
              this.setGraphicsQuality(nextQuality);
              this.callbacks.onGraphicsQualityAutoChange?.(nextQuality);
            }
          } else {
            this.lowFpsDowngradeAccum = Math.max(0, this.lowFpsDowngradeAccum - rawDt * 0.6);
          }
        }
      }

      if (!Number.isFinite(this.playerX) || !Number.isFinite(this.playerZ)) {
        this.playerX = 0;
        this.playerZ = 4.5;
        this.ensurePlayerUnstuck(true);
      }

      this.updateLighting(dt, elapsed);
      this.updateRain(dt);
      const isRainNow =
        this.state.weatherCondition === 'hujan' || this.state.weatherCondition === 'deras';
      this.updateTraffic(dt, this.lastNightFactor, isRainNow);
      this.syncDamageMarkers(elapsed);
      this.syncAdSlots(elapsed, dt, isRainNow);

      // Update living kampung soundscape (~8x/sec)
      this.ambienceTimer += dt;
      if (this.ambienceTimer >= 0.12) {
        const ambDt = this.ambienceTimer;
        this.ambienceTimer = 0;
        const env = this.sampleEnvironmentProximity();
        this.cachedSurface = env.surface;
        audio.updateAmbience(ambDt, {
          active: this.state.screen === 'playing',
          nightFactor: this.lastNightFactor,
          minutes: this.state.minutes,
          weather: this.state.weatherCondition ?? 'cerah',
          riverProximity: env.riverProximity,
          roadProximity: env.roadProximity,
          baksoProximity: env.baksoProximity,
        });
      }

    // Update NPC idle animations & markers (cull distant idle updates beyond 68m)
    for (let i = 0; i < this.npcRigs.length; i++) {
      const n = this.npcRigs[i];
      const isChatting = this.state.dialogueNpcId === n.id;
      if (!isChatting) {
        const dxN = n.x - this.playerX;
        const dzN = n.z - this.playerZ;
        if (dxN * dxN + dzN * dzN > 68 * 68) continue;
      }
      n.groundTimer -= dt;
      if (n.groundTimer <= 0) {
        n.groundTimer = 0.25 + (i % 4) * 0.03;
        n.targetY = this.sampleWalkableGroundY(n.x, n.z, n.y, 0.4);
      }
      n.y = THREE.MathUtils.damp(n.y, n.targetY, 12, dt);
      n.rig.root.position.y = n.y;
      n.rig.bodyPivot.position.y = Math.sin(elapsed * 2.4 + i) * 0.03;
      n.marker.position.y = n.rig.headHeight + 0.56 + Math.sin(elapsed * 3.1 + i * 1.4) * 0.12;
      n.marker.rotation.y += dt * 1.5;
      // Face player gently when chatting
      if (isChatting) {
        const targetRot = Math.atan2(this.playerX - n.x, this.playerZ - n.z);
        n.rig.root.rotation.y = THREE.MathUtils.lerp(n.rig.root.rotation.y, targetRot, dt * 6);
      } else {
        n.rig.root.rotation.y = THREE.MathUtils.lerp(n.rig.root.rotation.y, n.baseRotY, dt * 2);
      }
    }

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
        entry.targetY = this.sampleWalkableGroundY(entry.curX, entry.curZ, entry.curY, 0.4);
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
        if (entry.rig.leftLowerLeg) entry.rig.leftLowerLeg.rotation.x = THREE.MathUtils.lerp(entry.rig.leftLowerLeg.rotation.x, 0, dt * 8);
        if (entry.rig.rightLowerLeg) entry.rig.rightLowerLeg.rotation.x = THREE.MathUtils.lerp(entry.rig.rightLowerLeg.rotation.x, 0, dt * 8);
        entry.rig.leftArm.rotation.x = THREE.MathUtils.lerp(entry.rig.leftArm.rotation.x, 0, dt * 8);
        entry.rig.rightArm.rotation.x = THREE.MathUtils.lerp(entry.rig.rightArm.rotation.x, 0, dt * 8);
        if (entry.rig.leftForearm) entry.rig.leftForearm.rotation.x = THREE.MathUtils.lerp(entry.rig.leftForearm.rotation.x, -0.22, dt * 8);
        if (entry.rig.rightForearm) entry.rig.rightForearm.rotation.x = THREE.MathUtils.lerp(entry.rig.rightForearm.rotation.x, -0.22, dt * 8);
        entry.rig.bodyPivot.position.y = THREE.MathUtils.lerp(entry.rig.bodyPivot.position.y, 0, dt * 8);
        entry.rig.bodyPivot.rotation.y = THREE.MathUtils.lerp(entry.rig.bodyPivot.rotation.y, 0, dt * 8);
      }
    }

    // Wandering orange cat around lapangan & warung
    this.catPhase += dt * 0.35;
    const cx = -3.5 + Math.cos(this.catPhase) * 6.5;
    const cz = 7.5 + Math.sin(this.catPhase * 1.3) * 3.2;
    this.catGroup.rotation.y = Math.atan2(
      -Math.sin(this.catPhase) * 6.5,
      Math.cos(this.catPhase * 1.3) * 3.2 * 1.3
    );
    this.catGroup.position.set(cx, 0, cz);

    // Animate flowing river water texture + normal-mapped ripples
    if (this.riverTex) {
      this.riverTex.offset.y -= dt * 0.38;
    }
    this.textures.riverNormal.offset.y -= dt * 0.46;
    this.textures.riverNormal.offset.x += Math.sin(elapsed * 0.55) * dt * 0.04;

    // Animate swimming fish inside keramba ikan
    for (const f of this.swimmingFish) {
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
    if (this.kentonganMesh) {
      if (this.kentonganSwing > 0.01) {
        this.kentonganMesh.rotation.z = Math.sin(elapsed * 42) * this.kentonganSwing * 0.38;
        this.kentonganSwing = THREE.MathUtils.damp(this.kentonganSwing, 0, 5, dt);
      } else {
        this.kentonganMesh.rotation.z = 0;
      }
    }

    // Active mission beacon + player GPS directional arrow (hidden during cinematic filming or no-label mode)
    const hideBeaconForClean =
      this.cinematic.active || Boolean(this.state.hideBuildingLabels);
    const hideArrowForClean = this.cinematic.active || Boolean(this.state.hideCharacterLabels);
    if (this.state.beaconTarget && this.state.screen === 'playing' && !hideBeaconForClean) {
      const tx = this.state.beaconTarget.x * this.worldScale;
      const tz = this.state.beaconTarget.z * this.worldScale;
      const dist = Math.hypot(tx - this.playerX, tz - this.playerZ);

      this.beaconGroup.visible = true;
      this.beaconGroup.position.set(tx, 0, tz);
      const s = 1 + Math.sin(elapsed * 4) * 0.08;
      this.beaconRing.scale.set(s, s, 1);
      this.beaconArrow.position.y = 5.4 + Math.sin(elapsed * 3.6) * 0.45;
      this.beaconArrow.rotation.y += dt * 1.8;

      if (dist > 3.2 && !this.state.dialogueNpcId && !this.state.phoneOpen && !hideArrowForClean) {
        const ang = Math.atan2(tx - this.playerX, tz - this.playerZ);
        const headH = this.playerRig?.headHeight ?? 1.72;
        this.guideArrow.visible = true;
        this.guideArrow.position.set(
          this.playerX,
          this.playerY + headH + 0.42 + Math.sin(elapsed * 4) * 0.06,
          this.playerZ
        );
        this.guideArrow.rotation.y = ang;
      } else {
        this.guideArrow.visible = false;
      }
    } else {
      this.beaconGroup.visible = false;
      this.guideArrow.visible = false;
    }

    // Fade selection highlight ring after picking a 3D building/object
    if (this.selectionRing && this.selectionRingTimer > 0) {
      this.selectionRingTimer = Math.max(0, this.selectionRingTimer - dt);
      const mat = this.selectionRing.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.min(0.92, this.selectionRingTimer * 1.1);
      if (this.selectionRingTimer <= 0) {
        this.selectionRing.visible = false;
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 9.8 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(Math.max(0.01, p.life));
    }

    // Player movement & camera choreography
    const rig = this.playerRig;
    const isPlaying = this.state.screen === 'playing';
    const isFrozen =
      !isPlaying ||
      this.state.dialogueNpcId !== null ||
      this.state.phoneOpen ||
      Boolean(this.state.modalOpen);

    if (this.punchTimer > 0) this.punchTimer = Math.max(0, this.punchTimer - dt);
    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);

    // Troublemaker (Maling / Preman) dynamic spawn & AI loop — only active once kampung meets readiness standards
    if (isPlaying && !this.state.modalOpen && !this.state.dialogueNpcId && !this.state.phoneOpen) {
      if (!this.activeThreat) {
        if (this.threatReadiness.canSpawnMaling || this.threatReadiness.canSpawnPreman) {
          this.threatSpawnCooldown -= dt;
          if (this.threatSpawnCooldown <= 0) {
            this.spawnTroublemaker();
          }
        }
      } else {
        const t = this.activeThreat;
        t.life -= dt;
        if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);

        if (t.stunTimer > 0) {
          t.stunTimer = Math.max(0, t.stunTimer - dt);
          t.vx *= 0.88;
          t.vz *= 0.88;
          t.rig.root.rotation.x = THREE.MathUtils.damp(t.rig.root.rotation.x, -Math.PI * 0.44, 12, dt);
          t.rig.root.position.y = THREE.MathUtils.damp(t.rig.root.position.y, t.y + 0.22, 12, dt);
        } else {
          t.rig.root.rotation.x = THREE.MathUtils.damp(t.rig.root.rotation.x, 0, 10, dt);
          t.rig.root.position.y = THREE.MathUtils.damp(t.rig.root.position.y, t.y, 10, dt);
          const distP = Math.hypot(t.x - this.playerX, t.z - this.playerZ);
          if (t.kind === 'maling' && distP < 12) {
            // Maling flees erratically when chased
            t.wanderAngle = Math.atan2(t.x - this.playerX, t.z - this.playerZ) + Math.sin(elapsed * 4) * 0.4;
          } else {
            t.wanderTimer -= dt;
            if (t.wanderTimer <= 0) {
              t.wanderTimer = 1.6 + Math.random() * 1.4;
              if (distP > 22) {
                t.wanderAngle = Math.atan2(this.playerX - t.x, this.playerZ - t.z);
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
          t.walkTime += dt * (t.kind === 'maling' ? 12 : 8);
          const sw = Math.sin(t.walkTime) * 0.55;
          t.rig.leftLeg.rotation.x = sw;
          t.rig.rightLeg.rotation.x = -sw;
          t.rig.leftArm.rotation.x = -sw * 0.8;
          t.rig.rightArm.rotation.x = sw * 0.8;
        }

        const tnx = t.x + t.vx * dt;
        const tnz = t.z + t.vz * dt;
        if (!this.collidersCheckSlide(tnx, t.z)) t.x = tnx;
        if (!this.collidersCheckSlide(t.x, tnz)) t.z = tnz;
        t.groundTimer -= dt;
        if (t.groundTimer <= 0) {
          t.groundTimer = 0.16;
          t.targetY = this.sampleWalkableGroundY(t.x, t.z, t.y, 0.4);
        }
        t.y = THREE.MathUtils.damp(t.y, t.targetY, 14, dt);
        t.rig.root.position.set(t.x, t.stunTimer > 0 ? t.rig.root.position.y : t.y, t.z);

        if (t.life <= 0) {
          const kind = t.kind;
          this.clearActiveThreat();
          this.threatSpawnCooldown = this.state.isRawan
            ? 24 + Math.random() * 14
            : this.threatReadiness.hasPoskamling
              ? 60 + Math.random() * 22
              : 45 + Math.random() * 20;
          this.callbacks.onThreatEvent?.({ type: 'escaped', kind });
        }
      }
    }

    let moving = false;
    let isSprinting = false;

    if (!isFrozen && rig) {
      if (this.playerStaggerTimer > 0) {
        const knx = this.playerX + this.knockVx * dt;
        const knz = this.playerZ + this.knockVz * dt;
        if (!this.collidersCheckSlide(knx, this.playerZ)) this.playerX = knx;
        if (!this.collidersCheckSlide(this.playerX, knz)) this.playerZ = knz;
        this.knockVx *= Math.pow(0.08, dt);
        this.knockVz *= Math.pow(0.08, dt);
      }

      if (this.slideTimer > 0.14) {
        // Active forward slide dash lunge
        const slideSpeed = 9.5;
        const snx = this.playerX + this.slideDirX * slideSpeed * dt;
        const snz = this.playerZ + this.slideDirZ * slideSpeed * dt;
        if (!this.collidersCheckSlide(snx, this.playerZ)) this.playerX = snx;
        if (!this.collidersCheckSlide(this.playerX, snz)) this.playerZ = snz;
        // Continuous slide hit check while lunging
        if (this.activeThreat && this.activeThreat.stunTimer <= 0.1) {
          this.checkThreatHit(2.4, 2, true);
        }
      }

      let ix = this.joyX;
      let iy = this.joyY;
      if (this.keys.has('w') || this.keys.has('arrowup')) iy -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) iy += 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1;

      const mag = Math.hypot(ix, iy);
      let targetSpeed = 0;
      let turnDiff = 0;
      if (mag > 0.08 && this.slideTimer <= 0.14) {
        moving = true;
        ix /= Math.max(1, mag);
        iy /= Math.max(1, mag);
        isSprinting = this.sprintHeld || this.keys.has('shift');

        // Camera-relative ground direction
        _vFwd.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
        _vRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
        _vMove.set(0, 0, 0).addScaledVector(_vFwd, -iy).addScaledVector(_vRight, ix).normalize();

        // Guaranteed escape if player ever starts overlapping a building after map update
        if (this.collidersCheckSlide(this.playerX, this.playerZ)) {
          this.ensurePlayerUnstuck(true);
        }

        const prof = ROLES_BY_ID[this.playerRole];
        const floodSlow = this.floodActive ? 0.78 : 1;
        targetSpeed =
          prof.costume.moveSpeed *
          (isSprinting ? prof.costume.sprintMultiplier : 1) *
          floodSlow *
          Math.min(1, mag);

        const targetYaw = Math.atan2(_vMove.x, _vMove.z);
        let diff = targetYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        turnDiff = diff;
        this.playerYaw += diff * (1 - Math.exp(-12 * dt));
      }

      // Weighted acceleration / deceleration for grounded movement feel
      this.playerMoveSpeedCurrent = THREE.MathUtils.damp(
        this.playerMoveSpeedCurrent,
        targetSpeed,
        moving ? 14 : 12,
        dt
      );
      if (this.playerMoveSpeedCurrent > 0.04 && this.slideTimer <= 0.14) {
        const moveDirX = moving ? _vMove.x : Math.sin(this.playerYaw);
        const moveDirZ = moving ? _vMove.z : Math.cos(this.playerYaw);
        const nx = this.playerX + moveDirX * this.playerMoveSpeedCurrent * dt;
        const nz = this.playerZ + moveDirZ * this.playerMoveSpeedCurrent * dt;
        const canX = !this.collidersCheckSlide(nx, this.playerZ);
        const canZ = !this.collidersCheckSlide(this.playerX, nz);
        if (canX) this.playerX = nx;
        if (canZ) this.playerZ = nz;
        if (!canX && !canZ && !this.collidersCheckSlide(nx, nz)) {
          this.playerX = nx;
          this.playerZ = nz;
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
      const targetGroundY = this.sampleWalkableGroundY(this.playerX, this.playerZ, this.playerY, 0.4);
      this.playerY = THREE.MathUtils.damp(this.playerY, targetGroundY, 16, dt);
      rig.root.position.set(this.playerX, this.playerY, this.playerZ);
      rig.root.rotation.y = this.playerYaw;

      if (rig.updateExternalAnim) {
        const isWalking = moving && this.slideTimer <= 0.05 && this.playerStaggerTimer <= 0.08;
        if (isWalking) {
          this.walkTime += dt * (isSprinting ? 14 : 9.5);
          const stepIdx = Math.floor((this.walkTime + Math.PI * 0.5) / Math.PI);
          if (stepIdx !== this.lastWalkStepIdx && this.state.screen === 'playing') {
            this.lastWalkStepIdx = stepIdx;
            audio.playFootstep(this.cachedSurface, isSprinting, isRainNow);
          }
        }
        rig.updateExternalAnim(dt, isWalking, isSprinting);
      } else {
        if (this.playerStaggerTimer > 0.08) {
          // Knocked back by passing car/motorbike!
          rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, -0.25, 16, dt);
          rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, -0.82, 16, dt);
          rig.leftArm.rotation.x = -1.1;
          rig.rightArm.rotation.x = -0.9;
        } else if (this.slideTimer > 0.05) {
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
          this.walkTime += dt * (isSprinting ? 14 : 9.5);
          const stepIdx = Math.floor((this.walkTime + Math.PI * 0.5) / Math.PI);
          if (stepIdx !== this.lastWalkStepIdx && this.state.screen === 'playing') {
            this.lastWalkStepIdx = stepIdx;
            audio.playFootstep(this.cachedSurface, isSprinting, isRainNow);
          }
          const swing = Math.sin(this.walkTime) * (isSprinting ? 0.72 : 0.48);
          rig.leftLeg.rotation.x = swing;
          rig.rightLeg.rotation.x = -swing;
          if (rig.leftLowerLeg) {
            rig.leftLowerLeg.rotation.x = Math.max(0, -Math.sin(this.walkTime + 0.5)) * (isSprinting ? 0.95 : 0.62);
          }
          if (rig.rightLowerLeg) {
            rig.rightLowerLeg.rotation.x = Math.max(0, Math.sin(this.walkTime + 0.5)) * (isSprinting ? 0.95 : 0.62);
          }
          rig.leftArm.rotation.x = -swing * 0.85;
          if (rig.leftForearm) {
            rig.leftForearm.rotation.x = isSprinting
              ? -0.95 - Math.max(0, swing) * 0.25
              : -0.35 - Math.max(0, swing) * 0.35;
          }
          rig.bodyPivot.position.y = Math.abs(Math.cos(this.walkTime)) * (isSprinting ? 0.08 : 0.055);
          rig.bodyPivot.rotation.y = THREE.MathUtils.damp(rig.bodyPivot.rotation.y, swing * 0.14, 12, dt);
          rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, isSprinting ? 0.11 : 0.03, 10, dt);
          rig.bodyPivot.rotation.z = this.playerTurnBank;
          if (rig.headGroup) {
            rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, -swing * 0.1, 10, dt);
          }
        } else {
          rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
          rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
          if (rig.leftLowerLeg) rig.leftLowerLeg.rotation.x = THREE.MathUtils.damp(rig.leftLowerLeg.rotation.x, 0, 10, dt);
          if (rig.rightLowerLeg) rig.rightLowerLeg.rotation.x = THREE.MathUtils.damp(rig.rightLowerLeg.rotation.x, 0, 10, dt);
          rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0, 10, dt);
          if (rig.leftForearm) rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, -0.22, 10, dt);
          rig.bodyPivot.position.y = Math.sin(elapsed * 2.5) * 0.02;
          rig.bodyPivot.rotation.y = THREE.MathUtils.damp(rig.bodyPivot.rotation.y, 0, 10, dt);
          rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0, 10, dt);
          rig.bodyPivot.rotation.z = this.playerTurnBank;
          if (rig.headGroup) {
            rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, Math.sin(elapsed * 0.9) * 0.06, 6, dt);
          }
        }

        // Signature In-Hand 3D Smartphone pose, glowing WA alert & crisp punch jab!
        if (this.punchTimer > 0.04) {
          rig.rightArm.rotation.x = -1.55;
          if (rig.rightForearm) rig.rightForearm.rotation.x = -0.15;
          rig.bodyPivot.rotation.y = -0.35;
        } else {
          const raisingPhone = this.state.phoneOpen || this.state.phoneAlertPulse;
          const targetArmX = raisingPhone ? -0.92 : moving ? Math.sin(this.walkTime + 0.5) * 0.25 : -0.32;
          const targetForearmX = raisingPhone ? -0.82 : moving ? (isSprinting ? -0.88 : -0.45) : -0.38;
          rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetArmX, 10, dt);
          if (rig.rightForearm) {
            rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, targetForearmX, 10, dt);
          }
        }
      }
      if (rig.phoneScreenMat) {
        const glow = this.state.phoneAlertPulse
          ? 2.4 + Math.sin(elapsed * 14) * 0.8
          : this.state.phoneOpen
            ? 1.5
            : 0.22;
        rig.phoneScreenMat.emissiveIntensity = glow;
        rig.phoneScreenMat.emissive.setHex(this.state.phoneAlertPulse ? 0x25d366 : 0x67e8f9);
      }
    }

    // Smoothly damp camera orbit yaw/pitch/zoom targets for buttery motion
    this.camYaw = THREE.MathUtils.damp(this.camYaw, this.camYawTarget, 18, dt);
    this.camPitch = THREE.MathUtils.damp(this.camPitch, this.camPitchTarget, 16, dt);

    // Camera choreography
    if (this.state.screen === 'title' && this.state.charPreview) {
      if (this.charPreviewIdleTimer > 0) {
        this.charPreviewIdleTimer -= dt;
      } else {
        this.charPreviewYawTarget += dt * 0.1;
      }
      this.charPreviewYaw = THREE.MathUtils.damp(this.charPreviewYaw, this.charPreviewYawTarget, 14, dt);
      this.charPreviewPitch = THREE.MathUtils.damp(this.charPreviewPitch, this.charPreviewPitchTarget, 14, dt);
      this.charPreviewDist = THREE.MathUtils.damp(this.charPreviewDist, this.charPreviewDistTarget, 12, dt);
      const angle = this.playerYaw + this.charPreviewYaw;
      const dist = this.charPreviewDist;
      const horiz = Math.cos(this.charPreviewPitch) * dist;
      const cw = this.container.clientWidth || 390;
      const ch = this.container.clientHeight || 720;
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
      _vCamDesired.set(
        this.playerX + Math.sin(angle) * horiz + rightX * rightOffset,
        camY,
        this.playerZ + Math.cos(angle) * horiz + rightZ * rightOffset
      );
      _vCamTarget.set(
        this.playerX + rightX * rightOffset,
        lookY,
        this.playerZ + rightZ * rightOffset
      );
      this.camera.position.lerp(_vCamDesired, Math.min(1, dt * 10));
      this.camera.lookAt(_vCamTarget);
    } else if (this.state.screen === 'title') {
      this.titleOrbit += dt * 0.12;
      const dist = 4.6;
      _vCamDesired.set(
        this.playerX + Math.sin(this.titleOrbit) * dist,
        1.95,
        this.playerZ + Math.cos(this.titleOrbit) * dist
      );
      _vCamTarget.set(this.playerX, 0.45, this.playerZ);
      this.camera.position.lerp(_vCamDesired, Math.min(1, dt * 4));
      this.camera.lookAt(_vCamTarget);
    } else if (this.state.dialogueNpcId) {
      const npc = this.npcRigs.find((n) => n.id === this.state.dialogueNpcId);
      if (npc) {
        const midX = (this.playerX + npc.x) / 2;
        const midZ = (this.playerZ + npc.z) / 2;
        const ang = Math.atan2(npc.x - this.playerX, npc.z - this.playerZ) + 0.85;
        _vCamDesired.set(midX + Math.sin(ang) * 4.8, 2.55, midZ + Math.cos(ang) * 4.8);
        _vCamTarget.set(midX, 1.35, midZ);
        this.camera.position.lerp(_vCamDesired, Math.min(1, dt * 6));
        this.camera.lookAt(_vCamTarget);
      }
    } else if (this.transformPreview) {
      const tp = this.transformPreview;
      this.camDist = THREE.MathUtils.damp(this.camDist, tp.focusDist, 10, dt);
      const effectivePitch = THREE.MathUtils.clamp(this.camPitch, 0.3, 1.22);
      const horiz = Math.cos(effectivePitch) * this.camDist;
      const vert = Math.sin(effectivePitch) * this.camDist + 1.8;
      _vCamDesired.set(
        tp.curX + Math.sin(this.camYaw) * horiz,
        vert,
        tp.curZ + Math.cos(this.camYaw) * horiz
      );
      _vCamTarget.set(tp.curX, 1.0, tp.curZ);
      this.camera.position.lerp(_vCamDesired, 1 - Math.exp(-10 * dt));
      this.camera.lookAt(_vCamTarget);
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.5);
      tp.outlineMat.opacity = 0.72 + pulse * 0.28;
      tp.fillMat.opacity = 0.09 + pulse * 0.09;
    } else if (this.adTransformPreview) {
      const ap = this.adTransformPreview;
      this.camDist = THREE.MathUtils.damp(this.camDist, ap.focusDist, 10, dt);
      const effectivePitch = THREE.MathUtils.clamp(this.camPitch, 0.22, 1.15);
      const horiz = Math.cos(effectivePitch) * this.camDist;
      const vert = Math.sin(effectivePitch) * this.camDist + Math.max(1.2, (ap.slot.y ?? 3.6) * 0.45);
      _vCamDesired.set(
        ap.slot.x + Math.sin(this.camYaw) * horiz,
        vert,
        ap.slot.z + Math.cos(this.camYaw) * horiz
      );
      _vCamTarget.set(ap.slot.x, Math.max(1.4, ap.slot.y ?? 3.2), ap.slot.z);
      this.camera.position.lerp(_vCamDesired, 1 - Math.exp(-10 * dt));
      this.camera.lookAt(_vCamTarget);
      ap.ringMat.opacity = 0.7 + 0.25 * Math.sin(elapsed * 4.2);
    } else if (this.cinematic.active) {
      const c = this.cinematic;
      if (!c.paused) {
        c.time += dt * c.speed;
      }
      const t = c.time;
      const distMult = c.distance;
      const altOff = c.heightOffset;
      const fx = c.lockAnchor ? c.anchorX : this.playerX;
      const fy = c.lockAnchor ? c.anchorY : this.playerY;
      const fz = c.lockAnchor ? c.anchorZ : this.playerZ;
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

      _vCamDesired.set(camX, camY, camZ);
      _vCamTarget.set(lookX, lookY, lookZ);
      if (c.snapPending) {
        this.camera.position.copy(_vCamDesired);
        c.snapPending = false;
      } else {
        this.camera.position.lerp(_vCamDesired, 1 - Math.exp(-lerpSpeed * dt));
      }
      this.camera.lookAt(_vCamTarget);
    } else {
      // Smoothly damped zoom distance + zero-lag orbit + gentle pitch lift when a wall blocks behind player
      this.camDist = THREE.MathUtils.damp(this.camDist, this.camDistTarget, 12, dt);
      const effectivePitch = THREE.MathUtils.clamp(this.camPitch + this.camPitchOffset, 0.22, 1.14);
      const horiz = Math.cos(effectivePitch) * this.camDist;
      const vert = Math.sin(effectivePitch) * this.camDist + 1.4;
      _vCamDesired.set(
        this.playerX + Math.sin(this.camYaw) * horiz,
        vert + this.playerY,
        this.playerZ + Math.cos(this.camYaw) * horiz
      );
      _vCamTarget.set(this.playerX, 1.35 + this.playerY, this.playerZ);
      this.camera.position.lerp(_vCamDesired, 1 - Math.exp(-22 * dt));
      this.camera.lookAt(_vCamTarget);
    }

    // Subtle dynamic FOV kick while sprinting (or smooth telephoto/wide film FOV in cinematic mode)
    const desiredFovOffset = this.cinematic.active
      ? this.cinematic.shot === 'drone_flyover' || this.cinematic.shot === 'pull_back_reveal'
        ? 4.0
        : this.cinematic.shot === 'hero_push_in' || this.cinematic.shot === 'pan_horizontal'
          ? -5.5
          : -1.5
      : this.state.screen === 'playing' && !this.state.dialogueNpcId && moving && isSprinting
        ? 3.2
        : 0;
    const nextFovOffset = THREE.MathUtils.damp(this.currentFovOffset, desiredFovOffset, 6.5, dt);
    if (Math.abs(nextFovOffset - this.currentFovOffset) > 0.02) {
      this.currentFovOffset = nextFovOffset;
      this.camera.fov = this.baseFov + this.currentFovOffset;
      this.camera.updateProjectionMatrix();
    }

    // Fade out any buildings caught between camera & player (X-Ray narrow alley visibility)
    const isBlocked = this.updateBuildingOcclusion(
      dt,
      (this.state.screen === 'playing' && !this.state.dialogueNpcId) ||
        Boolean(this.state.charPreview)
    );
    this.updateIndoDetailLod(dt);
    const desiredLift = isBlocked && this.camMode === 'normal' ? 0.26 : 0;
    this.camPitchOffset = THREE.MathUtils.damp(this.camPitchOffset, desiredLift, 5, dt);

    // Emit prompt & throttled telemetry
    const prompt = this.findClosestPrompt();
    const promptKey = prompt ? `${prompt.id}_${prompt.actionText}` : '';
    if (promptKey !== this.lastPromptKey) {
      this.lastPromptKey = promptKey;
      this.callbacks.onPromptChange(prompt);
    }

    this.telemetryTimer += dt;
    const telemetryInterval = this.isMobileDevice ? 0.12 : 0.08;
    if (this.telemetryTimer >= telemetryInterval) {
      this.telemetryTimer = 0;
      const tx = this.playerX / this.worldScale;
      const tz = this.playerZ / this.worldScale;
      const threat = this.activeThreat
        ? {
            kind: this.activeThreat.kind,
            x: this.activeThreat.x / this.worldScale,
            z: this.activeThreat.z / this.worldScale,
          }
        : null;
      const sprintingNow = isSprinting && moving;
      const nextKey = `${tx.toFixed(1)}_${tz.toFixed(1)}_${this.playerYaw.toFixed(2)}_${sprintingNow ? 1 : 0}_${threat ? `${threat.kind}_${threat.x.toFixed(1)}_${threat.z.toFixed(1)}` : ''}`;
      if (nextKey !== this.lastTelemetryKey) {
        this.lastTelemetryKey = nextKey;
        this.callbacks.onTelemetry({
          x: tx,
          z: tz,
          yaw: this.playerYaw,
          sprinting: sprintingNow,
          activeThreat: threat,
        });
      }
    }

      if (this.bokehPass && this.bokehPass.enabled) {
        const rawFocus = Math.max(1.8, this.camera.position.distanceTo(_vCamTarget));
        this.dofFocusCurrent = THREE.MathUtils.damp(this.dofFocusCurrent, rawFocus, 9, dt);
        const bu = this.bokehPass.uniforms as Record<string, THREE.IUniform>;
        if (bu.focus) bu.focus.value = this.dofFocusCurrent;
        if (bu.aperture) bu.aperture.value = this.state.charPreview ? 0.00032 : 0.00018;
      }

      const useComposer =
        this.composer &&
        !this.isSoftwareGl &&
        (Boolean(this.bokehPass?.enabled) || (this.graphicsQuality !== 'rendah' && !this.isMobileDevice));
      if (this.state.horizonDebug) {
        this.prevHorizonDebug = true;
        this.horizonDebugTimer += dt;
        if (this.horizonDebugTimer >= 0.06) {
          this.horizonDebugTimer = 0;
          const cw = this.container.clientWidth || window.innerWidth || 390;
          const ch = this.container.clientHeight || window.innerHeight || 720;
          const frame = this.horizonMountains.getDebugFrame(
            this.camera,
            cw,
            ch,
            this.cachedSunAltDeg,
            this.cachedSunAzDeg,
            this.cachedMoonAltDeg,
            this.cachedMoonAzDeg
          );
          this.callbacks.onHorizonDebugFrame?.(frame);
        }
      } else if (this.prevHorizonDebug) {
        this.prevHorizonDebug = false;
        this.callbacks.onHorizonDebugFrame?.(null);
      }

      if (this.state.perfDebug) {
        if (!this.prevPerfDebug) {
          this.prevPerfDebug = true;
          this.perfDebugTimer = 0.35;
          this.perfDebugAccumTime = 0;
          this.perfDebugAccumFrames = 0;
          this.renderer.info.autoReset = false;
        }
        this.renderer.info.reset();
      } else if (this.prevPerfDebug) {
        this.prevPerfDebug = false;
        this.renderer.info.autoReset = true;
        this.callbacks.onPerfStats?.(null);
      }

      if (useComposer && this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      if (this.frameCaptureCb) {
        try {
          this.frameCaptureCb(this.renderer.domElement);
        } catch {
          // ignore capture callback errors so render loop stays alive
        }
      }
      if (this.pendingSnapshotCbs.length > 0) {
        const snapCbs = this.pendingSnapshotCbs.splice(0);
        for (const scb of snapCbs) {
          try {
            scb(this.renderer.domElement);
          } catch {
            // ignore snapshot callback errors
          }
        }
      }

      if (this.speechUpdateCb) {
        try {
          this.speechUpdateCb();
        } catch {
          // ignore speech bubble projection errors so render loop stays alive
        }
      }

      if (this.state.perfDebug) {
        this.perfDebugTimer += rawDt;
        this.perfDebugAccumTime += rawDt;
        this.perfDebugAccumFrames += 1;
        if (this.perfDebugTimer >= 0.35) {
          const avgDt = this.perfDebugAccumTime / Math.max(1, this.perfDebugAccumFrames);
          const fps = Math.max(1, Math.min(144, Math.round(1 / Math.max(avgDt, 1e-4))));
          this.perfDebugTimer = 0;
          this.perfDebugAccumTime = 0;
          this.perfDebugAccumFrames = 0;
          this.callbacks.onPerfStats?.({
            fps,
            frameMs: Math.round(avgDt * 10000) / 10,
            calls: this.renderer.info.render.calls,
            triangles: this.renderer.info.render.triangles,
            geometries: this.renderer.info.memory.geometries,
            textures: this.renderer.info.memory.textures,
            pixelRatio: this.renderer.getPixelRatio(),
            usingComposer: Boolean(useComposer && this.composer),
          });
        }
      }
    } catch (err) {
      console.error('[KampungEngine] tick error:', err);
    } finally {
      if (!this.disposed) {
        if (this.isSoftwareGl) {
          this.afterDraw(this.tick);
        } else {
          this.frameId = requestAnimationFrame(this.tick);
        }
      }
    }
  };

  private ensurePlayerUnstuck(preferRoad: boolean) {
    if (!this.collidersCheckSlide(this.playerX, this.playerZ)) return;

    // 1. Try snapping cleanly onto the closest free spot along a real OSM street/gang
    if (preferRoad && this.map.roads.length > 0) {
      let best: { dist: number; x: number; z: number } | null = null;
      for (const road of this.map.roads) {
        for (let i = 0; i < road.points.length - 1; i++) {
          const a = road.points[i];
          const b = road.points[i + 1];
          for (let s = 0; s <= 4; s++) {
            const t = s / 4;
            const px = a.x + (b.x - a.x) * t;
            const pz = a.z + (b.z - a.z) * t;
            if (!this.collidersCheckSlide(px, pz)) {
              const d = Math.hypot(px - this.playerX, pz - this.playerZ);
              if (!best || d < best.dist) best = { dist: d, x: px, z: pz };
            }
          }
        }
      }
      if (best) {
        this.playerX = best.x;
        this.playerZ = best.z;
        return;
      }
    }

    // 2. Spiral search outward to guarantee player never stays trapped even inside huge landmarks
    const maxSearchRadius = Math.min(180, Math.max(40, this.map.radius * 0.6));
    let radius = 0.8;
    while (radius <= maxSearchRadius) {
      const steps = 16;
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const cx = this.playerX + Math.cos(ang) * radius;
        const cz = this.playerZ + Math.sin(ang) * radius;
        if (!this.collidersCheckSlide(cx, cz)) {
          this.playerX = cx;
          this.playerZ = cz;
          return;
        }
      }
      radius += radius < 28 ? 1.0 : 3.5;
    }
  }

  private findNearestRoadPoint(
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

  private isPointOnWalkableRoad(x: number, z: number): boolean {
    const segs = this.walkableRoadSegs;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
      if (pointToSegmentDistSq(x, z, s.ax, s.az, s.bx, s.bz) <= s.halfWidthSq) return true;
    }
    return false;
  }

  private collidersCheckSlide(x: number, z: number) {
    const pad = 0.34;
    if (Math.abs(x) > this.map.radius - 1 || Math.abs(z) > this.map.radius - 1) return true;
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

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private spawnSteamEmitter(
    group: THREE.Group,
    list: typeof this.steamParticles,
    x: number,
    y: number,
    z: number,
    count: number,
    kind: 'steam' | 'smoke'
  ) {
    const frames = this.textures.steamFrames;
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

  private clearSteamParticles() {
    for (const p of this.steamParticles) {
      this.steamGroup.remove(p.sprite);
      p.mat.dispose();
    }
    this.steamParticles = [];
  }

  private clearDamageSmokeParticles() {
    for (const p of this.damageSmokeParticles) {
      this.damageSmokeGroup.remove(p.sprite);
      p.mat.dispose();
    }
    this.damageSmokeParticles = [];
  }

  private advanceSpriteList(
    list: typeof this.steamParticles,
    dt: number,
    elapsed: number
  ) {
    const frames = this.textures.steamFrames;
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

  private updateSteamParticles(dt: number, elapsed: number) {
    this.lodTimer += dt;
    if (this.lodTimer >= 0.25) {
      this.lodTimer = 0;
      const maxDistSq = Math.pow(this.lodDistance * 0.65, 2);
      for (const p of this.steamParticles) {
        const dx = p.ox - this.playerX;
        const dz = p.oz - this.playerZ;
        p.sprite.visible = dx * dx + dz * dz <= maxDistSq;
      }
    }
    this.advanceSpriteList(this.steamParticles, dt, elapsed);
    this.advanceSpriteList(this.damageSmokeParticles, dt, elapsed);
  }

  public dispose() {
    this.disposed = true;
    this.endTransformPreview(false);
    this.endAdTransformPreview();
    audio.stopAmbience();
    this.clearAdInstances();
    this.clearVehicleWraps();
    this.clearSteamParticles();
    this.clearDamageSmokeParticles();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.playerRig?.disposeExternal?.();
    for (const entry of this.peerMeshes.values()) {
      entry.rig.disposeExternal?.();
      entry.label.material.map?.dispose();
      entry.label.material.dispose();
    }
    this.peerMeshes.clear();
    disposeUnusedPresetAssets(true);
    this.skyDome.dispose();
    this.horizonMountains.dispose();
    this.atmosphereParticles.dispose();
    this.scene.remove(this.treeSystem.group, this.treeSystem.proxyGroup);
    this.treeSystem.dispose();
    this.scene.remove(this.gardenSystem.group);
    this.gardenSystem.dispose();
    this.scene.remove(this.litterSystem.group);
    this.litterSystem.dispose();
    this.envTarget?.dispose();
    this.bokehPass?.dispose();
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.textures.dispose();
    this.indoMatPool.dispose();
    this.hexPaving.dispose();
    this.roadArrowTex?.dispose();
    this.extGlowTex?.dispose();
    this.extBracketMat?.dispose();
    this.extPostMat?.dispose();
    this.extBulbMat?.dispose();
    this.extSignMat?.dispose();
    this.extGroundGlowMat?.dispose();
    this.extWallGlowMat?.dispose();
    this.extBracketGeo?.dispose();
    this.extCapGeo?.dispose();
    this.extBulbGeo?.dispose();
    this.extPostGeo?.dispose();
    this.extGateCapGeo?.dispose();
    this.extSignBarGeo?.dispose();
    this.extGroundGlowGeo?.dispose();
    this.extWallGlowGeo?.dispose();
    this.pmrem.dispose();
    disposeNonSharedResources(this.scene);
    this.renderer.dispose();
    try {
      this.renderer.forceContextLoss();
    } catch {
      // ignore if browser already lost context
    }
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

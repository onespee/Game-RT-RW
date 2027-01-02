import * as THREE from 'three';
import * as SunCalc from 'suncalc';
import {
  AtmosphereParticlesHandle,
  buildSkyEnvironmentTexture,
  createAtmosphereParticles,
  createSkyDome,
  SkyDomeHandle,
} from './atmosphere';
import {
  createHorizonMountains,
  HorizonDebugFrame,
  HorizonMountainsHandle,
} from './horizonTerrain';
import { InstancedTreeSystem } from './treeSystem';
import { InstancedGardenSystem } from './gardenSystem';
import { InstancedLitterSystem } from './litterSystem';
import type {
  BuildingOverride,
  GraphicsQuality,
  MapRoad,
  WeatherCondition,
} from './types';

export interface RiverSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  halfW: number;
}

export interface FloodChangePayload {
  raining: boolean;
  flooded: boolean;
  hasRiver: boolean;
  totalDrains: number;
  connectedDrains: number;
}

export interface EnvironmentStateSnapshot {
  screen: string;
  minutes: number;
  kasRT01: number;
  weatherCondition?: WeatherCondition;
  cloudCover?: number;
  windKmh?: number;
  sunriseMinutes?: number;
  sunsetMinutes?: number;
  regionLat?: number;
  regionLon?: number;
  debugOverrideCoords?: { lat: number; lon: number } | null;
  headlampMode?: 'auto' | 'on' | 'off';
  peneranganLevel: number;
}

export interface EnvironmentHost {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  isSoftwareGl: boolean;
  isMobileDevice: boolean;
  isLowRamMobile: boolean;
  initialQuality: GraphicsQuality;
  texAniso: number;
  initShadowMapRes: number;
  initShadowFrustumHalf: number;
  initialPlayerX: number;
  initialPlayerZ: number;
  getState: () => EnvironmentStateSnapshot;
  getDefaultCenter: () => { lat: number; lon: number };
  getPlayerPosition: () => { x: number; y: number; z: number };
  getGraphicsConfig: () => {
    graphicsQuality: GraphicsQuality;
    shadowFrustumHalf: number;
    shadowMapRes: number;
  };
  getRoads: () => MapRoad[];
  getOverrides: () => Record<string, BuildingOverride>;
  getRiverSegments: () => RiverSegment[];
  distPointToSegment: (
    px: number,
    pz: number,
    ax: number,
    az: number,
    bx: number,
    bz: number
  ) => number;
  onUpdateSteamParticles: (dt: number, elapsed: number) => void;
  onUpdateGradingAndBloom: (
    dt: number,
    elapsed: number,
    isRain: boolean,
    isOvercast: boolean,
    nightFactor: number,
    eveningFactor: number,
    targetRain: number
  ) => void;
  onUpdateNightLightPool: (dt: number, targetLamp: number) => void;
  onApplyLampEmissives: (
    lampFactor: number,
    kasBonus: number,
    lampUpgradeBonus: number
  ) => void;
  onUpdateExteriorLights: (dt: number) => void;
  onUpdateHeadlamp: (
    headlampLit: boolean,
    headlampStrength: number,
    isDarkOrRain: boolean
  ) => void;
  onFloodChange?: (payload: FloodChangePayload) => void;
}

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

/**
 * Manages sky dome, real-terrain horizon mountains, atmospheric particles,
 * SunCalc day-night lighting, PMREM sky reflections, rain & floodwater,
 * wet road darkening, and instanced tree/garden/litter systems.
 */
export class EnvironmentController {
  private host: EnvironmentHost;
  private pmrem: THREE.PMREMGenerator;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private envBucket = '';

  public readonly skyDome: SkyDomeHandle;
  public readonly horizonMountains: HorizonMountainsHandle;
  public readonly atmosphereParticles: AtmosphereParticlesHandle;
  public readonly treeSystem: InstancedTreeSystem;
  public readonly gardenSystem: InstancedGardenSystem;
  public readonly litterSystem: InstancedLitterSystem;

  public readonly ambientLight: THREE.AmbientLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly sunLight: THREE.DirectionalLight;
  public readonly rimLight: THREE.DirectionalLight;
  public readonly playerFillLight: THREE.PointLight;

  private cloudDrift = 0;
  private sunCalcTimer = 999;
  private cachedSunAltDeg = 45;
  private cachedSunAzDeg = 90;
  private cachedMoonAltDeg = -20;
  private cachedMoonAzDeg = 270;
  private cachedMoonPhase = 0.5;
  public lastNightFactor = 0;
  private lastLampStateKey = '';

  private wetRoadMats: THREE.MeshPhysicalMaterial[] = [];
  private wetRoadBaseRoughness: number[] = [];
  private wetRoadBaseColors: THREE.Color[] = [];
  public riverWaterMat: THREE.MeshPhysicalMaterial | null = null;
  private roadWetness = 0;

  public rainLines: THREE.LineSegments | null = null;
  private rainPositions: Float32Array | null = null;
  public rainTotalCount = 0;

  public floodMesh: THREE.Mesh | null = null;
  private floodMat: THREE.MeshPhysicalMaterial | null = null;
  private floodLevel = 0;
  public floodActive = false;
  private lastFloodEmitKey = '';
  private drainageInfo = { hasRiver: false, totalDrains: 0, connectedDrains: 0 };

  constructor(host: EnvironmentHost) {
    this.host = host;

    // Dynamic sky-matched PMREM environment reflections
    this.pmrem = new THREE.PMREMGenerator(host.renderer);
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
    host.scene.environment = this.envTarget.texture;
    host.scene.environmentIntensity = 0.42;
    this.envBucket = 'morning';

    // Procedural HDRI-like Sky Dome + real-terrain 3-layer mountain horizon + atmospheric particles
    this.skyDome = createSkyDome();
    host.scene.add(this.skyDome.mesh);
    this.horizonMountains = createHorizonMountains();
    host.scene.add(this.horizonMountains.group);
    this.atmosphereParticles = createAtmosphereParticles(
      host.isLowRamMobile ? 6 : host.isMobileDevice ? 12 : 24
    );
    host.scene.add(this.atmosphereParticles.points);

    // Instanced vegetation & litter systems
    this.treeSystem = new InstancedTreeSystem(host.texAniso);
    this.treeSystem.setLodConfig({
      nearDist: host.isLowRamMobile ? 20 : 48,
      farDist: host.isLowRamMobile ? 72 : 175,
      castShadow: !host.isSoftwareGl && host.initialQuality !== 'rendah',
    });
    host.scene.add(this.treeSystem.group);
    host.scene.add(this.treeSystem.proxyGroup);

    this.gardenSystem = new InstancedGardenSystem(host.texAniso);
    this.gardenSystem.setConfig({
      maxDist: host.isLowRamMobile ? 14 : 30,
      densityRatio: host.isLowRamMobile ? 0.25 : 1.0,
    });
    host.scene.add(this.gardenSystem.group);

    this.litterSystem = new InstancedLitterSystem(host.texAniso);
    this.litterSystem.setConfig({
      maxDist: host.isLowRamMobile ? 18 : 40,
      densityRatio: host.isLowRamMobile ? 0.25 : 1.0,
    });
    host.scene.add(this.litterSystem.group);

    // Tropical daylight rig (warm sunlight key + bright sky / warm ground bounce fill)
    this.ambientLight = new THREE.AmbientLight(0x9ab8e8, 0.1);
    host.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x87ceeb, 0xd2b48c, 0.85);
    host.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4e0, 2.55);
    this.sunLight.position.set(28, 34, 22);
    this.sunLight.shadow.mapSize.width = host.initShadowMapRes;
    this.sunLight.shadow.mapSize.height = host.initShadowMapRes;
    this.sunLight.shadow.radius = host.isMobileDevice ? 1.8 : 2.6;
    const d = host.initShadowFrustumHalf;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    if (!host.isSoftwareGl && host.initialQuality !== 'rendah') {
      this.sunLight.castShadow = true;
    }
    host.scene.add(this.sunLight);
    host.scene.add(this.sunLight.target);

    // Subtle opposite rim/backlight for crisp architectural & character silhouette depth (zero shadows)
    this.rimLight = new THREE.DirectionalLight(0xa5d8ff, 0.42);
    this.rimLight.position.set(-24, 18, -22);
    host.scene.add(this.rimLight);

    // Soft cool-white fill hovering around player so character & path stay clear at night
    this.playerFillLight = new THREE.PointLight(0xdcebff, 0, 12.5, 1.55);
    this.playerFillLight.position.set(host.initialPlayerX, 2.7, host.initialPlayerZ);
    host.scene.add(this.playerFillLight);
  }

  public resetForWorldRebuild(): void {
    this.treeSystem.clear();
    this.gardenSystem.clear();
    this.litterSystem.clear();
    this.lastLampStateKey = '';
    this.wetRoadMats = [];
    this.wetRoadBaseRoughness = [];
    this.wetRoadBaseColors = [];
    this.riverWaterMat = null;
    this.floodMesh = null;
    this.floodMat = null;
    this.floodLevel = 0;
    this.floodActive = false;
    this.lastFloodEmitKey = '';
  }

  public registerWetRoad(
    mat: THREE.MeshPhysicalMaterial,
    baseRough: number
  ): THREE.MeshPhysicalMaterial {
    this.wetRoadMats.push(mat);
    this.wetRoadBaseRoughness.push(baseRough);
    this.wetRoadBaseColors.push(mat.color.clone());
    return mat;
  }

  public initRainSystem(): void {
    const count = this.host.isLowRamMobile ? 100 : this.host.isMobileDevice ? 200 : 420;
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
    const quality = this.host.getGraphicsConfig().graphicsQuality;
    const rainRatio = quality === 'rendah' ? 0.42 : quality === 'sedang' ? 0.72 : 1.0;
    geo.setDrawRange(0, Math.max(20, Math.round(count * rainRatio)) * 2);
    this.rainPositions = positions;
    this.host.scene.add(this.rainLines);
  }

  public setupFloodwater(worldGroup: THREE.Group): void {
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
    worldGroup.add(floodMesh);
    this.floodMat = floodMat;
    this.floodMesh = floodMesh;
    this.lastFloodEmitKey = '';
  }

  public evaluateDrainageConnectivity(): {
    hasRiver: boolean;
    totalDrains: number;
    connectedDrains: number;
  } {
    const overrides = this.host.getOverrides();
    const riverSegments = this.host.getRiverSegments();
    const drains = this.host.getRoads().filter((r) => {
      if (r.kind !== 'saluran_air' || r.points.length < 2) return false;
      const roadTargetId = r.id.startsWith('road_') ? r.id : `road_${r.id}`;
      return !overrides[roadTargetId]?.demolished;
    });
    const hasRiver = riverSegments.length > 0;
    if (!hasRiver || drains.length === 0) {
      return { hasRiver, totalDrains: drains.length, connectedDrains: 0 };
    }

    const connected = new Array<boolean>(drains.length).fill(false);
    const queue: number[] = [];

    for (let i = 0; i < drains.length; i++) {
      const pts = drains[i].points;
      const touchesRiver = pts.some((p) =>
        riverSegments.some(
          (rs) => this.host.distPointToSegment(p.x, p.z, rs.ax, rs.az, rs.bx, rs.bz) <= rs.halfW + 8.0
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
              this.host.distPointToSegment(
                p.x,
                p.z,
                curPts[s].x,
                curPts[s].z,
                curPts[s + 1].x,
                curPts[s + 1].z
              ) <= 6.5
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

  public updateRain(dt: number): void {
    if (!this.rainLines || !this.rainPositions) return;
    const state = this.host.getState();
    const cond = state.weatherCondition ?? 'cerah';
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
      this.host.onFloodChange?.({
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

    const player = this.host.getPlayerPosition();
    this.rainLines.position.set(player.x, 0, player.z);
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

  public getSunriseSunsetLampFactor(minutes: number): number {
    const state = this.host.getState();
    const m = ((minutes % 1440) + 1440) % 1440;
    const sunrise = state.sunriseMinutes ?? 5 * 60 + 25;
    const sunset = state.sunsetMinutes ?? 17 * 60 + 45;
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
    const state = this.host.getState();
    const override = state.debugOverrideCoords;
    if (override && Number.isFinite(override.lat) && Number.isFinite(override.lon)) {
      return override;
    }
    const center = this.host.getDefaultCenter();
    const lat = state.regionLat ?? center.lat;
    const lon = state.regionLon ?? center.lon;
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      return { lat, lon };
    }
    return { lat: -7.98, lon: 112.63 };
  }

  public updateLighting(dt: number, elapsed: number): void {
    const state = this.host.getState();
    const player = this.host.getPlayerPosition();
    const graphics = this.host.getGraphicsConfig();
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

    const cond = state.weatherCondition ?? 'cerah';
    const isRain = cond === 'hujan' || cond === 'deras';
    const isOvercast = cond === 'mendung';
    const cloudCover01 = THREE.MathUtils.clamp(
      (state.cloudCover ?? (isRain ? 92 : isOvercast ? 70 : 30)) / 100,
      0,
      1
    );
    const windKmh = Math.max(0, state.windKmh ?? 6);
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
      const fog = this.host.scene.fog as THREE.Fog;
      fog.near = THREE.MathUtils.lerp(fog.near, 58, Math.min(1, dt * 1.5));
      fog.far = THREE.MathUtils.lerp(fog.far, 280, Math.min(1, dt * 1.5));
      timeBucket = nightFactor > 0.5 ? 'rain_night' : 'rain_day';
    } else if (isOvercast) {
      _skyTmp.copy(_skyOvercastDay).lerp(_skyOvercastNight, nightFactor);
      _zenithTmp.copy(_zenithOvercastDay).lerp(_zenithNight, nightFactor);
      _cloudTmp.copy(_cloudRain).lerp(_cloudNight, nightFactor * 0.65);
      _cloudShadowTmp.copy(_cloudShadowRain).lerp(_cloudShadowNight, nightFactor * 0.5);
      this.sunLight.intensity *= 0.6;
      const fog = this.host.scene.fog as THREE.Fog;
      fog.near = THREE.MathUtils.lerp(fog.near, 72, Math.min(1, dt * 1.5));
      fog.far = THREE.MathUtils.lerp(fog.far, 320, Math.min(1, dt * 1.5));
      timeBucket = nightFactor > 0.5 ? 'overcast_night' : 'overcast_day';
    } else {
      const fog = this.host.scene.fog as THREE.Fog;
      const baseNear = THREE.MathUtils.lerp(96 - eveningFactor * 20, 62, nightFactor);
      const baseFar = THREE.MathUtils.lerp(430 - eveningFactor * 80, 290, nightFactor);
      fog.near = THREE.MathUtils.lerp(fog.near, baseNear, Math.min(1, dt * 1.5));
      fog.far = THREE.MathUtils.lerp(fog.far, baseFar, Math.min(1, dt * 1.5));
    }

    (this.host.scene.background as THREE.Color).lerp(_skyTmp, Math.min(1, dt * 2.5));
    (this.host.scene.fog as THREE.Fog).color.copy(this.host.scene.background as THREE.Color);
    this.sunLight.color.copy(_sunTmp);
    // Soften directional shadow penumbra at dawn/dusk/night for natural daylight feel
    if (this.sunLight.castShadow) {
      const targetShadowRadius =
        graphics.graphicsQuality === 'tinggi'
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
    const texelSize = (graphics.shadowFrustumHalf * 2) / Math.max(1, graphics.shadowMapRes);
    const sx = Math.round(player.x / texelSize) * texelSize;
    const sz = Math.round(player.z / texelSize) * texelSize;
    this.sunLight.target.position.set(sx, 0, sz);
    this.sunLight.position.set(sx + _sunOffsetTmp.x, _sunOffsetTmp.y, sz + _sunOffsetTmp.z);
    this.sunLight.target.updateMatrixWorld();

    // Rim backlight opposite the sun/moon for crisp 3D silhouette depth
    this.rimLight.position.set(
      sx - _sunOffsetTmp.x * 0.75,
      Math.max(14, _sunOffsetTmp.y * 0.6),
      sz - _sunOffsetTmp.z * 0.75
    );
    this.rimLight.color.lerp(
      nightFactor > 0.5 ? _hemiSkyNight : isRain ? _hemiSkyRain : _hemiSkyDay,
      Math.min(1, dt * 2)
    );
    this.rimLight.intensity = THREE.MathUtils.lerp(
      isRain ? 0.3 : 0.44 + eveningFactor * 0.14,
      0.52,
      nightFactor
    );

    // Dynamic ambient + sky/ground hemisphere fill so night stays blue-night & rainy day stays bright grey
    this.ambientLight.intensity = THREE.MathUtils.lerp(
      isRain ? 0.28 : 0.1,
      isRain ? 0.4 : 0.48,
      nightFactor
    );
    _hemiSkyTmp.copy(isRain ? _hemiSkyRain : _hemiSkyDay).lerp(_hemiSkyNight, nightFactor);
    _hemiGroundTmp
      .copy(isRain ? _hemiGroundRain : _hemiGroundDay)
      .lerp(_hemiGroundNight, nightFactor);
    this.hemiLight.color.lerp(_hemiSkyTmp, Math.min(1, dt * 2.2));
    this.hemiLight.groundColor.lerp(_hemiGroundTmp, Math.min(1, dt * 2.2));
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      isRain ? 0.96 : isOvercast ? 0.82 : 0.88,
      isRain ? 0.78 : 0.96,
      nightFactor
    );
    // Soft fill light following player character at night/rain for crystal readability
    this.playerFillLight.position.set(player.x, player.y + 2.7, player.z);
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
    this.host.scene.environmentIntensity = THREE.MathUtils.lerp(
      this.host.scene.environmentIntensity,
      targetEnvIntensity,
      Math.min(1, dt * 1.6)
    );
    const targetExposure = isRain
      ? THREE.MathUtils.lerp(1.16, 1.06, nightFactor)
      : 1.04 + eveningFactor * 0.03 + nightFactor * 0.12;
    this.host.renderer.toneMappingExposure = THREE.MathUtils.lerp(
      this.host.renderer.toneMappingExposure,
      targetExposure,
      Math.min(1, dt * 1.8)
    );
    _groundTmp.copy(_groundDay).lerp(_groundNight, nightFactor);

    // Sync lightweight sky dome uniforms (SunCalc sun/moon + wind-driven cloud_cover)
    const su = this.skyDome.uniforms;
    su.uHorizonColor.value.copy(this.host.scene.background as THREE.Color);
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
    su.uRainFactor.value = THREE.MathUtils.lerp(
      su.uRainFactor.value,
      targetRain,
      Math.min(1, dt * 1.5)
    );
    su.uTime.value = elapsed;
    this.skyDome.mesh.position.set(
      this.host.camera.position.x,
      this.host.camera.position.y,
      this.host.camera.position.z
    );

    // Sync real-terrain 3-layer mountain silhouettes (centered on camera so angles stay exact)
    this.horizonMountains.update(
      this.host.camera.position,
      _sunDirRealTmp,
      _sunTmp,
      this.host.scene.background as THREE.Color,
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
      this.host.scene.environment = this.envTarget.texture;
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
      player.x,
      player.z,
      nightFactor,
      isRain,
      isOvercast
    );

    // Animated sprite-sequence steam/smoke wisps (warung, bakso cart, damaged facilities)
    this.host.onUpdateSteamParticles(dt, elapsed);

    // Instanced trees wind sway shader uniform & 3-tier distance LOD
    this.treeSystem.update(elapsed, player.x, player.z, dt, state.windKmh ?? 12);

    // Instanced garden wind sway & strict 30m distance culling
    this.gardenSystem.update(elapsed, player.x, player.z, dt, state.windKmh ?? 12);

    // Instanced litter strict 40m distance culling
    this.litterSystem.update(player.x, player.z, dt);

    this.host.onUpdateGradingAndBloom(
      dt,
      elapsed,
      isRain,
      isOvercast,
      nightFactor,
      eveningFactor,
      targetRain
    );

    // Street lights strictly follow Open-Meteo sunrise/sunset schedule (+ slight boost during rain)
    const kasBonus = THREE.MathUtils.clamp(state.kasRT01 / 120000, 0.65, 1.35);
    const lampUpgradeBonus =
      state.peneranganLevel === 3 ? 1.55 : state.peneranganLevel === 2 ? 1.25 : 1.0;
    const scheduleLamp = this.getSunriseSunsetLampFactor(state.minutes);
    const lampFactor = isRain ? Math.max(scheduleLamp, 0.35) : scheduleLamp;
    const targetLamp = lampFactor * 18 * kasBonus * lampUpgradeBonus;
    this.host.onUpdateNightLightPool(dt, targetLamp);
    const lampStateKey = `${lampFactor.toFixed(3)}_${kasBonus.toFixed(3)}_${lampUpgradeBonus.toFixed(2)}`;
    if (lampStateKey !== this.lastLampStateKey) {
      this.lastLampStateKey = lampStateKey;
      this.host.onApplyLampEmissives(lampFactor, kasBonus, lampUpgradeBonus);
    }
    // Update exterior porch / gate / sign-board lights strictly on 17:30–05:30 schedule
    this.host.onUpdateExteriorLights(dt);
    // Forehead LED Headlamp (auto at dusk/night/rain, or manually forced ON/OFF; cone removed)
    const hm = state.headlampMode ?? 'auto';
    const isPlaying = state.screen === 'playing';
    const isDarkOrRain = nightFactor > 0.3 || isRain;
    const headlampLit = isPlaying && (hm === 'on' || (hm === 'auto' && isDarkOrRain));
    const headlampStrength = headlampLit ? (isDarkOrRain ? 1.0 : 0.42) : 0;
    this.host.onUpdateHeadlamp(headlampLit, headlampStrength, isDarkOrRain);
    this.lastNightFactor = nightFactor;
  }

  public getHorizonDebugFrame(
    camera: THREE.PerspectiveCamera,
    cw: number,
    ch: number
  ): HorizonDebugFrame {
    return this.horizonMountains.getDebugFrame(
      camera,
      cw,
      ch,
      this.cachedSunAltDeg,
      this.cachedSunAzDeg,
      this.cachedMoonAltDeg,
      this.cachedMoonAzDeg
    );
  }

  public dispose(): void {
    this.skyDome.dispose();
    this.horizonMountains.dispose();
    this.atmosphereParticles.dispose();
    this.host.scene.remove(this.treeSystem.group, this.treeSystem.proxyGroup);
    this.treeSystem.dispose();
    this.host.scene.remove(this.gardenSystem.group);
    this.gardenSystem.dispose();
    this.host.scene.remove(this.litterSystem.group);
    this.litterSystem.dispose();
    this.envTarget?.dispose();
  }

  public disposePmrem(): void {
    this.pmrem.dispose();
  }
}

import * as THREE from 'three';

export const HORIZON_CREDIT =
  'Data cuaca: Open-Meteo.com. Elevasi: Mapzen Terrain Tiles (AWS Open Data)';

export const MALANG_DEBUG_COORDS = {
  lat: -7.98,
  lon: 112.63,
};

export interface DebugPeakSpec {
  id: string;
  label: string;
  lat: number;
  lon: number;
}

export const MALANG_DEBUG_PEAKS: DebugPeakSpec[] = [
  { id: 'arjuno', label: 'Arjuno', lat: -7.764, lon: 112.589 },
  { id: 'semeru', label: 'Semeru', lat: -8.108, lon: 112.922 },
  { id: 'bromo', label: 'Bromo', lat: -7.942, lon: 112.953 },
  { id: 'kawi', label: 'Kawi', lat: -7.92, lon: 112.45 },
];

const COMPASS_POINTS: Array<{ label: string; deg: number }> = [
  { label: 'U', deg: 0 },
  { label: 'TL', deg: 45 },
  { label: 'T', deg: 90 },
  { label: 'TG', deg: 135 },
  { label: 'S', deg: 180 },
  { label: 'BD', deg: 225 },
  { label: 'B', deg: 270 },
  { label: 'BL', deg: 315 },
];

const EARTH_RADIUS_M = 6371000;
const TERRARIUM_ZOOM = 10;
const TILE_SIZE = 256;
const ELEVATION_EXAGGERATION = 1.5;
const OBSERVER_EYE_HEIGHT_M = 2;
const CACHE_PREFIX = 'horizon_terrain_v1_';
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days (terrain rarely changes)

// 3 concentric silhouette rings seated inside sky dome (1280m) & camera.far (2000m)
const LAYER_SPECS = [
  { id: 'far', minKm: 25, maxKm: 60, stepKm: 1.25, radius: 1120, renderOrder: -90, haze: 0.66, darkness: 0.72 },
  { id: 'mid', minKm: 10, maxKm: 25, stepKm: 0.75, radius: 1050, renderOrder: -89, haze: 0.40, darkness: 0.56 },
  { id: 'near', minKm: 2, maxKm: 10, stepKm: 0.5, radius: 980, renderOrder: -88, haze: 0.16, darkness: 0.40 },
] as const;

type LayerId = (typeof LAYER_SPECS)[number]['id'];

export interface HorizonProfile {
  key: string;
  lat: number;
  lon: number;
  observerElevM: number;
  nearAngles: Float32Array; // 360 entries (radians >= 0)
  midAngles: Float32Array;  // 360 entries (radians >= 0)
  farAngles: Float32Array;  // 360 entries (radians >= 0)
  maxElevDeg: number;
  tilesLoaded: number;
  tilesTotal: number;
  savedAt: number;
}

export interface ProjectedLabel {
  id: string;
  label: string;
  x: number;
  y: number;
  bearingDeg: number;
  distKm?: number;
  elevDeg?: number;
}

export interface HorizonDebugFrame {
  lat: number;
  lon: number;
  status: 'idle' | 'loading' | 'ready' | 'error';
  observerElevM: number;
  maxElevDeg: number;
  tilesLoaded: number;
  tilesTotal: number;
  sunAltDeg: number;
  sunAzDeg: number;
  moonAltDeg: number;
  moonAzDeg: number;
  compass: ProjectedLabel[];
  peaks: ProjectedLabel[];
}

interface DecodedTile {
  x: number;
  y: number;
  data: Uint8ClampedArray;
}

const memoryProfileCache = new Map<string, HorizonProfile>();
const inflightProfiles = new Map<string, Promise<HorizonProfile | null>>();

function coordProfileKey(lat: number, lon: number): string {
  return `${lat.toFixed(2)}_${lon.toFixed(2)}`;
}

function latLonToTileFloat(lat: number, lon: number, z: number): { tx: number; ty: number } {
  const n = 2 ** z;
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const latRad = (clampedLat * Math.PI) / 180;
  const tx = ((lon + 180) / 360) * n;
  const ty =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { tx, ty };
}

function destinationPoint(
  latDeg: number,
  lonDeg: number,
  bearingRad: number,
  distMeters: number
): { lat: number; lon: number } {
  const angDist = distMeters / EARTH_RADIUS_M;
  const lat1 = (latDeg * Math.PI) / 180;
  const lon1 = (lonDeg * Math.PI) / 180;

  const sinLat1 = Math.sin(lat1);
  const cosLat1 = Math.cos(lat1);
  const sinAng = Math.sin(angDist);
  const cosAng = Math.cos(angDist);

  const sinLat2 = sinLat1 * cosAng + cosLat1 * sinAng * Math.cos(bearingRad);
  const lat2 = Math.asin(Math.max(-1, Math.min(1, sinLat2)));
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(bearingRad) * sinAng * cosLat1,
      cosAng - sinLat1 * sinLat2
    );

  return {
    lat: (lat2 * 180) / Math.PI,
    lon: (((lon2 * 180) / Math.PI + 540) % 360) - 180,
  };
}

function bearingAndDistance(
  lat1Deg: number,
  lon1Deg: number,
  lat2Deg: number,
  lon2Deg: number
): { bearingRad: number; distMeters: number } {
  const lat1 = (lat1Deg * Math.PI) / 180;
  const lat2 = (lat2Deg * Math.PI) / 180;
  const dLat = lat2 - lat1;
  const dLon = ((lon2Deg - lon1Deg) * Math.PI) / 180;

  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const bearingRad = (Math.atan2(y, x) + Math.PI * 2) % (Math.PI * 2);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return { bearingRad, distMeters: EARTH_RADIUS_M * c };
}

function fetchTerrariumTile(z: number, x: number, y: number): Promise<DecodedTile | null> {
  const maxIdx = 2 ** z;
  const wrappedX = ((x % maxIdx) + maxIdx) % maxIdx;
  if (y < 0 || y >= maxIdx) return Promise.resolve(null);

  const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${wrappedX}/${y}.png`;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => {
      img.src = '';
      resolve(null);
    }, 10000);

    img.onload = () => {
      window.clearTimeout(timer);
      const canvas = document.createElement('canvas');
      canvas.width = TILE_SIZE;
      canvas.height = TILE_SIZE;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        canvas.width = 0;
        canvas.height = 0;
        resolve(null);
        return;
      }
      try {
        ctx.drawImage(img, 0, 0, TILE_SIZE, TILE_SIZE);
        const imgData = ctx.getImageData(0, 0, TILE_SIZE, TILE_SIZE);
        resolve({ x: wrappedX, y, data: imgData.data });
      } catch {
        resolve(null);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };

    img.src = url;
  });
}

function sampleElevationFromTiles(
  tiles: Map<string, DecodedTile>,
  lat: number,
  lon: number
): number | null {
  const { tx, ty } = latLonToTileFloat(lat, lon, TERRARIUM_ZOOM);
  const maxIdx = 2 ** TERRARIUM_ZOOM;
  const tileX = ((Math.floor(tx) % maxIdx) + maxIdx) % maxIdx;
  const tileY = Math.floor(ty);
  const tile = tiles.get(`${tileX}_${tileY}`);
  if (!tile) return null;

  const px = Math.max(0, Math.min(TILE_SIZE - 1, Math.floor((tx - Math.floor(tx)) * TILE_SIZE)));
  const py = Math.max(0, Math.min(TILE_SIZE - 1, Math.floor((ty - Math.floor(ty)) * TILE_SIZE)));
  const idx = (py * TILE_SIZE + px) * 4;
  const r = tile.data[idx];
  const g = tile.data[idx + 1];
  const b = tile.data[idx + 2];
  return r * 256 + g + b / 256 - 32768;
}

function saveProfileToStorage(profile: HorizonProfile): void {
  try {
    const quantize = (arr: Float32Array) =>
      Array.from(arr, (v) => Math.max(0, Math.round(v * 10000)));
    const payload = {
      key: profile.key,
      lat: profile.lat,
      lon: profile.lon,
      obs: Math.round(profile.observerElevM),
      near: quantize(profile.nearAngles),
      mid: quantize(profile.midAngles),
      far: quantize(profile.farAngles),
      maxDeg: Number(profile.maxElevDeg.toFixed(2)),
      loaded: profile.tilesLoaded,
      total: profile.tilesTotal,
      savedAt: profile.savedAt,
    };
    localStorage.setItem(`${CACHE_PREFIX}${profile.key}`, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

function loadProfileFromStorage(key: string): HorizonProfile | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const p = JSON.parse(raw) as {
      key?: string;
      lat?: number;
      lon?: number;
      obs?: number;
      near?: number[];
      mid?: number[];
      far?: number[];
      maxDeg?: number;
      loaded?: number;
      total?: number;
      savedAt?: number;
    };
    if (
      p.key !== key ||
      !Array.isArray(p.near) ||
      p.near.length !== 360 ||
      !Array.isArray(p.mid) ||
      p.mid.length !== 360 ||
      !Array.isArray(p.far) ||
      p.far.length !== 360 ||
      typeof p.savedAt !== 'number' ||
      Date.now() - p.savedAt > CACHE_TTL_MS
    ) {
      return null;
    }
    const deq = (arr: number[]) => Float32Array.from(arr, (v) => Number(v) / 10000);
    return {
      key,
      lat: Number(p.lat ?? 0),
      lon: Number(p.lon ?? 0),
      observerElevM: Number(p.obs ?? 0),
      nearAngles: deq(p.near),
      midAngles: deq(p.mid),
      farAngles: deq(p.far),
      maxElevDeg: Number(p.maxDeg ?? 0),
      tilesLoaded: Number(p.loaded ?? 0),
      tilesTotal: Number(p.total ?? 0),
      savedAt: p.savedAt,
    };
  } catch {
    return null;
  }
}

async function computeHorizonProfile(lat: number, lon: number): Promise<HorizonProfile | null> {
  const key = coordProfileKey(lat, lon);
  const mem = memoryProfileCache.get(key);
  if (mem) return mem;

  const stored = loadProfileFromStorage(key);
  if (stored) {
    memoryProfileCache.set(key, stored);
    return stored;
  }

  const inflight = inflightProfiles.get(key);
  if (inflight) return inflight;

  const task = (async (): Promise<HorizonProfile | null> => {
    try {
      const north = destinationPoint(lat, lon, 0, 62000);
      const south = destinationPoint(lat, lon, Math.PI, 62000);
      const east = destinationPoint(lat, lon, Math.PI / 2, 62000);
      const west = destinationPoint(lat, lon, (Math.PI * 3) / 2, 62000);

      const tNW = latLonToTileFloat(north.lat, west.lon, TERRARIUM_ZOOM);
      const tSE = latLonToTileFloat(south.lat, east.lon, TERRARIUM_ZOOM);
      const minTx = Math.floor(tNW.tx);
      const maxTx = Math.floor(tSE.tx);
      const minTy = Math.floor(tNW.ty);
      const maxTy = Math.floor(tSE.ty);

      const coords: Array<{ x: number; y: number }> = [];
      for (let ty = minTy; ty <= maxTy; ty++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
          coords.push({ x: tx, y: ty });
        }
      }

      const tiles = new Map<string, DecodedTile>();
      let loadedCount = 0;

      // Batch tile fetches lightly (max 6 concurrent) so mobile devices stay smooth
      const batchSize = 6;
      for (let i = 0; i < coords.length; i += batchSize) {
        const chunk = coords.slice(i, i + batchSize);
        const results = await Promise.all(
          chunk.map((c) => fetchTerrariumTile(TERRARIUM_ZOOM, c.x, c.y))
        );
        for (const tile of results) {
          if (tile) {
            tiles.set(`${tile.x}_${tile.y}`, tile);
            loadedCount += 1;
          }
        }
      }

      if (loadedCount === 0) {
        return null;
      }

      const obsRaw = sampleElevationFromTiles(tiles, lat, lon);
      const obsElevM = (obsRaw !== null && Number.isFinite(obsRaw) ? obsRaw : 0) + OBSERVER_EYE_HEIGHT_M;

      const nearAngles = new Float32Array(360);
      const midAngles = new Float32Array(360);
      const farAngles = new Float32Array(360);
      let maxElevRad = 0;

      const sampleRing = (out: Float32Array, minKm: number, maxKm: number, stepKm: number) => {
        for (let deg = 0; deg < 360; deg++) {
          const bearingRad = (deg * Math.PI) / 180;
          let maxAngle = 0;
          for (let km = minKm; km <= maxKm + 0.001; km += stepKm) {
            const dMeters = km * 1000;
            const pt = destinationPoint(lat, lon, bearingRad, dMeters);
            const h = sampleElevationFromTiles(tiles, pt.lat, pt.lon);
            if (h === null || !Number.isFinite(h)) continue;
            const curvDrop = (dMeters * dMeters) / (2 * EARTH_RADIUS_M);
            const relH = (h - curvDrop - obsElevM) * ELEVATION_EXAGGERATION;
            if (relH <= 0) continue;
            const angle = Math.atan2(relH, dMeters);
            if (angle > maxAngle) maxAngle = angle;
          }
          // Cap extreme angles safely so nearby cliffs stay realistic inside vertical FOV
          out[deg] = Math.min(maxAngle, 0.55);
          if (out[deg] > maxElevRad) maxElevRad = out[deg];
        }
      };

      sampleRing(nearAngles, LAYER_SPECS[2].minKm, LAYER_SPECS[2].maxKm, LAYER_SPECS[2].stepKm);
      sampleRing(midAngles, LAYER_SPECS[1].minKm, LAYER_SPECS[1].maxKm, LAYER_SPECS[1].stepKm);
      sampleRing(farAngles, LAYER_SPECS[0].minKm, LAYER_SPECS[0].maxKm, LAYER_SPECS[0].stepKm);

      const profile: HorizonProfile = {
        key,
        lat,
        lon,
        observerElevM: obsElevM,
        nearAngles,
        midAngles,
        farAngles,
        maxElevDeg: (maxElevRad * 180) / Math.PI,
        tilesLoaded: loadedCount,
        tilesTotal: coords.length,
        savedAt: Date.now(),
      };

      // Release decoded tile pixel buffers immediately after sampling
      tiles.clear();

      memoryProfileCache.set(key, profile);
      saveProfileToStorage(profile);
      return profile;
    } catch (err) {
      console.error('[HorizonTerrain] Gagal menghitung siluet gunung:', err);
      return null;
    } finally {
      inflightProfiles.delete(key);
    }
  })();

  inflightProfiles.set(key, task);
  return task;
}

function buildSilhouetteRingGeometry(angles: Float32Array, radius: number): THREE.BufferGeometry {
  const segs = 360;
  // 2 vertices per bearing (bottom skirt, top crest), duplicated at 360 to close the loop
  const vertCount = (segs + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const vHeight = new Float32Array(vertCount); // 0 = base, 1 = crest
  const indices = new Uint16Array(segs * 6);
  const baseY = -140;

  for (let i = 0; i <= segs; i++) {
    const deg = i % 360;
    const bearingRad = (deg * Math.PI) / 180;
    // Matches territory.ts / Peta Asli: +X = East, -Z = North
    const x = radius * Math.sin(bearingRad);
    const z = -radius * Math.cos(bearingRad);
    const elevRad = angles[deg] || 0;
    const topY = radius * Math.tan(elevRad);

    const bIdx = i * 2;
    positions[bIdx * 3] = x;
    positions[bIdx * 3 + 1] = baseY;
    positions[bIdx * 3 + 2] = z;
    vHeight[bIdx] = 0;

    const tIdx = bIdx + 1;
    positions[tIdx * 3] = x;
    positions[tIdx * 3 + 1] = topY;
    positions[tIdx * 3 + 2] = z;
    vHeight[tIdx] = 1;
  }

  let ptr = 0;
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices[ptr++] = a;
    indices[ptr++] = b;
    indices[ptr++] = c;
    indices[ptr++] = b;
    indices[ptr++] = d;
    indices[ptr++] = c;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aCrest', new THREE.BufferAttribute(vHeight, 1));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

function createMountainShaderMaterial(haze: number, darkness: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: `HorizonMountain_${Math.round(haze * 100)}`,
    transparent: false,
    depthWrite: false,
    depthTest: true,
    fog: false,
    side: THREE.DoubleSide,
    uniforms: {
      uBaseColor: { value: new THREE.Color('#2c4057') },
      uHorizonColor: { value: new THREE.Color('#a7d5ec') },
      uSunDir: { value: new THREE.Vector3(0.5, 0.4, 0.2).normalize() },
      uSunColor: { value: new THREE.Color('#fff2d6') },
      uHaze: { value: haze },
      uDarkness: { value: darkness },
      uNightFactor: { value: 0 },
      uRainFactor: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aCrest;
      varying float vCrest;
      varying vec3 vDir;
      void main() {
        vCrest = aCrest;
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uHaze;
      uniform float uDarkness;
      uniform float uNightFactor;
      uniform float uRainFactor;

      varying float vCrest;
      varying vec3 vDir;

      void main() {
        // Subtle vertical gradient: foothills blend into horizon mist, crest stays crisp
        vec3 baseTint = uBaseColor * mix(1.08, uDarkness, smoothstep(0.15, 0.98, vCrest));
        // Aerial perspective fade: farther layers dissolve softly toward horizon sky
        float hazeAmt = clamp(uHaze + uRainFactor * 0.22 + (1.0 - vCrest) * 0.34, 0.0, 0.92);
        vec3 col = mix(baseTint, uHorizonColor, hazeAmt);

        // Warm/bright ridge rim light facing the sun direction
        float sunFacing = max(dot(normalize(vec3(vDir.x, 0.0, vDir.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0);
        float sunAbove = smoothstep(-0.08, 0.12, uSunDir.y);
        float rim = smoothstep(0.76, 1.0, vCrest) * pow(sunFacing, 2.5) * 0.22 * sunAbove * (1.0 - uRainFactor * 0.85) * (1.0 - uNightFactor * 0.8);
        col += uSunColor * rim;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function getProfileLayerArray(profile: HorizonProfile, id: LayerId): Float32Array {
  if (id === 'near') return profile.nearAngles;
  if (id === 'mid') return profile.midAngles;
  return profile.farAngles;
}

export interface HorizonMountainsHandle {
  group: THREE.Group;
  setLocation: (lat: number, lon: number) => void;
  update: (
    camPos: THREE.Vector3,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    horizonColor: THREE.Color,
    nightFactor: number,
    rainFactor: number
  ) => void;
  getDebugFrame: (
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    sunAltDeg: number,
    sunAzDeg: number,
    moonAltDeg: number,
    moonAzDeg: number
  ) => HorizonDebugFrame;
  dispose: () => void;
}

export function createHorizonMountains(): HorizonMountainsHandle {
  const group = new THREE.Group();
  group.name = 'RealHorizonMountains';

  const layers = LAYER_SPECS.map((spec) => {
    const mat = createMountainShaderMaterial(spec.haze, spec.darkness);
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    mesh.name = `HorizonLayer_${spec.id}`;
    mesh.renderOrder = spec.renderOrder;
    mesh.frustumCulled = false;
    mesh.visible = false;
    group.add(mesh);
    return { spec, mat, mesh };
  });

  let activeKey = '';
  let activeLat = -7.98;
  let activeLon = 112.63;
  let status: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
  let currentProfile: HorizonProfile | null = null;
  let requestSeq = 0;

  const dayMountainBase = new THREE.Color('#2d4a5e');
  const eveningMountainBase = new THREE.Color('#4c3d59');
  const nightMountainBase = new THREE.Color('#0c1526');
  const rainDayMountainBase = new THREE.Color('#6f7e8d');
  const baseTmp = new THREE.Color();
  const projVec = new THREE.Vector3();

  const applyProfile = (profile: HorizonProfile) => {
    currentProfile = profile;
    const isCompletelyFlat = profile.maxElevDeg < 0.08;
    for (const layer of layers) {
      const oldGeo = layer.mesh.geometry;
      const angles = getProfileLayerArray(profile, layer.spec.id);
      layer.mesh.geometry = buildSilhouetteRingGeometry(angles, layer.spec.radius);
      oldGeo.dispose();
      // Hide mesh cleanly on perfectly flat areas (zero fake mountains)
      layer.mesh.visible = !isCompletelyFlat;
    }
  };

  const setLocation = (lat: number, lon: number) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    const key = coordProfileKey(lat, lon);
    if (key === activeKey) return;
    activeKey = key;
    activeLat = lat;
    activeLon = lon;
    status = 'loading';
    const seq = ++requestSeq;

    // Instant sync check for memory cache
    const cached = memoryProfileCache.get(key) || loadProfileFromStorage(key);
    if (cached) {
      memoryProfileCache.set(key, cached);
      applyProfile(cached);
      status = 'ready';
      return;
    }

    computeHorizonProfile(lat, lon).then((profile) => {
      if (seq !== requestSeq) return;
      if (!profile) {
        status = 'error';
        for (const layer of layers) layer.mesh.visible = false;
        currentProfile = null;
        return;
      }
      applyProfile(profile);
      status = 'ready';
    });
  };

  const update = (
    camPos: THREE.Vector3,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    horizonColor: THREE.Color,
    nightFactor: number,
    rainFactor: number
  ) => {
    // Center rings strictly on camera XZ & Y so elevation angles are exact from any height/position
    group.position.set(camPos.x, camPos.y, camPos.z);

    // Tint mountain body dynamically by time of day & weather
    const eveningFactor = Math.max(0, 1 - Math.abs(sunDir.y - 0.14) / 0.22) * (1 - rainFactor);
    baseTmp.copy(dayMountainBase).lerp(eveningMountainBase, eveningFactor * 0.65);
    if (rainFactor > 0.05) {
      baseTmp.lerp(rainDayMountainBase, rainFactor * (1 - nightFactor * 0.85) * 0.82);
    }
    baseTmp.lerp(nightMountainBase, nightFactor);

    for (const layer of layers) {
      const u = layer.mat.uniforms;
      (u.uBaseColor.value as THREE.Color).copy(baseTmp);
      (u.uHorizonColor.value as THREE.Color).copy(horizonColor);
      (u.uSunDir.value as THREE.Vector3).copy(sunDir);
      (u.uSunColor.value as THREE.Color).copy(sunColor);
      u.uNightFactor.value = nightFactor;
      u.uRainFactor.value = rainFactor;
    }
  };

  const projectDirection = (
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    bearingRad: number,
    elevRad: number,
    radius: number
  ): { x: number; y: number } | null => {
    projVec.set(
      group.position.x + radius * Math.sin(bearingRad),
      group.position.y + radius * Math.tan(elevRad),
      group.position.z - radius * Math.cos(bearingRad)
    );
    projVec.project(camera);
    if (projVec.z < -1 || projVec.z > 1) return null;
    const x = (projVec.x * 0.5 + 0.5) * width;
    const y = (-projVec.y * 0.5 + 0.5) * height;
    if (x < -80 || x > width + 80 || y < -80 || y > height + 80) return null;
    return { x, y };
  };

  const getDebugFrame = (
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    sunAltDeg: number,
    sunAzDeg: number,
    moonAltDeg: number,
    moonAzDeg: number
  ): HorizonDebugFrame => {
    camera.updateMatrixWorld();

    const compass: ProjectedLabel[] = [];
    for (const cp of COMPASS_POINTS) {
      const bearingRad = (cp.deg * Math.PI) / 180;
      const screen = projectDirection(camera, width, height, bearingRad, 0.008, 1080);
      if (screen) {
        compass.push({
          id: `cmp_${cp.label}`,
          label: cp.label,
          x: screen.x,
          y: screen.y,
          bearingDeg: cp.deg,
        });
      }
    }

    const peaks: ProjectedLabel[] = [];
    if (currentProfile) {
      for (const pk of MALANG_DEBUG_PEAKS) {
        const { bearingRad, distMeters } = bearingAndDistance(
          activeLat,
          activeLon,
          pk.lat,
          pk.lon
        );
        const distKm = distMeters / 1000;
        if (distKm > 120) continue; // Only show peaks reasonably close to test location

        // Match peak's actual silhouette layer & local crest within +/-3 deg so the label
        // always sits precisely above the visible peak silhouette!
        const degCenter = Math.round((bearingRad * 180) / Math.PI) % 360;
        const primaryLayer =
          distKm >= 25
            ? LAYER_SPECS[0]
            : distKm >= 10
              ? LAYER_SPECS[1]
              : LAYER_SPECS[2];
        const primaryArr = getProfileLayerArray(currentProfile, primaryLayer.id);

        let bestDeg = degCenter;
        let bestElev = primaryArr[degCenter] || 0;
        for (let offset = -3; offset <= 3; offset++) {
          const d = (degCenter + offset + 360) % 360;
          const e = primaryArr[d] || 0;
          if (e > bestElev) {
            bestElev = e;
            bestDeg = d;
          }
        }
        // Account for any closer silhouette layer overlapping slightly taller on the same bearing
        const visibleMaxElev = Math.max(
          bestElev,
          currentProfile.nearAngles[bestDeg] || 0,
          currentProfile.midAngles[bestDeg] || 0,
          currentProfile.farAngles[bestDeg] || 0
        );
        const usedElev = bestElev >= visibleMaxElev - 0.002 ? bestElev : visibleMaxElev;
        const anchorBearingRad = (bestDeg * Math.PI) / 180;
        const screen = projectDirection(
          camera,
          width,
          height,
          anchorBearingRad,
          usedElev,
          primaryLayer.radius
        );
        if (screen) {
          peaks.push({
            id: pk.id,
            label: pk.label,
            x: screen.x,
            y: screen.y,
            bearingDeg: Math.round((bearingRad * 180) / Math.PI) % 360,
            distKm: Number(distKm.toFixed(1)),
            elevDeg: Number(((usedElev * 180) / Math.PI).toFixed(1)),
          });
        }
      }
    }

    return {
      lat: activeLat,
      lon: activeLon,
      status,
      observerElevM: Math.round(currentProfile?.observerElevM ?? 0),
      maxElevDeg: Number((currentProfile?.maxElevDeg ?? 0).toFixed(1)),
      tilesLoaded: currentProfile?.tilesLoaded ?? 0,
      tilesTotal: currentProfile?.tilesTotal ?? 0,
      sunAltDeg: Number(sunAltDeg.toFixed(1)),
      sunAzDeg: Number(sunAzDeg.toFixed(1)),
      moonAltDeg: Number(moonAltDeg.toFixed(1)),
      moonAzDeg: Number(moonAzDeg.toFixed(1)),
      compass,
      peaks,
    };
  };

  const dispose = () => {
    for (const layer of layers) {
      layer.mesh.geometry.dispose();
      layer.mat.dispose();
    }
    group.clear();
  };

  return {
    group,
    setLocation,
    update,
    getDebugFrame,
    dispose,
  };
}

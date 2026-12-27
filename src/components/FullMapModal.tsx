import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Building2,
  ImagePlus,
  Layers,
  LocateFixed,
  MapPin,
  RotateCcw,
  RotateCw,
  Route,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  BuildingKind,
  BuildingOverride,
  BuildStartChoice,
  CustomBuilding,
  CustomRoad,
  MapBuilding,
  MapDataset,
  formatRupiah,
} from '../game/types';
import { BUILDING_REWARDS, ROAD_BUILD_REWARD } from '../game/roles';
import { uploadBillboardImage } from '../game/dinoyoMap';

interface FullMapModalProps {
  map: MapDataset;
  overrides: Record<string, BuildingOverride>;
  customRoads: CustomRoad[];
  customBuildings: CustomBuilding[];
  pendingBuildingIds: Set<string>;
  loadingOsm: boolean;
  onSelectBuilding: (building: MapBuilding) => void;
  onChangeCenter: (lat: number, lon: number) => void;
  onCreateCustomRoad: (input: {
    name: string;
    width?: number;
    points: Array<{ lat: number; lon: number }>;
  }) => Promise<string | null>;
  onDeleteCustomRoad: (id: string) => Promise<void>;
  onCreateCustomBuilding: (input: {
    label: string;
    kind: BuildingKind;
    lat: number;
    lon: number;
    width: number;
    depth: number;
    height: number;
    rotDeg: number;
    imageUrl?: string;
  }) => Promise<string | null>;
  onUpdateCustomBuilding: (
    id: string,
    input: Partial<Omit<CustomBuilding, 'id' | 'createdAt'>>
  ) => Promise<string | null>;
  onDeleteCustomBuilding: (id: string) => Promise<void>;
  onResetWorld: () => Promise<void>;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  beaconTarget: { x: number; z: number; label: string } | null;
  gotCleaned: boolean[];
  rondaVisited: boolean[];
  objectiveText: string;
  distanceMeters: number | null;
  initialBuildTarget?: BuildStartChoice | null;
  onClose: () => void;
}

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '').trim();

type GMapType = 'hybrid' | 'roadmap' | 'satellite';
type BuilderMode = 'none' | 'pick_center' | 'draw_road' | 'place_building';

const GMAP_LABEL: Record<GMapType, string> = {
  hybrid: 'Hybrid',
  roadmap: 'Jalan',
  satellite: 'Satelit',
};

const GMAP_NEXT: Record<GMapType, GMapType> = {
  hybrid: 'roadmap',
  roadmap: 'satellite',
  satellite: 'hybrid',
};

const KIND_COLOR: Record<string, string> = {
  poskamling: '#84cc16',
  warung: '#f97316',
  musala: '#10b981',
  rumah_pemain: '#22c55e',
  ruko: '#0ea5e9',
  gapura: '#ef4444',
  minimarket: '#0b5cab',
  billboard: '#f59e0b',
  house: '#94a3b8',
};

const KIND_BADGE: Record<string, string> = {
  poskamling: 'P',
  warung: 'W',
  musala: 'M',
  rumah_pemain: 'R',
  ruko: 'T',
  gapura: 'G',
  minimarket: 'I',
  billboard: 'B',
  house: 'H',
};

const KIND_OPTIONS: Array<{ id: BuildingKind; label: string; defaultH: number }> = [
  { id: 'house', label: 'Rumah', defaultH: 4.0 },
  { id: 'rumah_pemain', label: 'Rumah Anda', defaultH: 4.2 },
  { id: 'warung', label: 'Warung', defaultH: 3.6 },
  { id: 'minimarket', label: 'Indomaret', defaultH: 5.0 },
  { id: 'musala', label: 'Masjid', defaultH: 5.4 },
  { id: 'poskamling', label: 'Pos', defaultH: 3.4 },
  { id: 'ruko', label: 'Ruko', defaultH: 6.2 },
  { id: 'gapura', label: 'Gapura', defaultH: 5.2 },
  { id: 'billboard', label: 'Billboard', defaultH: 5.2 },
];

const SIZE_PRESETS: Array<{ id: 'sm' | 'md' | 'lg'; label: string; w: number; d: number }> = [
  { id: 'sm', label: 'Kecil', w: 6, d: 5 },
  { id: 'md', label: 'Sedang', w: 8.5, d: 7 },
  { id: 'lg', label: 'Besar', w: 12, d: 9 },
];

const WIDTH_PRESETS: Array<{ label: string; width: number }> = [
  { label: 'Kecil', width: 4.5 },
  { label: 'Sedang', width: 5.8 },
  { label: 'Besar', width: 7.5 },
];

interface DraftBuilding {
  editingId: string | null;
  lat: number;
  lon: number;
  label: string;
  kind: BuildingKind;
  width: number;
  depth: number;
  height: number;
  rotDeg: number;
  imageUrl?: string;
}

async function compressBillboardFile(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Pilih file gambar PNG, JPG, atau WEBP.');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Ukuran file asal terlalu besar (maks 8 MB).');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      el.src = objectUrl;
    });
    const maxW = 1280;
    const maxH = 720;
    const ratio = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight);
    const w = Math.max(1, Math.round(img.naturalWidth * ratio));
    const h = Math.max(1, Math.round(img.naturalHeight * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas tidak tersedia.');
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.84);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function localToLatLon(
  x: number,
  z: number,
  center: { lat: number; lon: number }
): [number, number] {
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((center.lat * Math.PI) / 180);
  return [center.lat - z / latScale, center.lon + x / lonScale];
}

function buildRotatedLatLonPoly(
  lat: number,
  lon: number,
  width: number,
  depth: number,
  rotDeg: number
): Array<{ lat: number; lng: number }> {
  const latScale = 111320;
  const lonScale = 111320 * Math.cos((lat * Math.PI) / 180);
  const hw = width / 2;
  const hd = depth / 2;
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners = [
    { x: -hw, z: -hd },
    { x: hw, z: -hd },
    { x: hw, z: hd },
    { x: -hw, z: hd },
  ];
  return corners.map((c) => {
    const rx = c.x * cos - c.z * sin;
    const rz = c.x * sin + c.z * cos;
    return {
      lat: lat - rz / latScale,
      lng: lon + rx / lonScale,
    };
  });
}

function makeBadgeIcon(label: string, bg: string, size = 22) {
  return L.divIcon({
    className: '',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2px solid #12161c;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;color:#12161c;box-shadow:0 2px 6px rgba(0,0,0,0.45);">${label}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function makePlayerIcon(yawRad: number) {
  const deg = ((Math.PI - yawRad) * 180) / Math.PI;
  return L.divIcon({
    className: '',
    html: `<div style="width:26px;height:26px;display:flex;align-items:center;justify-content:center;transform:rotate(${deg}deg);filter:drop-shadow(0 2px 4px rgba(0,0,0,0.65));"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 2 L20 20 L12 16 L4 20 Z" fill="#f4f6f8" stroke="#12161c" stroke-width="2.2" stroke-linejoin="round"/></svg></div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function GoogleMapVectorOverlays({
  mapData,
  overrides,
  customRoads,
  customBuildings,
  draftPoints,
  draftBuilding,
  pendingBuildingIds,
  beaconTarget,
  playerX,
  playerZ,
  modeRef,
  onMapTapRef,
  onEditCustomBuildingRef,
  onSelectBuildingRef,
  recenterSignal,
}: {
  mapData: MapDataset;
  overrides: Record<string, BuildingOverride>;
  customRoads: CustomRoad[];
  customBuildings: CustomBuilding[];
  draftPoints: Array<{ lat: number; lon: number }>;
  draftBuilding: DraftBuilding | null;
  pendingBuildingIds: Set<string>;
  beaconTarget: { x: number; z: number; label: string } | null;
  playerX: number;
  playerZ: number;
  modeRef: React.MutableRefObject<BuilderMode>;
  onMapTapRef: React.MutableRefObject<(lat: number, lon: number) => void>;
  onEditCustomBuildingRef: React.MutableRefObject<(cb: CustomBuilding) => void>;
  onSelectBuildingRef: React.MutableRefObject<(b: MapBuilding) => void>;
  recenterSignal: number;
}) {
  const gmap = useMap();
  const polysRef = useRef<google.maps.Polygon[]>([]);
  const customRoadLinesRef = useRef<google.maps.Polyline[]>([]);
  const draftLineRef = useRef<google.maps.Polyline | null>(null);
  const draftPolyRef = useRef<google.maps.Polygon | null>(null);
  const lineRef = useRef<google.maps.Polyline | null>(null);

  useEffect(() => {
    if (!gmap || recenterSignal === 0) return;
    const [lat, lng] = localToLatLon(playerX, playerZ, mapData.center);
    gmap.panTo({ lat, lng });
    gmap.setZoom(19);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gmap, recenterSignal]);

  // Existing placed buildings (clickable to edit/delete when idle)
  useEffect(() => {
    if (!gmap) return;
    polysRef.current.forEach((p) => p.setMap(null));
    polysRef.current = [];

    for (const b of mapData.buildings) {
      if (b.polygon.length < 3) continue;
      // Hide polygon being live-edited so preview shows cleanly
      if (draftBuilding?.editingId === b.id) continue;

      const ov = overrides[b.id];
      const hasPending = pendingBuildingIds.has(b.id);
      const kind = ov?.kind ?? 'house';
      const color = KIND_COLOR[kind] ?? '#94a3b8';
      const path = b.polygon.map((p) => {
        const [lat, lng] = localToLatLon(p.x, p.z, mapData.center);
        return { lat, lng };
      });

      const poly = new google.maps.Polygon({
        paths: path,
        strokeColor: hasPending ? '#f2b705' : color,
        strokeOpacity: 0.95,
        strokeWeight: 2,
        fillColor: color,
        fillOpacity: 0.42,
        map: gmap,
      });

      poly.addListener('click', (ev: google.maps.PolyMouseEvent) => {
        if (modeRef.current !== 'none' && ev.latLng) {
          onMapTapRef.current(
            Math.round(ev.latLng.lat() * 1000000) / 1000000,
            Math.round(ev.latLng.lng() * 1000000) / 1000000
          );
          return;
        }
        const cb = customBuildings.find((item) => item.id === b.id);
        if (cb) {
          onEditCustomBuildingRef.current(cb);
          return;
        }
        onSelectBuildingRef.current(b);
      });

      polysRef.current.push(poly);
    }

    return () => {
      polysRef.current.forEach((p) => p.setMap(null));
      polysRef.current = [];
    };
  }, [
    gmap,
    mapData,
    overrides,
    customBuildings,
    draftBuilding?.editingId,
    pendingBuildingIds,
    modeRef,
    onMapTapRef,
    onEditCustomBuildingRef,
    onSelectBuildingRef,
  ]);

  // Saved custom roads (crisp gray/cyan lines)
  useEffect(() => {
    if (!gmap) return;
    customRoadLinesRef.current.forEach((l) => l.setMap(null));
    customRoadLinesRef.current = [];

    for (const cr of customRoads) {
      if (cr.points.length < 2) continue;
      const casing = new google.maps.Polyline({
        path: cr.points.map((pt) => ({ lat: pt.lat, lng: pt.lon })),
        strokeColor: '#1e293b',
        strokeOpacity: 0.75,
        strokeWeight: Math.max(8, Math.round(cr.width * 1.45)),
        clickable: false,
        map: gmap,
      });
      const inner = new google.maps.Polyline({
        path: cr.points.map((pt) => ({ lat: pt.lat, lng: pt.lon })),
        strokeColor: '#cbd5e1',
        strokeOpacity: 0.92,
        strokeWeight: Math.max(5, Math.round(cr.width * 1.0)),
        clickable: false,
        map: gmap,
      });
      customRoadLinesRef.current.push(casing, inner);
    }

    return () => {
      customRoadLinesRef.current.forEach((l) => l.setMap(null));
      customRoadLinesRef.current = [];
    };
  }, [gmap, customRoads]);

  // Draft road polyline
  useEffect(() => {
    if (!gmap) return;
    if (draftLineRef.current) {
      draftLineRef.current.setMap(null);
      draftLineRef.current = null;
    }
    if (draftPoints.length < 2) return;

    draftLineRef.current = new google.maps.Polyline({
      path: draftPoints.map((pt) => ({ lat: pt.lat, lng: pt.lon })),
      strokeColor: '#f2b705',
      strokeOpacity: 0.95,
      strokeWeight: 5,
      clickable: false,
      map: gmap,
    });

    return () => {
      if (draftLineRef.current) {
        draftLineRef.current.setMap(null);
        draftLineRef.current = null;
      }
    };
  }, [gmap, draftPoints]);

  // Live draft building footprint preview
  useEffect(() => {
    if (!gmap) return;
    if (draftPolyRef.current) {
      draftPolyRef.current.setMap(null);
      draftPolyRef.current = null;
    }
    if (!draftBuilding) return;

    const color = KIND_COLOR[draftBuilding.kind] ?? '#f2b705';
    draftPolyRef.current = new google.maps.Polygon({
      paths: buildRotatedLatLonPoly(
        draftBuilding.lat,
        draftBuilding.lon,
        draftBuilding.width,
        draftBuilding.depth,
        draftBuilding.rotDeg
      ),
      strokeColor: '#f2b705',
      strokeOpacity: 1,
      strokeWeight: 3,
      fillColor: color,
      fillOpacity: 0.55,
      clickable: false,
      map: gmap,
    });

    return () => {
      if (draftPolyRef.current) {
        draftPolyRef.current.setMap(null);
        draftPolyRef.current = null;
      }
    };
  }, [gmap, draftBuilding]);

  // Mission dashed line
  useEffect(() => {
    if (!gmap) return;
    if (lineRef.current) {
      lineRef.current.setMap(null);
      lineRef.current = null;
    }
    if (!beaconTarget) return;

    const [pLat, pLng] = localToLatLon(playerX, playerZ, mapData.center);
    const [tLat, tLng] = localToLatLon(beaconTarget.x, beaconTarget.z, mapData.center);

    lineRef.current = new google.maps.Polyline({
      path: [
        { lat: pLat, lng: pLng },
        { lat: tLat, lng: tLng },
      ],
      strokeOpacity: 0,
      icons: [
        {
          icon: {
            path: 'M 0,-1 0,1',
            strokeOpacity: 1,
            strokeColor: '#f2b705',
            scale: 3,
          },
          offset: '0',
          repeat: '12px',
        },
      ],
      map: gmap,
    });

    return () => {
      if (lineRef.current) {
        lineRef.current.setMap(null);
        lineRef.current = null;
      }
    };
  }, [gmap, beaconTarget, playerX, playerZ, mapData.center]);

  return null;
}

export function FullMapModal({
  map,
  overrides,
  customRoads,
  customBuildings,
  pendingBuildingIds,
  loadingOsm,
  onSelectBuilding,
  onChangeCenter,
  onCreateCustomRoad,
  onDeleteCustomRoad,
  onCreateCustomBuilding,
  onUpdateCustomBuilding,
  onDeleteCustomBuilding,
  onResetWorld,
  playerX,
  playerZ,
  playerYaw,
  beaconTarget,
  objectiveText,
  distanceMeters,
  initialBuildTarget,
  onClose,
}: FullMapModalProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const playerMarkerRef = useRef<L.Marker | null>(null);

  const [useGoogle, setUseGoogle] = useState(Boolean(GOOGLE_MAPS_API_KEY));
  const [gmapType, setGmapType] = useState<GMapType>('hybrid');
  const [basemap, setBasemap] = useState<'satellite' | 'osm'>('satellite');
  const [mode, setMode] = useState<BuilderMode>(() => {
    if (!initialBuildTarget || initialBuildTarget === 'explore') return 'none';
    return initialBuildTarget === 'road' ? 'draw_road' : 'place_building';
  });

  // Road drawing state
  const [draftPoints, setDraftPoints] = useState<Array<{ lat: number; lon: number }>>([]);
  const [draftRoadName, setDraftRoadName] = useState('');
  const [draftRoadWidth, setDraftRoadWidth] = useState(5.8);

  // Building placement/edit state
  const [draftBuilding, setDraftBuilding] = useState<DraftBuilding | null>(null);
  const [lastKind, setLastKind] = useState<BuildingKind>(() => {
    if (initialBuildTarget && initialBuildTarget !== 'explore' && initialBuildTarget !== 'road') {
      return initialBuildTarget;
    }
    return 'house';
  });

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [recenterSignal, setRecenterSignal] = useState(0);

  const modeRef = useRef<BuilderMode>(mode);
  modeRef.current = mode;
  const onSelectRef = useRef(onSelectBuilding);
  onSelectRef.current = onSelectBuilding;
  const onChangeCenterRef = useRef(onChangeCenter);
  onChangeCenterRef.current = onChangeCenter;

  const openEditBuilding = (cb: CustomBuilding) => {
    setFormError(null);
    setConfirmReset(false);
    setDraftPoints([]);
    setDraftRoadName('');
    setDraftBuilding({
      editingId: cb.id,
      lat: cb.lat,
      lon: cb.lon,
      label: cb.label,
      kind: cb.kind,
      width: cb.width,
      depth: cb.depth,
      height: cb.height,
      rotDeg: cb.rotDeg,
      imageUrl: cb.imageUrl,
    });
    setMode('place_building');
  };
  const onEditCustomBuildingRef = useRef(openEditBuilding);
  onEditCustomBuildingRef.current = openEditBuilding;

  const handleMapTap = (lat: number, lon: number) => {
    setFormError(null);
    setConfirmReset(false);
    if (modeRef.current === 'pick_center') {
      setMode('none');
      onChangeCenterRef.current(lat, lon);
      return;
    }
    if (modeRef.current === 'draw_road') {
      setDraftPoints((prev) => (prev.length >= 30 ? prev : [...prev, { lat, lon }]));
      return;
    }
    if (modeRef.current === 'place_building') {
      setDraftBuilding((prev) => {
        if (prev) {
          return { ...prev, lat, lon };
        }
        const opt = KIND_OPTIONS.find((k) => k.id === lastKind) ?? KIND_OPTIONS[0];
        const size =
          lastKind === 'gapura'
            ? { width: 7.5, depth: 1.8 }
            : lastKind === 'billboard'
              ? { width: 8.5, depth: 0.9 }
              : lastKind === 'minimarket'
                ? { width: 10.5, depth: 8 }
                : { width: 8.5, depth: 7 };
        return {
          editingId: null,
          lat,
          lon,
          label: lastKind === 'minimarket' ? 'Indomaret' : lastKind === 'rumah_pemain' ? 'Rumah Anda' : '',
          kind: lastKind,
          width: size.width,
          depth: size.depth,
          height: opt.defaultH,
          rotDeg: 0,
        };
      });
    }
  };
  const onMapTapRef = useRef(handleMapTap);
  onMapTapRef.current = handleMapTap;

  useEffect(() => {
    const onQuota = () => setUseGoogle(false);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Fallback Leaflet map initialization
  useEffect(() => {
    if (useGoogle || !mapElRef.current || leafletRef.current) return;

    const initialCenter = localToLatLon(playerX, playerZ, map.center);
    const lmap = L.map(mapElRef.current, {
      center: initialCenter,
      zoom: 19,
      minZoom: 15,
      maxZoom: 20,
      zoomControl: false,
      attributionControl: true,
    });

    const initialLayer =
      basemap === 'satellite'
        ? L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            { maxZoom: 20, maxNativeZoom: 19, attribution: '© Esri · OSM' }
          )
        : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 20,
            maxNativeZoom: 19,
            attribution: '© OpenStreetMap',
          });
    initialLayer.addTo(lmap);
    tileLayerRef.current = initialLayer;

    const group = L.layerGroup().addTo(lmap);
    overlayGroupRef.current = group;

    lmap.on('click', (ev: L.LeafletMouseEvent) => {
      if (modeRef.current !== 'none') {
        onMapTapRef.current(
          Math.round(ev.latlng.lat * 1000000) / 1000000,
          Math.round(ev.latlng.lng * 1000000) / 1000000
        );
      }
    });

    leafletRef.current = lmap;
    const resizeTimer = window.setTimeout(() => lmap.invalidateSize(), 80);

    return () => {
      window.clearTimeout(resizeTimer);
      lmap.remove();
      leafletRef.current = null;
      tileLayerRef.current = null;
      overlayGroupRef.current = null;
      playerMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useGoogle]);

  useEffect(() => {
    if (useGoogle) return;
    const lmap = leafletRef.current;
    if (!lmap) return;
    if (tileLayerRef.current) lmap.removeLayer(tileLayerRef.current);
    const layer =
      basemap === 'satellite'
        ? L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            { maxZoom: 20, maxNativeZoom: 19, attribution: '© Esri · OSM' }
          )
        : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 20,
            maxNativeZoom: 19,
            attribution: '© OpenStreetMap',
          });
    layer.addTo(lmap);
    tileLayerRef.current = layer;
  }, [basemap, useGoogle]);

  // Leaflet fallback overlays
  useEffect(() => {
    if (useGoogle) return;
    const group = overlayGroupRef.current;
    if (!group) return;
    group.clearLayers();

    for (const cr of customRoads) {
      if (cr.points.length < 2) continue;
      L.polyline(
        cr.points.map((pt) => [pt.lat, pt.lon] as [number, number]),
        { color: '#1e293b', weight: Math.max(8, cr.width * 1.4), opacity: 0.75 }
      ).addTo(group);
      const line = L.polyline(
        cr.points.map((pt) => [pt.lat, pt.lon] as [number, number]),
        { color: '#cbd5e1', weight: Math.max(5, cr.width), opacity: 0.92 }
      ).addTo(group);
      if (cr.name) {
        line.bindTooltip(cr.name, { permanent: true, direction: 'center', className: 'dinoyo-map-label' });
      }
    }

    for (const b of map.buildings) {
      if (b.polygon.length < 3 || draftBuilding?.editingId === b.id) continue;
      const ov = overrides[b.id];
      const kind = ov?.kind ?? 'house';
      const latlngs = b.polygon.map((p) => localToLatLon(p.x, p.z, map.center));
      const color = KIND_COLOR[kind] ?? '#94a3b8';

      const poly = L.polygon(latlngs, {
        color,
        weight: 2,
        fillColor: color,
        fillOpacity: 0.42,
      });

      poly.on('click', (ev) => {
        if (modeRef.current !== 'none') {
          L.DomEvent.stopPropagation(ev);
          onMapTapRef.current(
            Math.round(ev.latlng.lat * 1000000) / 1000000,
            Math.round(ev.latlng.lng * 1000000) / 1000000
          );
          return;
        }
        const cb = customBuildings.find((item) => item.id === b.id);
        if (cb) {
          onEditCustomBuildingRef.current(cb);
          return;
        }
        onSelectRef.current(b);
      });

      const labelText = ov?.label || b.name;
      if (labelText) {
        poly.bindTooltip(labelText, {
          permanent: true,
          direction: 'center',
          className: 'dinoyo-map-label',
        });
      }
      poly.addTo(group);
    }

    if (draftPoints.length >= 2) {
      L.polyline(
        draftPoints.map((pt) => [pt.lat, pt.lon] as [number, number]),
        { color: '#f2b705', weight: 5, dashArray: '6,5' }
      ).addTo(group);
    }
    draftPoints.forEach((pt, idx) => {
      L.marker([pt.lat, pt.lon], {
        icon: makeBadgeIcon(String(idx + 1), '#f2b705', 18),
        interactive: false,
      }).addTo(group);
    });

    if (draftBuilding) {
      const color = KIND_COLOR[draftBuilding.kind] ?? '#f2b705';
      const coords = buildRotatedLatLonPoly(
        draftBuilding.lat,
        draftBuilding.lon,
        draftBuilding.width,
        draftBuilding.depth,
        draftBuilding.rotDeg
      ).map((c) => [c.lat, c.lng] as [number, number]);
      L.polygon(coords, {
        color: '#f2b705',
        weight: 3,
        fillColor: color,
        fillOpacity: 0.55,
        interactive: false,
      }).addTo(group);
    }

    if (beaconTarget) {
      const pLatLng = localToLatLon(playerX, playerZ, map.center);
      const tLatLng = localToLatLon(beaconTarget.x, beaconTarget.z, map.center);
      L.polyline([pLatLng, tLatLng], { color: '#f2b705', weight: 3, dashArray: '6,6' }).addTo(group);
    }
  }, [useGoogle, map, overrides, customRoads, customBuildings, draftPoints, draftBuilding, beaconTarget, playerX, playerZ]);

  useEffect(() => {
    if (useGoogle) return;
    const lmap = leafletRef.current;
    if (!lmap) return;
    const latlng = localToLatLon(playerX, playerZ, map.center);
    if (!playerMarkerRef.current) {
      playerMarkerRef.current = L.marker(latlng, {
        icon: makePlayerIcon(playerYaw),
        zIndexOffset: 1000,
        interactive: false,
      }).addTo(lmap);
    } else {
      playerMarkerRef.current.setLatLng(latlng);
      playerMarkerRef.current.setIcon(makePlayerIcon(playerYaw));
    }
  }, [useGoogle, map.center, playerX, playerZ, playerYaw]);

  const clearDrafts = () => {
    setDraftPoints([]);
    setDraftRoadName('');
    setDraftBuilding(null);
    setFormError(null);
    setConfirmReset(false);
  };

  const toggleMode = (target: BuilderMode) => {
    clearDrafts();
    setMode((prev) => (prev === target ? 'none' : target));
  };

  const handleRecenter = () => {
    if (useGoogle) {
      setRecenterSignal((s) => s + 1);
      return;
    }
    const lmap = leafletRef.current;
    if (!lmap) return;
    lmap.setView(localToLatLon(playerX, playerZ, map.center), 19, { animate: true });
  };

  const handleCycleLayer = () => {
    if (useGoogle) {
      setGmapType((t) => GMAP_NEXT[t]);
    } else {
      setBasemap((b) => (b === 'satellite' ? 'osm' : 'satellite'));
    }
  };

  const handleSaveDraftRoad = async () => {
    const cleanName = draftRoadName.trim();
    if (!cleanName) {
      setFormError('Isi nama gang (mis. Gang 18, Gang Masjid).');
      return;
    }
    if (draftPoints.length < 2) {
      setFormError('Ketuk minimal 2 titik di peta untuk membentuk garis gang.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const err = await onCreateCustomRoad({
        name: cleanName,
        width: draftRoadWidth,
        points: draftPoints,
      });
      if (err) {
        setFormError(err);
        return;
      }
      clearDrafts();
      setMode('none');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDraftBuilding = async () => {
    if (!draftBuilding) {
      setFormError('Ketuk lokasi bangunan di peta terlebih dahulu.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const cleanLabel = draftBuilding.label.trim();
      const err = draftBuilding.editingId
        ? await onUpdateCustomBuilding(draftBuilding.editingId, {
            label: cleanLabel,
            kind: draftBuilding.kind,
            lat: draftBuilding.lat,
            lon: draftBuilding.lon,
            width: draftBuilding.width,
            depth: draftBuilding.depth,
            height: draftBuilding.height,
            rotDeg: draftBuilding.rotDeg,
            imageUrl: draftBuilding.kind === 'billboard' ? draftBuilding.imageUrl ?? '' : undefined,
          })
        : await onCreateCustomBuilding({
            label: cleanLabel,
            kind: draftBuilding.kind,
            lat: draftBuilding.lat,
            lon: draftBuilding.lon,
            width: draftBuilding.width,
            depth: draftBuilding.depth,
            height: draftBuilding.height,
            rotDeg: draftBuilding.rotDeg,
            ...(draftBuilding.kind === 'billboard' && draftBuilding.imageUrl
              ? { imageUrl: draftBuilding.imageUrl }
              : {}),
          });
      if (err) {
        setFormError(err);
        return;
      }
      setLastKind(draftBuilding.kind);
      clearDrafts();
      setMode('none');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEditingBuilding = async () => {
    if (!draftBuilding?.editingId) return;
    setSaving(true);
    try {
      await onDeleteCustomBuilding(draftBuilding.editingId);
      clearDrafts();
      setMode('none');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    setSaving(true);
    try {
      await onResetWorld();
      clearDrafts();
      setMode('none');
    } finally {
      setSaving(false);
    }
  };

  const [playerLat, playerLng] = localToLatLon(playerX, playerZ, map.center);
  const playerDeg = ((Math.PI - playerYaw) * 180) / Math.PI;
  const hasAnyItem = customRoads.length > 0 || customBuildings.length > 0;

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-2.5"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div
        className="flex h-[92%] w-full max-w-[390px] flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#151b23] text-[#f4f6f8] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold leading-tight truncate">
              {useGoogle ? 'Bangun di Google Maps' : 'Bangun di Peta Asli'}
            </h2>
            <p className="text-[10px] text-white/65 truncate">
              {customRoads.length} gang · {customBuildings.length} bangunan · {map.center.lat.toFixed(5)},{' '}
              {map.center.lon.toFixed(5)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white"
            aria-label="Tutup Peta"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Interactive Google Maps (preferred) or Leaflet fallback */}
        <div className="relative flex-1 min-h-[250px] bg-[#1b2420]">
          {useGoogle && GOOGLE_MAPS_API_KEY ? (
            <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="id" region="ID">
              <GoogleMap
                className="h-full w-full"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                mapId="DEMO_MAP_ID"
                mapTypeId={gmapType}
                defaultCenter={{ lat: playerLat, lng: playerLng }}
                defaultZoom={19}
                gestureHandling="greedy"
                disableDefaultUI={true}
                onClick={(ev) => {
                  if (modeRef.current !== 'none' && ev.detail.latLng) {
                    onMapTapRef.current(
                      Math.round(ev.detail.latLng.lat * 1000000) / 1000000,
                      Math.round(ev.detail.latLng.lng * 1000000) / 1000000
                    );
                  }
                }}
              >
                <GoogleMapVectorOverlays
                  mapData={map}
                  overrides={overrides}
                  customRoads={customRoads}
                  customBuildings={customBuildings}
                  draftPoints={draftPoints}
                  draftBuilding={draftBuilding}
                  pendingBuildingIds={pendingBuildingIds}
                  beaconTarget={beaconTarget}
                  playerX={playerX}
                  playerZ={playerZ}
                  modeRef={modeRef}
                  onMapTapRef={onMapTapRef}
                  onEditCustomBuildingRef={onEditCustomBuildingRef}
                  onSelectBuildingRef={onSelectRef}
                  recenterSignal={recenterSignal}
                />

                {/* Saved custom road labels */}
                {customRoads.map((cr) => {
                  if (cr.points.length < 2) return null;
                  const mid = cr.points[Math.floor(cr.points.length / 2)];
                  return (
                    <AdvancedMarker key={cr.id} position={{ lat: mid.lat, lng: mid.lon }}>
                      <span className="pointer-events-none rounded bg-[#151b23]/92 px-1.5 py-0.5 text-[9px] font-bold text-[#f1f5f9] border border-white/35 shadow whitespace-nowrap">
                        {cr.name}
                      </span>
                    </AdvancedMarker>
                  );
                })}

                {/* Saved custom building labels & badges */}
                {map.buildings.map((b) => {
                  if (draftBuilding?.editingId === b.id) return null;
                  const ov = overrides[b.id];
                  const [lat, lng] = localToLatLon(b.cx, b.cz, map.center);
                  const kind = ov?.kind ?? 'house';
                  const badge = KIND_BADGE[kind] ?? 'H';
                  const bg = KIND_COLOR[kind] ?? '#94a3b8';
                  const labelText = ov?.label || b.name;
                  return (
                    <AdvancedMarker key={b.id} position={{ lat, lng }}>
                      <div className="flex flex-col items-center pointer-events-none">
                        {labelText && (
                          <span className="mb-0.5 rounded bg-[#12161c]/92 px-1.5 py-0.5 text-[9px] font-bold text-white shadow whitespace-nowrap">
                            {labelText}
                          </span>
                        )}
                        <span
                          style={{ backgroundColor: bg }}
                          className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#12161c] text-[9px] font-extrabold text-[#12161c] shadow"
                        >
                          {badge}
                        </span>
                      </div>
                    </AdvancedMarker>
                  );
                })}

                {/* Draft road vertex pins */}
                {draftPoints.map((pt, idx) => (
                  <AdvancedMarker key={`draft_${idx}_${pt.lat}_${pt.lon}`} position={{ lat: pt.lat, lng: pt.lon }}>
                    <div className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#12161c] bg-[#f2b705] text-[9px] font-extrabold text-[#12161c] shadow pointer-events-none">
                      {idx + 1}
                    </div>
                  </AdvancedMarker>
                ))}

                {/* Draft building center pin */}
                {draftBuilding && (
                  <AdvancedMarker position={{ lat: draftBuilding.lat, lng: draftBuilding.lon }}>
                    <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#12161c] bg-[#f2b705] text-[10px] font-extrabold text-[#12161c] shadow pointer-events-none">
                      {KIND_BADGE[draftBuilding.kind] ?? 'B'}
                    </div>
                  </AdvancedMarker>
                )}

                {/* Player live heading arrow */}
                <AdvancedMarker position={{ lat: playerLat, lng: playerLng }} zIndex={1000}>
                  <div
                    style={{ transform: `rotate(${playerDeg}deg)` }}
                    className="flex h-7 w-7 items-center justify-center drop-shadow"
                  >
                    <svg viewBox="0 0 24 24" width="22" height="22">
                      <path
                        d="M12 2 L20 20 L12 16 L4 20 Z"
                        fill="#f4f6f8"
                        stroke="#12161c"
                        strokeWidth="2.2"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                </AdvancedMarker>
              </GoogleMap>
            </APIProvider>
          ) : (
            <div ref={mapElRef} className="h-full w-full z-0" />
          )}

          {/* Right Floating Builder Controls */}
          <div className="absolute right-2.5 top-2.5 z-[500] flex flex-col gap-1.5">
            <button
              type="button"
              onClick={handleCycleLayer}
              className="flex h-9 items-center gap-1.5 self-end rounded-xl border border-white/20 bg-[#151b23]/92 px-2.5 text-[11px] font-bold text-white shadow-lg active:scale-95"
            >
              <Layers className="h-3.5 w-3.5 text-[#fcd34d]" />
              {useGoogle ? GMAP_LABEL[gmapType] : basemap === 'satellite' ? 'Satelit' : 'OSM'}
            </button>
            <button
              type="button"
              onClick={handleRecenter}
              aria-label="Pusatkan ke Posisi Saya"
              className="flex h-9 w-9 self-end items-center justify-center rounded-xl border border-white/20 bg-[#151b23]/92 text-[#4ade80] shadow-lg active:scale-95"
            >
              <LocateFixed className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={loadingOsm}
              onClick={() => toggleMode('pick_center')}
              className={`flex h-9 items-center gap-1 self-end rounded-xl border px-2.5 text-[11px] font-bold shadow-lg active:scale-95 disabled:opacity-60 ${
                mode === 'pick_center'
                  ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                  : 'border-white/20 bg-[#151b23]/92 text-[#fcd34d]'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              {mode === 'pick_center' ? 'Batal' : 'Titik RT'}
            </button>
            <button
              type="button"
              onClick={() => toggleMode('draw_road')}
              className={`flex h-9 items-center gap-1 self-end rounded-xl border px-2.5 text-[11px] font-bold shadow-lg active:scale-95 ${
                mode === 'draw_road'
                  ? 'border-[#cbd5e1] bg-[#e2e8f0] text-[#0f172a]'
                  : 'border-white/20 bg-[#151b23]/92 text-[#e2e8f0]'
              }`}
            >
              <Route className="h-3.5 w-3.5" />
              {mode === 'draw_road' ? 'Batal' : '+ Gang'}
            </button>
            <button
              type="button"
              onClick={() => toggleMode('place_building')}
              className={`flex h-9 items-center gap-1 self-end rounded-xl border px-2.5 text-[11px] font-bold shadow-lg active:scale-95 ${
                mode === 'place_building'
                  ? 'border-[#4ade80] bg-[#4ade80] text-[#0c1a12]'
                  : 'border-white/20 bg-[#151b23]/92 text-[#86efac]'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              {mode === 'place_building' ? 'Batal' : '+ Bangunan'}
            </button>
          </div>
        </div>

        {/* Bottom Contextual Builder Panel */}
        <div className="space-y-2 border-t border-white/10 p-3 text-xs">
          {mode === 'draw_road' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-[#e2e8f0]">
                  Ketuk garis gang di peta ({draftPoints.length} titik)
                </p>
                <div className="flex items-center gap-1">
                  {WIDTH_PRESETS.map((wp) => (
                    <button
                      key={wp.label}
                      type="button"
                      onClick={() => setDraftRoadWidth(wp.width)}
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                        Math.abs(draftRoadWidth - wp.width) < 0.2
                          ? 'bg-[#e2e8f0] text-[#0f172a]'
                          : 'bg-white/10 text-white/75'
                      }`}
                    >
                      {wp.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draftRoadName}
                  onChange={(e) => setDraftRoadName(e.target.value)}
                  maxLength={40}
                  placeholder="Nama gang (mis. Gang 18, Gang Masjid)"
                  className="h-9 min-w-0 flex-1 rounded-xl border border-white/20 bg-[#0f141a] px-2.5 text-xs text-white placeholder:text-white/40 focus:border-[#cbd5e1] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={draftPoints.length === 0 || saving}
                  onClick={() => setDraftPoints((p) => p.slice(0, -1))}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/85 disabled:opacity-40"
                  aria-label="Hapus titik terakhir"
                >
                  <Undo2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={saving || draftPoints.length < 2 || !draftRoadName.trim()}
                  onClick={handleSaveDraftRoad}
                  className="h-9 shrink-0 rounded-xl bg-[#f2b705] px-3 text-[11px] font-extrabold text-[#12161c] disabled:opacity-40"
                >
                  {saving ? '...' : 'Simpan'}
                </button>
              </div>
              {formError && <p className="text-[11px] font-semibold text-[#fca5a5]">{formError}</p>}
              <p className="text-[10px] text-[#6ee7b7]">
                Upah gambar gang baru: +{formatRupiah(ROAD_BUILD_REWARD)}
              </p>
            </div>
          ) : mode === 'place_building' ? (
            <div className="space-y-2">
              {!draftBuilding ? (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-1">
                    {KIND_OPTIONS.map((opt) => {
                      const active = lastKind === opt.id;
                      const rw = BUILDING_REWARDS[opt.id]?.reward ?? 0;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setLastKind(opt.id)}
                          className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors whitespace-nowrap ${
                            active
                              ? 'border-[#4ade80] bg-[#4ade80] text-[#0c1a12]'
                              : 'border-white/15 bg-white/5 text-white/80'
                          }`}
                        >
                          {opt.label} (+{formatRupiah(rw)})
                        </button>
                      );
                    })}
                  </div>
                  <p className="rounded-xl border border-[#4ade80]/40 bg-[#4ade80]/10 px-2.5 py-2 text-[11px] font-semibold text-[#dcfce7]">
                    Ketuk posisi di peta untuk menaruh{' '}
                    <span className="text-white">
                      {BUILDING_REWARDS[lastKind]?.label ?? 'Bangunan'}
                    </span>{' '}
                    · Upah +{formatRupiah(BUILDING_REWARDS[lastKind]?.reward ?? 0)}
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-1">
                    {KIND_OPTIONS.map((opt) => {
                      const active = draftBuilding.kind === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setDraftBuilding((prev) => {
                              if (!prev) return null;
                              const nextSize =
                                opt.id === 'gapura'
                                  ? { width: 7.5, depth: 1.8 }
                                  : opt.id === 'billboard'
                                    ? { width: 8.5, depth: 0.9 }
                                    : opt.id === 'minimarket'
                                      ? { width: 10.5, depth: 8 }
                                      : prev.kind === 'gapura' || prev.kind === 'billboard'
                                        ? { width: 8.5, depth: 7 }
                                        : {};
                              return {
                                ...prev,
                                kind: opt.id,
                                height: opt.defaultH,
                                label:
                                  !prev.label.trim() && opt.id === 'minimarket'
                                    ? 'Indomaret'
                                    : prev.label,
                                ...nextSize,
                              };
                            })
                          }
                          className={`rounded-lg border px-1.5 py-1 text-[10px] font-bold transition-colors truncate ${
                            active
                              ? 'border-[#4ade80] bg-[#4ade80] text-[#0c1a12]'
                              : 'border-white/15 bg-white/5 text-white/80'
                          }`}
                        >
                          {opt.label} · +{formatRupiah(BUILDING_REWARDS[opt.id]?.reward ?? 0)}
                        </button>
                      );
                    })}
                  </div>

                  {draftBuilding.kind === 'billboard' && (
                    <div className="flex items-center gap-2 rounded-xl border border-[#f59e0b]/40 bg-[#f59e0b]/10 p-2">
                      {draftBuilding.imageUrl ? (
                        <img
                          src={draftBuilding.imageUrl}
                          alt="Preview billboard"
                          className="h-10 w-20 shrink-0 rounded-lg border border-white/20 object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-20 shrink-0 items-center justify-center rounded-lg border border-dashed border-[#f59e0b]/60 text-[10px] text-[#fcd34d]">
                          Belum ada
                        </div>
                      )}
                      <label className="flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#f59e0b] px-2.5 text-[11px] font-extrabold text-[#12161c] active:scale-[0.98]">
                        <ImagePlus className="h-3.5 w-3.5" />
                        <span>{draftBuilding.imageUrl ? 'Ganti Gambar' : 'Upload Gambar'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            setSaving(true);
                            setFormError(null);
                            try {
                              const dataUrl = await compressBillboardFile(file);
                              const res = await uploadBillboardImage(dataUrl);
                              if (!res.ok) {
                                setFormError(res.error);
                                return;
                              }
                              setDraftBuilding((prev) =>
                                prev ? { ...prev, imageUrl: res.imageUrl } : null
                              );
                            } catch (err) {
                              setFormError(
                                err instanceof Error ? err.message : 'Gagal memproses gambar.'
                              );
                            } finally {
                              setSaving(false);
                            }
                          }}
                        />
                      </label>
                      {draftBuilding.imageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftBuilding((prev) =>
                              prev ? { ...prev, imageUrl: undefined } : null
                            )
                          }
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/5 text-white/75"
                          aria-label="Hapus gambar billboard"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1">
                      {SIZE_PRESETS.map((sp) => {
                        const isGapura = draftBuilding.kind === 'gapura';
                        const isBillboard = draftBuilding.kind === 'billboard';
                        const isMini = draftBuilding.kind === 'minimarket';
                        const targetW = isGapura
                          ? sp.id === 'sm'
                            ? 6
                            : sp.id === 'md'
                              ? 7.5
                              : 10
                          : isBillboard
                            ? sp.id === 'sm'
                              ? 6
                              : sp.id === 'md'
                                ? 8.5
                                : 11.5
                            : isMini
                              ? sp.id === 'sm'
                                ? 8.5
                                : sp.id === 'md'
                                  ? 10.5
                                  : 13.5
                              : sp.w;
                        const targetD = isGapura
                          ? 1.8
                          : isBillboard
                            ? 0.9
                            : isMini
                              ? sp.id === 'sm'
                                ? 6.5
                                : sp.id === 'md'
                                  ? 8
                                  : 9.5
                              : sp.d;
                        const active = Math.abs(draftBuilding.width - targetW) < 0.6;
                        return (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() =>
                              setDraftBuilding((prev) =>
                                prev ? { ...prev, width: targetW, depth: targetD } : null
                              )
                            }
                            className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                              active ? 'bg-white text-[#12161c]' : 'bg-white/10 text-white/80'
                            }`}
                          >
                            {sp.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setDraftBuilding((prev) =>
                            prev ? { ...prev, rotDeg: (prev.rotDeg + 345) % 360 } : null
                          )
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white"
                        aria-label="Putar kiri"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-8 text-center font-mono text-[10px] text-white/75">
                        {draftBuilding.rotDeg}°
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftBuilding((prev) =>
                            prev ? { ...prev, rotDeg: (prev.rotDeg + 15) % 360 } : null
                          )
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white"
                        aria-label="Putar kanan"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={draftBuilding.label}
                      onChange={(e) =>
                        setDraftBuilding((prev) =>
                          prev ? { ...prev, label: e.target.value } : null
                        )
                      }
                      maxLength={48}
                      placeholder={
                        draftBuilding.kind === 'minimarket'
                          ? 'Nama toko (default: Indomaret)'
                          : draftBuilding.kind === 'billboard'
                            ? 'Judul billboard (opsional)'
                            : 'Label (mis. Rumah Pak Budi, Warung Madura)'
                      }
                      className="h-9 min-w-0 flex-1 rounded-xl border border-white/20 bg-[#0f141a] px-2.5 text-xs text-white placeholder:text-white/40 focus:border-[#4ade80] focus:outline-none"
                    />
                    {draftBuilding.editingId && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleDeleteEditingBuilding}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#f87171]/40 bg-[#f87171]/15 text-[#fca5a5]"
                        aria-label="Hapus bangunan"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveDraftBuilding}
                      className="h-9 shrink-0 rounded-xl bg-[#4ade80] px-3 text-[11px] font-extrabold text-[#0c1a12] disabled:opacity-40"
                    >
                      {saving ? '...' : draftBuilding.editingId ? 'Ubah' : 'Simpan'}
                    </button>
                  </div>
                </>
              )}
              {formError && <p className="text-[11px] font-semibold text-[#fca5a5]">{formError}</p>}
            </div>
          ) : (
            <>
              <p className="rounded-xl border border-[#f2b705]/40 bg-[#f2b705]/10 px-2.5 py-1.5 text-[11px] font-semibold text-white leading-snug">
                {mode === 'pick_center'
                  ? 'Ketuk titik RT/gang di peta untuk memindahkan pusat lahan kosong.'
                  : !hasAnyItem
                    ? 'Lahan masih kosong! Tekan + Gang untuk gambar jalan atau + Bangunan untuk taruh rumah/warung.'
                    : 'Ketuk + Gang / + Bangunan untuk lanjut membangun. Ketuk bangunan di peta untuk edit/hapus.'}
              </p>

              {hasAnyItem && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {customRoads.map((cr) => (
                    <span
                      key={cr.id}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/25 bg-[#1e293b] px-2 py-0.5 text-[10px] font-semibold text-white"
                    >
                      {cr.name}
                      <button
                        type="button"
                        onClick={() => void onDeleteCustomRoad(cr.id)}
                        className="text-white/55 hover:text-[#fca5a5]"
                        aria-label={`Hapus ${cr.name}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  {customBuildings.map((cb) => (
                    <button
                      key={cb.id}
                      type="button"
                      onClick={() => openEditBuilding(cb)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#4ade80]/35 bg-[#10291b] px-2 py-0.5 text-[10px] font-semibold text-[#dcfce7]"
                    >
                      <span
                        style={{ backgroundColor: KIND_COLOR[cb.kind] ?? '#94a3b8' }}
                        className="inline-block h-2 w-2 rounded-full"
                      />
                      {cb.label || (KIND_OPTIONS.find((k) => k.id === cb.kind)?.label ?? 'Rumah')}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 text-[11px] text-white/65">
                <span className="truncate">
                  {objectiveText}
                  {distanceMeters !== null ? ` · ${distanceMeters} m` : ''}
                </span>
                {hasAnyItem &&
                  (confirmReset ? (
                    <span className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleConfirmReset}
                        className="rounded-lg bg-[#ef4444] px-2 py-0.5 text-[10px] font-bold text-white"
                      >
                        Ya, kosongkan
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white"
                      >
                        Batal
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="shrink-0 text-[10px] font-semibold text-[#fca5a5] underline-offset-2 hover:underline"
                    >
                      Kosongkan
                    </button>
                  ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

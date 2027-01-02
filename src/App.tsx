/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Smartphone,
  ZoomIn,
  ZoomOut,
  Eye,
  EyeOff,
  Award,
  Building2,
  Users,
  MapPin,
  Megaphone,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  X,
  Radio,
  Flashlight,
  FlashlightOff,
  Aperture,
  Keyboard,
  LogOut,
  Move,
  RotateCcw,
  RotateCw,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  SlidersHorizontal,
  LayoutGrid,
  Mountain,
  Activity,
  Minus,
  Plus,
  Map as MapIcon,
  Pencil,
  FileDown,
  Clapperboard,
  Compass,
  MessageCircle,
} from 'lucide-react';
import { HorizonDebugOverlay } from './components/HorizonDebugOverlay';
import { PerfDebugOverlay } from './components/PerfDebugOverlay';
import { FilmingStudioBar } from './components/FilmingStudioModal';
import {
  FEATURE_TOUR_STORAGE_KEY,
  FeatureTourOverlay,
} from './components/FeatureTourOverlay';
import {
  FirstTimeHintBar,
  type HintFeatureKey,
  loadHintsDismissed,
  loadTriedFeatures,
  saveHintsDismissed,
  saveTriedFeatures,
  type TriedFeaturesMap,
} from './components/FirstTimeHintBar';
import {
  SpeechBubbleOverlay,
  type ActiveSpeechBubble,
} from './components/SpeechBubbleOverlay';
import { PrivateChatBar } from './components/PrivateChatBar';
import { HardRefreshGuide, LOADING_TEXT, LoadingOverlay } from './components/LoadingOverlay';
import type { PerfDebugStats } from './game/KampungEngine';
import {
  HORIZON_CREDIT,
  HorizonDebugFrame,
  MALANG_DEBUG_COORDS,
} from './game/horizonTerrain';
import {
  ActiveMission,
  AdSlot,
  AdminStatus,
  AnyNpcId,
  BalaiGameInvite,
  BalaiGameKind,
  BuildingKind,
  BuildingOverride,
  BuildingProposal,
  BuildStartChoice,
  CharacterAppearance,
  ChatMessage,
  CitizenFlags,
  CustomBuilding,
  CustomRoad,
  CustomRoadKind,
  DamageableFacilityId,
  DaySummaryData,
  DialogueChoice,
  DialogueSession,
  FacilityDamage,
  FacilityKey,
  FacilityLevels,
  GRAPHICS_QUALITY_OPTIONS,
  GraphicsQuality,
  InteractionPrompt,
  AnnouncementPriority,
  LandmarkAnchor,
  MapBuilding,
  MapDataset,
  MayorAnnouncement,
  MetricDelta,
  PJU_POWER_PRESETS,
  MiniGameState,
  PeerPlayer,
  PhoneMessage,
  PhoneReplyOption,
  PrayerName,
  PrayerSchedule,
  RoleId,
  RoomDeleteRequest,
  RoomListItem,
  RoomLocalAnnouncement,
  SavedProgress,
  TerritoryPoint,
  ToastNotice,
  WeatherInfo,
  canDemolishCustomBuilding,
  formatClock,
  formatRupiah,
  getGuyubTitle,
  getJulidTierLabel,
  getPhaseFromMinutes,
} from './game/types';
import {
  getDefaultAppearanceForRole,
  getRoomDisplayName,
  loadSavedAppearance,
  sanitizeAppearance,
  saveAppearance,
} from './game/appearance';
import {
  getDefaultGraphicsQuality,
  GRAPHICS_QUALITY_STORAGE_KEY,
} from './game/deviceProfile';
import { registerCustomCatalogModels } from './game/modelCatalog';
import {
  AuthConfig,
  AuthUser,
  fetchAuthConfig,
  fetchCloudSessionStatus,
  loginWithGoogleCredential,
  logoutCloudSession,
  saveCloudProfile,
} from './game/auth';
import {
  FALLBACK_PRAYER_SCHEDULE,
  FALLBACK_WEATHER,
  OPEN_METEO_REFRESH_MS,
  PRAYER_ORDER,
  coordCacheSuffix,
  fetchDinoyoPrayerSchedule,
  fetchDinoyoWeather,
  getDinoyoNow,
  getMatchingAdzan,
  getNextAdzan,
  getTimeZoneLabel,
  getTrafficScheduleInfo,
  inferTimeZoneFromCoords,
} from './game/dinoyoEnv';
import {
  applyOverridesToAnchors,
  claimAdminPassword,
  createCustomBuilding,
  createCustomRoad,
  createEmptyMapDataset,
  createNewRoom,
  deleteCustomBuilding,
  deleteCustomRoad,
  updateCustomRoad,
  deleteRoomAdmin,
  deriveOverridesFromCustomBuildings,
  fetchAdminStatus,
  fetchAnnouncements,
  createAnnouncementAdmin,
  deleteAnnouncementAdmin,
  CustomModelSpec,
  fetchBuildingProposals,
  fetchCustomBuildings,
  fetchCustomModels,
  fetchCustomRoads,
  fetchFacilityLevels,
  fetchRoomDeleteRequests,
  fetchRooms,
  reviewRoomDeleteRequest,
  submitRoomDeleteRequest,
  loadBuildingOverrides,
  loadLocalCustomBuildings,
  loadLocalCustomRoads,
  loadLocalFacilityLevels,
  loadLocalOverrides,
  loadRealRoadsBase,
  loginAdmin,
  logoutAdmin,
  mergeCustomBuildingsIntoMap,
  mergeCustomRoadsIntoMap,
  resetBuildingOverrideAdmin,
  resetCustomWorld,
  reviewBuildingProposal,
  saveBuildingOverrideDirect,
  saveFacilityLevels,
  saveLocalCustomBuildings,
  saveLocalCustomRoads,
  saveLocalFacilityLevels,
  submitBuildingProposal,
  updateCustomBuilding,
  updateRoomBoundary,
  updateRoomCenter,
  postRoomAnnouncement,
  claimFounderCommission,
  fetchRoadWidths,
  saveRoadWidthOverride,
  setApiAuthToken,
} from './game/dinoyoMap';

const GUEST_BUILD_LOCK_MSG =
  'Mode Tamu hanya bisa berkeliling & mengobrol. Silakan masuk dengan akun Google dari menu awal untuk membangun atau menghancurkan bangunan.';
import { FOUNDER_STARTER_BONUS_RP } from './game/territory';
import {
  BUILDING_REWARDS,
  DEFAULT_FACILITY_LEVELS,
  FACILITY_UPGRADES,
  ROAD_BUILD_REWARD,
  ROAD_KIND_META,
  calculateMonthlyRtDues,
  computeThreatReadiness,
  computeWorldFacilities,
  createDailyMissions,
  getActiveMissionHint,
  getBuildCommissionWa,
  getBuildOrders,
  getDayInMonth,
  getMonthFromDay,
  getPakRtGuidanceWa,
  getPhaseLabel,
  getRoleWaMessage,
  ROLES_BY_ID,
} from './game/roles';
import {
  buildDialogueForNpc,
  createAfternoonGossipWa,
  createInitialGroupWa,
  createNightRondaWa,
} from './game/dialogues';
import {
  CUSTOM_GLB_PRESET_ID,
  getCachedCustomGlbById,
  getCustomGlbStartingWallet,
  resolvePlayerPersonaKind,
} from './game/customCharacterStore';
import type { KampungEngine, ThreatEventPayload, TrafficEventPayload } from './game/KampungEngine';
import { audio } from './game/audio';
import {
  MultiplayerClient,
  MultiplayerServerEvent,
  getOrCreatePlayerId,
  loadSavedRoomCode,
  sanitizeRoomCode,
  saveRoomCode,
} from './game/multiplayer';
import { RadarMiniMap } from './components/RadarMiniMap';
import { TouchControls } from './components/TouchControls';
import { TitleScreen } from './components/TitleScreen';
import { BalaiRtModal } from './components/BalaiRtModal';
import { KarambolGame } from './components/KarambolGame';
import { CaturGame } from './components/CaturGame';
import { ModalErrorBoundary } from './components/ModalErrorBoundary';
import { PROMO_WHATSAPP_URL, fetchAdSlots, updateAdSlot } from './game/ads';
import { AdTransformBar, TransformingAdState } from './components/AdTransformBar';

const PhoneDrawer = lazy(() =>
  import('./components/PhoneDrawer').then((m) => ({ default: m.PhoneDrawer }))
);
const DialoguePanel = lazy(() =>
  import('./components/DialoguePanel').then((m) => ({ default: m.DialoguePanel }))
);
const MiniGameBar = lazy(() =>
  import('./components/MiniGameBar').then((m) => ({ default: m.MiniGameBar }))
);
const DaySummaryModal = lazy(() =>
  import('./components/DaySummaryModal').then((m) => ({ default: m.DaySummaryModal }))
);
const FullMapModal = lazy(() =>
  import('./components/FullMapModal').then((m) => ({ default: m.FullMapModal }))
);
const AdminBuildingModal = lazy(() =>
  import('./components/AdminBuildingModal').then((m) => ({ default: m.AdminBuildingModal }))
);
const AdminReviewModal = lazy(() =>
  import('./components/AdminReviewModal').then((m) => ({ default: m.AdminReviewModal }))
);
const CreateLocationModal = lazy(() =>
  import('./components/CreateLocationModal').then((m) => ({ default: m.CreateLocationModal }))
);
const DeleteLocationRequestModal = lazy(() =>
  import('./components/DeleteLocationRequestModal').then((m) => ({
    default: m.DeleteLocationRequestModal,
  }))
);
const MayorAnnouncementModal = lazy(() =>
  import('./components/MayorAnnouncementModal').then((m) => ({
    default: m.MayorAnnouncementModal,
  }))
);
const DemolishRequestModal = lazy(() =>
  import('./components/DemolishRequestModal').then((m) => ({ default: m.DemolishRequestModal }))
);
const MediaPlayerWidget = lazy(() =>
  import('./components/MediaPlayerWidget').then((m) => ({ default: m.MediaPlayerWidget }))
);
const AdminAdsModal = lazy(() =>
  import('./components/AdminAdsModal').then((m) => ({ default: m.AdminAdsModal }))
);
const AdInfoPopup = lazy(() =>
  import('./components/AdminAdsModal').then((m) => ({ default: m.AdInfoPopup }))
);

const SAVE_KEY = 'warga_dinoyo_save_v1';
const CENTER_STORAGE_KEY = 'warga_dinoyo_center_v2';
const DAMAGE_STORAGE_KEY = 'warga_dinoyo_damage_v1';
const SEEN_ANN_STORAGE_KEY = 'oyi_seen_announcement_id_v1';
const ROAD_WIDTH_OVERRIDES_PREFIX = 'dinoyo_road_widths_v1_';

function loadLocalRoadWidths(room: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(`${ROAD_WIDTH_OVERRIDES_PREFIX}${sanitizeRoomCode(room)}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0.8 && n <= 14) {
        clean[k] = Math.round(n * 10) / 10;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveLocalRoadWidths(room: string, widths: Record<string, number>) {
  try {
    const key = `${ROAD_WIDTH_OVERRIDES_PREFIX}${sanitizeRoomCode(room)}`;
    if (Object.keys(widths).length === 0) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(widths));
    }
  } catch {
    // ignore storage quota errors
  }
}

function applyRoadWidthOverrides(base: MapDataset, widths: Record<string, number>): MapDataset {
  const keys = Object.keys(widths);
  if (keys.length === 0) return base;
  let changed = false;
  const roads = base.roads.map((r) => {
    const ov = widths[r.id];
    if (ov === undefined || !Number.isFinite(ov)) return r;
    changed = true;
    return { ...r, width: ov };
  });
  return changed ? { ...base, roads } : base;
}

const ROAD_KIND_LABEL_ID: Record<string, string> = {
  jalan_raya: 'Jalan Raya',
  gang_sedang: 'Gang Sedang',
  gang_kecil: 'Gang Kecil',
  trotoar: 'Trotoar',
  sungai: 'Sungai',
  saluran_air: 'Saluran Air',
  custom_gang: 'Gang',
  residential: 'Jalan Gang',
  service: 'Gang Kecil',
  living_street: 'Gang',
  footway: 'Jalur Pejalan',
  path: 'Gang Kecil',
  pedestrian: 'Jalur Pejalan',
  alley: 'Gang',
};

function loadSavedDamages(): FacilityDamage[] {
  try {
    const raw = localStorage.getItem(DAMAGE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

function loadSavedCenter(): { lat: number; lon: number } | undefined {
  try {
    const raw = localStorage.getItem(CENTER_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { lat?: number; lon?: number };
    if (
      typeof parsed.lat === 'number' &&
      typeof parsed.lon === 'number' &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lon) &&
      Math.abs(parsed.lat) <= 90 &&
      Math.abs(parsed.lon) <= 180
    ) {
      return { lat: parsed.lat, lon: parsed.lon };
    }
  } catch {
    // ignore
  }
  return undefined;
}

function loadSave(): SavedProgress | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedProgress;
    if (parsed && typeof parsed.day === 'number' && parsed.role in ROLES_BY_ID) {
      if (parsed.role === 'pak_rt') {
        return { ...parsed, role: 'bapak' };
      }
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeSave(data: SavedProgress) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

const AUTH_TOKEN_STORAGE_KEY = 'warga_dinoyo_auth_token_v1';
const ADMIN_TOKEN_STORAGE_KEY = 'warga_dinoyo_admin_token_v1';

function readStoredToken(key: string): string | null {
  try {
    const raw = localStorage.getItem(key)?.trim();
    return raw ? raw : null;
  } catch {
    return null;
  }
}

function writeStoredToken(key: string, token: string | null) {
  try {
    if (token) {
      localStorage.setItem(key, token);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function initialFlags(): CitizenFlags {
  return {
    gotDone: false,
    roleWaTriggered: false,
    roleWaAccepted: false,
    hasKeyItem: false,
    roleTaskDone: false,
    rondaDone: false,
    talkedTo: {},
    eveningWarningSent: false,
    morningWaSent: false,
    afternoonGossipSent: false,
    nightWaSent: false,
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<KampungEngine | null>(null);
  const [engineWanted, setEngineWanted] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [engineLoadError, setEngineLoadError] = useState<string | null>(null);
  const [loadingSlow, setLoadingSlow] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const pendingReloadPosRef = useRef<{ x: number; z: number; yaw: number } | null>(null);
  const screenRef = useRef<'title' | 'playing' | 'summary'>('title');
  const playerNameRef = useRef<string>('');
  const roleRef = useRef<RoleId>('bapak');
  const appearanceRef = useRef<CharacterAppearance>(loadSavedAppearance('bapak'));
  const [charPreviewMode, setCharPreviewMode] = useState(false);
  const [avatarLoadState, setAvatarLoadState] = useState<{
    status: 'idle' | 'loading' | 'ready' | 'error';
    presetId: string | null;
  }>({ status: 'idle', presetId: null });
  const [mediaMounted, setMediaMounted] = useState(false);
  const facilityLevelsRef = useRef<FacilityLevels>({ ...DEFAULT_FACILITY_LEVELS });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDistRef = useRef<number | null>(null);
  const tapStartRef = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);

  const [saved, setSaved] = useState<SavedProgress | null>(() => loadSave());
  const [authConfig, setAuthConfig] = useState<AuthConfig>({ configured: false, clientId: null });
  const [authConfigLoading, setAuthConfigLoading] = useState(true);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(() => readStoredToken(AUTH_TOKEN_STORAGE_KEY));
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const authTokenRef = useRef<string | null>(authToken);
  const cloudSyncTimerRef = useRef<number | null>(null);
  const [roomCode, setRoomCode] = useState<string>('');
  const [rooms, setRooms] = useState<RoomListItem[]>([]);
  const activeRoomDisplayName = useMemo(() => {
    if (!roomCode) return '';
    const match = rooms.find((r) => r.code === roomCode);
    return getRoomDisplayName(roomCode, match?.displayName);
  }, [roomCode, rooms]);
  const activeRoomDisplayNameRef = useRef<string>('');
  useEffect(() => {
    activeRoomDisplayNameRef.current = activeRoomDisplayName;
  }, [activeRoomDisplayName]);
  const [roomBoundary, setRoomBoundary] = useState<TerritoryPoint[] | undefined>(undefined);
  const roomBoundaryRef = useRef<TerritoryPoint[] | undefined>(undefined);
  useEffect(() => {
    roomBoundaryRef.current = roomBoundary;
  }, [roomBoundary]);
  const [roomFounder, setRoomFounder] = useState<{ name?: string; id?: string }>({});
  const roomFounderRef = useRef<{ name?: string; id?: string }>({});
  useEffect(() => {
    roomFounderRef.current = roomFounder;
  }, [roomFounder]);
  const [roomLocalAnnouncement, setRoomLocalAnnouncement] = useState<
    RoomLocalAnnouncement | undefined
  >(undefined);
  const adminTokenRef = useRef<string | null>(null);
  const pendingFounderBonusRef = useRef<number>(0);
  const [roomDeleteRequests, setRoomDeleteRequests] = useState<RoomDeleteRequest[]>([]);
  const [announcements, setAnnouncements] = useState<MayorAnnouncement[]>([]);
  const [customModels, setCustomModels] = useState<CustomModelSpec[]>([]);
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [highlightAnnouncementId, setHighlightAnnouncementId] = useState<string | null>(null);
  const [createLocationOpen, setCreateLocationOpen] = useState(false);
  const [deleteTargetRoom, setDeleteTargetRoom] = useState<RoomListItem | null>(null);
  const [peers, setPeers] = useState<PeerPlayer[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [mpConnected, setMpConnected] = useState(false);
  const mpRef = useRef<MultiplayerClient | null>(null);
  const clientIdRef = useRef<string>(getOrCreatePlayerId());
  const roomCodeRef = useRef<string>(roomCode);
  const rawMapDataRef = useRef<MapDataset>(createEmptyMapDataset(loadSavedCenter()));
  const customRoadsRef = useRef<CustomRoad[]>([]);
  const customBuildingsRef = useRef<CustomBuilding[]>([]);
  const overridesRef = useRef<Record<string, BuildingOverride>>({});

  const [overrides, setOverrides] = useState<Record<string, BuildingOverride>>(() =>
    loadLocalOverrides()
  );
  const [customRoads, setCustomRoads] = useState<CustomRoad[]>([]);
  const [customBuildings, setCustomBuildings] = useState<CustomBuilding[]>([]);
  const [localRoadWidths, setLocalRoadWidths] = useState<Record<string, number>>(() =>
    loadLocalRoadWidths(roomCode)
  );
  const localRoadWidthsRef = useRef<Record<string, number>>(localRoadWidths);
  const [facilityLevels, setFacilityLevels] = useState<FacilityLevels>({
    ...DEFAULT_FACILITY_LEVELS,
  });
  const [rawMapData, setRawMapData] = useState<MapDataset>(() =>
    createEmptyMapDataset(loadSavedCenter())
  );
  const effectiveOverrides = useMemo(
    () => ({ ...overrides, ...deriveOverridesFromCustomBuildings(customBuildings) }),
    [overrides, customBuildings]
  );
  const mapData = useMemo(() => {
    const merged = mergeCustomBuildingsIntoMap(
      mergeCustomRoadsIntoMap(applyRoadWidthOverrides(rawMapData, localRoadWidths), customRoads),
      customBuildings
    );
    return {
      ...merged,
      buildings: merged.buildings.filter((b) => !effectiveOverrides[b.id]?.demolished),
    };
  }, [rawMapData, customRoads, customBuildings, effectiveOverrides, localRoadWidths]);
  const worldFacilities = useMemo(
    () => computeWorldFacilities(customRoads, customBuildings),
    [customRoads, customBuildings]
  );
  const threatReadiness = useMemo(
    () => computeThreatReadiness(mapData.roads, mapData.buildings, effectiveOverrides),
    [mapData.roads, mapData.buildings, effectiveOverrides]
  );
  const [contextLost, setContextLost] = useState(false);

  const [screen, setScreen] = useState<'title' | 'playing' | 'summary'>('title');
  const [role, setRole] = useState<RoleId>('bapak');
  const [appearance, setAppearance] = useState<CharacterAppearance>(() => {
    const s = loadSave();
    if (s?.appearance) return s.appearance;
    return loadSavedAppearance(s?.role ?? 'bapak');
  });
  const [playerName, setPlayerName] = useState<string>(() => loadSave()?.playerName ?? '');
  const [day, setDay] = useState(1);
  const [minutes, setMinutes] = useState(() => getDinoyoNow().minutes);
  const [weather, setWeather] = useState<WeatherInfo>(FALLBACK_WEATHER);
  const [horizonDebug, setHorizonDebug] = useState<boolean>(() => {
    try {
      return localStorage.getItem('oyi_horizon_debug_v1') === '1';
    } catch {
      return false;
    }
  });
  const [debugOverrideCoords, setDebugOverrideCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [horizonDebugFrame, setHorizonDebugFrame] = useState<HorizonDebugFrame | null>(null);
  const [perfDebug, setPerfDebug] = useState<boolean>(() => {
    try {
      return localStorage.getItem('oyi_perf_debug_v1') === '1';
    } catch {
      return false;
    }
  });
  const [perfStats, setPerfStats] = useState<PerfDebugStats | null>(null);

  const selectedRoomCenter = useMemo(
    () => rooms.find((r) => r.code === roomCode)?.center,
    [rooms, roomCode]
  );
  const regionCenter = selectedRoomCenter ?? rawMapData.center;
  const regionLat = debugOverrideCoords?.lat ?? regionCenter.lat;
  const regionLon = debugOverrideCoords?.lon ?? regionCenter.lon;
  const regionKeyLat = Number(regionLat.toFixed(2));
  const regionKeyLon = Number(regionLon.toFixed(2));
  const activeCoordKey = coordCacheSuffix({ lat: regionKeyLat, lon: regionKeyLon });
  const weatherMatchesRegion = weather.coordKey === activeCoordKey;
  const activeTimeZone =
    weatherMatchesRegion && weather.timezone
      ? weather.timezone
      : inferTimeZoneFromCoords(regionLat, regionLon);
  const activeTzLabel =
    weatherMatchesRegion && weather.tzLabel
      ? weather.tzLabel
      : getTimeZoneLabel(activeTimeZone);
  const activeTimeZoneRef = useRef(activeTimeZone);
  useEffect(() => {
    activeTimeZoneRef.current = activeTimeZone;
  }, [activeTimeZone]);
  const [floodStatus, setFloodStatus] = useState<{
    raining: boolean;
    flooded: boolean;
    hasRiver: boolean;
    totalDrains: number;
    connectedDrains: number;
  }>({ raining: false, flooded: false, hasRiver: false, totalDrains: 0, connectedDrains: 0 });
  const [prayerSchedule, setPrayerSchedule] = useState<PrayerSchedule>(FALLBACK_PRAYER_SCHEDULE);
  const [adzanBanner, setAdzanBanner] = useState<{ name: PrayerName; timeStr: string } | null>(null);
  const [damagedFacilities, setDamagedFacilities] = useState<FacilityDamage[]>(() => loadSavedDamages());
  const [threatNeglectStreak, setThreatNeglectStreak] = useState(0);
  const [stolenProps, setStolenProps] = useState<
    Array<'paket_cod' | 'jemuran' | 'motor_1' | 'motor_2'>
  >([]);
  const [warungClosedUntil, setWarungClosedUntil] = useState<number | null>(null);
  const [showSecurityInfo, setShowSecurityInfo] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [guyub, setGuyub] = useState(55);
  const [ghibah, setGhibah] = useState(15);
  const [dompet, setDompet] = useState(ROLES_BY_ID.bapak.startWallet);
  const [kasRT01, setKasRT01] = useState(85000);
  const [stamina, setStamina] = useState(100);
  const [muted, setMuted] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [desktopInfoOpen, setDesktopInfoOpen] = useState(false);
  const [mediaPlayingLabel, setMediaPlayingLabel] = useState<string | null>(null);
  const [headlampMode, setHeadlampMode] = useState<'auto' | 'on' | 'off'>('auto');
  const [dofEnabled, setDofEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('oyi_dof_enabled_v1') === '1';
    } catch {
      return false;
    }
  });
  const [hideBuildingLabels, setHideBuildingLabels] = useState<boolean>(() => {
    try {
      return localStorage.getItem('oyi_hide_building_labels_v1') === '1';
    } catch {
      return false;
    }
  });
  const [hideCharacterLabels, setHideCharacterLabels] = useState<boolean>(() => {
    try {
      return localStorage.getItem('oyi_hide_char_labels_v1') === '1';
    } catch {
      return false;
    }
  });
  const initialGraphicsChoice = useMemo(() => getDefaultGraphicsQuality(), []);
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(
    () => initialGraphicsChoice.quality
  );
  const autoLowRamNotifiedRef = useRef(false);
  const [hudMenuOpen, setHudMenuOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourSeen, setTourSeen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(FEATURE_TOUR_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [triedFeatures, setTriedFeatures] = useState<TriedFeaturesMap>(() => loadTriedFeatures());
  const [hintsDismissed, setHintsDismissed] = useState<boolean>(() => loadHintsDismissed());
  const tourAutoCheckedRef = useRef(false);
  const [filmingOpen, setFilmingOpen] = useState(false);
  const [filmingHudHidden, setFilmingHudHidden] = useState(false);
  const [filmingCleanLabels, setFilmingCleanLabels] = useState(false);
  const [whisperBubbles, setWhisperBubbles] = useState<ActiveSpeechBubble[]>([]);
  const [privateChatPeer, setPrivateChatPeer] = useState<{ id: string; name: string } | null>(null);
  const [lastPrivateLine, setLastPrivateLine] = useState<{
    senderName: string;
    text: string;
    isSelf: boolean;
  } | null>(null);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [fpsDisplay, setFpsDisplay] = useState<number | null>(null);
  const [adSlots, setAdSlots] = useState<AdSlot[]>([]);
  const [adsModalOpen, setAdsModalOpen] = useState(false);
  const [editingAdSlot, setEditingAdSlot] = useState<AdSlot | null>(null);
  const [editingAdIsDraft, setEditingAdIsDraft] = useState(false);
  const [activeAdInfo, setActiveAdInfo] = useState<AdSlot | null>(null);
  const [transformingAd, setTransformingAd] = useState<TransformingAdState | null>(null);
  const transformingAdRef = useRef<TransformingAdState | null>(null);
  transformingAdRef.current = transformingAd;
  const adDragOffsetRef = useRef<{ dx: number; dz: number } | null>(null);

  const [gotCleaned, setGotCleaned] = useState<boolean[]>([false, false, false]);
  const [rondaVisited, setRondaVisited] = useState<boolean[]>([false, false]);
  const [jemuranDone, setJemuranDone] = useState(false);
  const [paketTaken, setPaketTaken] = useState(false);
  const [lampuDone, setLampuDone] = useState(false);
  const [flags, setFlags] = useState<CitizenFlags>(initialFlags);

  const [missions, setMissions] = useState<ActiveMission[]>(() =>
    createDailyMissions('bapak', computeWorldFacilities([], []))
  );
  const [messages, setMessages] = useState<PhoneMessage[]>(() => createInitialGroupWa('07:05'));
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [mapInitialTarget, setMapInitialTarget] = useState<BuildStartChoice | null>(null);
  const [mapInitialEditId, setMapInitialEditId] = useState<string | null>(null);
  const [mapInitialEditRoadId, setMapInitialEditRoadId] = useState<string | null>(null);
  const [duesPaidMonth, setDuesPaidMonth] = useState<number>(() => loadSave()?.duesPaidMonth ?? 0);
  const [proposeMode, setProposeMode] = useState(false);
  const [demolishMode, setDemolishMode] = useState(false);
  const [demolishTarget, setDemolishTarget] = useState<{
    id: string;
    label: string;
    kind: BuildingKind;
  } | null>(null);
  const [alleyCamMode, setAlleyCamMode] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [editingBuilding, setEditingBuilding] = useState<MapBuilding | null>(null);
  const [editingRoad, setEditingRoad] = useState<{
    id: string;
    name: string;
    kind: string;
    isCustom: boolean;
    origWidth: number;
    width: number;
    minWidth: number;
    suggestedGapuraWidth: number | null;
    saving: boolean;
  } | null>(null);
  const [transformingBuilding, setTransformingBuilding] = useState<{
    id: string;
    label: string;
    origLat: number;
    origLon: number;
    origRotDeg: number;
    origWorldX: number;
    origWorldZ: number;
    worldScale: number;
    worldX: number;
    worldZ: number;
    rotDeg: number;
    width: number;
    depth: number;
    height: number;
    polygon?: Array<{ lat: number; lon: number }>;
    dragMode: 'move' | 'camera';
    step: 0.5 | 2;
    saving: boolean;
  } | null>(null);
  const transformingRef = useRef(transformingBuilding);
  transformingRef.current = transformingBuilding;
  const transformDragOffsetRef = useRef<{ dx: number; dz: number } | null>(null);
  const [proposals, setProposals] = useState<BuildingProposal[]>([]);
  const [submittingProposal, setSubmittingProposal] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(() => readStoredToken(ADMIN_TOKEN_STORAGE_KEY));
  useEffect(() => {
    adminTokenRef.current = adminToken;
    writeStoredToken(ADMIN_TOKEN_STORAGE_KEY, adminToken);
  }, [adminToken]);
  const [adminStatus, setAdminStatus] = useState<AdminStatus>({
    configured: false,
    source: 'unclaimed',
    authenticated: false,
  });
  const [loadingOsm, setLoadingOsm] = useState(false);
  const [phoneAlertPulse, setPhoneAlertPulse] = useState(false);
  const [dialogue, setDialogue] = useState<DialogueSession | null>(null);
  const [miniGame, setMiniGame] = useState<MiniGameState | null>(null);
  const [balaiOpen, setBalaiOpen] = useState(false);
  const [incomingGameInvite, setIncomingGameInvite] = useState<BalaiGameInvite | null>(null);
  const [waitingInviteTo, setWaitingInviteTo] = useState<string | null>(null);
  const [activeBoardGame, setActiveBoardGame] = useState<{
    game: BalaiGameKind;
    mode: 'bot' | 'multiplayer';
    matchId?: string;
    mySeat: 0 | 1;
    opponentName: string;
  } | null>(null);
  const [incomingBoardAction, setIncomingBoardAction] = useState<{
    seq: number;
    action: Record<string, unknown>;
  } | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [summaryData, setSummaryData] = useState<DaySummaryData | null>(null);

  const pendingProposals = useMemo(
    () => proposals.filter((p) => p.status === 'pending'),
    [proposals]
  );
  const pendingCount = pendingProposals.length;
  const pendingBuildingIds = useMemo(
    () => new Set(pendingProposals.map((p) => p.buildingId)),
    [pendingProposals]
  );

  const [activePrompt, setActivePrompt] = useState<InteractionPrompt | null>(null);
  const [telemetry, setTelemetry] = useState<{
    x: number;
    z: number;
    yaw: number;
    sprinting: boolean;
    activeThreat: { kind: 'maling' | 'preman'; x: number; z: number } | null;
  }>({ x: 0, z: 4.5, yaw: Math.PI, sprinting: false, activeThreat: null });
  const prevPosRef = useRef({ x: 0, z: 4.5 });

  // Keep refs mirrored for WebSocket event handlers
  useEffect(() => {
    roomCodeRef.current = roomCode;
    const loaded = loadLocalRoadWidths(roomCode);
    localRoadWidthsRef.current = loaded;
    setLocalRoadWidths(loaded);
  }, [roomCode]);
  useEffect(() => {
    localRoadWidthsRef.current = localRoadWidths;
  }, [localRoadWidths]);
  useEffect(() => {
    rawMapDataRef.current = rawMapData;
  }, [rawMapData]);
  useEffect(() => {
    customRoadsRef.current = customRoads;
  }, [customRoads]);
  useEffect(() => {
    customBuildingsRef.current = customBuildings;
  }, [customBuildings]);
  useEffect(() => {
    overridesRef.current = overrides;
  }, [overrides]);
  useEffect(() => {
    authTokenRef.current = authToken;
    setApiAuthToken(authToken);
    writeStoredToken(AUTH_TOKEN_STORAGE_KEY, authToken);
  }, [authToken]);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);
  useEffect(() => {
    playerNameRef.current = playerName;
  }, [playerName]);
  useEffect(() => {
    roleRef.current = role;
  }, [role]);
  useEffect(() => {
    appearanceRef.current = appearance;
  }, [appearance]);

  // Restore persisted Google & Pak Wali sessions on initial mount so reloads never log users out
  useEffect(() => {
    let active = true;
    const savedAuth = readStoredToken(AUTH_TOKEN_STORAGE_KEY);
    if (savedAuth) {
      setApiAuthToken(savedAuth);
      authTokenRef.current = savedAuth;
      fetchCloudSessionStatus(savedAuth).then((res) => {
        if (!active) return;
        if (res.status === 'ok') {
          setAuthUser(res.user);
          if (res.progress) {
            const safeRole: RoleId =
              res.progress.role && res.progress.role in ROLES_BY_ID
                ? res.progress.role === 'pak_rt'
                  ? 'bapak'
                  : res.progress.role
                : 'bapak';
            const safeApp = res.progress.appearance
              ? sanitizeAppearance(res.progress.appearance, safeRole)
              : getDefaultAppearanceForRole(safeRole);
            const hydrated: SavedProgress = {
              ...res.progress,
              role: safeRole,
              appearance: safeApp,
            };
            setSaved((prev) => prev ?? hydrated);
            if (!playerNameRef.current.trim()) {
              setPlayerName(hydrated.playerName.trim() || res.user.name.trim());
            }
          } else if (!playerNameRef.current.trim() && res.user.name.trim()) {
            setPlayerName(res.user.name.trim());
          }
        } else if (res.status === 'unauthorized') {
          authTokenRef.current = null;
          setApiAuthToken(null);
          setAuthToken(null);
          setAuthUser(null);
        }
      });
    }

    const savedAdmin = readStoredToken(ADMIN_TOKEN_STORAGE_KEY);
    if (savedAdmin) {
      adminTokenRef.current = savedAdmin;
      fetchAdminStatus(savedAdmin).then((st) => {
        if (!active) return;
        setAdminStatus(st);
        if (st.authenticated) {
          fetchBuildingProposals(savedAdmin).then((all) => {
            if (active) setProposals(all);
          });
        } else {
          adminTokenRef.current = null;
          setAdminToken(null);
        }
      });
    }

    return () => {
      active = false;
    };
  }, []);

  const toastTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const boardSeqRef = useRef(0);
  const onThreatEventRef = useRef<(ev: ThreatEventPayload) => void>(() => {});
  const onTrafficEventRef = useRef<(ev: TrafficEventPayload) => void>(() => {});
  const sentAdzanKeysRef = useRef<Set<string>>(new Set());
  const adzanBannerTimerRef = useRef<number | null>(null);
  const totalStatsRef = useRef({ missions: 0, julid: 0 });
  const sentWaKeysRef = useRef<Set<string>>(new Set());
  const prevFacilitiesRef = useRef(worldFacilities);
  const floodWarnedRef = useRef(false);

  const phase = getPhaseFromMinutes(minutes);
  const gotCleanPct = Math.round((gotCleaned.filter(Boolean).length / 3) * 100);
  const cloggedGotCount = useMemo(() => gotCleaned.filter((c) => !c).length, [gotCleaned]);
  const unreadWa = useMemo(() => messages.filter((m) => m.unread).length, [messages]);
  const activeMission = useMemo(() => getActiveMissionHint(missions, phase), [missions, phase]);

  const showToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ ...notice, id: `${Date.now()}_${Math.random()}` });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 5200);
  }, []);
  const onAutoQualityRef = useRef<(q: GraphicsQuality) => void>(() => {});
  useEffect(() => {
    onAutoQualityRef.current = (q: GraphicsQuality) => {
      setGraphicsQuality(q);
      const label = q === 'sedang' ? 'Sedang' : 'Rendah';
      showToast({
        title: `Grafis otomatis: ${label}`,
        body: 'Kualitas diturunkan karena FPS di bawah 25 agar permainan tetap lancar.',
        tone: 'warn',
      });
    };
  }, [showToast]);

  useEffect(() => {
    if (
      screen === 'playing' &&
      initialGraphicsChoice.autoLowRam &&
      !autoLowRamNotifiedRef.current
    ) {
      autoLowRamNotifiedRef.current = true;
      showToast({
        title: 'Mode super ringan aktif',
        body: 'Otomatis menyesuaikan RAM perangkat agar tetap lancar. Bisa diubah di menu Grafis.',
        tone: 'info',
      });
    }
  }, [screen, initialGraphicsChoice.autoLowRam, showToast]);

  const showFloodInfoToast = useCallback(() => {
    const missingDrain = !floodStatus.hasRiver || floodStatus.connectedDrains === 0;
    let body =
      'Kecepatan jalan melambat karena banjir / banyak genangan air. Perlu pembenahan saluran got air agar terhubung ke sungai lewat Peta, atau bersihkan sampah yang menyumbat got.';
    if (cloggedGotCount > 0 && missingDrain) {
      body = `Kecepatan jalan melambat karena banjir / genangan air. Benahi saluran got air menuju sungai di Peta dan bersihkan ${cloggedGotCount} titik sampah yang menyumbat saluran air.`;
    } else if (cloggedGotCount > 0) {
      body = `Kecepatan jalan melambat karena banjir / genangan air. Bersihkan ${cloggedGotCount} titik sampah yang menyumbat saluran got air atau benahi saluran air di Peta.`;
    }
    showToast({
      title: 'Jalan melambat karena banjir / genangan',
      body,
      tone: 'warn',
    });
  }, [cloggedGotCount, floodStatus.connectedDrains, floodStatus.hasRiver, showToast]);

  useEffect(() => {
    const activeFlood = screen === 'playing' && floodStatus.raining && floodStatus.flooded;
    if (activeFlood) {
      if (!floodWarnedRef.current) {
        floodWarnedRef.current = true;
        showFloodInfoToast();
      }
    } else {
      floodWarnedRef.current = false;
    }
  }, [screen, floodStatus.raining, floodStatus.flooded, showFloodInfoToast]);

  const applyDelta = useCallback((delta?: MetricDelta) => {
    if (!delta) return;
    if (delta.guyub) setGuyub((v) => clamp(v + delta.guyub!, 0, 100));
    if (delta.ghibah) setGhibah((v) => clamp(v + delta.ghibah!, 0, 100));
    if (delta.dompet) setDompet((v) => Math.max(0, v + delta.dompet!));
    if (delta.kasRT01) setKasRT01((v) => Math.max(0, v + delta.kasRT01!));
    if (delta.stamina) setStamina((v) => clamp(v + delta.stamina!, 0, 100));
  }, []);

  const beaconTarget = useMemo(() => {
    if (screen !== 'playing') return null;
    const A = mapData.anchors;

    // Highest priority: holding LPG / Paket COD / Kecap -> guide straight HOME (only if home exists)
    if (
      flags.hasKeyItem &&
      worldFacilities.hasPlayerHome &&
      (role === 'bapak' || role === 'mbak' || role === 'anak')
    ) {
      return {
        x: A.rumah_pemain.x,
        z: A.rumah_pemain.z + 2.5,
        label:
          role === 'bapak'
            ? 'Pulang ke Rumah Anda (Pasang Gas LPG)'
            : role === 'mbak'
              ? 'Pulang ke Rumah Anda (Taruh Paket)'
              : 'Pulang ke Rumah Anda (Kasih Ibu)',
      };
    }

    // Next priority: user accepted their role WA mission (only if facility exists)
    if (flags.roleWaAccepted && !flags.roleTaskDone) {
      if (role === 'bapak' && worldFacilities.hasWarung) {
        return { x: A.warung_sri.x + 2.2, z: A.warung_sri.z, label: 'Ke Warung Mba Sri (Beli Gas LPG)' };
      }
      if (role === 'anak' && worldFacilities.hasWarung) {
        return { x: A.warung_sri.x + 2.2, z: A.warung_sri.z, label: 'Ke Warung Mba Sri (Beli Kecap)' };
      }
      if (role === 'ibu' && worldFacilities.hasPlayerHome) {
        return { x: A.jemuran.x, z: A.jemuran.z, label: 'Pulang ke Jemuran Teras' };
      }
      if (role === 'mbak' && worldFacilities.hasPlayerHome) {
        return { x: A.paket_cod.x, z: A.paket_cod.z, label: 'Ambil Paket di Pagar Bu Nora' };
      }
      if (role === 'pemuda' && worldFacilities.roadCount > 0) {
        return { x: A.lampu_gang.x, z: A.lampu_gang.z, label: 'Cek Tiang Lampu Gang' };
      }
    }

    if (activeMission?.kind === 'build') {
      return null;
    }

    if (activeMission?.targetAnchorId) {
      let tid: LandmarkAnchor['id'] = activeMission.targetAnchorId;
      let prefix = '';
      if (activeMission.kind === 'got') {
        if (worldFacilities.roadCount === 0) return null;
        const idx = gotCleaned.findIndex((c) => !c);
        tid = (['got_1', 'got_2', 'got_3'] as LandmarkAnchor['id'][])[idx >= 0 ? idx : 0];
        prefix = 'Kerja Bakti: ';
      } else if (activeMission.kind === 'ronda') {
        if (!worldFacilities.hasPoskamling) return null;
        tid = 'poskamling';
        prefix = 'Ronda & Kentongan di ';
      } else if (tid === 'warung_sri' && !worldFacilities.hasWarung) {
        return null;
      } else if ((tid === 'rumah_pemain' || tid === 'jemuran') && !worldFacilities.hasPlayerHome) {
        return null;
      } else if (tid === 'poskamling' && !worldFacilities.hasPoskamling) {
        return null;
      } else if (tid === 'musala' && !worldFacilities.hasMusala) {
        return null;
      }
      const a = A[tid];
      return { x: a.x, z: a.z, label: `${prefix}${a.label}` };
    }

    if (activeMission?.targetNpcId === 'bu_loloh') {
      return { x: 6.8, z: -1.8, label: 'Temui Bu Loloh' };
    }
    return null;
  }, [
    screen,
    mapData,
    worldFacilities,
    flags.hasKeyItem,
    flags.roleWaAccepted,
    flags.roleTaskDone,
    role,
    activeMission,
    gotCleaned,
  ]);

  const distanceMeters = useMemo(() => {
    if (!beaconTarget) return null;
    return Math.max(0, Math.round(Math.hypot(beaconTarget.x - telemetry.x, beaconTarget.z - telemetry.z)));
  }, [beaconTarget, telemetry.x, telemetry.z]);

  // Keep latest facilityLevels ref synced for async engine mount
  useEffect(() => {
    facilityLevelsRef.current = facilityLevels;
  }, [facilityLevels]);

  // Latch media player mounted once user opens it so background playback continues
  useEffect(() => {
    if (mediaOpen) setMediaMounted(true);
  }, [mediaOpen]);

  // Ensure engine loads if entering gameplay directly
  useEffect(() => {
    if (screen !== 'title' && !engineWanted) {
      setEngineWanted(true);
    }
  }, [screen, engineWanted]);

  // Fetch initial metadata, auth config, rooms & announcements once user clicks Mulai
  useEffect(() => {
    if (!engineWanted) return;
    let active = true;

    // Fetch Google auth config independently so slow/failed OSM map calls never hide the login button
    fetchAuthConfig()
      .then((loadedAuthConfig) => {
        if (active) setAuthConfig(loadedAuthConfig);
      })
      .finally(() => {
        if (active) setAuthConfigLoading(false);
      });

    // Load room list, delete requests, admin status & proposals WITHOUT forcing a default room
    Promise.all([
      loadRealRoadsBase(rawMapDataRef.current.center),
      loadBuildingOverrides(),
      fetchBuildingProposals(),
      fetchAdminStatus(adminTokenRef.current ?? readStoredToken(ADMIN_TOKEN_STORAGE_KEY)),
      fetchRooms(),
      fetchRoomDeleteRequests(),
      fetchAnnouncements(),
      fetchCustomModels(),
    ]).then(
      ([
        realRoadsBase,
        loadedOverrides,
        loadedProposals,
        loadedAdminStatus,
        loadedRooms,
        loadedRoomDeletes,
        loadedAnnouncements,
        loadedCustomModels,
      ]) => {
        if (!active) return;
        registerCustomCatalogModels(loadedCustomModels);
        setCustomModels(loadedCustomModels);
        rawMapDataRef.current = realRoadsBase;
        setRawMapData(realRoadsBase);
        setOverrides(loadedOverrides);
        setProposals(loadedProposals);
        setAdminStatus(loadedAdminStatus);
        setRooms(loadedRooms);
        setRoomDeleteRequests(loadedRoomDeletes);
        setAnnouncements(loadedAnnouncements);
        if (loadedAnnouncements.length > 0) {
          let lastSeen = '';
          try {
            lastSeen = localStorage.getItem(SEEN_ANN_STORAGE_KEY) ?? '';
          } catch {
            // ignore
          }
          if (loadedAnnouncements[0].id !== lastSeen) {
            setHighlightAnnouncementId(loadedAnnouncements[0].id);
            setAnnouncementModalOpen(true);
          }
        }
        overridesRef.current = loadedOverrides;
        if (engineRef.current) {
          const mergedOv = {
            ...loadedOverrides,
            ...deriveOverridesFromCustomBuildings(customBuildingsRef.current),
          };
          const lw = localRoadWidthsRef.current;
          const merged = mergeCustomBuildingsIntoMap(
            mergeCustomRoadsIntoMap(
              applyRoadWidthOverrides(realRoadsBase, lw),
              customRoadsRef.current
            ),
            customBuildingsRef.current
          );
          engineRef.current.updateFacilityLevels(facilityLevelsRef.current);
          engineRef.current.updateMap(
            { ...merged, buildings: merged.buildings.filter((b) => !mergedOv[b.id]?.demolished) },
            mergedOv,
            Object.keys(lw)
          );
        }
      }
    );

    return () => {
      active = false;
    };
  }, [engineWanted]);

  // Dynamically load & mount Three.js engine + multiplayer only after user clicks Mulai
  useEffect(() => {
    if (!engineWanted || !mountRef.current) return;
    let disposed = false;
    let createdEngine: KampungEngine | null = null;

    const applyWorld = (
      nextBase: MapDataset,
      nextRoads: CustomRoad[],
      nextBuildings: CustomBuilding[],
      nextOverrides: Record<string, BuildingOverride>
    ) => {
      const eng = engineRef.current;
      if (!eng) return;
      const mergedOv = {
        ...nextOverrides,
        ...deriveOverridesFromCustomBuildings(nextBuildings),
      };
      const lw = localRoadWidthsRef.current;
      const merged = mergeCustomBuildingsIntoMap(
        mergeCustomRoadsIntoMap(applyRoadWidthOverrides(nextBase, lw), nextRoads),
        nextBuildings
      );
      eng.updateMap(
        { ...merged, buildings: merged.buildings.filter((b) => !mergedOv[b.id]?.demolished) },
        mergedOv,
        Object.keys(lw)
      );
    };

    const mp = new MultiplayerClient(
      (ev: MultiplayerServerEvent) => {
        switch (ev.type) {
          case 'init': {
            setPeers(ev.peers);
            setChatMessages(ev.chat);
            const cur = rawMapDataRef.current;
            const sameCenter =
              Math.abs(cur.center.lat - ev.center.lat) < 0.0001 &&
              Math.abs(cur.center.lon - ev.center.lon) < 0.0001;
            const nextBase = sameCenter && cur.roads.length > 0
              ? { ...cur, center: { ...ev.center } }
              : createEmptyMapDataset(ev.center);
            rawMapDataRef.current = nextBase;
            customRoadsRef.current = ev.roads;
            customBuildingsRef.current = ev.buildings;
            setRawMapData(nextBase);
            setCustomRoads(ev.roads);
            setCustomBuildings(ev.buildings);
            saveLocalCustomRoads(ev.roads, ev.room);
            saveLocalCustomBuildings(ev.buildings, ev.room);
            if (ev.facilityLevels) {
              facilityLevelsRef.current = ev.facilityLevels;
              setFacilityLevels(ev.facilityLevels);
              saveLocalFacilityLevels(ev.facilityLevels, ev.room);
              engineRef.current?.updateFacilityLevels(ev.facilityLevels);
            }
            if (ev.roadWidths && typeof ev.roadWidths === 'object') {
              const mergedWidths = { ...loadLocalRoadWidths(ev.room), ...ev.roadWidths };
              localRoadWidthsRef.current = mergedWidths;
              setLocalRoadWidths(mergedWidths);
              saveLocalRoadWidths(ev.room, mergedWidths);
            }
            const nextBoundary =
              Array.isArray(ev.boundary) && ev.boundary.length >= 3 ? ev.boundary : undefined;
            roomBoundaryRef.current = nextBoundary;
            setRoomBoundary(nextBoundary);
            const nextFounder = {
              name: typeof ev.createdBy === 'string' && ev.createdBy ? ev.createdBy : undefined,
              id: typeof ev.createdById === 'string' && ev.createdById ? ev.createdById : undefined,
            };
            roomFounderRef.current = nextFounder;
            setRoomFounder(nextFounder);
            engineRef.current?.setFounderId(nextFounder.id ?? null);
            setRoomLocalAnnouncement(ev.localAnnouncement ?? undefined);
            if (
              nextFounder.id &&
              nextFounder.id === clientIdRef.current &&
              Number(ev.founderEarnings) > 0
            ) {
              claimFounderCommission(ev.room).then((res) => {
                if (res.ok && res.claimed > 0) {
                  audio.playCoin();
                  applyDelta({ dompet: res.claimed });
                  showToast({
                    title: `Komisi Pendiri terkumpul! +${formatRupiah(res.claimed)}`,
                    body: '10% dari pembangunan warga di wilayahmu selama kamu offline.',
                    tone: 'good',
                  });
                }
              });
            }
            engineRef.current?.updateBoundary(nextBoundary ?? null);
            applyWorld(nextBase, ev.roads, ev.buildings, overridesRef.current);
            if (!sameCenter || nextBase.roads.length === 0) {
              loadRealRoadsBase(ev.center).then((roadBase) => {
                if (
                  Math.abs(rawMapDataRef.current.center.lat - ev.center.lat) < 0.0001 &&
                  Math.abs(rawMapDataRef.current.center.lon - ev.center.lon) < 0.0001
                ) {
                  rawMapDataRef.current = roadBase;
                  setRawMapData(roadBase);
                  applyWorld(
                    roadBase,
                    customRoadsRef.current,
                    customBuildingsRef.current,
                    overridesRef.current
                  );
                }
              });
            }
            break;
          }
          case 'peer:joined': {
            setPeers((prev) => {
              const filtered = prev.filter((p) => p.id !== ev.peer.id);
              return [...filtered, ev.peer];
            });
            break;
          }
          case 'peer:moved': {
            setPeers((prev) => {
              const idx = prev.findIndex((p) => p.id === ev.peer.id);
              if (idx === -1) return [...prev, ev.peer];
              const next = [...prev];
              next[idx] = ev.peer;
              return next;
            });
            break;
          }
          case 'peer:left': {
            setPeers((prev) => prev.filter((p) => p.id !== ev.clientId));
            break;
          }
          case 'road:created': {
            setCustomRoads((prev) => {
              if (prev.some((r) => r.id === ev.road.id)) return prev;
              const next = [ev.road, ...prev];
              customRoadsRef.current = next;
              saveLocalCustomRoads(next, ev.room);
              applyWorld(rawMapDataRef.current, next, customBuildingsRef.current, overridesRef.current);
              return next;
            });
            break;
          }
          case 'road:updated': {
            setCustomRoads((prev) => {
              const exists = prev.some((r) => r.id === ev.road.id);
              const next = exists
                ? prev.map((r) => (r.id === ev.road.id ? ev.road : r))
                : [ev.road, ...prev];
              customRoadsRef.current = next;
              saveLocalCustomRoads(next, ev.room);
              applyWorld(rawMapDataRef.current, next, customBuildingsRef.current, overridesRef.current);
              return next;
            });
            break;
          }
          case 'road:deleted': {
            setCustomRoads((prev) => {
              const next = prev.filter((r) => r.id !== ev.id);
              customRoadsRef.current = next;
              saveLocalCustomRoads(next, ev.room);
              applyWorld(rawMapDataRef.current, next, customBuildingsRef.current, overridesRef.current);
              return next;
            });
            break;
          }
          case 'road-widths:updated': {
            const nextWidths =
              ev.roadWidths && typeof ev.roadWidths === 'object' ? ev.roadWidths : {};
            localRoadWidthsRef.current = nextWidths;
            setLocalRoadWidths(nextWidths);
            saveLocalRoadWidths(ev.room, nextWidths);
            applyWorld(
              rawMapDataRef.current,
              customRoadsRef.current,
              customBuildingsRef.current,
              overridesRef.current
            );
            break;
          }
          case 'building:created': {
            setCustomBuildings((prev) => {
              if (prev.some((b) => b.id === ev.building.id)) return prev;
              const next = [ev.building, ...prev];
              customBuildingsRef.current = next;
              saveLocalCustomBuildings(next, ev.room);
              applyWorld(rawMapDataRef.current, customRoadsRef.current, next, overridesRef.current);
              return next;
            });
            break;
          }
          case 'building:updated': {
            setCustomBuildings((prev) => {
              const idx = prev.findIndex((b) => b.id === ev.building.id);
              const next =
                idx === -1
                  ? [ev.building, ...prev]
                  : prev.map((b) => (b.id === ev.building.id ? ev.building : b));
              customBuildingsRef.current = next;
              saveLocalCustomBuildings(next, ev.room);
              applyWorld(rawMapDataRef.current, customRoadsRef.current, next, overridesRef.current);
              return next;
            });
            break;
          }
          case 'building:deleted': {
            setCustomBuildings((prev) => {
              const next = prev.filter((b) => b.id !== ev.id);
              customBuildingsRef.current = next;
              saveLocalCustomBuildings(next, ev.room);
              applyWorld(rawMapDataRef.current, customRoadsRef.current, next, overridesRef.current);
              return next;
            });
            break;
          }
          case 'world:center': {
            const nextBase = createEmptyMapDataset(ev.center);
            rawMapDataRef.current = nextBase;
            setRawMapData(nextBase);
            applyWorld(nextBase, customRoadsRef.current, customBuildingsRef.current, overridesRef.current);
            loadRealRoadsBase(ev.center).then((roadBase) => {
              if (
                Math.abs(rawMapDataRef.current.center.lat - ev.center.lat) < 0.0001 &&
                Math.abs(rawMapDataRef.current.center.lon - ev.center.lon) < 0.0001
              ) {
                rawMapDataRef.current = roadBase;
                setRawMapData(roadBase);
                applyWorld(
                  roadBase,
                  customRoadsRef.current,
                  customBuildingsRef.current,
                  overridesRef.current
                );
              }
            });
            break;
          }
          case 'world:boundary': {
            const nextBoundary =
              Array.isArray(ev.boundary) && ev.boundary.length >= 3 ? ev.boundary : undefined;
            roomBoundaryRef.current = nextBoundary;
            setRoomBoundary(nextBoundary);
            setRooms((prev) =>
              prev.map((r) => (r.code === ev.room ? { ...r, boundary: nextBoundary } : r))
            );
            engineRef.current?.updateBoundary(nextBoundary ?? null);
            break;
          }
          case 'room:announcement': {
            setRoomLocalAnnouncement(ev.announcement);
            setRooms((prev) =>
              prev.map((r) =>
                r.code === ev.room ? { ...r, localAnnouncement: ev.announcement } : r
              )
            );
            showToast({
              title: `Pengumuman ${ev.announcement.senderName}`,
              body: ev.announcement.text,
              tone: 'info',
            });
            break;
          }
          case 'room:commission': {
            if (
              roomFounderRef.current.id &&
              roomFounderRef.current.id === clientIdRef.current
            ) {
              claimFounderCommission(ev.room).then((res) => {
                if (res.ok && res.claimed > 0) {
                  audio.playCoin();
                  applyDelta({ dompet: res.claimed });
                  showToast({
                    title: `Komisi Pendiri +${formatRupiah(res.claimed)}`,
                    body: ev.itemLabel
                      ? `Warga baru membangun "${ev.itemLabel}" di wilayahmu.`
                      : 'Komisi 10% pembangunan warga di wilayahmu.',
                    tone: 'good',
                  });
                }
              });
            }
            break;
          }
          case 'world:reset': {
            customRoadsRef.current = [];
            customBuildingsRef.current = [];
            setCustomRoads([]);
            setCustomBuildings([]);
            saveLocalCustomRoads([], ev.room);
            saveLocalCustomBuildings([], ev.room);
            applyWorld(rawMapDataRef.current, [], [], overridesRef.current);
            break;
          }
          case 'room:deleted': {
            mpRef.current?.leaveRoom();
            customRoadsRef.current = [];
            customBuildingsRef.current = [];
            setCustomRoads([]);
            setCustomBuildings([]);
            roomBoundaryRef.current = undefined;
            setRoomBoundary(undefined);
            roomFounderRef.current = {};
            setRoomFounder({});
            setRoomLocalAnnouncement(undefined);
            engineRef.current?.setFounderId(null);
            engineRef.current?.updateBoundary(null);
            setRoomCode('');
            setScreen('title');
            setFullMapOpen(false);
            fetchRooms().then((list) => setRooms(list));
            fetchRoomDeleteRequests().then((list) => setRoomDeleteRequests(list));
            showToast({
              title: 'Lokasi telah dihapus',
              body: 'Pak Wali menghapus lokasi ini. Pilih lokasi lain atau buat baru.',
              tone: 'warn',
            });
            break;
          }
          case 'announcement:new': {
            const incoming = ev.announcement;
            setAnnouncements((prev) => {
              if (prev.some((a) => a.id === incoming.id)) return prev;
              return [incoming, ...prev].slice(0, 20);
            });
            setHighlightAnnouncementId(incoming.id);
            setAnnouncementModalOpen(true);
            setMessages((prev) => {
              const waId = `wa_ann_${incoming.id}`;
              if (prev.some((m) => m.id === waId)) return prev;
              return [
                ...prev,
                {
                  id: waId,
                  sender: 'Pak Wali (Walikota)',
                  senderRole: incoming.priority === 'darurat' ? 'DARURAT' : 'PENGUMUMAN',
                  channel: 'grup_rt',
                  timeText: formatClock(getDinoyoNow(Date.now(), activeTimeZoneRef.current).minutes),
                  text: `📢 ${incoming.title}\n${incoming.body}`,
                  unread: true,
                },
              ];
            });
            if (incoming.priority === 'darurat') {
              audio.playKentongan();
            } else {
              audio.playWaNotification();
            }
            break;
          }
          case 'announcement:deleted': {
            setAnnouncements((prev) => prev.filter((a) => a.id !== ev.id));
            break;
          }
          case 'ads:changed': {
            void fetchAdSlots(roomCode || undefined).then((list) => setAdSlots(list));
            break;
          }
          case 'facilities:updated': {
            facilityLevelsRef.current = ev.facilityLevels;
            setFacilityLevels(ev.facilityLevels);
            saveLocalFacilityLevels(ev.facilityLevels, ev.room);
            engineRef.current?.updateFacilityLevels(ev.facilityLevels);
            break;
          }
          case 'chat:new': {
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === ev.message.id)) return prev;
              const next = [...prev, ev.message];
              return next.length > 50 ? next.slice(next.length - 50) : next;
            });
            break;
          }
          case 'dm:new': {
            const dm = ev.message;
            const isSelf = dm.fromClientId === clientIdRef.current;
            const expiresAt = Date.now() + 6500;
            const anchorKey = isSelf ? 'self' : `peer:${dm.fromClientId}`;
            const bubble: ActiveSpeechBubble = {
              id: `dm_b_${anchorKey}_${dm.id}`,
              anchor: isSelf
                ? { kind: 'player' }
                : { kind: 'peer', id: dm.fromClientId },
              speakerName: isSelf ? 'Kamu' : dm.fromName,
              text: dm.text,
              variant: isSelf ? 'player' : 'peer',
              expiresAt,
            };
            setWhisperBubbles((prev) => [
              ...prev.filter((b) => !b.id.startsWith(`dm_b_${anchorKey}_`)),
              bubble,
            ]);
            setLastPrivateLine({
              senderName: dm.fromName,
              text: dm.text,
              isSelf,
            });
            if (!isSelf) {
              setPrivateChatPeer((cur) => cur ?? { id: dm.fromClientId, name: dm.fromName });
              audio.playWaNotification();
            }
            break;
          }
          case 'game:invited': {
            setIncomingGameInvite(ev.invite);
            audio.playWaNotification();
            showToast({
              title: `Tantangan ${ev.invite.game === 'karambol' ? 'Karambol' : 'Catur'}!`,
              body: `${ev.invite.fromName} mengajak bermain di Balai RT.`,
              tone: 'wa',
            });
            break;
          }
          case 'game:declined': {
            setWaitingInviteTo(null);
            showToast({
              title: 'Undangan ditolak',
              body: `${ev.byName} belum bisa main saat ini.`,
              tone: 'warn',
            });
            break;
          }
          case 'game:started': {
            setIncomingGameInvite(null);
            setWaitingInviteTo(null);
            setBalaiOpen(false);
            const mySeat: 0 | 1 = ev.match.players[0].id === clientIdRef.current ? 0 : 1;
            const opp = ev.match.players[mySeat === 0 ? 1 : 0];
            setIncomingBoardAction(null);
            setActiveBoardGame({
              game: ev.match.game,
              mode: 'multiplayer',
              matchId: ev.match.matchId,
              mySeat,
              opponentName: opp?.name || 'Warga',
            });
            audio.playCoin();
            break;
          }
          case 'game:action': {
            boardSeqRef.current += 1;
            setIncomingBoardAction({ seq: boardSeqRef.current, action: ev.action });
            break;
          }
          case 'game:ended': {
            showToast({
              title: 'Permainan selesai',
              body: `${ev.byName || 'Lawan'} keluar dari meja.`,
              tone: 'info',
            });
            setActiveBoardGame(null);
            setIncomingBoardAction(null);
            break;
          }
        }
      },
      setMpConnected
    );
    mpRef.current = mp;

    setEngineLoadError(null);
    setLoadingSlow(false);
    void import('./game/KampungEngine')
      .then(({ KampungEngine: EngineCtor }) => {
        if (disposed || !mountRef.current) return;
        let engine: KampungEngine;
        try {
          engine = new EngineCtor(
        mountRef.current,
        mapData,
        {
          screen,
          role,
          appearance,
          minutes,
          kasRT01,
          gotCleaned,
          rondaVisited,
          jemuranDone,
          paketTaken,
          bolaDone: false,
          lampuDone,
          hasKeyItem: flags.hasKeyItem,
          phoneOpen,
          phoneAlertPulse,
          dialogueNpcId: dialogue?.npcId ?? null,
          beaconTarget,
          needRolePickup: !flags.roleTaskDone,
          weatherCondition: weather.condition,
          cloudCover: weather.cloudCover,
          windKmh: weather.windKmh,
          sunriseMinutes: weather.sunriseMinutes,
          sunsetMinutes: weather.sunsetMinutes,
          regionLat: regionCenter.lat,
          regionLon: regionCenter.lon,
          horizonDebug,
          perfDebug,
          debugOverrideCoords,
          damagedFacilities,
          stolenProps,
          isRawan: threatNeglectStreak >= 2,
          adSlots,
          headlampMode,
          dofEnabled,
          hideBuildingLabels: hideBuildingLabels || filmingCleanLabels,
          hideCharacterLabels: hideCharacterLabels || filmingCleanLabels,
          graphicsQuality,
          charPreview: screen === 'title' && charPreviewMode,
        },
        {
          onPromptChange: setActivePrompt,
          onTelemetry: setTelemetry,
          onContextLost: setContextLost,
          onThreatEvent: (ev) => onThreatEventRef.current(ev),
          onTrafficEvent: (ev) => onTrafficEventRef.current(ev),
          onFloodChange: setFloodStatus,
          onFpsUpdate: setFpsDisplay,
          onPerfStats: setPerfStats,
          onGraphicsQualityAutoChange: (q) => onAutoQualityRef.current(q),
          onAvatarLoadState: setAvatarLoadState,
          onHorizonDebugFrame: setHorizonDebugFrame,
        }
      );
      createdEngine = engine;
      engineRef.current = engine;
      engine.updateFacilityLevels(facilityLevelsRef.current);
      engine.setFounderId(roomFounderRef.current.id ?? null);
      engine.updateBoundary(roomBoundaryRef.current ?? null);
      applyWorld(
        rawMapDataRef.current,
        customRoadsRef.current,
        customBuildingsRef.current,
        overridesRef.current
      );
      const restorePos = pendingReloadPosRef.current;
      pendingReloadPosRef.current = null;
      if (restorePos) {
        engine.setPlayerTransform(restorePos.x, restorePos.z, restorePos.yaw);
      }
      if (screenRef.current === 'playing' && roomCodeRef.current) {
        mp.joinRoom({
          room: sanitizeRoomCode(roomCodeRef.current),
          clientId: clientIdRef.current,
          name: playerNameRef.current.trim() || 'Warga',
          role: roleRef.current,
          appearance: appearanceRef.current,
          x: restorePos?.x ?? 0,
          z: restorePos?.z ?? 4.5,
          yaw: restorePos?.yaw ?? Math.PI,
        });
      }
        setEngineReady(true);
        } catch (err) {
          if (disposed) return;
          console.error('[KampungEngine] init failed:', err);
          setEngineLoadError(
            err instanceof Error
              ? `Gagal menyiapkan 3D: ${err.message}`
              : 'Gagal menyiapkan tampilan 3D di perangkat ini.'
          );
        }
      })
      .catch((err) => {
        if (disposed) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (/dynamically imported module|ChunkLoadError|Failed to fetch/i.test(msg)) {
          try {
            const key = 'oyi_engine_chunk_retry_v1';
            if (!sessionStorage.getItem(key)) {
              sessionStorage.setItem(key, '1');
              const url = new URL(window.location.href);
              url.searchParams.set('_r', String(Date.now()));
              window.location.replace(url.toString());
              return;
            }
          } catch {
            // ignore storage errors
          }
        }
        console.error('[KampungEngine] import failed:', err);
        setEngineLoadError(
          'Modul game gagal dimuat (biasanya karena cache browser lama). Silakan muat ulang paksa.'
        );
      });

    return () => {
      disposed = true;
      mp.dispose();
      mpRef.current = null;
      if (createdEngine) {
        createdEngine.dispose();
      }
      engineRef.current = null;
      setEngineReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineWanted, reloadNonce]);

  // Surface slow-load recovery controls & HP/PC hard-refresh guide if 3D init stalls > 10s
  useEffect(() => {
    if (!engineWanted || engineReady || contextLost || engineLoadError) {
      setLoadingSlow(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setLoadingSlow(true);
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [engineWanted, engineReady, contextLost, engineLoadError]);

  // Auto-open short spotlight feature tour once for first-time players
  useEffect(() => {
    if (tourAutoCheckedRef.current) return;
    if (
      screen !== 'playing' ||
      !engineReady ||
      phoneOpen ||
      fullMapOpen ||
      Boolean(dialogue) ||
      Boolean(miniGame) ||
      reviewOpen ||
      Boolean(editingBuilding) ||
      Boolean(demolishTarget) ||
      balaiOpen ||
      Boolean(activeBoardGame) ||
      filmingOpen
    ) {
      return;
    }
    let seen = false;
    try {
      seen = localStorage.getItem(FEATURE_TOUR_STORAGE_KEY) === '1';
    } catch {
      seen = false;
    }
    if (seen) {
      tourAutoCheckedRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      tourAutoCheckedRef.current = true;
      setTourOpen(true);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    screen,
    engineReady,
    phoneOpen,
    fullMapOpen,
    dialogue,
    miniGame,
    reviewOpen,
    editingBuilding,
    demolishTarget,
    balaiOpen,
    activeBoardGame,
    filmingOpen,
  ]);

  const markFeatureTried = useCallback((key: HintFeatureKey) => {
    setTriedFeatures((prev) => {
      if (prev[key]) return prev;
      const next: TriedFeaturesMap = { ...prev, [key]: true };
      saveTriedFeatures(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (phoneOpen) markFeatureTried('phone');
  }, [phoneOpen, markFeatureTried]);

  useEffect(() => {
    if (fullMapOpen) markFeatureTried('radar');
  }, [fullMapOpen, markFeatureTried]);

  useEffect(() => {
    if (hudMenuOpen) markFeatureTried('menu');
  }, [hudMenuOpen, markFeatureTried]);

  useEffect(() => {
    if (hideBuildingLabels || hideCharacterLabels) markFeatureTried('labels');
  }, [hideBuildingLabels, hideCharacterLabels, markFeatureTried]);

  // Auto-close private 1-on-1 chat if partner walks > 14m away or leaves room
  useEffect(() => {
    if (!privateChatPeer) return;
    const timer = window.setInterval(() => {
      const dist = engineRef.current?.getPeerDistance(privateChatPeer.id);
      if (dist === null || dist === undefined || dist > 14) {
        setPrivateChatPeer(null);
        setLastPrivateLine(null);
        showToast({
          title: 'Obrolan privat berakhir',
          body: `${privateChatPeer.name} sudah menjauh atau keluar dari room.`,
          tone: 'info',
        });
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [privateChatPeer, showToast]);

  const allSpeechBubbles = useMemo<ActiveSpeechBubble[]>(() => {
    const out: ActiveSpeechBubble[] = [...whisperBubbles];
    if (dialogue) {
      const lastNpc = [...dialogue.history].reverse().find((t) => t.speaker === 'npc');
      if (lastNpc) {
        out.push({
          id: `npc_dlg_${dialogue.npcId}`,
          anchor: { kind: 'npc', id: dialogue.npcId },
          speakerName: dialogue.npcName,
          text: lastNpc.text,
          variant: 'npc',
          accentColor: dialogue.accentColor,
        });
      }
    }
    return out;
  }, [whisperBubbles, dialogue]);

  const handleExpireSpeechBubble = useCallback((id: string) => {
    setWhisperBubbles((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const handleSendDirectMessage = useCallback(
    (text: string): boolean => {
      if (!privateChatPeer) return false;
      const sent = mpRef.current?.sendDirectMessage(privateChatPeer.id, text) ?? false;
      if (!sent) {
        showToast({
          title: 'Belum terhubung',
          body: 'Pesan privat gagal dikirim. Cek koneksi multiplayer.',
          tone: 'warn',
        });
      } else {
        audio.playTap();
      }
      return sent;
    },
    [privateChatPeer, showToast]
  );

  const forceHardReload = useCallback(() => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('_r', String(Date.now()));
      window.location.replace(url.toString());
    } catch {
      window.location.reload();
    }
  }, []);

  // Push live remote player positions into Three.js engine
  useEffect(() => {
    engineRef.current?.syncRemotePlayers(peers);
  }, [peers, engineReady]);

  // Sync custom uploaded 'kendaraan' GLB models into the moving road traffic pool
  useEffect(() => {
    if (!engineReady || !engineRef.current) return;
    const vehicles = customModels
      .filter((m) => m.category === 'kendaraan' && Boolean(m.url))
      .map((m) => ({
        id: m.id,
        label: m.label,
        url: m.url,
        width: m.width,
        depth: m.depth,
        height: m.height,
        ad: m.ad,
      }));
    engineRef.current.setCustomTrafficVehicles(vehicles);
  }, [customModels, engineReady]);

  // Broadcast local player movement (throttled inside MultiplayerClient)
  useEffect(() => {
    if (screen !== 'playing') return;
    const dx = telemetry.x - prevPosRef.current.x;
    const dz = telemetry.z - prevPosRef.current.z;
    const moving = Math.hypot(dx, dz) > 0.04;
    prevPosRef.current = { x: telemetry.x, z: telemetry.z };
    mpRef.current?.sendMove({
      x: telemetry.x,
      z: telemetry.z,
      yaw: telemetry.yaw,
      moving,
      role,
      name: playerName.trim() || ROLES_BY_ID[role].label,
      appearance,
    });
  }, [screen, telemetry.x, telemetry.z, telemetry.yaw, role, playerName, appearance]);

  // Sync React state to Three.js engine cleanly via ref
  useEffect(() => {
    engineRef.current?.syncState({
      screen,
      role,
      appearance,
      minutes,
      kasRT01,
      gotCleaned,
      rondaVisited,
      jemuranDone,
      paketTaken,
      bolaDone: false,
      lampuDone,
      hasKeyItem: flags.hasKeyItem,
      phoneOpen,
      phoneAlertPulse,
      dialogueNpcId: dialogue?.npcId ?? null,
      beaconTarget,
      needRolePickup: !flags.roleTaskDone,
      modalOpen:
        fullMapOpen ||
        reviewOpen ||
        Boolean(editingBuilding) ||
        Boolean(transformingBuilding) ||
        Boolean(demolishTarget) ||
        showSecurityInfo ||
        balaiOpen ||
        adsModalOpen ||
        Boolean(activeAdInfo) ||
        Boolean(activeBoardGame),
      weatherCondition: weather.condition,
      cloudCover: weather.cloudCover,
      windKmh: weather.windKmh,
      sunriseMinutes: weather.sunriseMinutes,
      sunsetMinutes: weather.sunsetMinutes,
      regionLat: regionCenter.lat,
      regionLon: regionCenter.lon,
      horizonDebug,
      perfDebug,
      debugOverrideCoords,
      damagedFacilities,
      stolenProps,
      isRawan: threatNeglectStreak >= 2,
      adSlots,
      headlampMode,
      dofEnabled,
      hideBuildingLabels: hideBuildingLabels || filmingCleanLabels,
      hideCharacterLabels: hideCharacterLabels || filmingCleanLabels,
      graphicsQuality,
      charPreview: screen === 'title' && charPreviewMode,
    });
  }, [
    engineReady,
    charPreviewMode,
    screen,
    role,
    appearance,
    minutes,
    kasRT01,
    gotCleaned,
    rondaVisited,
    jemuranDone,
    paketTaken,
    lampuDone,
    flags.hasKeyItem,
    flags.roleTaskDone,
    phoneOpen,
    phoneAlertPulse,
    dialogue,
    beaconTarget,
    fullMapOpen,
    reviewOpen,
    editingBuilding,
    transformingBuilding,
    demolishTarget,
    showSecurityInfo,
    balaiOpen,
    adsModalOpen,
    activeAdInfo,
    activeBoardGame,
    weather.condition,
    weather.cloudCover,
    weather.windKmh,
    weather.sunriseMinutes,
    weather.sunsetMinutes,
    regionCenter.lat,
    regionCenter.lon,
    horizonDebug,
    perfDebug,
    debugOverrideCoords,
    damagedFacilities,
    stolenProps,
    threatNeglectStreak,
    adSlots,
    headlampMode,
    dofEnabled,
    hideBuildingLabels,
    hideCharacterLabels,
    filmingCleanLabels,
    graphicsQuality,
  ]);

  // Fetch active multi-slot ads & videotrons whenever room changes (deferred until setup menu opens)
  useEffect(() => {
    if (!engineWanted) return;
    let active = true;
    void fetchAdSlots(roomCode || undefined).then((list) => {
      if (active) setAdSlots(list);
    });
    return () => {
      active = false;
    };
  }, [engineWanted, roomCode]);

  const finishDay = useCallback(() => {
    const profile = ROLES_BY_ID[role];
    const completedCount = missions.filter((m) => m.completed).length;
    const julidTalked = Object.keys(flags.talkedTo).filter(
      (id) => id !== 'mba_sri' && id !== 'cak_madura' && id !== 'pak_rt'
    ).length;

    let titleEarned = profile.dayTitles.mid;
    if (ghibah >= 65) titleEarned = profile.dayTitles.ghibah;
    else if (guyub >= 78 && completedCount >= 3) titleEarned = profile.dayTitles.high;
    else if (completedCount === 0) titleEarned = profile.dayTitles.low;

    const currentMonth = getMonthFromDay(day);
    const shouldDeductMonthly = day % 30 === 0 && duesPaidMonth < currentMonth;
    const rtDuesDeducted = shouldDeductMonthly ? calculateMonthlyRtDues(dompet) : 0;
    const finalDompet = Math.max(0, dompet - rtDuesDeducted);
    const finalKas = kasRT01 + rtDuesDeducted;
    const nextDuesPaidMonth = shouldDeductMonthly ? currentMonth : duesPaidMonth;
    if (shouldDeductMonthly) {
      setDompet(finalDompet);
      setKasRT01(finalKas);
      setDuesPaidMonth(nextDuesPaidMonth);
    }

    const note =
      rtDuesDeducted > 0
        ? `Akhir Bulan ${currentMonth}: uang saku otomatis dipotong 10% (${formatRupiah(rtDuesDeducted)}) untuk Kas RT.`
        : completedCount >= 3
          ? `Warga ${activeRoomDisplayNameRef.current || 'kampung'} salut dengan kontribusimu hari ini!`
          : ghibah >= 55
            ? 'Hati-hati, nama kamu lagi hangat dibahas di Grup WA ibu-ibu.'
            : 'Besok sempatkan kerja bakti, bangun fasilitas, dan ronda bareng Pak Ja’i ya.';

    const nextSave: SavedProgress = {
      role,
      appearance,
      playerName: playerName.trim(),
      day: day + 1,
      guyub,
      ghibah,
      dompet: finalDompet,
      kasRT01: finalKas,
      totalMissionsDone: totalStatsRef.current.missions + completedCount,
      totalJulidSurvived: totalStatsRef.current.julid + julidTalked,
      duesPaidMonth: nextDuesPaidMonth,
    };
    totalStatsRef.current = {
      missions: nextSave.totalMissionsDone,
      julid: nextSave.totalJulidSurvived,
    };
    writeSave(nextSave);
    setSaved(nextSave);
    if (authTokenRef.current) {
      void saveCloudProfile(authTokenRef.current, nextSave);
    }

    setSummaryData({
      day,
      role,
      titleEarned,
      missionsCompleted: completedCount,
      missionsTotal: missions.length,
      julidTalked,
      guyub,
      ghibah,
      dompet: finalDompet,
      kasRT01: finalKas,
      gotCleanPct,
      note,
      rtDuesDeducted,
    });
    setPhoneOpen(false);
    setDialogue(null);
    setMiniGame(null);
    setScreen('summary');
  }, [role, appearance, playerName, missions, flags.talkedTo, ghibah, guyub, day, dompet, kasRT01, gotCleanPct, duesPaidMonth]);

  // Persist damaged public facilities locally
  useEffect(() => {
    try {
      localStorage.setItem(DAMAGE_STORAGE_KEY, JSON.stringify(damagedFacilities));
    } catch {
      // ignore
    }
  }, [damagedFacilities]);

  // Countdown timer to automatically reopen Warung Mba Sri once closure expires
  useEffect(() => {
    if (warungClosedUntil === null) return;
    setNowTick(Date.now());
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowTick(now);
      if (now >= warungClosedUntil) {
        setWarungClosedUntil(null);
        showToast({
          title: 'Warung Mba Sri buka lagi',
          body: 'Situasi sudah agak tenang, warga bisa belanja lagi.',
          tone: 'good',
        });
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [warungClosedUntil, showToast]);

  const isRawan = threatNeglectStreak >= 2;
  const warungClosed = warungClosedUntil !== null && nowTick < warungClosedUntil;
  const warungRemainingSec = warungClosedUntil
    ? Math.max(0, Math.ceil((warungClosedUntil - nowTick) / 1000))
    : 0;
  const hasSecurityAlert = isRawan || warungClosed || stolenProps.length > 0;

  // Real-world local clock, live prayer schedule & weather sync for the selected region coordinates
  useEffect(() => {
    if (!engineWanted) return;
    let active = true;
    const coords = { lat: regionKeyLat, lon: regionKeyLon };
    const fallbackTz = inferTimeZoneFromCoords(regionKeyLat, regionKeyLon);
    // Immediately snap clock to the newly selected region's inferred timezone while live data loads
    setMinutes(getDinoyoNow(Date.now(), fallbackTz).minutes);
    const loadEnv = async () => {
      const wInfo = await fetchDinoyoWeather(coords);
      if (!active) return;
      setWeather(wInfo);
      if (wInfo.timezone) {
        setMinutes(getDinoyoNow(Date.now(), wInfo.timezone).minutes);
      }
      const sched = await fetchDinoyoPrayerSchedule(coords, wInfo.timezone || fallbackTz);
      if (!active) return;
      setPrayerSchedule(sched);
    };
    loadEnv();
    const weatherId = window.setInterval(async () => {
      const wInfo = await fetchDinoyoWeather(coords, { forceRefresh: true });
      if (active) setWeather(wInfo);
    }, OPEN_METEO_REFRESH_MS);
    return () => {
      active = false;
      window.clearInterval(weatherId);
    };
  }, [engineWanted, regionKeyLat, regionKeyLon]);

  // Sync audio rain ambience to real local weather & mute state
  useEffect(() => {
    const isRain = screen === 'playing' && (weather.condition === 'hujan' || weather.condition === 'deras');
    audio.setRainAmbient(isRain && !muted, weather.condition === 'deras');
  }, [screen, weather.condition, muted]);

  // Keep game clock locked 1:1 to selected region's real local time & trigger Adzan reminders
  useEffect(() => {
    const syncClock = () => {
      const now = getDinoyoNow(Date.now(), activeTimeZone);
      setMinutes((prev) => (prev === now.minutes ? prev : now.minutes));
      const matched = getMatchingAdzan(now.minutes, prayerSchedule);
      if (matched) {
        const key = `${activeCoordKey}_${now.dateKey}_${matched}`;
        if (!sentAdzanKeysRef.current.has(key)) {
          sentAdzanKeysRef.current.add(key);
          const timeStr = prayerSchedule[matched];
          if (screen === 'playing') {
            audio.playAdzanChime();
            setAdzanBanner({ name: matched, timeStr });
            if (adzanBannerTimerRef.current) window.clearTimeout(adzanBannerTimerRef.current);
            adzanBannerTimerRef.current = window.setTimeout(() => setAdzanBanner(null), 16000);
            setMessages((prev) => [
              {
                id: `adzan_${key}_${Date.now()}`,
                sender: 'Masjid Kampung',
                senderRole: `Jadwal Adzan ${activeTzLabel}`,
                channel: 'grup_rt',
                timeText: timeStr,
                text: `Allahu Akbar... Telah masuk waktu adzan ${matched} (${timeStr} ${activeTzLabel}) untuk wilayah ${activeRoomDisplayNameRef.current || 'sekitarmu'}.`,
                unread: true,
              },
              ...prev,
            ]);
          }
        }
      }
    };
    syncClock();
    const id = window.setInterval(syncClock, 5000);
    return () => window.clearInterval(id);
  }, [prayerSchedule, screen, activeTimeZone, activeTzLabel, activeCoordKey]);

  const nextAdzan = useMemo(
    () => getNextAdzan(minutes, prayerSchedule),
    [minutes, prayerSchedule]
  );

  const trafficInfo = useMemo(
    () => getTrafficScheduleInfo(minutes, weather.condition),
    [minutes, weather.condition]
  );

  // Trigger realistic public facility damage helper
  const triggerRandomFacilityDamage = useCallback(
    (forcedCause?: string, preferredId?: DamageableFacilityId, maxCap = 2) => {
      const pool: Array<{
        id: DamageableFacilityId;
        label: string;
        available: boolean;
        causes: string[];
        repairCost: number;
      }> = [
        {
          id: 'poskamling',
          label: 'Poskamling RT',
          available: worldFacilities.hasPoskamling,
          causes: ['atap bocor kena angin hujan', 'pagar kayu lapuk', 'korsleting stopkontak'],
          repairCost: 15000,
        },
        {
          id: 'musala',
          label: 'Masjid / Musala',
          available: worldFacilities.hasMusala,
          causes: ['speaker luar mati mendadak', 'kipas angin macet', 'talang air mampet'],
          repairCost: 20000,
        },
        {
          id: 'warung_sri',
          label: 'Warung Mba Sri',
          available: worldFacilities.hasWarung,
          causes: ['kanopi terpal robek diterpa angin', 'meja kayu goyang', 'lampu neon mati'],
          repairCost: 12000,
        },
        {
          id: 'balai_rt',
          label: 'Balai RT',
          available: worldFacilities.hasBalaiRt,
          causes: ['meja karambol retak', 'engsel pintu rusak', 'plafon rembes hujan'],
          repairCost: 18000,
        },
        {
          id: 'lampu_gang',
          label: 'Lampu Gang',
          available: worldFacilities.roadCount > 0,
          causes: ['bohlam putus korsleting', 'kabel terkelupas kena ranting pohon'],
          repairCost: 10000,
        },
        {
          id: 'got_1',
          label: 'Saluran Got',
          available: worldFacilities.roadCount > 0,
          causes: ['tutup beton got ambles', 'drainase tersumbat sampah & lumpur'],
          repairCost: 12000,
        },
      ];

      setDamagedFacilities((prev) => {
        if (prev.length >= maxCap) return prev;
        const already = new Set(prev.map((d) => d.id));
        const eligible = pool.filter((p) => p.available && !already.has(p.id));
        if (eligible.length === 0) return prev;
        const preferred = preferredId
          ? eligible.find((p) => p.id === preferredId)
          : undefined;
        const picked = preferred ?? eligible[Math.floor(Math.random() * eligible.length)];
        const isRain = weather.condition === 'hujan' || weather.condition === 'deras';
        const cause =
          forcedCause ||
          (isRain && picked.causes[0]
            ? `${picked.causes[0]} (cuaca ${weather.label.toLowerCase()})`
            : picked.causes[Math.floor(Math.random() * picked.causes.length)]);
        const entry: FacilityDamage = {
          id: picked.id,
          label: picked.label,
          cause,
          repairCost: picked.repairCost,
          damagedAt: Date.now(),
        };
        const timeStr = formatClock(getDinoyoNow(Date.now(), activeTimeZoneRef.current).minutes);
        audio.playWaNotification();
        showToast({
          title: `Fasilitas rusak: ${picked.label}`,
          body: `${cause}. Dekati & ketuk Perbaiki!`,
          tone: 'warn',
        });
        setMessages((msgs) => [
          {
            id: `dmg_${picked.id}_${Date.now()}`,
            sender: 'Pak RT',
            senderRole: 'Laporan Warga',
            channel: 'grup_rt',
            timeText: timeStr,
            text: `Mohon perhatian warga: ${picked.label} dilaporkan rusak karena ${cause}. Siapa dekat bisa bantu perbaiki ya!`,
            unread: true,
          },
          ...msgs,
        ]);
        return [...prev, entry];
      });
    },
    [worldFacilities, weather.condition, weather.label, showToast]
  );

  // Periodic realistic facility wear-and-tear / weather damage
  useEffect(() => {
    if (screen !== 'playing') return;
    const isRain = weather.condition === 'hujan' || weather.condition === 'deras';
    const intervalMs = isRain ? 70000 : 115000;
    const firstTimer = window.setTimeout(() => {
      triggerRandomFacilityDamage();
    }, 38000);
    const repeatTimer = window.setInterval(() => {
      triggerRandomFacilityDamage();
    }, intervalMs);
    return () => {
      window.clearTimeout(firstTimer);
      window.clearInterval(repeatTimer);
    };
  }, [screen, weather.condition, triggerRandomFacilityDamage]);

  // Stamina drain when sprinting & gentle regen when walking
  useEffect(() => {
    if (screen !== 'playing') return;
    const id = window.setInterval(() => {
      setStamina((prev) => clamp(prev + (telemetry.sprinting ? -6 : 2.5), 5, 100));
    }, 450);
    return () => window.clearInterval(id);
  }, [screen, telemetry.sprinting]);

  // Contextual WA message triggers!
  const pushWaMessage = useCallback(
    (msg: PhoneMessage, noticeTitle: string) => {
      setMessages((prev) => [msg, ...prev]);
      setPhoneAlertPulse(true);
      audio.playWaNotification();
      showToast({ title: noticeTitle, body: msg.text, tone: 'wa' });
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = window.setTimeout(() => setPhoneAlertPulse(false), 6000);
    },
    [showToast]
  );

  // Reconcile missions dynamically whenever facilities or role change (preserve completed progress!)
  useEffect(() => {
    setMissions((prev) => {
      const prevById = new Map(prev.map((m) => [m.id, m]));
      const nextList = createDailyMissions(role, worldFacilities).map((m) => {
        const existing = prevById.get(m.id);
        return existing ? { ...m, progress: existing.progress, completed: existing.completed } : m;
      });
      return nextList;
    });

    if (screen !== 'playing') {
      prevFacilitiesRef.current = worldFacilities;
      return;
    }

    const prevF = prevFacilitiesRef.current;
    prevFacilitiesRef.current = worldFacilities;

    const unlockNotice = (title: string, body: string, bonus: MetricDelta) => {
      applyDelta(bonus);
      audio.playCoin();
      showToast({ title, body, tone: 'good' });
    };

    if (prevF.roadCount === 0 && worldFacilities.roadCount > 0) {
      unlockNotice(
        'Gang pertama terbentuk!',
        'Sekarang bangun Poskamling, Warung, & Masjid sesuai arahan Pak RT.',
        { guyub: 10, kasRT01: 15000 }
      );
    } else if (!prevF.hasWarung && worldFacilities.hasWarung) {
      unlockNotice(
        'Warung warga berdiri!',
        role === 'bapak'
          ? 'Tugas beli gas LPG 3 kg sekarang terbuka!'
          : role === 'anak'
            ? 'Tugas beli kecap manis sekarang terbuka!'
            : 'Warga sekarang bisa jajan & ngopi di Warung.',
        { guyub: 12, kasRT01: 15000 }
      );
    } else if (!prevF.hasPoskamling && worldFacilities.hasPoskamling) {
      unlockNotice(
        'Poskamling RT berdiri!',
        'Tugas ronda malam & pukul kentongan sekarang terbuka!',
        { guyub: 12, kasRT01: 15000 }
      );
    } else if (!prevF.hasMusala && worldFacilities.hasMusala) {
      unlockNotice(
        'Masjid / Musala berdiri!',
        'Suasana Gang Masjid makin adem & kegiatan warga terbuka.',
        { guyub: 14, kasRT01: 20000 }
      );
    } else if (!prevF.hasPlayerHome && worldFacilities.hasPlayerHome) {
      unlockNotice(
        'Rumah Anda berdiri!',
        'Alamat pulang, pasang LPG, jemuran & paket COD kini aktif.',
        { guyub: 10, kasRT01: 10000 }
      );
    } else if (!prevF.hasGapura && worldFacilities.hasGapura) {
      unlockNotice(
        'Gapura merah-putih terpasang!',
        `Pintu masuk kampung ${activeRoomDisplayNameRef.current || 'kita'} makin gagah!`,
        { guyub: 14, kasRT01: 20000 }
      );
    } else if (!prevF.hasBalaiRt && worldFacilities.hasBalaiRt) {
      unlockNotice(
        'Balai RT berdiri!',
        'Masuk ke Balai RT untuk main Karambol & Catur bareng warga atau bot!',
        { guyub: 18, kasRT01: 25000 }
      );
    }
  }, [role, worldFacilities, screen, applyDelta, showToast]);

  // Keep latest threat & traffic event handlers on refs so mounted Three.js engine never holds stale closures
  useEffect(() => {
    const stolenLabels: Record<'paket_cod' | 'jemuran' | 'motor_1' | 'motor_2', string> = {
      paket_cod: 'Paket COD',
      jemuran: 'Jemuran Baju',
      motor_1: 'Motor Matic Merah',
      motor_2: 'Motor Matic Biru',
    };

    onThreatEventRef.current = (ev: ThreatEventPayload) => {
      const timeStr = formatClock(minutes);
      const isMaling = ev.kind === 'maling';
      if (ev.type === 'spawned') {
        audio.playWaNotification();
        setPhoneAlertPulse(true);
        showToast({
          title: isMaling ? 'Waspada Maling!' : 'Preman Berulah!',
          body: isMaling
            ? 'Kejar pakai Pukul/Sleding! Jika lolos: uang, Kas RT, atau barang warga bisa raib.'
            : 'Amankan pakai Pukul/Sleding! Jika dibiarkan: Julid naik & Warung Mba Sri tutup sementara.',
          tone: 'warn',
        });
        setMessages((prev) => [
          {
            id: `threat_${Date.now()}_${Math.random()}`,
            sender: 'Pak RT',
            senderRole: 'Keamanan Warga',
            channel: 'grup_rt',
            timeText: timeStr,
            text: isMaling
              ? `Darurat! Ada maling berkeliaran di ${activeRoomDisplayNameRef.current || 'kampung'}. Segera kejar pakai Pukul atau Sleding agar uang, Kas RT, & barang warga tidak digasak!`
              : 'Info ronda! Ada preman berulah di kampung. Cepat amankan pakai Pukul atau Sleding supaya warga tenang & Warung Mba Sri tetap buka!',
            unread: true,
          },
          ...prev,
        ]);
      } else if (ev.type === 'hit') {
        audio.playHit(Boolean(ev.heavy));
      } else if (ev.type === 'defeated') {
        const reward = ev.reward ?? (isMaling ? 25000 : 35000);
        const hadAlert = threatNeglectStreak >= 2 || stolenProps.length > 0 || warungClosedUntil !== null;
        setThreatNeglectStreak(0);
        setStolenProps([]);
        setWarungClosedUntil(null);
        audio.playCoin();
        applyDelta({ guyub: 10, dompet: reward, kasRT01: 10000 });
        showToast({
          title: isMaling ? 'Mantap! Maling diamankan' : 'Mantap! Preman mundur',
          body: hadAlert
            ? `Hadiah +${formatRupiah(reward)} · Status Rawan dicabut, barang warga & Warung Mba Sri pulih!`
            : `Hadiah +${formatRupiah(reward)} · Guyub +10 · Kas RT +Rp 10rb`,
          tone: 'good',
        });
        setMessages((prev) => [
          {
            id: `threat_ok_${Date.now()}_${Math.random()}`,
            sender: 'Pak Jai',
            senderRole: 'Ketua Ronda',
            channel: 'grup_rt',
            timeText: timeStr,
            text: hadAlert
              ? `Mantap pol! ${isMaling ? 'Maling' : 'Preman'} berhasil diamankan. Barang warga kembali, Warung Mba Sri buka lagi, & status RAWAN dicabut. Apresiasi ${formatRupiah(reward)}!`
              : isMaling
                ? `Terima kasih! Maling berhasil diamankan. Warga dapat apresiasi ${formatRupiah(reward)}.`
                : `Joss tenan! Preman berhasil dilumpuhkan. Apresiasi ${formatRupiah(reward)} & guyub naik!`,
            unread: true,
          },
          ...prev,
        ]);
      } else if (ev.type === 'escaped') {
        const nextStreak = threatNeglectStreak + 1;
        setThreatNeglectStreak(nextStreak);
        setPhoneAlertPulse(true);

        const impactParts: string[] = [];
        const waDetails: string[] = [];
        const becameRawan = nextStreak >= 2;
        const gPenalty = isMaling ? (becameRawan ? -6 : -4) : becameRawan ? -7 : -5;
        let dDelta = 0;
        let kDelta = 0;
        let ghDelta = 0;

        if (isMaling) {
          const lossSteps = [15000, 20000, 25000, 30000];
          const loss = lossSteps[Math.floor(Math.random() * lossSteps.length)];
          if (dompet >= loss && Math.random() < 0.55) {
            dDelta = -loss;
            impactParts.push(`Dompet -${formatRupiah(loss)}`);
            waDetails.push(`uang dompet raib ${formatRupiah(loss)}`);
          } else {
            const actualKasLoss = Math.min(kasRT01, loss);
            kDelta = -actualKasLoss;
            if (actualKasLoss > 0) {
              impactParts.push(`Kas RT -${formatRupiah(actualKasLoss)}`);
              waDetails.push(`Kas RT berkurang ${formatRupiah(actualKasLoss)}`);
            }
          }

          const propCandidates: Array<'paket_cod' | 'jemuran' | 'motor_1' | 'motor_2'> = [];
          if (!paketTaken && !overrides.prop_paket_cod?.demolished && !stolenProps.includes('paket_cod')) {
            propCandidates.push('paket_cod');
          }
          if (!jemuranDone && !overrides.prop_jemuran?.demolished && !stolenProps.includes('jemuran')) {
            propCandidates.push('jemuran');
          }
          if (worldFacilities.hasPoskamling && !overrides.prop_motor_1?.demolished && !stolenProps.includes('motor_1')) {
            propCandidates.push('motor_1');
          }
          if (worldFacilities.hasWarung && !overrides.prop_motor_2?.demolished && !stolenProps.includes('motor_2')) {
            propCandidates.push('motor_2');
          }
          if (propCandidates.length > 0) {
            const pickedProp = propCandidates[Math.floor(Math.random() * propCandidates.length)];
            setStolenProps((prev) => (prev.includes(pickedProp) ? prev : [...prev, pickedProp]));
            impactParts.push(`${stolenLabels[pickedProp]} hilang`);
            waDetails.push(`${stolenLabels[pickedProp]} ikut digasak sementara`);
          }
        } else {
          ghDelta = becameRawan ? 12 : 8;
          impactParts.push(`Julid +${ghDelta}`);
          waDetails.push(`warga heboh & Julid naik +${ghDelta}`);
          if (worldFacilities.hasWarung) {
            const until = Date.now() + 3 * 60 * 1000;
            setWarungClosedUntil(until);
            setNowTick(Date.now());
            impactParts.push('Warung tutup 3 mnt');
            waDetails.push('Warung Mba Sri tutup sementara (3 menit) karena takut');
          }
        }

        impactParts.push(`Guyub ${gPenalty}`);
        if (becameRawan) {
          impactParts.push(`RAWAN x${nextStreak}`);
        }

        applyDelta({ guyub: gPenalty, ghibah: ghDelta, dompet: dDelta, kasRT01: kDelta });

        showToast({
          title: isMaling ? 'Maling kabur! Ada kerugian' : 'Preman pergi! Warga resah',
          body: `${impactParts.join(' · ')}. Amankan ancaman berikutnya untuk pulih!`,
          tone: 'warn',
        });

        const newMsgs: PhoneMessage[] = [
          {
            id: `threat_esc_${Date.now()}_${Math.random()}`,
            sender: isMaling ? 'Pak Jai' : 'Bu Nora',
            senderRole: isMaling ? 'Ketua Ronda' : 'Warga',
            channel: 'grup_rt',
            timeText: timeStr,
            text: isMaling
              ? `Aduh, maling lolos! Dampak: ${waDetails.join(', ')}. Guyub turun ${Math.abs(gPenalty)}. Segera amankan maling/preman berikutnya supaya barang kembali!`
              : `Gawat rek, preman dibiarkan pergi! ${waDetails.join(', ')}. Tolong lebih sigap ya warga!`,
            unread: true,
          },
        ];

        if (becameRawan) {
          newMsgs.unshift({
            id: `rawan_${Date.now()}_${Math.random()}`,
            sender: 'Pak RT',
            senderRole: 'Teguran Resmi',
            channel: 'grup_rt',
            timeText: timeStr,
            text: `TEGURAN PAK RT: Gangguan keamanan dibiarkan ${nextStreak}x berturut-turut! Status kampung kini RAWAN (ancaman lebih cepat, lampu gang rawan padam, & harga Warung +Rp 5.000 selama Rawan). Tangkap maling/preman untuk memulihkan!`,
            unread: true,
          });
        }

        setMessages((prev) => [...newMsgs, ...prev]);

        // Escalated damage: prioritize Lampu Gang when RAWAN
        triggerRandomFacilityDamage(
          isMaling ? 'dirusak maling saat kabur' : 'dirusak ulah preman',
          becameRawan ? 'lampu_gang' : undefined,
          becameRawan ? 3 : 2
        );
      }
    };

    onTrafficEventRef.current = (ev: TrafficEventPayload) => {
      const isCar = ev.vehicle === 'mobil';
      if (ev.type === 'near_miss') {
        audio.playHorn(isCar);
      } else {
        audio.playHorn(isCar);
        audio.playHit(true);
        const penalty = isCar ? 10000 : 5000;
        setStamina((s) => clamp(s - (isCar ? 24 : 15), 5, 100));
        setDompet((d) => Math.max(0, d - penalty));
        showToast({
          title: isCar ? 'Aduh! Tertabrak mobil!' : 'Aduh! Terserempet motor!',
          body: `Hati-hati di jalan raya! Stamina turun & biaya urut -${formatRupiah(penalty)}.`,
          tone: 'warn',
        });
      }
    };
  }, [
    minutes,
    threatNeglectStreak,
    stolenProps,
    warungClosedUntil,
    dompet,
    kasRT01,
    paketTaken,
    jemuranDone,
    overrides,
    worldFacilities.hasPoskamling,
    worldFacilities.hasWarung,
    applyDelta,
    showToast,
    triggerRandomFacilityDamage,
  ]);

  useEffect(() => {
    if (screen !== 'playing') return;

    // 1. Contextual Pak RT construction guidance WA (fires once per missing step)
    const guidance = getPakRtGuidanceWa(worldFacilities, formatClock(minutes));
    if (guidance && minutes >= 7 * 60 + 25 && !sentWaKeysRef.current.has(guidance.key)) {
      sentWaKeysRef.current.add(guidance.key);
      pushWaMessage(guidance.message, 'WA · Pak RT');
    }

    // 2. Role errand WA — ONLY fires once the required facility actually exists!
    if (minutes >= 7 * 60 + 45 && !flags.roleWaTriggered) {
      const msg = getRoleWaMessage(role, formatClock(minutes), worldFacilities);
      if (msg) {
        setFlags((f) => ({ ...f, roleWaTriggered: true }));
        pushWaMessage(msg, `WA · ${msg.sender}`);
      }
    }

    // 2b. Build commission WA (requesting user to build house/Indomaret/ruko/billboard for allowance!)
    if (minutes >= 8 * 60 + 20) {
      const commission = getBuildCommissionWa(worldFacilities, formatClock(minutes), sentWaKeysRef.current);
      if (commission) {
        sentWaKeysRef.current.add(commission.key);
        pushWaMessage(commission.message, `WA · ${commission.message.sender}`);
      }
    }

    // 3. Afternoon Grup WA RT gossip reaction (adapts to world & ghibah level)
    if (minutes >= 15 * 60 + 10 && !flags.afternoonGossipSent) {
      setFlags((f) => ({ ...f, afternoonGossipSent: true }));
      const msg = createAfternoonGossipWa(role, flags.gotDone, formatClock(minutes), worldFacilities, ghibah);
      pushWaMessage(msg, 'Grup WA RT');
    }

    // 4. Night ronda announcement (adapts to whether Poskamling exists)
    if (minutes >= 18 * 60 + 10 && !flags.nightWaSent) {
      setFlags((f) => ({ ...f, nightWaSent: true }));
      const msg = createNightRondaWa(formatClock(minutes), worldFacilities);
      pushWaMessage(msg, 'Grup WA RT');
    }
  }, [
    screen,
    minutes,
    role,
    worldFacilities,
    ghibah,
    flags.roleWaTriggered,
    flags.afternoonGossipSent,
    flags.nightWaSent,
    flags.gotDone,
    pushWaMessage,
  ]);

  const startDay = useCallback(
    (nextRole: RoleId, startDayNum: number, keepProgress?: SavedProgress) => {
      const displayName = playerName.trim() || keepProgress?.playerName?.trim() || '';
      if (!displayName) {
        showToast({
          title: 'Nama wajib diisi',
          body: 'Tulis nama panggilanmu dulu sebelum masuk ke kampung.',
          tone: 'warn',
        });
        return;
      }
      if (!roomCode.trim()) {
        showToast({
          title: 'Lokasi belum dipilih',
          body: 'Pilih lokasi yang sudah ada atau buat lokasi baru terlebih dahulu.',
          tone: 'warn',
        });
        return;
      }
      audio.unlock();
      const resolvedAppearance = keepProgress?.appearance ?? appearance;
      const selectedCustomMeta =
        resolvedAppearance.modelPreset === CUSTOM_GLB_PRESET_ID
          ? getCachedCustomGlbById(resolvedAppearance.customGlbId)
          : null;
      const personaWallet = selectedCustomMeta
        ? getCustomGlbStartingWallet(selectedCustomMeta, resolvedAppearance.customParts)
        : null;
      const playableRole: RoleId = personaWallet
        ? personaWallet.roleId
        : nextRole === 'pak_rt'
          ? 'bapak'
          : nextRole;
      const prof = ROLES_BY_ID[playableRole];
      setRole(playableRole);
      setDay(startDayNum);
      setMinutes(getDinoyoNow(Date.now(), activeTimeZoneRef.current).minutes);
      setGuyub(keepProgress ? keepProgress.guyub : 55);
      setGhibah(keepProgress ? keepProgress.ghibah : 15);
      const founderBonus = pendingFounderBonusRef.current;
      pendingFounderBonusRef.current = 0;
      const baseStartWallet = personaWallet ? personaWallet.startWallet : prof.startWallet;
      const startWalletAmount = (keepProgress ? keepProgress.dompet : baseStartWallet) + founderBonus;
      setDompet(startWalletAmount);
      setKasRT01(keepProgress ? keepProgress.kasRT01 : 85000);
      setStamina(100);
      setGotCleaned([false, false, false]);
      setRondaVisited([false, false]);
      setJemuranDone(false);
      setPaketTaken(false);
      setLampuDone(false);
      setThreatNeglectStreak(0);
      setStolenProps([]);
      setWarungClosedUntil(null);
      setShowSecurityInfo(false);
      setFlags(initialFlags());
      setDuesPaidMonth(keepProgress?.duesPaidMonth ?? 0);
      sentWaKeysRef.current = new Set();
      prevFacilitiesRef.current = worldFacilities;
      setMissions(createDailyMissions(playableRole, worldFacilities));
      setMessages(createInitialGroupWa('07:05'));
      setPhoneOpen(false);
      setDialogue(null);
      setMiniGame(null);
      setSummaryData(null);
      engineRef.current?.resetPlayerPosition();
      if (keepProgress?.playerName && !playerName.trim()) {
        setPlayerName(keepProgress.playerName);
      }
      const nextAppearance = keepProgress?.appearance ?? appearance;
      if (keepProgress?.appearance) {
        setAppearance(keepProgress.appearance);
        saveAppearance(keepProgress.appearance);
      } else {
        saveAppearance(appearance);
      }
      const cleanRoom = sanitizeRoomCode(roomCode);
      setRoomCode(cleanRoom);
      saveRoomCode(cleanRoom);
      mpRef.current?.joinRoom({
        room: cleanRoom,
        clientId: clientIdRef.current,
        name: displayName,
        role: playableRole,
        appearance: nextAppearance,
        x: 0,
        z: 4.5,
        yaw: Math.PI,
      });
      setScreen('playing');
      setMapInitialTarget(null);
      setFullMapOpen(false);
      const selectedRoomInfo = rooms.find((r) => r.code === cleanRoom);
      showToast({
        title: `Hari ${startDayNum} · ${displayName}`,
        body: `Modal uang saku ${formatRupiah(startWalletAmount)} · ${getRoomDisplayName(cleanRoom, selectedRoomInfo?.displayName)}`,
        tone: 'info',
      });
    },
    [playerName, appearance, roomCode, rooms, worldFacilities, showToast]
  );

  const scheduleCloudProfileSync = useCallback(
    (overridesPatch: { role?: RoleId; appearance?: CharacterAppearance; playerName?: string }) => {
      const token = authTokenRef.current;
      if (!token) return;
      if (cloudSyncTimerRef.current) {
        window.clearTimeout(cloudSyncTimerRef.current);
      }
      cloudSyncTimerRef.current = window.setTimeout(() => {
        const currentToken = authTokenRef.current;
        if (!currentToken) return;
        const base: SavedProgress = saved ?? {
          playerName: playerName.trim(),
          role,
          appearance,
          day,
          guyub,
          ghibah,
          dompet,
          kasRT01,
          totalMissionsDone: totalStatsRef.current.missions,
          totalJulidSurvived: totalStatsRef.current.julid,
          duesPaidMonth,
        };
        const nextProgress: SavedProgress = {
          ...base,
          playerName: (overridesPatch.playerName ?? base.playerName ?? playerName).trim(),
          role: overridesPatch.role ?? base.role,
          appearance: overridesPatch.appearance ?? base.appearance ?? appearance,
        };
        void saveCloudProfile(currentToken, nextProgress);
      }, 650);
    },
    [saved, playerName, role, appearance, day, guyub, ghibah, dompet, kasRT01, duesPaidMonth]
  );

  const handleGoogleCredential = useCallback(
    async (credential: string) => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        const session = await loginWithGoogleCredential(credential);
        authTokenRef.current = session.token;
        setApiAuthToken(session.token);
        setAuthToken(session.token);
        setAuthUser(session.user);
        if (session.progress) {
          const safeRole: RoleId =
            session.progress.role && session.progress.role in ROLES_BY_ID
              ? session.progress.role === 'pak_rt'
                ? 'bapak'
                : session.progress.role
              : 'bapak';
          const safeApp = session.progress.appearance
            ? sanitizeAppearance(session.progress.appearance, safeRole)
            : getDefaultAppearanceForRole(safeRole);
          const hydrated: SavedProgress = {
            ...session.progress,
            role: safeRole,
            appearance: safeApp,
          };
          setSaved(hydrated);
          writeSave(hydrated);
          setRole(safeRole);
          setAppearance(safeApp);
          saveAppearance(safeApp);
          if (hydrated.playerName.trim()) {
            setPlayerName(hydrated.playerName.trim());
          } else if (session.user.name.trim()) {
            setPlayerName(session.user.name.trim());
          }
          totalStatsRef.current = {
            missions: hydrated.totalMissionsDone ?? 0,
            julid: hydrated.totalJulidSurvived ?? 0,
          };
          showToast({
            title: `Selamat datang kembali, ${session.user.name}`,
            body: `Progres cloud Hari ${hydrated.day} siap dilanjutkan.`,
            tone: 'good',
          });
        } else {
          if (!playerName.trim() && session.user.name.trim()) {
            setPlayerName(session.user.name.trim());
          }
          showToast({
            title: `Masuk sebagai ${session.user.email}`,
            body: 'Progres & karaktermu akan tersimpan otomatis ke cloud.',
            tone: 'good',
          });
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Gagal masuk dengan Google.');
      } finally {
        setAuthBusy(false);
      }
    },
    [playerName, showToast]
  );

  const handleLogoutGoogle = useCallback(() => {
    const token = authTokenRef.current;
    authTokenRef.current = null;
    setApiAuthToken(null);
    setAuthToken(null);
    setAuthUser(null);
    setAuthError(null);
    setProposeMode(false);
    setDemolishMode(false);
    setEditingBuilding(null);
    setDemolishTarget(null);
    if (cloudSyncTimerRef.current) {
      window.clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = null;
    }
    try {
      window.google?.accounts?.id?.disableAutoSelect();
    } catch {
      // ignore
    }
    if (token) {
      void logoutCloudSession(token);
    }
    showToast({
      title: 'Keluar dari akun Google',
      body: 'Kamu tetap bisa main dalam mode tamu.',
      tone: 'info',
    });
  }, [showToast]);

  const handleRetryAuthConfig = useCallback(() => {
    setAuthConfigLoading(true);
    fetchAuthConfig()
      .then((cfg) => setAuthConfig(cfg))
      .finally(() => setAuthConfigLoading(false));
  }, []);

  const handleRefreshRooms = useCallback(() => {
    fetchRooms().then((list) => setRooms(list));
    fetchRoomDeleteRequests().then((list) => setRoomDeleteRequests(list));
  }, []);

  const handleSelectRoom = useCallback(
    (code: string) => {
      audio.unlock();
      audio.playTap();
      const clean = sanitizeRoomCode(code);
      roomCodeRef.current = clean;
      setRoomCode(clean);
      saveRoomCode(clean);
      const initialLw = loadLocalRoadWidths(clean);
      localRoadWidthsRef.current = initialLw;
      setLocalRoadWidths(initialLw);
      const selectedMeta = rooms.find((r) => r.code === clean);
      if (selectedMeta?.center) {
        try {
          localStorage.setItem(CENTER_STORAGE_KEY, JSON.stringify(selectedMeta.center));
        } catch {
          // ignore
        }
      }
      const initialBoundary = selectedMeta?.boundary;
      roomBoundaryRef.current = initialBoundary;
      setRoomBoundary(initialBoundary);
      const nextFounder = {
        name: selectedMeta?.createdBy,
        id: selectedMeta?.createdById,
      };
      roomFounderRef.current = nextFounder;
      setRoomFounder(nextFounder);
      setRoomLocalAnnouncement(selectedMeta?.localAnnouncement);
      engineRef.current?.setFounderId(nextFounder.id ?? null);
      engineRef.current?.updateBoundary(initialBoundary ?? null);
      Promise.all([
        selectedMeta?.center
          ? loadRealRoadsBase(selectedMeta.center)
          : Promise.resolve(rawMapDataRef.current),
        fetchCustomRoads(clean),
        fetchCustomBuildings(clean),
        fetchFacilityLevels(clean),
        fetchRoadWidths(clean),
      ]).then(([nextBase, nextRoads, nextBuildings, nextLevels, serverWidths]) => {
        if (sanitizeRoomCode(roomCodeRef.current) !== clean) return;
        const mergedWidths = serverWidths
          ? { ...loadLocalRoadWidths(clean), ...serverWidths }
          : loadLocalRoadWidths(clean);
        localRoadWidthsRef.current = mergedWidths;
        setLocalRoadWidths(mergedWidths);
        saveLocalRoadWidths(clean, mergedWidths);
        rawMapDataRef.current = nextBase;
        setRawMapData(nextBase);
        customRoadsRef.current = nextRoads;
        customBuildingsRef.current = nextBuildings;
        setCustomRoads(nextRoads);
        setCustomBuildings(nextBuildings);
        setFacilityLevels(nextLevels);
        const eng = engineRef.current;
        if (eng) {
          eng.updateFacilityLevels(nextLevels);
          eng.setFounderId(roomFounderRef.current.id ?? null);
          eng.updateBoundary(roomBoundaryRef.current ?? null);
          const mergedOv = {
            ...overridesRef.current,
            ...deriveOverridesFromCustomBuildings(nextBuildings),
          };
          const merged = mergeCustomBuildingsIntoMap(
            mergeCustomRoadsIntoMap(applyRoadWidthOverrides(nextBase, mergedWidths), nextRoads),
            nextBuildings
          );
          eng.updateMap(
            { ...merged, buildings: merged.buildings.filter((b) => !mergedOv[b.id]?.demolished) },
            mergedOv,
            Object.keys(mergedWidths)
          );
        }
      });
    },
    [rooms]
  );

  const handleCreateLocation = useCallback(
    async (input: {
      name: string;
      lat: number;
      lon: number;
      createdBy: string;
      boundary?: TerritoryPoint[];
    }): Promise<string | null> => {
      const res = await createNewRoom(input);
      if (!res.ok) return res.error;
      const newRoom = res.room;
      const initialBuildings = res.buildings ?? [];
      const nextBoundary =
        Array.isArray(newRoom.boundary) && newRoom.boundary.length >= 3
          ? newRoom.boundary
          : undefined;
      setRooms((prev) => [newRoom, ...prev.filter((r) => r.code !== newRoom.code)]);
      roomCodeRef.current = newRoom.code;
      setRoomCode(newRoom.code);
      saveRoomCode(newRoom.code);
      const newRoomWidths = loadLocalRoadWidths(newRoom.code);
      localRoadWidthsRef.current = newRoomWidths;
      setLocalRoadWidths(newRoomWidths);
      roomBoundaryRef.current = nextBoundary;
      setRoomBoundary(nextBoundary);
      const nextFounder = {
        name: newRoom.createdBy,
        id: newRoom.createdById ?? clientIdRef.current,
      };
      roomFounderRef.current = nextFounder;
      setRoomFounder(nextFounder);
      setRoomLocalAnnouncement(undefined);
      customRoadsRef.current = [];
      customBuildingsRef.current = initialBuildings;
      setCustomRoads([]);
      setCustomBuildings(initialBuildings);
      saveLocalCustomRoads([], newRoom.code);
      saveLocalCustomBuildings(initialBuildings, newRoom.code);
      setFacilityLevels({ ...DEFAULT_FACILITY_LEVELS });
      const freshBase = createEmptyMapDataset(newRoom.center);
      try {
        localStorage.setItem(CENTER_STORAGE_KEY, JSON.stringify(newRoom.center));
      } catch {
        // ignore
      }
      rawMapDataRef.current = freshBase;
      setRawMapData(freshBase);
      const pushWorldToEngine = (
        base: MapDataset,
        roads: CustomRoad[],
        buildings: CustomBuilding[]
      ) => {
        const eng = engineRef.current;
        if (!eng) return;
        const mergedOv = {
          ...overridesRef.current,
          ...deriveOverridesFromCustomBuildings(buildings),
        };
        const lw = localRoadWidthsRef.current;
        const merged = mergeCustomBuildingsIntoMap(
          mergeCustomRoadsIntoMap(applyRoadWidthOverrides(base, lw), roads),
          buildings
        );
        eng.updateMap(
          { ...merged, buildings: merged.buildings.filter((b) => !mergedOv[b.id]?.demolished) },
          mergedOv,
          Object.keys(lw)
        );
      };
      engineRef.current?.updateFacilityLevels({ ...DEFAULT_FACILITY_LEVELS });
      engineRef.current?.setFounderId(nextFounder.id ?? null);
      engineRef.current?.updateBoundary(nextBoundary ?? null);
      pushWorldToEngine(freshBase, [], initialBuildings);
      loadRealRoadsBase(newRoom.center).then((roadsBase) => {
        rawMapDataRef.current = roadsBase;
        setRawMapData(roadsBase);
        pushWorldToEngine(
          roadsBase,
          customRoadsRef.current,
          customBuildingsRef.current
        );
      });
      audio.playCoin();
      if (screen === 'title') {
        pendingFounderBonusRef.current += FOUNDER_STARTER_BONUS_RP;
      } else {
        applyDelta({ dompet: FOUNDER_STARTER_BONUS_RP });
      }
      showToast({
        title: `Lokasi dibuka! Bonus Pendiri +${formatRupiah(FOUNDER_STARTER_BONUS_RP)}`,
        body: 'Lencana Pendiri aktif, Balai RT sudah berdiri & kamu berhak mengatur batas wilayah.',
        tone: 'good',
      });
      return null;
    },
    [screen, showToast, applyDelta]
  );

  const handleUpdateBoundary = useCallback(
    async (nextBoundary: TerritoryPoint[] | null): Promise<string | null> => {
      const code = sanitizeRoomCode(roomCodeRef.current);
      const res = await updateRoomBoundary(nextBoundary, code, adminTokenRef.current ?? undefined);
      if (!res.ok) return res.error;
      const saved =
        Array.isArray(res.boundary) && res.boundary.length >= 3 ? res.boundary : undefined;
      roomBoundaryRef.current = saved;
      setRoomBoundary(saved);
      setRooms((prev) => prev.map((r) => (r.code === code ? { ...r, boundary: saved } : r)));
      engineRef.current?.updateBoundary(saved ?? null);
      showToast({
        title: saved ? 'Garis batas diperbarui' : 'Garis batas dihapus',
        body: saved
          ? `Pembangunan baru kini mengikuti batas wilayah (${saved.length} titik).`
          : 'Wilayah ini sekarang bebas tanpa garis batas.',
        tone: 'good',
      });
      return null;
    },
    [showToast]
  );

  const handlePostLocalAnnouncement = useCallback(
    async (text: string): Promise<string | null> => {
      const code = sanitizeRoomCode(roomCodeRef.current);
      const sender =
        playerName.trim() || (adminStatus.authenticated ? 'Pak Wali' : roomFounderRef.current.name || 'Pendiri');
      const res = await postRoomAnnouncement(text, sender, code, adminTokenRef.current ?? undefined);
      if (!res.ok) return res.error;
      setRoomLocalAnnouncement(res.announcement);
      setRooms((prev) =>
        prev.map((r) => (r.code === code ? { ...r, localAnnouncement: res.announcement } : r))
      );
      showToast({
        title: 'Pengumuman lokal terkirim',
        body: res.announcement.text,
        tone: 'good',
      });
      return null;
    },
    [playerName, adminStatus.authenticated, showToast]
  );

  const handleSubmitRoomDeleteRequest = useCallback(
    async (input: {
      roomCode: string;
      roomName: string;
      reason: string;
      submittedBy: string;
    }): Promise<string | null> => {
      const res = await submitRoomDeleteRequest(input);
      if (!res.ok) return res.error;
      setRoomDeleteRequests(res.requests);
      showToast({
        title: 'Pengajuan hapus terkirim',
        body: `Permintaan hapus ${input.roomName} menunggu persetujuan Pak Wali.`,
        tone: 'info',
      });
      return null;
    },
    [showToast]
  );

  const handleReviewRoomDeleteRequest = useCallback(
    async (
      requestId: string,
      action: 'approve' | 'reject',
      adminNote?: string
    ): Promise<string | null> => {
      if (!adminToken) return 'Masuk sebagai Pak Wali terlebih dahulu.';
      const res = await reviewRoomDeleteRequest(adminToken, requestId, action, adminNote);
      if (!res.ok) return res.error;
      setRoomDeleteRequests(res.requests);
      if (action === 'approve' && res.roomCode) {
        const deletedCode = res.roomCode;
        setRooms((prev) => prev.filter((r) => r.code !== deletedCode));
        if (roomCodeRef.current === deletedCode) {
          mpRef.current?.leaveRoom();
          setRoomCode('');
          setCustomRoads([]);
          setCustomBuildings([]);
          if (screen === 'playing') setScreen('title');
        }
        showToast({
          title: 'Lokasi dihapus',
          body: 'Pengajuan disetujui dan lokasi telah dihapus permanen.',
          tone: 'warn',
        });
      } else {
        showToast({
          title: 'Pengajuan ditolak',
          body: 'Lokasi tetap dipertahankan.',
          tone: 'info',
        });
      }
      return null;
    },
    [adminToken, screen, showToast]
  );

  const handleDirectDeleteRoom = useCallback(
    async (targetCode: string): Promise<string | null> => {
      if (!adminToken) return 'Masuk sebagai Admin terlebih dahulu.';
      const res = await deleteRoomAdmin(adminToken, targetCode);
      if (!res.ok) return res.error;
      setRoomDeleteRequests(res.requests);
      setRooms((prev) => prev.filter((r) => r.code !== targetCode));
      if (roomCodeRef.current === targetCode) {
        mpRef.current?.leaveRoom();
        setRoomCode('');
        setCustomRoads([]);
        setCustomBuildings([]);
        if (screen === 'playing') setScreen('title');
      }
      showToast({
        title: 'Lokasi dihapus Pak Wali',
        body: 'Lokasi berhasil dihapus permanen.',
        tone: 'warn',
      });
      return null;
    },
    [adminToken, screen, showToast]
  );

  // Lightweight fallback sync when user is not yet connected to a room WebSocket (e.g. TitleScreen)
  useEffect(() => {
    if (mpConnected) return;
    const timer = window.setInterval(() => {
      fetchAnnouncements().then((list) => {
        if (list.length === 0) {
          setAnnouncements([]);
          return;
        }
        setAnnouncements(list);
        let lastSeen = '';
        try {
          lastSeen = localStorage.getItem(SEEN_ANN_STORAGE_KEY) ?? '';
        } catch {
          // ignore
        }
        if (list[0].id !== lastSeen) {
          setHighlightAnnouncementId(list[0].id);
          setAnnouncementModalOpen(true);
        }
      });
    }, 20000);
    return () => window.clearInterval(timer);
  }, [mpConnected]);

  const handleDismissAnnouncement = useCallback(() => {
    setAnnouncementModalOpen(false);
    const latestId = announcements[0]?.id;
    if (latestId) {
      try {
        localStorage.setItem(SEEN_ANN_STORAGE_KEY, latestId);
      } catch {
        // ignore
      }
    }
  }, [announcements]);

  const handleCreateAnnouncement = useCallback(
    async (input: {
      title: string;
      body: string;
      priority: AnnouncementPriority;
    }): Promise<string | null> => {
      if (!adminToken) return 'Masuk sebagai Pak Wali (Walikota) terlebih dahulu.';
      const res = await createAnnouncementAdmin(adminToken, input);
      if (!res.ok) return res.error;
      setAnnouncements(res.announcements);
      try {
        localStorage.setItem(SEEN_ANN_STORAGE_KEY, res.announcement.id);
      } catch {
        // ignore
      }
      showToast({
        title: 'Pengumuman disiarkan',
        body: `"${res.announcement.title}" telah dikirim ke seluruh warga.`,
        tone: 'good',
      });
      return null;
    },
    [adminToken, showToast]
  );

  const handleDeleteAnnouncement = useCallback(
    async (id: string): Promise<string | null> => {
      if (!adminToken) return 'Masuk sebagai Pak Wali (Walikota) terlebih dahulu.';
      const res = await deleteAnnouncementAdmin(adminToken, id);
      if (!res.ok) return res.error;
      setAnnouncements(res.announcements);
      showToast({
        title: 'Pengumuman dihapus',
        body: 'Pengumuman Pak Wali telah dihapus.',
        tone: 'info',
      });
      return null;
    },
    [adminToken, showToast]
  );

  const handleToggleProposeMode = useCallback(() => {
    audio.unlock();
    audio.playTap();
    if (!authTokenRef.current && !adminTokenRef.current) {
      showToast({
        title: 'Masuk Google diperlukan',
        body: GUEST_BUILD_LOCK_MSG,
        tone: 'warn',
      });
      return;
    }
    setDemolishMode(false);
    setProposeMode((prev) => {
      const next = !prev;
      showToast({
        title: next ? 'Mode Edit Bangunan & Jalan aktif' : 'Mode Edit selesai',
        body: next
          ? 'Ketuk bangunan untuk ubah nama, atau ketuk jalan gang untuk melebarkan & mengepaskan dengan gapura.'
          : 'Kembali ke mode bermain biasa.',
        tone: next ? 'good' : 'info',
      });
      return next;
    });
  }, [showToast]);

  const handleToggleDemolishMode = useCallback(() => {
    audio.unlock();
    audio.playTap();
    if (!authTokenRef.current && !adminTokenRef.current) {
      showToast({
        title: 'Masuk Google diperlukan',
        body: GUEST_BUILD_LOCK_MSG,
        tone: 'warn',
      });
      return;
    }
    setProposeMode(false);
    setDemolishMode((prev) => {
      const next = !prev;
      showToast({
        title: next ? 'Mode Hancurkan aktif' : 'Mode Hancurkan selesai',
        body: next
          ? adminTokenRef.current
            ? 'Akses Pak Wali: ketuk bangunan, fasum, jalan, lampu, pohon, atau benda mana pun untuk langsung menghancurkan.'
            : 'Ketuk bangunan atau benda buatanmu sendiri di 3D untuk langsung menghancurkan.'
          : 'Kembali ke mode bermain biasa.',
        tone: next ? 'warn' : 'info',
      });
      return next;
    });
  }, [showToast]);

  const handleToggleAlleyCam = useCallback(() => {
    audio.unlock();
    audio.playTap();
    setAlleyCamMode((prev) => {
      const next = !prev;
      engineRef.current?.setCameraMode(next ? 'alley' : 'normal');
      showToast({
        title: next ? 'Kamera Atas (Gang)' : 'Kamera Normal',
        body: next
          ? 'Sudut lebih tinggi agar gang sempit mudah terlihat.'
          : 'Kembali ke kamera orang ketiga.',
        tone: 'info',
      });
      return next;
    });
  }, [showToast]);

  const handleOpenReview = useCallback(async () => {
    audio.unlock();
    audio.playTap();
    setFullMapOpen(false);
    setReviewOpen(true);
    const activeTok = adminTokenRef.current ?? adminToken;
    const [latestProposals, latestStatus] = await Promise.all([
      fetchBuildingProposals(activeTok),
      fetchAdminStatus(activeTok),
    ]);
    setProposals(latestProposals);
    setAdminStatus(latestStatus);
  }, [adminToken]);

  const syncCustomWorld = useCallback(
    (
      nextBase: MapDataset,
      nextRoads: CustomRoad[],
      nextBuildings: CustomBuilding[],
      nextOverrides: Record<string, BuildingOverride>
    ) => {
      const mergedOv = {
        ...nextOverrides,
        ...deriveOverridesFromCustomBuildings(nextBuildings),
      };
      const lw = localRoadWidthsRef.current;
      const merged = mergeCustomBuildingsIntoMap(
        mergeCustomRoadsIntoMap(applyRoadWidthOverrides(nextBase, lw), nextRoads),
        nextBuildings
      );
      engineRef.current?.updateMap(
        { ...merged, buildings: merged.buildings.filter((b) => !mergedOv[b.id]?.demolished) },
        mergedOv,
        Object.keys(lw)
      );
    },
    []
  );

  const handleSaveOverrideDirect = useCallback(
    async (input: {
      buildingId: string;
      label: string;
      kind: BuildingKind;
      style?: string;
      color?: string;
    }): Promise<string | null> => {
      if (!authTokenRef.current && !adminTokenRef.current) {
        return GUEST_BUILD_LOCK_MSG;
      }
      setSubmittingProposal(true);
      try {
        // Custom player-built buildings store their name & kind in customBuildings
        const customTarget = customBuildings.find((cb) => cb.id === input.buildingId);
        if (customTarget) {
          const code = sanitizeRoomCode(roomCodeRef.current);
          const res = await updateCustomBuilding(
            customTarget.id,
            {
              label: input.label,
              kind: input.kind,
              ...(input.style ? { style: input.style } : {}),
              ...(input.color ? { color: input.color } : {}),
            },
            code
          );
          if (!res.ok) return res.error;
          audio.playCoin();
          setCustomBuildings(res.buildings);
          customBuildingsRef.current = res.buildings;
          syncCustomWorld(rawMapData, customRoads, res.buildings, overrides);
          setEditingBuilding(null);
          showToast({
            title: 'Nama & papan bangunan diperbarui!',
            body: input.label
              ? `"${input.label}" langsung tampil di papan bangunan 3D & peta.`
              : 'Bentuk bangunan 3D langsung diperbarui.',
            tone: 'good',
          });
          return null;
        }

        const res = await saveBuildingOverrideDirect(input);
        if (!res.ok) return res.error;
        audio.playCoin();
        setOverrides(res.overrides);
        overridesRef.current = res.overrides;
        const anchoredBase = applyOverridesToAnchors(rawMapDataRef.current, res.overrides);
        syncCustomWorld(
          anchoredBase,
          customRoadsRef.current,
          customBuildingsRef.current,
          res.overrides
        );
        setEditingBuilding(null);
        showToast({
          title: 'Nama & papan bangunan tersimpan!',
          body: input.label
            ? `"${input.label}" langsung tampil di papan bangunan 3D & peta.`
            : 'Bentuk bangunan 3D langsung diperbarui.',
          tone: 'good',
        });
        return null;
      } finally {
        setSubmittingProposal(false);
      }
    },
    [rawMapData, customRoads, customBuildings, overrides, syncCustomWorld, showToast]
  );

  const handleCreateCustomRoad = useCallback(
    async (input: {
      name: string;
      kind?: CustomRoadKind;
      width?: number;
      style?: string;
      color?: string;
      points: Array<{ lat: number; lon: number }>;
    }): Promise<string | null> => {
      if (!authTokenRef.current && !adminTokenRef.current) {
        return GUEST_BUILD_LOCK_MSG;
      }
      const code = sanitizeRoomCode(roomCodeRef.current);
      const res = await createCustomRoad(input, code);
      if (!res.ok) return res.error;
      audio.playCoin();
      setCustomRoads(res.roads);
      customRoadsRef.current = res.roads;
      syncCustomWorld(
        rawMapDataRef.current,
        res.roads,
        customBuildingsRef.current,
        overridesRef.current
      );
      const meta = ROAD_KIND_META[input.kind ?? 'gang_sedang'] ?? ROAD_KIND_META.gang_sedang;
      applyDelta({ dompet: meta.reward, guyub: meta.guyub });
      showToast({
        title: `${meta.label} ditambahkan! +${formatRupiah(meta.reward)}`,
        body: `"${res.road.name}" — ${meta.note}.`,
        tone: 'good',
      });
      return null;
    },
    [syncCustomWorld, applyDelta, showToast]
  );

  const handleUpdateCustomRoad = useCallback(
    async (
      id: string,
      input: { color?: string | null; style?: string | null; width?: number; name?: string }
    ): Promise<string | null> => {
      if (!authTokenRef.current && !adminTokenRef.current) {
        return GUEST_BUILD_LOCK_MSG;
      }
      const code = sanitizeRoomCode(roomCodeRef.current);
      const res = await updateCustomRoad(id, input, code);
      if (!res.ok) return res.error;
      audio.playTap();
      setCustomRoads(res.roads);
      customRoadsRef.current = res.roads;
      syncCustomWorld(
        rawMapDataRef.current,
        res.roads,
        customBuildingsRef.current,
        overridesRef.current
      );
      return null;
    },
    [syncCustomWorld]
  );

  const handleSetLocalRoadWidth = useCallback(
    (roadId: string, width: number | null) => {
      const code = sanitizeRoomCode(roomCodeRef.current);
      const clamped =
        width === null ? null : Math.round(Math.min(14, Math.max(0.8, width)) * 10) / 10;
      const next = { ...localRoadWidthsRef.current };
      if (clamped === null) {
        delete next[roadId];
      } else {
        next[roadId] = clamped;
      }
      localRoadWidthsRef.current = next;
      setLocalRoadWidths(next);
      saveLocalRoadWidths(code, next);
      audio.playTap();
      syncCustomWorld(
        rawMapDataRef.current,
        customRoadsRef.current,
        customBuildingsRef.current,
        overridesRef.current
      );
      if (authTokenRef.current || adminTokenRef.current) {
        void saveRoadWidthOverride(roadId, clamped, code).then((res) => {
          if (res.ok && sanitizeRoomCode(roomCodeRef.current) === code) {
            localRoadWidthsRef.current = res.roadWidths;
            setLocalRoadWidths(res.roadWidths);
            saveLocalRoadWidths(code, res.roadWidths);
            syncCustomWorld(
              rawMapDataRef.current,
              customRoadsRef.current,
              customBuildingsRef.current,
              overridesRef.current
            );
          }
        });
      }
    },
    [syncCustomWorld]
  );

  const handlePreviewRoadWidth = useCallback(
    (nextWidth: number) => {
      if (!editingRoad) return;
      const clamped = Math.round(Math.min(14, Math.max(editingRoad.minWidth, nextWidth)) * 10) / 10;
      engineRef.current?.updateRoadWidthPreview(editingRoad.id, clamped);
      setEditingRoad((prev) => (prev ? { ...prev, width: clamped } : prev));
    },
    [editingRoad]
  );

  const handleCancelRoadEdit = useCallback(() => {
    if (editingRoad) {
      engineRef.current?.setRoadWidthGuide(null);
      engineRef.current?.updateRoadWidthPreview(editingRoad.id, editingRoad.origWidth);
    } else {
      engineRef.current?.setRoadWidthGuide(null);
    }
    setEditingRoad(null);
  }, [editingRoad]);

  const handleSaveRoadEdit = useCallback(async () => {
    if (!editingRoad || editingRoad.saving) return;
    setEditingRoad((prev) => (prev ? { ...prev, saving: true } : prev));
    if (editingRoad.isCustom) {
      const err = await handleUpdateCustomRoad(editingRoad.id, { width: editingRoad.width });
      if (err) {
        setEditingRoad((prev) => (prev ? { ...prev, saving: false } : prev));
        showToast({ title: 'Gagal menyimpan lebar', body: err, tone: 'warn' });
        return;
      }
      engineRef.current?.setRoadWidthGuide(null);
      showToast({
        title: 'Lebar gang diperbarui',
        body: `${editingRoad.name} sekarang ${editingRoad.width.toFixed(1)} m (tersinkron ke semua warga).`,
        tone: 'good',
      });
    } else {
      engineRef.current?.setRoadWidthGuide(null);
      handleSetLocalRoadWidth(editingRoad.id, editingRoad.width);
      const canSync = Boolean(authTokenRef.current || adminTokenRef.current);
      showToast({
        title: 'Lebar gang diperbarui',
        body: `${editingRoad.name} sekarang ${editingRoad.width.toFixed(1)} m (${
          canSync ? 'tersinkron ke semua warga' : 'tersimpan lokal di perangkat ini'
        }).`,
        tone: 'good',
      });
    }
    setEditingRoad(null);
  }, [editingRoad, handleUpdateCustomRoad, handleSetLocalRoadWidth, showToast]);

  const handleDeleteCustomRoad = useCallback(
    async (id: string) => {
      if (!authTokenRef.current && !adminTokenRef.current) {
        showToast({ title: 'Masuk Google diperlukan', body: GUEST_BUILD_LOCK_MSG, tone: 'warn' });
        return;
      }
      const code = sanitizeRoomCode(roomCodeRef.current);
      const res = await deleteCustomRoad(id, code, adminTokenRef.current ?? undefined);
      if (!res.ok) {
        showToast({ title: 'Gagal menghapus', body: res.error, tone: 'warn' });
        return;
      }
      audio.playTap();
      setCustomRoads(res.roads);
      customRoadsRef.current = res.roads;
      syncCustomWorld(
        rawMapDataRef.current,
        res.roads,
        customBuildingsRef.current,
        overridesRef.current
      );
      showToast({
        title: 'Gang dihapus',
        body: 'Garis gang sudah dihapus dari peta & dunia 3D.',
        tone: 'info',
      });
    },
    [syncCustomWorld, showToast]
  );

  const handleCreateCustomBuilding = useCallback(
    async (input: {
      label: string;
      kind: BuildingKind;
      lat: number;
      lon: number;
      width: number;
      depth: number;
      height: number;
      rotDeg: number;
      polygon?: Array<{ lat: number; lon: number }>;
      imageUrl?: string;
      style?: string;
      color?: string;
    }): Promise<string | null> => {
      if (!authTokenRef.current && !adminTokenRef.current) {
        return GUEST_BUILD_LOCK_MSG;
      }
      const code = sanitizeRoomCode(roomCodeRef.current);
      const creatorName =
        playerName.trim() ||
        authUser?.name ||
        (adminTokenRef.current ? 'Pak Wali' : undefined);
      const res = await createCustomBuilding(
        {
          ...input,
          ...(creatorName ? { createdByName: creatorName } : {}),
        },
        code,
        adminTokenRef.current ?? undefined
      );
      if (!res.ok) return res.error;
      audio.playCoin();
      setCustomBuildings(res.buildings);
      customBuildingsRef.current = res.buildings;
      syncCustomWorld(rawMapData, customRoads, res.buildings, overrides);
      const rewardInfo = BUILDING_REWARDS[input.kind];
      applyDelta({ dompet: rewardInfo.reward, guyub: rewardInfo.guyub });
      showToast({
        title: `${rewardInfo.label} berdiri! +${formatRupiah(rewardInfo.reward)}`,
        body: `Uang saku dari ${rewardInfo.sender} masuk dompet (iuran RT 10%/bln).`,
        tone: 'good',
      });
      return null;
    },
    [rawMapData, customRoads, overrides, syncCustomWorld, applyDelta, showToast, playerName, authUser?.name]
  );

  const handleUpdateCustomBuilding = useCallback(
    async (
      id: string,
      input: Partial<Omit<CustomBuilding, 'id' | 'createdAt'>>
    ): Promise<string | null> => {
      if (!authTokenRef.current && !adminTokenRef.current) {
        return GUEST_BUILD_LOCK_MSG;
      }
      const code = sanitizeRoomCode(roomCodeRef.current);
      const res = await updateCustomBuilding(id, input, code, adminTokenRef.current ?? undefined);
      if (!res.ok) return res.error;
      audio.playCoin();
      setCustomBuildings(res.buildings);
      customBuildingsRef.current = res.buildings;
      syncCustomWorld(rawMapData, customRoads, res.buildings, overrides);
      showToast({
        title: 'Bangunan diperbarui',
        body: res.building.label
          ? `"${res.building.label}" langsung diperbarui di 3D.`
          : 'Posisi/ukuran bangunan langsung diperbarui.',
        tone: 'good',
      });
      return null;
    },
    [rawMapData, customRoads, overrides, syncCustomWorld, showToast]
  );

  const handleStart3dTransform = useCallback(
    (buildingId: string) => {
      const cb = customBuildingsRef.current.find((item) => item.id === buildingId);
      if (!cb) return;
      const preview = engineRef.current?.startTransformPreview({
        buildingId: cb.id,
        rotDeg: cb.rotDeg,
        fallbackWidth: cb.width,
        fallbackDepth: cb.depth,
        fallbackHeight: cb.height,
      });
      if (!preview) {
        showToast({
          title: 'Objek belum siap',
          body: 'Tidak menemukan objek 3D ini di area permainan.',
          tone: 'warn',
        });
        return;
      }
      audio.playTap();
      setEditingBuilding(null);
      setProposeMode(false);
      setDemolishMode(false);
      setTransformingBuilding({
        id: cb.id,
        label: cb.label || cb.id,
        origLat: cb.lat,
        origLon: cb.lon,
        origRotDeg: preview.origRotDeg,
        origWorldX: preview.worldX,
        origWorldZ: preview.worldZ,
        worldScale: preview.worldScale,
        worldX: preview.worldX,
        worldZ: preview.worldZ,
        rotDeg: preview.origRotDeg,
        width: cb.width,
        depth: cb.depth,
        height: cb.height,
        polygon: Array.isArray(cb.polygon) && cb.polygon.length >= 3 ? cb.polygon.map((p) => ({ ...p })) : undefined,
        dragMode: 'move',
        step: 0.5,
        saving: false,
      });
    },
    [showToast]
  );

  const handleCancel3dTransform = useCallback(() => {
    audio.playTap();
    transformDragOffsetRef.current = null;
    engineRef.current?.endTransformPreview(true);
    setTransformingBuilding(null);
  }, []);

  const handleUpdate3dTransformPos = useCallback((nextWorldX: number, nextWorldZ: number, nextRotDeg?: number) => {
    setTransformingBuilding((prev) => {
      if (!prev) return prev;
      const lim = 215 * (prev.worldScale || 1);
      const wx = Math.max(-lim, Math.min(lim, Math.round(nextWorldX * 100) / 100));
      const wz = Math.max(-lim, Math.min(lim, Math.round(nextWorldZ * 100) / 100));
      const rot = nextRotDeg !== undefined ? (((nextRotDeg % 360) + 360) % 360) : prev.rotDeg;
      const roundedRot = Math.round(rot * 10) / 10;
      engineRef.current?.updateTransformPreview(wx, wz, roundedRot);
      return { ...prev, worldX: wx, worldZ: wz, rotDeg: roundedRot };
    });
  }, []);

  const handleNudge3dTransform = useCallback(
    (rightDir: number, fwdDir: number) => {
      const cur = transformingRef.current;
      if (!cur) return;
      const basis = engineRef.current?.getCameraPlanarBasis() ?? {
        fwdX: 0,
        fwdZ: -1,
        rightX: 1,
        rightZ: 0,
      };
      const dist = cur.step * (cur.worldScale || 1);
      const nx = cur.worldX + (basis.rightX * rightDir + basis.fwdX * fwdDir) * dist;
      const nz = cur.worldZ + (basis.rightZ * rightDir + basis.fwdZ * fwdDir) * dist;
      audio.playTap();
      handleUpdate3dTransformPos(nx, nz);
    },
    [handleUpdate3dTransformPos]
  );

  const handleSave3dTransform = useCallback(async () => {
    const cur = transformingRef.current;
    if (!cur || cur.saving) return;
    setTransformingBuilding((prev) => (prev ? { ...prev, saving: true } : prev));
    const scale = cur.worldScale || 1;
    const localDx = (cur.worldX - cur.origWorldX) / scale;
    const localDz = (cur.worldZ - cur.origWorldZ) / scale;
    const latScale = 111320;
    const lonScale = 111320 * Math.cos((rawMapData.center.lat * Math.PI) / 180);
    const dLat = -localDz / latScale;
    const dLon = localDx / lonScale;
    const nextLat = Math.round((cur.origLat + dLat) * 1e7) / 1e7;
    const nextLon = Math.round((cur.origLon + dLon) * 1e7) / 1e7;
    const nextRotDeg = Math.round((((cur.rotDeg % 360) + 360) % 360) * 10) / 10;

    let nextPolygon: Array<{ lat: number; lon: number }> | undefined;
    if (cur.polygon && cur.polygon.length >= 3) {
      const cLat = cur.polygon.reduce((sum, p) => sum + p.lat, 0) / cur.polygon.length;
      const cLon = cur.polygon.reduce((sum, p) => sum + p.lon, 0) / cur.polygon.length;
      const dRad = ((nextRotDeg - cur.origRotDeg) * Math.PI) / 180;
      const cos = Math.cos(dRad);
      const sin = Math.sin(dRad);
      nextPolygon = cur.polygon.map((pt) => {
        const lx = (pt.lon - cLon) * lonScale;
        const lz = -(pt.lat - cLat) * latScale;
        const rx = lx * cos - lz * sin;
        const rz = lx * sin + lz * cos;
        return {
          lat: Math.round((cLat + dLat - rz / latScale) * 1e7) / 1e7,
          lon: Math.round((cLon + dLon + rx / lonScale) * 1e7) / 1e7,
        };
      });
    }

    const err = await handleUpdateCustomBuilding(cur.id, {
      lat: nextLat,
      lon: nextLon,
      rotDeg: nextRotDeg,
      ...(nextPolygon ? { polygon: nextPolygon } : {}),
    });
    if (err) {
      showToast({ title: 'Gagal menyimpan posisi', body: err, tone: 'warn' });
      setTransformingBuilding((prev) => (prev ? { ...prev, saving: false } : prev));
      return;
    }
    transformDragOffsetRef.current = null;
    engineRef.current?.endTransformPreview(false);
    setTransformingBuilding(null);
  }, [rawMapData.center.lat, handleUpdateCustomBuilding, showToast]);

  const handleStartAd3dTransform = useCallback(
    (slot: AdSlot, isDraft: boolean) => {
      if (!engineRef.current) return;
      const pose = engineRef.current.getPlayerPose();
      // For a new draft placed blindly, default cleanly 5m ahead of player
      const startSlot: AdSlot =
        isDraft && slot.x === 0 && slot.z === 0
          ? {
              ...slot,
              x: Number((pose.x + Math.sin(pose.yaw) * 5).toFixed(1)),
              z: Number((pose.z + Math.cos(pose.yaw) * 5).toFixed(1)),
              rotY: pose.yaw + Math.PI,
            }
          : slot;

      const init = engineRef.current.startAdTransformPreview(startSlot);
      audio.playTap();
      setAdsModalOpen(false);
      setActiveAdInfo(null);
      setEditingBuilding(null);
      setProposeMode(false);
      setDemolishMode(false);
      setTransformingAd({
        slot: startSlot,
        isDraft,
        x: init.x,
        z: init.z,
        y: init.y,
        rotDeg: Math.round((((init.rotY * 180) / Math.PI) % 360 + 360) % 360),
        width: init.width,
        height: init.height,
        dragMode: 'move',
        step: 0.5,
        saving: false,
      });
    },
    []
  );

  const handleUpdateAd3dTransform = useCallback(
    (
      patch: Partial<Pick<TransformingAdState, 'x' | 'z' | 'y' | 'rotDeg' | 'width' | 'height'>>
    ) => {
      setTransformingAd((prev) => {
        if (!prev) return prev;
        const x = patch.x !== undefined ? Math.max(-215, Math.min(215, Math.round(patch.x * 100) / 100)) : prev.x;
        const z = patch.z !== undefined ? Math.max(-215, Math.min(215, Math.round(patch.z * 100) / 100)) : prev.z;
        const y = patch.y !== undefined ? Math.max(0.8, Math.min(12, Math.round(patch.y * 10) / 10)) : prev.y;
        const rotDeg =
          patch.rotDeg !== undefined
            ? (((Math.round(patch.rotDeg * 10) / 10) % 360) + 360) % 360
            : prev.rotDeg;
        const width =
          patch.width !== undefined
            ? Math.max(0.8, Math.min(16, Math.round(patch.width * 10) / 10))
            : prev.width;
        const height =
          patch.height !== undefined
            ? Math.max(0.6, Math.min(9, Math.round(patch.height * 10) / 10))
            : prev.height;
        engineRef.current?.updateAdTransformPreview({
          x,
          z,
          y,
          rotY: (rotDeg * Math.PI) / 180,
          width,
          height,
        });
        return { ...prev, x, z, y, rotDeg, width, height };
      });
    },
    []
  );

  const handleNudgeAd3dTransform = useCallback(
    (rightDir: number, fwdDir: number) => {
      const cur = transformingAdRef.current;
      if (!cur) return;
      const basis = engineRef.current?.getCameraPlanarBasis() ?? {
        fwdX: 0,
        fwdZ: -1,
        rightX: 1,
        rightZ: 0,
      };
      const dist = cur.step;
      audio.playTap();
      handleUpdateAd3dTransform({
        x: cur.x + (basis.rightX * rightDir + basis.fwdX * fwdDir) * dist,
        z: cur.z + (basis.rightZ * rightDir + basis.fwdZ * fwdDir) * dist,
      });
    },
    [handleUpdateAd3dTransform]
  );

  const handleFacePlayerAd3dTransform = useCallback(() => {
    const cur = transformingAdRef.current;
    const pose = engineRef.current?.getPlayerPose();
    if (!cur || !pose) return;
    const ang = Math.atan2(pose.x - cur.x, pose.z - cur.z);
    const deg = (((ang * 180) / Math.PI) % 360 + 360) % 360;
    handleUpdateAd3dTransform({ rotDeg: deg });
  }, [handleUpdateAd3dTransform]);

  const handleCancelAd3dTransform = useCallback(() => {
    const cur = transformingAdRef.current;
    audio.playTap();
    adDragOffsetRef.current = null;
    engineRef.current?.endAdTransformPreview();
    setTransformingAd(null);
    if (cur?.isDraft) {
      setEditingAdSlot(cur.slot);
      setEditingAdIsDraft(true);
      setAdsModalOpen(true);
    }
  }, []);

  const handleSaveAd3dTransform = useCallback(async () => {
    const cur = transformingAdRef.current;
    if (!cur || cur.saving) return;
    const rotY = (cur.rotDeg * Math.PI) / 180;
    if (cur.isDraft) {
      adDragOffsetRef.current = null;
      engineRef.current?.endAdTransformPreview();
      const updatedDraft: AdSlot = {
        ...cur.slot,
        x: cur.x,
        z: cur.z,
        y: cur.y,
        rotY,
        width: cur.width,
        height: cur.height,
      };
      setTransformingAd(null);
      setEditingAdSlot(updatedDraft);
      setEditingAdIsDraft(true);
      setAdsModalOpen(true);
      audio.playCoin();
      return;
    }

    if (!adminToken) return;
    setTransformingAd((prev) => (prev ? { ...prev, saving: true } : prev));
    const res = await updateAdSlot(
      cur.slot.id,
      {
        x: cur.x,
        z: cur.z,
        y: cur.y,
        rotY,
        width: cur.width,
        height: cur.height,
      },
      adminToken
    );
    if (!res.ok) {
      showToast({ title: 'Gagal menyimpan posisi iklan', body: res.error, tone: 'warn' });
      setTransformingAd((prev) => (prev ? { ...prev, saving: false } : prev));
      return;
    }
    setAdSlots(res.ads);
    adDragOffsetRef.current = null;
    engineRef.current?.endAdTransformPreview();
    setTransformingAd(null);
    audio.playCoin();
    showToast({
      title: 'Posisi iklan tersimpan!',
      body: `"${cur.slot.title}" langsung aktif di posisi baru.`,
      tone: 'good',
    });
  }, [adminToken, showToast]);

  const handleDeleteCustomBuilding = useCallback(
    async (id: string): Promise<string | null> => {
      if (!authTokenRef.current && !adminTokenRef.current) {
        showToast({ title: 'Masuk Google diperlukan', body: GUEST_BUILD_LOCK_MSG, tone: 'warn' });
        return GUEST_BUILD_LOCK_MSG;
      }
      const code = sanitizeRoomCode(roomCodeRef.current);
      const res = await deleteCustomBuilding(id, code, adminTokenRef.current ?? undefined);
      if (!res.ok) {
        showToast({ title: 'Gagal menghapus', body: res.error, tone: 'warn' });
        return res.error;
      }
      audio.playTap();
      setCustomBuildings(res.buildings);
      customBuildingsRef.current = res.buildings;
      syncCustomWorld(
        applyOverridesToAnchors(rawMapDataRef.current, overridesRef.current),
        customRoadsRef.current,
        res.buildings,
        overridesRef.current
      );
      showToast({
        title: 'Bangunan dihapus',
        body: 'Bangunan sudah dihapus dari peta & dunia 3D.',
        tone: 'info',
      });
      return null;
    },
    [syncCustomWorld, showToast]
  );

  const handleResetWorld = useCallback(async () => {
    if (!authTokenRef.current && !adminTokenRef.current) {
      showToast({ title: 'Masuk Google diperlukan', body: GUEST_BUILD_LOCK_MSG, tone: 'warn' });
      return;
    }
    const code = sanitizeRoomCode(roomCodeRef.current);
    const res = await resetCustomWorld(code, adminTokenRef.current ?? undefined);
    if (!res.ok) {
      showToast({ title: 'Gagal mengosongkan', body: res.error, tone: 'warn' });
      return;
    }
    audio.playTap();
    setCustomRoads([]);
    setCustomBuildings([]);
    customRoadsRef.current = [];
    customBuildingsRef.current = [];
    syncCustomWorld(rawMapData, [], [], overrides);
    engineRef.current?.resetPlayerPosition();
    showToast({
      title: 'Lahan dikosongkan',
      body: `Ruang ${code} siap dibangun ulang dari awal.`,
      tone: 'info',
    });
  }, [rawMapData, overrides, syncCustomWorld, showToast]);

  const handleSubmitProposal = useCallback(
    async (input: {
      buildingId: string;
      currentLabel?: string;
      proposedLabel: string;
      proposedKind: BuildingKind;
      reason?: string;
      submittedBy: string;
    }): Promise<string | null> => {
      if (!authTokenRef.current && !adminTokenRef.current) {
        return GUEST_BUILD_LOCK_MSG;
      }
      setSubmittingProposal(true);
      try {
        const res = await submitBuildingProposal(input, adminTokenRef.current ?? adminToken);
        if (!res.ok) return res.error;
        audio.playCoin();
        setProposals(res.proposals);
        setEditingBuilding(null);
        showToast({
          title: 'Usulan terkirim!',
          body: `${LOADING_TEXT} Menunggu persetujuan Pak Wali sebelum bangunan berubah di peta.`,
          tone: 'good',
        });
        return null;
      } finally {
        setSubmittingProposal(false);
      }
    },
    [adminToken, showToast]
  );

  const handleDirectDemolishTarget = useCallback(
    async (target: { id: string; label: string; kind: BuildingKind }): Promise<string | null> => {
      if (!authTokenRef.current && !adminTokenRef.current) {
        showToast({ title: 'Masuk Google diperlukan', body: GUEST_BUILD_LOCK_MSG, tone: 'warn' });
        return GUEST_BUILD_LOCK_MSG;
      }
      const cb = customBuildingsRef.current.find((item) => item.id === target.id);
      if (cb) {
        const allowed = canDemolishCustomBuilding(cb, {
          isAdmin: adminStatus.authenticated,
          authUserId: authUser?.id ?? null,
          clientId: clientIdRef.current,
        });
        if (!allowed) {
          const msg = cb.createdByName
            ? `Hanya pembuat (${cb.createdByName}) atau Pak Wali (Admin) yang dapat menghancurkan bangunan ini.`
            : 'Hanya pembuat bangunan ini atau Pak Wali (Admin) yang dapat menghancurkannya.';
          showToast({ title: 'Tidak bisa dihancurkan', body: msg, tone: 'warn' });
          return msg;
        }
        return handleDeleteCustomBuilding(target.id);
      }
      if (!adminStatus.authenticated) {
        const msg = 'Hanya Pak Wali (Admin) yang dapat menghancurkan bangunan, fasilitas, atau benda bawaan.';
        showToast({ title: 'Akses Pak Wali diperlukan', body: msg, tone: 'warn' });
        return msg;
      }
      const res = await saveBuildingOverrideDirect({
        buildingId: target.id,
        label: target.label,
        kind: target.kind,
        demolished: true,
        token: adminTokenRef.current ?? adminToken,
      });
      if (!res.ok) {
        if (res.unauthorized) {
          setAdminToken(null);
          setAdminStatus((prev) => ({ ...prev, authenticated: false }));
        }
        showToast({
          title: 'Gagal menghancurkan',
          body: res.error,
          tone: 'warn',
        });
        return res.error;
      }
      audio.playCoin();
      overridesRef.current = res.overrides;
      setOverrides(res.overrides);
      syncCustomWorld(
        applyOverridesToAnchors(rawMapDataRef.current, res.overrides),
        customRoadsRef.current,
        customBuildingsRef.current,
        res.overrides
      );
      showToast({
        title: 'Berhasil dihancurkan!',
        body: `"${target.label}" sudah dihapus dari dunia permainan.`,
        tone: 'good',
      });
      return null;
    },
    [adminToken, adminStatus.authenticated, authUser?.id, handleDeleteCustomBuilding, syncCustomWorld, showToast]
  );

  const handleClaimAdmin = useCallback(
    async (password: string): Promise<string | null> => {
      const res = await claimAdminPassword(password);
      if (!res.ok) return res.error;
      setAdminToken(res.token);
      adminTokenRef.current = res.token;
      setAdminStatus({ configured: true, source: 'claimed', authenticated: true });
      const allProposals = await fetchBuildingProposals(res.token);
      setProposals(allProposals);
      audio.playCoin();
      showToast({
        title: 'Pak Wali aktif',
        body: 'Password Pak Wali berhasil dibuat. Anda sekarang bisa meninjau usulan & perijinan.',
        tone: 'good',
      });
      return null;
    },
    [showToast]
  );

  const handleLoginAdmin = useCallback(
    async (password: string): Promise<string | null> => {
      const res = await loginAdmin(password);
      if (!res.ok) return res.error;
      setAdminToken(res.token);
      adminTokenRef.current = res.token;
      const [st, allProposals] = await Promise.all([
        fetchAdminStatus(res.token),
        fetchBuildingProposals(res.token),
      ]);
      setAdminStatus(st);
      setProposals(allProposals);
      audio.playTap();
      showToast({
        title: 'Berhasil masuk Pak Wali',
        body: 'Silakan setujui atau tolak usulan & perijinan bangunan.',
        tone: 'good',
      });
      return null;
    },
    [showToast]
  );

  const handleLogoutAdmin = useCallback(async () => {
    await logoutAdmin(adminToken);
    setAdminToken(null);
    adminTokenRef.current = null;
    const [st, ownProposals] = await Promise.all([
      fetchAdminStatus(null),
      fetchBuildingProposals(null),
    ]);
    setAdminStatus(st);
    setProposals(ownProposals);
    audio.playTap();
    showToast({
      title: 'Keluar dari Pak Wali',
      body: 'Sesi Pak Wali telah ditutup.',
      tone: 'info',
    });
  }, [adminToken, showToast]);

  const handleReviewProposal = useCallback(
    async (
      proposalId: string,
      action: 'approve' | 'reject',
      adminNote?: string
    ): Promise<string | null> => {
      const activeTok = adminTokenRef.current ?? adminToken;
      if (!activeTok) return 'Silakan masuk sebagai Pak Wali terlebih dahulu.';
      const res = await reviewBuildingProposal(activeTok, proposalId, action, adminNote);
      if (!res.ok) {
        if (res.unauthorized) {
          setAdminToken(null);
          setAdminStatus((prev) => ({ ...prev, authenticated: false }));
        }
        return res.error;
      }
      setProposals(res.proposals);
      overridesRef.current = res.overrides;
      setOverrides(res.overrides);
      if (action === 'approve') {
        const isDemolish = res.proposal.actionType === 'demolish';
        let nextBuildings = customBuildings;
        const propRoom = res.proposal.roomCode ? sanitizeRoomCode(res.proposal.roomCode) : null;
        if (
          isDemolish &&
          res.proposal.buildingId.startsWith('cb_') &&
          (!propRoom || propRoom === sanitizeRoomCode(roomCodeRef.current))
        ) {
          nextBuildings = customBuildings.filter((b) => b.id !== res.proposal.buildingId);
          customBuildingsRef.current = nextBuildings;
          setCustomBuildings(nextBuildings);
          saveLocalCustomBuildings(nextBuildings, sanitizeRoomCode(roomCodeRef.current));
        }
        const mergedOv = {
          ...res.overrides,
          ...deriveOverridesFromCustomBuildings(nextBuildings),
        };
        const lw = localRoadWidthsRef.current;
        const merged = mergeCustomBuildingsIntoMap(
          mergeCustomRoadsIntoMap(
            applyRoadWidthOverrides(
              applyOverridesToAnchors(rawMapDataRef.current, res.overrides),
              lw
            ),
            customRoadsRef.current
          ),
          nextBuildings
        );
        engineRef.current?.updateMap(
          { ...merged, buildings: merged.buildings.filter((b) => !mergedOv[b.id]?.demolished) },
          mergedOv,
          Object.keys(lw)
        );
        audio.playCoin();
        showToast({
          title: isDemolish ? 'Bangunan dihancurkan' : 'Usulan disetujui',
          body: isDemolish
            ? `${res.proposal.currentLabel || 'Bangunan'} telah dihancurkan atas izin Pak Wali.`
            : `${res.proposal.proposedLabel || 'Bangunan'} kini aktif di peta kampung!`,
          tone: 'good',
        });
      } else {
        audio.playTap();
        showToast({
          title: 'Usulan ditolak',
          body: 'Bangunan tetap dipertahankan.',
          tone: 'info',
        });
      }
      return null;
    },
    [adminToken, rawMapData, customRoads, customBuildings, showToast]
  );

  const handleResetOverrideAdmin = useCallback(
    async (buildingId: string) => {
      const res = await resetBuildingOverrideAdmin(adminTokenRef.current ?? adminToken, buildingId);
      if (!res.ok) {
        if (res.unauthorized) {
          setAdminToken(null);
          setAdminStatus((prev) => ({ ...prev, authenticated: false }));
        }
        showToast({ title: 'Gagal mereset', body: res.error, tone: 'warn' });
        return;
      }
      audio.playTap();
      overridesRef.current = res.overrides;
      setOverrides(res.overrides);
      syncCustomWorld(
        applyOverridesToAnchors(rawMapDataRef.current, res.overrides),
        customRoadsRef.current,
        customBuildingsRef.current,
        res.overrides
      );
      setEditingBuilding(null);
      showToast({
        title: 'Bangunan direset',
        body: 'Bentuk kembali ke default OpenStreetMap.',
        tone: 'info',
      });
    },
    [adminToken, syncCustomWorld, showToast]
  );

  const handleRefreshOsm = useCallback(
    async (lat: number, lon: number) => {
      setLoadingOsm(true);
      try {
        try {
          localStorage.setItem(CENTER_STORAGE_KEY, JSON.stringify({ lat, lon }));
        } catch {
          // ignore
        }
        const code = sanitizeRoomCode(roomCodeRef.current);
        const centerRes = await updateRoomCenter(lat, lon, code, adminTokenRef.current ?? undefined);
        if (!centerRes.ok) {
          showToast({ title: 'Tidak diizinkan', body: centerRes.error, tone: 'warn' });
          return;
        }
        const nextBase = await loadRealRoadsBase({ lat, lon }, true);
        rawMapDataRef.current = nextBase;
        setRawMapData(nextBase);
        setRooms((prev) =>
          prev.map((r) => (r.code === code ? { ...r, center: { lat, lon } } : r))
        );
        syncCustomWorld(nextBase, customRoads, customBuildings, overrides);
        engineRef.current?.resetPlayerPosition();
        showToast({
          title: 'Titik RT dipindahkan',
          body: `Jalan asli & patokan besar (masjid, kampus, mall) di sekitar titik baru sudah dimuat untuk ruang ${code}.`,
          tone: 'good',
        });
      } finally {
        setLoadingOsm(false);
      }
    },
    [customRoads, customBuildings, overrides, syncCustomWorld, showToast]
  );

  const handleSendChat = useCallback((text: string) => {
    const sent = mpRef.current?.sendChat(text);
    if (!sent) {
      showToast({
        title: 'Koneksi sedang terputus',
        body: `${LOADING_TEXT} Menunggu tersambung ulang ke ruang RT...`,
        tone: 'warn',
      });
    }
  }, [showToast]);

  const handleOpenPhone = useCallback(() => {
    audio.unlock();
    audio.playTap();
    setPhoneAlertPulse(false);
    setPhoneOpen(true);
    setMessages((prev) => prev.map((m) => ({ ...m, unread: false })));
  }, []);

  const handleHintTrigger = useCallback(
    (key: HintFeatureKey) => {
      audio.unlock();
      audio.playTap();
      markFeatureTried(key);
      if (key === 'phone') {
        handleOpenPhone();
      } else if (key === 'radar') {
        setFullMapOpen(true);
      } else if (key === 'menu') {
        setHudMenuOpen(true);
      } else if (key === 'labels') {
        const allHidden = hideBuildingLabels && hideCharacterLabels;
        const nextHidden = !allHidden;
        setHideBuildingLabels(nextHidden);
        setHideCharacterLabels(nextHidden);
        try {
          localStorage.setItem('oyi_hide_building_labels_v1', nextHidden ? '1' : '0');
          localStorage.setItem('oyi_hide_char_labels_v1', nextHidden ? '1' : '0');
        } catch {
          // ignore storage errors
        }
        engineRef.current?.setLabelVisibility(nextHidden, nextHidden);
      }
    },
    [markFeatureTried, handleOpenPhone, hideBuildingLabels, hideCharacterLabels]
  );

  const handleReplyWa = useCallback(
    (messageId: string, option: PhoneReplyOption) => {
      audio.playTap();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                repliedText: option.playerText,
                followUpText: option.botReply,
                unread: false,
              }
            : m
        )
      );
      if (option.delta) applyDelta(option.delta);
      if (option.openBuildTarget) {
        setPhoneOpen(false);
        setMapInitialTarget(option.openBuildTarget);
        setFullMapOpen(true);
        showToast({
          title: 'Pilih lokasi di peta',
          body: 'Ketuk posisi yang sesuai untuk menaruh bangunan.',
          tone: 'good',
        });
        return;
      }
      if (option.activateMissionId) {
        setFlags((f) => ({ ...f, roleWaAccepted: true }));
        showToast({
          title: 'Tujuan ditandai di Radar',
          body: ROLES_BY_ID[role].roleMissionHint,
          tone: 'good',
        });
      }
    },
    [applyDelta, role, showToast]
  );

  const handlePayMonthlyDues = useCallback(() => {
    const currentMonth = getMonthFromDay(day);
    if (duesPaidMonth >= currentMonth) return;
    const dues = calculateMonthlyRtDues(dompet);
    if (dues <= 0) return;
    setDompet((v) => Math.max(0, v - dues));
    setKasRT01((v) => v + dues);
    setGuyub((v) => clamp(v + 5, 0, 100));
    setDuesPaidMonth(currentMonth);
    audio.playCoin();
    setMessages((prev) => [
      {
        id: `grp_dues_${Date.now()}`,
        sender: 'Bendahara RT',
        senderRole: 'Grup WA RT',
        channel: 'grup_rt',
        text: `Terima kasih ${playerName.trim() || ROLES_BY_ID[role].label}! Iuran 10% Bulan ${currentMonth} (${formatRupiah(dues)}) sudah masuk Kas RT.`,
        timeText: formatClock(minutes),
        unread: false,
      },
      ...prev,
    ]);
    showToast({
      title: `Iuran RT 10% terbayar`,
      body: `${formatRupiah(dues)} masuk ke Kas RT · Guyub +5`,
      tone: 'good',
    });
  }, [day, duesPaidMonth, dompet, playerName, role, minutes, showToast]);

  const handleDonateToKasRt = useCallback(
    (amount: number) => {
      if (amount <= 0 || dompet < amount) return;
      audio.playCoin();
      setDompet((v) => Math.max(0, v - amount));
      setKasRT01((v) => v + amount);
      const guyubGain = amount >= 50000 ? 12 : amount >= 25000 ? 7 : 4;
      setGuyub((v) => clamp(v + guyubGain, 0, 100));
      setMessages((prev) => [
        {
          id: `grp_urun_${Date.now()}`,
          sender: 'Bendahara RT',
          senderRole: 'Grup WA RT',
          channel: 'grup_rt',
          text: `${playerName.trim() || ROLES_BY_ID[role].label} urunan ${formatRupiah(amount)} untuk Kas RT. Matur nuwun!`,
          timeText: formatClock(minutes),
          unread: false,
        },
        ...prev,
      ]);
      showToast({
        title: `Urunan ${formatRupiah(amount)} masuk!`,
        body: `Kas RT bertambah · Guyub +${guyubGain}`,
        tone: 'good',
      });
    },
    [dompet, playerName, role, minutes, showToast]
  );

  const handleUpgradeFacility = useCallback(
    async (key: FacilityKey) => {
      if (!authTokenRef.current && !adminTokenRef.current) {
        showToast({ title: 'Masuk Google diperlukan', body: GUEST_BUILD_LOCK_MSG, tone: 'warn' });
        return;
      }
      const info = FACILITY_UPGRADES.find((f) => f.key === key);
      if (!info) return;
      const curLv = Math.max(1, Math.min(3, facilityLevels[key] ?? DEFAULT_FACILITY_LEVELS[key]));
      if (curLv >= 3) return;
      const cost = info.costs[curLv - 1];
      if (kasRT01 < cost) {
        showToast({
          title: 'Kas RT belum cukup',
          body: `Butuh ${formatRupiah(cost)}. Ajak warga urunan atau setor iuran 10%.`,
          tone: 'warn',
        });
        return;
      }
      const nextLv = curLv + 1;
      const nextLevels: FacilityLevels = { ...facilityLevels, [key]: nextLv };
      const bonusGuyub = info.guyubBonus[curLv - 1];
      setKasRT01((v) => Math.max(0, v - cost));
      setGuyub((v) => clamp(v + bonusGuyub, 0, 100));
      setFacilityLevels(nextLevels);
      engineRef.current?.updateFacilityLevels(nextLevels);
      audio.playCoin();

      const code = sanitizeRoomCode(roomCodeRef.current);
      await saveFacilityLevels(nextLevels, code);

      setMessages((prev) => [
        {
          id: `grp_upg_${Date.now()}`,
          sender: 'Pak RT',
          senderRole: 'Grup WA RT',
          channel: 'grup_rt',
          text: `Alhamdulillah! ${info.label} resmi naik ke Lv ${nextLv}: ${info.tierNames[nextLv - 1]}! Terima kasih iuran warga ${activeRoomDisplayNameRef.current || 'kampung'}.`,
          timeText: formatClock(minutes),
          unread: false,
        },
        ...prev,
      ]);
      showToast({
        title: `${info.label} naik Lv ${nextLv}!`,
        body: `${info.tierNames[nextLv - 1]} · Guyub +${bonusGuyub}`,
        tone: 'good',
      });
    },
    [facilityLevels, kasRT01, minutes, showToast]
  );

  const handleOpenBuildTargetFromPhone = useCallback((target: BuildStartChoice) => {
    audio.unlock();
    audio.playTap();
    if (!authTokenRef.current && !adminTokenRef.current) {
      showToast({
        title: 'Masuk Google diperlukan',
        body: GUEST_BUILD_LOCK_MSG,
        tone: 'warn',
      });
      return;
    }
    setPhoneOpen(false);
    setMapInitialTarget(target);
    setFullMapOpen(true);
  }, [showToast]);

  const completeMissionById = useCallback(
    (missionId: string) => {
      setMissions((prev) =>
        prev.map((ms) => {
          if (ms.id !== missionId || ms.completed) return ms;
          applyDelta(ms.reward);
          audio.playCoin();
          showToast({
            title: `Selesai: ${ms.title}`,
            body: `Guyub +${ms.reward.guyub ?? 0} · Kas RT +${formatRupiah(ms.reward.kasRT01 ?? 0)}`,
            tone: 'good',
          });
          return { ...ms, progress: ms.goal, completed: true };
        })
      );
    },
    [applyDelta, showToast]
  );

  const triggerInteraction = useCallback(() => {
    if (!activePrompt || screen !== 'playing' || miniGame || dialogue || phoneOpen || balaiOpen || activeBoardGame) return;
    audio.unlock();

    if (activePrompt.kind === 'repair') {
      const dmg = damagedFacilities.find((d) => d.id === activePrompt.targetId);
      if (dmg) {
        setMiniGame({
          kind: 'repair',
          title: `Perbaiki ${dmg.label}`,
          subtitle: `Penyebab: ${dmg.cause}`,
          actionLabel: 'Perbaiki!',
          progress: 0,
          goal: 3,
          targetAnchorId: dmg.id,
          repairFacilityId: dmg.id,
          sound: 'repair',
        });
      }
      return;
    }

    if (activePrompt.kind === 'balai_rt') {
      audio.playDoorOpen();
      setBalaiOpen(true);
      return;
    }

    if (activePrompt.kind === 'peer') {
      audio.playTap();
      setPrivateChatPeer({ id: activePrompt.targetId, name: activePrompt.label });
      return;
    }

    if (activePrompt.kind === 'ad_info') {
      const slot = adSlots.find((s) => s.id === activePrompt.targetId);
      if (slot) {
        audio.playTap();
        setActiveAdInfo(slot);
      }
      return;
    }

    if (activePrompt.kind === 'npc' || activePrompt.kind === 'warung') {
      const npcId = activePrompt.targetId as AnyNpcId;
      if ((activePrompt.kind === 'warung' || npcId === 'mba_sri') && warungClosed) {
        const mins = Math.floor(warungRemainingSec / 60);
        const secs = warungRemainingSec % 60;
        audio.playTap();
        showToast({
          title: 'Warung Mba Sri tutup sementara',
          body: `Takut ulah preman. Buka lagi ${mins}:${String(secs).padStart(2, '0')} atau setelah maling/preman diamankan.`,
          tone: 'warn',
        });
        return;
      }
      const session = buildDialogueForNpc(npcId, {
        role,
        personaKind: resolvePlayerPersonaKind(appearance),
        playerName: playerName.trim() || ROLES_BY_ID[role].label,
        phase,
        gotDone: flags.gotDone,
        ghibah,
        dompet,
        world: worldFacilities,
        facilityLevels,
      });
      setDialogue(session);
      audio.playTap();
      return;
    }

    if (activePrompt.kind === 'got') {
      const targetAnchorId = activePrompt.targetId as LandmarkAnchor['id'];
      setMiniGame({
        kind: 'got',
        title: `Bersihkan ${activePrompt.label}`,
        subtitle: 'Ketuk cepat untuk mengorek sampah sumbatan air!',
        actionLabel: 'Korek Sampah',
        progress: 0,
        goal: 4,
        targetAnchorId,
        sound: 'splash',
      });
      return;
    }

    if (activePrompt.kind === 'role_pickup') {
      if (role === 'bapak') {
        audio.playCoin();
        setFlags((f) => ({ ...f, hasKeyItem: true, keyItemName: 'Gas LPG 3 kg' }));
        showToast({
          title: 'Gas LPG 3 kg didapat!',
          body: 'Bawa ke dapur Rumah Anda untuk dipasang.',
          tone: 'good',
        });
        engineRef.current?.triggerBurst(activePrompt.x, 1.2, activePrompt.z, 0x43a047, 10);
      } else if (role === 'mbak') {
        audio.playTap();
        setPaketTaken(true);
        setFlags((f) => ({ ...f, hasKeyItem: true, keyItemName: 'Paket COD' }));
        showToast({
          title: 'Paket COD diamankan!',
          body: 'Bawa pulang sebelum di-unboxing Bu Nora.',
          tone: 'good',
        });
      } else if (role === 'anak') {
        audio.playCoin();
        setFlags((f) => ({ ...f, hasKeyItem: true, keyItemName: 'Kecap Manis' }));
        showToast({
          title: 'Kecap manis terbeli!',
          body: 'Antar ke Ibu — kembaliannya masuk dompet!',
          tone: 'good',
        });
      }
      return;
    }

    if (activePrompt.kind === 'role_deliver') {
      const targetAnchorId = activePrompt.targetId as LandmarkAnchor['id'];
      if (role === 'bapak') {
        setMiniGame({
          kind: 'gas_lpg',
          title: 'Pasang Gas LPG 3 kg',
          subtitle: 'Kencangkan regulator sampai berbunyi klik aman!',
          actionLabel: 'Pasang Regulator',
          progress: 0,
          goal: 3,
          targetAnchorId,
          sound: 'gas',
        });
      } else if (role === 'ibu') {
        setMiniGame({
          kind: 'jemuran',
          title: 'Angkat Jemuran Teras',
          subtitle: 'Cepat bereskan sebelum gerimis turun!',
          actionLabel: 'Angkat Baju',
          progress: 0,
          goal: 3,
          targetAnchorId,
          sound: 'tap',
        });
      } else if (role === 'pemuda') {
        setMiniGame({
          kind: 'lampu',
          title: 'Perbaiki Lampu Gang',
          subtitle: 'Kencangkan sambungan kabel di tiang lampu.',
          actionLabel: 'Betulkan Lampu',
          progress: 0,
          goal: 3,
          targetAnchorId,
          sound: 'tap',
        });
      } else {
        setFlags((f) => ({ ...f, hasKeyItem: false, roleTaskDone: true }));
        completeMissionById(ROLES_BY_ID[role].waMissionId);
        engineRef.current?.triggerBurst(activePrompt.x, 1.4, activePrompt.z, 0xf2b705, 14);
      }
      return;
    }

    if (activePrompt.kind === 'ronda') {
      const idx = activePrompt.targetId === 'ronda_1' ? 0 : 1;
      setRondaVisited((prev) => {
        const next = [...prev];
        next[idx] = true;
        return next;
      });
      audio.playTap();
      setMissions((prev) =>
        prev.map((m) =>
          m.kind === 'ronda' && !m.completed ? { ...m, progress: Math.min(m.goal, m.progress + 1) } : m
        )
      );
      showToast({
        title: `${activePrompt.label} aman`,
        body: 'Lanjut patroli atau pukul kentongan di Poskamling.',
        tone: 'good',
      });
      return;
    }

    if (activePrompt.kind === 'kentongan') {
      setMiniGame({
        kind: 'kentongan',
        title: 'Bunyikan Kentongan Ronda',
        subtitle: `Tabuh 4x untuk tanda aman ${activeRoomDisplayNameRef.current || 'kampung'}!`,
        actionLabel: 'Tok! Pukul Kentongan',
        progress: 0,
        goal: 4,
        targetAnchorId: 'poskamling',
        sound: 'kentongan',
      });
    }
  }, [activePrompt, screen, miniGame, dialogue, phoneOpen, balaiOpen, activeBoardGame, adSlots, damagedFacilities, warungClosed, warungRemainingSec, role, playerName, phase, flags.gotDone, ghibah, dompet, worldFacilities, facilityLevels, showToast, completeMissionById]);

  const handleMiniGameTap = useCallback(() => {
    if (!miniGame) return;
    if (miniGame.sound === 'splash') audio.playSplash();
    else if (miniGame.sound === 'gas') audio.playGasInstall();
    else if (miniGame.sound === 'repair') audio.playRepair();
    else if (miniGame.sound === 'kentongan') {
      audio.playKentongan();
      engineRef.current?.triggerKentonganHit();
    } else audio.playTap();

    const nextProgress = miniGame.progress + 1;
    if (nextProgress < miniGame.goal) {
      setMiniGame({ ...miniGame, progress: nextProgress });
      return;
    }

    // Completed mini-game!
    const anchor = mapData.anchors[miniGame.targetAnchorId];
    if (miniGame.kind === 'got') {
      const idx =
        miniGame.targetAnchorId === 'got_1' ? 0 : miniGame.targetAnchorId === 'got_2' ? 1 : 2;
      setStamina((s) => clamp(s - 6, 10, 100));
      setGotCleaned((prev) => {
        const next = [...prev];
        next[idx] = true;
        const count = next.filter(Boolean).length;
        setMissions((ms) =>
          ms.map((m) =>
            m.kind === 'got' ? { ...m, progress: count } : m
          )
        );
        if (count >= 3) {
          setFlags((f) => ({ ...f, gotDone: true }));
          completeMissionById('kerja_bakti_got');
        } else {
          applyDelta({ guyub: 5, ghibah: -3 });
          showToast({
            title: `${anchor.label} bersih!`,
            body: `${count}/3 titik got selesai dibersihkan.`,
            tone: 'good',
          });
        }
        return next;
      });
      engineRef.current?.triggerBurst(anchor.x, 0.6, anchor.z, 0x38bdf8, 12);
    } else if (miniGame.kind === 'gas_lpg') {
      setFlags((f) => ({ ...f, hasKeyItem: false, roleTaskDone: true }));
      completeMissionById('role_bapak_gas');
      engineRef.current?.triggerBurst(anchor.x + 2, 1.2, anchor.z + 2.5, 0x43a047, 14);
    } else if (miniGame.kind === 'jemuran') {
      setJemuranDone(true);
      setFlags((f) => ({ ...f, roleTaskDone: true }));
      completeMissionById('role_ibu_jemuran');
      engineRef.current?.triggerBurst(anchor.x, 1.4, anchor.z, 0xc85570, 12);
    } else if (miniGame.kind === 'lampu') {
      setLampuDone(true);
      setFlags((f) => ({ ...f, roleTaskDone: true }));
      completeMissionById('role_pemuda_lampu');
      engineRef.current?.triggerBurst(anchor.x, 4.0, anchor.z, 0xf2b705, 14);
    } else if (miniGame.kind === 'kentongan') {
      setFlags((f) => ({ ...f, rondaDone: true }));
      completeMissionById('ronda_malam');
    } else if (miniGame.kind === 'repair' && miniGame.repairFacilityId) {
      const fid = miniGame.repairFacilityId;
      const dmg = damagedFacilities.find((d) => d.id === fid);
      setDamagedFacilities((prev) => prev.filter((d) => d.id !== fid));
      applyDelta({ guyub: 10, dompet: 15000, kasRT01: 5000 });
      audio.playCoin();
      engineRef.current?.triggerBurst(anchor.x, 2.2, anchor.z, 0x4ade80, 14);
      showToast({
        title: `${dmg?.label || 'Fasilitas'} selesai diperbaiki!`,
        body: 'Guyub +10 · Apresiasi +Rp 15rb · Kas RT +Rp 5rb',
        tone: 'good',
      });
      setMessages((msgs) => [
        {
          id: `rep_${fid}_${Date.now()}`,
          sender: 'Pak RT',
          senderRole: 'Grup Warga',
          channel: 'grup_rt',
          timeText: formatClock(getDinoyoNow(Date.now(), activeTimeZoneRef.current).minutes),
          text: `Matur nuwun! ${dmg?.label || 'Fasilitas umum'} sudah selesai diperbaiki dan normal kembali.`,
          unread: true,
        },
        ...msgs,
      ]);
    }

    setMiniGame(null);
  }, [miniGame, mapData, damagedFacilities, completeMissionById, applyDelta, showToast]);

  const handleSelectDialogueChoice = useCallback(
    (choice: DialogueChoice) => {
      if (!dialogue) return;
      const applySurcharge =
        dialogue.npcId === 'mba_sri' && isRawan && (choice.delta.dompet ?? 0) < 0;
      const effectiveDelta: MetricDelta = applySurcharge
        ? { ...choice.delta, dompet: (choice.delta.dompet ?? 0) - 5000 }
        : choice.delta;
      applyDelta(effectiveDelta);
      if (applySurcharge) {
        showToast({
          title: 'Harga naik selama status RAWAN',
          body: 'Biaya keamanan Warung +Rp 5.000. Amankan maling/preman agar normal lagi.',
          tone: 'warn',
        });
      }
      const isGood = (effectiveDelta.guyub ?? 0) >= 6 || (effectiveDelta.ghibah ?? 0) < 0;
      audio.playJulidSting(isGood);

      const nextTotalDelta: MetricDelta = {
        guyub: (dialogue.totalDelta.guyub ?? 0) + (effectiveDelta.guyub ?? 0),
        ghibah: (dialogue.totalDelta.ghibah ?? 0) + (effectiveDelta.ghibah ?? 0),
        dompet: (dialogue.totalDelta.dompet ?? 0) + (effectiveDelta.dompet ?? 0),
        kasRT01: (dialogue.totalDelta.kasRT01 ?? 0) + (effectiveDelta.kasRT01 ?? 0),
        stamina: (dialogue.totalDelta.stamina ?? 0) + (effectiveDelta.stamina ?? 0),
      };

      const chosenText = choice.playerLine ?? choice.label;
      const nextHistory = [
        ...dialogue.history,
        { speaker: 'player' as const, text: chosenText },
        { speaker: 'npc' as const, text: choice.responseLine },
      ];
      setWhisperBubbles((prev) => [
        ...prev.filter((b) => !b.id.startsWith('npc_reply_self_')),
        {
          id: `npc_reply_self_${Date.now()}`,
          anchor: { kind: 'player' },
          speakerName: 'Kamu',
          text: chosenText,
          variant: 'player',
          expiresAt: Date.now() + 3600,
        },
      ]);

      const nextNode = choice.nextNodeId ? dialogue.nodes[choice.nextNodeId] : undefined;
      if (nextNode) {
        if (nextNode.npcLine && nextNode.npcLine !== choice.responseLine) {
          nextHistory.push({ speaker: 'npc' as const, text: nextNode.npcLine });
        }
        setDialogue({
          ...dialogue,
          currentNodeId: nextNode.id,
          history: nextHistory,
          totalDelta: nextTotalDelta,
          finished: false,
        });
      } else {
        setDialogue({
          ...dialogue,
          history: nextHistory,
          totalDelta: nextTotalDelta,
          finished: true,
        });
      }

      if (choice.openBuildTarget) {
        setDialogue(null);
        setMapInitialTarget(choice.openBuildTarget);
        setFullMapOpen(true);
        showToast({
          title: 'Tugas dari Pak RT',
          body: 'Ketuk posisi yang sesuai di peta untuk mulai membangun.',
          tone: 'good',
        });
        return;
      }

      if (
        dialogue.npcId !== 'mba_sri' &&
        dialogue.npcId !== 'cak_madura' &&
        dialogue.npcId !== 'pak_rt'
      ) {
        setFlags((prev) => {
          const nextTalked = { ...prev.talkedTo, [dialogue.npcId]: true };
          const count = Object.keys(nextTalked).filter(
            (id) => id !== 'mba_sri' && id !== 'cak_madura' && id !== 'pak_rt'
          ).length;
          setMissions((ms) =>
            ms.map((m) =>
              m.kind === 'julid' ? { ...m, progress: Math.min(m.goal, count) } : m
            )
          );
          if (count >= 2) {
            completeMissionById('hadapi_julid');
          }
          return { ...prev, talkedTo: nextTalked };
        });
      }
    },
    [dialogue, isRawan, applyDelta, completeMissionById, showToast]
  );

  // Desktop keyboard shortcuts (E/Space = action, P = phone, M = map, A = admin toggle)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (screen !== 'playing') return;
      if (k === 'e' || k === ' ') {
        if (miniGame) handleMiniGameTap();
        else if (
          !dialogue &&
          !phoneOpen &&
          !fullMapOpen &&
          !editingBuilding &&
          !demolishTarget &&
          !showSecurityInfo &&
          !reviewOpen &&
          !balaiOpen &&
          !activeBoardGame
        ) {
          triggerInteraction();
        }
      } else if (k === 'j' || k === 'f') {
        if (
          !dialogue &&
          !phoneOpen &&
          !fullMapOpen &&
          !editingBuilding &&
          !demolishTarget &&
          !showSecurityInfo &&
          !reviewOpen &&
          !balaiOpen &&
          !activeBoardGame
        ) {
          audio.unlock();
          audio.playPunch();
          engineRef.current?.triggerPunch();
        }
      } else if (k === 'k' || k === 'g') {
        if (
          !dialogue &&
          !phoneOpen &&
          !fullMapOpen &&
          !editingBuilding &&
          !demolishTarget &&
          !showSecurityInfo &&
          !reviewOpen &&
          !balaiOpen &&
          !activeBoardGame
        ) {
          audio.unlock();
          audio.playSlide();
          engineRef.current?.triggerSlide();
        }
      } else if (k === 'p') {
        setFullMapOpen(false);
        setReviewOpen(false);
        setEditingBuilding(null);
        setBalaiOpen(false);
        if (phoneOpen) setPhoneOpen(false);
        else handleOpenPhone();
      } else if (k === 'm') {
        setPhoneOpen(false);
        setReviewOpen(false);
        setEditingBuilding(null);
        setBalaiOpen(false);
        setFullMapOpen((v) => !v);
      } else if (k === 'f') {
        audio.unlock();
        audio.playTap();
        const isDark =
          minutes / 60 >= 16.5 ||
          minutes / 60 < 6 ||
          weather.condition === 'hujan' ||
          weather.condition === 'deras';
        setHeadlampMode((prev) =>
          prev === 'auto' ? (isDark ? 'off' : 'on') : prev === 'on' ? 'off' : 'on'
        );
      } else if (k === 'escape') {
        if (transformingAd) {
          handleCancelAd3dTransform();
          return;
        }
        if (transformingBuilding) {
          handleCancel3dTransform();
          return;
        }
        setHudMenuOpen(false);
        setPhoneOpen(false);
        setFullMapOpen(false);
        setReviewOpen(false);
        setEditingBuilding(null);
        setDialogue(null);
        setMiniGame(null);
        setBalaiOpen(false);
        if (activeBoardGame) {
          if (activeBoardGame.mode === 'multiplayer' && activeBoardGame.matchId) {
            mpRef.current?.sendGameLeave(activeBoardGame.matchId);
          }
          setActiveBoardGame(null);
          setIncomingBoardAction(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    screen,
    miniGame,
    dialogue,
    phoneOpen,
    fullMapOpen,
    reviewOpen,
    editingBuilding,
    transformingBuilding,
    transformingAd,
    demolishTarget,
    showSecurityInfo,
    balaiOpen,
    activeBoardGame,
    minutes,
    weather.condition,
    handleMiniGameTap,
    triggerInteraction,
    handleOpenPhone,
    handleCancel3dTransform,
    handleCancelAd3dTransform,
  ]);

  // Camera drag (snappy 1-finger pan), 2-finger pinch zoom, wheel zoom & citizen tap-to-propose
  const onStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const isCharPreview = screen === 'title' && charPreviewMode;
    if (
      (!isCharPreview && screen !== 'playing') ||
      phoneOpen ||
      dialogue ||
      fullMapOpen ||
      reviewOpen ||
      editingBuilding ||
      demolishTarget ||
      showSecurityInfo ||
      balaiOpen ||
      activeBoardGame ||
      createLocationOpen ||
      announcementModalOpen ||
      Boolean(deleteTargetRoom) ||
      adsModalOpen ||
      Boolean(activeAdInfo)
    ) {
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'button, a, input, textarea, select, label, [role="button"], .leaflet-container'
      )
    ) {
      return;
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (pointersRef.current.size === 1) {
      tapStartRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
      pinchDistRef.current = null;
      const curTransform = transformingRef.current;
      const curAdTransform = transformingAdRef.current;
      if (curAdTransform && curAdTransform.dragMode === 'move') {
        const groundPt = engineRef.current?.screenPointToGround(e.clientX, e.clientY);
        if (groundPt) {
          adDragOffsetRef.current = {
            dx: curAdTransform.x - groundPt.x,
            dz: curAdTransform.z - groundPt.z,
          };
        } else {
          adDragOffsetRef.current = null;
        }
      } else if (curTransform && curTransform.dragMode === 'move') {
        const groundPt = engineRef.current?.screenPointToGround(e.clientX, e.clientY);
        if (groundPt) {
          transformDragOffsetRef.current = {
            dx: curTransform.worldX - groundPt.x,
            dz: curTransform.worldZ - groundPt.z,
          };
        } else {
          transformDragOffsetRef.current = null;
        }
      }
    } else if (pointersRef.current.size === 2) {
      transformDragOffsetRef.current = null;
      adDragOffsetRef.current = null;
      const pts = Array.from(pointersRef.current.values());
      pinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (tapStartRef.current) tapStartRef.current.moved = true;
    }
  };
  const onStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = pointersRef.current.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values());
      const curDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (pinchDistRef.current !== null) {
        engineRef.current?.zoomCamera((pinchDistRef.current - curDist) * 0.045);
      }
      pinchDistRef.current = curDist;
      return;
    }

    const curAdTransform = transformingAdRef.current;
    if (curAdTransform && curAdTransform.dragMode === 'move' && adDragOffsetRef.current) {
      const groundPt = engineRef.current?.screenPointToGround(e.clientX, e.clientY);
      if (groundPt) {
        handleUpdateAd3dTransform({
          x: groundPt.x + adDragOffsetRef.current.dx,
          z: groundPt.z + adDragOffsetRef.current.dz,
        });
      }
      return;
    }

    const curTransform = transformingRef.current;
    if (curTransform && curTransform.dragMode === 'move' && transformDragOffsetRef.current) {
      const groundPt = engineRef.current?.screenPointToGround(e.clientX, e.clientY);
      if (groundPt) {
        handleUpdate3dTransformPos(
          groundPt.x + transformDragOffsetRef.current.dx,
          groundPt.z + transformDragOffsetRef.current.dz
        );
      }
      return;
    }

    if (tapStartRef.current?.id === e.pointerId) {
      const total = Math.hypot(e.clientX - tapStartRef.current.x, e.clientY - tapStartRef.current.y);
      const isPickMode = proposeMode || demolishMode;
      const moveLimit = isPickMode ? 18 : 14;
      if (total > moveLimit) tapStartRef.current.moved = true;
      // Small deadzone while tapping in Label/Hancurkan mode so slight finger wobble doesn't spin camera
      if (isPickMode && !tapStartRef.current.moved && total < 8) {
        return;
      }
    }
    engineRef.current?.rotateCamera(dx, dy);
  };
  const onStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const tap = tapStartRef.current;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      transformDragOffsetRef.current = null;
      adDragOffsetRef.current = null;
    }
    if (pointersRef.current.size < 2) {
      pinchDistRef.current = null;
    }
    if (transformingRef.current || transformingAdRef.current) return;
    if (tap && tap.id === e.pointerId) {
      if (
        !tap.moved &&
        screen === 'playing' &&
        !phoneOpen &&
        !dialogue &&
        !fullMapOpen &&
        !reviewOpen &&
        !editingBuilding &&
        !demolishTarget &&
        !showSecurityInfo
      ) {
        if (demolishMode) {
          const target = engineRef.current?.pickDemolishTargetAtClientPoint(e.clientX, e.clientY);
          if (target) {
            audio.playTap();
            setDemolishTarget(target);
          } else {
            showToast({
              title: 'Objek belum kena',
              body: 'Ketuk langsung bangunan, atap, tiang/lampu trotoar, kursi trotoar, pot taman, pohon, atau jalan.',
              tone: 'info',
            });
          }
        } else if (proposeMode) {
          const bId = engineRef.current?.pickBuildingAtClientPoint(e.clientX, e.clientY);
          if (bId) {
            const found = mapData.buildings.find((b) => b.id === bId);
            if (found) {
              audio.playTap();
              setEditingBuilding(found);
            } else {
              const starterMeta: Record<
                string,
                { kind: BuildingKind; defaultLabel: string; cx: number; cz: number }
              > = {
                starter_musala: {
                  kind: 'musala',
                  defaultLabel: mapData.anchors.musala?.label || 'Musala Al-Ikhlas',
                  cx: mapData.anchors.musala?.x ?? 0,
                  cz: mapData.anchors.musala?.z ?? 0,
                },
                starter_poskamling: {
                  kind: 'poskamling',
                  defaultLabel: mapData.anchors.poskamling?.label || 'Poskamling RT 01',
                  cx: mapData.anchors.poskamling?.x ?? 0,
                  cz: mapData.anchors.poskamling?.z ?? 0,
                },
                starter_warung: {
                  kind: 'warung',
                  defaultLabel: mapData.anchors.warung_sri?.label || 'Warung Mba Sri',
                  cx: mapData.anchors.warung_sri?.x ?? 0,
                  cz: mapData.anchors.warung_sri?.z ?? 0,
                },
                starter_rumah_pemain: {
                  kind: 'rumah_pemain',
                  defaultLabel: mapData.anchors.rumah_pemain?.label || 'Rumah Warga',
                  cx: mapData.anchors.rumah_pemain?.x ?? 0,
                  cz: mapData.anchors.rumah_pemain?.z ?? 0,
                },
                starter_gapura: {
                  kind: 'gapura',
                  defaultLabel: 'Gapura Gang Dinoyo',
                  cx: 0,
                  cz: 21.8,
                },
              };
              const meta = starterMeta[bId];
              audio.playTap();
              const cx = meta?.cx ?? 0;
              const cz = meta?.cz ?? 0;
              setEditingBuilding({
                id: bId,
                cx,
                cz,
                height: 4,
                suggestedKind: meta?.kind ?? 'house',
                name: overrides[bId]?.label || meta?.defaultLabel || bId,
                polygon: [
                  { x: cx - 2, z: cz - 2 },
                  { x: cx + 2, z: cz - 2 },
                  { x: cx + 2, z: cz + 2 },
                  { x: cx - 2, z: cz + 2 },
                ],
              });
            }
          } else {
            const roadHit = engineRef.current?.pickRoadAtClientPoint(e.clientX, e.clientY);
            if (roadHit) {
              const cr = customRoadsRef.current.find((r) => r.id === roadHit.rawId);
              const kind = cr?.kind ?? roadHit.kind;
              const minWidth = kind === 'saluran_air' ? 0.8 : 1.5;
              const origWidth = cr
                ? cr.width
                : (localRoadWidthsRef.current[roadHit.rawId] ??
                    engineRef.current?.getRawRoadWidthFromDisplayed(kind, roadHit.width) ??
                    roadHit.width);
              const suggestedGapuraWidth =
                engineRef.current?.getSuggestedGapuraWidthForRoad(roadHit.rawId) ?? null;
              audio.playTap();
              setEditingBuilding(null);
              engineRef.current?.setRoadWidthGuide(roadHit.rawId);
              setEditingRoad({
                id: roadHit.rawId,
                name: cr?.name || roadHit.label,
                kind,
                isCustom: Boolean(cr),
                origWidth: Math.round(origWidth * 10) / 10,
                width: Math.round(origWidth * 10) / 10,
                minWidth,
                suggestedGapuraWidth,
                saving: false,
              });
            } else {
              showToast({
                title: 'Bangunan atau jalan belum kena',
                body: 'Ketuk dinding/atap bangunan, atau ketuk langsung permukaan jalan gang untuk mengubah lebarnya.',
                tone: 'info',
              });
            }
          }
        }
      }
      tapStartRef.current = null;
    }
  };
  const onStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const isCharPreview = screen === 'title' && charPreviewMode;
    if (
      (!isCharPreview && screen !== 'playing') ||
      phoneOpen ||
      dialogue ||
      fullMapOpen ||
      reviewOpen ||
      editingBuilding ||
      demolishTarget ||
      showSecurityInfo ||
      balaiOpen ||
      activeBoardGame ||
      createLocationOpen ||
      announcementModalOpen ||
      Boolean(deleteTargetRoom) ||
      adsModalOpen ||
      Boolean(activeAdInfo)
    ) {
      return;
    }
    engineRef.current?.zoomCamera(e.deltaY * 0.012);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    audio.setMuted(next);
  };

  const handleReloadGame = () => {
    try {
      audio.playTap();
    } catch {
      // ignore audio error when recovering from stuck state
    }
    try {
      writeSave({
        role,
        appearance,
        playerName: playerName.trim(),
        day,
        guyub,
        ghibah,
        dompet,
        kasRT01,
        totalMissionsDone: totalStatsRef.current.missions,
        totalJulidSurvived: totalStatsRef.current.julid,
        duesPaidMonth,
      });
    } catch {
      // ignore storage error
    }
    // Only do a full browser reload if WebGL context actually crashed or engine failed to load
    if (contextLost || engineLoadError) {
      forceHardReload();
      return;
    }
    // Fast soft reload: keep existing WebGL context alive when healthy to prevent mobile black screens
    if (!engineRef.current) {
      pendingReloadPosRef.current = {
        x: telemetry.x,
        z: telemetry.z,
        yaw: telemetry.yaw,
      };
      setReloadNonce((n) => n + 1);
    }
    void Promise.all([
      loadBuildingOverrides(),
      fetchBuildingProposals(adminTokenRef.current),
      fetchRooms(),
      fetchAnnouncements(),
    ]).then(([loadedOverrides, loadedProposals, loadedRooms, loadedAnnouncements]) => {
      overridesRef.current = loadedOverrides;
      setOverrides(loadedOverrides);
      setProposals(loadedProposals);
      setRooms(loadedRooms);
      setAnnouncements(loadedAnnouncements);
      if (engineRef.current) {
        const mergedOv = {
          ...loadedOverrides,
          ...deriveOverridesFromCustomBuildings(customBuildingsRef.current),
        };
        const lw = localRoadWidthsRef.current;
        const merged = mergeCustomBuildingsIntoMap(
          mergeCustomRoadsIntoMap(
            applyRoadWidthOverrides(rawMapDataRef.current, lw),
            customRoadsRef.current
          ),
          customBuildingsRef.current
        );
        engineRef.current.updateMap(
          { ...merged, buildings: merged.buildings.filter((b) => !mergedOv[b.id]?.demolished) },
          mergedOv,
          Object.keys(lw)
        );
      }
    });
    showToast({
      title: 'Game dimuat ulang',
      body: 'Tampilan 3D & koneksi diperbarui tanpa keluar atau login ulang.',
      tone: 'good',
    });
  };

  const roleProfile = ROLES_BY_ID[role];

  return (
    <div className="flex h-full w-full flex-col bg-[#0f1318]">
      {/* Full-bleed Responsive Viewport Stage (PC Desktop Wide, Tablet, Mobile Portrait & Landscape) */}
      <div
        className="relative h-full w-full overflow-hidden touch-none bg-[#12161c]"
        onPointerDown={onStagePointerDown}
        onPointerMove={onStagePointerMove}
        onPointerUp={onStagePointerUp}
        onPointerCancel={onStagePointerUp}
        onWheel={onStageWheel}
      >
        {/* Dedicated Isolated WebGL Mount */}
        <div ref={mountRef} className="absolute inset-0 h-full w-full" />

        {engineWanted && !engineReady && !contextLost && (screen !== 'title' || engineLoadError) && (
          <LoadingOverlay
            subtitle="Menyiapkan dunia 3D Dinoyo..."
            slow={loadingSlow}
            errorMessage={engineLoadError}
            onForceReload={forceHardReload}
            onLowGraphics={
              graphicsQuality !== 'rendah'
                ? () => {
                    try {
                      localStorage.setItem(GRAPHICS_QUALITY_STORAGE_KEY, 'rendah');
                    } catch {
                      // ignore storage error
                    }
                    forceHardReload();
                  }
                : undefined
            }
          />
        )}

        {contextLost && (
          <div className="pointer-events-auto absolute inset-0 z-[80] flex flex-col items-center justify-center bg-[#12161c] p-6 text-center">
            <div className="flex w-full max-w-[340px] flex-col items-center gap-3 rounded-2xl border border-white/10 bg-[#18202c]/95 px-5 py-5 shadow-2xl">
              <p className="font-display text-lg font-bold text-white">Tampilan 3D dijeda</p>
              <p className="text-xs text-white/65">
                Perangkat sedang memulihkan konteks WebGL. Jika layar tetap hitam, lakukan muat ulang paksa di bawah.
              </p>
              <HardRefreshGuide className="w-full" />
              <div className="flex w-full flex-wrap items-center justify-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={forceHardReload}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#f2b705] px-4 py-2.5 text-xs font-extrabold text-[#12161c] shadow-lg hover:bg-[#fcd34d] active:scale-95"
                >
                  <RotateCw className="h-4 w-4" />
                  Muat Ulang Paksa
                </button>
                {graphicsQuality !== 'rendah' && (
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        localStorage.setItem(GRAPHICS_QUALITY_STORAGE_KEY, 'rendah');
                      } catch {
                        // ignore storage error
                      }
                      forceHardReload();
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 active:scale-95"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                    Mode Ringan
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Title / Role Selection Overlay */}
        {screen === 'title' && (
          <TitleScreen
            selectedRole={role}
            playerName={playerName}
            onPlayerNameChange={setPlayerName}
            roomCode={roomCode}
            rooms={rooms}
            onSelectRoom={handleSelectRoom}
            onRefreshRooms={handleRefreshRooms}
            onOpenCreateLocation={() => setCreateLocationOpen(true)}
            onRequestDeleteRoom={(rm) => setDeleteTargetRoom(rm)}
            isAdmin={adminStatus.authenticated}
            adminToken={adminStatus.authenticated ? adminToken : null}
            pendingRoomDeleteCount={
              roomDeleteRequests.filter((r) => r.status === 'pending').length
            }
            latestAnnouncement={announcements[0] ?? null}
            onOpenAnnouncements={() => {
              setHighlightAnnouncementId(announcements[0]?.id ?? null);
              setAnnouncementModalOpen(true);
            }}
            onOpenAdminPanel={() => setReviewOpen(true)}
            onlineCount={peers.length + 1}
            onSelectRole={(r) => {
              audio.unlock();
              audio.playTap();
              setRole(r);
              const nextApp = getDefaultAppearanceForRole(r);
              setAppearance(nextApp);
              saveAppearance(nextApp);
              scheduleCloudProfileSync({ role: r, appearance: nextApp });
            }}
            appearance={appearance}
            onAppearanceChange={(nextApp) => {
              setAppearance(nextApp);
              saveAppearance(nextApp);
              scheduleCloudProfileSync({ appearance: nextApp });
            }}
            onStartNew={() => startDay(role, 1)}
            onContinue={() => saved && startDay(saved.role, saved.day, saved)}
            saved={saved}
            mapSource={mapData.source}
            authConfig={authConfig}
            authConfigLoading={authConfigLoading}
            authUser={authUser}
            authBusy={authBusy}
            authError={authError}
            onRetryAuthConfig={handleRetryAuthConfig}
            onGoogleCredential={handleGoogleCredential}
            onMenuOpenChange={(open) => {
              if (open) setEngineWanted(true);
            }}
            onPanelModeChange={(mode) => setCharPreviewMode(mode === 'char')}
            avatarLoadState={avatarLoadState}
          />
        )}

        {/* Quick zoom controls during Character customization preview */}
        {screen === 'title' && charPreviewMode && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            className="pointer-events-auto absolute right-3 top-16 z-40 flex flex-col gap-1.5"
          >
            <button
              type="button"
              onClick={() => engineRef.current?.zoomCamera(-0.8)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-[#151b23]/82 text-white shadow-lg active:scale-95"
              aria-label="Perbesar karakter"
              title="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.zoomCamera(0.8)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-[#151b23]/82 text-white shadow-lg active:scale-95"
              aria-label="Perkecil karakter"
              title="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Active Gameplay HUD (safe-area aware, responsive across portrait/landscape/tablet/PC) */}
        {screen === 'playing' && (
          <>
            {!(filmingOpen && filmingHudHidden) && (
            <header className={`pointer-events-none absolute inset-x-0 top-0 ${hudMenuOpen ? 'z-40' : 'z-20'} flex items-start justify-between gap-2.5 pl-safe pr-safe pt-safe px-3 pt-2.5 landscape-short:pt-1.5 lg:px-5 lg:pt-4`}>
              <RadarMiniMap
                map={mapData}
                playerX={telemetry.x}
                playerZ={telemetry.z}
                playerYaw={telemetry.yaw}
                beaconTarget={beaconTarget}
                activeThreat={telemetry.activeThreat}
                gotCleaned={gotCleaned}
                rondaVisited={rondaVisited}
                onOpenFullMap={() => {
                  audio.unlock();
                  audio.playTap();
                  setFullMapOpen(true);
                }}
              />

              <div className="flex flex-1 flex-col items-end gap-1 min-w-0">
                {/* Row 1: Current time, full untruncated weather, Menu trigger */}
                <div className="flex max-w-full flex-nowrap items-center justify-end gap-x-1.5 rounded-2xl border border-white/15 bg-[#151b23]/90 px-2.5 py-1 text-[10.5px] sm:text-[11px]">
                  <span className="shrink-0 font-mono font-semibold text-[#fcd34d] tabular-nums whitespace-nowrap">
                    {formatClock(minutes)} {activeTzLabel}
                  </span>
                  <span className="shrink-0 text-white/35" aria-hidden="true">·</span>
                  <span className="shrink-0 font-medium text-sky-200 whitespace-nowrap">
                    {weather.label} {weather.tempC}°
                  </span>
                  <div
                    className="relative pointer-events-auto ml-0.5 flex items-center"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      data-tour="menu"
                      onClick={(e) => {
                        e.stopPropagation();
                        audio.unlock();
                        audio.playTap();
                        setHudMenuOpen((prev) => !prev);
                      }}
                      className={`relative flex h-6 items-center gap-1 rounded-full px-2 text-[10px] font-bold transition active:scale-95 ${
                        hudMenuOpen
                          ? 'z-50 bg-[#fcd34d] text-[#12161c]'
                          : 'bg-white/10 text-white/90 hover:bg-white/20'
                      }`}
                      aria-label={hudMenuOpen ? 'Tutup Menu' : 'Buka Menu'}
                      title="Menu: Bangun, Kamera, Grafis, Radio, & Pengaturan"
                    >
                      {hudMenuOpen ? (
                        <X className="h-3.5 w-3.5" />
                      ) : (
                        <LayoutGrid className="h-3.5 w-3.5" />
                      )}
                      <span>Menu</span>
                      {!hudMenuOpen && pendingProposals.length > 0 && (
                        <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-extrabold text-white shadow">
                          {pendingProposals.length}
                        </span>
                      )}
                      {!hudMenuOpen && pendingProposals.length === 0 && mediaPlayingLabel && (
                        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#fcd34d] ring-2 ring-[#151b23]" />
                      )}
                    </button>

                    {hudMenuOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-40"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setHudMenuOpen(false);
                          }}
                        />
                        <div
                          className="absolute right-0 top-8 z-50 w-[268px] max-w-[calc(100vw-24px)] max-h-[calc(100vh-110px)] overflow-y-auto rounded-2xl border border-white/15 bg-[#12171f] p-2.5 text-[#f4f6f8] shadow-2xl"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-between border-b border-white/10 pb-2">
                            <span className="text-[11px] font-bold tracking-wide text-white/90">
                              Menu & Pengaturan
                            </span>
                            {fpsDisplay !== null && (
                              <span
                                className={`font-mono text-[10px] font-bold tabular-nums ${
                                  fpsDisplay >= 45
                                    ? 'text-[#6ee7b7]'
                                    : fpsDisplay >= 28
                                      ? 'text-[#fcd34d]'
                                      : 'text-rose-300'
                                }`}
                              >
                                {fpsDisplay} FPS
                              </span>
                            )}
                          </div>

                          {/* Info RT / Wilayah (moved from gameplay bottom to avoid overlapping phone button) */}
                          <div className="mt-2 rounded-xl border border-[#f2b705]/25 bg-[#19202b] px-2.5 py-2">
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <div className="flex min-w-0 items-center gap-1 text-[10.5px] font-bold text-[#fcd34d]">
                                <MapPin className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  {getRoomDisplayName(
                                    roomCode,
                                    rooms.find((r) => r.code === roomCode)?.displayName
                                  )}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                {roomFounder.id && roomFounder.id === clientIdRef.current && (
                                  <span className="inline-flex items-center gap-0.5 rounded-full border border-[#f2b705]/50 bg-[#f2b705]/20 px-1.5 py-[0.5px] text-[8.5px] font-bold text-[#fef08a]">
                                    <Award className="h-2.5 w-2.5" />
                                    Pendiri
                                  </span>
                                )}
                                {!authUser && !adminStatus.authenticated && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      audio.playTap();
                                      setHudMenuOpen(false);
                                      setScreen('title');
                                    }}
                                    className="rounded-full border border-amber-400/45 bg-amber-500/20 px-1.5 py-[0.5px] text-[8.5px] font-bold text-amber-100 hover:bg-amber-500/30"
                                  >
                                    Mode Tamu
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="mt-0.5 font-mono text-[9.5px] text-white/65 tabular-nums">
                              {peers.length + 1} warga · {customRoads.length} gang · {customBuildings.length} bangunan
                            </p>
                          </div>

                          {/* Bangun & Warga */}
                          <div className="mt-2">
                            <p className="mb-1.5 text-[9.5px] font-semibold uppercase tracking-wider text-white/45">
                              Warga & Bangunan
                            </p>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  audio.unlock();
                                  audio.playTap();
                                  setHudMenuOpen(false);
                                  setFullMapOpen(true);
                                }}
                                className="flex items-center gap-1.5 rounded-xl border border-[#4ade80]/35 bg-[#4ade80]/10 px-2.5 py-2 text-left text-[10.5px] font-semibold text-[#86efac] hover:bg-[#4ade80]/20 active:scale-95"
                              >
                                <Building2 className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">Bangun di Peta</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setHudMenuOpen(false);
                                  handleToggleProposeMode();
                                }}
                                className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left text-[10.5px] font-semibold active:scale-95 ${
                                  !authUser && !adminStatus.authenticated
                                    ? 'border-white/10 bg-white/5 text-white/40'
                                    : proposeMode
                                      ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                                      : 'border-[#f2b705]/35 bg-[#f2b705]/10 text-[#fcd34d] hover:bg-[#f2b705]/20'
                                }`}
                              >
                                <Pencil className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setHudMenuOpen(false);
                                  handleToggleDemolishMode();
                                }}
                                className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left text-[10.5px] font-semibold active:scale-95 ${
                                  !authUser && !adminStatus.authenticated
                                    ? 'border-white/10 bg-white/5 text-white/40'
                                    : demolishMode
                                      ? 'border-red-400 bg-red-500 text-white'
                                      : 'border-red-400/35 bg-red-500/10 text-red-300 hover:bg-red-500/20'
                                }`}
                              >
                                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">Hancurkan</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setHudMenuOpen(false);
                                  handleOpenReview();
                                }}
                                className={`relative flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left text-[10.5px] font-semibold active:scale-95 ${
                                  adminStatus.authenticated
                                    ? 'border-[#25a366]/55 bg-[#13291f] text-[#86efac]'
                                    : 'border-[#f2b705]/35 bg-white/5 text-[#fcd34d] hover:bg-white/10'
                                }`}
                              >
                                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">Pak Wali</span>
                                {pendingProposals.length > 0 && (
                                  <span className="ml-auto flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-extrabold text-white">
                                    {pendingProposals.length}
                                  </span>
                                )}
                              </button>
                              {announcements.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    audio.unlock();
                                    audio.playTap();
                                    setHudMenuOpen(false);
                                    setHighlightAnnouncementId(announcements[0]?.id ?? null);
                                    setAnnouncementModalOpen(true);
                                  }}
                                  className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left text-[10.5px] font-semibold active:scale-95 ${
                                    announcements[0].priority === 'darurat'
                                      ? 'border-rose-400/60 bg-[#2f1319] text-rose-200'
                                      : announcements[0].priority === 'penting'
                                        ? 'border-[#f2b705]/55 bg-[#2a210f] text-[#fde68a]'
                                        : 'border-[#38bdf8]/50 bg-[#0f2230] text-[#7dd3fc]'
                                  }`}
                                >
                                  <Megaphone className="h-3.5 w-3.5 shrink-0" />
                                  <span className="truncate">Pengumuman</span>
                                </button>
                              )}
                              {adminStatus.authenticated && adminToken && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      audio.unlock();
                                      audio.playTap();
                                      setHudMenuOpen(false);
                                      setEditingAdSlot(null);
                                      setAdsModalOpen(true);
                                    }}
                                    className="flex items-center gap-1.5 rounded-xl border border-[#fcd34d]/40 bg-[#fcd34d]/10 px-2.5 py-2 text-left text-[10.5px] font-semibold text-[#fcd34d] hover:bg-[#fcd34d]/20 active:scale-95"
                                  >
                                    <Megaphone className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">Kelola Iklan</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={exportingDocx}
                                    onClick={async () => {
                                      audio.unlock();
                                      audio.playTap();
                                      setExportingDocx(true);
                                      try {
                                        const { downloadAllDialoguesDocx } = await import(
                                          './game/dialogueDocxExport'
                                        );
                                        const res = await downloadAllDialoguesDocx();
                                        showToast({
                                          title: 'Obrolan berhasil diunduh',
                                          body: `${res.filename} (${res.npcCount} tokoh, ${res.arcCount} topik, ${res.nodeCount} node).`,
                                          tone: 'good',
                                        });
                                      } catch {
                                        showToast({
                                          title: 'Gagal mengunduh obrolan',
                                          body: 'Tidak dapat membuat file .docx saat ini. Coba lagi.',
                                          tone: 'warn',
                                        });
                                      } finally {
                                        setExportingDocx(false);
                                      }
                                    }}
                                    className="flex items-center gap-1.5 rounded-xl border border-[#38bdf8]/45 bg-[#0f2230] px-2.5 py-2 text-left text-[10.5px] font-semibold text-[#7dd3fc] hover:bg-[#17354a] active:scale-95 disabled:opacity-60"
                                  >
                                    <FileDown className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">
                                      {exportingDocx ? LOADING_TEXT : 'Obrolan .docx'}
                                    </span>
                                  </button>
                                </>
                              )}
                              <a
                                href={PROMO_WHATSAPP_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => {
                                  audio.unlock();
                                  audio.playTap();
                                  setHudMenuOpen(false);
                                }}
                                className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/55 bg-emerald-500/20 px-3 py-2 text-[11px] font-extrabold text-emerald-200 hover:bg-emerald-500/30 active:scale-[0.99]"
                              >
                                <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                                <span>Pasang Iklan</span>
                              </a>
                            </div>
                          </div>

                          {/* Kamera & Cahaya */}
                          <div className="mt-2.5 border-t border-white/10 pt-2">
                            <p className="mb-1.5 text-[9.5px] font-semibold uppercase tracking-wider text-white/45">
                              Kamera & Lampu
                            </p>
                            <div className="grid grid-cols-5 gap-1">
                              <button
                                type="button"
                                onClick={() => engineRef.current?.zoomCamera(-2.6)}
                                aria-label="Zoom In"
                                title="Perbesar kamera"
                                className="flex h-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white hover:bg-white/10 active:scale-95"
                              >
                                <ZoomIn className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => engineRef.current?.zoomCamera(2.6)}
                                aria-label="Zoom Out"
                                title="Perkecil kamera"
                                className="flex h-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white hover:bg-white/10 active:scale-95"
                              >
                                <ZoomOut className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  handleToggleAlleyCam();
                                }}
                                aria-label={alleyCamMode ? 'Kamera Normal' : 'Kamera Atas Gang Sempit'}
                                title={alleyCamMode ? 'Kamera Normal' : 'Kamera Atas (Gang Sempit)'}
                                className={`flex h-9 items-center justify-center rounded-lg border active:scale-95 ${
                                  alleyCamMode
                                    ? 'border-[#38bdf8] bg-[#38bdf8] text-[#12161c]'
                                    : 'border-white/15 bg-white/5 text-white/80 hover:bg-white/10'
                                }`}
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  audio.unlock();
                                  audio.playTap();
                                  const isDark =
                                    minutes / 60 >= 16.5 ||
                                    minutes / 60 < 6 ||
                                    weather.condition === 'hujan' ||
                                    weather.condition === 'deras';
                                  setHeadlampMode((prev) =>
                                    prev === 'auto' ? (isDark ? 'off' : 'on') : prev === 'on' ? 'off' : 'on'
                                  );
                                }}
                                aria-label="Toggle Senter Kepala"
                                title={
                                  headlampMode === 'on'
                                    ? 'Senter Kepala: Nyala'
                                    : headlampMode === 'off'
                                      ? 'Senter Kepala: Mati'
                                      : 'Senter Kepala: Otomatis'
                                }
                                className={`flex h-9 items-center justify-center rounded-lg border active:scale-95 ${
                                  headlampMode === 'on' ||
                                  (headlampMode === 'auto' &&
                                    (minutes / 60 >= 16.5 ||
                                      minutes / 60 < 6 ||
                                      weather.condition === 'hujan' ||
                                      weather.condition === 'deras'))
                                    ? 'border-[#fcd34d]/60 bg-[#fcd34d]/20 text-[#fde047]'
                                    : 'border-white/15 bg-white/5 text-white/65 hover:bg-white/10'
                                }`}
                              >
                                {headlampMode === 'off' ? (
                                  <FlashlightOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Flashlight className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  audio.unlock();
                                  audio.playTap();
                                  setDofEnabled((prev) => {
                                    const next = !prev;
                                    try {
                                      localStorage.setItem('oyi_dof_enabled_v1', next ? '1' : '0');
                                    } catch {
                                      // ignore storage quota errors
                                    }
                                    return next;
                                  });
                                }}
                                aria-label="Toggle Depth of Field"
                                title={
                                  dofEnabled
                                    ? 'Blur Latar (DoF): Aktif'
                                    : 'Blur Latar (DoF): Mati'
                                }
                                className={`flex h-9 items-center justify-center rounded-lg border active:scale-95 ${
                                  dofEnabled
                                    ? 'border-[#38bdf8]/60 bg-[#38bdf8]/20 text-[#7dd3fc]'
                                    : 'border-white/15 bg-white/5 text-white/65 hover:bg-white/10'
                                }`}
                              >
                                <Aperture className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <div className="mt-1.5 grid grid-cols-2 gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  audio.unlock();
                                  audio.playTap();
                                  const next = !hideBuildingLabels;
                                  setHideBuildingLabels(next);
                                  try {
                                    localStorage.setItem(
                                      'oyi_hide_building_labels_v1',
                                      next ? '1' : '0'
                                    );
                                  } catch {
                                    // ignore storage quota errors
                                  }
                                  engineRef.current?.setLabelVisibility(
                                    next || filmingCleanLabels,
                                    hideCharacterLabels || filmingCleanLabels
                                  );
                                }}
                                aria-pressed={hideBuildingLabels}
                                title={
                                  hideBuildingLabels
                                    ? 'Tampilkan label bangunan, nama jalan, & status rusak'
                                    : 'Sembunyikan label bangunan, nama jalan, & status rusak'
                                }
                                className={`flex h-8 items-center justify-center gap-1 rounded-lg border px-1.5 text-[10px] font-semibold active:scale-95 ${
                                  hideBuildingLabels
                                    ? 'border-rose-400/55 bg-rose-500/20 text-rose-200'
                                    : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/10'
                                }`}
                              >
                                {hideBuildingLabels ? (
                                  <EyeOff className="h-3 w-3 shrink-0" />
                                ) : (
                                  <Building2 className="h-3 w-3 shrink-0" />
                                )}
                                <span className="truncate">
                                  {hideBuildingLabels ? 'Bangunan: Off' : 'Label Bangunan'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  audio.unlock();
                                  audio.playTap();
                                  const next = !hideCharacterLabels;
                                  setHideCharacterLabels(next);
                                  try {
                                    localStorage.setItem(
                                      'oyi_hide_char_labels_v1',
                                      next ? '1' : '0'
                                    );
                                  } catch {
                                    // ignore storage quota errors
                                  }
                                  engineRef.current?.setLabelVisibility(
                                    hideBuildingLabels || filmingCleanLabels,
                                    next || filmingCleanLabels
                                  );
                                }}
                                aria-pressed={hideCharacterLabels}
                                title={
                                  hideCharacterLabels
                                    ? 'Tampilkan nama pemain, penanda NPC, & label ancaman'
                                    : 'Sembunyikan nama pemain, penanda NPC, & label ancaman'
                                }
                                className={`flex h-8 items-center justify-center gap-1 rounded-lg border px-1.5 text-[10px] font-semibold active:scale-95 ${
                                  hideCharacterLabels
                                    ? 'border-rose-400/55 bg-rose-500/20 text-rose-200'
                                    : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/10'
                                }`}
                              >
                                {hideCharacterLabels ? (
                                  <EyeOff className="h-3 w-3 shrink-0" />
                                ) : (
                                  <Users className="h-3 w-3 shrink-0" />
                                )}
                                <span className="truncate">
                                  {hideCharacterLabels ? 'Karakter: Off' : 'Label Karakter'}
                                </span>
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                audio.unlock();
                                audio.playTap();
                                setHudMenuOpen(false);
                                setFilmingOpen(true);
                                setFilmingHudHidden(true);
                              }}
                              className="mt-1.5 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[#f2b705]/55 bg-[#f2b705]/18 text-[10.5px] font-bold text-[#fde047] hover:bg-[#f2b705]/28 active:scale-95"
                            >
                              <Clapperboard className="h-3.5 w-3.5" />
                              <span>Mode Syuting (Teaser)</span>
                            </button>
                          </div>

                          {/* Kualitas Grafis */}
                          <div className="mt-2.5 border-t border-white/10 pt-2">
                            <div className="mb-1.5 flex items-center gap-1 text-[9.5px] font-semibold uppercase tracking-wider text-white/45">
                              <SlidersHorizontal className="h-3 w-3" />
                              <span>Kualitas Grafis</span>
                            </div>
                            <div className="grid grid-cols-3 gap-1">
                              {GRAPHICS_QUALITY_OPTIONS.map((opt) => {
                                const active = graphicsQuality === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => {
                                      audio.playTap();
                                      setGraphicsQuality(opt.id);
                                      engineRef.current?.setGraphicsQuality(opt.id, true);
                                      try {
                                        localStorage.setItem(GRAPHICS_QUALITY_STORAGE_KEY, opt.id);
                                      } catch {
                                        // ignore storage errors
                                      }
                                    }}
                                    title={opt.hint}
                                    className={`flex items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 text-[10.5px] font-bold transition active:scale-95 ${
                                      active
                                        ? 'border-[#fcd34d] bg-[#fcd34d] text-[#12161c]'
                                        : 'border-white/10 bg-white/5 text-white/80 hover:bg-white/10'
                                    }`}
                                  >
                                    {active && <Check className="h-3 w-3 shrink-0" />}
                                    <span>{opt.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Suara, Muat Ulang & Akun */}
                          <div className="mt-2.5 border-t border-white/10 pt-2 space-y-1">
                            <div className="grid grid-cols-3 gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  audio.unlock();
                                  audio.playTap();
                                  setHudMenuOpen(false);
                                  setMediaOpen((v) => !v);
                                }}
                                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1.5 text-[9.5px] font-semibold active:scale-95 ${
                                  mediaPlayingLabel || mediaOpen
                                    ? 'border-[#fcd34d]/50 bg-[#fcd34d]/15 text-[#fcd34d]'
                                    : 'border-white/10 bg-white/5 text-white/80 hover:bg-white/10'
                                }`}
                              >
                                <Radio className="h-3.5 w-3.5" />
                                <span className="truncate max-w-full">
                                  {mediaPlayingLabel ? 'Radio On' : 'Radio'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={toggleMute}
                                className="flex flex-col items-center justify-center gap-0.5 rounded-lg border border-white/10 bg-white/5 px-1 py-1.5 text-[9.5px] font-semibold text-white/80 hover:bg-white/10 active:scale-95"
                              >
                                {muted ? (
                                  <VolumeX className="h-3.5 w-3.5 text-rose-300" />
                                ) : (
                                  <Volume2 className="h-3.5 w-3.5" />
                                )}
                                <span>{muted ? 'Bisu' : 'Suara'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setHudMenuOpen(false);
                                  handleReloadGame();
                                }}
                                className="flex flex-col items-center justify-center gap-0.5 rounded-lg border border-white/10 bg-white/5 px-1 py-1.5 text-[9.5px] font-semibold text-white/80 hover:bg-white/10 hover:text-[#fde68a] active:scale-95"
                              >
                                <RotateCw className="h-3.5 w-3.5" />
                                <span>Muat Ulang</span>
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                audio.playTap();
                                setHudMenuOpen(false);
                                setDesktopInfoOpen((v) => !v);
                              }}
                              className="hidden desktop-fine:flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 py-1.5 text-[10.5px] font-semibold text-white/85 hover:bg-white/10 active:scale-95"
                            >
                              <Keyboard className="h-3.5 w-3.5 text-[#fcd34d]" />
                              <span>{desktopInfoOpen ? 'Tutup Info & Kontrol' : 'Info & Kontrol'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                audio.unlock();
                                audio.playTap();
                                setHudMenuOpen(false);
                                setTourOpen(true);
                              }}
                              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#f2b705]/30 bg-[#f2b705]/10 py-1.5 text-[10.5px] font-semibold text-[#fde68a] hover:bg-[#f2b705]/20 active:scale-95"
                            >
                              <Compass className="h-3.5 w-3.5 text-[#fcd34d]" />
                              <span>Panduan Fitur</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                audio.playTap();
                                setHorizonDebug((prev) => {
                                  const next = !prev;
                                  try {
                                    localStorage.setItem('oyi_horizon_debug_v1', next ? '1' : '0');
                                  } catch {
                                    // ignore storage errors
                                  }
                                  if (!next) {
                                    setDebugOverrideCoords(null);
                                    setHorizonDebugFrame(null);
                                  }
                                  return next;
                                });
                              }}
                              className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-1.5 text-[10.5px] font-semibold active:scale-95 ${
                                horizonDebug
                                  ? 'border-sky-300/60 bg-sky-500/20 text-sky-100'
                                  : 'border-white/10 bg-white/5 text-white/85 hover:bg-white/10'
                              }`}
                            >
                              <Mountain className="h-3.5 w-3.5 text-sky-300" />
                              <span>
                                {horizonDebug ? 'Matikan Debug Langit & Gunung' : 'Debug Langit & Gunung'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                audio.playTap();
                                setPerfDebug((prev) => {
                                  const next = !prev;
                                  try {
                                    localStorage.setItem('oyi_perf_debug_v1', next ? '1' : '0');
                                  } catch {
                                    // ignore storage errors
                                  }
                                  if (!next) setPerfStats(null);
                                  return next;
                                });
                              }}
                              className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-1.5 text-[10.5px] font-semibold active:scale-95 ${
                                perfDebug
                                  ? 'border-emerald-300/60 bg-emerald-500/20 text-emerald-100'
                                  : 'border-white/10 bg-white/5 text-white/85 hover:bg-white/10'
                              }`}
                            >
                              <Activity className="h-3.5 w-3.5 text-emerald-300" />
                              <span>
                                {perfDebug ? 'Matikan Debug Performa' : 'Debug Performa (FPS)'}
                              </span>
                            </button>

                            <p className="pt-1 text-center text-[8.5px] leading-snug text-white/45">
                              {HORIZON_CREDIT}
                            </p>

                            {authUser && (
                              <button
                                type="button"
                                onClick={() => {
                                  audio.playTap();
                                  setHudMenuOpen(false);
                                  handleLogoutGoogle();
                                }}
                                title={`Keluar (${authUser.email})`}
                                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 py-1.5 text-[10.5px] font-bold text-rose-200 hover:bg-rose-500/25 active:scale-95"
                              >
                                <LogOut className="h-3.5 w-3.5 shrink-0" />
                                <span>Keluar Akun</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Row 2: Explicitly labeled next Adzan, Guyub, Dompet, slim stamina bar (+ alert badges when active) */}
                <div className="flex max-w-full flex-wrap items-center justify-end gap-x-1.5 gap-y-1 rounded-2xl border border-white/12 bg-[#151b23]/88 px-2.5 py-1 text-[9.5px] sm:text-[10px] font-mono tabular-nums">
                  <span className="text-[#fde68a] whitespace-nowrap">
                    Adzan {nextAdzan.name} {nextAdzan.timeStr}
                  </span>
                  <span className="text-white/30" aria-hidden="true">·</span>
                  <span className="text-[#6ee7b7] whitespace-nowrap">G {guyub}</span>
                  <span className="text-white/30" aria-hidden="true">·</span>
                  <span className="text-white whitespace-nowrap">{formatRupiah(dompet)}</span>
                  <div
                    className="ml-0.5 h-1.5 w-12 sm:w-16 shrink-0 overflow-hidden rounded-full bg-black/50 border border-white/10"
                    title={`Stamina ${Math.round(stamina)}%`}
                  >
                    <div
                      className="h-full bg-[#38bdf8] origin-left transition-transform duration-150"
                      style={{ transform: `scaleX(${stamina / 100})` }}
                    />
                  </div>
                </div>

                {/* Dedicated one-tap button to hide/show all floating labels */}
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    data-tour="labels"
                    onClick={(e) => {
                      e.stopPropagation();
                      audio.unlock();
                      audio.playTap();
                      const allHidden = hideBuildingLabels && hideCharacterLabels;
                      const nextHidden = !allHidden;
                      setHideBuildingLabels(nextHidden);
                      setHideCharacterLabels(nextHidden);
                      if (!nextHidden && filmingCleanLabels) {
                        setFilmingCleanLabels(false);
                      }
                      try {
                        localStorage.setItem('oyi_hide_building_labels_v1', nextHidden ? '1' : '0');
                        localStorage.setItem('oyi_hide_char_labels_v1', nextHidden ? '1' : '0');
                      } catch {
                        // ignore storage quota errors
                      }
                      engineRef.current?.setLabelVisibility(nextHidden, nextHidden);
                    }}
                    aria-pressed={hideBuildingLabels || hideCharacterLabels}
                    title={
                      hideBuildingLabels && hideCharacterLabels
                        ? 'Tampilkan semua label melayang (bangunan, jalan, kerusakan, & karakter)'
                        : 'Sembunyikan semua label melayang (papan nama fisik tetap tampil)'
                    }
                    className={`pointer-events-auto flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[10px] font-bold shadow-md transition active:scale-95 ${
                      hideBuildingLabels && hideCharacterLabels
                        ? 'border-rose-400/65 bg-rose-600/90 text-white'
                        : hideBuildingLabels || hideCharacterLabels
                          ? 'border-amber-400/55 bg-amber-900/85 text-amber-100'
                          : 'border-white/20 bg-[#151b23]/90 text-white/90 hover:bg-[#1f2937]'
                    }`}
                  >
                    {hideBuildingLabels || hideCharacterLabels ? (
                      <EyeOff className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Eye className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="whitespace-nowrap">
                      {hideBuildingLabels && hideCharacterLabels
                        ? 'Label: Off'
                        : 'Sembunyikan Label'}
                    </span>
                  </button>
                </div>

                {(floodStatus.raining && floodStatus.hasRiver) ||
                hasSecurityAlert ||
                damagedFacilities.length > 0 ||
                trafficInfo.level === 'padat' ||
                trafficInfo.level === 'ramai' ? (
                  <div className="flex max-w-full flex-wrap items-center justify-end gap-1">
                    {floodStatus.raining && floodStatus.hasRiver && (
                      floodStatus.flooded ? (
                        <button
                          type="button"
                          onClick={() => {
                            audio.unlock();
                            audio.playTap();
                            showFloodInfoToast();
                          }}
                          className="pointer-events-auto rounded-md px-1.5 py-0.5 text-[9px] font-bold whitespace-nowrap bg-amber-500/25 text-amber-200 border border-amber-400/50 active:scale-95"
                          title="Jalan melambat karena banjir/genangan. Ketuk untuk info pembenahan saluran got & sampah."
                        >
                          Banjir · Lambat
                        </button>
                      ) : (
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[9px] font-bold whitespace-nowrap bg-emerald-500/25 text-emerald-200 border border-emerald-400/50"
                          title="Saluran air terhubung ke sungai — wilayah aman dari banjir."
                        >
                          Bebas Banjir
                        </span>
                      )
                    )}
                    {hasSecurityAlert && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          audio.unlock();
                          audio.playTap();
                          setShowSecurityInfo(true);
                        }}
                        className={`pointer-events-auto flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-bold border shadow active:scale-95 ${
                          isRawan
                            ? 'bg-red-600/95 text-white border-red-300/70'
                            : 'bg-amber-900/90 text-amber-100 border-amber-400/55'
                        }`}
                      >
                        <ShieldAlert className="h-2.5 w-2.5 shrink-0" />
                        <span>
                          {isRawan
                            ? `RAWAN x${threatNeglectStreak}`
                            : warungClosed
                              ? 'Warung Tutup'
                              : `${stolenProps.length} Barang Raib`}
                        </span>
                      </button>
                    )}
                    {damagedFacilities.length > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          audio.unlock();
                          audio.playTap();
                          setShowSecurityInfo(true);
                        }}
                        className="pointer-events-auto rounded-md bg-red-900/95 px-1.5 py-0.5 text-[9px] font-bold text-red-100 border border-red-400/60 shadow active:scale-95"
                        title="Ketuk untuk lihat & perbaiki fasilitas rusak"
                      >
                        {damagedFacilities.length} Rusak
                      </button>
                    )}
                    {(trafficInfo.level === 'padat' || trafficInfo.level === 'ramai') && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold border ${
                          trafficInfo.level === 'padat'
                            ? 'bg-orange-600/90 text-white border-orange-300/60'
                            : 'bg-amber-900/85 text-amber-100 border-amber-400/45'
                        }`}
                      >
                        {trafficInfo.label}
                      </span>
                    )}
                  </div>
                ) : null}
              </div>
            </header>
            )}

            {horizonDebug && (
              <HorizonDebugOverlay
                frame={horizonDebugFrame}
                weather={weather}
                minutes={minutes}
                tzLabel={activeTzLabel}
                isTestingMalang={debugOverrideCoords !== null}
                onToggleTestMalang={() => {
                  audio.playTap();
                  setDebugOverrideCoords((prev) => (prev ? null : MALANG_DEBUG_COORDS));
                }}
                onClose={() => {
                  audio.playTap();
                  setHorizonDebug(false);
                  setDebugOverrideCoords(null);
                  setHorizonDebugFrame(null);
                  try {
                    localStorage.setItem('oyi_horizon_debug_v1', '0');
                  } catch {
                    // ignore
                  }
                }}
              />
            )}

            {perfDebug && (
              <PerfDebugOverlay
                stats={perfStats}
                onClose={() => {
                  audio.playTap();
                  setPerfDebug(false);
                  setPerfStats(null);
                  try {
                    localStorage.setItem('oyi_perf_debug_v1', '0');
                  } catch {
                    // ignore storage errors
                  }
                }}
              />
            )}

            {mediaMounted && (
              <Suspense fallback={mediaOpen ? <LoadingOverlay compact /> : null}>
                <MediaPlayerWidget
                  open={mediaOpen}
                  onOpen={() => setMediaOpen(true)}
                  onClose={() => setMediaOpen(false)}
                  gameMuted={muted}
                  onToggleGameMute={toggleMute}
                  onPlayingChange={setMediaPlayingLabel}
                />
              </Suspense>
            )}

            {/* Live Adzan Banner */}
            {adzanBanner && (
              <div className="pointer-events-auto absolute inset-x-3 sm:left-1/2 sm:right-auto sm:w-full sm:max-w-[460px] sm:-translate-x-1/2 top-[calc(max(0.75rem,env(safe-area-inset-top))+118px)] sm:top-[calc(max(0.75rem,env(safe-area-inset-top))+100px)] landscape-short:top-[calc(max(0.5rem,env(safe-area-inset-top))+72px)] z-35 flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/60 bg-[#0d2a1f]/95 px-3.5 py-2.5 text-white shadow-xl">
                <div>
                  <p className="text-xs font-bold text-emerald-300">
                    Waktu Adzan {adzanBanner.name} · {adzanBanner.timeStr} {activeTzLabel}
                  </p>
                  <p className="text-[10px] text-emerald-100/80">
                    Wilayah {activeRoomDisplayName || 'sekitarmu'} ·{' '}
                    {PRAYER_ORDER.map((p) => `${p[0]} ${prayerSchedule[p]}`).join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAdzanBanner(null)}
                  className="shrink-0 rounded-lg border border-white/20 px-2 py-1 text-[10px] font-semibold text-white/80"
                >
                  Tutup
                </button>
              </div>
            )}

            {/* Incoming WA Toast Banner */}
            {toast && (
              <button
                type="button"
                onClick={() => {
                  if (toast.tone === 'wa') handleOpenPhone();
                  setToast(null);
                }}
                className={`pointer-events-auto absolute inset-x-3 sm:left-1/2 sm:right-auto sm:w-full sm:max-w-[440px] sm:-translate-x-1/2 top-[calc(max(0.75rem,env(safe-area-inset-top))+118px)] sm:top-[calc(max(0.75rem,env(safe-area-inset-top))+100px)] landscape-short:top-[calc(max(0.5rem,env(safe-area-inset-top))+72px)] z-30 flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left shadow-xl transition-transform active:scale-[0.98] ${
                  toast.tone === 'wa'
                    ? 'border-[#25a366]/65 bg-[#13291f]/95 text-white'
                    : toast.tone === 'good'
                      ? 'border-[#2e9e6b]/50 bg-[#152820]/95 text-white'
                      : 'border-white/15 bg-[#151b23]/94 text-white'
                }`}
              >
                {toast.tone === 'wa' && (
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#4ade80]" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold leading-tight truncate">{toast.title}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-white/80 line-clamp-3">
                    {toast.body}
                  </p>
                </div>
              </button>
            )}

            {/* Active Propose / Demolish Mode compact pill */}
            {proposeMode &&
              !transformingBuilding &&
              !dialogue &&
              !phoneOpen &&
              !miniGame &&
              !fullMapOpen &&
              !reviewOpen &&
              !editingBuilding &&
              !editingRoad &&
              !demolishTarget &&
              !showSecurityInfo && (
                <div className="pointer-events-auto absolute left-3 pl-safe top-[calc(max(0.5rem,env(safe-area-inset-top))+88px)] sm:top-[calc(max(0.75rem,env(safe-area-inset-top))+96px)] landscape-short:top-[calc(max(0.5rem,env(safe-area-inset-top))+72px)] lg:left-5 lg:top-[128px] z-20 flex items-center gap-2 rounded-xl border border-[#f2b705]/60 bg-[#151b23]/92 px-3 py-1.5 text-[11px] text-[#fcd34d]">
                  <span className="font-semibold">Edit: ketuk bangunan / jalan</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleProposeMode();
                    }}
                    className="rounded-lg bg-[#f2b705] px-2 py-0.5 text-[10px] font-bold text-[#12161c]"
                  >
                    Selesai
                  </button>
                </div>
              )}

            {demolishMode &&
              !transformingBuilding &&
              !dialogue &&
              !phoneOpen &&
              !miniGame &&
              !fullMapOpen &&
              !reviewOpen &&
              !editingBuilding &&
              !demolishTarget &&
              !showSecurityInfo && (
                <div
                  className="pointer-events-auto absolute left-3 pl-safe top-[calc(max(0.5rem,env(safe-area-inset-top))+88px)] sm:top-[calc(max(0.75rem,env(safe-area-inset-top))+96px)] landscape-short:top-[calc(max(0.5rem,env(safe-area-inset-top))+72px)] lg:left-5 lg:top-[128px] z-20 flex items-center gap-2 rounded-xl border border-red-400/70 bg-[#261114]/95 px-3 py-1.5 text-[11px] text-red-100 shadow-lg"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0 text-red-300" />
                  <span className="font-semibold">
                    {adminStatus.authenticated
                      ? 'Pak Wali: ketuk bangunan / fasum / benda apa pun'
                      : 'Hancurkan: ketuk bangunan / benda buatanmu sendiri'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleDemolishMode();
                    }}
                    className="rounded-lg bg-red-500 px-2 py-0.5 text-[10px] font-bold text-white"
                  >
                    Selesai
                  </button>
                </div>
              )}

            {/* Desktop Info & Keyboard Shortcuts Drawer (opened from Menu) */}
            {desktopInfoOpen && !transformingBuilding && !dialogue && !phoneOpen && !miniGame && !fullMapOpen && !reviewOpen && !editingBuilding && !demolishTarget && !showSecurityInfo && !balaiOpen && !activeBoardGame && (
              <div
                className="pointer-events-auto hidden desktop-fine:flex flex-col items-start gap-2 absolute left-5 bottom-5 z-20"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div className="w-[260px] rounded-2xl border border-white/15 bg-[#12171f] p-3.5 text-xs text-[#f4f6f8] shadow-2xl">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <div>
                      <p className="font-display text-sm font-bold leading-tight text-white">
                        {playerName.trim() || roleProfile.label}
                      </p>
                      <p className="text-[10px] text-[#fcd34d]">
                        {roleProfile.label} · {getGuyubTitle(guyub)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDesktopInfoOpen(false)}
                      aria-label="Tutup panel info"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white/75 hover:bg-white/10"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2.5 space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-white/55">Guyub</span>
                      <span className="font-mono tabular-nums text-[#6ee7b7]">{guyub}/100</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/55">Bahan Ghibah</span>
                      <span className="font-mono tabular-nums text-[#fca5a5]">
                        {ghibah}/100 · {getJulidTierLabel(ghibah)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/55">Dompet</span>
                      <span className="font-mono tabular-nums">{formatRupiah(dompet)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/55">Kas RT</span>
                      <span className="font-mono tabular-nums text-[#fcd34d]">
                        {formatRupiah(kasRT01)}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2.5 space-y-0.5 border-t border-white/10 pt-2 text-[10px] text-white/65">
                    <p className="font-semibold text-white/85">Kontrol Keyboard & Mouse</p>
                    <p>WASD / Panah · Jalan · Shift · Lari</p>
                    <p>E / Spasi · Aksi · J / F · Pukul · K / G · Sleding</p>
                    <p>P · HP Warga · M · Peta OpenStreetMap</p>
                    <p>Seret / Scroll · Putar & Zoom kamera</p>
                  </div>
                  {authUser && (
                    <button
                      type="button"
                      onClick={() => {
                        audio.playTap();
                        handleLogoutGoogle();
                      }}
                      className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25 active:scale-95"
                    >
                      <LogOut className="h-3.5 w-3.5 shrink-0" />
                      <span>Keluar Akun</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Single-line Empty Land / Builder CTA or Objective Reminder above Thumb Zone */}
            {!transformingBuilding && !dialogue && !phoneOpen && !miniGame && !fullMapOpen && !reviewOpen && !editingBuilding && !demolishTarget && !showSecurityInfo && !balaiOpen && !activeBoardGame && (
              <div className="pointer-events-none absolute inset-x-4 bottom-[148px] landscape-short:bottom-3 desktop-fine:bottom-5 z-10 flex flex-col items-center gap-1 text-center">
                <FirstTimeHintBar
                  visible={
                    tourSeen &&
                    !tourOpen &&
                    !filmingOpen &&
                    !hudMenuOpen &&
                    !toast &&
                    !proposeMode &&
                    !demolishMode
                  }
                  unreadWa={unreadWa}
                  tried={triedFeatures}
                  dismissed={hintsDismissed}
                  onTrigger={handleHintTrigger}
                  onDismiss={() => {
                    audio.playTap();
                    setHintsDismissed(true);
                    saveHintsDismissed(true);
                  }}
                />
                {floodStatus.raining && floodStatus.flooded && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      audio.unlock();
                      audio.playTap();
                      showFloodInfoToast();
                    }}
                    className="pointer-events-auto max-w-[340px] sm:max-w-[460px] rounded-xl border border-amber-400/60 bg-[#2a1f0b]/92 px-3 py-1.5 text-[10.5px] font-semibold leading-snug text-amber-100 shadow-lg active:scale-95 transition-transform"
                  >
                    Jalan melambat karena banjir/genangan ·{' '}
                    {cloggedGotCount > 0
                      ? `Benahi got atau bersihkan ${cloggedGotCount} sampah penyumbat`
                      : 'Benahi saluran got air ke sungai di Peta'}
                  </button>
                )}
                {customRoads.length === 0 && customBuildings.length === 0 ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      audio.unlock();
                      audio.playTap();
                      setFullMapOpen(true);
                    }}
                    className="pointer-events-auto flex items-center gap-2 rounded-xl border border-[#4ade80]/60 bg-[#10291b]/95 px-3.5 py-2 text-xs font-bold text-[#dcfce7] shadow-lg active:scale-95 transition-transform"
                  >
                    <Building2 className="h-4 w-4 text-[#4ade80]" />
                    <span>Lahan kosong · Cek WA Pak RT / Buka Peta</span>
                  </button>
                ) : beaconTarget ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      audio.playTap();
                      setFullMapOpen(true);
                    }}
                    className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-[#f2b705]/45 bg-[#12161c]/88 px-3 py-1.5 text-xs font-semibold text-white active:scale-95 transition-transform"
                  >
                    <span className="truncate max-w-[230px] text-[#fcd34d]">
                      {beaconTarget.label}
                    </span>
                    {distanceMeters !== null && (
                      <span className="shrink-0 font-mono text-[11px] text-white/85 tabular-nums">
                        · {distanceMeters} m
                      </span>
                    )}
                  </button>
                ) : (
                  activeMission && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        audio.playTap();
                        setFullMapOpen(true);
                      }}
                      className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-[#4ade80]/50 bg-[#10291b]/90 px-3 py-1.5 text-xs font-semibold text-[#dcfce7] active:scale-95 transition-transform"
                    >
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-[#4ade80]" />
                      <span className="truncate max-w-[240px]">
                        {activeMission.title}
                      </span>
                    </button>
                  )
                )}
              </div>
            )}

            {/* One-Handed Portrait Controls */}
            {!(filmingOpen && filmingHudHidden) && !transformingBuilding && !dialogue && !privateChatPeer && !phoneOpen && !miniGame && !fullMapOpen && !reviewOpen && !editingBuilding && !demolishTarget && !showSecurityInfo && !balaiOpen && !activeBoardGame && (
              <TouchControls
                onJoystick={(x, y) => engineRef.current?.setJoystick(x, y)}
                onSprint={(active) => engineRef.current?.setSprint(active)}
                onAction={triggerInteraction}
                onPunch={() => {
                  audio.unlock();
                  audio.playPunch();
                  engineRef.current?.triggerPunch();
                }}
                onSlide={() => {
                  audio.unlock();
                  audio.playSlide();
                  engineRef.current?.triggerSlide();
                }}
                onOpenPhone={handleOpenPhone}
                activePrompt={activePrompt}
                unreadWa={unreadWa}
                phoneAlertPulse={phoneAlertPulse}
              />
            )}

            <FilmingStudioBar
              open={filmingOpen}
              engineRef={engineRef}
              hudHidden={filmingHudHidden}
              onHudHiddenChange={setFilmingHudHidden}
              cleanLabels={filmingCleanLabels}
              onCleanLabelsChange={(clean) => {
                setFilmingCleanLabels(clean);
                engineRef.current?.setLabelVisibility(
                  hideBuildingLabels || clean,
                  hideCharacterLabels || clean
                );
              }}
              onClose={() => {
                setFilmingOpen(false);
                setFilmingHudHidden(false);
                setFilmingCleanLabels(false);
                engineRef.current?.setLabelVisibility(hideBuildingLabels, hideCharacterLabels);
              }}
              onNotify={(title, body, tone) => {
                showToast({
                  title,
                  body,
                  tone: tone === 'good' ? 'good' : tone === 'warn' ? 'warn' : 'info',
                });
              }}
            />

            <FeatureTourOverlay
              open={tourOpen}
              onFinish={() => {
                setTourOpen(false);
                setTourSeen(true);
                try {
                  localStorage.setItem(FEATURE_TOUR_STORAGE_KEY, '1');
                } catch {
                  // ignore storage errors
                }
              }}
            />

            {/* Incoming Balai RT Game Invite banner (outside modal) */}
            {incomingGameInvite && !balaiOpen && !activeBoardGame && (
              <div className="pointer-events-auto absolute inset-x-3 sm:left-1/2 sm:right-auto sm:w-full sm:max-w-[440px] sm:-translate-x-1/2 top-[calc(max(0.75rem,env(safe-area-inset-top))+118px)] sm:top-[calc(max(0.75rem,env(safe-area-inset-top))+100px)] landscape-short:top-[calc(max(0.5rem,env(safe-area-inset-top))+72px)] z-35 rounded-2xl border border-[#eab308]/60 bg-[#2b2410]/95 p-3 shadow-xl">
                <p className="text-xs font-bold text-[#fde047]">
                  Tantangan {incomingGameInvite.game === 'karambol' ? 'Karambol' : 'Catur'} dari{' '}
                  {incomingGameInvite.fromName}
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      audio.unlock();
                      audio.playTap();
                      mpRef.current?.sendGameAccept(incomingGameInvite.inviteId);
                    }}
                    className="flex-1 rounded-lg bg-[#eab308] px-3 py-1.5 text-xs font-bold text-[#12161c]"
                  >
                    Terima
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      mpRef.current?.sendGameDecline(incomingGameInvite.inviteId);
                      setIncomingGameInvite(null);
                    }}
                    className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/80"
                  >
                    Tolak
                  </button>
                </div>
              </div>
            )}

            {balaiOpen && (
              <ModalErrorBoundary
                title="Gagal membuka Balai RT"
                onClose={() => setBalaiOpen(false)}
              >
                <BalaiRtModal
                  balaiLabel={mapData.anchors.balai_rt?.label || 'Balai RT'}
                  peers={peers}
                  chatMessages={chatMessages}
                  selfClientId={clientIdRef.current}
                  incomingInvite={incomingGameInvite}
                  waitingInviteTo={waitingInviteTo}
                  onSendChat={handleSendChat}
                  onStartBot={(game) => {
                    audio.unlock();
                    audio.playTap();
                    setBalaiOpen(false);
                    setIncomingBoardAction(null);
                    setActiveBoardGame({
                      game,
                      mode: 'bot',
                      mySeat: 0,
                      opponentName: game === 'karambol' ? 'Bot Karambol' : 'Bot Catur',
                    });
                  }}
                  onInvitePeer={(game, peerId, peerName) => {
                    audio.unlock();
                    audio.playTap();
                    setWaitingInviteTo(peerId);
                    mpRef.current?.sendGameInvite(game, peerId);
                    showToast({
                      title: 'Undangan terkirim',
                      body: `${LOADING_TEXT} Menunggu ${peerName} menerima ${game === 'karambol' ? 'Karambol' : 'Catur'}.`,
                      tone: 'info',
                    });
                  }}
                  onAcceptInvite={(invite) => {
                    audio.unlock();
                    audio.playTap();
                    mpRef.current?.sendGameAccept(invite.inviteId);
                  }}
                  onDeclineInvite={(invite) => {
                    mpRef.current?.sendGameDecline(invite.inviteId);
                    setIncomingGameInvite(null);
                  }}
                  onTriggerThreat={() => {
                    setBalaiOpen(false);
                    if (!threatReadiness.canSpawnMaling) {
                      showToast({
                        title: 'Kampung masih sepi & aman',
                        body: `Maling & preman belum beroperasi. Masih perlu: ${threatReadiness.missingForMaling.join(', ')}.`,
                        tone: 'info',
                      });
                      return;
                    }
                    engineRef.current?.spawnTroublemaker();
                  }}
                  onClose={() => setBalaiOpen(false)}
                />
              </ModalErrorBoundary>
            )}

            {activeBoardGame && (
              <div
                className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/85 p-2"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <ModalErrorBoundary
                  title="Gagal membuka permainan"
                  onClose={() => {
                    if (activeBoardGame.mode === 'multiplayer' && activeBoardGame.matchId) {
                      mpRef.current?.sendGameLeave(activeBoardGame.matchId);
                    }
                    setActiveBoardGame(null);
                    setIncomingBoardAction(null);
                  }}
                >
                  {activeBoardGame.game === 'karambol' ? (
                    <KarambolGame
                      mode={activeBoardGame.mode}
                      playerName={playerName.trim() || ROLES_BY_ID[role].label}
                      opponentName={activeBoardGame.opponentName}
                      mySeat={activeBoardGame.mySeat}
                      incomingAction={incomingBoardAction}
                      onSendAction={(action) => {
                        if (activeBoardGame.mode === 'multiplayer' && activeBoardGame.matchId) {
                          mpRef.current?.sendGameAction(activeBoardGame.matchId, action);
                        }
                      }}
                      onFinish={(won) => {
                        if (won) {
                          audio.playCoin();
                          applyDelta({ guyub: 8, dompet: 15000 });
                          showToast({
                            title: 'Menang Karambol!',
                            body: 'Guyub +8 · Dompet +Rp 15rb',
                            tone: 'good',
                          });
                        } else {
                          showToast({
                            title: 'Kalah tipis!',
                            body: 'Coba tarik striker lebih mantap di ronde berikutnya.',
                            tone: 'info',
                          });
                        }
                      }}
                      onClose={() => {
                        if (activeBoardGame.mode === 'multiplayer' && activeBoardGame.matchId) {
                          mpRef.current?.sendGameLeave(activeBoardGame.matchId);
                        }
                        setActiveBoardGame(null);
                        setIncomingBoardAction(null);
                      }}
                    />
                  ) : (
                    <CaturGame
                      mode={activeBoardGame.mode}
                      playerName={playerName.trim() || ROLES_BY_ID[role].label}
                      opponentName={activeBoardGame.opponentName}
                      mySeat={activeBoardGame.mySeat}
                      incomingAction={incomingBoardAction}
                      onSendAction={(action) => {
                        if (activeBoardGame.mode === 'multiplayer' && activeBoardGame.matchId) {
                          mpRef.current?.sendGameAction(activeBoardGame.matchId, action);
                        }
                      }}
                      onFinish={(won) => {
                        if (won) {
                          audio.playCoin();
                          applyDelta({ guyub: 8, dompet: 15000 });
                          showToast({
                            title: 'Skakmat! Menang Catur!',
                            body: 'Guyub +8 · Dompet +Rp 15rb',
                            tone: 'good',
                          });
                        } else {
                          showToast({
                            title: 'Permainan Catur selesai',
                            body: 'Mantap! Tantang ulang di meja Balai RT.',
                            tone: 'info',
                          });
                        }
                      }}
                      onClose={() => {
                        if (activeBoardGame.mode === 'multiplayer' && activeBoardGame.matchId) {
                          mpRef.current?.sendGameLeave(activeBoardGame.matchId);
                        }
                        setActiveBoardGame(null);
                        setIncomingBoardAction(null);
                      }}
                    />
                  )}
                </ModalErrorBoundary>
              </div>
            )}

            {fullMapOpen && (
              <Suspense fallback={<LoadingOverlay compact />}>
                <FullMapModal
                map={mapData}
                overrides={effectiveOverrides}
                customRoads={customRoads}
                customBuildings={customBuildings}
                pendingBuildingIds={pendingBuildingIds}
                loadingOsm={loadingOsm}
                onSelectBuilding={(b) => {
                  audio.playTap();
                  setEditingBuilding(b);
                }}
                onChangeCenter={handleRefreshOsm}
                boundary={roomBoundary}
                onUpdateBoundary={handleUpdateBoundary}
                isFounder={Boolean(roomFounder.id && roomFounder.id === clientIdRef.current)}
                canManageRoom={
                  adminStatus.authenticated ||
                  !roomFounder.id ||
                  roomFounder.id === clientIdRef.current
                }
                founderName={roomFounder.name}
                localAnnouncement={roomLocalAnnouncement}
                onPostLocalAnnouncement={handlePostLocalAnnouncement}
                onCreateCustomRoad={handleCreateCustomRoad}
                onUpdateCustomRoad={handleUpdateCustomRoad}
                onSetLocalRoadWidth={handleSetLocalRoadWidth}
                onDeleteCustomRoad={handleDeleteCustomRoad}
                onCreateCustomBuilding={handleCreateCustomBuilding}
                onUpdateCustomBuilding={handleUpdateCustomBuilding}
                onDeleteCustomBuilding={handleDeleteCustomBuilding}
                onResetWorld={handleResetWorld}
                playerX={telemetry.x}
                playerZ={telemetry.z}
                playerYaw={telemetry.yaw}
                beaconTarget={beaconTarget}
                activeThreat={telemetry.activeThreat}
                gotCleaned={gotCleaned}
                rondaVisited={rondaVisited}
                objectiveText={
                  beaconTarget?.label ??
                  activeMission?.title ??
                  (activeRoomDisplayName ? `Bangun ${activeRoomDisplayName}` : 'Bangun Kampung')
                }
                distanceMeters={distanceMeters}
                initialBuildTarget={mapInitialTarget}
                initialEditBuildingId={mapInitialEditId}
                initialEditRoadId={mapInitialEditRoadId}
                isAdmin={adminStatus.authenticated}
                isGuest={!authUser && !adminStatus.authenticated}
                authUserId={authUser?.id ?? null}
                clientId={clientIdRef.current}
                defaultSubmittedBy={playerName.trim() || ROLES_BY_ID[role].label}
                pendingCount={pendingProposals.length}
                catalogVersion={customModels.length}
                onOpenAdminLogin={() => {
                  setFullMapOpen(false);
                  void handleOpenReview();
                }}
                onClose={() => {
                  setFullMapOpen(false);
                  setMapInitialTarget(null);
                  setMapInitialEditId(null);
                  setMapInitialEditRoadId(null);
                }}
              />
              </Suspense>
            )}

            {editingBuilding && (
              <Suspense fallback={<LoadingOverlay compact />}>
                <AdminBuildingModal
                building={editingBuilding}
                existing={overrides[editingBuilding.id]}
                submitting={submittingProposal}
                onSaveDirect={handleSaveOverrideDirect}
                onResetDirect={handleResetOverrideAdmin}
                onOpen3dTransform={
                  customBuildings.some((cb) => cb.id === editingBuilding.id)
                    ? () => handleStart3dTransform(editingBuilding.id)
                    : undefined
                }
                onChangePjuPower={
                  customBuildings.some((cb) => cb.id === editingBuilding.id)
                    ? async (power) => {
                        const spec = PJU_POWER_PRESETS[power];
                        return handleUpdateCustomBuilding(editingBuilding.id, {
                          width: spec.width,
                          depth: spec.depth,
                          height: spec.height,
                        });
                      }
                    : undefined
                }
                onOpenMapTransform={
                  customBuildings.some((cb) => cb.id === editingBuilding.id)
                    ? () => {
                        audio.playTap();
                        const targetId = editingBuilding.id;
                        setEditingBuilding(null);
                        setMapInitialTarget(null);
                        setMapInitialEditId(targetId);
                        setFullMapOpen(true);
                      }
                    : undefined
                }
                isAdmin={adminStatus.authenticated}
                isGuest={!authUser && !adminStatus.authenticated}
                isCustom={customBuildings.some((cb) => cb.id === editingBuilding.id)}
                creatorName={
                  customBuildings.find((cb) => cb.id === editingBuilding.id)?.createdByName
                }
                canDemolish={(() => {
                  const cb = customBuildings.find((item) => item.id === editingBuilding.id);
                  if (cb) {
                    return canDemolishCustomBuilding(cb, {
                      isAdmin: adminStatus.authenticated,
                      authUserId: authUser?.id ?? null,
                      clientId: clientIdRef.current,
                    });
                  }
                  return adminStatus.authenticated;
                })()}
                onDirectDemolish={async (id) => {
                  const ov = overridesRef.current[id];
                  const label = ov?.label || editingBuilding.name || id;
                  const kind = ov?.kind ?? editingBuilding.suggestedKind ?? 'house';
                  const err = await handleDirectDemolishTarget({ id, label, kind });
                  if (!err) setEditingBuilding(null);
                  return err;
                }}
                onOpenAdminLogin={() => {
                  setEditingBuilding(null);
                  void handleOpenReview();
                }}
                onClose={() => setEditingBuilding(null)}
              />
              </Suspense>
            )}

            {transformingBuilding && (
              <div
                className="pointer-events-auto absolute inset-x-2 bottom-2 pb-safe z-40 mx-auto max-w-[460px] rounded-2xl border border-[#facc15]/45 bg-[#121821]/95 px-3 py-2.5 text-[#f4f6f8] shadow-2xl"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold leading-tight text-[#fde047]">
                      {transformingBuilding.label}
                    </p>
                    <p className="text-[10px] leading-tight text-white/65">
                      {transformingBuilding.dragMode === 'move'
                        ? 'Seret layar untuk menggeser objek'
                        : 'Seret layar untuk memutar kamera'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 rounded-xl border border-white/12 bg-black/30 p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        audio.playTap();
                        setTransformingBuilding((p) => (p ? { ...p, dragMode: 'move' } : p));
                      }}
                      className={`flex h-7 items-center gap-1 rounded-lg px-2 text-[10px] font-bold transition-colors ${
                        transformingBuilding.dragMode === 'move'
                          ? 'bg-[#f2b705] text-[#12161c]'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      <Move className="h-3 w-3" />
                      Geser 3D
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audio.playTap();
                        setTransformingBuilding((p) => (p ? { ...p, dragMode: 'camera' } : p));
                      }}
                      className={`flex h-7 items-center gap-1 rounded-lg px-2 text-[10px] font-bold transition-colors ${
                        transformingBuilding.dragMode === 'camera'
                          ? 'bg-[#38bdf8] text-[#0c1520]'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      <Camera className="h-3 w-3" />
                      Kamera
                    </button>
                  </div>
                </div>

                {/* Camera-relative directional nudge & step selector */}
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleNudge3dTransform(-1, 0)}
                      aria-label="Geser Kiri"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white active:scale-95 hover:bg-white/15"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudge3dTransform(0, 1)}
                      aria-label="Geser Maju"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white active:scale-95 hover:bg-white/15"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudge3dTransform(0, -1)}
                      aria-label="Geser Mundur"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white active:scale-95 hover:bg-white/15"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudge3dTransform(1, 0)}
                      aria-label="Geser Kanan"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white active:scale-95 hover:bg-white/15"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      audio.playTap();
                      setTransformingBuilding((p) =>
                        p ? { ...p, step: p.step === 0.5 ? 2 : 0.5 } : p
                      );
                    }}
                    className="h-8 rounded-lg border border-white/15 bg-white/5 px-2.5 text-[10px] font-bold text-white/85 hover:bg-white/12"
                  >
                    Langkah: {transformingBuilding.step}m
                  </button>
                </div>

                {/* Rotation slider + quick step buttons */}
                <div className="mt-2 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      audio.playTap();
                      handleUpdate3dTransformPos(
                        transformingBuilding.worldX,
                        transformingBuilding.worldZ,
                        transformingBuilding.rotDeg - 15
                      );
                    }}
                    aria-label="Putar Kiri 15 Derajat"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white active:scale-95 hover:bg-white/15"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audio.playTap();
                      handleUpdate3dTransformPos(
                        transformingBuilding.worldX,
                        transformingBuilding.worldZ,
                        transformingBuilding.rotDeg - 45
                      );
                    }}
                    className="h-8 shrink-0 rounded-lg border border-white/15 bg-white/5 px-1.5 text-[10px] font-bold text-white/80 hover:bg-white/12"
                  >
                    -45°
                  </button>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={1}
                      value={Math.round(transformingBuilding.rotDeg)}
                      onChange={(e) =>
                        handleUpdate3dTransformPos(
                          transformingBuilding.worldX,
                          transformingBuilding.worldZ,
                          Number(e.target.value)
                        )
                      }
                      aria-label="Sudut Putar Bangunan"
                      className="h-2 w-full cursor-pointer accent-[#f2b705]"
                    />
                    <span className="mt-0.5 text-center font-mono text-[10px] text-white/70">
                      {Math.round(transformingBuilding.rotDeg)}°
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      audio.playTap();
                      handleUpdate3dTransformPos(
                        transformingBuilding.worldX,
                        transformingBuilding.worldZ,
                        transformingBuilding.rotDeg + 45
                      );
                    }}
                    className="h-8 shrink-0 rounded-lg border border-white/15 bg-white/5 px-1.5 text-[10px] font-bold text-white/80 hover:bg-white/12"
                  >
                    +45°
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audio.playTap();
                      handleUpdate3dTransformPos(
                        transformingBuilding.worldX,
                        transformingBuilding.worldZ,
                        transformingBuilding.rotDeg + 15
                      );
                    }}
                    aria-label="Putar Kanan 15 Derajat"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-white active:scale-95 hover:bg-white/15"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Cancel & Save */}
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={transformingBuilding.saving}
                    onClick={handleCancel3dTransform}
                    className="flex h-9 items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/8 px-3.5 text-xs font-bold text-white/90 hover:bg-white/15 disabled:opacity-60"
                  >
                    <X className="h-3.5 w-3.5" />
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={transformingBuilding.saving}
                    onClick={() => void handleSave3dTransform()}
                    className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#4ade80] text-xs font-bold text-[#0e1f14] active:scale-[0.98] disabled:opacity-60"
                  >
                    <Check className="h-4 w-4" />
                    {transformingBuilding.saving ? LOADING_TEXT : 'Simpan Posisi'}
                  </button>
                </div>
              </div>
            )}

            {editingRoad && (
              <div
                className="pointer-events-auto absolute inset-x-2 bottom-2 pb-safe z-40 mx-auto max-w-[460px] rounded-2xl border border-[#38bdf8]/45 bg-[#121821]/95 px-3 py-2.5 text-[#f4f6f8] shadow-2xl"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-bold leading-tight text-[#7dd3fc]">
                        {editingRoad.name}
                      </p>
                      <span className="shrink-0 rounded-md border border-white/15 bg-white/8 px-1.5 py-0.5 text-[9px] font-bold text-white/75">
                        {ROAD_KIND_LABEL_ID[editingRoad.kind] ?? editingRoad.kind}
                      </span>
                    </div>
                    <p className="text-[10px] leading-tight text-white/60">
                      Geser kamera untuk cek gapura &amp; trotoar ·{' '}
                      {editingRoad.isCustom || authUser || adminStatus.authenticated
                        ? 'Sinkron realtime'
                        : 'Tersimpan lokal'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded-lg border border-[#38bdf8]/35 bg-[#0c1d2b] px-2 py-1 font-mono text-xs font-bold text-[#bae6fd]">
                      {editingRoad.width.toFixed(1)} m
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const id = editingRoad.id;
                        handleCancelRoadEdit();
                        setMapInitialEditRoadId(id);
                        setFullMapOpen(true);
                      }}
                      className="flex h-7 items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2 text-[10px] font-bold text-white/85 hover:bg-white/15"
                    >
                      <MapIcon className="h-3 w-3" />
                      Peta
                    </button>
                  </div>
                </div>

                {/* Manual per-petak buttons & live width slider */}
                <div className="mt-2 flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Kurangi 1 petak (0.5m)"
                    onClick={() => {
                      audio.playTap();
                      handlePreviewRoadWidth(editingRoad.width - 0.5);
                    }}
                    className="flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2 text-[10.5px] font-bold text-white active:scale-95 hover:bg-white/15"
                  >
                    <Minus className="h-3 w-3" />
                    1 petak
                  </button>
                  <input
                    type="range"
                    min={editingRoad.minWidth}
                    max={14}
                    step={0.1}
                    value={editingRoad.width}
                    onChange={(e) => handlePreviewRoadWidth(Number(e.target.value))}
                    aria-label="Atur lebar jalan gang"
                    className="h-2 flex-1 cursor-pointer accent-[#38bdf8]"
                  />
                  <button
                    type="button"
                    aria-label="Tambah 1 petak (0.5m)"
                    onClick={() => {
                      audio.playTap();
                      handlePreviewRoadWidth(editingRoad.width + 0.5);
                    }}
                    className="flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2 text-[10.5px] font-bold text-white active:scale-95 hover:bg-white/15"
                  >
                    <Plus className="h-3 w-3" />
                    1 petak
                  </button>
                </div>

                {/* Quick manual steps & optional helpers */}
                <div className="mt-1.5 flex items-center gap-1 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      audio.playTap();
                      handlePreviewRoadWidth(editingRoad.width - 1.0);
                    }}
                    className="shrink-0 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-bold text-white/80 hover:bg-white/12"
                  >
                    -1m
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audio.playTap();
                      handlePreviewRoadWidth(editingRoad.width + 1.0);
                    }}
                    className="shrink-0 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-bold text-white/80 hover:bg-white/12"
                  >
                    +1m
                  </button>
                  {Math.abs(editingRoad.width - editingRoad.origWidth) >= 0.05 && (
                    <button
                      type="button"
                      onClick={() => {
                        audio.playTap();
                        handlePreviewRoadWidth(editingRoad.origWidth);
                      }}
                      className="shrink-0 rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-[10px] font-bold text-white/85 hover:bg-white/20"
                    >
                      Reset ({editingRoad.origWidth.toFixed(1)}m)
                    </button>
                  )}
                  {editingRoad.suggestedGapuraWidth !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        audio.playTap();
                        handlePreviewRoadWidth(editingRoad.suggestedGapuraWidth!);
                      }}
                      className="shrink-0 rounded-lg border border-[#facc15]/60 bg-[#facc15]/20 px-2 py-1 text-[10px] font-bold text-[#fde047] hover:bg-[#facc15]/30"
                    >
                      Pas Gapura ({editingRoad.suggestedGapuraWidth.toFixed(1)}m)
                    </button>
                  )}
                  {[3.0, 5.0, 7.0].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        audio.playTap();
                        handlePreviewRoadWidth(preset);
                      }}
                      className={`shrink-0 rounded-lg border px-2 py-1 text-[10px] font-bold ${
                        Math.abs(editingRoad.width - preset) < 0.08
                          ? 'border-[#38bdf8] bg-[#38bdf8] text-[#082f49]'
                          : 'border-white/15 bg-white/5 text-white/80 hover:bg-white/12'
                      }`}
                    >
                      {preset.toFixed(1)}m
                    </button>
                  ))}
                </div>

                {/* Cancel & Save */}
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={editingRoad.saving}
                    onClick={handleCancelRoadEdit}
                    className="flex h-9 items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/8 px-3.5 text-xs font-bold text-white/90 hover:bg-white/15 disabled:opacity-60"
                  >
                    <X className="h-3.5 w-3.5" />
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={editingRoad.saving}
                    onClick={() => void handleSaveRoadEdit()}
                    className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#38bdf8] text-xs font-bold text-[#082f49] active:scale-[0.98] disabled:opacity-60"
                  >
                    <Check className="h-4 w-4" />
                    {editingRoad.saving ? LOADING_TEXT : 'Simpan Lebar'}
                  </button>
                </div>
              </div>
            )}

            {demolishTarget && (() => {
              const targetCb = customBuildings.find((cb) => cb.id === demolishTarget.id);
              const isCustom = Boolean(targetCb);
              const canDemolish = targetCb
                ? canDemolishCustomBuilding(targetCb, {
                    isAdmin: adminStatus.authenticated,
                    authUserId: authUser?.id ?? null,
                    clientId: clientIdRef.current,
                  })
                : adminStatus.authenticated;
              return (
                <Suspense fallback={<LoadingOverlay compact />}>
                  <DemolishRequestModal
                    buildingId={demolishTarget.id}
                    buildingLabel={demolishTarget.label}
                    buildingKind={demolishTarget.kind}
                    isAdmin={adminStatus.authenticated}
                    canDemolish={canDemolish}
                    creatorName={targetCb?.createdByName}
                    isCustom={isCustom}
                    isGuest={!authUser && !adminStatus.authenticated}
                    onDirectDemolish={async () => {
                      const target = demolishTarget;
                      if (!target) return 'Target tidak ditemukan.';
                      return handleDirectDemolishTarget(target);
                    }}
                    onOpenAdminLogin={() => {
                      setDemolishTarget(null);
                      void handleOpenReview();
                    }}
                    onClose={() => setDemolishTarget(null)}
                  />
                </Suspense>
              );
            })()}

            {showSecurityInfo && (
              <div
                className="pointer-events-auto absolute inset-0 z-[65] flex items-center justify-center bg-black/70 p-3"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSecurityInfo(false);
                }}
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div
                  className="thin-scroll max-h-[92dvh] w-full max-w-[350px] sm:max-w-[460px] overflow-y-auto rounded-3xl border border-red-400/45 bg-[#151b23] p-4 text-[#f4f6f8] shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/20 text-red-300">
                        <ShieldAlert className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="font-display text-sm font-bold text-white">
                          Info Keamanan Kampung
                        </h3>
                        <p className="text-[11px] text-white/65">
                          {isRawan
                            ? `Status: RAWAN (${threatNeglectStreak}x pembiaran)`
                            : 'Status: Waspada'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowSecurityInfo(false)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white"
                      aria-label="Tutup"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 space-y-2 text-xs text-white/85">
                    {isRawan && (
                      <div className="rounded-xl border border-red-400/40 bg-red-950/50 p-2.5">
                        <p className="font-bold text-red-200">Status Kampung RAWAN</p>
                        <p className="mt-0.5 text-[11px] leading-snug text-red-100/85">
                          Maling/preman muncul lebih cepat, lampu gang rawan padam, dan belanja di Warung Mba Sri naik +Rp 5.000.
                        </p>
                      </div>
                    )}
                    {warungClosed && (
                      <div className="rounded-xl border border-amber-400/40 bg-amber-950/45 p-2.5">
                        <p className="font-bold text-amber-200">Warung Mba Sri Tutup Sementara</p>
                        <p className="mt-0.5 text-[11px] leading-snug text-amber-100/85">
                          Mba Sri takut ulah preman. Buka otomatis dalam{' '}
                          {Math.floor(warungRemainingSec / 60)}:
                          {String(warungRemainingSec % 60).padStart(2, '0')}.
                        </p>
                      </div>
                    )}
                    {stolenProps.length > 0 && (
                      <div className="rounded-xl border border-white/15 bg-white/5 p-2.5">
                        <p className="font-bold text-white">Barang Warga Raib Sementara</p>
                        <p className="mt-0.5 text-[11px] text-white/75">
                          {stolenProps
                            .map((id) =>
                              id === 'paket_cod'
                                ? 'Paket COD'
                                : id === 'jemuran'
                                  ? 'Jemuran Baju'
                                  : id === 'motor_1'
                                    ? 'Motor Matic Merah'
                                    : 'Motor Matic Biru'
                            )
                            .join(', ')}
                        </p>
                      </div>
                    )}
                    {damagedFacilities.length > 0 && (
                      <div className="space-y-2 rounded-xl border border-red-400/45 bg-red-950/45 p-2.5">
                        <p className="font-bold text-red-200">
                          Fasilitas Rusak ({damagedFacilities.length})
                        </p>
                        {damagedFacilities.map((dmg) => (
                          <div
                            key={dmg.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#12161c]/70 px-2.5 py-2"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[11px] font-bold text-white">
                                {dmg.label}
                              </p>
                              <p className="text-[10px] leading-snug text-white/65">
                                {dmg.cause}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                audio.unlock();
                                audio.playTap();
                                setShowSecurityInfo(false);
                                setMiniGame({
                                  kind: 'repair',
                                  title: `Perbaiki ${dmg.label}`,
                                  subtitle: `Penyebab: ${dmg.cause}`,
                                  actionLabel: 'Perbaiki!',
                                  progress: 0,
                                  goal: 3,
                                  targetAnchorId: dmg.id,
                                  repairFacilityId: dmg.id,
                                  sound: 'repair',
                                });
                              }}
                              className="shrink-0 rounded-lg bg-[#f2b705] px-2.5 py-1.5 text-[10px] font-extrabold text-[#12161c] active:scale-95"
                            >
                              Perbaiki
                            </button>
                          </div>
                        ))}
                        <p className="text-[10px] leading-snug text-red-100/80">
                          Kamu juga bisa mendekati penanda asap merah &quot;RUSAK&quot; di lokasi 3D lalu ketuk tombol <span className="font-bold">Perbaiki</span>.
                        </p>
                      </div>
                    )}
                    <div className="rounded-xl border border-white/12 bg-white/5 p-2.5 text-[11px] text-white/80">
                      <p className="font-bold text-white">Standar Keamanan Kampung</p>
                      <p className="mt-1 leading-snug">
                        <span className={threatReadiness.canSpawnMaling ? 'font-bold text-amber-300' : 'text-emerald-300'}>
                          Maling: {threatReadiness.canSpawnMaling ? 'Aktif' : 'Belum muncul'}
                        </span>
                        {' · '}
                        <span className={threatReadiness.canSpawnPreman ? 'font-bold text-red-300' : 'text-emerald-300'}>
                          Preman: {threatReadiness.canSpawnPreman ? 'Aktif' : 'Belum muncul'}
                        </span>
                      </p>
                      <p className="mt-1 text-[10px] leading-snug text-white/60">
                        Jalan: {threatReadiness.roadCount} · Rumah: {threatReadiness.houseCount} · Usaha: {threatReadiness.businessCount} · Fasilitas: {threatReadiness.civicCount} · Total bangunan: {threatReadiness.totalBuildings}
                        {threatReadiness.hasPoskamling ? ' · Poskamling aktif (lebih aman)' : ''}
                      </p>
                      {!threatReadiness.canSpawnMaling && (
                        <p className="mt-1 text-[10px] leading-snug text-emerald-200/90">
                          Maling baru muncul setelah ada {threatReadiness.missingForMaling.join(', ')}.
                        </p>
                      )}
                      {threatReadiness.canSpawnMaling && !threatReadiness.canSpawnPreman && (
                        <p className="mt-1 text-[10px] leading-snug text-amber-200/90">
                          Preman baru muncul setelah ada {threatReadiness.missingForPreman.join(', ')}.
                        </p>
                      )}
                    </div>
                    <p className="rounded-xl border border-[#25a366]/40 bg-[#13291f] p-2.5 text-[11px] leading-snug text-[#bbf7d0]">
                      Cara memulihkan: kejar & amankan maling atau preman berikutnya pakai tombol{' '}
                      <span className="font-bold">Pukul</span> atau <span className="font-bold">Sleding</span>. Semua barang akan kembali, Warung buka lagi, dan status RAWAN dicabut.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {miniGame && (
              <Suspense fallback={<LoadingOverlay compact />}>
                <MiniGameBar
                  miniGame={miniGame}
                  onTap={handleMiniGameTap}
                  onCancel={() => setMiniGame(null)}
                />
              </Suspense>
            )}

            <SpeechBubbleOverlay
              engineRef={engineRef}
              bubbles={allSpeechBubbles}
              hidden={Boolean(filmingOpen && filmingHudHidden) || fullMapOpen || phoneOpen || balaiOpen || Boolean(activeBoardGame)}
              onExpire={handleExpireSpeechBubble}
            />

            {dialogue && (
              <Suspense fallback={<LoadingOverlay compact />}>
                <DialoguePanel
                  session={dialogue}
                  dompet={dompet}
                  onSelect={handleSelectDialogueChoice}
                  onClose={() => setDialogue(null)}
                />
              </Suspense>
            )}

            {privateChatPeer && !dialogue && !phoneOpen && !fullMapOpen && !balaiOpen && !activeBoardGame && !miniGame && (
              <PrivateChatBar
                partnerName={privateChatPeer.name}
                lastLine={lastPrivateLine}
                onSend={handleSendDirectMessage}
                onClose={() => {
                  setPrivateChatPeer(null);
                  setLastPrivateLine(null);
                }}
              />
            )}

            {phoneOpen && (
              <Suspense fallback={<LoadingOverlay compact />}>
                <PhoneDrawer
                  messages={messages}
                  missions={missions}
                  chatMessages={chatMessages}
                  roomCode={roomCode}
                  roomDisplayName={activeRoomDisplayName}
                  onlineCount={peers.length + 1}
                  mpConnected={mpConnected}
                  selfClientId={clientIdRef.current}
                  guyub={guyub}
                  ghibah={ghibah}
                  dompet={dompet}
                  kasRT01={kasRT01}
                  roleLabel={
                    playerName.trim()
                      ? `${playerName.trim()} · ${roleProfile.label}`
                      : roleProfile.label
                  }
                  buildOrders={getBuildOrders(worldFacilities)}
                  monthNumber={getMonthFromDay(day)}
                  dayInMonth={getDayInMonth(day)}
                  monthlyDuesAmount={calculateMonthlyRtDues(dompet)}
                  duesPaidThisMonth={duesPaidMonth >= getMonthFromDay(day)}
                  facilityLevels={facilityLevels}
                  onDonateToKasRt={handleDonateToKasRt}
                  onUpgradeFacility={handleUpgradeFacility}
                  onPayMonthlyDues={handlePayMonthlyDues}
                  onStartBuildTarget={handleOpenBuildTargetFromPhone}
                  onReply={handleReplyWa}
                  onSendChat={handleSendChat}
                  onLogoutGoogle={authUser ? handleLogoutGoogle : undefined}
                  onClose={() => setPhoneOpen(false)}
                />
              </Suspense>
            )}
          </>
        )}

        {/* Day Summary Modal */}
        {screen === 'summary' && summaryData && (
          <Suspense fallback={<LoadingOverlay compact />}>
            <DaySummaryModal
              summary={summaryData}
              onNextDay={() =>
                startDay(role, day + 1, {
                  role,
                  playerName: playerName.trim(),
                  day: day + 1,
                  guyub,
                  ghibah,
                  dompet,
                  kasRT01,
                  totalMissionsDone: totalStatsRef.current.missions,
                  totalJulidSurvived: totalStatsRef.current.julid,
                })
              }
              onChangeRole={() => setScreen('title')}
            />
          </Suspense>
        )}

        {/* Global Location & Admin Modals (accessible from both TitleScreen and Gameplay) */}
        {createLocationOpen && (
          <Suspense fallback={<LoadingOverlay compact />}>
            <CreateLocationModal
              defaultCreatorName={playerName.trim() || authUser?.name || ''}
              onCreate={handleCreateLocation}
              onClose={() => setCreateLocationOpen(false)}
            />
          </Suspense>
        )}

        {deleteTargetRoom && (
          <Suspense fallback={<LoadingOverlay compact />}>
            <DeleteLocationRequestModal
              room={deleteTargetRoom}
              isAdmin={adminStatus.authenticated}
              defaultSubmittedBy={playerName.trim() || authUser?.name || ''}
              onRequestDelete={handleSubmitRoomDeleteRequest}
              onDirectDelete={handleDirectDeleteRoom}
              onClose={() => setDeleteTargetRoom(null)}
            />
          </Suspense>
        )}

        {reviewOpen && (
          <Suspense fallback={<LoadingOverlay compact />}>
            <AdminReviewModal
              map={mapData}
              proposals={proposals}
              rooms={rooms}
              roomDeleteRequests={roomDeleteRequests}
              announcements={announcements}
              adminStatus={adminStatus}
              adminToken={adminToken}
              customModels={customModels}
              onCustomModelsChanged={(models) => {
                registerCustomCatalogModels(models);
                setCustomModels(models);
                syncCustomWorld(
                  applyOverridesToAnchors(rawMapDataRef.current, overridesRef.current),
                  customRoadsRef.current,
                  customBuildingsRef.current,
                  overridesRef.current
                );
              }}
              loadingOsm={loadingOsm}
              onClaimAdmin={handleClaimAdmin}
              onLoginAdmin={handleLoginAdmin}
              onLogoutAdmin={handleLogoutAdmin}
              onReviewProposal={handleReviewProposal}
              onReviewRoomDeleteRequest={handleReviewRoomDeleteRequest}
              onDirectDeleteRoom={handleDirectDeleteRoom}
              onCreateAnnouncement={handleCreateAnnouncement}
              onDeleteAnnouncement={handleDeleteAnnouncement}
              onRefreshOsm={handleRefreshOsm}
              onClose={() => setReviewOpen(false)}
            />
          </Suspense>
        )}

        {announcementModalOpen && announcements.length > 0 && (
          <Suspense fallback={<LoadingOverlay compact />}>
            <MayorAnnouncementModal
              announcements={announcements}
              highlightId={highlightAnnouncementId}
              isMayor={adminStatus.authenticated}
              onDelete={handleDeleteAnnouncement}
              onDismiss={handleDismissAnnouncement}
            />
          </Suspense>
        )}

        {transformingAd && (
          <AdTransformBar
            state={transformingAd}
            onChangeDragMode={(mode) =>
              setTransformingAd((p) => (p ? { ...p, dragMode: mode } : p))
            }
            onToggleStep={() =>
              setTransformingAd((p) => (p ? { ...p, step: p.step === 0.5 ? 2 : 0.5 } : p))
            }
            onNudge={handleNudgeAd3dTransform}
            onFacePlayer={handleFacePlayerAd3dTransform}
            onUpdate={handleUpdateAd3dTransform}
            onCancel={handleCancelAd3dTransform}
            onSave={() => void handleSaveAd3dTransform()}
          />
        )}

        {adsModalOpen && adminStatus.authenticated && adminToken && (
          <Suspense fallback={<LoadingOverlay compact />}>
            <AdminAdsModal
              open={adsModalOpen}
              onClose={() => {
                setAdsModalOpen(false);
                setEditingAdSlot(null);
                setEditingAdIsDraft(false);
              }}
              adminToken={adminToken}
              roomCode={roomCode}
              ads={adSlots}
              onAdsChange={setAdSlots}
              onGetPlayerPose={() => engineRef.current?.getPlayerPose() ?? null}
              initialEditSlot={editingAdSlot}
              initialEditIsDraft={editingAdIsDraft}
              onStart3dPlace={(slot, isDraft) => handleStartAd3dTransform(slot, isDraft)}
            />
          </Suspense>
        )}

        {activeAdInfo && (
          <Suspense fallback={<LoadingOverlay compact />}>
            <AdInfoPopup
              slot={activeAdInfo}
              onClose={() => setActiveAdInfo(null)}
              isAdmin={Boolean(adminStatus.authenticated && adminToken)}
              onEdit={(slot) => {
                setEditingAdSlot(slot);
                setEditingAdIsDraft(false);
                setAdsModalOpen(true);
              }}
              onMove3d={(slot) => handleStartAd3dTransform(slot, false)}
            />
          </Suspense>
        )}
      </div>
    </div>
  );
}

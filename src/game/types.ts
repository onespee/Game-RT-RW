export type RoleId =
  | 'pemuda'
  | 'bapak'
  | 'ibu'
  | 'mbak'
  | 'anak'
  | 'pak_rt'
  | 'hansip'
  | 'marbot'
  | 'kurir'
  | 'mahasiswa';

export type DayPhase = 'pagi' | 'siang' | 'sore' | 'malam';

export type JulidNpcId = 'bu_loloh' | 'bu_nora' | 'pak_jai' | 'pak_hasan';

export type AnyNpcId =
  | JulidNpcId
  | 'mba_sri'
  | 'cak_madura'
  | 'pak_rt'
  | 'sam_ndut'
  | 'mbak_tika'
  | 'sam_raka'
  | 'mak_sum';

export interface Vec2 {
  x: number;
  z: number;
}

export interface MapRoad {
  id: string;
  name: string;
  kind: string;
  width: number;
  style?: string;
  color?: string;
  points: Vec2[];
}

export type CustomRoadKind =
  | 'jalan_raya'
  | 'gang_sedang'
  | 'gang_kecil'
  | 'trotoar'
  | 'sungai'
  | 'saluran_air';

export interface CustomRoad {
  id: string;
  name: string;
  kind?: CustomRoadKind;
  width: number;
  style?: string;
  color?: string;
  points: Array<{ lat: number; lon: number }>;
  createdAt: number;
}

export interface CustomBuilding {
  id: string;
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
  createdById?: string;
  createdByName?: string;
  createdAt: number;
}

export function canDemolishCustomBuilding(
  building: Pick<CustomBuilding, 'createdById'>,
  opts: { isAdmin: boolean; authUserId?: string | null; clientId?: string | null }
): boolean {
  if (opts.isAdmin) return true;
  const ownerId = typeof building.createdById === 'string' ? building.createdById.trim() : '';
  if (!ownerId || ownerId === 'admin') return false;
  if (ownerId.startsWith('g:')) {
    return Boolean(opts.authUserId && ownerId === `g:${opts.authUserId}`);
  }
  return Boolean(opts.clientId && ownerId === opts.clientId);
}

export type BuildingKind =
  | 'house'
  | 'poskamling'
  | 'warung'
  | 'warung_madura'
  | 'musala'
  | 'balai_rt'
  | 'rumah_pemain'
  | 'ruko'
  | 'resto'
  | 'cafe'
  | 'depot'
  | 'toko_komputer'
  | 'distro'
  | 'apotek'
  | 'laundry'
  | 'barbershop'
  | 'bakery'
  | 'bengkel'
  | 'fotokopi'
  | 'alfamart'
  | 'superindo'
  | 'ramayana'
  | 'mall'
  | 'toko_bangunan'
  | 'pegadaian'
  | 'warung_bahari'
  | 'warung_padang'
  | 'warung_tenda'
  | 'gerobak_jualan'
  | 'unisma'
  | 'gapura'
  | 'minimarket'
  | 'billboard'
  | 'jembatan'
  | 'jembatan_penyeberangan'
  | 'tanaman_sayur'
  | 'tanaman_hias'
  | 'pju'
  | 'keramba_ikan'
  | 'aset_3d';

export type BridgeStyle = 'klasik' | 'lengkung_cantik' | 'bambu_taman' | 'modern_led';

export interface BridgeStyleOption {
  id: BridgeStyle;
  label: string;
  hint: string;
  swatch: string;
}

export const BRIDGE_STYLE_OPTIONS: BridgeStyleOption[] = [
  { id: 'klasik', label: 'Klasik', hint: 'Kayu / besi', swatch: '#f87171' },
  { id: 'lengkung_cantik', label: 'Lengkung Bunga', hint: 'Putih emas + lentera', swatch: '#fbbf24' },
  { id: 'bambu_taman', label: 'Pergola Taman', hint: 'Kayu asri + bunga', swatch: '#4ade80' },
  { id: 'modern_led', label: 'Modern LED', hint: 'Kabel + lampu LED', swatch: '#38bdf8' },
];

export type FacilityStyle = 'standar' | 'teras' | 'taman' | 'lengkap';

export const FACILITY_STYLE_OPTIONS: Array<{
  id: FacilityStyle;
  label: string;
  hint: string;
  swatch: string;
}> = [
  { id: 'standar', label: 'Standar', hint: 'Bangunan normal', swatch: '#94a3b8' },
  { id: 'teras', label: 'Teras / Serambi', hint: 'Kanopi, tiang & bangku', swatch: '#f59e0b' },
  { id: 'taman', label: 'Taman Bunga', hint: 'Pot & bedengan bunga', swatch: '#4ade80' },
  { id: 'lengkap', label: 'Teras + Taman', hint: 'Serambi, lampu & bunga', swatch: '#ec4899' },
];

export type TrotoarStyle = 'standar' | 'bunga' | 'lampu_bangku' | 'lengkap';

export const TROTOAR_STYLE_OPTIONS: Array<{
  id: TrotoarStyle;
  label: string;
  hint: string;
  swatch: string;
}> = [
  { id: 'standar', label: 'Standar', hint: 'Paving beton rapi', swatch: '#cbd5e1' },
  { id: 'bunga', label: 'Taman Bunga', hint: 'Pot bunga di pinggir', swatch: '#f472b6' },
  { id: 'lampu_bangku', label: 'Bangku & Lampu', hint: 'Lampu taman & kursi', swatch: '#facc15' },
  { id: 'lengkap', label: 'Lengkap', hint: 'Bunga, lampu & kursi', swatch: '#34d399' },
];

export type GraphicsQuality = 'rendah' | 'sedang' | 'tinggi';

export const GRAPHICS_QUALITY_OPTIONS: Array<{
  id: GraphicsQuality;
  label: string;
  hint: string;
}> = [
  { id: 'rendah', label: 'Rendah', hint: 'PR 1×, tanpa bayangan, jarak & kepadatan ringan' },
  { id: 'sedang', label: 'Sedang', hint: 'PR 1.5×, bayangan standar, seimbang FPS' },
  { id: 'tinggi', label: 'Tinggi', hint: 'PR 2×, bayangan tajam, jarak & detail penuh' },
];

export const ROAD_COLOR_PRESETS: Array<{ hex: string; label: string }> = [
  { hex: '#334155', label: 'Aspal Gelap' },
  { hex: '#94a3b8', label: 'Abu Beton' },
  { hex: '#d6bfa1', label: 'Paving Krem' },
  { hex: '#b45309', label: 'Bata Merah' },
  { hex: '#15803d', label: 'Hijau' },
  { hex: '#0284c7', label: 'Biru' },
  { hex: '#d97706', label: 'Kuning Bata' },
  { hex: '#be185d', label: 'Pink' },
];

export const BUILDING_COLOR_PRESETS: Array<{ hex: string; label: string }> = [
  { hex: '#f8fafc', label: 'Putih' },
  { hex: '#fef3c7', label: 'Krem' },
  { hex: '#15803d', label: 'Hijau' },
  { hex: '#0d9488', label: 'Tosca' },
  { hex: '#2563eb', label: 'Biru' },
  { hex: '#92400e', label: 'Cokelat' },
  { hex: '#b91c1c', label: 'Merah' },
  { hex: '#d97706', label: 'Emas' },
  { hex: '#475569', label: 'Abu' },
  { hex: '#ec4899', label: 'Pink' },
];

export type HouseStyleId =
  | 'kampung_pelana'
  | 'minimalis'
  | 'joglo_limasan'
  | 'dua_lantai_balkon'
  | 'kontrakan_berderet';

export type RukoStyleId =
  | 'ruko_2_etalase'
  | 'ruko_2_rolling'
  | 'ruko_3_etalase'
  | 'ruko_3_rolling';

export type FenceStyleId = 'besi' | 'tembok_rendah' | 'bambu' | 'tanpa';

export interface IndoStyleOption<T extends string = string> {
  id: T;
  label: string;
  hint: string;
  swatch: string;
}

export const HOUSE_STYLE_OPTIONS: Array<IndoStyleOption<HouseStyleId>> = [
  { id: 'kampung_pelana', label: 'Kampung Pelana', hint: 'Atap pelana & teras', swatch: '#c26947' },
  { id: 'minimalis', label: 'Minimalis', hint: 'Fasad garis & kanopi', swatch: '#64748b' },
  { id: 'joglo_limasan', label: 'Joglo / Limasan', hint: 'Atap susun & tiang kayu', swatch: '#92400e' },
  { id: 'dua_lantai_balkon', label: '2 Lantai Balkon', hint: 'Balkon berpagar & AC', swatch: '#0284c7' },
  { id: 'kontrakan_berderet', label: 'Kontrakan Deret', hint: 'Banyak pintu & meteran', swatch: '#0d9488' },
];

export const RUKO_STYLE_OPTIONS: Array<IndoStyleOption<RukoStyleId>> = [
  { id: 'ruko_2_etalase', label: '2 Lantai Etalase', hint: 'Kaca toko + balkon', swatch: '#38bdf8' },
  { id: 'ruko_2_rolling', label: '2 Lantai Rolling', hint: 'Rolling door + kanopi', swatch: '#64748b' },
  { id: 'ruko_3_etalase', label: '3 Lantai Etalase', hint: 'Kaca toko tinggi + AC', swatch: '#2563eb' },
  { id: 'ruko_3_rolling', label: '3 Lantai Rolling', hint: 'Rolling door 3 tingkat', swatch: '#475569' },
];

export const INDO_PAINT_PRESETS: Array<{ hex: string; label: string }> = [
  { hex: '#f4efe2', label: 'Putih Tulang' },
  { hex: '#ebd9be', label: 'Krem Hangat' },
  { hex: '#f3dfb4', label: 'Kuning Gading' },
  { hex: '#c8d5c2', label: 'Hijau Sage' },
  { hex: '#b9d6e4', label: 'Biru Muda' },
  { hex: '#b7dad4', label: 'Tosca Lembut' },
  { hex: '#e6c5b3', label: 'Salem' },
  { hex: '#d4a38c', label: 'Terakota Muda' },
  { hex: '#c9cfd6', label: 'Abu Modern' },
  { hex: '#cbb69e', label: 'Cokelat Susu' },
];

export const HOUSE_STYLE_SET = new Set<string>(HOUSE_STYLE_OPTIONS.map((o) => o.id));
export const RUKO_STYLE_SET = new Set<string>(RUKO_STYLE_OPTIONS.map((o) => o.id));

export function isHouseKindForStyle(kind?: BuildingKind): boolean {
  return kind === 'house' || kind === 'rumah_pemain';
}

export function isRukoKindForStyle(kind?: BuildingKind): boolean {
  return kind === 'ruko';
}


export type PjuPower = 'kecil' | 'sedang' | 'besar' | 'super';

export const PJU_POWER_ORDER: PjuPower[] = ['kecil', 'sedang', 'besar', 'super'];

export interface PjuPowerSpec {
  id: PjuPower;
  watt: number;
  label: string;
  hint: string;
  height: number;
  width: number;
  depth: number;
  intensityScale: number;
  distance: number;
  decay: number;
  bulbScale: number;
}

export const PJU_POWER_PRESETS: Record<PjuPower, PjuPowerSpec> = {
  kecil: {
    id: 'kecil',
    watt: 20,
    label: '20W',
    hint: 'Redup · 14m',
    height: 4.6,
    width: 1.0,
    depth: 1.0,
    intensityScale: 0.65,
    distance: 14,
    decay: 1.65,
    bulbScale: 0.72,
  },
  sedang: {
    id: 'sedang',
    watt: 60,
    label: '60W',
    hint: 'Normal · 26m',
    height: 6.2,
    width: 1.4,
    depth: 1.4,
    intensityScale: 1.25,
    distance: 26,
    decay: 1.4,
    bulbScale: 1.05,
  },
  besar: {
    id: 'besar',
    watt: 120,
    label: '120W',
    hint: 'Terang · 42m',
    height: 8.2,
    width: 2.0,
    depth: 2.0,
    intensityScale: 2.35,
    distance: 42,
    decay: 1.2,
    bulbScale: 1.55,
  },
  super: {
    id: 'super',
    watt: 200,
    label: '200W',
    hint: 'Sangat · 58m',
    height: 9.6,
    width: 2.2,
    depth: 2.2,
    intensityScale: 3.6,
    distance: 58,
    decay: 1.08,
    bulbScale: 1.9,
  },
};

export function getPjuPowerFromHeight(height?: number): PjuPower {
  if (!Number.isFinite(height)) return 'sedang';
  const h = Number(height);
  if (h < 5.3) return 'kecil';
  if (h >= 9.0) return 'super';
  if (h > 7.2) return 'besar';
  return 'sedang';
}

export interface BuildingOverride {
  buildingId: string;
  label: string;
  kind: BuildingKind;
  imageUrl?: string;
  style?: string;
  color?: string;
  demolished?: boolean;
}

export type ProposalStatus = 'pending' | 'approved' | 'rejected';

export interface BuildingProposal {
  id: string;
  buildingId: string;
  actionType?: 'modify' | 'demolish';
  roomCode?: string;
  currentLabel?: string;
  currentKind?: BuildingKind;
  proposedLabel: string;
  proposedKind: BuildingKind;
  reason?: string;
  submittedBy: string;
  submittedById?: string;
  status: ProposalStatus;
  adminNote?: string;
  createdAt: number;
  reviewedAt?: number;
}

export interface AdminStatus {
  configured: boolean;
  source: 'env' | 'claimed' | 'unclaimed';
  authenticated: boolean;
}

export type AdPlacementKind =
  | 'billboard'
  | 'videotron'
  | 'spanduk'
  | 'umbul_umbul'
  | 'tembok'
  | 'pohon_tiang'
  | 'kendaraan';

export type AdStyleMode =
  | 'billboard'
  | 'led'
  | 'kain'
  | 'mural'
  | 'kertas'
  | 'stiker_mobil';

export type AdMediaType = 'image' | 'video' | 'slideshow' | 'promo';

export interface AdSlot {
  id: string;
  roomCode: string; // '' = global across all rooms
  title: string;
  description?: string;
  linkUrl?: string;
  kind: AdPlacementKind;
  style: AdStyleMode;
  mediaType: AdMediaType;
  mediaUrl: string;
  slideUrls?: string[];
  x: number;
  z: number;
  y?: number;
  rotY: number; // radians
  width: number;
  height: number;
  opacity: number; // 0.35..1
  expiresAt?: number | null;
  enabled: boolean;
  createdBy?: string;
  createdAt: number;
  updatedAt: number;
}

export type LandmarkKind =
  | 'masjid'
  | 'kampus'
  | 'mall'
  | 'pasar'
  | 'sekolah'
  | 'dome'
  | 'ibadah';

export interface MapBuilding {
  id: string;
  name?: string;
  height: number;
  polygon: Vec2[];
  cx: number;
  cz: number;
  roofColor?: number;
  wallColor?: number;
  suggestedKind?: BuildingKind;
  landmarkType?: LandmarkKind;
}

export interface LandmarkAnchor {
  id:
    | 'rumah_pemain'
    | 'warung_sri'
    | 'poskamling'
    | 'musala'
    | 'balai_rt'
    | 'lapangan'
    | 'got_1'
    | 'got_2'
    | 'got_3'
    | 'ronda_1'
    | 'ronda_2'
    | 'ronda_3'
    | 'jemuran'
    | 'paket_cod'
    | 'bola_nyasar'
    | 'lampu_gang';
  label: string;
  x: number;
  z: number;
  rotY: number;
}

export interface MapDataset {
  source: 'custom_empty' | 'osm_live' | 'dinoyo_fallback';
  attribution: string;
  center: { lat: number; lon: number };
  radius: number;
  roads: MapRoad[];
  buildings: MapBuilding[];
  anchors: Record<LandmarkAnchor['id'], LandmarkAnchor>;
  fetchedAt?: number;
}

export type CharacterGender = 'pria' | 'wanita';

export type TopStyleId =
  | 'kaos'
  | 'kemeja'
  | 'koko'
  | 'hoodie'
  | 'batik'
  | 'daster'
  | 'blus';

export type BottomStyleId =
  | 'celana_panjang'
  | 'celana_pendek'
  | 'sarung'
  | 'rok';

export type HairStyleId =
  | 'pendek'
  | 'cepak'
  | 'belah'
  | 'gondrong'
  | 'bob'
  | 'kuncir'
  | 'cepol';

export type HijabStyleId = 'none' | 'segiempat' | 'pashmina' | 'syari';

export type AccessoryId =
  | 'peci'
  | 'topi_balik'
  | 'topi_depan'
  | 'kacamata'
  | 'kumis'
  | 'ransel'
  | 'tote_bag'
  | 'tas_belanja';

export type CharacterPresetId = 'custom_glb';

export interface CustomGlbPartsConfig {
  hair?: string;
  top?: string;
  bottom?: string;
  headwear?: string;
  shoes?: string;
  accessories?: string[];
  mustache?: boolean;
  hairColor?: string;
  hijabColor?: string;
  shirtColor?: string;
  pantsColor?: string;
  shoeColor?: string;
  blangkonColor?: string;
  surjanColor?: string;
  sarungColor?: string;
  janggutColor?: string;
  tongkatColor?: string;
}

export interface CharacterAppearance {
  gender: CharacterGender;
  modelPreset?: CharacterPresetId;
  customGlbId?: string;
  customGlbRev?: number;
  customParts?: CustomGlbPartsConfig;
  skin: number;
  topStyle: TopStyleId;
  shirtColor: number;
  bottomStyle: BottomStyleId;
  bottomColor: number;
  hairStyle: HairStyleId;
  hairColor: number;
  hijabStyle: HijabStyleId;
  hijabColor: number;
  accessories: AccessoryId[];
  accentColor: number;
  footwearColor: number;
}

export interface TerritoryPoint {
  lat: number;
  lon: number;
}

export interface RoomLocalAnnouncement {
  id: string;
  text: string;
  senderName: string;
  createdAt: number;
}

export interface RoomListItem {
  code: string;
  displayName?: string;
  createdBy?: string;
  createdById?: string;
  onlineCount: number;
  roadCount: number;
  buildingCount: number;
  center: { lat: number; lon: number };
  boundary?: TerritoryPoint[];
  founderEarnings?: number;
  localAnnouncement?: RoomLocalAnnouncement;
  updatedAt: number;
}

export interface RoomDeleteRequest {
  id: string;
  roomCode: string;
  roomName: string;
  reason: string;
  submittedBy: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt: number;
  reviewedAt?: number;
}

export type AnnouncementPriority = 'info' | 'penting' | 'darurat';

export interface MayorAnnouncement {
  id: string;
  title: string;
  body: string;
  priority: AnnouncementPriority;
  createdAt: number;
  createdBy: string;
}

export interface RoleCostume {
  skin: number;
  shirt: number;
  lower: number;
  accent: number;
  hair: number;
  footwear: number;
  scale: number;
  isFemale?: boolean;
  topStyle?: TopStyleId;
  bottomStyle?: BottomStyleId;
  hairStyle?: HairStyleId;
  hijabStyle?: HijabStyleId;
  hijabColor?: number;
  isSarung?: boolean;
  isDaster?: boolean;
  hasPeci?: boolean;
  hasMustache?: boolean;
  hasCapBack?: boolean;
  hasCapFront?: boolean;
  hasGlasses?: boolean;
  hasToteBag?: boolean;
  hasBackpack?: boolean;
  hasHijab?: boolean;
  hasShoppingBag?: boolean;
  moveSpeed: number;
  sprintMultiplier: number;
}

export interface RoleProfile {
  id: RoleId;
  label: string;
  shortDesc: string;
  outfitNote: string;
  costume: RoleCostume;
  startWallet: number;
  waMissionId: string;
  roleMissionTitle: string;
  roleMissionHint: string;
  playable?: boolean;
  dayTitles: {
    high: string;
    mid: string;
    low: string;
    ghibah: string;
  };
}

export interface MetricDelta {
  guyub?: number;
  ghibah?: number;
  dompet?: number;
  kasRT01?: number;
  stamina?: number;
}

export type BuildStartChoice = 'explore' | 'road' | BuildingKind;

export interface PhoneReplyOption {
  id: string;
  label: string;
  playerText: string;
  botReply: string;
  delta?: MetricDelta;
  activateMissionId?: string;
  openBuildTarget?: BuildStartChoice;
}

export interface PhoneMessage {
  id: string;
  sender: string;
  senderRole: string;
  channel: 'pribadi' | 'grup_rt';
  text: string;
  timeText: string;
  unread: boolean;
  replies?: PhoneReplyOption[];
  repliedText?: string;
  followUpText?: string;
  missionId?: string;
}

export type DialogueTone = 'Sopan' | 'Satir' | 'Canda' | 'Tanya' | 'Jajan' | 'Pamit';

export interface DialogueChoice {
  id: string;
  tone: DialogueTone;
  label: string;
  playerLine?: string;
  cost?: number;
  responseLine: string;
  npcMoodAfter: 'senang' | 'kaget' | 'nyinyir';
  delta: MetricDelta;
  setFlag?: string;
  nextNodeId?: string;
  openBuildTarget?: BuildStartChoice;
}

export interface DialogueNode {
  id: string;
  npcLine: string;
  choices: DialogueChoice[];
}

export interface DialogueTurn {
  speaker: 'npc' | 'player';
  text: string;
  tone?: DialogueTone;
}

export interface DialogueSession {
  npcId: AnyNpcId;
  npcName: string;
  npcRole: string;
  openingLine: string;
  accentColor: string;
  choices: DialogueChoice[];
  selectedChoice?: DialogueChoice;
  nodes: Record<string, DialogueNode>;
  currentNodeId: string;
  history: DialogueTurn[];
  finished: boolean;
  totalDelta: MetricDelta;
  julidTier?: JulidTier;
  julidTierLabel?: string;
  topicTitle?: string;
}

export interface PeerPlayer {
  id: string;
  name: string;
  role: RoleId;
  appearance?: CharacterAppearance;
  x: number;
  z: number;
  yaw: number;
  moving?: boolean;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  room: string;
  senderId: string;
  senderName: string;
  senderRole: RoleId;
  text: string;
  createdAt: number;
}

export interface ActiveMission {
  id: string;
  title: string;
  hint: string;
  phase: DayPhase | 'any';
  targetAnchorId?: LandmarkAnchor['id'];
  targetNpcId?: AnyNpcId;
  progress: number;
  goal: number;
  completed: boolean;
  kind: 'got' | 'role_wa' | 'ronda' | 'julid' | 'warung' | 'build';
  reward: MetricDelta;
  buildTarget?: 'road' | 'poskamling' | 'warung' | 'musala' | 'balai_rt' | 'rumah_pemain' | 'gapura';
}

export interface InteractionPrompt {
  id: string;
  label: string;
  actionText: string;
  kind: 'npc' | 'got' | 'ronda' | 'warung' | 'role_pickup' | 'role_deliver' | 'kentongan' | 'balai_rt' | 'repair' | 'ad_info' | 'peer';
  targetId: string;
  x: number;
  z: number;
}

export type BalaiGameKind = 'karambol' | 'catur';

export interface BalaiGameInvite {
  inviteId: string;
  game: BalaiGameKind;
  fromId: string;
  fromName: string;
  toId: string;
  createdAt: number;
}

export interface BalaiGameMatch {
  matchId: string;
  game: BalaiGameKind;
  players: [
    { id: string; name: string },
    { id: string; name: string }
  ];
  startedAt: number;
}

export interface MiniGameState {
  kind: 'got' | 'gas_lpg' | 'kentongan' | 'jemuran' | 'paket' | 'lampu' | 'kecap' | 'bola' | 'repair';
  title: string;
  subtitle: string;
  actionLabel: string;
  progress: number;
  goal: number;
  targetAnchorId: LandmarkAnchor['id'];
  repairFacilityId?: DamageableFacilityId;
  sound: 'splash' | 'gas' | 'kentongan' | 'coin' | 'tap' | 'repair';
}

export type WeatherCondition = 'cerah' | 'mendung' | 'hujan' | 'deras';

export interface WeatherInfo {
  condition: WeatherCondition;
  label: string;
  tempC: number;
  humidity: number;
  cloudCover: number;
  rainMm: number;
  precipitationMm?: number;
  windKmh: number;
  weatherCode: number;
  sunriseIso?: string;
  sunsetIso?: string;
  sunriseMinutes?: number;
  sunsetMinutes?: number;
  updatedAt: number;
  live: boolean;
  timezone?: string;
  tzLabel?: string;
  coordKey?: string;
}

export type PrayerName = 'Subuh' | 'Dzuhur' | 'Ashar' | 'Maghrib' | 'Isya';

export type PrayerSchedule = Record<PrayerName, string>;

export type DamageableFacilityId =
  | 'poskamling'
  | 'musala'
  | 'warung_sri'
  | 'balai_rt'
  | 'lampu_gang'
  | 'got_1';

export interface FacilityDamage {
  id: DamageableFacilityId;
  label: string;
  cause: string;
  repairCost: number;
  damagedAt: number;
}

export interface ToastNotice {
  id: string;
  title: string;
  body: string;
  tone: 'wa' | 'info' | 'good' | 'warn';
}

export interface CitizenFlags {
  gotDone: boolean;
  roleWaTriggered: boolean;
  roleWaAccepted: boolean;
  hasKeyItem: boolean;
  keyItemName?: string;
  roleTaskDone: boolean;
  rondaDone: boolean;
  talkedTo: Partial<Record<AnyNpcId, boolean>>;
  eveningWarningSent: boolean;
  morningWaSent: boolean;
  afternoonGossipSent: boolean;
  nightWaSent: boolean;
}

export interface SavedProgress {
  playerName: string;
  role: RoleId;
  appearance?: CharacterAppearance;
  day: number;
  guyub: number;
  ghibah: number;
  dompet: number;
  kasRT01: number;
  totalMissionsDone: number;
  totalJulidSurvived: number;
  duesPaidMonth?: number;
}

export interface HudSnapshot {
  screen: 'title' | 'playing' | 'summary';
  role: RoleId;
  day: number;
  minutes: number;
  phase: DayPhase;
  guyub: number;
  ghibah: number;
  dompet: number;
  kasRT01: number;
  stamina: number;
  gotCleanPct: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  sprinting: boolean;
  mapSource: MapDataset['source'];
  attribution: string;
  unreadWa: number;
  activePrompt: InteractionPrompt | null;
  activeMission: ActiveMission | null;
  beaconTarget: { x: number; z: number; label: string } | null;
}

export interface DaySummaryData {
  day: number;
  role: RoleId;
  titleEarned: string;
  missionsCompleted: number;
  missionsTotal: number;
  julidTalked: number;
  guyub: number;
  ghibah: number;
  dompet: number;
  kasRT01: number;
  gotCleanPct: number;
  note: string;
  rtDuesDeducted?: number;
}

export interface WorldFacilities {
  roadCount: number;
  buildingCount: number;
  hasHouse: boolean;
  hasPlayerHome: boolean;
  hasWarung: boolean;
  hasPoskamling: boolean;
  hasMusala: boolean;
  hasBalaiRt: boolean;
  hasGapura: boolean;
  hasMinimarket: boolean;
  hasBillboard: boolean;
  hasRuko: boolean;
}

export type FacilityKey = 'musala' | 'poskamling' | 'jalan' | 'penerangan' | 'gapura';

export type FacilityLevels = Record<FacilityKey, number>;

export type JulidTier = 'ramah' | 'nyinyir' | 'julid';

export function getJulidTier(ghibah: number): JulidTier {
  if (ghibah >= 65) return 'julid';
  if (ghibah >= 30) return 'nyinyir';
  return 'ramah';
}

export function getJulidTierLabel(ghibah: number): string {
  const tier = getJulidTier(ghibah);
  if (tier === 'julid') return 'Super Julid';
  if (tier === 'nyinyir') return 'Agak Nyinyir';
  return 'Ramah';
}

export function getGuyubTitle(guyub: number): string {
  if (guyub >= 90) return 'Favorit Se-RW 5';
  if (guyub >= 75) return 'Warga Teladan';
  if (guyub >= 50) return 'Warga Andalan';
  if (guyub >= 25) return 'Warga Santuy';
  return 'Warga Misterius';
}

export function getPhaseFromMinutes(minutes: number): DayPhase {
  if (minutes < 10 * 60) return 'pagi';
  if (minutes < 15 * 60) return 'siang';
  if (minutes < 18 * 60) return 'sore';
  return 'malam';
}

export function formatClock(minutes: number): string {
  const clamped = Math.max(0, Math.floor(minutes));
  const h = Math.floor(clamped / 60) % 24;
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatRupiah(amount: number): string {
  if (Math.abs(amount) >= 1000) {
    const rb = amount / 1000;
    return `Rp ${Number.isInteger(rb) ? rb : rb.toFixed(1)}rb`;
  }
  return `Rp ${amount}`;
}

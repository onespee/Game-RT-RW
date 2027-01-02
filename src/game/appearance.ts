import {
  AccessoryId,
  BottomStyleId,
  CharacterAppearance,
  CharacterGender,
  CharacterPresetId,
  CustomGlbPartsConfig,
  HairStyleId,
  HijabStyleId,
  RoleCostume,
  RoleId,
  TopStyleId,
} from './types';
import { getCachedPemudaKampungMeta } from './customCharacterStore';
import { ROLES_BY_ID } from './roles';

const APPEARANCE_STORAGE_KEY = 'warga_dinoyo_appearance_v1';

export interface ColorOption {
  label: string;
  hex: number;
  css: string;
}

export const SKIN_TONE_OPTIONS: ColorOption[] = [
  { label: 'Cerah', hex: 0xf1ccb0, css: '#f1ccb0' },
  { label: 'Kuning Langsat', hex: 0xe6bb96, css: '#e6bb96' },
  { label: 'Sawo Matang', hex: 0xd9a679, css: '#d9a679' },
  { label: 'Tan', hex: 0xc28b5e, css: '#c28b5e' },
  { label: 'Eksotis', hex: 0x9c6b45, css: '#9c6b45' },
  { label: 'Gelap', hex: 0x70482e, css: '#70482e' },
];

export const SHIRT_COLOR_OPTIONS: ColorOption[] = [
  { label: 'Putih', hex: 0xf1f5f9, css: '#f1f5f9' },
  { label: 'Krem', hex: 0xe9dcc9, css: '#e9dcc9' },
  { label: 'Biru Denim', hex: 0x2d6a9f, css: '#2d6a9f' },
  { label: 'Navy', hex: 0x1e3a5f, css: '#1e3a5f' },
  { label: 'Hijau Linmas', hex: 0x3a6b49, css: '#3a6b49' },
  { label: 'Sage', hex: 0x6b8f71, css: '#6b8f71' },
  { label: 'Kuning', hex: 0xf2b705, css: '#f2b705' },
  { label: 'Oranye', hex: 0xe86c25, css: '#e86c25' },
  { label: 'Merah Bata', hex: 0xb84a39, css: '#b84a39' },
  { label: 'Dusty Pink', hex: 0xc85570, css: '#c85570' },
  { label: 'Peach', hex: 0xe5987b, css: '#e5987b' },
  { label: 'Ungu Batik', hex: 0x6c4ab6, css: '#6c4ab6' },
  { label: 'Abu-abu', hex: 0x475569, css: '#475569' },
  { label: 'Hitam', hex: 0x22262e, css: '#22262e' },
];

export const BOTTOM_COLOR_OPTIONS: ColorOption[] = [
  { label: 'Hitam', hex: 0x1f242c, css: '#1f242c' },
  { label: 'Abu Tua', hex: 0x3b4252, css: '#3b4252' },
  { label: 'Jeans Biru', hex: 0x2b507e, css: '#2b507e' },
  { label: 'Navy', hex: 0x233044, css: '#233044' },
  { label: 'Khaki', hex: 0x9b8461, css: '#9b8461' },
  { label: 'Coklat', hex: 0x5c4332, css: '#5c4332' },
  { label: 'Hijau Sarung', hex: 0x1d4e4f, css: '#1d4e4f' },
  { label: 'Hijau Army', hex: 0x2f4b38, css: '#2f4b38' },
  { label: 'Maroon', hex: 0x6e2b36, css: '#6e2b36' },
  { label: 'Rose', hex: 0xc85570, css: '#c85570' },
];

export const HAIR_COLOR_OPTIONS: ColorOption[] = [
  { label: 'Hitam', hex: 0x1b1b20, css: '#1b1b20' },
  { label: 'Coklat Tua', hex: 0x3b2820, css: '#3b2820' },
  { label: 'Kopi', hex: 0x5b3a29, css: '#5b3a29' },
  { label: 'Pirang Gelap', hex: 0x8c6844, css: '#8c6844' },
  { label: 'Merah Marun', hex: 0x692929, css: '#692929' },
  { label: 'Uban', hex: 0x8e9299, css: '#8e9299' },
];

export const HIJAB_COLOR_OPTIONS: ColorOption[] = [
  { label: 'Krem', hex: 0xf7e7ce, css: '#f7e7ce' },
  { label: 'Milo', hex: 0xc8a98e, css: '#c8a98e' },
  { label: 'Dusty Pink', hex: 0xd98a9a, css: '#d98a9a' },
  { label: 'Sage', hex: 0x7a9e87, css: '#7a9e87' },
  { label: 'Navy', hex: 0x253858, css: '#253858' },
  { label: 'Hitam', hex: 0x1f2229, css: '#1f2229' },
  { label: 'Maroon', hex: 0x7c2d3e, css: '#7c2d3e' },
  { label: 'Lilac', hex: 0x9b89b3, css: '#9b89b3' },
  { label: 'Kuning', hex: 0xf4c95d, css: '#f4c95d' },
  { label: 'Putih', hex: 0xf1f5f9, css: '#f1f5f9' },
];

export const TOP_STYLE_OPTIONS: Array<{ id: TopStyleId; label: string; femaleOnly?: boolean }> = [
  { id: 'kaos', label: 'Kaos' },
  { id: 'kemeja', label: 'Kemeja' },
  { id: 'koko', label: 'Baju Koko' },
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'batik', label: 'Batik' },
  { id: 'blus', label: 'Blus', femaleOnly: true },
  { id: 'daster', label: 'Daster', femaleOnly: true },
];

export const BOTTOM_STYLE_OPTIONS: Array<{ id: BottomStyleId; label: string }> = [
  { id: 'celana_panjang', label: 'Celana Panjang' },
  { id: 'celana_pendek', label: 'Celana Pendek' },
  { id: 'sarung', label: 'Sarung' },
  { id: 'rok', label: 'Rok Panjang' },
];

export const HAIR_STYLE_OPTIONS: Array<{ id: HairStyleId; label: string }> = [
  { id: 'pendek', label: 'Pendek Rapi' },
  { id: 'cepak', label: 'Cepak' },
  { id: 'belah', label: 'Belah Samping' },
  { id: 'gondrong', label: 'Gondrong' },
  { id: 'bob', label: 'Bob Pendek' },
  { id: 'kuncir', label: 'Kuncir' },
  { id: 'cepol', label: 'Cepol' },
];

export const HIJAB_STYLE_OPTIONS: Array<{ id: HijabStyleId; label: string }> = [
  { id: 'none', label: 'Tanpa Hijab' },
  { id: 'segiempat', label: 'Segi Empat' },
  { id: 'pashmina', label: 'Pashmina' },
  { id: 'syari', label: 'Syar’i' },
];

export const ACCESSORY_OPTIONS: Array<{
  id: AccessoryId;
  label: string;
  maleOnly?: boolean;
}> = [
  { id: 'peci', label: 'Peci' },
  { id: 'topi_depan', label: 'Topi Depan' },
  { id: 'topi_balik', label: 'Topi Balik' },
  { id: 'kacamata', label: 'Kacamata' },
  { id: 'kumis', label: 'Kumis', maleOnly: true },
  { id: 'ransel', label: 'Ransel' },
  { id: 'tote_bag', label: 'Tote Bag' },
  { id: 'tas_belanja', label: 'Tas Belanja' },
];

const VALID_TOPS = new Set<TopStyleId>(['kaos', 'kemeja', 'koko', 'hoodie', 'batik', 'daster', 'blus']);
const VALID_BOTTOMS = new Set<BottomStyleId>(['celana_panjang', 'celana_pendek', 'sarung', 'rok']);
const VALID_HAIRS = new Set<HairStyleId>(['pendek', 'cepak', 'belah', 'gondrong', 'bob', 'kuncir', 'cepol']);
const VALID_HIJABS = new Set<HijabStyleId>(['none', 'segiempat', 'pashmina', 'syari']);
const VALID_ACCESSORIES = new Set<AccessoryId>([
  'peci',
  'topi_balik',
  'topi_depan',
  'kacamata',
  'kumis',
  'ransel',
  'tote_bag',
  'tas_belanja',
]);
const VALID_MODEL_PRESETS = new Set<CharacterPresetId>(['custom_glb']);
export const LEGACY_REMOVED_MODEL_PRESETS = new Set<string>([
  'bapak_warga',
  'ibu_warga',
  'pemuda_warga',
  'pemudi_warga',
  'kakek_asia',
  'nenek_asia',
  'bapak_asia',
  'ibu_asia',
  'pemuda_asia',
  'pemudi_asia',
  'anak_laki_rb',
  'anak_perempuan_rb',
]);

export function getDefaultAppearanceForRole(role: RoleId): CharacterAppearance {
  const c = ROLES_BY_ID[role]?.costume ?? ROLES_BY_ID.bapak.costume;
  const isFemale = role === 'ibu' || role === 'mbak';
  const accessories: AccessoryId[] = [];
  if (c.hasPeci) accessories.push('peci');
  if (c.hasCapBack) accessories.push('topi_balik');
  if (c.hasMustache) accessories.push('kumis');
  if (c.hasBackpack) accessories.push('ransel');
  if (c.hasToteBag) accessories.push('tote_bag');
  if (c.hasShoppingBag) accessories.push('tas_belanja');

  let topStyle: TopStyleId = 'kaos';
  if (c.isDaster) topStyle = 'daster';
  else if (role === 'pak_rt') topStyle = 'batik';
  else if (role === 'marbot' || role === 'bapak') topStyle = 'koko';
  else if (role === 'mahasiswa' || role === 'kurir') topStyle = 'hoodie';
  else if (role === 'hansip') topStyle = 'kemeja';
  else if (role === 'mbak') topStyle = 'blus';

  let bottomStyle: BottomStyleId = 'celana_panjang';
  if (c.isSarung) bottomStyle = 'sarung';
  else if (c.isDaster) bottomStyle = 'rok';

  return {
    gender: isFemale ? 'wanita' : 'pria',
    skin: c.skin,
    topStyle,
    shirtColor: c.shirt,
    bottomStyle,
    bottomColor: c.lower,
    hairStyle: isFemale ? 'bob' : role === 'pemuda' ? 'belah' : 'pendek',
    hairColor: c.hair,
    hijabStyle: c.hasHijab ? 'segiempat' : 'none',
    hijabColor: c.hasHijab ? c.accent : 0xf7e7ce,
    accessories,
    accentColor: c.accent,
    footwearColor: c.footwear,
  };
}

function clampColor(val: unknown, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(0xffffff, Math.floor(n)));
}

export function sanitizeAppearance(
  raw: unknown,
  fallbackRole: RoleId = 'bapak'
): CharacterAppearance {
  const base = getDefaultAppearanceForRole(fallbackRole);
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<Record<keyof CharacterAppearance, unknown>>;
  const gender: CharacterGender = src.gender === 'wanita' ? 'wanita' : src.gender === 'pria' ? 'pria' : base.gender;
  const topStyle = VALID_TOPS.has(src.topStyle as TopStyleId) ? (src.topStyle as TopStyleId) : base.topStyle;
  const bottomStyle = VALID_BOTTOMS.has(src.bottomStyle as BottomStyleId)
    ? (src.bottomStyle as BottomStyleId)
    : base.bottomStyle;
  const hairStyle = VALID_HAIRS.has(src.hairStyle as HairStyleId) ? (src.hairStyle as HairStyleId) : base.hairStyle;
  const hijabStyle =
    gender === 'wanita' && VALID_HIJABS.has(src.hijabStyle as HijabStyleId)
      ? (src.hijabStyle as HijabStyleId)
      : 'none';
  const rawAcc = Array.isArray(src.accessories) ? src.accessories : base.accessories;
  const accessories = Array.from(
    new Set(
      rawAcc.filter(
        (a): a is AccessoryId =>
          typeof a === 'string' &&
          VALID_ACCESSORIES.has(a as AccessoryId) &&
          !(gender === 'wanita' && a === 'kumis')
      )
    )
  ).slice(0, 6);

  const rawPreset = typeof src.modelPreset === 'string' ? src.modelPreset.trim() : '';
  const migratedFromLegacy = LEGACY_REMOVED_MODEL_PRESETS.has(rawPreset);
  const modelPreset: CharacterPresetId | undefined =
    migratedFromLegacy || VALID_MODEL_PRESETS.has(rawPreset as CharacterPresetId)
      ? 'custom_glb'
      : undefined;
  const fallbackMeta = migratedFromLegacy ? getCachedPemudaKampungMeta() : null;
  const rawRev = Number(src.customGlbRev);
  const customGlbRev =
    modelPreset === 'custom_glb'
      ? Number.isFinite(rawRev) && rawRev > 0
        ? Math.floor(rawRev)
        : fallbackMeta?.updatedAt
      : undefined;
  const rawGlbId = typeof src.customGlbId === 'string' ? src.customGlbId.trim() : '';
  const customGlbId =
    modelPreset === 'custom_glb'
      ? /^[a-zA-Z0-9_-]{2,48}$/.test(rawGlbId)
        ? rawGlbId
        : fallbackMeta?.id
      : undefined;

  let customParts: CustomGlbPartsConfig | undefined;
  if (src.customParts && typeof src.customParts === 'object') {
    const cp = src.customParts as Record<string, unknown>;
    const cleanNode = (v: unknown) =>
      typeof v === 'string' && /^[A-Za-z0-9_]{1,48}$/.test(v.trim()) ? v.trim() : undefined;
    const cleanHex = (v: unknown) =>
      typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim().toLowerCase() : undefined;
    const nextParts: CustomGlbPartsConfig = {};
    const hair = cleanNode(cp.hair);
    const top = cleanNode(cp.top);
    const bottom = cleanNode(cp.bottom);
    const headwear = cleanNode(cp.headwear);
    const shoes = cleanNode(cp.shoes);
    const accessories = Array.isArray(cp.accessories)
      ? Array.from(
          new Set(
            cp.accessories
              .filter((x): x is string => typeof x === 'string' && /^[a-z0-9_]{1,24}$/.test(x.trim()))
              .map((x) => x.trim())
          )
        ).slice(0, 8)
      : undefined;
    const mustache = typeof cp.mustache === 'boolean' ? cp.mustache : undefined;
    const hairColor = cleanHex(cp.hairColor);
    const hijabColor = cleanHex(cp.hijabColor);
    const shirtColor = cleanHex(cp.shirtColor);
    const pantsColor = cleanHex(cp.pantsColor);
    const shoeColor = cleanHex(cp.shoeColor);
    const blangkonColor = cleanHex(cp.blangkonColor);
    const surjanColor = cleanHex(cp.surjanColor);
    const sarungColor = cleanHex(cp.sarungColor);
    const janggutColor = cleanHex(cp.janggutColor);
    const tongkatColor = cleanHex(cp.tongkatColor);
    if (hair) nextParts.hair = hair;
    if (top) nextParts.top = top;
    if (bottom) nextParts.bottom = bottom;
    if (headwear) nextParts.headwear = headwear;
    if (shoes) nextParts.shoes = shoes;
    if (accessories && accessories.length > 0) nextParts.accessories = accessories;
    if (mustache !== undefined) nextParts.mustache = mustache;
    if (hairColor) nextParts.hairColor = hairColor;
    if (hijabColor) nextParts.hijabColor = hijabColor;
    if (shirtColor) nextParts.shirtColor = shirtColor;
    if (pantsColor) nextParts.pantsColor = pantsColor;
    if (shoeColor) nextParts.shoeColor = shoeColor;
    if (blangkonColor) nextParts.blangkonColor = blangkonColor;
    if (surjanColor) nextParts.surjanColor = surjanColor;
    if (sarungColor) nextParts.sarungColor = sarungColor;
    if (janggutColor) nextParts.janggutColor = janggutColor;
    if (tongkatColor) nextParts.tongkatColor = tongkatColor;
    if (Object.keys(nextParts).length > 0) {
      customParts = nextParts;
    }
  }

  return {
    gender,
    ...(modelPreset ? { modelPreset } : {}),
    ...(customGlbId ? { customGlbId } : {}),
    ...(customGlbRev ? { customGlbRev } : {}),
    ...(customParts ? { customParts } : {}),
    skin: clampColor(src.skin, base.skin),
    topStyle,
    shirtColor: clampColor(src.shirtColor, base.shirtColor),
    bottomStyle,
    bottomColor: clampColor(src.bottomColor, base.bottomColor),
    hairStyle,
    hairColor: clampColor(src.hairColor, base.hairColor),
    hijabStyle,
    hijabColor: clampColor(src.hijabColor, base.hijabColor),
    accessories,
    accentColor: clampColor(src.accentColor, base.accentColor),
    footwearColor: clampColor(src.footwearColor, base.footwearColor),
  };
}

export function applyAppearanceToCostume(
  base: RoleCostume,
  appearance?: CharacterAppearance
): RoleCostume {
  if (!appearance) return base;
  const has = (a: AccessoryId) => appearance.accessories.includes(a);
  const useHijab = appearance.gender === 'wanita' && appearance.hijabStyle !== 'none';
  const isDaster = appearance.topStyle === 'daster';
  const isSarung = appearance.bottomStyle === 'sarung' && !isDaster;

  return {
    ...base,
    isFemale: appearance.gender === 'wanita',
    skin: appearance.skin,
    shirt: appearance.shirtColor,
    lower: isDaster ? appearance.shirtColor : appearance.bottomColor,
    hair: appearance.hairColor,
    accent: useHijab ? appearance.hijabColor : appearance.accentColor,
    footwear: appearance.footwearColor,
    topStyle: appearance.topStyle,
    bottomStyle: isDaster ? 'rok' : appearance.bottomStyle,
    hairStyle: appearance.hairStyle,
    hijabStyle: useHijab ? appearance.hijabStyle : 'none',
    hijabColor: appearance.hijabColor,
    isSarung,
    isDaster,
    hasHijab: useHijab,
    hasPeci: !useHijab && has('peci'),
    hasCapBack: !useHijab && !has('peci') && has('topi_balik'),
    hasCapFront: !useHijab && !has('peci') && !has('topi_balik') && has('topi_depan'),
    hasGlasses: has('kacamata'),
    hasMustache: appearance.gender === 'pria' && has('kumis'),
    hasBackpack: has('ransel'),
    hasToteBag: has('tote_bag'),
    hasShoppingBag: has('tas_belanja'),
  };
}

export function appearanceSignature(a?: CharacterAppearance): string {
  if (!a) return '';
  const cpSig =
    a.modelPreset === 'custom_glb' && a.customParts
      ? [
          a.customParts.hair ?? '',
          a.customParts.top ?? '',
          a.customParts.bottom ?? '',
          a.customParts.headwear ?? '',
          a.customParts.shoes ?? '',
          Array.isArray(a.customParts.accessories)
            ? [...a.customParts.accessories].sort().join(',')
            : '',
          a.customParts.mustache === false ? '0' : a.customParts.mustache === true ? '1' : '',
          a.customParts.hairColor ?? '',
          a.customParts.hijabColor ?? '',
          a.customParts.shirtColor ?? '',
          a.customParts.pantsColor ?? '',
          a.customParts.shoeColor ?? '',
          a.customParts.blangkonColor ?? '',
          a.customParts.surjanColor ?? '',
          a.customParts.sarungColor ?? '',
          a.customParts.janggutColor ?? '',
          a.customParts.tongkatColor ?? '',
        ].join(':')
      : '';
  return [
    a.modelPreset ?? '',
    a.modelPreset === 'custom_glb' ? a.customGlbId ?? '' : '',
    a.modelPreset === 'custom_glb' ? a.customGlbRev ?? '' : '',
    cpSig,
    a.gender,
    a.skin,
    a.topStyle,
    a.shirtColor,
    a.bottomStyle,
    a.bottomColor,
    a.hairStyle,
    a.hairColor,
    a.hijabStyle,
    a.hijabColor,
    [...a.accessories].sort().join(','),
  ].join('|');
}

export function randomizeAppearance(gender: CharacterGender): CharacterAppearance {
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  const femaleTops: TopStyleId[] = ['kaos', 'kemeja', 'hoodie', 'batik', 'blus', 'daster'];
  const maleTops: TopStyleId[] = ['kaos', 'kemeja', 'koko', 'hoodie', 'batik'];
  const femaleBottoms: BottomStyleId[] = ['celana_panjang', 'rok', 'celana_pendek'];
  const maleBottoms: BottomStyleId[] = ['celana_panjang', 'celana_pendek', 'sarung'];
  const femaleHairs: HairStyleId[] = ['bob', 'kuncir', 'cepol', 'gondrong'];
  const maleHairs: HairStyleId[] = ['pendek', 'cepak', 'belah', 'gondrong'];

  const topStyle = gender === 'wanita' ? pick(femaleTops) : pick(maleTops);
  const wearHijab = gender === 'wanita' && Math.random() < 0.55;
  const hijabStyle: HijabStyleId = wearHijab
    ? pick(['segiempat', 'pashmina', 'syari'])
    : 'none';

  const accessories: AccessoryId[] = [];
  if (Math.random() < 0.3) accessories.push('kacamata');
  if (!wearHijab && gender === 'pria' && Math.random() < 0.45) {
    accessories.push(pick(['peci', 'topi_depan', 'topi_balik']));
  }
  if (gender === 'pria' && Math.random() < 0.25) accessories.push('kumis');
  if (Math.random() < 0.35) {
    accessories.push(gender === 'wanita' ? pick(['tote_bag', 'tas_belanja', 'ransel']) : 'ransel');
  }

  return {
    gender,
    skin: pick(SKIN_TONE_OPTIONS).hex,
    topStyle,
    shirtColor: pick(SHIRT_COLOR_OPTIONS).hex,
    bottomStyle: gender === 'wanita' ? pick(femaleBottoms) : pick(maleBottoms),
    bottomColor: pick(BOTTOM_COLOR_OPTIONS).hex,
    hairStyle: gender === 'wanita' ? pick(femaleHairs) : pick(maleHairs),
    hairColor: pick(HAIR_COLOR_OPTIONS).hex,
    hijabStyle,
    hijabColor: pick(HIJAB_COLOR_OPTIONS).hex,
    accessories,
    accentColor: pick(HIJAB_COLOR_OPTIONS).hex,
    footwearColor: pick([0x22262e, 0x4e3629, 0xf1f5f9, 0x6b4f41, 0x9b2c2c]),
  };
}

export function loadSavedAppearance(fallbackRole: RoleId): CharacterAppearance {
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (raw) {
      return sanitizeAppearance(JSON.parse(raw), fallbackRole);
    }
  } catch {
    // ignore
  }
  return getDefaultAppearanceForRole(fallbackRole);
}

export function saveAppearance(appearance: CharacterAppearance): void {
  try {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(appearance));
  } catch {
    // ignore
  }
}

export function getRoomDisplayName(code: string, displayName?: string): string {
  if (displayName && displayName.trim()) return displayName.trim();
  const clean = code.toUpperCase().trim();
  if (!clean) return 'Belum pilih lokasi';
  if (clean === 'DINOYO-RT01') return 'RT 01 / RW 05 Dinoyo';
  return clean.replace(/-/g, ' · ');
}

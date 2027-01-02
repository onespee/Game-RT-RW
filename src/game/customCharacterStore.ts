export type CustomGlbRotDeg = 0 | 90 | 180 | 270;
export type CustomCharNpcRole = 'maling' | 'preman';

export interface CustomGlbMeta {
  id: string;
  modelUrl: string;
  label: string;
  fileName: string;
  sizeBytes: number;
  rotDeg: CustomGlbRotDeg;
  targetHeight: number;
  updatedAt: number;
  clipNames: string[];
  nodeNames: string[];
  materialNames: string[];
  npcRole?: CustomCharNpcRole;
}

export const CUSTOM_GLB_PRESET_ID = 'custom_glb' as const;
export const CUSTOM_GLB_DEFAULT_HEIGHT = 1.65;
export const CUSTOM_GLB_MAX_BYTES = 15 * 1024 * 1024; // matches server.ts MAX_MODEL_UPLOAD_BYTES

// Exact reference constants from buat_karakter_kustom_64da1b7c.py
export const CUSTOM_CHAR_BASE_GRAY = 235;
export const CUSTOM_CHAR_DEFAULTS = {
  hair: '#231a18',
  hijab: '#e7d3bf',
  shirt: '#bc2a30',
  pants: '#385584',
  shoe: '#30343c',
} as const;

export const CUSTOM_CHAR_OPEN_OUTFITS = new Set<string>([
  'Baju_KaosPendek',
  'Baju_Tanktop',
  'Celana_Pendek',
  'Celana_Hotpants',
]);

export const CUSTOM_CHAR_HAIR_LABELS: Record<string, string> = {
  Rambut_Pendek: 'Pendek',
  Rambut_Cepak: 'Cepak',
  Rambut_Gondrong: 'Gondrong',
  Hijab_Segiempat: 'Segi Empat',
  Hijab_Bergo: 'Bergo',
};

export const CUSTOM_CHAR_TOP_LABELS: Record<string, string> = {
  Baju_Kaos: 'Kaos',
  Baju_KaosPendek: 'Kaos Pendek',
  Baju_Kemeja: 'Kemeja',
  Baju_Tanktop: 'Tanktop',
  Baju_LenganPanjang: 'Lengan Panjang',
  Baju_Hoodie: 'Hoodie',
};

export const CUSTOM_CHAR_BOTTOM_LABELS: Record<string, string> = {
  Celana_Jeans: 'Jeans',
  Celana_Longgar: 'Longgar',
  Celana_Pendek: 'Pendek',
  Celana_Hotpants: 'Hotpants',
};

export const CUSTOM_CHAR_HAIR_SWATCHES = [
  '#231a18',
  '#3b2820',
  '#5c4033',
  '#8c6239',
  '#5f646d',
  '#cbd5e1',
  '#7c2d12',
] as const;

export const CUSTOM_CHAR_HIJAB_SWATCHES = [
  '#e7d3bf',
  '#f1f5f9',
  '#1f2937',
  '#7c2d12',
  '#0f766e',
  '#385584',
  '#be185d',
  '#6d28d9',
  '#4d7c0f',
] as const;

export const CUSTOM_CHAR_SHIRT_SWATCHES = [
  '#bc2a30',
  '#1f2937',
  '#f1f5f9',
  '#2563eb',
  '#0f766e',
  '#16a34a',
  '#eab308',
  '#ea580c',
  '#7c3aed',
  '#db2777',
] as const;

export const CUSTOM_CHAR_PANTS_SWATCHES = [
  '#385584',
  '#1e293b',
  '#334155',
  '#57534e',
  '#785a3c',
  '#d6c7ad',
  '#166534',
  '#7f1d1d',
] as const;

export const CUSTOM_CHAR_SHOE_SWATCHES = [
  '#30343c',
  '#111827',
  '#f1f5f9',
  '#5c4033',
  '#991b1b',
  '#1d4ed8',
  '#475569',
] as const;

export type PasangWarnaSlotKey = 'blangkon' | 'surjan' | 'sarung' | 'janggut' | 'tongkat';
export type PasangWarnaFieldKey =
  | 'blangkonColor'
  | 'surjanColor'
  | 'sarungColor'
  | 'janggutColor'
  | 'tongkatColor';

export const MBAH_KUNG_COLOR_SLOTS: ReadonlyArray<{
  slot: PasangWarnaSlotKey;
  field: PasangWarnaFieldKey;
  label: string;
  swatches: readonly string[];
}> = [
  {
    slot: 'blangkon',
    field: 'blangkonColor',
    label: 'Warna blangkon',
    swatches: ['#1d3557', '#3b2820', '#1f2937', '#5c4033', '#7b2d26', '#2d6a4f', '#6b7280'],
  },
  {
    slot: 'surjan',
    field: 'surjanColor',
    label: 'Warna surjan',
    swatches: ['#2d6a4f', '#1d3557', '#7b2d26', '#3b2820', '#1f2937', '#7c5a3a', '#4b5563'],
  },
  {
    slot: 'sarung',
    field: 'sarungColor',
    label: 'Warna sarung',
    swatches: ['#7b2d26', '#1d3557', '#2d6a4f', '#3b2820', '#1f2937', '#92400e', '#4c1d95'],
  },
  {
    slot: 'janggut',
    field: 'janggutColor',
    label: 'Warna janggut',
    swatches: ['#222222', '#e5e7eb', '#9ca3af', '#5c4033', '#3b2820', '#cbd5e1'],
  },
  {
    slot: 'tongkat',
    field: 'tongkatColor',
    label: 'Warna tongkat',
    swatches: ['#c08a4a', '#5c4033', '#3b2820', '#7c2d12', '#1f2937', '#9ca3af'],
  },
];

export const NENEK_COLOR_SLOTS: ReadonlyArray<{
  slot: PasangWarnaSlotKey;
  field: PasangWarnaFieldKey;
  label: string;
  swatches: readonly string[];
}> = [
  {
    slot: 'blangkon',
    field: 'blangkonColor',
    label: 'Warna selendang',
    swatches: ['#d4a017', '#7b2d5e', '#7b2d26', '#2d6a4f', '#1d3557', '#f1f5f9', '#1f2937'],
  },
  {
    slot: 'surjan',
    field: 'surjanColor',
    label: 'Warna kebaya',
    swatches: ['#7b2d5e', '#2d6a4f', '#1d3557', '#7b2d26', '#92400e', '#1f2937', '#6d28d9'],
  },
  {
    slot: 'sarung',
    field: 'sarungColor',
    label: 'Warna jarik',
    swatches: ['#3b4a6b', '#7b2d26', '#2d6a4f', '#3b2820', '#1f2937', '#92400e', '#4c1d95'],
  },
  {
    slot: 'janggut',
    field: 'janggutColor',
    label: 'Warna rambut',
    swatches: ['#222222', '#e5e7eb', '#9ca3af', '#5c4033', '#3b2820', '#cbd5e1'],
  },
  {
    slot: 'tongkat',
    field: 'tongkatColor',
    label: 'Warna tongkat',
    swatches: ['#c08a4a', '#5c4033', '#3b2820', '#7c2d12', '#1f2937', '#9ca3af'],
  },
];

// Exact 256x256 tile grid inside the 1024x1024 atlas (from kakek-warna_ad4d78d1.js)
// Shared by Mbah Kung (surjan/sarung/blangkon/janggut/tongkat) and
// Nenek/Mbah Putri (kebaya/jarik/selendang/rambut/tongkat)
export const MBAH_KUNG_ATLAS_SIZE = 1024;
export const MBAH_KUNG_TILE_SIZE = 256;
export const MBAH_KUNG_ATLAS_PETAK: Record<PasangWarnaSlotKey, readonly [number, number]> = {
  surjan: [1, 0],
  sarung: [2, 0],
  blangkon: [3, 0],
  janggut: [0, 1],
  tongkat: [1, 1],
};

export const BAPAK_ATLAS_PETAK = {
  baju: [1, 0],
  batik: [0, 3],
  celana: [1, 3],
  sarung: [2, 0],
  topi: [3, 0],
  peci: [1, 1],
  rambut: [0, 1],
} as const;

export const BAPAK_HEADWEAR_OPTIONS = [
  { id: 'tanpa', label: 'Tanpa' },
  { id: 'peci', label: 'Peci' },
  { id: 'topi', label: 'Topi' },
] as const;

export const BAPAK_HAIR_OPTIONS = [
  { id: 'pendek', label: 'Pendek' },
  { id: 'belah', label: 'Belah' },
  { id: 'botak', label: 'Botak' },
] as const;

export const BAPAK_TOP_OPTIONS = [
  { id: 'kemeja', label: 'Kemeja' },
  { id: 'batik', label: 'Batik' },
  { id: 'kaos', label: 'Kaos' },
] as const;

export const BAPAK_BOTTOM_OPTIONS = [
  { id: 'panjang', label: 'Panjang' },
  { id: 'pendek', label: 'Pendek' },
  { id: 'sarung', label: 'Sarung' },
] as const;

export const BAPAK_COLOR_SLOTS = [
  {
    field: 'shirtColor' as const,
    label: 'Warna baju',
    swatches: ['#6b1f2a', '#2d6a4f', '#1d3557', '#4a6e96', '#7b2d26', '#1f2937', '#92400e'],
  },
  {
    field: 'pantsColor' as const,
    label: 'Warna celana',
    swatches: ['#1f3d5c', '#3e3e44', '#345c46', '#3b2820', '#1f2937', '#7b2d26', '#6b7280'],
  },
  {
    field: 'hairColor' as const,
    label: 'Warna rambut',
    swatches: ['#3e3a38', '#1f1d1c', '#5c4033', '#9ca3af', '#e5e7eb'],
  },
  {
    field: 'tongkatColor' as const,
    label: 'Warna peci',
    swatches: ['#1b191b', '#6b1f2a', '#1d3557', '#2d6a4f', '#5c4033'],
    onlyWhenHeadwear: 'peci' as const,
  },
  {
    field: 'blangkonColor' as const,
    label: 'Warna topi',
    swatches: ['#263454', '#1f2937', '#7b2d26', '#2d6a4f', '#6b7280', '#92400e'],
    onlyWhenHeadwear: 'topi' as const,
  },
] as const;

export function resolveBapakParts(requested?: {
  headwear?: string;
  hair?: string;
  top?: string;
  bottom?: string;
  mustache?: boolean;
}) {
  const kepala =
    requested?.headwear === 'peci' || requested?.headwear === 'topi' || requested?.headwear === 'tanpa'
      ? requested.headwear
      : 'tanpa';
  const rambut =
    requested?.hair === 'belah' || requested?.hair === 'botak' || requested?.hair === 'pendek'
      ? requested.hair
      : 'pendek';
  const baju =
    requested?.top === 'batik' || requested?.top === 'kaos' || requested?.top === 'kemeja'
      ? requested.top
      : 'kemeja';
  const celana =
    requested?.bottom === 'pendek' || requested?.bottom === 'sarung' || requested?.bottom === 'panjang'
      ? requested.bottom
      : 'panjang';
  const kumis = requested?.mustache !== undefined ? requested.mustache : true;
  return { kepala, rambut, baju, celana, kumis };
}

export const IBU_ATLAS_PETAK = {
  lurik: [1, 0],
  batik: [0, 3],
  celana: [1, 3],
  rok: [2, 0],
  hijab: [3, 0],
  rambut: [0, 1],
  sepatu: [2, 1],
} as const;

export const IBU_HIJAB_OPTIONS = [
  { id: 'tanpa', label: 'Tanpa' },
  { id: 'bergo', label: 'Bergo' },
  { id: 'segiempat', label: 'Segi Empat' },
  { id: 'panjang', label: 'Panjang' },
] as const;

export const IBU_HAIR_OPTIONS = [
  { id: 'sanggul', label: 'Sanggul' },
  { id: 'keriting', label: 'Keriting' },
  { id: 'kuncir', label: 'Kuncir' },
] as const;

export const IBU_TOP_OPTIONS = [
  { id: 'daster', label: 'Daster' },
  { id: 'tunik', label: 'Tunik' },
  { id: 'kebaya', label: 'Kebaya' },
] as const;

export const IBU_BOTTOM_OPTIONS = [
  { id: 'panjang', label: 'Panjang' },
  { id: 'kulot', label: 'Kulot' },
  { id: 'rok', label: 'Rok' },
] as const;

export const IBU_SHOES_OPTIONS = [
  { id: 'jepit', label: 'Jepit' },
  { id: 'flat', label: 'Flat' },
  { id: 'selop', label: 'Selop' },
] as const;

export const IBU_ACCESSORY_OPTIONS = [
  { id: 'kacamata', label: 'Kacamata' },
  { id: 'tas', label: 'Tas' },
  { id: 'gelang', label: 'Gelang' },
  { id: 'kalung', label: 'Kalung', hiddenWithHijab: true },
  { id: 'rol', label: 'Rol', hiddenWithHijab: true },
] as const;

const VALID_IBU_ACCESSORIES = new Set<string>(IBU_ACCESSORY_OPTIONS.map((a) => a.id));

export const IBU_COLOR_SLOTS = [
  {
    field: 'shirtColor' as const,
    label: 'Warna baju',
    swatches: ['#2f6f8f', '#7b2d5e', '#2d6a4f', '#bc2a30', '#92400e', '#1d3557', '#6d28d9'],
  },
  {
    field: 'pantsColor' as const,
    label: 'Warna celana',
    swatches: ['#1f3d5c', '#3e3e44', '#5c4033', '#7b2d26', '#2d6a4f', '#1f2937', '#6b7280'],
    hideWhenTop: 'daster' as const,
  },
  {
    field: 'hijabColor' as const,
    label: 'Warna hijab',
    swatches: ['#d4a017', '#7b2d5e', '#0f766e', '#1d3557', '#e7d3bf', '#1f2937', '#be185d'],
    hideWhenHijab: 'tanpa' as const,
  },
  {
    field: 'hairColor' as const,
    label: 'Warna rambut',
    swatches: ['#3a2a22', '#1f1d1c', '#5c4033', '#9ca3af', '#e5e7eb'],
    onlyWhenHijab: 'tanpa' as const,
  },
  {
    field: 'shoeColor' as const,
    label: 'Warna sepatu',
    swatches: ['#30343c', '#5c4033', '#7b2d26', '#1d3557', '#d4a017', '#f1f5f9'],
  },
] as const;

export function resolveIbuParts(requested?: {
  headwear?: string;
  hair?: string;
  top?: string;
  bottom?: string;
  shoes?: string;
  accessories?: string[];
}) {
  const hijab =
    requested?.headwear === 'tanpa' ||
    requested?.headwear === 'bergo' ||
    requested?.headwear === 'segiempat' ||
    requested?.headwear === 'panjang'
      ? requested.headwear
      : 'bergo';
  const rambut =
    requested?.hair === 'sanggul' ||
    requested?.hair === 'keriting' ||
    requested?.hair === 'kuncir'
      ? requested.hair
      : 'sanggul';
  const baju =
    requested?.top === 'daster' || requested?.top === 'tunik' || requested?.top === 'kebaya'
      ? requested.top
      : 'daster';
  const celana =
    requested?.bottom === 'panjang' ||
    requested?.bottom === 'kulot' ||
    requested?.bottom === 'rok'
      ? requested.bottom
      : 'panjang';
  const sepatu =
    requested?.shoes === 'jepit' ||
    requested?.shoes === 'flat' ||
    requested?.shoes === 'selop'
      ? requested.shoes
      : 'jepit';
  const aksesori = Array.isArray(requested?.accessories)
    ? Array.from(new Set(requested.accessories.filter((a) => VALID_IBU_ACCESSORIES.has(a))))
    : [];
  const tertutup = hijab !== 'tanpa';
  return { hijab, rambut, baju, celana, sepatu, aksesori, tertutup };
}

export const ANAK_ATLAS_PETAK = {
  polos: [1, 0],
  motif: [0, 3],
  bawah: [1, 3],
  sepatu: [2, 1],
  rambut: [0, 1],
} as const;

export const ANAK_HAIR_OPTIONS = [
  { id: 'kuncirdua', label: 'Kuncir Dua' },
  { id: 'bob', label: 'Bob' },
  { id: 'kepang', label: 'Kepang' },
  { id: 'ekorkuda', label: 'Ekor Kuda' },
] as const;

export const ANAK_TOP_OPTIONS = [
  { id: 'kaos', label: 'Kaos' },
  { id: 'kemeja', label: 'Kemeja' },
  { id: 'terusan', label: 'Terusan' },
] as const;

export const ANAK_BOTTOM_OPTIONS = [
  { id: 'rok', label: 'Rok' },
  { id: 'panjang', label: 'Panjang' },
  { id: 'pendek', label: 'Pendek' },
] as const;

export const ANAK_SHOES_OPTIONS = [
  { id: 'kets', label: 'Kets' },
  { id: 'pantofel', label: 'Pantofel' },
  { id: 'sandal', label: 'Sandal' },
] as const;

export const ANAK_COLOR_SLOTS = [
  {
    field: 'shirtColor' as const,
    label: 'Warna baju',
    swatches: ['#4caf93', '#f2be4c', '#ee8096', '#2f6f8f', '#7b4fa0', '#bc2a30', '#1d3557'],
  },
  {
    field: 'pantsColor' as const,
    label: 'Warna bawah',
    swatches: ['#7b4fa0', '#4660a0', '#1f3d5c', '#ee8096', '#2d6a4f', '#3e3e44', '#92400e'],
    hideWhenTop: 'terusan' as const,
  },
  {
    field: 'hairColor' as const,
    label: 'Warna rambut',
    swatches: ['#281c18', '#3a2a22', '#5c4033', '#7c2d12', '#1f1d1c'],
  },
  {
    field: 'shoeColor' as const,
    label: 'Warna sepatu',
    swatches: ['#c4343e', '#30343c', '#5c4033', '#1d3557', '#f1f5f9', '#d4a017'],
  },
] as const;

export function resolveAnakParts(requested?: {
  hair?: string;
  top?: string;
  bottom?: string;
  shoes?: string;
}) {
  const rambut =
    requested?.hair === 'kuncirdua' ||
    requested?.hair === 'bob' ||
    requested?.hair === 'kepang' ||
    requested?.hair === 'ekorkuda'
      ? requested.hair
      : 'kuncirdua';
  const baju =
    requested?.top === 'kaos' || requested?.top === 'kemeja' || requested?.top === 'terusan'
      ? requested.top
      : 'kaos';
  const bawah =
    requested?.bottom === 'rok' ||
    requested?.bottom === 'panjang' ||
    requested?.bottom === 'pendek'
      ? requested.bottom
      : 'rok';
  const sepatu =
    requested?.shoes === 'kets' ||
    requested?.shoes === 'pantofel' ||
    requested?.shoes === 'sandal'
      ? requested.shoes
      : 'kets';
  return { rambut, baju, bawah, sepatu };
}

export const LAKI_ATLAS_PETAK = {
  polos: [1, 0],
  motif: [0, 3],
  bawah: [1, 3],
  sarung: [2, 0],
  topi: [1, 1],
  peci: [3, 0],
  sepatu: [2, 1],
  rambut: [0, 1],
} as const;

export const LAKI_HEADWEAR_OPTIONS = [
  { id: 'tanpa', label: 'Tanpa' },
  { id: 'peci', label: 'Peci' },
  { id: 'topi', label: 'Topi' },
] as const;

export const LAKI_HAIR_OPTIONS = [
  { id: 'cepak', label: 'Cepak' },
  { id: 'poni', label: 'Poni' },
  { id: 'jambul', label: 'Jambul' },
  { id: 'keriting', label: 'Keriting' },
] as const;

export const LAKI_TOP_OPTIONS = [
  { id: 'kaos', label: 'Kaos' },
  { id: 'kemeja', label: 'Kemeja' },
  { id: 'koko', label: 'Koko' },
] as const;

export const LAKI_BOTTOM_OPTIONS = [
  { id: 'pendek', label: 'Pendek' },
  { id: 'panjang', label: 'Panjang' },
  { id: 'sarung', label: 'Sarung' },
] as const;

export const LAKI_SHOES_OPTIONS = [
  { id: 'kets', label: 'Kets' },
  { id: 'sekolah', label: 'Sekolah' },
  { id: 'sandal', label: 'Sandal' },
] as const;

export const LAKI_COLOR_SLOTS = [
  {
    field: 'shirtColor' as const,
    label: 'Warna baju',
    swatches: ['#f4f1e8', '#368cc8', '#468460', '#4caf93', '#7b2d26', '#1d3557', '#1f2937'],
  },
  {
    field: 'pantsColor' as const,
    label: 'Warna bawah',
    swatches: ['#aa3430', '#1f3d5c', '#2d6a4f', '#3e3e44', '#1f2937', '#7b4fa0', '#92400e'],
  },
  {
    field: 'hairColor' as const,
    label: 'Warna rambut',
    swatches: ['#221a16', '#3a2a22', '#5c4033', '#7c2d12', '#111111'],
  },
  {
    field: 'shoeColor' as const,
    label: 'Warna sepatu',
    swatches: ['#2c2a30', '#c4343e', '#5c4033', '#1d3557', '#f1f5f9', '#d4a017'],
  },
  {
    field: 'tongkatColor' as const,
    label: 'Warna peci',
    swatches: ['#111111', '#1c1a1e', '#6b1f2a', '#1d3557', '#2d6a4f', '#f4f1e8'],
    onlyWhenHeadwear: 'peci' as const,
  },
  {
    field: 'blangkonColor' as const,
    label: 'Warna topi',
    swatches: ['#263660', '#1f2937', '#7b2d26', '#2d6a4f', '#c4343e', '#d4a017'],
    onlyWhenHeadwear: 'topi' as const,
  },
] as const;

export function resolveLakiParts(requested?: {
  headwear?: string;
  hair?: string;
  top?: string;
  bottom?: string;
  shoes?: string;
}) {
  const kepala =
    requested?.headwear === 'peci' ||
    requested?.headwear === 'topi' ||
    requested?.headwear === 'tanpa'
      ? requested.headwear
      : 'tanpa';
  const rambut =
    requested?.hair === 'cepak' ||
    requested?.hair === 'poni' ||
    requested?.hair === 'jambul' ||
    requested?.hair === 'keriting'
      ? requested.hair
      : 'cepak';
  const baju =
    requested?.top === 'kaos' || requested?.top === 'kemeja' || requested?.top === 'koko'
      ? requested.top
      : 'kaos';
  const bawah =
    requested?.bottom === 'pendek' ||
    requested?.bottom === 'panjang' ||
    requested?.bottom === 'sarung'
      ? requested.bottom
      : 'pendek';
  const sepatu =
    requested?.shoes === 'kets' ||
    requested?.shoes === 'sekolah' ||
    requested?.shoes === 'sandal'
      ? requested.shoes
      : 'kets';
  return { kepala, rambut, baju, bawah, sepatu };
}

export function getAtlasCharacterKind(meta: {
  label?: string;
  fileName?: string;
  nodeNames: string[];
  materialNames: string[];
}): 'kakek' | 'nenek' | 'bapak' | 'ibu' | 'anak' | 'laki' | null {
  const hasModularParts = meta.nodeNames.some(
    (n) =>
      n.startsWith('Rambut_') ||
      n.startsWith('Hijab_') ||
      n.startsWith('Baju_') ||
      n.startsWith('Celana_')
  );
  if (hasModularParts) return null;
  const labelLow = (meta.label || '').toLowerCase();
  const fileLow = (meta.fileName || '').toLowerCase();
  const matLow = meta.materialNames.map((m) => m.toLowerCase());
  const nodeLow = meta.nodeNames.map((n) => n.toLowerCase());

  if (
    nodeLow.includes('rambut_cepak_atas') ||
    nodeLow.includes('rambut_poni') ||
    nodeLow.includes('rambut_jambul') ||
    nodeLow.includes('baju_koko') ||
    nodeLow.includes('bawah_sarung') ||
    nodeLow.includes('sepatu_sekolah') ||
    /\blaki\b/i.test(labelLow) ||
    /\blaki\b/i.test(fileLow)
  ) {
    return 'laki';
  }
  if (
    nodeLow.includes('rambut_kuncirdua') ||
    nodeLow.includes('rambut_kepang') ||
    nodeLow.includes('rambut_ekorkuda') ||
    nodeLow.includes('baju_terusan') ||
    nodeLow.includes('bawah_rok') ||
    nodeLow.includes('sepatu_kets') ||
    /\banak\b/i.test(labelLow) ||
    /\banak\b/i.test(fileLow)
  ) {
    return 'anak';
  }
  if (
    nodeLow.includes('baju_daster') ||
    nodeLow.includes('baju_tunik') ||
    nodeLow.includes('sepatu_jepit') ||
    nodeLow.includes('hijab_bergo') ||
    nodeLow.includes('celana_kulot') ||
    nodeLow.includes('aks_rol') ||
    /\bibu\b/i.test(labelLow) ||
    /\bibu\b/i.test(fileLow)
  ) {
    return 'ibu';
  }
  if (
    nodeLow.includes('baju_batik') ||
    nodeLow.includes('celana_sarung') ||
    nodeLow.includes('rambut_botak') ||
    (nodeLow.includes('peci') && nodeLow.includes('kumis') && nodeLow.includes('badan')) ||
    /\bbapak\b/i.test(labelLow) ||
    /\bbapak\b/i.test(fileLow)
  ) {
    return 'bapak';
  }
  if (
    /nenek|(mbah|eyang|simbah)\s*(putri|uti)/i.test(labelLow) ||
    /nenek|(mbah|eyang|simbah)[_\s-]*(putri|uti)/i.test(fileLow) ||
    matLow.includes('nenekmat') ||
    nodeLow.includes('nenek')
  ) {
    return 'nenek';
  }
  if (
    /kakek|(mbah|eyang|simbah)\s*(kung|kakung)/i.test(labelLow) ||
    /kakek|(mbah|eyang|simbah)[_\s-]*(kung|kakung)/i.test(fileLow) ||
    matLow.includes('kakekmat') ||
    nodeLow.includes('kakek')
  ) {
    return 'kakek';
  }
  return null;
}

export function isMbahKungAtlasCharacter(meta: {
  label?: string;
  fileName?: string;
  nodeNames: string[];
  materialNames: string[];
}): boolean {
  const kind = getAtlasCharacterKind(meta);
  return kind === 'kakek' || kind === 'nenek';
}

export function getAvailablePasangWarnaSlots(
  materialNames: string[],
  nodeNames: string[],
  label?: string,
  fileName?: string
) {
  const kind = getAtlasCharacterKind({ label, fileName, nodeNames, materialNames });
  if (kind === 'bapak' || kind === 'ibu' || kind === 'anak' || kind === 'laki') return [];
  if (kind === 'nenek') return NENEK_COLOR_SLOTS;
  if (kind === 'kakek') return MBAH_KUNG_COLOR_SLOTS;
  const matLower = materialNames.map((m) => m.toLowerCase());
  const nodeLower = nodeNames.map((n) => n.toLowerCase());
  return MBAH_KUNG_COLOR_SLOTS.filter(
    ({ slot }) =>
      matLower.some((m) => m !== 'tetap' && m.includes(slot)) ||
      nodeLower.some((n) => n.includes(slot))
  );
}

export function matchPasangWarnaSlot(
  materialName: string,
  objectName: string,
  parentName: string
): (typeof MBAH_KUNG_COLOR_SLOTS)[number] | null {
  const mLow = materialName.toLowerCase();
  if (mLow === 'tetap') return null;
  for (const cfg of MBAH_KUNG_COLOR_SLOTS) {
    if (mLow.includes(cfg.slot)) return cfg;
  }
  const oLow = objectName.toLowerCase();
  const pLow = parentName.toLowerCase();
  for (const cfg of MBAH_KUNG_COLOR_SLOTS) {
    if (oLow.includes(cfg.slot) || pLow.includes(cfg.slot)) return cfg;
  }
  return null;
}

const GLB_MAGIC_UINT32 = 0x46546c67; // ASCII "glTF" little-endian
const JSON_CHUNK_TYPE = 0x4e4f534a; // ASCII "JSON" little-endian

let cachedList: CustomGlbMeta[] | undefined = undefined;
let inflightFetch: Promise<CustomGlbMeta[]> | null = null;
const listListeners = new Set<(list: CustomGlbMeta[]) => void>();

function notifyList(list: CustomGlbMeta[]): void {
  cachedList = list;
  for (const listener of listListeners) {
    try {
      listener(list);
    } catch {
      // ignore listener errors
    }
  }
}

export function subscribeCustomGlbList(listener: (list: CustomGlbMeta[]) => void): () => void {
  listListeners.add(listener);
  return () => {
    listListeners.delete(listener);
  };
}

export function formatGlbSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function srgbToLinearChannel(c: number): number {
  const v = Math.max(0, Math.min(1, c));
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

/**
 * Computes linear RGB tint multipliers matching `factor()` in
 * `buat_karakter_kustom_64da1b7c.py`: `min(1, lin(hex) / lin(BASE=235))`.
 */
export function computeCustomCharTintRgb(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#ffffff';
  const r = parseInt(clean.slice(1, 3), 16) / 255;
  const g = parseInt(clean.slice(3, 5), 16) / 255;
  const b = parseInt(clean.slice(5, 7), 16) / 255;
  const ref = srgbToLinearChannel(CUSTOM_CHAR_BASE_GRAY / 255);
  return [
    Math.min(1, srgbToLinearChannel(r) / ref),
    Math.min(1, srgbToLinearChannel(g) / ref),
    Math.min(1, srgbToLinearChannel(b) / ref),
  ];
}

export function getCustomNodeOptions(
  nodeNames: string[],
  prefix: 'Rambut_' | 'Hijab_' | 'Baju_' | 'Celana_'
): string[] {
  return nodeNames.filter((n) => n.startsWith(prefix));
}

export function getCustomHeadOptions(nodeNames: string[]): string[] {
  const hijabs = getCustomNodeOptions(nodeNames, 'Hijab_');
  const hairs = getCustomNodeOptions(nodeNames, 'Rambut_');
  return [...hijabs, ...hairs];
}

export function isCustomOpenOutfitNode(nodeName?: string): boolean {
  return Boolean(nodeName && CUSTOM_CHAR_OPEN_OUTFITS.has(nodeName));
}

export function isCustomHijabNode(nodeName?: string): boolean {
  return Boolean(nodeName && nodeName.startsWith('Hijab_'));
}

/**
 * Resolves valid `kepala` (`Hijab_*`/`Rambut_*`), `Baju_*`, and `Celana_*` nodes
 * for a modular GLB. Automatically replaces open outfits (`terbuka`) with modest
 * defaults (`Baju_Kemeja` / `Celana_Jeans`, or first non-open alternative) when
 * a `Hijab_*` head option is active.
 */
export function resolveCustomPartsForGlb(
  nodeNames: string[],
  requested?: { hair?: string; top?: string; bottom?: string }
): {
  hair?: string;
  top?: string;
  bottom?: string;
  isHijab: boolean;
} {
  const headOpts = getCustomHeadOptions(nodeNames);
  const topOpts = getCustomNodeOptions(nodeNames, 'Baju_');
  const bottomOpts = getCustomNodeOptions(nodeNames, 'Celana_');

  const defaultHead = headOpts.includes('Hijab_Segiempat')
    ? 'Hijab_Segiempat'
    : headOpts[0];
  const chosenHead =
    requested?.hair && headOpts.includes(requested.hair) ? requested.hair : defaultHead;
  const isHijab = isCustomHijabNode(chosenHead);

  const safeTopFallback =
    topOpts.find((n) => n === 'Baju_Kemeja') ??
    topOpts.find((n) => !CUSTOM_CHAR_OPEN_OUTFITS.has(n)) ??
    topOpts[0];
  const safeBottomFallback =
    bottomOpts.find((n) => n === 'Celana_Jeans') ??
    bottomOpts.find((n) => !CUSTOM_CHAR_OPEN_OUTFITS.has(n)) ??
    bottomOpts[0];

  const defaultTop = isHijab
    ? safeTopFallback
    : topOpts.includes('Baju_Kemeja')
      ? 'Baju_Kemeja'
      : topOpts[0];
  const defaultBottom = bottomOpts.includes('Celana_Jeans') ? 'Celana_Jeans' : bottomOpts[0];

  let chosenTop = requested?.top && topOpts.includes(requested.top) ? requested.top : defaultTop;
  let chosenBottom =
    requested?.bottom && bottomOpts.includes(requested.bottom)
      ? requested.bottom
      : defaultBottom;

  if (isHijab) {
    if (chosenTop && CUSTOM_CHAR_OPEN_OUTFITS.has(chosenTop)) {
      chosenTop = safeTopFallback;
    }
    if (chosenBottom && CUSTOM_CHAR_OPEN_OUTFITS.has(chosenBottom)) {
      chosenBottom = safeBottomFallback;
    }
  }

  return {
    hair: chosenHead,
    top: chosenTop,
    bottom: chosenBottom,
    isHijab,
  };
}

export function formatCustomPartLabel(nodeName: string): string {
  return (
    CUSTOM_CHAR_HAIR_LABELS[nodeName] ||
    CUSTOM_CHAR_TOP_LABELS[nodeName] ||
    CUSTOM_CHAR_BOTTOM_LABELS[nodeName] ||
    nodeName.replace(/^(Rambut|Hijab|Baju|Celana)_/, '').replace(/([a-z])([A-Z])/g, '$1 $2')
  );
}

function normalizeRotDeg(val: unknown): CustomGlbRotDeg {
  const n = Number(val);
  if (n === 90 || n === 180 || n === 270) return n;
  return 0;
}

function normalizeHeight(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return CUSTOM_GLB_DEFAULT_HEIGHT;
  return Math.max(0.8, Math.min(1.85, Number(n.toFixed(2))));
}

function normalizeNpcRole(val: unknown): CustomCharNpcRole | undefined {
  const s = typeof val === 'string' ? val.trim().toLowerCase() : '';
  if (s === 'maling' || s === 'preman') return s;
  return undefined;
}

export function isNpcOnlyCustomChar(
  meta: Pick<CustomGlbMeta, 'npcRole'> | null | undefined
): boolean {
  return Boolean(meta && (meta.npcRole === 'maling' || meta.npcRole === 'preman'));
}

export function inferNpcRoleFromText(
  ...texts: Array<string | undefined>
): CustomCharNpcRole | null {
  for (const raw of texts) {
    if (!raw) continue;
    const cleaned = raw.replace(/\.glb$/i, '').replace(/[_-]+/g, ' ');
    if (/\bmaling\b/i.test(cleaned)) return 'maling';
    if (/\bpreman\b/i.test(cleaned)) return 'preman';
  }
  return null;
}

function normalizeServerMeta(raw: unknown, fallbackId: string): CustomGlbMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Partial<CustomGlbMeta>;
  if (typeof src.modelUrl !== 'string' || !src.modelUrl.trim()) return null;
  const strList = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0) : [];
  const rawId = typeof src.id === 'string' ? src.id.trim() : '';
  const npcRole = normalizeNpcRole(src.npcRole);
  return {
    id: /^[a-zA-Z0-9_-]{2,48}$/.test(rawId) ? rawId : fallbackId,
    modelUrl: src.modelUrl.trim(),
    label: String(src.label || '').trim().slice(0, 40) || 'Model Upload',
    fileName: String(src.fileName || 'karakter.glb'),
    sizeBytes: Math.max(0, Math.floor(Number(src.sizeBytes) || 0)),
    rotDeg: normalizeRotDeg(src.rotDeg),
    targetHeight: normalizeHeight(src.targetHeight),
    updatedAt: Number(src.updatedAt) || Date.now(),
    clipNames: strList(src.clipNames),
    nodeNames: strList(src.nodeNames),
    materialNames: strList(src.materialNames),
    ...(npcRole ? { npcRole } : {}),
  };
}

function normalizeServerListResponse(json: {
  characters?: unknown;
  config?: unknown;
}): CustomGlbMeta[] {
  if (Array.isArray(json.characters)) {
    return json.characters
      .map((item, idx) => normalizeServerMeta(item, `cc_legacy_${idx + 1}`))
      .filter((x): x is CustomGlbMeta => x !== null);
  }
  const single = normalizeServerMeta(json.config, 'cc_default');
  return single ? [single] : [];
}

function inspectGlbJsonChunk(buffer: ArrayBuffer): {
  clipNames: string[];
  nodeNames: string[];
  materialNames: string[];
} {
  try {
    if (buffer.byteLength < 20) return { clipNames: [], nodeNames: [], materialNames: [] };
    const dv = new DataView(buffer);
    const magic = dv.getUint32(0, true);
    if (magic !== GLB_MAGIC_UINT32) return { clipNames: [], nodeNames: [], materialNames: [] };
    const chunkLen = dv.getUint32(12, true);
    const chunkType = dv.getUint32(16, true);
    if (chunkType !== JSON_CHUNK_TYPE || 20 + chunkLen > buffer.byteLength) {
      return { clipNames: [], nodeNames: [], materialNames: [] };
    }
    const jsonBytes = new Uint8Array(buffer, 20, chunkLen);
    const text = new TextDecoder().decode(jsonBytes);
    const gltf = JSON.parse(text) as {
      animations?: Array<{ name?: string }>;
      nodes?: Array<{ name?: string; mesh?: number }>;
      materials?: Array<{ name?: string }>;
    };
    const clipNames = Array.isArray(gltf.animations)
      ? gltf.animations.map((a, i) => (a?.name || `anim_${i + 1}`).trim()).filter(Boolean)
      : [];
    const nodeNames = Array.isArray(gltf.nodes)
      ? gltf.nodes
          .filter((n) => n && typeof n.name === 'string' && n.mesh !== undefined)
          .map((n) => n.name!.trim())
          .filter(Boolean)
      : [];
    const materialNames = Array.isArray(gltf.materials)
      ? gltf.materials.map((m) => (m?.name || '').trim()).filter(Boolean)
      : [];
    return {
      clipNames: Array.from(new Set(clipNames)).slice(0, 24),
      nodeNames: Array.from(new Set(nodeNames)).slice(0, 64),
      materialNames: Array.from(new Set(materialNames)).slice(0, 32),
    };
  } catch {
    return { clipNames: [], nodeNames: [], materialNames: [] };
  }
}

async function uploadValidatedGlbBinary(
  file: File,
  adminToken: string
): Promise<{
  modelUrl: string;
  fileName: string;
  sizeBytes: number;
  inspected: { clipNames: string[]; nodeNames: string[]; materialNames: string[] };
}> {
  if (!adminToken) {
    throw new Error('Hanya admin yang dapat mengunggah file karakter .glb.');
  }
  const name = (file.name || '').trim();
  const lowerName = name.toLowerCase();
  if (!lowerName.endsWith('.glb') && file.type !== 'model/gltf-binary') {
    throw new Error('Format file harus .glb (binary glTF). File .py/.fbx/.gltf belum bisa di-upload langsung.');
  }
  if (file.size <= 0) {
    throw new Error('File .glb kosong atau rusak.');
  }
  if (file.size > CUSTOM_GLB_MAX_BYTES) {
    throw new Error(
      `Ukuran file terlalu besar (${formatGlbSize(file.size)}). Maksimal ${formatGlbSize(CUSTOM_GLB_MAX_BYTES)}.`
    );
  }
  const buffer = await file.arrayBuffer();
  if (buffer.byteLength < 12 || new DataView(buffer).getUint32(0, true) !== GLB_MAGIC_UINT32) {
    throw new Error('Header file bukan format glTF binary (.glb) yang valid.');
  }
  const inspected = inspectGlbJsonChunk(buffer);
  const upRes = await fetch('/api/uploads/model', {
    method: 'POST',
    headers: {
      'Content-Type': 'model/gltf-binary',
      Authorization: `Bearer ${adminToken}`,
    },
    body: buffer,
  });
  const upJson = (await upRes.json().catch(() => ({}))) as {
    modelUrl?: string;
    sizeBytes?: number;
    error?: string;
  };
  if (!upRes.ok || !upJson.modelUrl) {
    throw new Error(upJson.error || 'Gagal mengunggah file .glb ke server (khusus admin).');
  }
  return {
    modelUrl: upJson.modelUrl,
    fileName: name || 'karakter.glb',
    sizeBytes: upJson.sizeBytes ?? buffer.byteLength,
    inspected,
  };
}

export async function loadCustomGlbList(forceRefresh = false): Promise<CustomGlbMeta[]> {
  if (!forceRefresh && cachedList !== undefined) {
    return cachedList;
  }
  if (!forceRefresh && inflightFetch) {
    return inflightFetch;
  }
  inflightFetch = (async () => {
    try {
      const res = await fetch('/api/custom-character', { cache: 'no-store' });
      if (!res.ok) {
        return cachedList ?? [];
      }
      const json = (await res.json()) as { characters?: unknown; config?: unknown };
      const list = normalizeServerListResponse(json);
      notifyList(list);
      return list;
    } catch {
      return cachedList ?? [];
    } finally {
      inflightFetch = null;
    }
  })();
  return inflightFetch;
}

export function findPemudaKampungOrFirst(list: CustomGlbMeta[]): CustomGlbMeta | null {
  const playable = list.filter((c) => !isNpcOnlyCustomChar(c));
  if (playable.length === 0) return null;
  const exact = playable.find((c) => c.label.trim().toLowerCase() === 'pemuda kampung');
  if (exact) return exact;
  const partial = playable.find((c) => c.label.trim().toLowerCase().includes('pemuda kampung'));
  if (partial) return partial;
  return playable[0];
}

export function getCachedPemudaKampungMeta(): CustomGlbMeta | null {
  if (!cachedList || cachedList.length === 0) return null;
  return findPemudaKampungOrFirst(cachedList);
}

export function getCachedCustomGlbById(id?: string): CustomGlbMeta | null {
  if (!cachedList || cachedList.length === 0) return null;
  if (id) {
    const found = cachedList.find((c) => c.id === id && !isNpcOnlyCustomChar(c));
    if (found) return found;
  }
  return findPemudaKampungOrFirst(cachedList);
}

export type PlayerPersonaKind =
  | 'kakek'
  | 'nenek'
  | 'bapak'
  | 'ibu'
  | 'anak'
  | 'laki'
  | 'pemudi'
  | 'pemuda';

export type CustomGlbMappedRoleId =
  | 'bapak'
  | 'ibu'
  | 'mbak'
  | 'pemuda'
  | 'mahasiswa'
  | 'anak';

export interface CustomGlbPersonaMeta {
  personaKind: PlayerPersonaKind;
  archetypeLabel: string;
  startWallet: number;
  roleId: CustomGlbMappedRoleId;
}

const PERSONA_WALLET_CONFIG: Record<PlayerPersonaKind, Omit<CustomGlbPersonaMeta, 'personaKind'>> = {
  kakek: { archetypeLabel: 'Kakek', startWallet: 65000, roleId: 'bapak' },
  nenek: { archetypeLabel: 'Nenek', startWallet: 65000, roleId: 'ibu' },
  bapak: { archetypeLabel: 'Bapak', startWallet: 55000, roleId: 'bapak' },
  ibu: { archetypeLabel: 'Ibu', startWallet: 60000, roleId: 'ibu' },
  pemudi: { archetypeLabel: 'Pemudi', startWallet: 55000, roleId: 'mbak' },
  pemuda: { archetypeLabel: 'Pemuda', startWallet: 45000, roleId: 'pemuda' },
  laki: { archetypeLabel: 'Remaja', startWallet: 30000, roleId: 'mahasiswa' },
  anak: { archetypeLabel: 'Anak', startWallet: 20000, roleId: 'anak' },
};

function detectPersonaKindFromMeta(
  meta: Pick<CustomGlbMeta, 'label' | 'fileName' | 'nodeNames' | 'materialNames'>,
  customParts?: { hair?: string; top?: string; bottom?: string }
): PlayerPersonaKind {
  const atlas = getAtlasCharacterKind(meta);
  if (atlas) return atlas;
  const labelLow = `${meta.label} ${meta.fileName}`.toLowerCase();
  if (/nenek|(mbah|eyang|simbah)\s*(putri|uti)/i.test(labelLow)) return 'nenek';
  if (/kakek|(mbah|eyang|simbah)\s*(kung|kakung)/i.test(labelLow)) return 'kakek';
  if (/\b(ibu|emak|mak|bude|bulik|tante)\b/i.test(labelLow)) return 'ibu';
  if (/\b(bapak|pakde|paklik|om)\b/i.test(labelLow)) return 'bapak';
  if (/\b(pemudi|mbak|cewek|perempuan|wanita|gadis|siswi|mahasiswi)\b/i.test(labelLow)) {
    return 'pemudi';
  }
  if (
    customParts?.hair?.startsWith('Hijab_') ||
    customParts?.top === 'Baju_Tanktop' ||
    customParts?.bottom === 'Celana_Hotpants'
  ) {
    return 'pemudi';
  }
  if (/\b(anak|adik|dek)\b/i.test(labelLow)) return 'anak';
  if (/\b(laki|cowok|bocah|santri)\b/i.test(labelLow)) return 'laki';
  return 'pemuda';
}

export function getCustomGlbStartingWallet(
  meta: Pick<CustomGlbMeta, 'label' | 'fileName' | 'nodeNames' | 'materialNames'> | null | undefined,
  customParts?: { hair?: string; top?: string; bottom?: string }
): CustomGlbPersonaMeta {
  if (!meta) {
    return {
      personaKind: 'pemuda',
      archetypeLabel: 'Warga',
      startWallet: 45000,
      roleId: 'pemuda',
    };
  }
  const personaKind = detectPersonaKindFromMeta(meta, customParts);
  return {
    personaKind,
    ...PERSONA_WALLET_CONFIG[personaKind],
  };
}

export function resolvePlayerPersonaKind(appearance?: {
  modelPreset?: string;
  customGlbId?: string;
  customParts?: { hair?: string; top?: string; bottom?: string };
}): PlayerPersonaKind | null {
  if (!appearance || appearance.modelPreset !== CUSTOM_GLB_PRESET_ID) return null;
  const meta = getCachedCustomGlbById(appearance.customGlbId);
  if (!meta) return null;
  return detectPersonaKindFromMeta(meta, appearance.customParts);
}


export function findNpcTroublemakerMeta(
  kind: CustomCharNpcRole,
  list?: CustomGlbMeta[]
): CustomGlbMeta | null {
  const source = list ?? cachedList ?? [];
  if (source.length === 0) return null;
  const explicit = source
    .filter((c) => c.npcRole === kind)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  if (explicit.length > 0) return explicit[0];
  const inferred = source
    .filter((c) => !c.npcRole && inferNpcRoleFromText(c.label, c.fileName) === kind)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  return inferred[0] ?? null;
}

export async function loadNpcTroublemakerMeta(
  kind: CustomCharNpcRole,
  forceRefresh = false
): Promise<CustomGlbMeta | null> {
  const list = await loadCustomGlbList(forceRefresh);
  const found = findNpcTroublemakerMeta(kind, list);
  return found ? { ...found } : null;
}

export async function loadCustomGlbMetaById(
  id?: string,
  forceRefresh = false,
  options?: { allowNpcOnly?: boolean }
): Promise<CustomGlbMeta | null> {
  const list = await loadCustomGlbList(forceRefresh);
  if (list.length === 0) return null;
  const allowNpcOnly = Boolean(options?.allowNpcOnly);
  if (id) {
    const found = list.find((c) => c.id === id);
    if (found && (allowNpcOnly || !isNpcOnlyCustomChar(found))) {
      return { ...found };
    }
    if (allowNpcOnly) return null;
  }
  const fallback = findPemudaKampungOrFirst(list);
  return fallback ? { ...fallback } : null;
}

export async function addCustomGlbAsAdmin(
  file: File,
  adminToken: string,
  options?: {
    label?: string;
    rotDeg?: CustomGlbRotDeg;
    targetHeight?: number;
    npcRole?: CustomCharNpcRole | null;
  }
): Promise<{ character: CustomGlbMeta; characters: CustomGlbMeta[] }> {
  const uploaded = await uploadValidatedGlbBinary(file, adminToken);
  const npcRole = normalizeNpcRole(options?.npcRole);
  const saveRes = await fetch('/api/custom-character', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      modelUrl: uploaded.modelUrl,
      label:
        String(options?.label ?? '').trim().slice(0, 40) ||
        uploaded.fileName.replace(/\.glb$/i, '').replace(/[_-]+/g, ' ').slice(0, 40) ||
        'Karakter Baru',
      fileName: uploaded.fileName,
      sizeBytes: uploaded.sizeBytes,
      rotDeg: normalizeRotDeg(options?.rotDeg ?? 0),
      targetHeight: normalizeHeight(options?.targetHeight ?? CUSTOM_GLB_DEFAULT_HEIGHT),
      clipNames: uploaded.inspected.clipNames,
      nodeNames: uploaded.inspected.nodeNames,
      materialNames: uploaded.inspected.materialNames,
      ...(npcRole ? { npcRole } : {}),
    }),
  });
  const saveJson = (await saveRes.json().catch(() => ({}))) as {
    character?: unknown;
    characters?: unknown;
    config?: unknown;
    error?: string;
  };
  if (!saveRes.ok) {
    throw new Error(saveJson.error || 'Gagal menambahkan karakter di server.');
  }
  const characters = normalizeServerListResponse(saveJson);
  const character =
    normalizeServerMeta(saveJson.character, characters[characters.length - 1]?.id || 'cc_new') ??
    characters[characters.length - 1];
  if (!character) {
    throw new Error('Respon server untuk karakter tidak valid.');
  }
  notifyList(characters);
  return { character, characters };
}

export async function replaceCustomGlbFileAsAdmin(
  id: string,
  file: File,
  adminToken: string
): Promise<{ character: CustomGlbMeta; characters: CustomGlbMeta[] }> {
  const uploaded = await uploadValidatedGlbBinary(file, adminToken);
  const res = await fetch(`/api/custom-character/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      modelUrl: uploaded.modelUrl,
      fileName: uploaded.fileName,
      sizeBytes: uploaded.sizeBytes,
      clipNames: uploaded.inspected.clipNames,
      nodeNames: uploaded.inspected.nodeNames,
      materialNames: uploaded.inspected.materialNames,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    character?: unknown;
    characters?: unknown;
    config?: unknown;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || 'Gagal mengganti file karakter.');
  }
  const characters = normalizeServerListResponse(json);
  const character =
    normalizeServerMeta(json.character, id) ?? characters.find((c) => c.id === id);
  if (!character) {
    throw new Error('Respon server tidak valid.');
  }
  notifyList(characters);
  return { character, characters };
}

export async function updateCustomGlbAsAdmin(
  id: string,
  adminToken: string,
  patch: {
    label?: string;
    rotDeg?: CustomGlbRotDeg;
    targetHeight?: number;
    npcRole?: CustomCharNpcRole | null;
  }
): Promise<{ character: CustomGlbMeta; characters: CustomGlbMeta[] }> {
  if (!adminToken) {
    throw new Error('Hanya admin yang dapat mengubah pengaturan model.');
  }
  const res = await fetch(`/api/custom-character/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      ...(patch.label !== undefined
        ? { label: patch.label.trim().slice(0, 40) || 'Model Upload' }
        : {}),
      ...(patch.rotDeg !== undefined ? { rotDeg: normalizeRotDeg(patch.rotDeg) } : {}),
      ...(patch.targetHeight !== undefined
        ? { targetHeight: normalizeHeight(patch.targetHeight) }
        : {}),
      ...(patch.npcRole !== undefined
        ? { npcRole: normalizeNpcRole(patch.npcRole) ?? null }
        : {}),
    }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    character?: unknown;
    characters?: unknown;
    config?: unknown;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || 'Gagal menyimpan pengaturan karakter.');
  }
  const characters = normalizeServerListResponse(json);
  const character =
    normalizeServerMeta(json.character, id) ?? characters.find((c) => c.id === id);
  if (!character) {
    throw new Error('Respon server tidak valid.');
  }
  notifyList(characters);
  return { character, characters };
}

export async function deleteCustomGlbAsAdmin(
  id: string,
  adminToken: string
): Promise<CustomGlbMeta[]> {
  if (!adminToken) {
    throw new Error('Hanya admin yang dapat menghapus model karakter.');
  }
  const res = await fetch(`/api/custom-character/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${adminToken}`,
    },
  });
  const json = (await res.json().catch(() => ({}))) as {
    characters?: unknown;
    config?: unknown;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || 'Gagal menghapus model karakter di server.');
  }
  const characters = normalizeServerListResponse(json);
  notifyList(characters);
  return characters;
}

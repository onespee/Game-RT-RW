import type { BuildingKind } from './types';

export type BuildingCategoryId =
  | 'semua'
  | 'hunian'
  | 'kuliner'
  | 'toko'
  | 'jasa'
  | 'fasum'
  | 'taman_jalan'
  | 'aset3d';

export interface BuildingCategorySpec {
  id: BuildingCategoryId;
  label: string;
}

export const BUILDING_CATEGORIES: BuildingCategorySpec[] = [
  { id: 'semua', label: 'Semua' },
  { id: 'hunian', label: 'Hunian' },
  { id: 'kuliner', label: 'Kuliner' },
  { id: 'toko', label: 'Toko & Mall' },
  { id: 'jasa', label: 'Jasa' },
  { id: 'fasum', label: 'Fasum' },
  { id: 'taman_jalan', label: 'Jalan & Taman' },
  { id: 'aset3d', label: 'Aset 3D' },
];

export const BUILDING_KIND_CATEGORY: Record<BuildingKind, BuildingCategoryId> = {
  house: 'hunian',
  rumah_pemain: 'hunian',
  ruko: 'hunian',

  warung: 'kuliner',
  warung_madura: 'kuliner',
  warung_bahari: 'kuliner',
  warung_padang: 'kuliner',
  warung_tenda: 'kuliner',
  gerobak_jualan: 'kuliner',
  resto: 'kuliner',
  cafe: 'kuliner',
  depot: 'kuliner',
  bakery: 'kuliner',

  alfamart: 'toko',
  minimarket: 'toko',
  superindo: 'toko',
  ramayana: 'toko',
  mall: 'toko',
  distro: 'toko',
  toko_komputer: 'toko',
  toko_bangunan: 'toko',

  apotek: 'jasa',
  pegadaian: 'jasa',
  laundry: 'jasa',
  barbershop: 'jasa',
  bengkel: 'jasa',
  fotokopi: 'jasa',

  musala: 'fasum',
  balai_rt: 'fasum',
  poskamling: 'fasum',
  gapura: 'fasum',
  billboard: 'fasum',
  unisma: 'fasum',

  jembatan: 'taman_jalan',
  jembatan_penyeberangan: 'taman_jalan',
  keramba_ikan: 'taman_jalan',
  tanaman_sayur: 'taman_jalan',
  tanaman_hias: 'taman_jalan',
  pju: 'taman_jalan',

  aset_3d: 'aset3d',
};

const SEARCH_ALIASES: Partial<Record<BuildingKind, string>> = {
  house: 'rumah warga kampung pelana minimalis joglo limasan kontrakan',
  rumah_pemain: 'rumah anda saya pribadi pulang gas lpg',
  ruko: 'ruko toko lantai balkon etalase rolling door',
  warung: 'warung toko kelontong sembako galon lpg',
  warung_madura: 'madura 24 jam bensin pertamini sembako',
  warung_bahari: 'warteg bahari nasi lauk makan murah',
  warung_padang: 'padang rm masakan rendang gulai minang gonjong',
  warung_tenda: 'tenda pecel lele sari laut kaki lima non permanen terpal',
  gerobak_jualan: 'gerobak pkl bakso mie ayam gorengan es cilok',
  resto: 'restoran rumah makan nusantara prasmanan',
  cafe: 'kafe kopi coffee shop nongkrong espresso',
  depot: 'depot makan warteg rawon soto',
  bakery: 'roti kue pastry toko roti',
  alfamart: 'alfa minimarket belanja',
  minimarket: 'indomaret minimarket belanja',
  superindo: 'super indo supermarket belanja troli',
  ramayana: 'ramayana department store baju fashion mal',
  mall: 'mal plaza pusat perbelanjaan gedung kaca',
  distro: 'distro baju kaos hoodie pakaian streetwear',
  toko_komputer: 'komputer pc laptop servis aksesoris',
  toko_bangunan: 'bangunan material semen bata pipa cat besi toren',
  apotek: 'apotek klinik obat vitamin dokter',
  pegadaian: 'pegadaian gadai emas kredit pinjaman',
  laundry: 'laundry cuci kiloan setrika',
  barbershop: 'barber potong rambut pangkas cukur',
  bengkel: 'bengkel motor servis oli tambal ban',
  fotokopi: 'fotokopi fotocopy print jilid skripsi scan',
  musala: 'masjid mushola musala sholat ibadah kubah',
  balai_rt: 'balai rt pertemuan karambol catur warga',
  poskamling: 'pos kamling ronda kentongan hansip',
  gapura: 'gapura gerbang gang masuk',
  billboard: 'billboard reklame iklan spanduk',
  unisma: 'unisma universitas islam malang kampus dome pascasarjana kantor pusat gedung kuliah',
  jembatan: 'jembatan sungai',
  jembatan_penyeberangan: 'jpo jembatan penyeberangan',
  keramba_ikan: 'ikan keramba ternak kolam',
  tanaman_sayur: 'sayur kebun kangkung sawi tomat',
  tanaman_hias: 'bunga taman hias pot',
  pju: 'lampu jalan pju penerangan tiang',
  aset_3d: 'katalog aset 3d model glb',
};

export function matchesBuildingFilter<T extends { id: BuildingKind; label: string; note?: string }>(
  item: T,
  category: BuildingCategoryId,
  rawQuery: string
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q && category !== 'semua') {
    if (BUILDING_KIND_CATEGORY[item.id] !== category) return false;
  }
  if (q) {
    // When user types a search query, search across all categories so they never miss a result
    const hay = `${item.label} ${item.note ?? ''} ${item.id.replace(/_/g, ' ')} ${SEARCH_ALIASES[item.id] ?? ''}`.toLowerCase();
    const tokens = q.split(/\s+/).filter(Boolean);
    for (const tok of tokens) {
      if (!hay.includes(tok)) return false;
    }
  }
  return true;
}

import type { AdMediaType, AdPlacementKind, AdSlot, AdStyleMode } from './types';

export const PROMO_WHATSAPP_NUMBER = '6285163612553';
export const PROMO_WHATSAPP_URL = `https://wa.me/${PROMO_WHATSAPP_NUMBER}?text=${encodeURIComponent(
  'Halo, saya tertarik pasang iklan di game Warga Teladan / Ngalam Suantai Sayang.'
)}`;
export const DEFAULT_PROMO_TITLE = 'Space Iklan Tersedia';
export const DEFAULT_PROMO_DESCRIPTION =
  'Promosikan usahamu di billboard, videotron, bangunan, atau kendaraan 3D! Klik tombol Pasang Iklan di Menu untuk terhubung via WhatsApp.';

export const AD_KIND_META: Record<
  AdPlacementKind,
  {
    label: string;
    short: string;
    defaultStyle: AdStyleMode;
    defaultW: number;
    defaultH: number;
    defaultY: number;
    note: string;
  }
> = {
  billboard: {
    label: 'Billboard Jalan',
    short: 'Billboard',
    defaultStyle: 'billboard',
    defaultW: 6.4,
    defaultH: 3.2,
    defaultY: 4.8,
    note: 'Reklame tiang besar pinggir jalan dengan lampu sorot malam',
  },
  videotron: {
    label: 'Videotron LED',
    short: 'Videotron',
    defaultStyle: 'led',
    defaultW: 7.6,
    defaultH: 4.2,
    defaultY: 5.6,
    note: 'Layar LED bergerak (video MP4/WebM atau slideshow gambar)',
  },
  spanduk: {
    label: 'Spanduk Melintang',
    short: 'Spanduk',
    defaultStyle: 'kain',
    defaultW: 7.2,
    defaultH: 1.5,
    defaultY: 4.3,
    note: 'Banner kain antar tiang di atas gang/jalan',
  },
  umbul_umbul: {
    label: 'Umbul-umbul',
    short: 'Umbul-umbul',
    defaultStyle: 'kain',
    defaultW: 1.0,
    defaultH: 3.6,
    defaultY: 2.1,
    note: 'Barisan 3 bendera vertikal warna-warni tertiup angin',
  },
  tembok: {
    label: 'Tembok / Mural',
    short: 'Tembok',
    defaultStyle: 'mural',
    defaultW: 4.2,
    defaultH: 2.4,
    defaultY: 2.2,
    note: 'Menempel rata di dinding rumah/ruko bergaya cat mural',
  },
  pohon_tiang: {
    label: 'Pohon / Tiang',
    short: 'Pohon/Tiang',
    defaultStyle: 'kertas',
    defaultW: 0.9,
    defaultH: 1.2,
    defaultY: 1.7,
    note: 'Poster kertas melingkar di batang pohon atau tiang',
  },
  kendaraan: {
    label: 'Stiker Mobil / Motor',
    short: 'Kendaraan',
    defaultStyle: 'stiker_mobil',
    defaultW: 2.2,
    defaultH: 0.9,
    defaultY: 0.8,
    note: 'Dipasang bergantian di mobil & motor yang lalu lalang',
  },
};

export const AD_STYLE_META: Record<AdStyleMode, string> = {
  billboard: 'Billboard Menyala',
  led: 'Layar LED Videotron',
  kain: 'Kain Spanduk Matte',
  mural: 'Mural Cat Tembok',
  kertas: 'Poster Kertas',
  stiker_mobil: 'Stiker Glossy Mobil',
};

export interface AdSlotInput {
  roomCode?: string;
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
  rotY: number;
  width: number;
  height: number;
  opacity: number;
  expiresAt?: number | null;
  enabled?: boolean;
}

export async function fetchAdSlots(
  roomCode?: string,
  token?: string | null,
  includeAll = false
): Promise<AdSlot[]> {
  try {
    const params = new URLSearchParams();
    if (roomCode) params.set('room', roomCode);
    if (includeAll && token) params.set('all', '1');
    const qs = params.toString();
    const headers: Record<string, string> = {};
    if (includeAll && token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`/api/ads${qs ? `?${qs}` : ''}`, {
      headers,
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { ads?: AdSlot[] };
    return Array.isArray(data.ads) ? data.ads : [];
  } catch {
    return [];
  }
}

export async function createAdSlot(
  input: AdSlotInput,
  token: string
): Promise<{ ok: true; ad: AdSlot; ads: AdSlot[] } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/ads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(input),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      ad?: AdSlot;
      ads?: AdSlot[];
      error?: string;
    };
    if (!res.ok || !json.ad) {
      return { ok: false, error: json.error || 'Gagal menyimpan slot iklan.' };
    }
    return { ok: true, ad: json.ad, ads: Array.isArray(json.ads) ? json.ads : [json.ad] };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function updateAdSlot(
  id: string,
  input: Partial<AdSlotInput>,
  token: string
): Promise<{ ok: true; ad: AdSlot; ads: AdSlot[] } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/ads/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(input),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      ad?: AdSlot;
      ads?: AdSlot[];
      error?: string;
    };
    if (!res.ok || !json.ad) {
      return { ok: false, error: json.error || 'Gagal memperbarui slot iklan.' };
    }
    return { ok: true, ad: json.ad, ads: Array.isArray(json.ads) ? json.ads : [json.ad] };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function deleteAdSlot(
  id: string,
  token: string
): Promise<{ ok: true; ads: AdSlot[] } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/ads/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = (await res.json()) as { ok?: boolean; ads?: AdSlot[]; error?: string };
    if (!res.ok) {
      return { ok: false, error: json.error || 'Gagal menghapus slot iklan.' };
    }
    return { ok: true, ads: Array.isArray(json.ads) ? json.ads : [] };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

export async function uploadAdVideo(
  dataUrl: string,
  token: string
): Promise<{ ok: true; videoUrl: string } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/uploads/video', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ dataUrl }),
    });
    const json = (await res.json()) as { ok?: boolean; videoUrl?: string; error?: string };
    if (!res.ok || !json.videoUrl) {
      return { ok: false, error: json.error || 'Gagal mengunggah video videotron.' };
    }
    return { ok: true, videoUrl: json.videoUrl };
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server.' };
  }
}

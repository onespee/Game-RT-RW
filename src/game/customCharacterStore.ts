export type CustomGlbRotDeg = 0 | 90 | 180 | 270;

export interface CustomGlbMeta {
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
}

export const CUSTOM_GLB_PRESET_ID = 'custom_glb' as const;
export const CUSTOM_GLB_DEFAULT_HEIGHT = 1.65;
export const CUSTOM_GLB_MAX_BYTES = 15 * 1024 * 1024; // matches server.ts MAX_MODEL_UPLOAD_BYTES

// Exact reference constants from buat_karakter_kustom_64da1b7c.py
export const CUSTOM_CHAR_BASE_GRAY = 235;
export const CUSTOM_CHAR_DEFAULTS = {
  hair: '#231a18',
  shirt: '#bc2a30',
  pants: '#385584',
  shoe: '#30343c',
} as const;

export const CUSTOM_CHAR_HAIR_LABELS: Record<string, string> = {
  Rambut_Pendek: 'Pendek',
  Rambut_Cepak: 'Cepak',
  Rambut_Gondrong: 'Gondrong',
};

export const CUSTOM_CHAR_TOP_LABELS: Record<string, string> = {
  Baju_Kaos: 'Kaos',
  Baju_LenganPanjang: 'Lengan Panjang',
  Baju_Hoodie: 'Hoodie',
};

export const CUSTOM_CHAR_BOTTOM_LABELS: Record<string, string> = {
  Celana_Jeans: 'Jeans',
  Celana_Longgar: 'Longgar',
  Celana_Pendek: 'Pendek',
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

const GLB_MAGIC_UINT32 = 0x46546c67; // ASCII "glTF" little-endian
const JSON_CHUNK_TYPE = 0x4e4f534a; // ASCII "JSON" little-endian

let cachedMeta: CustomGlbMeta | null | undefined = undefined;
let inflightFetch: Promise<CustomGlbMeta | null> | null = null;
const metaListeners = new Set<(meta: CustomGlbMeta | null) => void>();

function notifyMeta(meta: CustomGlbMeta | null): void {
  cachedMeta = meta;
  for (const listener of metaListeners) {
    try {
      listener(meta);
    } catch {
      // ignore listener errors
    }
  }
}

export function subscribeCustomGlbMeta(listener: (meta: CustomGlbMeta | null) => void): () => void {
  metaListeners.add(listener);
  return () => {
    metaListeners.delete(listener);
  };
}

export function getCachedCustomGlbMeta(): CustomGlbMeta | null {
  return cachedMeta ?? null;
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

export function getCustomNodeOptions(nodeNames: string[], prefix: 'Rambut_' | 'Baju_' | 'Celana_'): string[] {
  return nodeNames.filter((n) => n.startsWith(prefix));
}

export function formatCustomPartLabel(nodeName: string): string {
  return (
    CUSTOM_CHAR_HAIR_LABELS[nodeName] ||
    CUSTOM_CHAR_TOP_LABELS[nodeName] ||
    CUSTOM_CHAR_BOTTOM_LABELS[nodeName] ||
    nodeName.replace(/^(Rambut|Baju|Celana)_/, '').replace(/([a-z])([A-Z])/g, '$1 $2')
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
  return Math.max(0.8, Math.min(2.3, Number(n.toFixed(2))));
}

function normalizeServerMeta(raw: unknown): CustomGlbMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Partial<CustomGlbMeta>;
  if (typeof src.modelUrl !== 'string' || !src.modelUrl.trim()) return null;
  const strList = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0) : [];
  return {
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
  };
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

export async function loadCustomGlbMeta(forceRefresh = false): Promise<CustomGlbMeta | null> {
  if (!forceRefresh && cachedMeta !== undefined) {
    return cachedMeta ? { ...cachedMeta } : null;
  }
  if (!forceRefresh && inflightFetch) {
    return inflightFetch;
  }
  inflightFetch = (async () => {
    try {
      const res = await fetch('/api/custom-character', { cache: 'no-store' });
      if (!res.ok) {
        return cachedMeta ?? null;
      }
      const json = (await res.json()) as { ok?: boolean; config?: unknown };
      const meta = normalizeServerMeta(json.config);
      notifyMeta(meta);
      return meta ? { ...meta } : null;
    } catch {
      return cachedMeta ?? null;
    } finally {
      inflightFetch = null;
    }
  })();
  return inflightFetch;
}

export async function uploadCustomGlbAsAdmin(
  file: File,
  adminToken: string,
  options?: { label?: string; rotDeg?: CustomGlbRotDeg; targetHeight?: number }
): Promise<CustomGlbMeta> {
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

  // 1) Upload binary GLB to existing admin-only endpoint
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

  // 2) Register active custom character metadata so all players receive it
  const prev = cachedMeta ?? null;
  const saveRes = await fetch('/api/custom-character', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      modelUrl: upJson.modelUrl,
      label: String(options?.label ?? prev?.label ?? '').trim().slice(0, 40) || 'Model Upload',
      fileName: name || 'karakter.glb',
      sizeBytes: upJson.sizeBytes ?? buffer.byteLength,
      rotDeg: normalizeRotDeg(options?.rotDeg ?? prev?.rotDeg ?? 0),
      targetHeight: normalizeHeight(
        options?.targetHeight ?? prev?.targetHeight ?? CUSTOM_GLB_DEFAULT_HEIGHT
      ),
      clipNames: inspected.clipNames,
      nodeNames: inspected.nodeNames,
      materialNames: inspected.materialNames,
    }),
  });
  const saveJson = (await saveRes.json().catch(() => ({}))) as {
    config?: unknown;
    error?: string;
  };
  if (!saveRes.ok) {
    throw new Error(saveJson.error || 'Gagal menyimpan pengaturan karakter di server.');
  }
  const meta = normalizeServerMeta(saveJson.config);
  if (!meta) {
    throw new Error('Respon server untuk karakter tidak valid.');
  }
  notifyMeta(meta);
  return meta;
}

export async function updateCustomGlbSettingsAsAdmin(
  adminToken: string,
  patch: { label?: string; rotDeg?: CustomGlbRotDeg; targetHeight?: number }
): Promise<CustomGlbMeta> {
  if (!adminToken) {
    throw new Error('Hanya admin yang dapat mengubah pengaturan model.');
  }
  const current = cachedMeta ?? (await loadCustomGlbMeta(true));
  if (!current) {
    throw new Error('Belum ada model karakter yang diunggah.');
  }
  const res = await fetch('/api/custom-character', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      ...current,
      label:
        patch.label !== undefined
          ? patch.label.trim().slice(0, 40) || 'Model Upload'
          : current.label,
      rotDeg: patch.rotDeg !== undefined ? normalizeRotDeg(patch.rotDeg) : current.rotDeg,
      targetHeight:
        patch.targetHeight !== undefined
          ? normalizeHeight(patch.targetHeight)
          : current.targetHeight,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as { config?: unknown; error?: string };
  if (!res.ok) {
    throw new Error(json.error || 'Gagal menyimpan pengaturan karakter.');
  }
  const meta = normalizeServerMeta(json.config);
  if (!meta) {
    throw new Error('Respon server tidak valid.');
  }
  notifyMeta(meta);
  return meta;
}

export async function deleteCustomGlbAsAdmin(adminToken: string): Promise<void> {
  if (!adminToken) {
    throw new Error('Hanya admin yang dapat menghapus model karakter.');
  }
  const res = await fetch('/api/custom-character', {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${adminToken}`,
    },
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(json.error || 'Gagal menghapus model karakter di server.');
  }
  notifyMeta(null);
}

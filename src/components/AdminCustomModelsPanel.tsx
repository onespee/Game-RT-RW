import { useRef, useState } from 'react';
import { Box, Link2, Trash2, UploadCloud } from 'lucide-react';
import {
  CustomModelSpec,
  createCustomModel,
  deleteCustomModel,
  uploadCustomGlbBytes,
} from '../game/dinoyoMap';
import type { CatalogCategoryId } from '../game/modelCatalog';
import type { GlbTexturePreset } from '../game/glbCompress';
import { inferStandardVehicleDimensions } from '../game/vehicleAssets';

interface AdminCustomModelsPanelProps {
  adminToken: string;
  customModels: CustomModelSpec[];
  onModelsChanged: (models: CustomModelSpec[]) => void;
}

const CATEGORY_OPTIONS: Array<{ id: CatalogCategoryId; label: string }> = [
  { id: 'gedung', label: 'Gedung / Kampus' },
  { id: 'rumah', label: 'Rumah' },
  { id: 'usaha', label: 'Usaha / Toko' },
  { id: 'jalan', label: 'Jalan / Jembatan' },
  { id: 'kendaraan', label: 'Kendaraan' },
  { id: 'properti', label: 'Properti / Taman' },
];

function fmtBytes(n?: number): string {
  if (!n || n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function cleanLabelFromFilename(name: string): string {
  return name
    .replace(/\.glb$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

export function AdminCustomModelsPanel({
  adminToken,
  customModels,
  onModelsChanged,
}: AdminCustomModelsPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mode, setMode] = useState<'upload' | 'url'>('upload');
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState<CatalogCategoryId>('gedung');
  const [width, setWidth] = useState(28);
  const [depth, setDepth] = useState(20);
  const [height, setHeight] = useState(14);
  const [maxTex, setMaxTex] = useState<GlbTexturePreset>(1024);
  const [stripRoadMeshes, setStripRoadMeshes] = useState(false);
  const [remoteUrl, setRemoteUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [busy, setBusy] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handlePickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    e.target.value = '';
    setNotice(null);
    if (!f) return;
    if (!/\.glb$/i.test(f.name)) {
      setNotice({ ok: false, text: 'Pilih file berformat .glb (glTF 2.0 binary).' });
      return;
    }
    if (f.size > 50 * 1024 * 1024) {
      setNotice({ ok: false, text: 'Ukuran file awal maksimal 50 MB.' });
      return;
    }
    setSelectedFile(f);
    if (!label.trim()) {
      setLabel(cleanLabelFromFilename(f.name));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const cleanName = label.trim();
    if (cleanName.length < 2) {
      setNotice({ ok: false, text: 'Isi nama bangunan minimal 2 karakter.' });
      return;
    }

    setBusy(true);
    try {
      let finalUrl = '';
      let sizeBytes: number | undefined;
      let originalSizeBytes: number | undefined;
      let summaryNote = 'Aset 3D custom unggahan Pak Wali';

      if (mode === 'upload') {
        if (!selectedFile) {
          setNotice({ ok: false, text: 'Pilih file .glb terlebih dahulu.' });
          return;
        }
        setProgressText('Sek loading, woles... Memulai kompresi otomatis');
        const { compressGlbFile } = await import('../game/glbCompress');
        const comp = await compressGlbFile(selectedFile, maxTex, (msg) => setProgressText(msg), {
          stripRoadMeshes,
        });

        setProgressText('Sek loading, woles... Mengunggah hasil kompres ke server');
        const up = await uploadCustomGlbBytes(comp.bytes, adminToken);
        if (!up.ok) {
          setNotice({ ok: false, text: up.error });
          return;
        }
        finalUrl = up.modelUrl;
        sizeBytes = up.sizeBytes;
        originalSizeBytes = comp.originalSize;
        summaryNote = comp.note;
      } else {
        const trimmedUrl = remoteUrl.trim();
        try {
          const parsed = new URL(trimmedUrl);
          if (parsed.protocol !== 'https:' || !/\.glb$/i.test(parsed.pathname)) {
            setNotice({
              ok: false,
              text: 'Tautan harus diawali https:// dan berakhiran .glb.',
            });
            return;
          }
          finalUrl = parsed.toString();
        } catch {
          setNotice({ ok: false, text: 'Masukkan tautan HTTPS yang valid.' });
          return;
        }
      }

      const autoVehSize =
        category === 'kendaraan' ? inferStandardVehicleDimensions(cleanName) : null;
      setProgressText('Sek loading, woles... Mendaftarkan ke katalog Aset 3D');
      const created = await createCustomModel(
        {
          label: cleanName,
          category,
          url: finalUrl,
          width: autoVehSize ? autoVehSize.width : Math.max(1, Math.min(300, Number(width) || 20)),
          depth: autoVehSize ? autoVehSize.length : Math.max(1, Math.min(300, Number(depth) || 16)),
          height: autoVehSize ? autoVehSize.height : Math.max(0.5, Math.min(100, Number(height) || 12)),
          color: '#22c55e',
          note:
            mode === 'upload'
              ? `Custom GLB${sizeBytes ? ` · ${fmtBytes(sizeBytes)}` : ''}`
              : 'Custom GLB (tautan HTTPS)',
          sizeBytes,
          originalSizeBytes,
        },
        adminToken
      );
      if (!created.ok) {
        setNotice({ ok: false, text: created.error });
        return;
      }
      onModelsChanged(created.models);
      setSelectedFile(null);
      setRemoteUrl('');
      setLabel('');
      setNotice({
        ok: true,
        text:
          category === 'kendaraan'
            ? `Berhasil menambahkan "${created.model.label}". Model otomatis ikut melaju di jalan raya & masuk katalog Aset 3D. ${summaryNote}`
            : `Berhasil menambahkan "${created.model.label}" ke katalog Peta → Bangun → Aset 3D. ${summaryNote}`,
      });
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal memproses file .glb.',
      });
    } finally {
      setBusy(false);
      setProgressText(null);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setNotice(null);
    try {
      const res = await deleteCustomModel(id, adminToken);
      if (!res.ok) {
        setNotice({ ok: false, text: res.error });
        return;
      }
      onModelsChanged(res.models);
      setNotice({ ok: true, text: 'Model 3D custom berhasil dihapus dari katalog.' });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="rounded-2xl border border-[#25a366]/45 bg-[#0f241c]/80 p-3 space-y-2.5">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#25a366]/20 text-[#86efac]">
          <Box className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-[#86efac]">
            Upload Aset 3D (.glb) Auto-Kompres
          </p>
          <p className="text-[10px] leading-relaxed text-white/70">
            Pilih file .glb (maks. 50 MB). Tekstur otomatis diperkecil ke WebP &amp; mesh dirapikan sebelum diunggah, lalu langsung muncul di menu <span className="font-semibold text-white">Peta → Bangun → Aset 3D</span>.
          </p>
        </div>
      </div>

      <div className="flex gap-1.5 rounded-xl bg-black/25 p-1">
        <button
          type="button"
          onClick={() => {
            setMode('upload');
            setNotice(null);
          }}
          className={`flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-bold transition-colors ${
            mode === 'upload'
              ? 'bg-[#25a366] text-white'
              : 'text-white/65 hover:text-white'
          }`}
        >
          <UploadCloud className="h-3.5 w-3.5" />
          Upload File (.glb)
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('url');
            setNotice(null);
          }}
          className={`flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-bold transition-colors ${
            mode === 'url'
              ? 'bg-[#25a366] text-white'
              : 'text-white/65 hover:text-white'
          }`}
        >
          <Link2 className="h-3.5 w-3.5" />
          Link HTTPS (.glb)
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2">
        {mode === 'upload' ? (
          <div className="space-y-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".glb,model/gltf-binary"
              onChange={handlePickFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#4ade80]/50 bg-[#132f24] px-3 text-[11px] font-semibold text-[#bbf7d0] hover:bg-[#193d2f] disabled:opacity-60"
            >
              <UploadCloud className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {selectedFile
                  ? `${selectedFile.name} (${fmtBytes(selectedFile.size)})`
                  : 'Pilih file .glb dari HP / PC'}
              </span>
            </button>
            <div className="flex items-center justify-between gap-2 text-[10px] text-white/75">
              <span>Kualitas tekstur:</span>
              <div className="flex gap-1">
                {([512, 1024, 1536] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    disabled={busy}
                    onClick={() => setMaxTex(sz)}
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                      maxTex === sz
                        ? 'border-[#4ade80] bg-[#4ade80] text-[#0c1a12]'
                        : 'border-white/15 bg-white/5 text-white/70'
                    }`}
                  >
                    {sz === 512 ? 'Hemat 512' : sz === 1024 ? 'Standar 1K' : 'Tajam 1.5K'}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-[10px] text-white/80 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={stripRoadMeshes}
                disabled={busy}
                onChange={(e) => setStripRoadMeshes(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#4ade80]"
              />
              <span>Coba hapus jalan aspal di dalam file .glb (jika mesh terpisah)</span>
            </label>
          </div>
        ) : (
          <input
            type="url"
            value={remoteUrl}
            onChange={(e) => setRemoteUrl(e.target.value)}
            placeholder="https://contoh.com/model/unisma.glb"
            className="h-9 w-full rounded-xl border border-white/15 bg-[#151b23] px-2.5 text-[11px] text-white placeholder-white/40 focus:border-[#25a366] focus:outline-none"
          />
        )}

        <div className="grid grid-cols-2 gap-1.5">
          <input
            type="text"
            maxLength={40}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Nama (mis. Kampus UNISMA)"
            className="h-9 rounded-xl border border-white/15 bg-[#151b23] px-2.5 text-[11px] text-white placeholder-white/40 focus:border-[#25a366] focus:outline-none"
          />
          <select
            value={category}
            onChange={(e) => {
              const next = e.target.value as CatalogCategoryId;
              setCategory(next);
              if (next === 'kendaraan' && width === 28 && depth === 20 && height === 14) {
                setWidth(1.9);
                setDepth(4.2);
                setHeight(1.8);
              } else if (next !== 'kendaraan' && width === 1.9 && depth === 4.2 && height === 1.8) {
                setWidth(28);
                setDepth(20);
                setHeight(14);
              }
            }}
            aria-label="Kategori aset 3D"
            className="h-9 rounded-xl border border-white/15 bg-[#151b23] px-2 text-[11px] text-white focus:border-[#25a366] focus:outline-none"
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {category === 'kendaraan' ? (
          (() => {
            const autoVeh = inferStandardVehicleDimensions(label);
            return (
              <div className="rounded-xl border border-[#25a366]/35 bg-[#13291f]/80 px-2.5 py-2 text-[10px] leading-snug text-[#bbf7d0]">
                <p className="font-bold text-[#86efac]">
                  Ukuran otomatis: {autoVeh.presetLabel} ({autoVeh.width} × {autoVeh.length} × {autoVeh.height} m)
                </p>
                <p className="mt-0.5 text-white/75">
                  Skala disesuaikan otomatis dari nama &amp; bentuk file `.glb` (contoh: angkot, bus, truk, pickup, motor, becak, gerobak, delman) lalu langsung melaju di jalan raya.
                </p>
              </div>
            );
          })()
        ) : (
          <div className="grid grid-cols-3 gap-1.5 text-[10px] text-white/75">
            <label className="block">
              <span className="mb-0.5 block">Lebar (m)</span>
              <input
                type="number"
                min={1}
                max={300}
                step={0.5}
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                className="h-8 w-full rounded-lg border border-white/15 bg-[#151b23] px-2 font-mono text-[11px] text-white"
              />
            </label>
            <label className="block">
              <span className="mb-0.5 block">Panjang (m)</span>
              <input
                type="number"
                min={1}
                max={300}
                step={0.5}
                value={depth}
                onChange={(e) => setDepth(Number(e.target.value))}
                className="h-8 w-full rounded-lg border border-white/15 bg-[#151b23] px-2 font-mono text-[11px] text-white"
              />
            </label>
            <label className="block">
              <span className="mb-0.5 block">Tinggi (m)</span>
              <input
                type="number"
                min={0.5}
                max={100}
                step={0.5}
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="h-8 w-full rounded-lg border border-white/15 bg-[#151b23] px-2 font-mono text-[11px] text-white"
              />
            </label>
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#25a366] text-xs font-extrabold text-white hover:bg-[#1e8c56] active:scale-[0.99] disabled:opacity-60"
        >
          <UploadCloud className="h-3.5 w-3.5" />
          {busy
            ? progressText || 'Sek loading, woles...'
            : mode === 'upload'
              ? 'Kompres & Tambah ke Katalog'
              : 'Simpan Link .glb ke Katalog'}
        </button>

        {notice && (
          <p
            className={`rounded-lg px-2.5 py-1.5 text-[10.5px] leading-snug ${
              notice.ok
                ? 'border border-[#25a366]/45 bg-[#13291f] text-[#bbf7d0]'
                : 'border border-red-400/40 bg-red-950/50 text-red-200'
            }`}
          >
            {notice.text}
          </p>
        )}
      </form>

      {customModels.length > 0 && (
        <div className="border-t border-white/10 pt-2 space-y-1.5">
          <p className="text-[10px] font-bold text-white/75">
            Aset 3D Custom Terdaftar ({customModels.length})
          </p>
          <div className="thin-scroll max-h-[140px] space-y-1 overflow-y-auto pr-0.5">
            {customModels.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#151b23] px-2.5 py-1.5 text-[10.5px]"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold text-white">{m.label}</p>
                  <p className="truncate text-[9.5px] text-white/55">
                    {m.width}×{m.depth}×{m.height}m · {m.category}
                    {m.sizeBytes ? ` · ${fmtBytes(m.sizeBytes)}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={deletingId === m.id}
                  onClick={() => void handleDelete(m.id)}
                  aria-label={`Hapus ${m.label}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-red-400/40 bg-red-950/50 text-red-200 hover:bg-red-900/60 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

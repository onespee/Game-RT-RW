import { useState } from 'react';
import { Check, Move, Trash2, X } from 'lucide-react';
import {
  BuildingKind,
  BuildingOverride,
  getPjuPowerFromHeight,
  HOUSE_STYLE_OPTIONS,
  HOUSE_STYLE_SET,
  INDO_PAINT_PRESETS,
  isHouseKindForStyle,
  isRukoKindForStyle,
  MapBuilding,
  PJU_POWER_ORDER,
  PJU_POWER_PRESETS,
  PjuPower,
  RUKO_STYLE_OPTIONS,
  RUKO_STYLE_SET,
} from '../game/types';
import { DemolishRequestModal } from './DemolishRequestModal';
import { BuildingPreviewCanvas } from './BuildingPreviewCanvas';
import { BuildingCategoryFilter } from './BuildingCategoryFilter';
import { BuildingCategoryId, matchesBuildingFilter } from '../game/buildingCategories';

interface AdminBuildingModalProps {
  building: MapBuilding;
  existing?: BuildingOverride;
  submitting: boolean;
  onSaveDirect: (input: {
    buildingId: string;
    label: string;
    kind: BuildingKind;
    style?: string;
    color?: string;
  }) => Promise<string | null>;
  onResetDirect: (buildingId: string) => void;
  onOpen3dTransform?: () => void;
  onOpenMapTransform?: () => void;
  onChangePjuPower?: (power: PjuPower) => Promise<string | null>;
  isAdmin?: boolean;
  canDemolish?: boolean;
  creatorName?: string;
  isCustom?: boolean;
  isGuest?: boolean;
  onDirectDemolish?: (buildingId: string) => Promise<string | null>;
  onOpenAdminLogin?: () => void;
  onClose: () => void;
}

const KIND_OPTIONS: Array<{ id: BuildingKind; label: string; note: string }> = [
  { id: 'house', label: 'Rumah Warga', note: 'Rumah beratap genteng' },
  { id: 'poskamling', label: 'Pos Kamling', note: '4 tiang + kentongan' },
  { id: 'warung', label: 'Warung / Toko', note: 'Kanopi + LPG & galon' },
  { id: 'warung_madura', label: 'Warung Madura 24 Jam', note: 'Pertamini, etalase, NPC Cak Mat' },
  { id: 'musala', label: 'Masjid / Musala', note: 'Kubah hijau + menara' },
  { id: 'balai_rt', label: 'Balai RT', note: 'Meja karambol & papan catur' },
  { id: 'rumah_pemain', label: 'Rumah Anda', note: 'Titik pulang pasang gas' },
  { id: 'ruko', label: 'Ruko / Fasum', note: 'Bangunan atap datar' },
  { id: 'resto', label: 'Resto / Rumah Makan', note: 'Atap limasan, patio & lampion' },
  { id: 'cafe', label: 'Cafe / Coffee Shop', note: 'Kaca besar, bar & payung patio' },
  { id: 'depot', label: 'Depot Makan / Warteg', note: 'Etalase lauk, kanopi & menu' },
  { id: 'toko_komputer', label: 'Toko Komputer', note: 'Etalase PC, monitor & LED' },
  { id: 'distro', label: 'Distro / Clothing', note: 'Manekin, rak & gaya urban' },
  { id: 'apotek', label: 'Apotek & Klinik', note: 'Palang hijau menyala & rak obat' },
  { id: 'laundry', label: 'Laundry Kiloan', note: '3 mesin cuci & kanopi biru' },
  { id: 'barbershop', label: 'Barbershop', note: 'Barber pole merah-putih-biru' },
  { id: 'bakery', label: 'Bakery / Toko Roti', note: 'Display roti & kanopi garis' },
  { id: 'bengkel', label: 'Bengkel Motor', note: 'Rolling door, ban & drum oli' },
  { id: 'fotokopi', label: 'Fotokopi & Print', note: 'Mesin kopi, banner & print kilat' },
  { id: 'alfamart', label: 'Alfamart', note: 'Minimarket merah-kuning-biru' },
  { id: 'superindo', label: 'Superindo', note: 'Supermarket besar + area troli' },
  { id: 'ramayana', label: 'Ramayana', note: 'Department store merah-kuning' },
  { id: 'mall', label: 'Mall Modern', note: 'Gedung kaca besar + kanopi drop-off' },
  { id: 'toko_bangunan', label: 'Toko Bangunan', note: 'Material semen, bata, pipa & toren' },
  { id: 'pegadaian', label: 'Pegadaian', note: 'Fasad hijau tua-emas resmi' },
  { id: 'warung_bahari', label: 'Warung Bahari', note: 'Warteg kuning-hijau + etalase lauk' },
  { id: 'warung_padang', label: 'Warung Masakan Padang', note: 'Atap gonjong + etalase rendang' },
  { id: 'warung_tenda', label: 'Warung Tenda', note: 'Tenda non permanen kaki lima' },
  { id: 'gerobak_jualan', label: 'Gerobak Jualan', note: 'Gerobak PKL beroda + kursi' },
  { id: 'unisma', label: 'Kampus UNISMA', note: 'Kompleks kampus tanpa jalan raya (30m)' },
  { id: 'gapura', label: 'Gapura Gang', note: 'Gerbang masuk bisa dilewati' },
  { id: 'minimarket', label: 'Indomaret', note: 'Minimarket kanopi merah-biru-kuning' },
  { id: 'billboard', label: 'Billboard Jalan', note: 'Reklame tiang bisa pasang gambar' },
  { id: 'jembatan', label: 'Jembatan Sungai', note: 'Bisa dilewati melintasi sungai' },
  { id: 'jembatan_penyeberangan', label: 'JPO (Penyeberangan)', note: 'Melintas di atas jalan/sungai' },
  { id: 'keramba_ikan', label: 'Ternak Ikan', note: 'Keramba jaring apung di sungai' },
  { id: 'tanaman_sayur', label: 'Tanaman Sayur', note: 'Bedengan kangkung, sawi & tomat' },
  { id: 'tanaman_hias', label: 'Tanaman Hias', note: 'Pot bunga & taman hias' },
  { id: 'pju', label: 'Lampu Jalan (PJU)', note: 'Otomatis menyala malam hari' },
  { id: 'aset_3d', label: 'Katalog Aset 3D', note: 'Model 3D rumah, ruko, gedung, jalan & pohon' },
];

export function AdminBuildingModal({
  building,
  existing,
  submitting,
  onSaveDirect,
  onResetDirect,
  onOpen3dTransform,
  onOpenMapTransform,
  onChangePjuPower,
  isAdmin = false,
  canDemolish = false,
  creatorName,
  isCustom = false,
  isGuest = false,
  onDirectDemolish,
  onOpenAdminLogin,
  onClose,
}: AdminBuildingModalProps) {
  const [label, setLabel] = useState(existing?.label ?? building.name ?? '');
  const [kind, setKind] = useState<BuildingKind>(existing?.kind ?? building.suggestedKind ?? 'house');
  const [style, setStyle] = useState<string>(existing?.style ?? '');
  const [color, setColor] = useState<string>(existing?.color ?? '');
  const [pjuPower, setPjuPower] = useState<PjuPower>(() => getPjuPowerFromHeight(building.height));
  const [updatingWatt, setUpdatingWatt] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showDemolish, setShowDemolish] = useState(false);
  const [kindQuery, setKindQuery] = useState('');
  const [kindCategory, setKindCategory] = useState<BuildingCategoryId>('semua');
  const filteredKindOptions = KIND_OPTIONS.filter((opt) =>
    matchesBuildingFilter(opt, kindCategory, kindQuery)
  );

  const showIndoPicker = isHouseKindForStyle(kind) || isRukoKindForStyle(kind);
  const validStyleSet = isRukoKindForStyle(kind) ? RUKO_STYLE_SET : HOUSE_STYLE_SET;
  const activeStyle =
    showIndoPicker && style && validStyleSet.has(style)
      ? style
      : isRukoKindForStyle(kind)
        ? 'ruko_2_etalase'
        : 'kampung_pelana';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!label.trim() && kind === 'house' && !showIndoPicker) {
      setErrorMsg('Isi nama/label bangunan atau pilih jenis khusus.');
      return;
    }
    const err = await onSaveDirect({
      buildingId: building.id,
      label: label.trim(),
      kind,
      ...(showIndoPicker && style && validStyleSet.has(style) ? { style } : {}),
      ...(showIndoPicker && color ? { color } : {}),
    });
    if (err) setErrorMsg(err);
  };

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-50 flex items-end justify-center bg-black/65 p-3 pb-safe"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="thin-scroll max-h-[92%] w-full max-w-[380px] sm:max-w-[480px] overflow-y-auto rounded-3xl border border-white/15 bg-[#151b23] p-4 text-[#f4f6f8] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2.5">
          <div>
            <p className="text-[10px] font-semibold text-[#86efac]">Langsung Tampil</p>
            <h3 className="font-display text-base font-bold leading-tight">
              Ubah Nama &amp; Papan Bangunan
            </h3>
            <p className="font-mono text-[10px] text-white/50">{building.id}</p>
            {isCustom && creatorName && (
              <p className="mt-0.5 text-[10px] font-semibold text-[#fcd34d]">
                Dibuat oleh: {creatorName}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white"
            aria-label="Tutup Editor"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2.5 rounded-xl border border-emerald-400/30 bg-emerald-950/35 px-2.5 py-1.5 text-[11px] leading-snug text-emerald-100">
          Nama baru langsung mengganti label <strong>dan tulisan di papan bangunan 3D</strong> (Masjid/Musala, Balai RT, Poskamling, Warung, Gapura &amp; Minimarket).
        </p>

        {(onOpen3dTransform || onOpenMapTransform) && (
          <div className="mt-2.5 flex flex-col gap-1.5 sm:flex-row">
            {onOpen3dTransform && (
              <button
                type="button"
                onClick={onOpen3dTransform}
                className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-[#facc15]/70 bg-[#f2b705] px-3 text-xs font-bold text-[#12161c] hover:bg-[#fbbf24] active:scale-[0.98]"
              >
                <Move className="h-4 w-4" />
                Geser &amp; Putar di 3D
              </button>
            )}
            {onOpenMapTransform && (
              <button
                type="button"
                onClick={onOpenMapTransform}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#4ade80]/45 bg-[#4ade80]/12 px-3 text-xs font-semibold text-[#86efac] hover:bg-[#4ade80]/22 active:scale-[0.98] ${
                  onOpen3dTransform ? 'sm:w-auto' : 'w-full'
                }`}
              >
                <Move className="h-3.5 w-3.5" />
                {onOpen3dTransform ? 'Atur di Peta 2D' : 'Geser & Putar Posisi di Peta'}
              </button>
            )}
          </div>
        )}

        <div className="mt-3 space-y-2.5">
          <label className="block">
            <span className="text-xs font-semibold text-white/80">Nama / Label Bangunan</span>
            <input
              type="text"
              maxLength={48}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Contoh: Rumah Bapak ..., Masjid, Warung Madura"
              className="mt-1 h-10 w-full rounded-xl border border-white/15 bg-[#1e2733] px-3 text-sm text-white placeholder-white/40 focus:border-[#f2b705] focus:outline-none"
            />
          </label>

          {kind === 'pju' && onChangePjuPower && (
            <div className="rounded-xl border border-[#facc15]/30 bg-[#facc15]/8 p-2.5">
              <span className="text-[11px] font-bold text-[#fde68a]">
                Daya Lampu PJU (Watt) · terang &amp; jangkauan cahaya
              </span>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {PJU_POWER_ORDER.map((pid) => {
                  const spec = PJU_POWER_PRESETS[pid];
                  const active = pjuPower === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      disabled={updatingWatt || submitting}
                      onClick={async () => {
                        setErrorMsg(null);
                        setUpdatingWatt(true);
                        const err = await onChangePjuPower(pid);
                        setUpdatingWatt(false);
                        if (err) {
                          setErrorMsg(err);
                        } else {
                          setPjuPower(pid);
                        }
                      }}
                      className={`rounded-xl border px-1.5 py-2 text-center transition-colors disabled:opacity-60 ${
                        active
                          ? 'border-[#facc15] bg-[#facc15] text-[#12161c]'
                          : 'border-white/15 bg-[#1e2733] text-white/85 hover:bg-[#273342]'
                      }`}
                    >
                      <p className="text-xs font-extrabold leading-tight">{spec.label}</p>
                      <p
                        className={`mt-0.5 text-[9px] leading-tight ${
                          active ? 'text-[#12161c]/75' : 'text-white/55'
                        }`}
                      >
                        {spec.hint}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {showIndoPicker && (
            <div className="rounded-xl border border-[#f59e0b]/40 bg-[#18140d]/90 p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#fcd34d]">
                  {isRukoKindForStyle(kind) ? 'Tipe Ruko Indonesia' : 'Tipe Rumah Indonesia'}
                </span>
                <span className="text-[10px] text-white/55">Preview 3D</span>
              </div>
              <BuildingPreviewCanvas
                kind={kind as 'house' | 'rumah_pemain' | 'ruko'}
                style={activeStyle}
                color={color || undefined}
              />
              <div className="grid grid-cols-2 gap-1.5">
                {(isRukoKindForStyle(kind) ? RUKO_STYLE_OPTIONS : HOUSE_STYLE_OPTIONS).map((opt) => {
                  const isActive = activeStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStyle(opt.id)}
                      className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                        isActive
                          ? 'border-white bg-white text-[#12161c]'
                          : 'border-white/15 bg-[#1e2733] text-white/85 hover:bg-[#273342]'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/25"
                        style={{ backgroundColor: opt.swatch }}
                      />
                      <span className="min-w-0 leading-tight">
                        <span className="block truncate text-[10.5px] font-bold">{opt.label}</span>
                        <span
                          className={`block truncate text-[9px] ${
                            isActive ? 'text-[#334155]' : 'text-white/55'
                          }`}
                        >
                          {opt.hint}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
                <span className="shrink-0 text-[10px] font-bold text-white/80">Cat:</span>
                <button
                  type="button"
                  onClick={() => setColor('')}
                  className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold ${
                    !color
                      ? 'border-white bg-white text-[#12161c]'
                      : 'border-white/20 bg-white/5 text-white/75'
                  }`}
                >
                  Otomatis
                </button>
                {INDO_PAINT_PRESETS.map((c) => {
                  const active = color.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setColor(c.hex)}
                      title={c.label}
                      aria-label={`Warna ${c.label}`}
                      className={`h-5 w-5 shrink-0 rounded-full border-2 transition-transform ${
                        active ? 'border-white scale-110' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  );
                })}
                <input
                  type="color"
                  value={color || '#f4efe2'}
                  onChange={(e) => setColor(e.target.value)}
                  aria-label="Pilih warna cat custom"
                  className="h-5 w-6 shrink-0 cursor-pointer rounded border border-white/25 bg-transparent p-0"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-white/80">Jenis Bangunan 3D</span>
            <BuildingCategoryFilter
              query={kindQuery}
              onQueryChange={setKindQuery}
              category={kindCategory}
              onCategoryChange={setKindCategory}
              accent="amber"
            />
            <div className="thin-scroll mt-1 grid max-h-[210px] grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
              {filteredKindOptions.length > 0 ? (
                filteredKindOptions.map((opt) => {
                  const active = kind === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setKind(opt.id)}
                      className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                          : 'border-white/12 bg-[#1e2733] text-white/85 hover:bg-[#273342]'
                      }`}
                    >
                      <p className="text-xs font-bold leading-tight">{opt.label}</p>
                      <p
                        className={`text-[10px] leading-tight mt-0.5 ${
                          active ? 'text-[#12161c]/75' : 'text-white/50'
                        }`}
                      >
                        {opt.note}
                      </p>
                    </button>
                  );
                })
              ) : (
                <div className="col-span-2 rounded-xl border border-white/10 bg-[#1e2733]/60 px-3 py-3 text-center text-[11px] text-white/65">
                  Tidak ada bangunan yang cocok.{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setKindQuery('');
                      setKindCategory('semua');
                    }}
                    className="font-bold text-[#f2b705] underline"
                  >
                    Tampilkan semua
                  </button>
                </div>
              )}
            </div>
          </div>

          {errorMsg && (
            <p className="rounded-xl border border-red-400/40 bg-red-950/50 px-3 py-1.5 text-[11px] text-red-200">
              {errorMsg}
            </p>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {existing && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => onResetDirect(building.id)}
              className="h-11 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white/80 hover:bg-white/10 disabled:opacity-60"
            >
              Reset OSM
            </button>
          )}
          {onDirectDemolish && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => setShowDemolish(true)}
              className={`flex h-11 items-center justify-center gap-1 rounded-xl border px-3 text-xs font-bold disabled:opacity-60 ${
                canDemolish
                  ? 'border-red-400/50 bg-red-950/60 text-red-200 hover:bg-red-900/60'
                  : 'border-white/15 bg-white/5 text-white/60 hover:bg-white/10'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hancurkan
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#f2b705] text-sm font-bold text-[#12161c] active:scale-[0.98] disabled:opacity-60"
          >
            <Check className="h-4 w-4" />
            {submitting ? 'Sek loading, woles...' : 'Simpan Label'}
          </button>
        </div>
      </form>

      {showDemolish && onDirectDemolish && (
        <DemolishRequestModal
          buildingId={building.id}
          buildingLabel={label || building.name || building.id}
          buildingKind={kind}
          isAdmin={isAdmin}
          canDemolish={canDemolish}
          creatorName={creatorName}
          isCustom={isCustom}
          isGuest={isGuest}
          onDirectDemolish={async () => {
            const err = await onDirectDemolish(building.id);
            if (!err) onClose();
            return err;
          }}
          onOpenAdminLogin={() => {
            onClose();
            onOpenAdminLogin?.();
          }}
          onClose={() => setShowDemolish(false)}
        />
      )}
    </div>
  );
}

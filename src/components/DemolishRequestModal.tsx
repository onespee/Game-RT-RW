import { useState } from 'react';
import { Lock, ShieldCheck, Trash2, X } from 'lucide-react';
import { BuildingKind } from '../game/types';

interface DemolishRequestModalProps {
  buildingId: string;
  buildingLabel: string;
  buildingKind?: BuildingKind;
  isAdmin: boolean;
  canDemolish: boolean;
  creatorName?: string;
  isCustom?: boolean;
  isGuest?: boolean;
  onDirectDemolish: () => Promise<string | null>;
  onOpenAdminLogin: () => void;
  onClose: () => void;
}

export function DemolishRequestModal({
  buildingId,
  buildingLabel,
  isAdmin,
  canDemolish,
  creatorName,
  isCustom = false,
  isGuest = false,
  onDirectDemolish,
  onOpenAdminLogin,
  onClose,
}: DemolishRequestModalProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const displayName = buildingLabel.trim() || buildingId;

  const handleConfirmDemolish = async () => {
    setError(null);
    setBusy(true);
    try {
      const err = await onDirectDemolish();
      if (err) {
        setError(err);
        return;
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const lockMessage = isGuest
    ? 'Masuk dengan akun Google untuk menghancurkan bangunan buatanmu sendiri. Bangunan bawaan atau milik warga lain hanya bisa dihancurkan oleh Pak Wali (Admin).'
    : isCustom
      ? creatorName
        ? `Bangunan ini dibuat oleh ${creatorName}. Kamu hanya bisa menghancurkan bangunan, fasilitas, atau benda yang kamu buat sendiri.`
        : 'Bangunan ini bukan buatanmu. Hanya pembuat atau Pak Wali (Admin) yang dapat menghancurkannya.'
      : 'Ini adalah bangunan, fasilitas, atau benda bawaan. Hanya Pak Wali (Admin) yang dapat menghancurkannya.';

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-[60] flex items-center justify-center bg-black/75 p-3"
      onClick={(e) => {
        e.stopPropagation();
        if (!busy) onClose();
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        className={`thin-scroll max-h-[92dvh] w-full max-w-[360px] sm:max-w-[440px] overflow-y-auto rounded-3xl border bg-[#151b23] p-4 text-[#f4f6f8] shadow-2xl ${
          canDemolish ? 'border-red-400/45' : 'border-[#f2b705]/40'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                canDemolish ? 'bg-red-500/20 text-red-300' : 'bg-[#f2b705]/18 text-[#fcd34d]'
              }`}
            >
              {canDemolish ? <Trash2 className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold leading-tight text-white">
                {canDemolish
                  ? isAdmin
                    ? 'Hancurkan Objek (Pak Wali)'
                    : 'Hancurkan Bangunanmu?'
                  : 'Tidak Bisa Dihancurkan'}
              </h3>
              <p className="truncate text-[11px] text-white/65">{displayName}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {canDemolish ? (
          <div className="mt-3 space-y-3 text-xs">
            <p className="leading-relaxed text-white/85">
              <span className="font-bold text-white">{displayName}</span> akan langsung dihancurkan
              dan dihapus dari peta serta dunia 3D tanpa perlu menunggu persetujuan.
            </p>
            {isAdmin && (
              <p className="rounded-xl border border-[#25a366]/35 bg-[#13291f]/80 px-2.5 py-1.5 text-[11px] text-[#bbf7d0]">
                {isCustom
                  ? creatorName
                    ? `Akses Pak Wali: menghapus bangunan buatan ${creatorName}.`
                    : 'Akses Pak Wali: menghapus bangunan custom warga.'
                  : 'Akses Pak Wali: menghapus bangunan/fasum/benda bawaan.'}
              </p>
            )}
            {error && (
              <p className="rounded-xl border border-red-400/40 bg-red-950/50 px-2.5 py-1.5 text-[11px] text-red-200">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="h-11 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-semibold text-white/80 hover:bg-white/10 disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmDemolish}
                className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-500 text-xs font-extrabold text-white hover:bg-red-600 active:scale-[0.98] disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {busy ? 'Sek loading, woles...' : 'Ya, Hancurkan'}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-3 text-xs">
            <p className="leading-relaxed text-white/80">{lockMessage}</p>
            {!isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdminLogin();
                }}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#25a366]/50 bg-[#13291f] text-xs font-bold text-[#86efac] hover:bg-[#19382a] active:scale-[0.98]"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Masuk sebagai Pak Wali (Admin)
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-10 w-full rounded-xl border border-white/15 bg-white/5 text-xs font-semibold text-white/85 hover:bg-white/10"
            >
              Mengerti
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

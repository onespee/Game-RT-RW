import { useState } from 'react';
import { AlertTriangle, ShieldCheck, Trash2, X } from 'lucide-react';
import { BuildingKind } from '../game/types';

interface DemolishRequestModalProps {
  buildingId: string;
  buildingLabel: string;
  buildingKind: BuildingKind;
  defaultSubmittedBy: string;
  isAdmin: boolean;
  onSubmitRequest: (input: {
    buildingId: string;
    currentLabel?: string;
    currentKind: BuildingKind;
    reason: string;
    submittedBy: string;
  }) => Promise<string | null>;
  onDirectDemolish: () => Promise<string | null>;
  onOpenAdminLogin: () => void;
  onClose: () => void;
}

export function DemolishRequestModal({
  buildingId,
  buildingLabel,
  buildingKind,
  defaultSubmittedBy,
  isAdmin,
  onSubmitRequest,
  onDirectDemolish,
  onOpenAdminLogin,
  onClose,
}: DemolishRequestModalProps) {
  const [step, setStep] = useState<'ask' | 'form'>('ask');
  const [reason, setReason] = useState('');
  const [submittedBy, setSubmittedBy] = useState(defaultSubmittedBy || 'Warga Dinoyo');
  const [needAdminNote, setNeedAdminNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const displayName = buildingLabel.trim() || buildingId;

  const handleAlreadyAllowed = async () => {
    setError(null);
    if (isAdmin) {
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
      return;
    }
    setNeedAdminNote(true);
    setStep('form');
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanReason = reason.trim();
    if (cleanReason.length < 3) {
      setError('Tuliskan alasan penghancuran minimal 3 karakter.');
      return;
    }
    setBusy(true);
    try {
      const err = await onSubmitRequest({
        buildingId,
        currentLabel: buildingLabel.trim() || undefined,
        currentKind: buildingKind,
        reason: cleanReason,
        submittedBy: submittedBy.trim() || 'Warga Dinoyo',
      });
      if (err) {
        setError(err);
        return;
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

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
        className="thin-scroll max-h-[92dvh] w-full max-w-[360px] sm:max-w-[460px] overflow-y-auto rounded-3xl border border-red-400/40 bg-[#151b23] p-4 text-[#f4f6f8] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/20 text-red-300">
              <AlertTriangle className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold leading-tight text-white">
                {step === 'ask' ? 'Apakah sudah ijin Pak Wali?' : 'Form Ijin Hancurkan'}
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

        {step === 'ask' ? (
          <div className="mt-3 space-y-3 text-xs">
            <p className="leading-relaxed text-white/80">
              Sebelum menghancurkan <span className="font-bold text-white">{displayName}</span>,
              apakah sudah mendapat ijin dari <span className="font-bold text-[#fcd34d]">Pak Wali (Walikota)</span>?
            </p>
            {error && (
              <p className="rounded-xl border border-red-400/40 bg-red-950/50 px-2.5 py-1.5 text-[11px] text-red-200">
                {error}
              </p>
            )}
            <div className="space-y-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setNeedAdminNote(false);
                  setError(null);
                  setStep('form');
                }}
                className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#f2b705] text-xs font-extrabold text-[#12161c] active:scale-[0.98] disabled:opacity-60"
              >
                Belum, Minta Ijin Pak Wali
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleAlreadyAllowed}
                className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-red-400/50 bg-red-950/70 text-xs font-bold text-red-200 active:scale-[0.98] disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {isAdmin
                  ? busy
                    ? 'Menghancurkan...'
                    : 'Sudah Ijin (Hancurkan Sekarang)'
                  : 'Sudah Ijin'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="h-9 w-full rounded-xl border border-white/15 bg-white/5 text-xs font-semibold text-white/75"
              >
                Batal
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitForm} className="mt-3 space-y-2.5 text-xs">
            {needAdminNote && (
              <div className="rounded-xl border border-[#25a366]/45 bg-[#13291f] p-2.5 text-[11px] leading-snug text-[#bbf7d0]">
                <p>
                  Untuk memastikan penghancuran sudah disetujui, kirim form ijin ini atau minta{' '}
                  <span className="font-bold">Pak Wali (Walikota)</span> masuk dulu.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAdminLogin();
                  }}
                  className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#25a366] px-2.5 py-1 text-[11px] font-bold text-white"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Masuk sebagai Pak Wali (Walikota)
                </button>
              </div>
            )}

            <label className="block">
              <span className="text-[11px] font-semibold text-white/80">Nama Warga</span>
              <input
                type="text"
                maxLength={40}
                value={submittedBy}
                onChange={(e) => setSubmittedBy(e.target.value)}
                placeholder="Nama pengusul..."
                className="mt-1 h-9 w-full rounded-xl border border-white/15 bg-[#1e2733] px-3 text-xs text-white placeholder-white/40 focus:border-[#f2b705] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-[11px] font-semibold text-white/80">
                Alasan Penghancuran <span className="text-red-300">*</span>
              </span>
              <textarea
                rows={3}
                maxLength={200}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Contoh: Mau pelebaran gang, bangunan lapuk, atau dipindah ke lahan sebelah..."
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#1e2733] p-2.5 text-xs text-white placeholder-white/40 focus:border-[#f2b705] focus:outline-none"
              />
              <span className="mt-0.5 block text-right text-[10px] text-white/45">
                {reason.length}/200
              </span>
            </label>

            {error && (
              <p className="rounded-xl border border-red-400/40 bg-red-950/50 px-2.5 py-1.5 text-[11px] text-red-200">
                {error}
              </p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setError(null);
                  setStep('ask');
                }}
                className="h-10 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white/80"
              >
                Kembali
              </button>
              <button
                type="submit"
                disabled={busy || reason.trim().length < 3}
                className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-500 text-xs font-bold text-white active:scale-[0.98] disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {busy ? 'Sek loading, woles...' : 'Kirim Ijin ke Pak Wali'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

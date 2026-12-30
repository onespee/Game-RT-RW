import { useState } from 'react';
import { ShieldAlert, Trash2, X } from 'lucide-react';
import { RoomListItem } from '../game/types';
import { getRoomDisplayName } from '../game/appearance';

interface DeleteLocationRequestModalProps {
  room: RoomListItem;
  isAdmin: boolean;
  defaultSubmittedBy: string;
  onRequestDelete: (input: {
    roomCode: string;
    roomName: string;
    reason: string;
    submittedBy: string;
  }) => Promise<string | null>;
  onDirectDelete: (roomCode: string) => Promise<string | null>;
  onClose: () => void;
}

export function DeleteLocationRequestModal({
  room,
  isAdmin,
  defaultSubmittedBy,
  onRequestDelete,
  onDirectDelete,
  onClose,
}: DeleteLocationRequestModalProps) {
  const [reason, setReason] = useState('');
  const [submittedBy, setSubmittedBy] = useState(defaultSubmittedBy);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const label = getRoomDisplayName(room.code, room.displayName);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (isAdmin) {
      setBusy(true);
      const err = await onDirectDelete(room.code);
      setBusy(false);
      if (err) {
        setError(err);
      } else {
        onClose();
      }
      return;
    }

    const cleanReason = reason.trim();
    if (cleanReason.length < 3) {
      setError('Tuliskan alasan penghapusan lokasi minimal 3 karakter.');
      return;
    }
    setBusy(true);
    const err = await onRequestDelete({
      roomCode: room.code,
      roomName: label,
      reason: cleanReason,
      submittedBy: submittedBy.trim() || 'Warga',
    });
    setBusy(false);
    if (err) {
      setError(err);
    } else {
      onClose();
    }
  };

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="thin-scroll max-h-[92dvh] w-full max-w-[360px] sm:max-w-[460px] overflow-y-auto rounded-3xl border border-white/15 bg-[#151b23] text-[#f4f6f8] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold leading-tight text-white">
              {isAdmin ? 'Hapus Lokasi (Pak Wali)' : 'Ajukan Hapus Lokasi'}
            </h2>
            <p className="truncate text-[11px] text-white/60">{label}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4 text-xs">
          <div className="rounded-xl border border-red-400/35 bg-[#2a181b] p-3 text-[11px] leading-relaxed text-red-100">
            <p className="flex items-center gap-1.5 font-bold text-red-200">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>
                {isAdmin
                  ? 'Hapus langsung tanpa perlu permintaan warga'
                  : 'Membutuhkan persetujuan Pak Wali (Walikota)'}
              </span>
            </p>
            <p className="mt-1 text-red-100/80">
              Lokasi <strong>{label}</strong> ({room.buildingCount} bangunan, {room.roadCount} gang)
              {isAdmin
                ? ' akan dihapus permanen beserta seluruh isinya.'
                : ' akan diajukan ke Pak Wali (Walikota) untuk ditinjau sebelum dihapus.'}
            </p>
          </div>

          {!isAdmin && (
            <>
              <label className="block">
                <span className="text-[11px] font-semibold text-white/85">Nama Pengusul</span>
                <input
                  type="text"
                  maxLength={32}
                  value={submittedBy}
                  onChange={(e) => setSubmittedBy(e.target.value)}
                  placeholder="Nama panggilanmu"
                  className="mt-1 h-9 w-full rounded-xl border border-white/15 bg-[#1e2733] px-3 text-xs text-white placeholder-white/40 focus:border-[#f2b705] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-semibold text-white/85">
                  Alasan penghapusan <span className="text-rose-400">*</span>
                </span>
                <textarea
                  rows={3}
                  maxLength={200}
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Contoh: Salah titik peta, duplikat, atau sudah tidak dipakai..."
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#1e2733] px-3 py-2 text-xs text-white placeholder-white/40 focus:border-[#f2b705] focus:outline-none"
                />
              </label>
            </>
          )}

          {error && (
            <p className="rounded-xl border border-rose-400/40 bg-rose-950/50 px-3 py-2 text-[11px] text-rose-200">
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-10 flex-1 rounded-xl border border-white/15 bg-white/5 text-xs font-semibold text-white/80"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 text-xs font-bold text-white disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>
                {busy
                  ? 'Sek loading, woles...'
                  : isAdmin
                    ? 'Hapus Sekarang'
                    : 'Kirim Pengajuan'}
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

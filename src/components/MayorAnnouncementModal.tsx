import { Megaphone, AlertTriangle, Info, Trash2, X } from 'lucide-react';
import { AnnouncementPriority, MayorAnnouncement } from '../game/types';

interface MayorAnnouncementModalProps {
  announcements: MayorAnnouncement[];
  highlightId?: string | null;
  isMayor?: boolean;
  onDelete?: (id: string) => Promise<string | null>;
  onDismiss: () => void;
}

const PRIORITY_META: Record<
  AnnouncementPriority,
  {
    label: string;
    border: string;
    bg: string;
    badge: string;
    icon: typeof Megaphone;
    accent: string;
  }
> = {
  info: {
    label: 'Informasi Kota',
    border: 'border-[#38bdf8]/50',
    bg: 'bg-[#0f2230]',
    badge: 'bg-[#38bdf8]/20 text-[#7dd3fc]',
    icon: Info,
    accent: 'text-[#7dd3fc]',
  },
  penting: {
    label: 'Pengumuman Penting',
    border: 'border-[#f2b705]/65',
    bg: 'bg-[#2a210f]',
    badge: 'bg-[#f2b705]/25 text-[#fde68a]',
    icon: Megaphone,
    accent: 'text-[#fcd34d]',
  },
  darurat: {
    label: 'Darurat / Mendesak',
    border: 'border-rose-400/75',
    bg: 'bg-[#2f1319]',
    badge: 'bg-rose-500/30 text-rose-200',
    icon: AlertTriangle,
    accent: 'text-rose-300',
  },
};

function formatDateTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function MayorAnnouncementModal({
  announcements,
  highlightId,
  isMayor = false,
  onDelete,
  onDismiss,
}: MayorAnnouncementModalProps) {
  const featured =
    (highlightId ? announcements.find((a) => a.id === highlightId) : undefined) ??
    announcements[0] ??
    null;

  if (!featured) return null;

  const meta = PRIORITY_META[featured.priority] ?? PRIORITY_META.info;
  const Icon = meta.icon;
  const others = announcements.filter((a) => a.id !== featured.id);

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        e.stopPropagation();
        onDismiss();
      }}
    >
      <div
        className={`flex max-h-[88%] w-full max-w-[380px] sm:max-w-[480px] flex-col overflow-hidden rounded-3xl border ${meta.border} bg-[#141a22] text-[#f4f6f8] shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`flex items-center justify-between border-b border-white/10 ${meta.bg} px-4 py-3.5`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${meta.badge}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className={`text-[10px] font-extrabold uppercase tracking-wider ${meta.accent}`}>
                Pengumuman dari Pak Wali
              </p>
              <p className="truncate text-[11px] text-white/75">{meta.label}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/25 text-white/85"
            aria-label="Tutup pengumuman"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="thin-scroll flex-1 space-y-3 overflow-y-auto p-4">
          <div className={`rounded-2xl border ${meta.border} ${meta.bg} p-3.5`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${meta.badge}`}>
                {meta.label}
              </span>
              <span className="text-[10px] text-white/55">{formatDateTime(featured.createdAt)}</span>
            </div>
            <h3 className="mt-2.5 font-display text-base font-bold leading-snug text-white">
              {featured.title}
            </h3>
            <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-white/90">
              {featured.body}
            </p>
            <p className="mt-3 text-[10px] font-semibold text-white/60">
              — {featured.createdBy || 'Pak Wali (Walikota)'}
            </p>
          </div>

          {others.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                Pengumuman Sebelumnya ({others.length})
              </p>
              {others.slice(0, 6).map((item) => {
                const m = PRIORITY_META[item.priority] ?? PRIORITY_META.info;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-white/10 bg-[#1a222d] p-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-bold ${m.badge}`}>
                          {m.label}
                        </span>
                        <p className="mt-1 font-bold text-white/95">{item.title}</p>
                      </div>
                      {isMayor && onDelete && (
                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-black/25 text-white/55 hover:text-rose-300"
                          title="Hapus pengumuman"
                          aria-label="Hapus pengumuman"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-white/75">
                      {item.body}
                    </p>
                    <p className="mt-1 text-[10px] text-white/45">{formatDateTime(item.createdAt)}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="border-t border-white/10 p-3">
          <button
            type="button"
            onClick={onDismiss}
            className="h-11 w-full rounded-xl bg-[#f2b705] text-sm font-extrabold text-[#12161c] active:scale-[0.99]"
          >
            Mengerti, Pak Wali
          </button>
        </div>
      </div>
    </div>
  );
}

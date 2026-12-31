import { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileDown,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  AdminStatus,
  AnnouncementPriority,
  BuildingProposal,
  MapDataset,
  MayorAnnouncement,
  RoomDeleteRequest,
  RoomListItem,
} from '../game/types';
import { getRoomDisplayName } from '../game/appearance';
import { CustomModelSpec } from '../game/dinoyoMap';
import { AdminCustomModelsPanel } from './AdminCustomModelsPanel';

interface AdminReviewModalProps {
  map: MapDataset;
  proposals: BuildingProposal[];
  rooms: RoomListItem[];
  roomDeleteRequests: RoomDeleteRequest[];
  announcements: MayorAnnouncement[];
  adminStatus: AdminStatus;
  adminToken?: string | null;
  customModels?: CustomModelSpec[];
  onCustomModelsChanged?: (models: CustomModelSpec[]) => void;
  loadingOsm: boolean;
  onClaimAdmin: (password: string) => Promise<string | null>;
  onLoginAdmin: (password: string) => Promise<string | null>;
  onLogoutAdmin: () => void;
  onReviewProposal: (
    proposalId: string,
    action: 'approve' | 'reject',
    adminNote?: string
  ) => Promise<string | null>;
  onReviewRoomDeleteRequest: (
    requestId: string,
    action: 'approve' | 'reject',
    adminNote?: string
  ) => Promise<string | null>;
  onDirectDeleteRoom: (roomCode: string) => Promise<string | null>;
  onCreateAnnouncement: (input: {
    title: string;
    body: string;
    priority: AnnouncementPriority;
  }) => Promise<string | null>;
  onDeleteAnnouncement: (id: string) => Promise<string | null>;
  onRefreshOsm: (lat: number, lon: number) => void;
  onClose: () => void;
}

const KIND_LABEL: Record<string, string> = {
  house: 'Rumah Warga',
  poskamling: 'Pos Kamling',
  warung: 'Warung / Toko',
  warung_madura: 'Warung Madura 24 Jam',
  musala: 'Musala',
  balai_rt: 'Balai RT',
  rumah_pemain: 'Rumah Anda',
  ruko: 'Ruko / Fasum',
  resto: 'Resto / Rumah Makan',
  cafe: 'Cafe / Coffee Shop',
  depot: 'Depot Makan / Warteg',
  toko_komputer: 'Toko Komputer & Servis',
  distro: 'Distro / Clothing',
  apotek: 'Apotek & Klinik',
  laundry: 'Laundry Kiloan',
  barbershop: 'Barbershop / Pangkas',
  bakery: 'Bakery / Toko Roti',
  bengkel: 'Bengkel Motor',
  fotokopi: 'Fotokopi & Print',
  alfamart: 'Alfamart',
  superindo: 'Superindo',
  ramayana: 'Ramayana',
  mall: 'Mall Modern',
  toko_bangunan: 'Toko Bangunan',
  pegadaian: 'Pegadaian',
  warung_bahari: 'Warung Bahari',
  warung_padang: 'Warung Masakan Padang',
  warung_tenda: 'Warung Tenda (Non Permanen)',
  gerobak_jualan: 'Gerobak Jualan',
  unisma: 'Kampus UNISMA',
  gapura: 'Gapura Gang',
  minimarket: 'Indomaret / Minimarket',
  billboard: 'Billboard Jalan',
  jembatan: 'Jembatan Sungai',
  jembatan_penyeberangan: 'Jembatan Penyeberangan (JPO)',
  keramba_ikan: 'Ternak Ikan (Keramba)',
  tanaman_sayur: 'Tanaman Sayur',
  tanaman_hias: 'Tanaman Hias',
  pju: 'Lampu Jalan (PJU)',
  aset_3d: 'Katalog Aset 3D',
};

function formatTimeShort(ts: number): string {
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

export function AdminReviewModal({
  map,
  proposals,
  rooms,
  roomDeleteRequests,
  announcements,
  adminStatus,
  adminToken = null,
  customModels = [],
  onCustomModelsChanged,
  loadingOsm,
  onClaimAdmin,
  onLoginAdmin,
  onLogoutAdmin,
  onReviewProposal,
  onReviewRoomDeleteRequest,
  onDirectDeleteRoom,
  onCreateAnnouncement,
  onDeleteAnnouncement,
  onRefreshOsm,
  onClose,
}: AdminReviewModalProps) {
  const [tab, setTab] = useState<'pengumuman' | 'usulan' | 'lokasi' | 'admin'>('pengumuman');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);
  const [roomDeleteNote, setRoomDeleteNote] = useState<Record<string, string>>({});

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPriority, setAnnPriority] = useState<AnnouncementPriority>('info');
  const [annBusy, setAnnBusy] = useState(false);
  const [annError, setAnnError] = useState<string | null>(null);
  const [annSuccess, setAnnSuccess] = useState<string | null>(null);
  const [confirmDelAnnId, setConfirmDelAnnId] = useState<string | null>(null);

  const [latInput, setLatInput] = useState(String(map.center.lat));
  const [lonInput, setLonInput] = useState(String(map.center.lon));
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportNotice, setExportNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const handleExportDialoguesDocx = async () => {
    setExportingDocx(true);
    setExportNotice(null);
    try {
      const { downloadAllDialoguesDocx } = await import('../game/dialogueDocxExport');
      const res = await downloadAllDialoguesDocx();
      setExportNotice({
        ok: true,
        text: `Berhasil mengunduh ${res.filename} (${res.npcCount} tokoh, ${res.arcCount} topik, ${res.nodeCount} node).`,
      });
    } catch {
      setExportNotice({
        ok: false,
        text: 'Gagal membuat file .docx. Coba lagi.',
      });
    } finally {
      setExportingDocx(false);
    }
  };

  const pendingCount = proposals.filter((p) => p.status === 'pending').length;
  const pendingRoomDeletes = roomDeleteRequests.filter((r) => r.status === 'pending').length;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (adminStatus.source === 'unclaimed') {
      if (password.length < 6) {
        setAuthError('Password Pak Wali minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Konfirmasi password tidak cocok.');
        return;
      }
      setAuthBusy(true);
      const err = await onClaimAdmin(password);
      setAuthBusy(false);
      if (err) {
        setAuthError(err);
      } else {
        setPassword('');
        setConfirmPassword('');
        setTab('pengumuman');
      }
      return;
    }

    if (!password) {
      setAuthError('Masukkan password Pak Wali.');
      return;
    }
    setAuthBusy(true);
    const err = await onLoginAdmin(password);
    setAuthBusy(false);
    if (err) {
      setAuthError(err);
    } else {
      setPassword('');
      setTab('pengumuman');
    }
  };

  const handleReview = async (id: string, action: 'approve' | 'reject') => {
    setReviewError(null);
    setBusyId(id);
    const err = await onReviewProposal(id, action, reviewNotes[id]?.trim() || undefined);
    setBusyId(null);
    if (err) {
      setReviewError(err);
    }
  };

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-black/70 p-3"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="flex max-h-[92%] w-full max-w-[390px] sm:max-w-xl md:max-w-2xl lg:max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#151b23] text-[#f4f6f8] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div>
            <h2 className="font-display text-base font-bold leading-tight">
              Panel Pak Wali (Walikota)
            </h2>
            <p className="text-[11px] text-white/60">
              {announcements.length} pengumuman · {pendingCount + pendingRoomDeletes} menunggu tinjauan
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white"
            aria-label="Tutup Panel Pak Wali"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-4 border-b border-white/10 bg-[#12161c]/70 p-1.5 gap-1">
          <button
            type="button"
            onClick={() => setTab('pengumuman')}
            className={`flex h-9 items-center justify-center gap-1 rounded-xl text-[10px] font-bold transition-colors ${
              tab === 'pengumuman'
                ? 'bg-[#38bdf8] text-[#0c1a24]'
                : 'text-white/75 hover:bg-white/5'
            }`}
          >
            <Megaphone className="h-3.5 w-3.5" />
            <span>Siaran</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('usulan')}
            className={`flex h-9 items-center justify-center gap-1 rounded-xl text-[10px] font-bold transition-colors ${
              tab === 'usulan'
                ? 'bg-[#f2b705] text-[#12161c]'
                : 'text-white/75 hover:bg-white/5'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>{adminStatus.authenticated ? `Usul (${pendingCount})` : `Usul Saya (${pendingCount})`}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('lokasi')}
            className={`flex h-9 items-center justify-center gap-1 rounded-xl text-[10px] font-bold transition-colors ${
              tab === 'lokasi'
                ? 'bg-red-500 text-white'
                : 'text-white/75 hover:bg-white/5'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>Lokasi ({pendingRoomDeletes > 0 ? pendingRoomDeletes : rooms.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('admin')}
            className={`flex h-9 items-center justify-center gap-1 rounded-xl text-[10px] font-bold transition-colors ${
              tab === 'admin'
                ? 'bg-[#25a366] text-white'
                : 'text-white/75 hover:bg-white/5'
            }`}
          >
            {adminStatus.authenticated ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
            <span>{adminStatus.authenticated ? 'Aktif' : 'Masuk'}</span>
          </button>
        </div>

        {tab === 'pengumuman' ? (
          <div className="thin-scroll flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
            {adminStatus.authenticated ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setAnnError(null);
                  setAnnSuccess(null);
                  const t = annTitle.trim();
                  const b = annBody.trim();
                  if (t.length < 2) {
                    setAnnError('Judul pengumuman minimal 2 karakter.');
                    return;
                  }
                  if (b.length < 3) {
                    setAnnError('Isi pengumuman minimal 3 karakter.');
                    return;
                  }
                  setAnnBusy(true);
                  const err = await onCreateAnnouncement({
                    title: t,
                    body: b,
                    priority: annPriority,
                  });
                  setAnnBusy(false);
                  if (err) {
                    setAnnError(err);
                  } else {
                    setAnnTitle('');
                    setAnnBody('');
                    setAnnPriority('info');
                    setAnnSuccess('Pengumuman berhasil disiarkan ke seluruh warga!');
                  }
                }}
                className="space-y-2.5 rounded-2xl border border-[#38bdf8]/40 bg-[#10202b] p-3"
              >
                <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#7dd3fc]">
                  <Megaphone className="h-3.5 w-3.5" />
                  Kirim Pengumuman ke Seluruh Warga
                </p>

                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'info', label: 'Info', active: 'bg-[#38bdf8] text-[#0c1a24]' },
                      { id: 'penting', label: 'Penting', active: 'bg-[#f2b705] text-[#12161c]' },
                      { id: 'darurat', label: 'Darurat', active: 'bg-rose-500 text-white' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAnnPriority(opt.id)}
                      className={`h-8 rounded-lg text-[11px] font-bold transition-colors ${
                        annPriority === opt.id
                          ? opt.active
                          : 'border border-white/15 bg-black/25 text-white/75'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  maxLength={80}
                  value={annTitle}
                  onChange={(e) => {
                    setAnnTitle(e.target.value);
                    if (annError) setAnnError(null);
                  }}
                  placeholder="Judul pengumuman (contoh: Kerja Bakti Minggu)"
                  className="h-9 w-full rounded-xl border border-white/15 bg-[#12161c] px-3 text-xs text-white placeholder-white/40 focus:border-[#38bdf8] focus:outline-none"
                />

                <textarea
                  rows={3}
                  maxLength={400}
                  value={annBody}
                  onChange={(e) => {
                    setAnnBody(e.target.value);
                    if (annError) setAnnError(null);
                  }}
                  placeholder="Tulis pesan Pak Wali untuk seluruh warga..."
                  className="w-full rounded-xl border border-white/15 bg-[#12161c] px-3 py-2 text-xs text-white placeholder-white/40 focus:border-[#38bdf8] focus:outline-none"
                />

                {annError && (
                  <p className="rounded-lg border border-rose-400/40 bg-rose-950/60 px-2.5 py-1.5 text-[11px] text-rose-200">
                    {annError}
                  </p>
                )}
                {annSuccess && (
                  <p className="rounded-lg border border-[#25a366]/45 bg-[#13291f] px-2.5 py-1.5 text-[11px] text-[#bbf7d0]">
                    {annSuccess}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={annBusy}
                  className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#38bdf8] text-xs font-extrabold text-[#0c1a24] disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  {annBusy ? 'Menyiarkan...' : 'Siarkan ke Semua Warga'}
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setTab('admin')}
                className="w-full rounded-xl border border-[#38bdf8]/45 bg-[#10202b] px-3 py-2.5 text-left text-[11px] text-[#bae6fd]"
              >
                Anda <span className="font-bold">Pak Wali (Walikota)</span>? Ketuk tab{' '}
                <span className="font-bold">Masuk</span> untuk menyiarkan pengumuman ke seluruh
                warga.
              </button>
            )}

            <div>
              <p className="mb-1.5 text-[11px] font-bold text-white/85">
                Riwayat Pengumuman Pak Wali ({announcements.length})
              </p>
              {announcements.length === 0 ? (
                <p className="rounded-xl border border-white/10 bg-[#1c2430] px-3 py-4 text-center text-[11px] text-white/55">
                  Belum ada pengumuman dari Pak Wali.
                </p>
              ) : (
                <div className="space-y-2">
                  {announcements.map((item) => {
                    const isConfirming = confirmDelAnnId === item.id;
                    const badgeCls =
                      item.priority === 'darurat'
                        ? 'bg-rose-500/25 text-rose-200'
                        : item.priority === 'penting'
                          ? 'bg-[#f2b705]/25 text-[#fde68a]'
                          : 'bg-[#38bdf8]/20 text-[#7dd3fc]';
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-white/12 bg-[#1c2430] p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${badgeCls}`}>
                              {item.priority}
                            </span>
                            <p className="mt-1 text-xs font-bold text-white">{item.title}</p>
                          </div>
                          {adminStatus.authenticated && !isConfirming && (
                            <button
                              type="button"
                              onClick={() => setConfirmDelAnnId(item.id)}
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-black/25 text-white/55 hover:text-rose-300"
                              aria-label="Hapus pengumuman"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-white/80">
                          {item.body}
                        </p>
                        <p className="mt-1 text-[10px] text-white/50">
                          {item.createdBy} · {formatTimeShort(item.createdAt)}
                        </p>
                        {adminStatus.authenticated && isConfirming && (
                          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-red-950/60 px-2.5 py-1.5">
                            <span className="text-[10px] text-red-100">Hapus pengumuman ini?</span>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDelAnnId(null)}
                                className="h-6 rounded-md border border-white/20 bg-white/10 px-2 text-[10px] text-white"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteAnnouncement(item.id);
                                  setConfirmDelAnnId(null);
                                }}
                                className="h-6 rounded-md bg-red-600 px-2 text-[10px] font-bold text-white"
                              >
                                Hapus
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : tab === 'lokasi' ? (
          <div className="thin-scroll flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
            {!adminStatus.authenticated && (
              <button
                type="button"
                onClick={() => setTab('admin')}
                className="w-full rounded-xl border border-[#25a366]/45 bg-[#13291f] px-3 py-2 text-left text-[11px] text-[#bbf7d0]"
              >
                Masuk tab <span className="font-bold">Pak Wali</span> untuk menyetujui pengajuan hapus
                atau menghapus lokasi secara langsung.
              </button>
            )}

            {reviewError && (
              <p className="rounded-xl border border-red-400/40 bg-red-950/50 px-3 py-2 text-[11px] text-red-200">
                {reviewError}
              </p>
            )}

            <div>
              <p className="mb-1.5 text-[11px] font-bold text-[#fcd34d]">
                Pengajuan Hapus Lokasi ({pendingRoomDeletes} menunggu)
              </p>
              {roomDeleteRequests.length === 0 ? (
                <p className="rounded-xl border border-white/10 bg-[#1c2430] px-3 py-3 text-[11px] text-white/55">
                  Belum ada pengajuan hapus lokasi dari warga.
                </p>
              ) : (
                <div className="space-y-2">
                  {roomDeleteRequests.map((req) => {
                    const isPending = req.status === 'pending';
                    const isApproved = req.status === 'approved';
                    return (
                      <div
                        key={req.id}
                        className={`rounded-2xl border p-3 ${
                          isPending
                            ? 'border-red-400/50 bg-[#2a181b]'
                            : isApproved
                              ? 'border-[#25a366]/35 bg-[#14231d]'
                              : 'border-white/15 bg-[#1c2430]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-white">{req.roomName}</p>
                            <p className="text-[10px] text-white/60">
                              Pengusul: {req.submittedBy} · {formatTimeShort(req.createdAt)}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                              isPending
                                ? 'bg-red-500/25 text-red-200'
                                : isApproved
                                  ? 'bg-[#25a366]/25 text-[#86efac]'
                                  : 'bg-white/10 text-white/70'
                            }`}
                          >
                            {isPending ? 'Menunggu' : isApproved ? 'Dihapus' : 'Ditolak'}
                          </span>
                        </div>
                        <p className="mt-1.5 rounded-lg bg-black/25 px-2 py-1 text-[11px] text-white/85">
                          Alasan: “{req.reason}”
                        </p>
                        {req.adminNote && !isPending && (
                          <p className="mt-1 text-[10px] italic text-white/65">
                            Catatan Pak Wali: {req.adminNote}
                          </p>
                        )}
                        {isPending && adminStatus.authenticated && (
                          <div className="mt-2 space-y-2 border-t border-white/10 pt-2">
                            <input
                              type="text"
                              maxLength={140}
                              value={roomDeleteNote[req.id] ?? ''}
                              onChange={(e) =>
                                setRoomDeleteNote((prev) => ({ ...prev, [req.id]: e.target.value }))
                              }
                              placeholder="Catatan Pak Wali (opsional)"
                              className="h-8 w-full rounded-lg border border-white/15 bg-[#12161c] px-2.5 text-[11px] text-white placeholder-white/40"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={busyId === req.id}
                                onClick={async () => {
                                  setReviewError(null);
                                  setBusyId(req.id);
                                  const err = await onReviewRoomDeleteRequest(
                                    req.id,
                                    'reject',
                                    roomDeleteNote[req.id]?.trim() || undefined
                                  );
                                  setBusyId(null);
                                  if (err) setReviewError(err);
                                }}
                                className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-white/20 bg-white/5 text-[11px] font-bold text-white/85"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Tolak
                              </button>
                              <button
                                type="button"
                                disabled={busyId === req.id}
                                onClick={async () => {
                                  setReviewError(null);
                                  setBusyId(req.id);
                                  const err = await onReviewRoomDeleteRequest(
                                    req.id,
                                    'approve',
                                    roomDeleteNote[req.id]?.trim() || undefined
                                  );
                                  setBusyId(null);
                                  if (err) setReviewError(err);
                                }}
                                className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-red-600 text-[11px] font-bold text-white"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Setujui &amp; Hapus
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-bold text-white/85">
                Semua Lokasi Tersimpan ({rooms.length})
              </p>
              {rooms.length === 0 ? (
                <p className="rounded-xl border border-white/10 bg-[#1c2430] px-3 py-3 text-[11px] text-white/55">
                  Belum ada lokasi kampung yang dibuat.
                </p>
              ) : (
                <div className="space-y-2">
                  {rooms.map((rm) => {
                    const isConfirming = confirmDeleteCode === rm.code;
                    return (
                      <div
                        key={rm.code}
                        className="rounded-2xl border border-white/12 bg-[#1c2430] p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-white">
                              {getRoomDisplayName(rm.code, rm.displayName)}
                            </p>
                            <p className="truncate text-[10px] text-white/55">
                              {rm.buildingCount} bangunan · {rm.roadCount} gang
                              {rm.createdBy ? ` · oleh ${rm.createdBy}` : ''}
                            </p>
                          </div>
                          {adminStatus.authenticated && !isConfirming && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCode(rm.code)}
                              className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-red-400/45 bg-red-500/20 px-2.5 text-[10px] font-bold text-red-200"
                            >
                              <Trash2 className="h-3 w-3" />
                              Hapus
                            </button>
                          )}
                        </div>
                        {adminStatus.authenticated && isConfirming && (
                          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-red-950/60 px-2.5 py-2">
                            <span className="text-[10px] font-semibold text-red-100">
                              Hapus permanen lokasi ini?
                            </span>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCode(null)}
                                className="h-7 rounded-lg border border-white/20 bg-white/10 px-2 text-[10px] font-semibold text-white"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                disabled={busyId === rm.code}
                                onClick={async () => {
                                  setReviewError(null);
                                  setBusyId(rm.code);
                                  const err = await onDirectDeleteRoom(rm.code);
                                  setBusyId(null);
                                  setConfirmDeleteCode(null);
                                  if (err) setReviewError(err);
                                }}
                                className="h-7 rounded-lg bg-red-600 px-2.5 text-[10px] font-bold text-white"
                              >
                                Ya, Hapus
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : tab === 'usulan' ? (
          <div className="thin-scroll flex-1 space-y-2.5 overflow-y-auto p-3.5">
            {!adminStatus.authenticated && pendingCount > 0 && (
              <button
                type="button"
                onClick={() => setTab('admin')}
                className="w-full rounded-xl border border-[#25a366]/45 bg-[#13291f] px-3 py-2 text-left text-[11px] text-[#bbf7d0]"
              >
                Anda Pak Wali (Walikota)? Ketuk tab <span className="font-bold">Masuk</span> untuk
                menyetujui atau menolak {pendingCount} usulan ini.
              </button>
            )}

            {reviewError && (
              <p className="rounded-xl border border-red-400/40 bg-red-950/50 px-3 py-2 text-[11px] text-red-200">
                {reviewError}
              </p>
            )}

            {proposals.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#1c2430] px-4 py-8 text-center">
                <p className="text-sm font-semibold text-white/85">
                  {adminStatus.authenticated ? 'Belum ada usulan' : 'Belum ada usulan Anda'}
                </p>
                <p className="mt-1 text-xs text-white/55">
                  {adminStatus.authenticated
                    ? 'Warga dapat mengetuk bangunan di Peta Kampung atau mode Usul di layar 3D untuk mengirim usulan perubahan.'
                    : 'Hanya usulan pribadi Anda yang tampil di sini. Ketuk bangunan di Peta Kampung atau mode Usul/Hancurkan di layar 3D untuk mengajukan.'}
                </p>
              </div>
            ) : (
              proposals.map((p) => {
                const isPending = p.status === 'pending';
                const isApproved = p.status === 'approved';
                const isDemolish = p.actionType === 'demolish';
                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl border p-3 text-xs ${
                      isPending
                        ? isDemolish
                          ? 'border-red-400/55 bg-[#2a181b]'
                          : 'border-[#f2b705]/40 bg-[#1e2631]'
                        : isApproved
                          ? 'border-[#25a366]/35 bg-[#14231d]'
                          : 'border-red-400/25 bg-[#251a1d]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {isDemolish && (
                          <span className="mb-1 inline-block rounded bg-red-500/25 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-red-200">
                            Ijin Hancurkan Bangunan
                          </span>
                        )}
                        <p className="truncate text-sm font-bold text-white">
                          {isDemolish
                            ? p.currentLabel || p.proposedLabel || KIND_LABEL[p.currentKind ?? 'house'] || 'Bangunan'
                            : p.proposedLabel || KIND_LABEL[p.proposedKind] || p.proposedKind}
                        </p>
                        <p className="text-[11px] text-white/70">
                          {isDemolish ? (
                            <>
                              Jenis: {KIND_LABEL[p.currentKind ?? 'house'] ?? 'Rumah Warga'}
                              {p.roomCode ? ` · Ruang ${p.roomCode}` : ''}
                            </>
                          ) : (
                            <>
                              {KIND_LABEL[p.currentKind ?? 'house'] ?? 'Rumah Warga'} →{' '}
                              <span className="font-semibold text-[#fcd34d]">
                                {KIND_LABEL[p.proposedKind] ?? p.proposedKind}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                          isPending
                            ? 'bg-[#f2b705]/20 text-[#fcd34d]'
                            : isApproved
                              ? 'bg-[#25a366]/25 text-[#86efac]'
                              : 'bg-red-500/20 text-red-200'
                        }`}
                      >
                        {isPending ? (
                          <Clock className="h-3 w-3" />
                        ) : isApproved ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {isPending
                          ? 'Menunggu'
                          : isApproved
                            ? isDemolish
                              ? 'Dihancurkan'
                              : 'Disetujui'
                            : 'Ditolak'}
                      </span>
                    </div>

                    <p className="mt-1.5 text-[10px] text-white/55">
                      Pengusul: <span className="text-white/80">{p.submittedBy}</span> ·{' '}
                      <span className="font-mono">{p.buildingId}</span>
                      {p.createdAt ? ` · ${formatTimeShort(p.createdAt)}` : ''}
                    </p>

                    {p.reason && (
                      <p className="mt-1 rounded-lg bg-black/25 px-2 py-1 text-[11px] text-white/80">
                        {isDemolish ? 'Alasan: ' : ''}“{p.reason}”
                      </p>
                    )}

                    {p.adminNote && !isPending && (
                      <p className="mt-1 text-[11px] text-white/70">
                        Catatan Pak Wali: <span className="italic">{p.adminNote}</span>
                      </p>
                    )}

                    {isPending && adminStatus.authenticated && (
                      <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2">
                        <input
                          type="text"
                          maxLength={140}
                          value={reviewNotes[p.id] ?? ''}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          placeholder="Catatan Pak Wali (opsional)"
                          className="h-8 w-full rounded-lg border border-white/15 bg-[#12161c] px-2.5 text-[11px] text-white placeholder-white/40 focus:border-[#f2b705] focus:outline-none"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => handleReview(p.id, 'reject')}
                            className="flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-white/20 bg-white/5 text-xs font-bold text-white/85 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Tolak
                          </button>
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => handleReview(p.id, 'approve')}
                            className={`flex h-9 flex-1 items-center justify-center gap-1 rounded-xl text-xs font-bold text-white disabled:opacity-50 ${
                              isDemolish ? 'bg-red-600' : 'bg-[#25a366]'
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {isDemolish ? 'Setujui & Hancurkan' : 'Setujui'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="thin-scroll flex-1 space-y-3 overflow-y-auto p-4 text-xs">
            {adminStatus.authenticated ? (
              <>
                <div className="rounded-2xl border border-[#25a366]/45 bg-[#13291f] p-3">
                  <p className="font-bold text-[#86efac]">Sesi Pak Wali (Walikota) Aktif</p>
                  <p className="mt-1 text-[11px] text-white/75">
                    Anda dapat menyiarkan pengumuman ke seluruh warga di tab Siaran, meninjau usulan
                    bangunan, dan mengelola/menghapus lokasi.
                  </p>
                  <button
                    type="button"
                    onClick={onLogoutAdmin}
                    className="mt-3 flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-black/30 px-3 text-xs font-semibold text-white/90"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Keluar dari Pak Wali
                  </button>
                </div>

                <div className="rounded-2xl border border-white/12 bg-[#1d2632] p-3 space-y-2">
                  <p className="text-[11px] font-semibold text-[#fcd34d]">
                    Segarkan Koordinat Asli OSM Wilayah Ini
                  </p>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={latInput}
                      onChange={(e) => setLatInput(e.target.value)}
                      className="h-9 flex-1 rounded-lg border border-white/15 bg-[#151b23] px-2 font-mono text-[11px] text-white"
                      aria-label="Latitude"
                    />
                    <input
                      type="text"
                      value={lonInput}
                      onChange={(e) => setLonInput(e.target.value)}
                      className="h-9 flex-1 rounded-lg border border-white/15 bg-[#151b23] px-2 font-mono text-[11px] text-white"
                      aria-label="Longitude"
                    />
                    <button
                      type="button"
                      disabled={loadingOsm}
                      onClick={() => {
                        const lat = Number.parseFloat(latInput);
                        const lon = Number.parseFloat(lonInput);
                        if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
                          onRefreshOsm(lat, lon);
                        }
                      }}
                      className="flex h-9 items-center gap-1 rounded-lg bg-[#25a366] px-2.5 text-[11px] font-bold text-white whitespace-nowrap disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingOsm ? 'animate-spin' : ''}`} />
                      OSM
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#38bdf8]/35 bg-[#0f2230]/75 p-3 space-y-2">
                  <div>
                    <p className="text-[11px] font-bold text-[#7dd3fc]">
                      Ekspor Naskah Obrolan Warga (.docx)
                    </p>
                    <p className="mt-0.5 text-[10.5px] leading-relaxed text-white/70">
                      Unduh seluruh dialog NPC, alur obrolan Malangan, pilihan jawaban, dan pesan grup WA dalam format Word (.docx) untuk diedit atau disesuaikan.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={exportingDocx}
                    onClick={handleExportDialoguesDocx}
                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#38bdf8] px-3 text-xs font-extrabold text-[#0f172a] hover:bg-[#7dd3fc] active:scale-[0.99] disabled:opacity-60"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    {exportingDocx ? 'Sek loading, woles...' : 'Unduh Obrolan (.docx)'}
                  </button>
                  {exportNotice && (
                    <p
                      className={`rounded-lg px-2.5 py-1.5 text-[10.5px] ${
                        exportNotice.ok
                          ? 'border border-[#25a366]/40 bg-[#13291f] text-[#86efac]'
                          : 'border border-red-400/40 bg-red-950/50 text-red-200'
                      }`}
                    >
                      {exportNotice.text}
                    </p>
                  )}
                </div>
                {adminToken && onCustomModelsChanged && (
                  <AdminCustomModelsPanel
                    adminToken={adminToken}
                    customModels={customModels}
                    onModelsChanged={onCustomModelsChanged}
                  />
                )}
                <div className="rounded-2xl border border-red-400/35 bg-[#2a1215]/75 p-3">
                  <p className="text-[11px] font-bold text-red-200">
                    Hak Hancurkan Penuh (Pak Wali)
                  </p>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-white/75">
                    Sebagai Pak Wali (Admin), kamu bisa langsung menghancurkan semua bangunan warga, fasum bawaan, pohon, lampu PJU, bangku, atau jalan lewat menu <span className="font-bold text-white">Hancurkan</span> di layar 3D, <span className="font-bold text-white">Edit</span> label, atau <span className="font-bold text-white">Peta</span> tanpa menunggu persetujuan.
                  </p>
                </div>
              </>
            ) : (
              <form onSubmit={handleAuthSubmit} className="space-y-3">
                <div className="rounded-2xl border border-white/12 bg-[#1d2632] p-3">
                  <p className="font-bold text-white">
                    {adminStatus.source === 'unclaimed'
                      ? 'Pengaturan Pertama: Klaim Password Pak Wali'
                      : 'Masuk sebagai Pak Wali (Walikota)'}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-white/65">
                    {adminStatus.source === 'unclaimed'
                      ? 'Password Pak Wali belum diatur. Buat password minimal 6 karakter sekarang untuk mulai menyiarkan pengumuman dan mengelola kota.'
                      : 'Masukkan password Pak Wali (Walikota) untuk mengirim pengumuman, meninjau usulan, dan mengelola lokasi.'}
                  </p>
                </div>

                <label className="block">
                  <span className="text-[11px] font-semibold text-white/80">Password Pak Wali</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="mt-1 h-11 w-full rounded-xl border border-white/15 bg-[#1e2733] px-3 text-sm text-white placeholder-white/40 focus:border-[#25a366] focus:outline-none"
                  />
                </label>

                {adminStatus.source === 'unclaimed' && (
                  <label className="block">
                    <span className="text-[11px] font-semibold text-white/80">
                      Ulangi Password Pak Wali
                    </span>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ketik ulang password"
                      className="mt-1 h-11 w-full rounded-xl border border-white/15 bg-[#1e2733] px-3 text-sm text-white placeholder-white/40 focus:border-[#25a366] focus:outline-none"
                    />
                  </label>
                )}

                {authError && (
                  <p className="rounded-xl border border-red-400/40 bg-red-950/50 px-3 py-2 text-[11px] text-red-200">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="h-11 w-full rounded-xl bg-[#25a366] text-sm font-bold text-white disabled:opacity-60"
                >
                  {authBusy
                    ? 'Sek loading, woles...'
                    : adminStatus.source === 'unclaimed'
                      ? 'Simpan & Masuk Pak Wali'
                      : 'Masuk Pak Wali'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

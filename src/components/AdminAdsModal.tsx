import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Pencil,
  Upload,
  MapPin,
  Copy,
  Check,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Move,
  MessageCircle,
} from 'lucide-react';
import type { AdMediaType, AdPlacementKind, AdSlot, AdStyleMode } from '../game/types';
import {
  AD_KIND_META,
  AD_STYLE_META,
  AdSlotInput,
  DEFAULT_PROMO_DESCRIPTION,
  DEFAULT_PROMO_TITLE,
  PROMO_WHATSAPP_URL,
  createAdSlot,
  deleteAdSlot,
  fetchAdSlots,
  updateAdSlot,
  uploadAdVideo,
} from '../game/ads';
import { drawPromoBannerCanvas } from '../game/adPromoCanvas';
import { uploadBillboardImage } from '../game/dinoyoMap';

function PromoBannerPreview({ className, aspect }: { className?: string; aspect?: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ratio = aspect && Number.isFinite(aspect) ? Math.max(0.45, Math.min(3.5, aspect)) : 2.0;
    const w = ratio >= 1 ? 520 : Math.round(420 * ratio);
    const h = ratio >= 1 ? Math.round(520 / ratio) : 420;
    c.width = Math.max(180, w);
    c.height = Math.max(140, h);
    const ctx = c.getContext('2d');
    if (ctx) drawPromoBannerCanvas(ctx, c.width, c.height);
  }, [aspect]);
  return <canvas ref={ref} className={className} />;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}

function isSafeHttpsDisplay(url?: string): boolean {
  if (!url) return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

interface AdminAdsModalProps {
  open: boolean;
  onClose: () => void;
  adminToken: string;
  roomCode: string;
  ads: AdSlot[];
  onAdsChange: (next: AdSlot[]) => void;
  onGetPlayerPose: () => { x: number; z: number; yaw: number } | null;
  initialEditSlot?: AdSlot | null;
  initialEditIsDraft?: boolean;
  onStart3dPlace?: (slot: AdSlot, isDraft: boolean) => void;
}

export function AdminAdsModal({
  open,
  onClose,
  adminToken,
  roomCode,
  ads,
  onAdsChange,
  onGetPlayerPose,
  initialEditSlot,
  initialEditIsDraft = false,
  onStart3dPlace,
}: AdminAdsModalProps) {
  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [kind, setKind] = useState<AdPlacementKind>('billboard');
  const [style, setStyle] = useState<AdStyleMode>('billboard');
  const [mediaType, setMediaType] = useState<AdMediaType>('image');
  const [mediaUrl, setMediaUrl] = useState('');
  const [slideUrls, setSlideUrls] = useState<string[]>([]);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [posX, setPosX] = useState(0);
  const [posZ, setPosZ] = useState(0);
  const [posY, setPosY] = useState(4.8);
  const [rotDeg, setRotDeg] = useState(0);
  const [width, setWidth] = useState(6.4);
  const [height, setHeight] = useState(3.2);
  const [opacity, setOpacity] = useState(0.96);
  const [roomOnly, setRoomOnly] = useState(false);
  const [expiresDate, setExpiresDate] = useState('');
  const [enabled, setEnabled] = useState(true);

  const loadSlotIntoForm = (slot: AdSlot, asDraft = false) => {
    setEditingId(asDraft ? null : slot.id);
    setTitle(slot.title);
    setDescription(slot.description ?? '');
    setLinkUrl(slot.linkUrl ?? '');
    setKind(slot.kind);
    setStyle(slot.style);
    setMediaType(slot.mediaType);
    setMediaUrl(slot.mediaUrl);
    setSlideUrls(slot.slideUrls ?? []);
    setVideoUrlInput(slot.mediaType === 'video' ? slot.mediaUrl : '');
    setPosX(slot.x);
    setPosZ(slot.z);
    setPosY(slot.y ?? AD_KIND_META[slot.kind].defaultY);
    setRotDeg(Math.round((slot.rotY * 180) / Math.PI));
    setWidth(slot.width);
    setHeight(slot.height);
    setOpacity(slot.opacity);
    setRoomOnly(Boolean(slot.roomCode));
    setExpiresDate(
      slot.expiresAt ? new Date(slot.expiresAt).toISOString().slice(0, 10) : ''
    );
    setEnabled(slot.enabled);
    setError(null);
    setNotice(null);
    setMode('form');
  };

  const resetFormToNew = (presetPromo = false) => {
    const pose = onGetPlayerPose();
    setEditingId(null);
    setTitle(presetPromo ? DEFAULT_PROMO_TITLE : '');
    setDescription(presetPromo ? DEFAULT_PROMO_DESCRIPTION : '');
    setLinkUrl('');
    setKind('billboard');
    setStyle('billboard');
    setMediaType(presetPromo ? 'promo' : 'image');
    setMediaUrl('');
    setSlideUrls([]);
    setVideoUrlInput('');
    setPosX(pose ? pose.x : 0);
    setPosZ(pose ? Number((pose.z - 6).toFixed(1)) : 0);
    setPosY(AD_KIND_META.billboard.defaultY);
    setRotDeg(pose ? Math.round(((pose.yaw + Math.PI) * 180) / Math.PI) % 360 : 0);
    setWidth(AD_KIND_META.billboard.defaultW);
    setHeight(AD_KIND_META.billboard.defaultH);
    setOpacity(0.96);
    setRoomOnly(false);
    setExpiresDate('');
    setEnabled(true);
    setError(null);
    setNotice(
      presetPromo
        ? 'Kampanye promo kosong siap dipasang! Pilih jenis spot (billboard, videotron, tembok, spanduk, dll) lalu atur posisi di 3D.'
        : null
    );
    setMode('form');
  };

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNotice(null);
    void fetchAdSlots(undefined, adminToken, true).then((list) => {
      onAdsChange(list);
    });
    if (initialEditSlot) {
      loadSlotIntoForm(initialEditSlot, initialEditIsDraft);
      if (initialEditIsDraft) {
        setNotice('Posisi & ukuran 3D berhasil diterapkan — lengkapi judul/gambar lalu simpan.');
      }
    } else {
      setMode('list');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, adminToken, initialEditSlot, initialEditIsDraft]);

  if (!open) return null;

  const handleKindChange = (nextKind: AdPlacementKind) => {
    const meta = AD_KIND_META[nextKind];
    setKind(nextKind);
    setStyle(meta.defaultStyle);
    setWidth(meta.defaultW);
    setHeight(meta.defaultH);
    setPosY(meta.defaultY);
    if (nextKind !== 'videotron' && mediaType !== 'image' && mediaType !== 'promo') {
      setMediaType('image');
    }
  };

  const handleUseMyPose = () => {
    const pose = onGetPlayerPose();
    if (!pose) return;
    setPosX(pose.x);
    setPosZ(pose.z);
    setRotDeg(Math.round(((pose.yaw + Math.PI) * 180) / Math.PI) % 360);
    setNotice('Posisi & arah kamera karakter berhasil diambil.');
  };

  const handleOpen3dFromForm = () => {
    if (!onStart3dPlace) return;
    const pose = onGetPlayerPose();
    const isDraft = !editingId;
    const finalMediaUrl = mediaType === 'video' ? videoUrlInput.trim() || mediaUrl : mediaUrl;
    const previewSlot: AdSlot = {
      id: editingId ?? `draft_${Date.now()}`,
      roomCode: roomOnly ? roomCode : '',
      title: title.trim() || 'Iklan Baru',
      description: description.trim() || undefined,
      linkUrl: linkUrl.trim() || undefined,
      kind,
      style,
      mediaType,
      mediaUrl: finalMediaUrl,
      slideUrls: mediaType === 'slideshow' ? slideUrls : undefined,
      x: Number.isFinite(posX) ? posX : pose?.x ?? 0,
      z: Number.isFinite(posZ) ? posZ : pose ? Number((pose.z - 5).toFixed(1)) : 0,
      y: Number.isFinite(posY) ? posY : AD_KIND_META[kind].defaultY,
      rotY: ((Number.isFinite(rotDeg) ? rotDeg : 0) * Math.PI) / 180,
      width: Math.max(0.8, width || AD_KIND_META[kind].defaultW),
      height: Math.max(0.6, height || AD_KIND_META[kind].defaultH),
      opacity,
      expiresAt: expiresDate ? new Date(`${expiresDate}T23:59:59+07:00`).getTime() : null,
      enabled,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    onStart3dPlace(previewSlot, isDraft);
  };

  const handleUploadImage = async (file: File | null, appendSlide = false) => {
    if (!file) return;
    if (file.size > 1_500_000) {
      setError('Ukuran gambar maksimal 1.5 MB.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await uploadBillboardImage(dataUrl);
      if (!res.ok) {
        setError(res.error);
      } else if (appendSlide) {
        setSlideUrls((prev) => [...prev, res.imageUrl].slice(0, 6));
        setMediaUrl((prev) => prev || res.imageUrl);
        setNotice('Gambar ditambahkan ke slideshow videotron.');
      } else {
        setMediaUrl(res.imageUrl);
        setNotice('Gambar berhasil diunggah.');
      }
    } catch {
      setError('Gagal memproses file gambar.');
    } finally {
      setUploading(false);
    }
  };

  const handleUploadVideo = async (file: File | null) => {
    if (!file) return;
    if (file.size > 4_000_000) {
      setError('Ukuran video maksimal 4 MB (disarankan klip pendek 5–15 detik).');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await uploadAdVideo(dataUrl, adminToken);
      if (!res.ok) {
        setError(res.error);
      } else {
        setMediaUrl(res.videoUrl);
        setVideoUrlInput(res.videoUrl);
        setNotice('Video videotron berhasil diunggah.');
      }
    } catch {
      setError('Gagal memproses file video.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const finalMediaUrl =
      mediaType === 'promo'
        ? ''
        : mediaType === 'video'
          ? videoUrlInput.trim() || mediaUrl
          : mediaUrl;
    if (mediaType === 'slideshow' && slideUrls.length === 0) {
      setError('Tambahkan minimal 1 gambar slideshow.');
      return;
    }
    if (mediaType !== 'slideshow' && mediaType !== 'promo' && !finalMediaUrl) {
      setError(mediaType === 'video' ? 'Unggah video atau tempel link HTTPS .mp4/.webm.' : 'Unggah gambar iklan terlebih dahulu.');
      return;
    }

    const expiresAt = expiresDate
      ? new Date(`${expiresDate}T23:59:59+07:00`).getTime()
      : null;

    const payload: AdSlotInput = {
      roomCode: roomOnly ? roomCode : '',
      title: title.trim() || (mediaType === 'promo' ? DEFAULT_PROMO_TITLE : ''),
      description:
        description.trim() || (mediaType === 'promo' ? DEFAULT_PROMO_DESCRIPTION : undefined),
      linkUrl: linkUrl.trim() || undefined,
      kind,
      style,
      mediaType,
      mediaUrl: mediaType === 'slideshow' ? slideUrls[0] : finalMediaUrl,
      slideUrls: mediaType === 'slideshow' ? slideUrls : undefined,
      x: Number(posX),
      z: Number(posZ),
      y: Number(posY),
      rotY: (Number(rotDeg) * Math.PI) / 180,
      width: Number(width),
      height: Number(height),
      opacity: Number(opacity),
      expiresAt,
      enabled,
    };

    setBusy(true);
    const res = editingId
      ? await updateAdSlot(editingId, payload, adminToken)
      : await createAdSlot(payload, adminToken);
    setBusy(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }
    onAdsChange(res.ads);
    setMode('list');
    setNotice(editingId ? 'Iklan diperbarui.' : 'Iklan baru terpasang!');
  };

  const handleToggleEnabled = async (slot: AdSlot) => {
    setBusy(true);
    const res = await updateAdSlot(slot.id, { enabled: !slot.enabled }, adminToken);
    setBusy(false);
    if (res.ok) onAdsChange(res.ads);
    else setError(res.error);
  };

  const handleDelete = async (slot: AdSlot) => {
    setBusy(true);
    const res = await deleteAdSlot(slot.id, adminToken);
    setBusy(false);
    if (res.ok) onAdsChange(res.ads);
    else setError(res.error);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#fcd34d]/30 bg-[#151b23]/98 text-[#f4f6f8] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-[#fcd34d]" />
            <h2 className="text-sm font-bold">Kelola Slot Iklan & Videotron</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-white/70 hover:bg-white/10"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {error && (
            <p className="rounded-xl border border-rose-400/35 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}
          {notice && (
            <p className="rounded-xl border border-[#6ee7b7]/35 bg-[#0f2920] px-3 py-2 text-xs text-[#6ee7b7]">
              {notice}
            </p>
          )}

          {mode === 'list' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 flex-1 text-[11px] text-white/65">
                  Pasang iklan custom atau <strong>Promo Kosong</strong> di billboard, videotron,
                  tembok bangunan, spanduk, umbul-umbul, tiang, atau mobil.
                </p>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => resetFormToNew(true)}
                    className="flex items-center gap-1 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-2 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/30"
                  >
                    <Megaphone className="h-3.5 w-3.5" />
                    Promo
                  </button>
                  <button
                    type="button"
                    onClick={() => resetFormToNew(false)}
                    className="flex items-center gap-1 rounded-xl bg-[#fcd34d] px-3 py-2 text-xs font-bold text-[#151b23] hover:bg-[#fde047]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah
                  </button>
                </div>
              </div>

              {ads.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-black/25 px-4 py-8 text-center text-xs text-white/55">
                  Belum ada slot iklan. Tekan <strong>Promo</strong> untuk memasang spot iklan
                  kosong (arahkan ke Menu → Pasang Iklan), atau <strong>Tambah</strong> untuk iklan custom.
                </div>
              ) : (
                <div className="space-y-2">
                  {ads.map((slot) => (
                    <div
                      key={slot.id}
                      className={`flex items-center gap-2.5 rounded-xl border p-2 ${
                        slot.enabled
                          ? 'border-white/15 bg-white/5'
                          : 'border-white/10 bg-black/30 opacity-60'
                      }`}
                    >
                      <div className="h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-black/40 border border-white/10">
                        {slot.mediaType === 'promo' ? (
                          <PromoBannerPreview
                            aspect={1.33}
                            className="h-full w-full object-cover"
                          />
                        ) : slot.mediaType === 'video' ? (
                          <div className="flex h-full w-full items-center justify-center text-[#fcd34d]">
                            <Film className="h-5 w-5" />
                          </div>
                        ) : (
                          <img
                            src={slot.mediaUrl}
                            alt={slot.title}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold">{slot.title}</p>
                        <p className="truncate text-[10px] text-[#fcd34d]">
                          {AD_KIND_META[slot.kind].short} · {AD_STYLE_META[slot.style]}
                          {slot.mediaType === 'promo'
                            ? ' · Promo Kosong'
                            : slot.mediaType === 'video'
                              ? ' · Video'
                              : slot.mediaType === 'slideshow'
                                ? ` · ${slot.slideUrls?.length ?? 0} Slide`
                                : ''}
                        </p>
                        <p className="truncate text-[9px] text-white/50">
                          {slot.roomCode ? `Room ${slot.roomCode}` : 'Global'} · ({slot.x}, {slot.z})
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleToggleEnabled(slot)}
                          disabled={busy}
                          className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-white/80 hover:bg-white/15"
                          title={slot.enabled ? 'Nonaktifkan' : 'Aktifkan'}
                        >
                          {slot.enabled ? (
                            <Eye className="h-3.5 w-3.5 text-[#6ee7b7]" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {slot.kind !== 'kendaraan' && onStart3dPlace && (
                          <button
                            type="button"
                            onClick={() => onStart3dPlace(slot, false)}
                            disabled={busy}
                            className="rounded-lg border border-[#fcd34d]/40 bg-[#fcd34d]/15 p-1.5 text-[#fcd34d] hover:bg-[#fcd34d]/25"
                            title="Geser & Putar di 3D"
                          >
                            <Move className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => loadSlotIntoForm(slot)}
                          disabled={busy}
                          className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-white/80 hover:bg-white/15"
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(slot)}
                          disabled={busy}
                          className="rounded-lg border border-rose-400/25 bg-rose-950/40 p-1.5 text-rose-200 hover:bg-rose-900/60"
                          title="Hapus"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {(Object.keys(AD_KIND_META) as AdPlacementKind[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => handleKindChange(k)}
                    className={`rounded-xl border px-2 py-1.5 text-left transition ${
                      kind === k
                        ? 'border-[#fcd34d] bg-[#fcd34d]/15 text-[#fcd34d]'
                        : 'border-white/10 bg-white/5 text-white/75 hover:bg-white/10'
                    }`}
                  >
                    <p className="text-[11px] font-bold">{AD_KIND_META[k].short}</p>
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-white/55">{AD_KIND_META[kind].note}</p>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-white/65">Judul Iklan</span>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Mis. Kopi Dinoyo 24 Jam"
                    className="w-full rounded-lg border border-white/15 bg-black/35 px-2.5 py-1.5 text-xs focus:border-[#fcd34d] focus:outline-none"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] text-white/65">Gaya Bahan di 3D</span>
                  <select
                    value={style}
                    onChange={(e) => setStyle(e.target.value as AdStyleMode)}
                    className="w-full rounded-lg border border-white/15 bg-[#0e141b] px-2.5 py-1.5 text-xs focus:border-[#fcd34d] focus:outline-none"
                  >
                    {(Object.keys(AD_STYLE_META) as AdStyleMode[]).map((st) => (
                      <option key={st} value={st}>
                        {AD_STYLE_META[st]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className={`grid gap-1 rounded-xl border border-white/10 bg-black/30 p-1 ${kind === 'videotron' ? 'grid-cols-4' : 'grid-cols-2'}`}>
                {(kind === 'videotron'
                  ? ([
                      { id: 'promo', label: 'Promo', icon: Megaphone },
                      { id: 'image', label: 'Gambar', icon: ImageIcon },
                      { id: 'video', label: 'Video', icon: Film },
                      { id: 'slideshow', label: 'Slide', icon: Layers },
                    ] as const)
                  : ([
                      { id: 'promo', label: 'Promo Kosong', icon: Megaphone },
                      { id: 'image', label: 'Upload Gambar', icon: ImageIcon },
                    ] as const)
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setMediaType(m.id);
                      if (m.id === 'promo') {
                        if (!title.trim()) setTitle(DEFAULT_PROMO_TITLE);
                        if (!description.trim()) setDescription(DEFAULT_PROMO_DESCRIPTION);
                      }
                    }}
                    className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-semibold ${
                      mediaType === m.id
                        ? m.id === 'promo'
                          ? 'bg-emerald-500 text-white'
                          : 'bg-[#fcd34d] text-[#151b23]'
                        : 'text-white/70 hover:bg-white/10'
                    }`}
                  >
                    <m.icon className="h-3 w-3" />
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Media Upload / Promo Preview */}
              <div className="rounded-xl border border-white/12 bg-black/25 p-2.5 space-y-2">
                {mediaType === 'promo' && (
                  <div className="space-y-1.5">
                    <PromoBannerPreview
                      aspect={Math.max(0.45, width || 4) / Math.max(0.45, height || 2)}
                      className="mx-auto max-h-36 w-full rounded-lg border border-amber-300/35 object-contain bg-[#0b132b]"
                    />
                    <p className="text-[10px] leading-snug text-emerald-200/90">
                      Desain promo otomatis menyesuaikan rasio spot — tanpa nomor WA di gambar, langsung mengarahkan warga ke <strong>Menu → Pasang Iklan</strong>.
                    </p>
                  </div>
                )}

                {mediaType === 'image' && (
                  <>
                    <div className="flex items-center gap-2">
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-semibold hover:bg-white/20">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{uploading ? 'Sek loading, woles...' : 'Unggah Gambar'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          disabled={uploading}
                          onChange={(e) => void handleUploadImage(e.target.files?.[0] ?? null)}
                        />
                      </label>
                      <span className="text-[10px] text-white/50">PNG/JPG/WEBP maks 1.5 MB</span>
                    </div>
                    <p className="text-[10px] text-white/55">
                      {kind === 'kendaraan'
                        ? 'Otomatis cover-fit (tidak gepeng). Ideal: lanskap 3:1 untuk mobil, 5:3 untuk motor.'
                        : kind === 'pohon_tiang'
                          ? `Otomatis cover-fit melingkar di batang. Ideal: ~1:${(Math.max(0.5, height) / (Math.PI * 0.31)).toFixed(1)} (persegi/vertikal).`
                          : (() => {
                              const w = Math.max(0.5, width || AD_KIND_META[kind].defaultW);
                              const h = Math.max(0.5, height || AD_KIND_META[kind].defaultH);
                              const ratio = w / h;
                              const label =
                                ratio >= 1.15
                                  ? `${ratio.toFixed(1)}:1 (lanskap)`
                                  : ratio <= 0.87
                                    ? `1:${(1 / ratio).toFixed(1)} (vertikal)`
                                    : '1:1 (persegi)';
                              return `Rasio bebas (otomatis dipotong tengah/cover-fit). Ideal untuk ukuran ini: ${label}.`;
                            })()}
                    </p>
                    {mediaUrl && (
                      <img
                        src={mediaUrl}
                        alt="Preview iklan"
                        className="h-24 w-full rounded-lg border border-white/15 object-cover"
                      />
                    )}
                  </>
                )}

                {mediaType === 'video' && (
                  <>
                    <div className="flex items-center gap-2">
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-semibold hover:bg-white/20">
                        <Film className="h-3.5 w-3.5" />
                        <span>{uploading ? 'Sek loading, woles...' : 'Unggah MP4 / WebM'}</span>
                        <input
                          type="file"
                          accept="video/mp4,video/webm"
                          className="hidden"
                          disabled={uploading}
                          onChange={(e) => void handleUploadVideo(e.target.files?.[0] ?? null)}
                        />
                      </label>
                      <span className="text-[10px] text-white/50">Maks 4 MB (klip pendek)</span>
                    </div>
                    <input
                      type="text"
                      value={videoUrlInput}
                      onChange={(e) => setVideoUrlInput(e.target.value)}
                      placeholder="Atau tempel URL HTTPS langsung (.mp4 / .webm)"
                      className="w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-[11px] focus:border-[#fcd34d] focus:outline-none"
                    />
                  </>
                )}

                {mediaType === 'slideshow' && (
                  <>
                    <div className="flex items-center gap-2">
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-semibold hover:bg-white/20">
                        <Plus className="h-3.5 w-3.5" />
                        <span>{uploading ? 'Sek loading, woles...' : 'Tambah Slide'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          disabled={uploading || slideUrls.length >= 6}
                          onChange={(e) =>
                            void handleUploadImage(e.target.files?.[0] ?? null, true)
                          }
                        />
                      </label>
                      <span className="text-[10px] text-white/50">{slideUrls.length}/6 gambar</span>
                    </div>
                    {slideUrls.length > 0 && (
                      <div className="grid grid-cols-3 gap-1.5">
                        {slideUrls.map((u, i) => (
                          <div key={`${u}_${i}`} className="relative overflow-hidden rounded-lg border border-white/15">
                            <img src={u} alt={`Slide ${i + 1}`} className="h-16 w-full object-cover" />
                            <button
                              type="button"
                              onClick={() => setSlideUrls((prev) => prev.filter((_, idx) => idx !== i))}
                              className="absolute right-1 top-1 rounded bg-black/75 p-0.5 text-rose-200"
                              aria-label="Hapus slide"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Position & Dimensions (skip XYZ for moving vehicles) */}
              {kind !== 'kendaraan' && (
                <div className="rounded-xl border border-white/12 bg-black/25 p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[10px] font-semibold text-white/75">
                      Posisi & Ukuran di 3D
                    </span>
                    <button
                      type="button"
                      onClick={handleUseMyPose}
                      className="flex items-center gap-1 rounded-lg border border-white/20 bg-white/8 px-2 py-1 text-[10px] font-semibold text-white/85 hover:bg-white/15"
                    >
                      <MapPin className="h-3 w-3" />
                      Di Depan Saya
                    </button>
                  </div>
                  {onStart3dPlace && (
                    <button
                      type="button"
                      onClick={handleOpen3dFromForm}
                      className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#facc15]/70 bg-[#fcd34d] text-xs font-bold text-[#12161c] hover:bg-[#fde047] active:scale-[0.98]"
                    >
                      <Move className="h-4 w-4" />
                      Atur Posisi, Arah & Ukuran Langsung di 3D
                    </button>
                  )}
                  <p className="text-[9.5px] leading-snug text-white/50">
                    Tidak perlu menebak angka — geser, putar, dan atur tinggi langsung di layar game.
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-0.5">
                      <span className="text-[9px] text-white/55">X</span>
                      <input
                        type="number"
                        step="0.5"
                        value={posX}
                        onChange={(e) => setPosX(Number(e.target.value))}
                        className="w-full rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-[11px]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[9px] text-white/55">Z</span>
                      <input
                        type="number"
                        step="0.5"
                        value={posZ}
                        onChange={(e) => setPosZ(Number(e.target.value))}
                        className="w-full rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-[11px]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[9px] text-white/55">Tinggi Y</span>
                      <input
                        type="number"
                        step="0.2"
                        value={posY}
                        onChange={(e) => setPosY(Number(e.target.value))}
                        className="w-full rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-[11px]"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-0.5">
                      <span className="text-[9px] text-white/55">Lebar (m)</span>
                      <input
                        type="number"
                        step="0.2"
                        min="0.5"
                        max="18"
                        value={width}
                        onChange={(e) => setWidth(Number(e.target.value))}
                        className="w-full rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-[11px]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[9px] text-white/55">Tinggi (m)</span>
                      <input
                        type="number"
                        step="0.2"
                        min="0.5"
                        max="10"
                        value={height}
                        onChange={(e) => setHeight(Number(e.target.value))}
                        className="w-full rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-[11px]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[9px] text-white/55">Rotasi (°)</span>
                      <input
                        type="number"
                        step="5"
                        value={rotDeg}
                        onChange={(e) => setRotDeg(Number(e.target.value))}
                        className="w-full rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-[11px]"
                      />
                    </label>
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2 text-[10px] text-white/75">
                <span className="w-24 shrink-0">Tingkat Menyatu</span>
                <input
                  type="range"
                  min={0.35}
                  max={1}
                  step={0.05}
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                  className="h-1.5 flex-1 accent-[#fcd34d]"
                />
                <span className="w-8 text-right font-mono tabular-nums">
                  {Math.round(opacity * 100)}%
                </span>
              </label>

              <label className="block space-y-1">
                <span className="text-[10px] text-white/65">Info Promo (saat warga ketuk iklan)</span>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Diskon 20% khusus warga Dinoyo..."
                  className="w-full rounded-lg border border-white/15 bg-black/35 px-2.5 py-1.5 text-xs focus:border-[#fcd34d] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-white/65">Tautan HTTPS (opsional)</span>
                  <input
                    type="url"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://contoh.id/promo"
                    className="w-full rounded-lg border border-white/15 bg-black/35 px-2.5 py-1.5 text-[11px] focus:border-[#fcd34d] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-white/65">Berakhir Tanggal (opsional)</span>
                  <input
                    type="date"
                    value={expiresDate}
                    onChange={(e) => setExpiresDate(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-black/35 px-2.5 py-1.5 text-[11px] focus:border-[#fcd34d] focus:outline-none"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px]">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={roomOnly}
                    onChange={(e) => setRoomOnly(e.target.checked)}
                    className="accent-[#fcd34d]"
                  />
                  <span>Hanya room ini ({roomCode || 'aktif'})</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    className="accent-[#6ee7b7]"
                  />
                  <span>Aktif tampil</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => setMode('list')}
                  className="rounded-xl border border-white/15 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  disabled={busy || uploading}
                  className="rounded-xl bg-[#fcd34d] px-4 py-1.5 text-xs font-bold text-[#151b23] hover:bg-[#fde047] disabled:opacity-50"
                >
                  {busy ? 'Sek loading, woles...' : editingId ? 'Simpan Perubahan' : 'Pasang Iklan'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

interface AdInfoPopupProps {
  slot: AdSlot | null;
  onClose: () => void;
  isAdmin: boolean;
  onEdit?: (slot: AdSlot) => void;
  onMove3d?: (slot: AdSlot) => void;
}

export function AdInfoPopup({ slot, onClose, isAdmin, onEdit, onMove3d }: AdInfoPopupProps) {
  const [copied, setCopied] = useState(false);
  if (!slot) return null;

  const safeLink = isSafeHttpsDisplay(slot.linkUrl) ? slot.linkUrl! : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/15 bg-[#151b23]/98 text-[#f4f6f8] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative bg-black">
          {slot.mediaType === 'promo' ? (
            <PromoBannerPreview
              aspect={Math.max(0.75, slot.width || 4) / Math.max(0.75, slot.height || 2)}
              className="max-h-56 w-full object-contain bg-[#0b132b]"
            />
          ) : slot.mediaType === 'video' ? (
            <video
              src={slot.mediaUrl}
              controls
              autoPlay
              loop
              muted
              playsInline
              className="aspect-video w-full object-contain"
            />
          ) : (
            <img
              src={slot.mediaUrl}
              alt={slot.title}
              className="max-h-56 w-full object-cover"
            />
          )}
          <button
            type="button"
            onClick={onClose}
            className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5 p-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#fcd34d]">
              {AD_KIND_META[slot.kind].label}
            </p>
            <h3 className="text-sm font-bold">{slot.title}</h3>
          </div>
          {slot.description && (
            <p className="text-xs leading-relaxed text-white/80">{slot.description}</p>
          )}
          {slot.mediaType === 'promo' && (
            <a
              href={PROMO_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2.5 text-xs font-extrabold text-white shadow hover:bg-emerald-400 active:scale-[0.99]"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Pasang Iklan via WhatsApp</span>
            </a>
          )}
          {safeLink && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-black/30 px-2.5 py-2">
              <span className="truncate text-[11px] text-sky-300">{safeLink}</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(safeLink).catch(() => {});
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1800);
                }}
                className="flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10px] font-semibold hover:bg-white/20"
              >
                {copied ? <Check className="h-3 w-3 text-[#6ee7b7]" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Disalin' : 'Salin'}
              </button>
            </div>
          )}
          <div className="flex items-center justify-end gap-2 pt-1">
            {isAdmin && slot.kind !== 'kendaraan' && onMove3d && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onMove3d(slot);
                }}
                className="flex items-center gap-1 rounded-xl border border-[#facc15]/60 bg-[#fcd34d] px-3 py-1.5 text-xs font-bold text-[#12161c] hover:bg-[#fde047]"
              >
                <Move className="h-3 w-3" />
                Geser 3D
              </button>
            )}
            {isAdmin && onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(slot);
                }}
                className="flex items-center gap-1 rounded-xl border border-[#fcd34d]/40 bg-[#fcd34d]/15 px-3 py-1.5 text-xs font-semibold text-[#fcd34d]"
              >
                <Pencil className="h-3 w-3" />
                Edit
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-white/10 px-3.5 py-1.5 text-xs font-semibold hover:bg-white/20"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

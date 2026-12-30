import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Layers,
  LocateFixed,
  MapPin,
  Pentagon,
  PlusCircle,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { TerritoryPoint } from '../game/types';
import {
  computeBoundaryAreaM2,
  createDefaultBoundaryAround,
  formatAreaLabel,
  isPointInsideBoundary,
  MAX_BOUNDARY_POINTS,
  MIN_BOUNDARY_POINTS,
  STARTER_MAX_AREA_M2,
} from '../game/territory';

interface CreateLocationModalProps {
  defaultCreatorName: string;
  onCreate: (input: {
    name: string;
    lat: number;
    lon: number;
    createdBy: string;
    boundary?: TerritoryPoint[];
  }) => Promise<string | null>;
  onClose: () => void;
}

type PickStep = 'balai' | 'boundary';
type BoundaryMode = 'auto' | 'custom';

const DEFAULT_VIEW_CENTER: [number, number] = [-7.955, 112.625];

function round6(n: number): number {
  return Math.round(n * 1000000) / 1000000;
}

export function CreateLocationModal({
  defaultCreatorName,
  onCreate,
  onClose,
}: CreateLocationModalProps) {
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<{ lat: number; lon: number } | null>(null);
  const [pickStep, setPickStep] = useState<PickStep>('balai');
  const [boundaryMode, setBoundaryMode] = useState<BoundaryMode>('auto');
  const [customPoints, setCustomPoints] = useState<TerritoryPoint[]>([]);
  const [satellite, setSatellite] = useState(false);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayRef = useRef<L.LayerGroup | null>(null);
  const clickModeRef = useRef<{ pickStep: PickStep; boundaryMode: BoundaryMode; count: number }>({
    pickStep: 'balai',
    boundaryMode: 'auto',
    count: 0,
  });

  useEffect(() => {
    clickModeRef.current = { pickStep, boundaryMode, count: customPoints.length };
  }, [pickStep, boundaryMode, customPoints.length]);

  const activeBoundary = useMemo<TerritoryPoint[] | undefined>(() => {
    if (boundaryMode === 'auto') {
      return picked ? createDefaultBoundaryAround(picked.lat, picked.lon) : undefined;
    }
    return customPoints.length >= MIN_BOUNDARY_POINTS ? customPoints : undefined;
  }, [boundaryMode, picked, customPoints]);

  const areaLabel = useMemo(() => {
    if (!activeBoundary) return null;
    return formatAreaLabel(computeBoundaryAreaM2(activeBoundary));
  }, [activeBoundary]);

  const balaiOutsideCustom =
    boundaryMode === 'custom' &&
    picked !== null &&
    customPoints.length >= MIN_BOUNDARY_POINTS &&
    !isPointInsideBoundary(picked, customPoints);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const lmap = L.map(mapContainerRef.current, {
      center: DEFAULT_VIEW_CENTER,
      zoom: 14,
      zoomControl: true,
      attributionControl: true,
    });
    const layer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap',
    }).addTo(lmap);
    tileLayerRef.current = layer;
    overlayRef.current = L.layerGroup().addTo(lmap);

    lmap.on('click', (ev: L.LeafletMouseEvent) => {
      const lat = round6(ev.latlng.lat);
      const lon = round6(ev.latlng.lng);
      const { pickStep: step, boundaryMode: bMode, count } = clickModeRef.current;
      setError(null);
      if (step === 'boundary' && bMode === 'custom') {
        if (count >= MAX_BOUNDARY_POINTS) {
          setError(`Maksimal ${MAX_BOUNDARY_POINTS} titik garis batas.`);
          return;
        }
        setCustomPoints((prev) => [...prev, { lat, lon }]);
        return;
      }
      setPicked({ lat, lon });
    });

    mapRef.current = lmap;
    window.setTimeout(() => lmap.invalidateSize(), 60);

    return () => {
      lmap.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      overlayRef.current = null;
    };
  }, []);

  useEffect(() => {
    const lmap = mapRef.current;
    if (!lmap) return;
    if (tileLayerRef.current) lmap.removeLayer(tileLayerRef.current);
    tileLayerRef.current = (
      satellite
        ? L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            { maxZoom: 19, attribution: '© Esri' }
          )
        : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '© OpenStreetMap',
          })
    ).addTo(lmap);
  }, [satellite]);

  // Draw Balai RT marker + active boundary polygon + draggable vertices
  useEffect(() => {
    const group = overlayRef.current;
    if (!group) return;
    group.clearLayers();

    if (boundaryMode === 'auto' && picked) {
      const autoPoly = createDefaultBoundaryAround(picked.lat, picked.lon);
      L.polygon(
        autoPoly.map((p) => [p.lat, p.lon] as [number, number]),
        {
          color: '#f2b705',
          weight: 2.5,
          dashArray: '7 5',
          fillColor: '#f2b705',
          fillOpacity: 0.12,
          interactive: false,
        }
      ).addTo(group);
    }

    if (boundaryMode === 'custom' && customPoints.length >= 2) {
      if (customPoints.length >= 3) {
        L.polygon(
          customPoints.map((p) => [p.lat, p.lon] as [number, number]),
          {
            color: balaiOutsideCustom ? '#fb7185' : '#f2b705',
            weight: 2.5,
            dashArray: '7 5',
            fillColor: balaiOutsideCustom ? '#fb7185' : '#f2b705',
            fillOpacity: 0.14,
            interactive: false,
          }
        ).addTo(group);
      } else {
        L.polyline(
          customPoints.map((p) => [p.lat, p.lon] as [number, number]),
          { color: '#f2b705', weight: 2.5, dashArray: '6 5', interactive: false }
        ).addTo(group);
      }
    }

    if (boundaryMode === 'custom') {
      customPoints.forEach((pt, idx) => {
        const icon = L.divIcon({
          className: '',
          html: `<div style="width:20px;height:20px;border-radius:9999px;background:#12161c;border:2px solid #f2b705;color:#fcd34d;font-size:10px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.55);">${idx + 1}</div>`,
          iconSize: [20, 20],
          iconAnchor: [10, 10],
        });
        const m = L.marker([pt.lat, pt.lon], {
          icon,
          draggable: pickStep === 'boundary',
        }).addTo(group);
        m.on('dragend', () => {
          const ll = m.getLatLng();
          setCustomPoints((prev) =>
            prev.map((item, i) => (i === idx ? { lat: round6(ll.lat), lon: round6(ll.lng) } : item))
          );
          setError(null);
        });
      });
    }

    if (picked) {
      const balaiIcon = L.divIcon({
        className: '',
        html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:auto;">
          <div style="background:#12161c;color:#fcd34d;border:1.5px solid #f2b705;border-radius:8px;padding:1px 6px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.6);margin-bottom:2px;">Balai RT</div>
          <div style="width:16px;height:16px;border-radius:9999px;background:#f2b705;border:2.5px solid #12161c;box-shadow:0 2px 6px rgba(0,0,0,0.65);"></div>
        </div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      const balaiMarker = L.marker([picked.lat, picked.lon], {
        icon: balaiIcon,
        draggable: true,
        zIndexOffset: 500,
      }).addTo(group);
      balaiMarker.on('dragend', () => {
        const ll = balaiMarker.getLatLng();
        setPicked({ lat: round6(ll.lat), lon: round6(ll.lng) });
        setError(null);
      });
    }
  }, [picked, boundaryMode, customPoints, pickStep, balaiOutsideCustom]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setError('Perangkat ini tidak mendukung GPS.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = round6(pos.coords.latitude);
        const lon = round6(pos.coords.longitude);
        setPicked({ lat, lon });
        setLocating(false);
        mapRef.current?.setView([lat, lon], 17);
      },
      () => {
        setLocating(false);
        setError('Izin lokasi ditolak. Silakan ketuk peta secara manual.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSelectCustomBoundary = () => {
    setBoundaryMode('custom');
    setPickStep('boundary');
    setError(null);
    if (customPoints.length === 0 && picked) {
      // Seed slightly wider square so user can reshape easily or clear
      setCustomPoints(createDefaultBoundaryAround(picked.lat, picked.lon, 75));
      mapRef.current?.setView([picked.lat, picked.lon], Math.max(mapRef.current.getZoom(), 17));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setError('Nama lokasi minimal 2 karakter.');
      return;
    }
    if (!picked) {
      setError('Ketuk peta terlebih dahulu untuk menentukan titik Balai RT.');
      return;
    }
    let finalBoundary: TerritoryPoint[] | undefined;
    if (boundaryMode === 'auto') {
      finalBoundary = createDefaultBoundaryAround(picked.lat, picked.lon);
    } else {
      if (customPoints.length < MIN_BOUNDARY_POINTS) {
        setError(`Garis batas sendiri butuh minimal ${MIN_BOUNDARY_POINTS} titik di peta.`);
        return;
      }
      if (!isPointInsideBoundary(picked, customPoints)) {
        setError('Titik Balai RT harus berada di dalam garis batas wilayah.');
        return;
      }
      const areaM2 = computeBoundaryAreaM2(customPoints);
      if (areaM2 > STARTER_MAX_AREA_M2) {
        setError(
          `Luas awal (${formatAreaLabel(areaM2)}) melebihi batas awal ${formatAreaLabel(STARTER_MAX_AREA_M2)}. Perluasan terbuka setelah 5 bangunan berdiri.`
        );
        return;
      }
      finalBoundary = customPoints;
    }

    setError(null);
    setSubmitting(true);
    const err = await onCreate({
      name: cleanName,
      lat: picked.lat,
      lon: picked.lon,
      createdBy: defaultCreatorName.trim() || 'Warga',
      boundary: finalBoundary,
    });
    setSubmitting(false);
    if (err) {
      setError(err);
    } else {
      onClose();
    }
  };

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-black/75 p-3"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92%] w-full max-w-[420px] sm:max-w-xl md:max-w-2xl lg:max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#151b23] text-[#f4f6f8] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div>
            <h2 className="font-display text-base font-bold leading-tight">
              Buat Lokasi Baru
            </h2>
            <p className="text-[11px] text-white/60">
              Pilih titik Balai RT &amp; garis batas wilayahnya
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="thin-scroll flex-1 space-y-3 overflow-y-auto p-3.5">
          <label className="block">
            <span className="text-[11px] font-semibold text-white/90">
              Nama Lokasi / Kampung <span className="text-rose-400">*</span>
            </span>
            <input
              type="text"
              maxLength={48}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Contoh: RT 03 / RW 02 Klojen, Perum Melati..."
              className="mt-1 h-10 w-full rounded-xl border border-white/15 bg-[#1e2733] px-3 text-xs text-white placeholder-white/40 focus:border-[#f2b705] focus:outline-none"
            />
          </label>

          {/* Boundary mode toggle */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-[#0e1319] p-1">
            <button
              type="button"
              onClick={() => {
                setPickStep('balai');
                setError(null);
              }}
              className={`flex h-8 items-center justify-center gap-1 rounded-lg text-[10px] font-bold transition ${
                pickStep === 'balai'
                  ? 'bg-[#f2b705] text-[#12161c]'
                  : 'text-white/75 hover:bg-white/5'
              }`}
            >
              <MapPin className="h-3 w-3" />
              <span>Balai RT</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setBoundaryMode('auto');
                setPickStep('balai');
                setError(null);
              }}
              className={`flex h-8 items-center justify-center gap-1 rounded-lg text-[10px] font-bold transition ${
                boundaryMode === 'auto' && pickStep !== 'balai'
                  ? 'bg-[#f2b705] text-[#12161c]'
                  : boundaryMode === 'auto'
                    ? 'border border-[#f2b705]/40 bg-[#f2b705]/15 text-[#fcd34d]'
                    : 'text-white/75 hover:bg-white/5'
              }`}
            >
              <span>Batas Auto</span>
            </button>
            <button
              type="button"
              onClick={handleSelectCustomBoundary}
              className={`flex h-8 items-center justify-center gap-1 rounded-lg text-[10px] font-bold transition ${
                pickStep === 'boundary' && boundaryMode === 'custom'
                  ? 'bg-[#f2b705] text-[#12161c]'
                  : boundaryMode === 'custom'
                    ? 'border border-[#f2b705]/40 bg-[#f2b705]/15 text-[#fcd34d]'
                    : 'text-white/75 hover:bg-white/5'
              }`}
            >
              <Pentagon className="h-3 w-3" />
              <span>Gambar Garis</span>
            </button>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1 text-[11px] font-semibold text-[#fcd34d]">
                {pickStep === 'boundary' && boundaryMode === 'custom' ? (
                  <>
                    <Pentagon className="h-3.5 w-3.5" />
                    <span>Ketuk tambah sudut / geser titik ({customPoints.length})</span>
                  </>
                ) : (
                  <>
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Ketuk peta untuk titik Balai RT</span>
                  </>
                )}
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setSatellite((s) => !s)}
                  className={`flex h-7 items-center gap-1 rounded-lg border px-2 text-[10px] font-semibold ${
                    satellite
                      ? 'border-[#f2b705] bg-[#f2b705] text-[#12161c]'
                      : 'border-white/15 bg-[#1e2733] text-white/80'
                  }`}
                >
                  <Layers className="h-3 w-3" />
                  <span>{satellite ? 'Satelit' : 'Peta'}</span>
                </button>
                <button
                  type="button"
                  disabled={locating}
                  onClick={handleUseGps}
                  className="flex h-7 items-center gap-1 rounded-lg border border-white/15 bg-[#1e2733] px-2 text-[10px] font-semibold text-[#6ee7b7] disabled:opacity-50"
                >
                  <LocateFixed className="h-3 w-3" />
                  <span>{locating ? 'Sek loading, woles...' : 'GPS'}</span>
                </button>
              </div>
            </div>

            <div className="relative h-[230px] md:h-[310px] landscape-short:h-[180px] w-full overflow-hidden rounded-2xl border border-white/15 bg-[#0e1319]">
              <div ref={mapContainerRef} className="h-full w-full" />
            </div>

            {boundaryMode === 'custom' && (
              <div className="mt-1.5 flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={customPoints.length === 0}
                  onClick={() => setCustomPoints((prev) => prev.slice(0, -1))}
                  className="flex h-7 items-center gap-1 rounded-lg border border-white/15 bg-[#1e2733] px-2 text-[10px] font-semibold text-white/85 disabled:opacity-40"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  disabled={!picked}
                  onClick={() => {
                    if (picked) setCustomPoints(createDefaultBoundaryAround(picked.lat, picked.lon, 75));
                  }}
                  className="flex h-7 items-center gap-1 rounded-lg border border-white/15 bg-[#1e2733] px-2 text-[10px] font-semibold text-[#fcd34d] disabled:opacity-40"
                >
                  <span>Reset Kotak</span>
                </button>
                <button
                  type="button"
                  disabled={customPoints.length === 0}
                  onClick={() => setCustomPoints([])}
                  className="flex h-7 items-center gap-1 rounded-lg border border-rose-400/30 bg-rose-950/40 px-2 text-[10px] font-semibold text-rose-200 disabled:opacity-40"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Hapus</span>
                </button>
              </div>
            )}

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 font-mono text-[10px] text-white/65">
              <span>
                {picked
                  ? `Balai RT: ${picked.lat.toFixed(5)}, ${picked.lon.toFixed(5)}`
                  : 'Belum ada titik Balai RT dipilih.'}
              </span>
              {areaLabel && (
                <span className="text-[#fcd34d]">
                  Luas ± {areaLabel}
                </span>
              )}
            </div>
          </div>

          {balaiOutsideCustom && (
            <p className="rounded-xl border border-rose-400/40 bg-rose-950/50 px-3 py-2 text-[11px] text-rose-200">
              Titik Balai RT berada di luar garis batas! Geser pin Balai RT ke dalam area atau ubah
              titik sudut batas.
            </p>
          )}

          <div className="rounded-xl border border-[#4ade80]/25 bg-[#13291f] px-3 py-2 text-[11px] text-[#bbf7d0] space-y-1">
            <p>
              Titik ini langsung jadi <strong className="text-[#fde68a]">Balai RT</strong>. Luas
              awal maks {formatAreaLabel(STARTER_MAX_AREA_M2)} (naik setelah 5 bangunan).
            </p>
            <p className="text-[#fde68a]">
              Keistimewaan Pendiri: <strong>Lencana Pendiri</strong>, bonus modal awal{' '}
              <strong>+Rp 250.000</strong>, komisi 10% pembangunan warga, &amp; kendali penuh batas
              wilayah.
            </p>
          </div>

          {error && (
            <p className="rounded-xl border border-rose-400/40 bg-rose-950/50 px-3 py-2 text-[11px] text-rose-200">
              {error}
            </p>
          )}
        </div>

        <div className="border-t border-white/10 p-3.5">
          <button
            type="submit"
            disabled={submitting}
            className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#f2b705] text-sm font-bold text-[#12161c] disabled:opacity-60"
          >
            <PlusCircle className="h-4 w-4" />
            <span>{submitting ? 'Membuat lokasi...' : 'Buat & Pilih Lokasi Ini'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

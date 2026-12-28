import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers, LocateFixed, MapPin, PlusCircle, X } from 'lucide-react';

interface CreateLocationModalProps {
  defaultCreatorName: string;
  onCreate: (input: {
    name: string;
    lat: number;
    lon: number;
    createdBy: string;
  }) => Promise<string | null>;
  onClose: () => void;
}

const DEFAULT_VIEW_CENTER: [number, number] = [-7.955, 112.625];

export function CreateLocationModal({
  defaultCreatorName,
  onCreate,
  onClose,
}: CreateLocationModalProps) {
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<{ lat: number; lon: number } | null>(null);
  const [satellite, setSatellite] = useState(false);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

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

    lmap.on('click', (ev: L.LeafletMouseEvent) => {
      const lat = Math.round(ev.latlng.lat * 1000000) / 1000000;
      const lon = Math.round(ev.latlng.lng * 1000000) / 1000000;
      setPicked({ lat, lon });
      setError(null);
      if (markerRef.current) {
        markerRef.current.setLatLng([lat, lon]);
      } else {
        markerRef.current = L.circleMarker([lat, lon], {
          radius: 10,
          color: '#12161c',
          weight: 2.5,
          fillColor: '#f2b705',
          fillOpacity: 1,
        }).addTo(lmap);
      }
    });

    mapRef.current = lmap;
    window.setTimeout(() => lmap.invalidateSize(), 60);

    return () => {
      lmap.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markerRef.current = null;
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

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setError('Perangkat ini tidak mendukung GPS.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 1000000) / 1000000;
        const lon = Math.round(pos.coords.longitude * 1000000) / 1000000;
        setPicked({ lat, lon });
        setLocating(false);
        const lmap = mapRef.current;
        if (lmap) {
          lmap.setView([lat, lon], 17);
          if (markerRef.current) {
            markerRef.current.setLatLng([lat, lon]);
          } else {
            markerRef.current = L.circleMarker([lat, lon], {
              radius: 10,
              color: '#12161c',
              weight: 2.5,
              fillColor: '#f2b705',
              fillOpacity: 1,
            }).addTo(lmap);
          }
        }
      },
      () => {
        setLocating(false);
        setError('Izin lokasi ditolak. Silakan ketuk peta secara manual.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setError('Nama lokasi minimal 2 karakter.');
      return;
    }
    if (!picked) {
      setError('Ketuk peta terlebih dahulu untuk menentukan titik lokasi.');
      return;
    }
    setError(null);
    setSubmitting(true);
    const err = await onCreate({
      name: cleanName,
      lat: picked.lat,
      lon: picked.lon,
      createdBy: defaultCreatorName.trim() || 'Warga',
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
        className="flex max-h-[92%] w-full max-w-[400px] flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#151b23] text-[#f4f6f8] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div>
            <h2 className="font-display text-base font-bold leading-tight">
              Buat Lokasi Baru
            </h2>
            <p className="text-[11px] text-white/60">
              Mulai dari lahan kosong — tentukan nama &amp; titiknya sendiri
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

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1 text-[11px] font-semibold text-[#fcd34d]">
                <MapPin className="h-3.5 w-3.5" />
                <span>Ketuk peta untuk memilih titik</span>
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
                  <span>{locating ? 'Mencari...' : 'GPS'}</span>
                </button>
              </div>
            </div>

            <div className="relative h-[220px] w-full overflow-hidden rounded-2xl border border-white/15 bg-[#0e1319]">
              <div ref={mapContainerRef} className="h-full w-full" />
            </div>

            <p className="mt-1.5 font-mono text-[10px] text-white/65">
              {picked
                ? `Titik dipilih: ${picked.lat.toFixed(5)}, ${picked.lon.toFixed(5)}`
                : 'Belum ada titik dipilih — ketuk area mana saja di peta.'}
            </p>
          </div>

          <div className="rounded-xl border border-[#4ade80]/25 bg-[#13291f] px-3 py-2 text-[11px] text-[#bbf7d0]">
            Kondisi lokasi baru masih awal sekali (0 bangunan, 0 gang). Warga lain nantinya bisa
            memilih dan ikut membangun bersama di lokasi ini.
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

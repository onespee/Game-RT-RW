import { PrayerName, PrayerSchedule, WeatherCondition, WeatherInfo } from './types';

// Dinoyo, Lowokwaru, Kota Malang coordinates
export const DINOYO_COORDS = {
  lat: -7.93765,
  lon: 112.60615,
};

export const PRAYER_ORDER: PrayerName[] = ['Subuh', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya'];

// Accurate typical Kemenag RI fallback schedule for Malang / Dinoyo (WIB)
export const FALLBACK_PRAYER_SCHEDULE: PrayerSchedule = {
  Subuh: '04:05',
  Dzuhur: '11:36',
  Ashar: '14:58',
  Maghrib: '17:47',
  Isya: '18:59',
};

const PRAYER_CACHE_KEY = 'warga_dinoyo_adzan_cache_v2';
const WEATHER_CACHE_KEY = 'warga_dinoyo_weather_cache_v2';

export interface RegionCoords {
  lat: number;
  lon: number;
}

export interface DinoyoNow {
  minutes: number;
  hours: number;
  mins: number;
  seconds: number;
  dateKey: string;
  timeText: string;
}

function normalizeCoords(coords?: RegionCoords): RegionCoords {
  const lat = coords?.lat;
  const lon = coords?.lon;
  if (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
  ) {
    return { lat, lon };
  }
  return DINOYO_COORDS;
}

export function coordCacheSuffix(coords: RegionCoords): string {
  return `${coords.lat.toFixed(2)}_${coords.lon.toFixed(2)}`;
}

/**
 * Infers an IANA timezone from coordinates (WIB/WITA/WIT across Indonesia,
 * and approximate Etc/GMT±H offset outside Indonesia until Open-Meteo responds).
 */
export function inferTimeZoneFromCoords(lat: number, lon: number): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return 'Asia/Jakarta';
  // Within approximate Indonesian bounding box
  if (lat >= -11.5 && lat <= 6.5 && lon >= 94.5 && lon <= 141.5) {
    if (lon < 114.5) return 'Asia/Jakarta';
    if (lon < 125.0) return 'Asia/Makassar';
    return 'Asia/Jayapura';
  }
  // Outside Indonesia: approximate UTC offset from longitude (Etc/GMT signs are inverted)
  const offset = Math.max(-12, Math.min(14, Math.round(lon / 15)));
  if (offset === 0) return 'UTC';
  return offset > 0 ? `Etc/GMT-${offset}` : `Etc/GMT+${Math.abs(offset)}`;
}

export function getTimeZoneLabel(timeZone?: string, abbreviation?: string): string {
  if (timeZone === 'Asia/Jakarta') return 'WIB';
  if (timeZone === 'Asia/Makassar') return 'WITA';
  if (timeZone === 'Asia/Jayapura') return 'WIT';
  if (timeZone === 'UTC') return 'UTC';
  const etcMatch = String(timeZone || '').match(/^Etc\/GMT([+-]\d{1,2})$/);
  if (etcMatch) {
    const inverted = Number(etcMatch[1]);
    const actual = -inverted;
    return `GMT${actual >= 0 ? `+${actual}` : actual}`;
  }
  if (abbreviation && abbreviation.trim()) return abbreviation.trim();
  return 'WIB';
}

function resolveSafeTimeZone(timeZone?: string): string {
  const candidate = timeZone && timeZone.trim() ? timeZone.trim() : 'Asia/Jakarta';
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: candidate });
    return candidate;
  } catch {
    return 'Asia/Jakarta';
  }
}

/**
 * Returns the exact current local time in the selected region's timezone,
 * regardless of the player's browser/device timezone.
 */
export function getDinoyoNow(nowMs: number = Date.now(), timeZone?: string): DinoyoNow {
  const date = new Date(nowMs);
  const safeTz = resolveSafeTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const year = get('year');
  const month = get('month');
  const day = get('day');
  let hours = get('hour');
  if (hours === 24) hours = 0;
  const mins = get('minute');
  const seconds = get('second');
  const minutes = hours * 60 + mins;
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const timeText = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  return { minutes, hours, mins, seconds, dateKey, timeText };
}

export function parseHHMM(timeStr: string): number {
  const match = String(timeStr || '').match(/(\d{1,2}):(\d{2})/);
  if (!match) return -1;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1;
  return h * 60 + m;
}

export function getNextAdzan(
  minutes: number,
  schedule: PrayerSchedule
): { name: PrayerName; timeStr: string; minutesUntil: number } {
  for (const name of PRAYER_ORDER) {
    const pm = parseHHMM(schedule[name]);
    if (pm > minutes) {
      return { name, timeStr: schedule[name], minutesUntil: pm - minutes };
    }
  }
  const subuhM = parseHHMM(schedule.Subuh);
  return {
    name: 'Subuh',
    timeStr: schedule.Subuh,
    minutesUntil: Math.max(0, 24 * 60 - minutes + (subuhM >= 0 ? subuhM : 245)),
  };
}

export function getMatchingAdzan(minutes: number, schedule: PrayerSchedule): PrayerName | null {
  for (const name of PRAYER_ORDER) {
    const pm = parseHHMM(schedule[name]);
    if (pm >= 0 && pm === minutes) return name;
  }
  return null;
}

function cleanTiming(raw: unknown, fallback: string): string {
  const s = String(raw ?? '').trim();
  const match = s.match(/(\d{1,2}):(\d{2})/);
  if (!match) return fallback;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

export async function fetchDinoyoPrayerSchedule(
  coords?: RegionCoords,
  timeZone?: string
): Promise<PrayerSchedule> {
  const target = normalizeCoords(coords);
  const tz = timeZone || inferTimeZoneFromCoords(target.lat, target.lon);
  const { dateKey } = getDinoyoNow(Date.now(), tz);
  const cacheKey = `${PRAYER_CACHE_KEY}_${coordCacheSuffix(target)}`;
  try {
    const rawCache = localStorage.getItem(cacheKey);
    if (rawCache) {
      const parsed = JSON.parse(rawCache) as { dateKey?: string; schedule?: PrayerSchedule };
      if (parsed.dateKey === dateKey && parsed.schedule?.Subuh && parsed.schedule?.Maghrib) {
        return parsed.schedule;
      }
    }
  } catch {
    // ignore storage errors
  }

  try {
    const [yyyy, mm, dd] = dateKey.split('-');
    const url = `https://api.aladhan.com/v1/timings/${dd}-${mm}-${yyyy}?latitude=${target.lat}&longitude=${target.lon}&method=20`;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 7000);
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) throw new Error('adzan fetch failed');
    const json = (await res.json()) as { data?: { timings?: Record<string, string> } };
    const t = json?.data?.timings;
    if (!t) throw new Error('missing timings');
    const schedule: PrayerSchedule = {
      Subuh: cleanTiming(t.Fajr, FALLBACK_PRAYER_SCHEDULE.Subuh),
      Dzuhur: cleanTiming(t.Dhuhr, FALLBACK_PRAYER_SCHEDULE.Dzuhur),
      Ashar: cleanTiming(t.Asr, FALLBACK_PRAYER_SCHEDULE.Ashar),
      Maghrib: cleanTiming(t.Maghrib, FALLBACK_PRAYER_SCHEDULE.Maghrib),
      Isya: cleanTiming(t.Isha, FALLBACK_PRAYER_SCHEDULE.Isya),
    };
    try {
      localStorage.setItem(cacheKey, JSON.stringify({ dateKey, schedule }));
    } catch {
      // ignore
    }
    return schedule;
  } catch {
    return FALLBACK_PRAYER_SCHEDULE;
  }
}

export function classifyWmoWeather(
  code: number,
  rainMm: number,
  precipitationMm: number,
  cloudCover: number
): { condition: WeatherCondition; label: string } {
  const isStorm = code === 95 || code === 96 || code === 99;
  const isHeavyRain =
    code === 65 ||
    code === 67 ||
    code === 82 ||
    ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)
      ? rainMm >= 2.5 || precipitationMm >= 3.0
      : false);
  const isRainCode =
    (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
  const isRain = isRainCode || rainMm > 0.2 || precipitationMm > 0.2;

  if (isStorm) return { condition: 'deras', label: 'Hujan Petir' };
  if (isHeavyRain) return { condition: 'deras', label: 'Hujan Deras' };
  if (code >= 51 && code <= 57 && rainMm < 0.8 && precipitationMm < 1.0) {
    return { condition: 'hujan', label: 'Gerimis' };
  }
  if (isRain) return { condition: 'hujan', label: 'Hujan' };
  if (code === 45 || code === 48) return { condition: 'mendung', label: 'Berkabut' };
  if (code === 3 || cloudCover >= 80) return { condition: 'mendung', label: 'Mendung' };
  if (code === 2 || cloudCover >= 45) return { condition: 'mendung', label: 'Berawan' };
  if (code === 1) return { condition: 'cerah', label: 'Cerah Berawan' };
  return { condition: 'cerah', label: 'Cerah' };
}

export const OPEN_METEO_REFRESH_MS = 15 * 60 * 1000;

export const FALLBACK_WEATHER: WeatherInfo = {
  condition: 'cerah',
  label: 'Cerah Berawan',
  tempC: 27,
  humidity: 72,
  cloudCover: 35,
  rainMm: 0,
  precipitationMm: 0,
  windKmh: 8,
  weatherCode: 1,
  sunriseMinutes: 5 * 60 + 25,
  sunsetMinutes: 17 * 60 + 45,
  updatedAt: 0,
  live: false,
  timezone: 'Asia/Jakarta',
  tzLabel: 'WIB',
};

const lastWeatherByCoord = new Map<string, WeatherInfo>();

function parseIsoLocalMinutes(iso?: string): number | undefined {
  if (!iso || typeof iso !== 'string') return undefined;
  const timePart = iso.includes('T') ? iso.split('T')[1] : iso;
  const m = parseHHMM(timePart);
  return m >= 0 ? m : undefined;
}

export async function fetchDinoyoWeather(
  coords?: RegionCoords,
  options?: { forceRefresh?: boolean }
): Promise<WeatherInfo> {
  const target = normalizeCoords(coords);
  const suffix = coordCacheSuffix(target);
  const cacheKey = `${WEATHER_CACHE_KEY}_${suffix}`;

  let lastKnown: WeatherInfo | null = lastWeatherByCoord.get(suffix) ?? null;
  try {
    const rawCache = localStorage.getItem(cacheKey);
    if (rawCache) {
      const cached = JSON.parse(rawCache) as WeatherInfo;
      if (cached && cached.coordKey === suffix) {
        if (!lastKnown || (cached.updatedAt || 0) >= (lastKnown.updatedAt || 0)) {
          lastKnown = cached;
          lastWeatherByCoord.set(suffix, cached);
        }
        if (
          !options?.forceRefresh &&
          cached.live &&
          typeof cached.updatedAt === 'number' &&
          Date.now() - cached.updatedAt < OPEN_METEO_REFRESH_MS
        ) {
          return cached;
        }
      }
    }
  } catch {
    // ignore storage errors
  }

  const fallbackTz = inferTimeZoneFromCoords(target.lat, target.lon);
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${target.lat}&longitude=${target.lon}` +
      `&current=temperature_2m,relative_humidity_2m,weather_code,cloud_cover,precipitation,rain,wind_speed_10m` +
      `&daily=sunrise,sunset&timezone=auto`;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) throw new Error('weather fetch failed');
    const json = (await res.json()) as {
      timezone?: string;
      timezone_abbreviation?: string;
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        weather_code?: number;
        precipitation?: number;
        rain?: number;
        cloud_cover?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        sunrise?: string[];
        sunset?: string[];
      };
    };
    const cur = json?.current;
    if (!cur) throw new Error('missing current weather');

    const weatherCode = Number(cur.weather_code ?? 0);
    const rainMm = Number(cur.rain ?? 0);
    const precipitationMm = Number(cur.precipitation ?? 0);
    const cloudCover = Math.max(0, Math.min(100, Number(cur.cloud_cover ?? 0)));
    const { condition, label } = classifyWmoWeather(weatherCode, rainMm, precipitationMm, cloudCover);
    const timezone = resolveSafeTimeZone(json.timezone || fallbackTz);
    const tzLabel = getTimeZoneLabel(timezone, json.timezone_abbreviation);
    const sunriseIso = json.daily?.sunrise?.[0];
    const sunsetIso = json.daily?.sunset?.[0];
    const sunriseMinutes = parseIsoLocalMinutes(sunriseIso);
    const sunsetMinutes = parseIsoLocalMinutes(sunsetIso);

    const info: WeatherInfo = {
      condition,
      label,
      tempC: Math.round(Number(cur.temperature_2m ?? 27)),
      humidity: Math.round(Number(cur.relative_humidity_2m ?? 72)),
      cloudCover: Math.round(cloudCover),
      rainMm,
      precipitationMm,
      windKmh: Math.round(Number(cur.wind_speed_10m ?? 6)),
      weatherCode,
      ...(sunriseIso ? { sunriseIso } : {}),
      ...(sunsetIso ? { sunsetIso } : {}),
      ...(sunriseMinutes !== undefined ? { sunriseMinutes } : {}),
      ...(sunsetMinutes !== undefined ? { sunsetMinutes } : {}),
      updatedAt: Date.now(),
      live: true,
      timezone,
      tzLabel,
      coordKey: suffix,
    };

    lastWeatherByCoord.set(suffix, info);
    try {
      localStorage.setItem(cacheKey, JSON.stringify(info));
    } catch {
      // ignore storage quota errors
    }
    return info;
  } catch {
    if (lastKnown) {
      return {
        ...lastKnown,
        live: false,
      };
    }
    return {
      ...FALLBACK_WEATHER,
      timezone: fallbackTz,
      tzLabel: getTimeZoneLabel(fallbackTz),
      coordKey: suffix,
      updatedAt: Date.now(),
    };
  }
}

export interface TrafficScheduleInfo {
  level: 'sepi' | 'lancar' | 'ramai' | 'padat';
  label: string;
  densityRatio: number;
  speedFactor: number;
}

/**
 * Indonesian urban highway traffic estimation based on the chosen region's local time of day
 * and real-world weather condition:
 * - 06:30–08:30: Rush hour pagi (berangkat sekolah/kuliah/kerja) -> padat merayap
 * - 12:00–13:30: Jam makan siang -> ramai
 * - 16:00–18:30: Rush hour sore (pulang kerja/kuliah) -> padat merayap
 * - 19:00–22:00: Malam santai -> sedang
 * - 22:00–05:30: Larut malam / subuh -> sepi & lancar
 */
export function getTrafficScheduleInfo(
  minutes: number,
  weatherCondition?: WeatherCondition
): TrafficScheduleInfo {
  const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const isRain = weatherCondition === 'hujan' || weatherCondition === 'deras';
  const weatherSlow = weatherCondition === 'deras' ? 0.78 : weatherCondition === 'hujan' ? 0.88 : 1.0;

  let base: TrafficScheduleInfo;
  if (m >= 390 && m <= 510) {
    base = { level: 'padat', label: isRain ? 'Padat · Hujan' : 'Macet Pagi', densityRatio: 1.0, speedFactor: 0.68 };
  } else if (m >= 960 && m <= 1110) {
    base = { level: 'padat', label: isRain ? 'Padat · Hujan' : 'Macet Sore', densityRatio: 1.0, speedFactor: 0.65 };
  } else if (m >= 720 && m <= 810) {
    base = {
      level: isRain ? 'padat' : 'ramai',
      label: isRain ? 'Ramai · Hujan' : 'Ramai Siang',
      densityRatio: isRain ? 0.88 : 0.72,
      speedFactor: 0.85,
    };
  } else if (m >= 1140 && m <= 1320) {
    base = { level: 'lancar', label: 'Malam Ramai', densityRatio: 0.58, speedFactor: 0.95 };
  } else if (m >= 1320 || m < 330) {
    base = { level: 'sepi', label: 'Jalan Sepi', densityRatio: 0.28, speedFactor: 1.18 };
  } else {
    base = { level: 'lancar', label: isRain ? 'Lancar · Licin' : 'Lancar', densityRatio: 0.5, speedFactor: 1.0 };
  }

  return {
    ...base,
    speedFactor: Number((base.speedFactor * weatherSlow).toFixed(2)),
  };
}


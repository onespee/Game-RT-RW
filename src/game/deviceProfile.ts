import type { GraphicsQuality } from './types';

export const GRAPHICS_QUALITY_STORAGE_KEY = 'oyi_graphics_quality_v1';

export interface GpuProbeResult {
  gpu: string;
  isSoftwareGl: boolean;
  maxTextureSize: number;
}

export interface DeviceGraphicsProfile {
  isMobile: boolean;
  isLowRamMobile: boolean;
  deviceMemoryGb: number | null;
  hardwareConcurrency: number | null;
  gpuRenderer: string;
  isSoftwareGl: boolean;
  maxTextureSize: number;
  reason: string | null;
}

// Entry-level mobile GPUs commonly paired with 2–3 GB RAM Android phones
// (e.g., Helio P22/P35/G35 PowerVR GE8320, Unisoc IMG8322, Snapdragon 439/450/460/662 Adreno 505/506/610).
// Intentionally excludes mid/high GPUs found on 6 GB+ phones (Adreno 618+, Mali-G57+, Apple GPU, etc.).
const WEAK_MOBILE_GPU_RE =
  /PowerVR\s*(GE8|GX|SGX|Rogue)|IMG8|Mali-(4|T\d|G31|G51|G52)\b|Adreno\s*\(TM\)\s*(30[4568]|405|50[45689]|51[02]|610)\b|Spreadtrum|Unisoc/i;

const SOFTWARE_GL_RE = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;

let cachedGpuProbe: GpuProbeResult | null = null;
let cachedProfile: DeviceGraphicsProfile | null = null;

export function probeGpuOnce(): GpuProbeResult {
  if (cachedGpuProbe) return cachedGpuProbe;
  if (typeof document === 'undefined') {
    cachedGpuProbe = { gpu: '', isSoftwareGl: false, maxTextureSize: 4096 };
    return cachedGpuProbe;
  }

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedGpuProbe = { gpu: 'no-webgl', isSoftwareGl: true, maxTextureSize: 2048 };
      return cachedGpuProbe;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    const rawMaxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE));
    const maxTextureSize = Number.isFinite(rawMaxTex) && rawMaxTex > 0 ? rawMaxTex : 4096;
    const isSoftwareGl = SOFTWARE_GL_RE.test(gpu);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedGpuProbe = { gpu, isSoftwareGl, maxTextureSize };
  } catch {
    cachedGpuProbe = { gpu: '', isSoftwareGl: false, maxTextureSize: 4096 };
  }
  return cachedGpuProbe;
}

export function detectDeviceGraphicsProfile(): DeviceGraphicsProfile {
  if (cachedProfile) return cachedProfile;

  if (typeof window === 'undefined') {
    cachedProfile = {
      isMobile: false,
      isLowRamMobile: false,
      deviceMemoryGb: null,
      hardwareConcurrency: null,
      gpuRenderer: '',
      isSoftwareGl: false,
      maxTextureSize: 4096,
      reason: null,
    };
    return cachedProfile;
  }

  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const smallViewport = Math.min(window.innerWidth || 9999, window.innerHeight || 9999) < 820;
  const isMobile = coarse || smallViewport;

  const nav = navigator as Navigator & { deviceMemory?: number };
  const deviceMemoryGb =
    typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)
      ? nav.deviceMemory
      : null;
  const hardwareConcurrency =
    typeof nav.hardwareConcurrency === 'number' && Number.isFinite(nav.hardwareConcurrency)
      ? nav.hardwareConcurrency
      : null;

  const probe = probeGpuOnce();
  const isWeakGpu = WEAK_MOBILE_GPU_RE.test(probe.gpu);

  let isLowRamMobile = false;
  let reason: string | null = null;

  if (isMobile) {
    // 1. Explicitly <= 3 GB RAM (Chrome reports 0.25/0.5/1/2 for 3 GB devices on Android 12)
    if (deviceMemoryGb !== null && deviceMemoryGb <= 3) {
      isLowRamMobile = true;
      reason = `RAM ${deviceMemoryGb} GB`;
    } else if (
      // 2. Chrome sometimes rounds 3 GB up to 4; also verify weak CPU/GPU so 6 GB phones aren't affected
      deviceMemoryGb !== null &&
      deviceMemoryGb <= 4 &&
      ((hardwareConcurrency !== null && hardwareConcurrency <= 4) ||
        isWeakGpu ||
        probe.maxTextureSize <= 4096)
    ) {
      isLowRamMobile = true;
      reason = 'RAM ≤ 4 GB & GPU ringan';
    } else if (
      // 3. Browser hides deviceMemory (e.g. Firefox/older WebView), only downgrade if CPU & GPU are both entry-level
      deviceMemoryGb === null &&
      isWeakGpu &&
      hardwareConcurrency !== null &&
      hardwareConcurrency <= 4
    ) {
      isLowRamMobile = true;
      reason = 'CPU & GPU ringan';
    }
  }

  cachedProfile = {
    isMobile,
    isLowRamMobile,
    deviceMemoryGb,
    hardwareConcurrency,
    gpuRenderer: probe.gpu,
    isSoftwareGl: probe.isSoftwareGl,
    maxTextureSize: probe.maxTextureSize,
    reason,
  };
  return cachedProfile;
}

export function getSavedGraphicsQuality(): GraphicsQuality | null {
  try {
    const saved = localStorage.getItem(GRAPHICS_QUALITY_STORAGE_KEY);
    if (saved === 'rendah' || saved === 'sedang' || saved === 'tinggi') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function getDefaultGraphicsQuality(): {
  quality: GraphicsQuality;
  autoLowRam: boolean;
  profile: DeviceGraphicsProfile;
} {
  const profile = detectDeviceGraphicsProfile();
  const saved = getSavedGraphicsQuality();
  if (saved) {
    return { quality: saved, autoLowRam: false, profile };
  }
  if (profile.isLowRamMobile) {
    return { quality: 'rendah', autoLowRam: true, profile };
  }
  return { quality: profile.isMobile ? 'sedang' : 'tinggi', autoLowRam: false, profile };
}

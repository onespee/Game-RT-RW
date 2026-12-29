import * as THREE from 'three';

export interface SkyDomeHandle {
  mesh: THREE.Mesh;
  uniforms: {
    uZenithColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uGroundColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uCloudColor: { value: THREE.Color };
    uCloudShadowColor: { value: THREE.Color };
    uCloudCoverage: { value: number };
    uNightFactor: { value: number };
    uRainFactor: { value: number };
    uTime: { value: number };
  };
  dispose: () => void;
}

/**
 * Procedural HDRI-like Sky Dome with Rayleigh/Mie horizon gradient,
 * glowing solar/lunar disc, drifting sunlit/storm cumulus clouds,
 * twinkling night stars, and smooth horizon blending into fog.
 */
export function createSkyDome(): SkyDomeHandle {
  const uniforms = {
    uZenithColor: { value: new THREE.Color('#2d6da8') },
    uHorizonColor: { value: new THREE.Color('#a7d5ec') },
    uGroundColor: { value: new THREE.Color('#4d5e48') },
    uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.35).normalize() },
    uSunColor: { value: new THREE.Color('#fff4d4') },
    uCloudColor: { value: new THREE.Color('#ffffff') },
    uCloudShadowColor: { value: new THREE.Color('#8ea9c4') },
    uCloudCoverage: { value: 0.48 },
    uNightFactor: { value: 0 },
    uRainFactor: { value: 0 },
    uTime: { value: 0 },
  };

  const geo = new THREE.SphereGeometry(680, 32, 20);
  const mat = new THREE.ShaderMaterial({
    name: 'KampungSkyDome',
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uCloudColor;
      uniform vec3 uCloudShadowColor;
      uniform float uCloudCoverage;
      uniform float uNightFactor;
      uniform float uRainFactor;
      uniform float uTime;

      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float s = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          s += a * vnoise(p);
          p = rot * p * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return s;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = dir.y;

        // Atmospheric Rayleigh gradient above horizon, soft ground bounce below
        float horizonBlend = pow(1.0 - clamp(elev, 0.0, 1.0), 2.15);
        vec3 skyCol = mix(uZenithColor, uHorizonColor, horizonBlend);
        if (elev < 0.0) {
          float g = clamp(-elev * 5.0, 0.0, 1.0);
          skyCol = mix(uHorizonColor, uGroundColor, g);
        }

        // Solar Mie glow + crisp disc (fades cleanly behind rain/clouds)
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float clearFactor = 1.0 - uRainFactor * 0.78;
        float mieHalo = pow(sunDot, 10.0) * 0.34 * clearFactor;
        float sunTight = pow(sunDot, 220.0) * 1.45 * clearFactor * (1.0 - uNightFactor * 0.5);
        float sunCore = smoothstep(0.9985, 0.9994, sunDot) * (1.0 - uNightFactor * 0.25) * clearFactor;
        skyCol += uSunColor * (mieHalo + sunTight + sunCore * 2.2) * smoothstep(-0.08, 0.08, elev);

        // Twinkling night stars & faint galactic band
        if (uNightFactor > 0.05 && elev > 0.02) {
          vec2 starUv = floor((dir.xz / (elev + 0.35)) * 115.0);
          float starSeed = hash21(starUv);
          if (starSeed > 0.9968) {
            float twinkle = 0.68 + 0.32 * sin(uTime * 1.9 + starSeed * 628.0);
            float vis = smoothstep(0.06, 0.34, elev) * uNightFactor * (1.0 - uRainFactor * 0.94);
            skyCol += vec3(0.86, 0.92, 1.0) * twinkle * vis * (0.28 + (starSeed - 0.9968) * 60.0);
          }
        }

        // Soft drifting cumulus clouds projected onto virtual dome layer
        if (elev > 0.015) {
          vec2 cloudUv = dir.xz / (elev + 0.22);
          vec2 drift = vec2(uTime * 0.012, uTime * 0.005);
          float c1 = fbm(cloudUv * 1.1 + drift);
          float c2 = fbm(cloudUv * 2.4 - drift * 0.6 + vec2(4.1, 1.9));
          float density = smoothstep(1.0 - uCloudCoverage, 1.0 - uCloudCoverage + 0.34, c1 * 0.72 + c2 * 0.38);
          float lit = smoothstep(0.32, 0.78, c2 + sunDot * 0.28);
          vec3 cloudCol = mix(uCloudShadowColor, uCloudColor, lit);
          // Warm silver-lining glow near sun
          cloudCol += uSunColor * pow(sunDot, 5.0) * 0.28 * clearFactor * (1.0 - uNightFactor * 0.75);
          float horizonFade = smoothstep(0.015, 0.22, elev);
          skyCol = mix(skyCol, cloudCol, density * horizonFade * (0.55 + uRainFactor * 0.35));
        }

        // Gentle warm/cool horizon mist veil so distant geometry dissolves softly
        float fogBand = exp(-abs(elev) * 9.5) * 0.28;
        skyCol = mix(skyCol, uHorizonColor, fogBand);

        gl_FragColor = vec4(skyCol, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ProceduralSkyDome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;

  return {
    mesh,
    uniforms,
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Generates a lightweight PMREM environment cube texture directly from a
 * sky-matched hemisphere & sun-panel studio rig so glass, river water, vehicles,
 * and wet asphalt genuinely reflect the current time of day & weather!
 */
export function buildSkyEnvironmentTexture(
  pmrem: THREE.PMREMGenerator,
  zenith: THREE.Color,
  horizon: THREE.Color,
  ground: THREE.Color,
  sunColor: THREE.Color,
  sunIntensity: number,
  sunDir?: THREE.Vector3
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();

  const domeGeo = new THREE.SphereGeometry(20, 16, 10);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: { value: zenith },
      uMid: { value: horizon },
      uBot: { value: ground },
    },
    vertexShader: /* glsl */ `
      varying float vY;
      void main() {
        vY = normalize(position).y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBot;
      varying float vY;
      void main() {
        vec3 col = vY >= 0.0
          ? mix(uMid, uTop, pow(vY, 0.7))
          : mix(uMid, uBot, clamp(-vY * 2.2, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Bright sun/moon specular panel aligned with the actual sun direction for crisp wet-road & glass highlights
  const sunPanelGeo = new THREE.PlaneGeometry(5.5, 5.5);
  const sunPanelMat = new THREE.MeshBasicMaterial({
    color: sunColor.clone().multiplyScalar(Math.max(0.45, sunIntensity * 1.15)),
    side: THREE.DoubleSide,
  });
  const sunPanel = new THREE.Mesh(sunPanelGeo, sunPanelMat);
  if (sunDir && sunDir.lengthSq() > 0.001) {
    sunPanel.position.copy(sunDir).normalize().multiplyScalar(15);
    if (sunPanel.position.y < 3.5) sunPanel.position.y = 3.5;
  } else {
    sunPanel.position.set(8, 12, 6);
  }
  sunPanel.lookAt(0, 0, 0);
  envScene.add(sunPanel);

  // Subtle opposite cool sky fill panel so shaded metals keep rich sheen
  const fillPanelGeo = new THREE.PlaneGeometry(9, 6);
  const fillPanelMat = new THREE.MeshBasicMaterial({
    color: horizon.clone().multiplyScalar(0.95),
    side: THREE.DoubleSide,
  });
  const fillPanel = new THREE.Mesh(fillPanelGeo, fillPanelMat);
  fillPanel.position.set(-sunPanel.position.x * 0.7, 7, -sunPanel.position.z * 0.7);
  fillPanel.lookAt(0, 0, 0);
  envScene.add(fillPanel);

  const rt = pmrem.fromScene(envScene, 0.035);

  domeGeo.dispose();
  domeMat.dispose();
  sunPanelGeo.dispose();
  sunPanelMat.dispose();
  fillPanelGeo.dispose();
  fillPanelMat.dispose();

  return rt;
}

export interface AtmosphereParticlesHandle {
  points: THREE.Points;
  update: (
    elapsed: number,
    dt: number,
    playerX: number,
    playerZ: number,
    nightFactor: number,
    isRain: boolean,
    isOvercast: boolean
  ) => void;
  dispose: () => void;
}

/**
 * Floating ambient dust motes (day/golden-hour), pulsing fireflies (night),
 * and gentle drifting mist puffs (rain). Pre-allocated arrays, zero GC in tick.
 */
export function createAtmosphereParticles(count = 24): AtmosphereParticlesHandle {
  const positions = new Float32Array(count * 3);
  const baseOffsets = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);

  const radius = 36;
  for (let i = 0; i < count; i++) {
    const ox = (Math.random() - 0.5) * radius * 2;
    const oy = 0.45 + Math.random() * 3.4;
    const oz = (Math.random() - 0.5) * radius * 2;
    baseOffsets[i * 3] = ox;
    baseOffsets[i * 3 + 1] = oy;
    baseOffsets[i * 3 + 2] = oz;
    positions[i * 3] = ox;
    positions[i * 3 + 1] = oy;
    positions[i * 3 + 2] = oz;
    phases[i] = Math.random() * Math.PI * 2;
    speeds[i] = 0.35 + Math.random() * 0.65;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  // Soft glowing radial particle sprite (zero external 404s)
  const spriteC = document.createElement('canvas');
  spriteC.width = 64;
  spriteC.height = 64;
  const sCtx = spriteC.getContext('2d')!;
  const grad = sCtx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,248,220,0.72)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 64, 64);
  const spriteTex = new THREE.CanvasTexture(spriteC);
  spriteTex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.PointsMaterial({
    map: spriteTex,
    color: new THREE.Color('#fff1c7'),
    size: 0.12,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'AtmosphereParticles';
  points.frustumCulled = false;

  const dayCol = new THREE.Color('#fff0c4');
  const fireflyCol = new THREE.Color('#c8ff78');
  const mistCol = new THREE.Color('#cbd5e1');
  const tmpCol = new THREE.Color();

  return {
    points,
    update(elapsed, dt, playerX, playerZ, nightFactor, isRain, isOvercast) {
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const driftScale = isRain ? 2.4 : 1.0;

      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        const ph = phases[i];
        const sp = speeds[i];
        // Wrap smoothly around player camera neighborhood
        let lx = baseOffsets[idx] + elapsed * 0.22 * sp * driftScale;
        lx = ((((lx % (radius * 2)) + radius * 2) % (radius * 2)) - radius);
        const lz = baseOffsets[idx + 2] + Math.cos(elapsed * 0.35 * sp + ph) * 1.1;
        const ly = baseOffsets[idx + 1] + Math.sin(elapsed * 0.7 * sp + ph) * (isRain ? 0.25 : 0.6);

        arr[idx] = playerX + lx;
        arr[idx + 1] = Math.max(0.35, ly);
        arr[idx + 2] = playerZ + lz;
      }
      posAttr.needsUpdate = true;

      if (isRain) {
        tmpCol.copy(mistCol);
        mat.size = THREE.MathUtils.lerp(mat.size, 0.34, Math.min(1, dt * 2.5));
        mat.opacity = THREE.MathUtils.lerp(mat.opacity, 0.12, Math.min(1, dt * 2.5));
      } else if (nightFactor > 0.4) {
        tmpCol.copy(fireflyCol);
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.4);
        mat.size = THREE.MathUtils.lerp(mat.size, 0.13 + pulse * 0.03, Math.min(1, dt * 3));
        mat.opacity = THREE.MathUtils.lerp(mat.opacity, 0.24 * nightFactor + 0.08 * pulse, Math.min(1, dt * 2.5));
      } else {
        tmpCol.copy(dayCol);
        mat.size = THREE.MathUtils.lerp(mat.size, 0.11, Math.min(1, dt * 2.5));
        const targetOp = isOvercast ? 0.06 : 0.12;
        mat.opacity = THREE.MathUtils.lerp(mat.opacity, targetOp, Math.min(1, dt * 2.5));
      }
      mat.color.lerp(tmpCol, Math.min(1, dt * 3));
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      spriteTex.dispose();
    },
  };
}

/**
 * Filmic linear-safe Color Grading + subtle vignette + whisper anti-banding grain
 * ShaderPass tailored to Kampung Dinoyo's day / golden-hour / night / rain mood.
 */
export const ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1.12 },
    uContrast: { value: 1.06 },
    uTint: { value: new THREE.Color('#fffdf7') },
    uShadowTint: { value: new THREE.Color('#132234') },
    uShadowStrength: { value: 0.05 },
    uVignette: { value: 0.22 },
    uTime: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uSaturation;
    uniform float uContrast;
    uniform vec3 uTint;
    uniform vec3 uShadowTint;
    uniform float uShadowStrength;
    uniform float uVignette;
    uniform float uTime;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = max(texel.rgb, vec3(0.0));

      // Gentle saturation boost / rain desaturation
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Soft highlight tint & subtle shadow color grading (e.g. cool teal night shadows)
      float shadowMask = 1.0 - smoothstep(0.02, 0.36, luma);
      col += uShadowTint * shadowMask * uShadowStrength;
      col *= uTint;

      // Balanced midtone contrast pivot
      col = clamp((col - 0.18) * uContrast + 0.18, vec3(0.0), vec3(8.0));

      // Soft cinematic vignette
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - smoothstep(0.32, 0.85, dot(centered, centered) * 2.1) * uVignette;
      col *= vig;

      // Ultra-subtle filmic dither to prevent banding in smooth sky gradients
      float dither = (hash12(vUv * 512.0 + fract(uTime * 0.37)) - 0.5) * 0.0055;
      col = max(col + dither, vec3(0.0));

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

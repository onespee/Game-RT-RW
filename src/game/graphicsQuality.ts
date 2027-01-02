import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ColorGradeShader } from './atmosphere';
import type { GraphicsQuality } from './types';

export interface PerfDebugStats {
  fps: number;
  frameMs: number;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  pixelRatio: number;
  usingComposer: boolean;
}

const _gradeTintDay = new THREE.Color('#fffdf8');
const _gradeTintEvening = new THREE.Color('#ffe8cf');
const _gradeTintRain = new THREE.Color('#e2ebf5');
const _gradeTintNight = new THREE.Color('#e4eeff');
const _gradeTintTmp = new THREE.Color();
const _gradeShadowDay = new THREE.Color('#132234');
const _gradeShadowNight = new THREE.Color('#142c47');
const _gradeShadowTmp = new THREE.Color();

export interface GraphicsQualityHost {
  isSoftwareGl: boolean;
  isMobileDevice: boolean;
  isLowRamMobile: boolean;
  initialQuality: GraphicsQuality;
  manualQualityLocked?: boolean;
  initialShadowMapRes: number;
  initialShadowFrustumHalf: number;
  container: HTMLElement;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sunLight: THREE.DirectionalLight;
  getTreeSystem: () => {
    setLodConfig: (cfg: { nearDist: number; farDist: number; castShadow: boolean }) => void;
  };
  getGardenSystem: () => {
    setConfig: (cfg: { maxDist: number; densityRatio: number }) => void;
  };
  getLitterSystem: () => {
    setConfig: (cfg: { maxDist: number; densityRatio: number }) => void;
  };
  getGrassTuftState: () => {
    maxCount: number;
    instA: THREE.InstancedMesh | null;
    instB: THREE.InstancedMesh | null;
  };
  getRainState: () => {
    lines: THREE.LineSegments | null;
    totalCount: number;
  };
  isDofEnabled: () => boolean;
  isCharPreview: () => boolean;
  onResize: () => void;
  onFpsUpdate?: (fps: number) => void;
  onPerfStats?: (stats: PerfDebugStats | null) => void;
  onGraphicsQualityAutoChange?: (quality: GraphicsQuality) => void;
}

/**
 * Manages graphics quality presets, shadow map resolution, LOD distance,
 * post-processing (DoF, bloom, color grading), adaptive pixel ratio,
 * automatic FPS-based preset downgrade, and perf debug telemetry.
 */
export class GraphicsQualityController {
  private host: GraphicsQualityHost;
  public graphicsQuality: GraphicsQuality;
  public lodDistance = 145;
  public shadowFrustumHalf: number;
  public shadowMapRes: number;
  private pixelRatioScale = 1;
  private emaFrameMs = 16.6;
  private perfBadAccum = 0;
  private perfGoodAccum = 0;
  private perfCooldown = 2.0;
  private fpsAccumTime = 0;
  private fpsAccumFrames = 0;
  private prevPerfDebug = false;
  private perfDebugTimer = 0;
  private perfDebugAccumTime = 0;
  private perfDebugAccumFrames = 0;
  private lowFpsDowngradeAccum = 0;
  private lowFpsDowngradeCooldown = 6.0;
  private manualQualityLocked: boolean;
  private composer: EffectComposer | null = null;
  private bokehPass: BokehPass | null = null;
  private dofFocusCurrent = 11.5;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;

  constructor(host: GraphicsQualityHost) {
    this.host = host;
    this.graphicsQuality = host.initialQuality;
    this.manualQualityLocked = Boolean(host.manualQualityLocked);
    this.shadowMapRes = host.initialShadowMapRes;
    this.shadowFrustumHalf = host.initialShadowFrustumHalf;
  }

  public shouldUsePostProcessing(quality: GraphicsQuality): boolean {
    if (this.host.isSoftwareGl) return false;
    if (this.host.isDofEnabled()) return true;
    return quality !== 'rendah' && (quality === 'tinggi' || !this.host.isMobileDevice);
  }

  public ensurePostProcessing(): void {
    if (this.composer || this.host.isSoftwareGl) return;
    const cw = this.host.container.clientWidth || window.innerWidth || 390;
    const ch = this.host.container.clientHeight || window.innerHeight || 720;
    const composer = new EffectComposer(this.host.renderer);
    composer.setPixelRatio(this.getTargetPixelRatio());
    composer.setSize(cw, ch);
    composer.addPass(new RenderPass(this.host.scene, this.host.camera));

    // Optional Depth of Field (disabled by default to keep mobile FPS smooth)
    const bokehPass = new BokehPass(this.host.scene, this.host.camera, {
      focus: 11.5,
      aperture: 0.00018,
      maxblur: 0.006,
    });
    bokehPass.enabled = Boolean(this.host.isDofEnabled());
    composer.addPass(bokehPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(96, Math.floor(cw * 0.35)), Math.max(96, Math.floor(ch * 0.35))),
      0.16,
      0.42,
      0.88
    );
    composer.addPass(bloomPass);

    const gradePass = new ShaderPass(ColorGradeShader);
    composer.addPass(gradePass);
    composer.addPass(new OutputPass());

    this.composer = composer;
    this.bokehPass = bokehPass;
    this.bloomPass = bloomPass;
    this.gradePass = gradePass;
  }

  public setDofEnabled(enabled: boolean): void {
    if (enabled && !this.host.isSoftwareGl) {
      this.ensurePostProcessing();
    }
    if (this.bokehPass) {
      this.bokehPass.enabled = Boolean(enabled);
    }
  }

  public getTargetPixelRatio(): number {
    if (this.host.isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    const cap =
      this.graphicsQuality === 'rendah'
        ? this.host.isLowRamMobile
          ? 0.85
          : 1.0
        : this.graphicsQuality === 'sedang'
          ? 1.5
          : 2.0;
    return Math.min(2.0, Math.max(0.75, Math.min(dpr, cap) * this.pixelRatioScale));
  }

  public resizePostProcessing(w: number, h: number, clampedPr: number): void {
    if (this.composer) {
      this.composer.setPixelRatio(clampedPr);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(96, Math.floor(w * 0.35)),
        Math.max(96, Math.floor(h * 0.35))
      );
    }
  }

  public setGraphicsQuality(quality: GraphicsQuality, isManual = false): void {
    if (isManual) {
      this.manualQualityLocked = true;
      this.emaFrameMs = 16.6;
      this.lowFpsDowngradeAccum = 0;
      this.lowFpsDowngradeCooldown = 6.0;
    }
    if (this.graphicsQuality === quality) return;
    this.graphicsQuality = quality;
    this.pixelRatioScale = 1.0;
    this.lowFpsDowngradeAccum = 0;
    this.lowFpsDowngradeCooldown = 6.0;
    this.applyGraphicsQuality(quality);
  }

  public applyGraphicsQuality(quality: GraphicsQuality): void {
    const useShadows = !this.host.isSoftwareGl && quality !== 'rendah';
    this.host.renderer.shadowMap.enabled = useShadows;
    this.host.sunLight.castShadow = useShadows;
    if (useShadows) {
      const nextRes =
        quality === 'tinggi'
          ? this.host.isMobileDevice
            ? 1536
            : 2048
          : 1024;
      const nextHalf =
        quality === 'tinggi'
          ? this.host.isMobileDevice
            ? 46
            : 58
          : 38;
      if (nextRes !== this.shadowMapRes || nextHalf !== this.shadowFrustumHalf) {
        this.shadowMapRes = nextRes;
        this.shadowFrustumHalf = nextHalf;
        this.host.sunLight.shadow.mapSize.set(nextRes, nextRes);
        this.host.sunLight.shadow.camera.left = -nextHalf;
        this.host.sunLight.shadow.camera.right = nextHalf;
        this.host.sunLight.shadow.camera.top = nextHalf;
        this.host.sunLight.shadow.camera.bottom = -nextHalf;
        this.host.sunLight.shadow.camera.updateProjectionMatrix();
        this.host.sunLight.shadow.map?.dispose();
        this.host.sunLight.shadow.map = null;
      }
    }
    this.host.renderer.shadowMap.needsUpdate = true;
    const ultraLight = this.host.isLowRamMobile && quality === 'rendah';
    this.lodDistance = ultraLight ? 72 : quality === 'rendah' ? 95 : quality === 'sedang' ? 145 : 220;

    if (this.shouldUsePostProcessing(quality)) {
      this.ensurePostProcessing();
    }

    // Sync Tree, Garden (<= 30m), and Litter (<= 40m) LOD, density, distance, and shadow casting
    this.host.getTreeSystem().setLodConfig({
      nearDist: ultraLight ? 20 : quality === 'rendah' ? 28 : quality === 'sedang' ? 40 : 56,
      farDist: ultraLight ? 72 : quality === 'rendah' ? 95 : quality === 'sedang' ? 145 : 185,
      castShadow: useShadows,
    });
    this.host.getGardenSystem().setConfig({
      maxDist: ultraLight ? 14 : quality === 'rendah' ? 20 : quality === 'sedang' ? 26 : 30,
      densityRatio: ultraLight ? 0.25 : quality === 'rendah' ? 0.45 : quality === 'sedang' ? 0.75 : 1.0,
    });
    this.host.getLitterSystem().setConfig({
      maxDist: ultraLight ? 18 : quality === 'rendah' ? 25 : quality === 'sedang' ? 32 : 40,
      densityRatio: ultraLight ? 0.25 : quality === 'rendah' ? 0.5 : quality === 'sedang' ? 0.8 : 1.0,
    });

    // Scale instanced grass tufts count smoothly with zero rebuild (legacy fallback if present)
    const grass = this.host.getGrassTuftState();
    if (grass.maxCount > 0) {
      const ratio = quality === 'rendah' ? 0.3 : quality === 'sedang' ? 0.65 : 1.0;
      const nextCount = Math.max(0, Math.round(grass.maxCount * ratio));
      if (grass.instA) grass.instA.count = nextCount;
      if (grass.instB) grass.instB.count = nextCount;
    }

    // Scale rain streak draw count
    const rain = this.host.getRainState();
    if (rain.lines && rain.totalCount > 0) {
      const ratio = quality === 'rendah' ? 0.42 : quality === 'sedang' ? 0.72 : 1.0;
      rain.lines.geometry.setDrawRange(0, Math.max(20, Math.round(rain.totalCount * ratio)) * 2);
    }

    const pr = this.getTargetPixelRatio();
    this.host.renderer.setPixelRatio(pr);
    if (this.composer) {
      this.composer.setPixelRatio(pr);
    }
    this.host.onResize();
  }

  public updateGradingAndBloom(
    dt: number,
    elapsed: number,
    isRain: boolean,
    isOvercast: boolean,
    nightFactor: number,
    eveningFactor: number,
    targetRain: number
  ): void {
    // Sync subtle bloom & cinematic color grading
    if (this.bloomPass) {
      const targetStrength = isRain
        ? 0.28 + nightFactor * 0.12
        : 0.14 + nightFactor * 0.22 + eveningFactor * 0.08;
      this.bloomPass.strength = THREE.MathUtils.lerp(
        this.bloomPass.strength,
        targetStrength,
        Math.min(1, dt * 2.5)
      );
    }
    if (this.gradePass) {
      const gu = this.gradePass.uniforms;
      _gradeTintTmp.copy(_gradeTintDay);
      if (isRain) {
        _gradeTintTmp.lerp(_gradeTintRain, 0.85);
      } else if (nightFactor > 0.35) {
        _gradeTintTmp.lerp(_gradeTintNight, nightFactor * 0.7);
      } else if (eveningFactor > 0.1) {
        _gradeTintTmp.lerp(_gradeTintEvening, eveningFactor * 0.8);
      }
      _gradeShadowTmp.copy(_gradeShadowDay).lerp(_gradeShadowNight, nightFactor);
      (gu.uTint.value as THREE.Color).lerp(_gradeTintTmp, Math.min(1, dt * 2.5));
      (gu.uShadowTint.value as THREE.Color).lerp(_gradeShadowTmp, Math.min(1, dt * 2.5));
      gu.uShadowStrength.value = THREE.MathUtils.lerp(0.04, 0.11, nightFactor);
      gu.uSaturation.value = THREE.MathUtils.lerp(
        gu.uSaturation.value,
        isRain ? 0.94 : isOvercast ? 1.0 : 1.13 + eveningFactor * 0.06,
        Math.min(1, dt * 2.0)
      );
      gu.uContrast.value = THREE.MathUtils.lerp(
        gu.uContrast.value,
        isRain ? 1.08 : 1.06 + nightFactor * 0.04,
        Math.min(1, dt * 2.0)
      );
      gu.uVignette.value = THREE.MathUtils.lerp(0.19, 0.3, Math.max(nightFactor, targetRain * 0.6));
      gu.uTime.value = elapsed;
    }
  }

  public updateFrameMetrics(rawDt: number): void {
    // Lightweight FPS emitter (~2x/sec) for graphics settings / performance readout
    this.fpsAccumTime += rawDt;
    this.fpsAccumFrames += 1;
    if (this.fpsAccumTime >= 0.5) {
      const fps = Math.max(1, Math.min(144, Math.round(this.fpsAccumFrames / this.fpsAccumTime)));
      this.fpsAccumTime = 0;
      this.fpsAccumFrames = 0;
      this.host.onFpsUpdate?.(fps);
    }

    // Quiet adaptive pixel-ratio governor for smooth FPS on lower-end phones
    if (!this.host.isSoftwareGl && document.visibilityState === 'visible' && rawDt > 0.002 && rawDt < 0.25) {
      const frameMs = rawDt * 1000;
      this.emaFrameMs = this.emaFrameMs * 0.92 + frameMs * 0.08;
      if (this.perfCooldown > 0) {
        this.perfCooldown -= rawDt;
      } else {
        if (this.emaFrameMs > 29) {
          this.perfBadAccum += rawDt;
          this.perfGoodAccum = 0;
        } else if (this.emaFrameMs < 18.5) {
          this.perfGoodAccum += rawDt;
          this.perfBadAccum = 0;
        } else {
          this.perfBadAccum = Math.max(0, this.perfBadAccum - rawDt * 0.5);
          this.perfGoodAccum = Math.max(0, this.perfGoodAccum - rawDt * 0.5);
        }

        const minScale = this.graphicsQuality === 'rendah' ? 0.72 : this.host.isMobileDevice ? 0.76 : 0.82;
        let nextScale = this.pixelRatioScale;
        if (this.perfBadAccum >= 2.0 && this.pixelRatioScale > minScale) {
          nextScale = Math.max(minScale, this.pixelRatioScale - 0.12);
          this.perfBadAccum = 0;
          this.perfCooldown = 3.5;
        } else if (this.perfGoodAccum >= 4.5 && this.pixelRatioScale < 1.0) {
          nextScale = Math.min(1.0, this.pixelRatioScale + 0.1);
          this.perfGoodAccum = 0;
          this.perfCooldown = 4.0;
        }
        if (Math.abs(nextScale - this.pixelRatioScale) > 0.01) {
          this.pixelRatioScale = nextScale;
          const pr = this.getTargetPixelRatio();
          this.host.renderer.setPixelRatio(pr);
          if (this.composer) this.composer.setPixelRatio(pr);
        }
      }

      // Auto-downgrade graphics preset if sustained FPS stays below 25 (frameMs > 40ms)
      if (this.lowFpsDowngradeCooldown > 0) {
        this.lowFpsDowngradeCooldown -= rawDt;
        this.lowFpsDowngradeAccum = 0;
      } else if (!this.manualQualityLocked && this.graphicsQuality !== 'rendah') {
        if (this.emaFrameMs > 40) {
          this.lowFpsDowngradeAccum += rawDt;
          if (this.lowFpsDowngradeAccum >= 3.5) {
            const nextQuality: GraphicsQuality =
              this.graphicsQuality === 'tinggi' ? 'sedang' : 'rendah';
            this.setGraphicsQuality(nextQuality);
            this.host.onGraphicsQualityAutoChange?.(nextQuality);
          }
        } else {
          this.lowFpsDowngradeAccum = Math.max(0, this.lowFpsDowngradeAccum - rawDt * 0.6);
        }
      }
    }
  }

  public updateDofFocus(dt: number, camTarget: THREE.Vector3): void {
    if (this.bokehPass && this.bokehPass.enabled) {
      const rawFocus = Math.max(1.8, this.host.camera.position.distanceTo(camTarget));
      this.dofFocusCurrent = THREE.MathUtils.damp(this.dofFocusCurrent, rawFocus, 9, dt);
      const bu = this.bokehPass.uniforms as Record<string, THREE.IUniform>;
      if (bu.focus) bu.focus.value = this.dofFocusCurrent;
      if (bu.aperture) bu.aperture.value = this.host.isCharPreview() ? 0.00032 : 0.00018;
    }
  }

  public shouldRenderWithComposer(): boolean {
    return Boolean(
      this.composer &&
        !this.host.isSoftwareGl &&
        this.graphicsQuality !== 'rendah' &&
        (this.graphicsQuality === 'tinggi' ||
          !this.host.isMobileDevice ||
          Boolean(this.bokehPass?.enabled))
    );
  }

  public beginPerfDebugFrame(enabled: boolean): void {
    if (enabled) {
      if (!this.prevPerfDebug) {
        this.prevPerfDebug = true;
        this.perfDebugTimer = 0.35;
        this.perfDebugAccumTime = 0;
        this.perfDebugAccumFrames = 0;
        this.host.renderer.info.autoReset = false;
      }
      this.host.renderer.info.reset();
    } else if (this.prevPerfDebug) {
      this.prevPerfDebug = false;
      this.host.renderer.info.autoReset = true;
      this.host.onPerfStats?.(null);
    }
  }

  public render(useComposer: boolean): void {
    if (useComposer && this.composer) {
      this.composer.render();
    } else {
      this.host.renderer.render(this.host.scene, this.host.camera);
    }
  }

  public endPerfDebugFrame(enabled: boolean, rawDt: number, useComposer: boolean): void {
    if (!enabled) return;
    this.perfDebugTimer += rawDt;
    this.perfDebugAccumTime += rawDt;
    this.perfDebugAccumFrames += 1;
    if (this.perfDebugTimer >= 0.35) {
      const avgDt = this.perfDebugAccumTime / Math.max(1, this.perfDebugAccumFrames);
      const fps = Math.max(1, Math.min(144, Math.round(1 / Math.max(avgDt, 1e-4))));
      this.perfDebugTimer = 0;
      this.perfDebugAccumTime = 0;
      this.perfDebugAccumFrames = 0;
      this.host.onPerfStats?.({
        fps,
        frameMs: Math.round(avgDt * 10000) / 10,
        calls: this.host.renderer.info.render.calls,
        triangles: this.host.renderer.info.render.triangles,
        geometries: this.host.renderer.info.memory.geometries,
        textures: this.host.renderer.info.memory.textures,
        pixelRatio: this.host.renderer.getPixelRatio(),
        usingComposer: Boolean(useComposer && this.composer),
      });
    }
  }

  public dispose(): void {
    this.bokehPass?.dispose();
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.bokehPass = null;
    this.bloomPass = null;
    this.gradePass = null;
    this.composer = null;
  }
}

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createProceduralTextures, ProceduralTextures } from '../game/textures';
import { buildBuildingPreviewMesh, IndoMaterialPool } from '../game/indoBuildings';
import { disposeNonSharedResources } from '../game/asiaAssets';

interface BuildingPreviewCanvasProps {
  kind: 'house' | 'rumah_pemain' | 'ruko';
  style?: string;
  color?: string;
  className?: string;
}

export function BuildingPreviewCanvas({
  kind,
  style,
  color,
  className = '',
}: BuildingPreviewCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rootRef = useRef<THREE.Group | null>(null);
  const poolRef = useRef<IndoMaterialPool | null>(null);
  const yawRef = useRef<number>(0.55);
  const draggingRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

  // Initialize lightweight WebGL preview once
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    let textures: ProceduralTextures;
    let pool: IndoMaterialPool;

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setFailed(true);
      return;
    }

    const w = Math.max(180, host.clientWidth || 260);
    const h = Math.max(115, host.clientHeight || 140);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(36, w / h, 0.2, 80);
    camera.position.set(0, 6.2, 13.8);
    camera.lookAt(0, 2.2, 0);
    cameraRef.current = camera;

    // Warm sun + cool sky hemisphere lighting matching Indonesian daylight
    const hemi = new THREE.HemisphereLight(0xdceeff, 0x6f6858, 1.05);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff1d6, 2.0);
    key.position.set(10, 14, 12);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xb3d0f5, 0.65);
    rim.position.set(-10, 6, -9);
    scene.add(rim);

    textures = createProceduralTextures(2);
    pool = new IndoMaterialPool(textures, 2);
    poolRef.current = pool;

    const root = new THREE.Group();
    scene.add(root);
    rootRef.current = root;

    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      if (!draggingRef.current.active) {
        yawRef.current += dt * 0.42;
      }
      if (rootRef.current) {
        rootRef.current.rotation.y = yawRef.current;
      }
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    const onResize = () => {
      if (!host) return;
      const nw = Math.max(180, host.clientWidth || 260);
      const nh = Math.max(115, host.clientHeight || 140);
      renderer.setSize(nw, nh);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      if (rootRef.current) {
        disposeNonSharedResources(rootRef.current);
        rootRef.current.clear();
      }
      pool.dispose();
      textures.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === host) {
        host.removeChild(renderer.domElement);
      }
      poolRef.current = null;
      sceneRef.current = null;
      rootRef.current = null;
      cameraRef.current = null;
    };
  }, []);

  // Rebuild preview mesh whenever kind/style/color changes
  useEffect(() => {
    const root = rootRef.current;
    const pool = poolRef.current;
    const cam = cameraRef.current;
    if (!root || !pool || !cam) return;

    disposeNonSharedResources(root);
    root.clear();

    const preview = buildBuildingPreviewMesh(kind, style, color, pool);
    root.add(preview);

    // Frame camera nicely for 3-story ruko vs single-story house
    const isTall =
      kind === 'ruko' || style === 'dua_lantai_balkon' || style?.startsWith('ruko_3');
    if (kind === 'ruko' && style?.startsWith('ruko_3')) {
      cam.position.set(0, 8.2, 18.2);
      cam.lookAt(0, 4.4, 0);
    } else if (kind === 'ruko') {
      cam.position.set(0, 6.8, 15.8);
      cam.lookAt(0, 3.3, 0);
    } else if (isTall) {
      cam.position.set(0, 6.8, 15.4);
      cam.lookAt(0, 3.0, 0);
    } else if (style === 'kontrakan_berderet') {
      cam.position.set(0, 5.4, 15.2);
      cam.lookAt(0, 1.8, 0);
    } else {
      cam.position.set(0, 5.4, 13.4);
      cam.lookAt(0, 2.0, 0);
    }
  }, [kind, style, color]);

  if (failed) {
    return (
      <div
        className={`flex h-28 items-center justify-center rounded-xl border border-white/10 bg-[#101822] text-[10px] text-white/55 ${className}`}
      >
        Preview 3D tidak tersedia di perangkat ini
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      onPointerDown={(e) => {
        draggingRef.current = { active: true, lastX: e.clientX };
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current.active) return;
        const dx = e.clientX - draggingRef.current.lastX;
        draggingRef.current.lastX = e.clientX;
        yawRef.current += dx * 0.012;
      }}
      onPointerUp={() => {
        draggingRef.current.active = false;
      }}
      onPointerLeave={() => {
        draggingRef.current.active = false;
      }}
      className={`relative h-[132px] w-full cursor-grab overflow-hidden rounded-xl border border-white/15 bg-gradient-to-b from-[#6ea8d6] via-[#a7cbe6] to-[#d6e5ef] active:cursor-grabbing select-none ${className}`}
      title="Geser kiri/kanan untuk melihat semua sisi"
    >
      <span className="pointer-events-none absolute bottom-1.5 right-2 rounded bg-black/45 px-1.5 py-0.5 text-[9px] font-semibold text-white/90">
        Geser untuk putar
      </span>
    </div>
  );
}

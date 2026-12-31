import * as THREE from 'three';

const _texCache = new Map<string, THREE.CanvasTexture>();

function getCachedTexture(key: string, build: () => HTMLCanvasElement): THREE.CanvasTexture {
  const existing = _texCache.get(key);
  if (existing) return existing;
  const tex = new THREE.CanvasTexture(build());
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.__sharedCache = true;
  _texCache.set(key, tex);
  return tex;
}

function makeWindowGridTex(
  key: string,
  cols: number,
  rows: number,
  bgHex: string,
  frameHex: string,
  glassHex: string
): THREE.CanvasTexture {
  return getCachedTexture(key, () => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, c.width, c.height);

    const cw = c.width / cols;
    const rh = c.height / rows;
    for (let r = 0; r < rows; r++) {
      // Subtle floor slab line
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, r * rh, c.width, 3);
      for (let col = 0; col < cols; col++) {
        const px = col * cw + cw * 0.16;
        const py = r * rh + rh * 0.2;
        const pw = cw * 0.68;
        const ph = rh * 0.62;
        ctx.fillStyle = frameHex;
        ctx.fillRect(px - 2, py - 2, pw + 4, ph + 4);
        const grad = ctx.createLinearGradient(px, py, px, py + ph);
        grad.addColorStop(0, glassHex);
        grad.addColorStop(1, '#1e3a4a');
        ctx.fillStyle = grad;
        ctx.fillRect(px, py, pw, ph);
        // Subtle vertical mullion
        ctx.fillStyle = frameHex;
        ctx.fillRect(px + pw / 2 - 1, py, 2, ph);
      }
    }
    return c;
  });
}

function makeGreenRoofTex(): THREE.CanvasTexture {
  return getCachedTexture('unisma_green_roof', () => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#2d7a44';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 14) {
      ctx.fillStyle = y % 28 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(0, y, 256, 4);
    }
    for (let x = 0; x < 256; x += 12) {
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, 0, 2, 256);
    }
    return c;
  });
}

function makeStripedDomeTex(): THREE.CanvasTexture {
  return getCachedTexture('unisma_dome_stripes', () => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const stripes = 24;
    const sw = c.width / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#f1f5f9' : '#737d89';
      ctx.fillRect(i * sw, 0, sw + 1, c.height);
    }
    return c;
  });
}

function makeLatticeFenceTex(): THREE.CanvasTexture {
  return getCachedTexture('unisma_fence_lattice', () => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 96;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, c.width - 6, c.height - 6);
    ctx.lineWidth = 3.5;
    for (let x = -96; x < 224; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 96, 96);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 96, 0);
      ctx.lineTo(x, 96);
      ctx.stroke();
    }
    return c;
  });
}

function makeTextBannerTex(
  key: string,
  lines: string[],
  opts: {
    width?: number;
    height?: number;
    bg?: string;
    fg?: string;
    stroke?: string;
    fontPx?: number;
    border?: string;
  }
): THREE.CanvasTexture {
  return getCachedTexture(key, () => {
    const w = opts.width ?? 512;
    const h = opts.height ?? 112;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    if (opts.bg) {
      ctx.fillStyle = opts.bg;
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.clearRect(0, 0, w, h);
    }
    if (opts.border) {
      ctx.strokeStyle = opts.border;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    }
    const fontPx = opts.fontPx ?? Math.round(h / (lines.length + 0.65));
    ctx.font = `900 ${fontPx}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const step = h / lines.length;
    lines.forEach((line, idx) => {
      const y = step * idx + step / 2 + 1;
      if (opts.stroke) {
        ctx.lineWidth = Math.max(4, Math.round(fontPx * 0.14));
        ctx.strokeStyle = opts.stroke;
        ctx.strokeText(line, w / 2, y);
      }
      ctx.fillStyle = opts.fg ?? '#15803d';
      ctx.fillText(line, w / 2, y);
    });
    return c;
  });
}

function addHippedPyramidRoof(
  parent: THREE.Group,
  w: number,
  d: number,
  h: number,
  x: number,
  baseY: number,
  z: number,
  mat: THREE.Material
): THREE.Mesh {
  const geo = new THREE.ConeGeometry(1, h, 4);
  geo.rotateY(Math.PI / 4);
  geo.scale(w * 0.72, 1, d * 0.72);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, baseY + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addStyledTree(
  parent: THREE.Group,
  x: number,
  z: number,
  scale: number,
  trunkMat: THREE.Material,
  leafMat: THREE.Material
): void {
  const t = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22 * scale, 0.34 * scale, 2.2 * scale, 7),
    trunkMat
  );
  trunk.position.y = 1.1 * scale;
  trunk.castShadow = true;
  t.add(trunk);

  const canopyA = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65 * scale, 1), leafMat);
  canopyA.position.set(0, 2.9 * scale, 0);
  canopyA.scale.set(1.05, 0.88, 1.05);
  canopyA.castShadow = true;
  t.add(canopyA);

  const canopyB = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1 * scale, 0), leafMat);
  canopyB.position.set(0.7 * scale, 3.25 * scale, 0.35 * scale);
  canopyB.castShadow = true;
  t.add(canopyB);

  t.position.set(x, 0, z);
  parent.add(t);
}

function addArchedGate(
  parent: THREE.Group,
  x: number,
  z: number,
  whiteMat: THREE.Material,
  greenMat: THREE.Material,
  bannerMat: THREE.Material
): void {
  const gate = new THREE.Group();
  const gateH = 8.4;
  const openW = 4.6;
  const pillarW = 1.45;
  const totalW = openW + pillarW * 2;
  const depth = 1.35;

  // Left & Right white pillars
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(pillarW, gateH, depth), whiteMat);
    pillar.position.set(side * (openW / 2 + pillarW / 2), gateH / 2, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    gate.add(pillar);

    // Inner dark green accent strip on archway jamb
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.9, depth + 0.04), greenMat);
    trim.position.set(side * (openW / 2 - 0.02), 2.45, 0);
    gate.add(trim);
  }

  // Top white lintel header above arch
  const topH = 2.1;
  const header = new THREE.Mesh(new THREE.BoxGeometry(totalW, topH, depth), whiteMat);
  header.position.set(0, gateH - topH / 2, 0);
  header.castShadow = true;
  header.receiveShadow = true;
  gate.add(header);

  // Subtle stepped Islamic arch shoulders (creates crisp pointed arch silhouette)
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.55, depth), whiteMat);
    shoulder.position.set(side * (openW / 2 - 0.55), gateH - topH - 0.65, 0);
    shoulder.rotation.z = side * 0.42;
    gate.add(shoulder);

    const innerGreenArch = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.24, depth + 0.05),
      greenMat
    );
    innerGreenArch.position.set(side * 1.15, gateH - topH - 0.28, 0);
    innerGreenArch.rotation.z = side * 0.46;
    gate.add(innerGreenArch);
  }

  // Red sign on both front & back lintel faces
  const signGeo = new THREE.PlaneGeometry(totalW - 0.5, 1.3);
  const frontSign = new THREE.Mesh(signGeo, bannerMat);
  frontSign.position.set(0, gateH - topH / 2 + 0.05, depth / 2 + 0.03);
  gate.add(frontSign);

  const backSign = new THREE.Mesh(signGeo, bannerMat);
  backSign.rotation.y = Math.PI;
  backSign.position.set(0, gateH - topH / 2 + 0.05, -depth / 2 - 0.03);
  gate.add(backSign);

  gate.position.set(x, 0, z);
  parent.add(gate);
}

function addParkedCar(
  parent: THREE.Group,
  x: number,
  z: number,
  rotY: number,
  bodyColor: number
): void {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.35, metalness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.6 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.72, 4.1), bodyMat);
  lower.position.y = 0.56;
  lower.castShadow = true;
  car.add(lower);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.66, 2.2), bodyMat);
  cabin.position.set(0, 1.2, -0.2);
  cabin.castShadow = true;
  car.add(cabin);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.44, 1.85), glassMat);
  glass.position.set(0, 1.2, -0.2);
  car.add(glass);

  for (const wx of [-0.88, 0.88]) {
    for (const wz of [-1.25, 1.25]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10), wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.32, wz);
      car.add(wheel);
    }
  }
  car.position.set(x, 0.04, z);
  car.rotation.y = rotY;
  parent.add(car);
}

/**
 * Full-scale, road-free procedural 3D replica of the UNISMA (Universitas Islam Malang)
 * campus complex matching the user's attached reference renders.
 * Natural dimensions: 46m wide x 30m deep x ~30m peak height (17x taller than a 1.75m player).
 * NO asphalt road strip is included so it seats seamlessly beside the game's real roads.
 */
export function buildUnismaCampus(
  targetW: number,
  targetD: number,
  targetH: number,
  customLabel?: string
): THREE.Group {
  const root = new THREE.Group();
  const campus = new THREE.Group();

  const whiteWall = new THREE.MeshStandardMaterial({ color: 0xebeef2, roughness: 0.78 });
  const greyTrim = new THREE.MeshStandardMaterial({ color: 0x7c8591, roughness: 0.68 });
  const darkGreen = new THREE.MeshStandardMaterial({ color: 0x15703a, roughness: 0.52 });
  const roofMat = new THREE.MeshStandardMaterial({
    map: makeGreenRoofTex(),
    roughness: 0.72,
  });
  const mainWinMat = new THREE.MeshStandardMaterial({
    map: makeWindowGridTex('unisma_main_win', 10, 6, '#e7ebef', '#94a3b8', '#36586b'),
    roughness: 0.58,
  });
  const towerWinMat = new THREE.MeshStandardMaterial({
    map: makeWindowGridTex('unisma_tower_win', 4, 5, '#eef1f5', '#475569', '#2b4b5c'),
    roughness: 0.55,
  });
  const hallWinMat = new THREE.MeshStandardMaterial({
    map: makeWindowGridTex('unisma_hall_win', 12, 2, '#f1f3f5', '#9f2a2a', '#2c4c5c'),
    roughness: 0.62,
  });
  const domeWallMat = new THREE.MeshStandardMaterial({
    map: makeWindowGridTex('unisma_dome_win', 16, 4, '#eef1f5', '#475569', '#2f4c5e'),
    roughness: 0.62,
  });
  const domeRoofMat = new THREE.MeshStandardMaterial({
    map: makeStripedDomeTex(),
    roughness: 0.55,
  });
  const fenceMat = new THREE.MeshStandardMaterial({
    map: makeLatticeFenceTex(),
    transparent: true,
    alphaTest: 0.25,
    side: THREE.DoubleSide,
    roughness: 0.6,
  });
  const lawnMat = new THREE.MeshStandardMaterial({ color: 0x4d8a3a, roughness: 0.94 });
  const plazaMat = new THREE.MeshStandardMaterial({ color: 0x8d453b, roughness: 0.9 });
  const bayMat = new THREE.MeshStandardMaterial({ color: 0x6c7580, roughness: 0.88 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5f3c23, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b8c32, roughness: 0.86 });

  const cleanTitle = (customLabel || '').trim().toUpperCase();
  const displayTitle = cleanTitle && cleanTitle !== 'KAMPUS UNISMA' ? cleanTitle : 'UNISMA';

  const mainBannerMat = new THREE.MeshBasicMaterial({
    map: makeTextBannerTex(
      `unisma_banner_${displayTitle}`,
      [displayTitle, 'UNIVERSITAS ISLAM MALANG'],
      { width: 640, height: 128, fg: '#166534', stroke: '#f8fafc', fontPx: 44 }
    ),
    transparent: true,
    alphaTest: 0.1,
  });
  const gateBannerMat = new THREE.MeshBasicMaterial({
    map: makeTextBannerTex('unisma_gate_red', ['UNIVERSITY OF ISLAM MALANG'], {
      width: 512,
      height: 88,
      fg: '#dc2626',
      stroke: '#ffffff',
      fontPx: 34,
    }),
    transparent: true,
    alphaTest: 0.1,
  });
  const frontLawnSignMat = new THREE.MeshBasicMaterial({
    map: makeTextBannerTex('unisma_lawn_green', ['UNIVERSITAS ISLAM MALANG'], {
      width: 768,
      height: 112,
      fg: '#15803d',
      stroke: '#ecfdf5',
      fontPx: 50,
    }),
    transparent: true,
    alphaTest: 0.1,
    side: THREE.DoubleSide,
  });
  const pascaSignMat = new THREE.MeshBasicMaterial({
    map: makeTextBannerTex('unisma_pasca_sign', ['PROGRAM PASCASARJANA'], {
      width: 512,
      height: 64,
      fg: '#166534',
      stroke: '#ffffff',
      fontPx: 32,
    }),
    transparent: true,
    alphaTest: 0.1,
  });
  const kantorSignMat = new THREE.MeshBasicMaterial({
    map: makeTextBannerTex('unisma_kantor_sign', ['KANTOR PUSAT'], {
      width: 384,
      height: 72,
      fg: '#166534',
      stroke: '#ffffff',
      fontPx: 42,
    }),
    transparent: true,
    alphaTest: 0.1,
  });
  const ledPanelMat = new THREE.MeshStandardMaterial({
    map: makeTextBannerTex('unisma_led_panel', [displayTitle], {
      width: 256,
      height: 220,
      bg: '#14443c',
      fg: '#facc15',
      border: '#16a34a',
      fontPx: 58,
    }),
    roughness: 0.25,
    metalness: 0.25,
    emissive: new THREE.Color(0x0c3d2e),
    emissiveIntensity: 0.45,
  });

  // 1. Clean ground lawn + red terracotta courtyard (NO asphalt road strip!)
  const lawn = new THREE.Mesh(new THREE.BoxGeometry(46, 0.08, 30), lawnMat);
  lawn.position.set(0, 0.04, 0);
  lawn.receiveShadow = true;
  campus.add(lawn);

  const plaza = new THREE.Mesh(new THREE.BoxGeometry(39.5, 0.1, 14.5), plazaMat);
  plaza.position.set(0, 0.055, 6.2);
  plaza.receiveShadow = true;
  campus.add(plaza);

  // Subtle grey parking spot pads in front courtyard
  for (const bx of [-10, -4.5, 0.8, 5.2, 14.2, 18.4]) {
    const bay = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.02, 4.4), bayMat);
    bay.position.set(bx, 0.115, 7.2);
    bay.receiveShadow = true;
    campus.add(bay);
  }

  // 2. Central Main Building (7 floors, ~20m wall + 3-tier tajug green roof -> ~29.8m peak!)
  const mainW = 20.4;
  const mainD = 9.6;
  const mainH = 20.0;
  const mainX = -1.2;
  const mainZ = -7.8;

  const mainBody = new THREE.Mesh(
    new THREE.BoxGeometry(mainW, mainH, mainD),
    [mainWinMat, mainWinMat, whiteWall, whiteWall, mainWinMat, mainWinMat]
  );
  mainBody.position.set(mainX, mainH / 2, mainZ);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  campus.add(mainBody);

  // Grey crown cornice
  const mainCrown = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.5, 1.35, mainD + 0.5), greyTrim);
  mainCrown.position.set(mainX, mainH + 0.65, mainZ);
  campus.add(mainCrown);

  // Wing hipped green roofs
  addHippedPyramidRoof(campus, 7.4, 9.2, 4.3, mainX - 6.8, mainH + 1.25, mainZ, roofMat);
  addHippedPyramidRoof(campus, 7.4, 9.2, 4.3, mainX + 6.8, mainH + 1.25, mainZ, roofMat);

  // Center 3-tier stacked Javanese-Islamic green tajug roof (peaks at ~29.8m!)
  addHippedPyramidRoof(campus, 9.6, 10.0, 3.0, mainX, mainH + 1.25, mainZ, roofMat);
  const neck1 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.0, 6.8), greyTrim);
  neck1.position.set(mainX, mainH + 4.0, mainZ);
  campus.add(neck1);
  addHippedPyramidRoof(campus, 7.8, 7.8, 2.7, mainX, mainH + 4.2, mainZ, roofMat);
  const neck2 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.8, 4.2), greyTrim);
  neck2.position.set(mainX, mainH + 6.4, mainZ);
  campus.add(neck2);
  addHippedPyramidRoof(campus, 5.2, 5.2, 3.1, mainX, mainH + 6.7, mainZ, roofMat);

  // Center UNISMA LED/glass display box on front facade
  const ledBox = new THREE.Mesh(new THREE.BoxGeometry(5.8, 5.2, 0.6), ledPanelMat);
  ledBox.position.set(mainX, 14.5, mainZ + mainD / 2 + 0.25);
  campus.add(ledBox);

  // Main upper signage ("UNISMA / UNIVERSITAS ISLAM MALANG")
  const mainSign = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 2.6), mainBannerMat);
  mainSign.position.set(mainX, mainH + 0.85, mainZ + mainD / 2 + 0.35);
  campus.add(mainSign);

  // 3. Front Low 2-Story Academic Hall
  const hallW = 21.8;
  const hallD = 6.2;
  const hallH = 6.4;
  const hallZ = 0.6;
  const hallBody = new THREE.Mesh(
    new THREE.BoxGeometry(hallW, hallH, hallD),
    [whiteWall, whiteWall, whiteWall, whiteWall, hallWinMat, hallWinMat]
  );
  hallBody.position.set(mainX, hallH / 2, hallZ);
  hallBody.castShadow = true;
  hallBody.receiveShadow = true;
  campus.add(hallBody);

  // Pitched green roof spanning the low front hall
  addHippedPyramidRoof(campus, hallW + 1.2, hallD + 1.4, 2.9, mainX, hallH, hallZ, roofMat);

  // White lobby canopy at front center of low hall
  const lobbyCanopy = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.35, 2.1), whiteWall);
  lobbyCanopy.position.set(mainX, 3.8, hallZ + hallD / 2 + 0.9);
  campus.add(lobbyCanopy);
  const lobbyBand = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.22, 2.15), darkGreen);
  lobbyBand.position.set(mainX, 4.08, hallZ + hallD / 2 + 0.9);
  campus.add(lobbyBand);

  // 4. Left Tower — PROGRAM PASCASARJANA (peaks at ~26.2m)
  const pX = -17.0;
  const pZ = -4.2;
  const pW = 8.8;
  const pD = 8.8;
  const pH = 20.5;
  const pascaBody = new THREE.Mesh(
    new THREE.BoxGeometry(pW, pH, pD),
    [towerWinMat, towerWinMat, whiteWall, whiteWall, towerWinMat, towerWinMat]
  );
  pascaBody.position.set(pX, pH / 2, pZ);
  pascaBody.castShadow = true;
  pascaBody.receiveShadow = true;
  campus.add(pascaBody);

  // Top solid white parapet band
  const pascaTop = new THREE.Mesh(new THREE.BoxGeometry(pW + 0.2, 4.2, pD + 0.2), whiteWall);
  pascaTop.position.set(pX, pH - 1.9, pZ);
  campus.add(pascaTop);

  // Iconic grey vertical louver spine with circular upper window
  const pascaSpine = new THREE.Mesh(new THREE.BoxGeometry(2.1, pH + 1.1, 1.0), greyTrim);
  pascaSpine.position.set(pX, pH / 2 + 0.35, pZ + pD / 2 + 0.45);
  pascaSpine.castShadow = true;
  campus.add(pascaSpine);

  const pascaMedallion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, 0.18, 16),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.2, metalness: 0.6 })
  );
  pascaMedallion.rotation.x = Math.PI / 2;
  pascaMedallion.position.set(pX, pH - 0.6, pZ + pD / 2 + 0.98);
  campus.add(pascaMedallion);

  addHippedPyramidRoof(campus, pW + 0.8, pD + 0.8, 5.2, pX, pH + 0.2, pZ, roofMat);

  const pascaSign = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.8), pascaSignMat);
  pascaSign.position.set(pX + 1.8, pH - 2.3, pZ + pD / 2 + 0.18);
  campus.add(pascaSign);

  // White front portico on Pascasarjana
  const pascaPortico = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.95, 3.6), whiteWall);
  pascaPortico.position.set(pX, 5.4, pZ + pD / 2 + 1.7);
  campus.add(pascaPortico);
  for (const cx of [-2.9, 0, 2.9]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), whiteWall);
    col.position.set(pX + cx, 2.6, pZ + pD / 2 + 3.2);
    campus.add(col);
  }
  const pascaTotem = new THREE.Mesh(new THREE.BoxGeometry(2.2, 5.6, 0.45), darkGreen);
  pascaTotem.position.set(pX - 1.9, 3.6, pZ + pD / 2 + 4.4);
  campus.add(pascaTotem);
  const pascaTotemInner = new THREE.Mesh(new THREE.BoxGeometry(1.75, 4.2, 0.5), whiteWall);
  pascaTotemInner.position.set(pX - 1.9, 3.8, pZ + pD / 2 + 4.4);
  campus.add(pascaTotemInner);

  // 5. Right Tower — KANTOR PUSAT (peaks at ~22m)
  const kX = 16.2;
  const kZ = 1.6;
  const kW = 9.4;
  const kD = 8.4;
  const kH = 16.8;
  const kantorBody = new THREE.Mesh(
    new THREE.BoxGeometry(kW, kH, kD),
    [towerWinMat, towerWinMat, whiteWall, whiteWall, towerWinMat, towerWinMat]
  );
  kantorBody.position.set(kX, kH / 2, kZ);
  kantorBody.castShadow = true;
  kantorBody.receiveShadow = true;
  campus.add(kantorBody);

  const kantorTop = new THREE.Mesh(new THREE.BoxGeometry(kW + 0.15, 3.4, kD + 0.15), whiteWall);
  kantorTop.position.set(kX, kH - 1.5, kZ);
  campus.add(kantorTop);

  const kantorSpine = new THREE.Mesh(new THREE.BoxGeometry(1.6, 9.6, 0.7), greyTrim);
  kantorSpine.position.set(kX, 8.6, kZ + kD / 2 + 0.28);
  campus.add(kantorSpine);

  addHippedPyramidRoof(campus, kW + 0.8, kD + 0.8, 5.1, kX, kH + 0.2, kZ, roofMat);

  const kantorSign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.3), kantorSignMat);
  kantorSign.position.set(kX, kH - 1.5, kZ + kD / 2 + 0.15);
  campus.add(kantorSign);

  const kantorPortico = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.9, 3.2), whiteWall);
  kantorPortico.position.set(kX, 5.2, kZ + kD / 2 + 1.45);
  campus.add(kantorPortico);
  for (const cx of [-3.1, 0, 3.1]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 5.0, 0.42), whiteWall);
    col.position.set(kX + cx, 2.5, kZ + kD / 2 + 2.85);
    campus.add(col);
  }

  // 6. Back-Right Iconic Cylindrical Hall — UNISMA DOME (striped radial cone, ~22.6m peak)
  const dX = 14.6;
  const dZ = -7.8;
  const dR = 7.4;
  const dH = 12.8;
  const domeCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(dR, dR, dH, 24),
    domeWallMat
  );
  domeCyl.position.set(dX, dH / 2, dZ);
  domeCyl.castShadow = true;
  domeCyl.receiveShadow = true;
  campus.add(domeCyl);

  const domeRoof = new THREE.Mesh(
    new THREE.ConeGeometry(dR + 0.65, 9.2, 24),
    domeRoofMat
  );
  domeRoof.position.set(dX, dH + 4.6, dZ);
  domeRoof.castShadow = true;
  campus.add(domeRoof);

  const domeCap = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.4, 12), roofMat);
  domeCap.position.set(dX, dH + 9.2, dZ);
  campus.add(domeCap);

  // 7. Twin White Arched Entrance Gates (front perimeter, NO road!)
  const gateZ = 13.4;
  addArchedGate(campus, -12.6, gateZ, whiteWall, darkGreen, gateBannerMat);
  addArchedGate(campus, 10.6, gateZ, whiteWall, darkGreen, gateBannerMat);

  // White decorative diamond lattice fence segments & pillars
  const fenceSegs: Array<[number, number]> = [
    [-20.8, 3.8],
    [-16.9, 1.6],
    [-1.0, 15.6],
    [16.8, 5.2],
    [21.4, 3.2],
  ];
  for (const [fx, fw] of fenceSegs) {
    const seg = new THREE.Mesh(new THREE.PlaneGeometry(fw, 2.3), fenceMat);
    seg.position.set(fx, 1.45, gateZ);
    campus.add(seg);
  }
  for (const px of [-22.6, -18.8, -16.1, -6.9, 4.9, 14.3, 19.6, 22.8]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.1, 0.65), whiteWall);
    pillar.position.set(px, 1.55, gateZ);
    pillar.castShadow = true;
    campus.add(pillar);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 0.82), greyTrim);
    cap.position.set(px, 3.15, gateZ);
    campus.add(cap);
  }

  // Bold green "UNIVERSITAS ISLAM MALANG" lawn sign centered between the twin gates
  const lawnSign = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 2.2), frontLawnSignMat);
  lawnSign.position.set(-1.0, 1.45, gateZ + 0.45);
  campus.add(lawnSign);

  // Cute white/green round planters along the front edge
  for (const px of [-21.5, -19.2, -16.9, -6.5, -4.1, -1.8, 0.5, 2.8, 5.1, 16.2, 18.6, 21.2]) {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.36, 0.68, 8),
      whiteWall
    );
    pot.position.set(px, 0.34, gateZ + 1.05);
    campus.add(pot);
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.43, 0.4, 0.22, 8),
      darkGreen
    );
    stripe.position.set(px, 0.36, gateZ + 1.05);
    campus.add(stripe);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), leafMat);
    bush.position.set(px, 0.92, gateZ + 1.05);
    campus.add(bush);
  }

  // 8. Courtyard Flagpole (Merah-Putih)
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.11, 9.6, 8),
    whiteWall
  );
  pole.position.set(-4.6, 4.8, 9.2);
  campus.add(pole);
  const redFlag = new THREE.Mesh(
    new THREE.BoxGeometry(1.85, 0.58, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 })
  );
  redFlag.position.set(-3.65, 9.15, 9.2);
  campus.add(redFlag);
  const whiteFlag = new THREE.Mesh(
    new THREE.BoxGeometry(1.85, 0.58, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 })
  );
  whiteFlag.position.set(-3.65, 8.58, 9.2);
  campus.add(whiteFlag);

  // 9. Stylized leafy trees in courtyard corners
  addStyledTree(campus, -13.0, 4.8, 1.05, trunkMat, leafMat);
  addStyledTree(campus, -8.5, 8.2, 0.85, trunkMat, leafMat);
  addStyledTree(campus, -7.2, 5.2, 0.92, trunkMat, leafMat);
  addStyledTree(campus, 4.5, 6.4, 0.98, trunkMat, leafMat);
  addStyledTree(campus, 10.6, 6.2, 0.95, trunkMat, leafMat);

  // 10. Parked courtyard cars (white & dark slate sedans)
  addParkedCar(campus, -1.6, 6.8, 0.06, 0xf1f5f9);
  addParkedCar(campus, 1.6, 7.6, -0.04, 0x334155);
  addParkedCar(campus, 14.2, 8.8, 0.02, 0x334155);
  addParkedCar(campus, 18.4, 8.8, 0.0, 0xf1f5f9);

  // Scale uniformly to preserve original proportions inside the requested footprint (up to 300x300x100m)
  const baseW = 46;
  const baseD = 30;
  const baseH = 30;
  const scaleFactor = Math.min(
    (Number.isFinite(targetW) && targetW > 0.5 ? targetW : baseW) / baseW,
    (Number.isFinite(targetD) && targetD > 0.5 ? targetD : baseD) / baseD,
    (Number.isFinite(targetH) && targetH > 0.5 ? targetH : baseH) / baseH
  );
  const safeScale = Number.isFinite(scaleFactor) && scaleFactor > 0.08 ? scaleFactor : 1;
  campus.scale.set(safeScale, safeScale, safeScale);

  root.add(campus);
  return root;
}

import * as THREE from 'three';
import { AnyNpcId, getPjuPowerFromHeight, MapBuilding, PJU_POWER_PRESETS, PjuPowerSpec, RoleCostume } from './types';
import { NpcProfile } from './dialogues';
import { ProceduralTextures, createDynamicSignTexture } from './textures';

export interface CharacterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  footOffsetY: number;
  headHeight: number;
  headGroup?: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftLowerLeg?: THREE.Group;
  rightLowerLeg?: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm?: THREE.Group;
  rightForearm?: THREE.Group;
  phoneScreen?: THREE.Mesh;
  phoneScreenMat?: THREE.MeshStandardMaterial;
  carriedProp?: THREE.Mesh;
  flashlightCone?: THREE.Mesh;
  headlampGroup?: THREE.Group;
  headlampLensMat?: THREE.MeshStandardMaterial;
  headlampSpot?: THREE.SpotLight;
  headlampCone?: THREE.Mesh;
  updateExternalAnim?: (dt: number, moving: boolean, sprinting: boolean) => void;
  disposeExternal?: () => void;
}

const _faceTexCache = new Map<string, THREE.CanvasTexture>();
const _pantsTexCache = new Map<string, THREE.CanvasTexture>();
const _hairTexCache = new Map<string, THREE.CanvasTexture>();
const _batikTexCache = new Map<string, THREE.CanvasTexture>();
let _blobShadowTex: THREE.CanvasTexture | null = null;

function getSoftBlobShadowTexture(): THREE.CanvasTexture {
  if (_blobShadowTex) return _blobShadowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const r = size * 0.5;
    const grad = ctx.createRadialGradient(r, r, r * 0.08, r, r, r * 0.96);
    grad.addColorStop(0.0, 'rgba(10, 14, 22, 0.54)');
    grad.addColorStop(0.38, 'rgba(10, 14, 22, 0.34)');
    grad.addColorStop(0.72, 'rgba(10, 14, 22, 0.11)');
    grad.addColorStop(1.0, 'rgba(10, 14, 22, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.__sharedCache = true;
  _blobShadowTex = tex;
  return tex;
}

function hexCss(num: number): string {
  return `#${num.toString(16).padStart(6, '0')}`;
}

function shadeHex(num: number, factor: number): string {
  const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((num & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

function getFaceTexture(
  skin: number,
  hair: number,
  hasMustache: boolean,
  isFemale: boolean
): THREE.CanvasTexture {
  const key = `${skin}_${hair}_${hasMustache ? 1 : 0}_${isFemale ? 1 : 0}`;
  const cached = _faceTexCache.get(key);
  if (cached) return cached;

  const w = 256;
  const h = 192;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Base skin tone
  ctx.fillStyle = hexCss(skin);
  ctx.fillRect(0, 0, w, h);

  // Subtle ambient occlusion shading around jaw, temples, and neck edge
  const gradV = ctx.createLinearGradient(0, 0, 0, h);
  gradV.addColorStop(0, shadeHex(skin, 0.86));
  gradV.addColorStop(0.25, 'rgba(0,0,0,0)');
  gradV.addColorStop(0.76, 'rgba(0,0,0,0)');
  gradV.addColorStop(1, shadeHex(skin, 0.72));
  ctx.fillStyle = gradV;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.52;

  // Soft cheek contour & warmth
  for (const side of [-1, 1]) {
    const chx = cx + side * 19;
    const chy = cy + 8;
    const cg = ctx.createRadialGradient(chx, chy, 1, chx, chy, 14);
    cg.addColorStop(0, isFemale ? 'rgba(210, 95, 105, 0.28)' : 'rgba(180, 95, 70, 0.16)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(chx, chy, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle eye socket shading
  for (const side of [-1, 1]) {
    const ex = cx + side * 13;
    const ey = cy - 7;
    const eg = ctx.createRadialGradient(ex, ey, 1, ex, ey, 11);
    eg.addColorStop(0, 'rgba(40, 20, 12, 0.24)');
    eg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.arc(ex, ey, 11, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyebrows
  ctx.strokeStyle = shadeHex(hair, 0.9);
  ctx.lineWidth = isFemale ? 2.4 : 3.2;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * 6, cy - 14);
    ctx.quadraticCurveTo(cx + side * 13, cy - 17, cx + side * 20, cy - 13);
    ctx.stroke();
  }

  // Eyes (natural sclera + dark iris + subtle lash line)
  for (const side of [-1, 1]) {
    const ex = cx + side * 13;
    const ey = cy - 7;
    ctx.fillStyle = '#ece9e4';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 5.2, 3.0, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#241812';
    ctx.beginPath();
    ctx.arc(ex, ey, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(ex, ey, 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(ex - 0.8, ey - 0.8, 0.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#1d1410';
    ctx.lineWidth = isFemale ? 1.8 : 1.3;
    ctx.beginPath();
    ctx.ellipse(ex, ey - 0.2, 5.4, 3.1, 0, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }

  // Nose bridge shadow & nostrils
  const ng = ctx.createLinearGradient(cx - 5, cy, cx + 5, cy);
  ng.addColorStop(0, 'rgba(50,25,12,0.16)');
  ng.addColorStop(0.5, 'rgba(255,245,230,0.18)');
  ng.addColorStop(1, 'rgba(50,25,12,0.16)');
  ctx.fillStyle = ng;
  ctx.fillRect(cx - 4.5, cy - 8, 9, 18);

  ctx.fillStyle = 'rgba(35, 18, 10, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cx - 3.2, cy + 9.5, 2.0, 1.2, 0.2, 0, Math.PI * 2);
  ctx.ellipse(cx + 3.2, cy + 9.5, 2.0, 1.2, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Lips & mouth
  ctx.fillStyle = isFemale ? 'rgba(175, 76, 82, 0.72)' : 'rgba(145, 78, 64, 0.62)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 20.5, 9.5, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(65, 28, 22, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx - 8.5, cy + 20.2);
  ctx.quadraticCurveTo(cx, cy + 21.8, cx + 8.5, cy + 20.2);
  ctx.stroke();

  // Chin shadow
  ctx.fillStyle = 'rgba(35, 18, 10, 0.16)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 27.5, 7, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Painted mustache shadow for extra depth under 3D mustache
  if (hasMustache) {
    ctx.fillStyle = shadeHex(hair, 0.85);
    ctx.beginPath();
    ctx.ellipse(cx, cy + 14.5, 11.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle side hairline shadow along back/sides of head
  ctx.fillStyle = shadeHex(hair, 0.85);
  ctx.globalAlpha = 0.22;
  ctx.fillRect(0, 0, w, 34);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _faceTexCache.set(key, tex);
  return tex;
}

function getPantsTexture(baseColor: number): THREE.CanvasTexture {
  const key = `${baseColor}`;
  const cached = _pantsTexCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = hexCss(baseColor);
  ctx.fillRect(0, 0, 128, 128);

  // Subtle denim/fabric vertical weave & thigh/knee fade (GTA SA style)
  const fade = ctx.createLinearGradient(0, 0, 128, 0);
  fade.addColorStop(0, 'rgba(0,0,0,0.22)');
  fade.addColorStop(0.28, 'rgba(255,255,255,0.12)');
  fade.addColorStop(0.5, 'rgba(255,255,255,0.18)');
  fade.addColorStop(0.72, 'rgba(255,255,255,0.10)');
  fade.addColorStop(1, 'rgba(0,0,0,0.24)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 128, 128);

  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 5);
  }

  // Side seam stitch
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(2, 0, 2, 128);
  ctx.fillRect(124, 0, 2, 128);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(5, 0, 1, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  _pantsTexCache.set(key, tex);
  return tex;
}

function getHairTexture(hairColor: number): THREE.CanvasTexture {
  const key = `${hairColor}`;
  const cached = _hairTexCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = hexCss(hairColor);
  ctx.fillRect(0, 0, 128, 128);

  // Subtle textured hair curls / strands highlight
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    const r = 1.5 + Math.random() * 3.5;
    ctx.fillStyle = i % 5 === 0 ? shadeHex(hairColor, 1.55) : shadeHex(hairColor, 0.7);
    ctx.globalAlpha = 0.48;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  _hairTexCache.set(key, tex);
  return tex;
}

function getBatikTexture(baseColor: number): THREE.CanvasTexture {
  const key = `${baseColor}`;
  const cached = _batikTexCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = hexCss(baseColor);
  ctx.fillRect(0, 0, 128, 128);

  // Subtle repeating batik diamond & floral parang dots
  ctx.strokeStyle = 'rgba(242, 183, 5, 0.42)';
  ctx.fillStyle = 'rgba(255, 244, 214, 0.36)';
  ctx.lineWidth = 2;
  const step = 32;
  for (let y = 0; y < 128; y += step) {
    for (let x = 0; x < 128; x += step) {
      const cx = x + step / 2;
      const cy = y + step / 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 11);
      ctx.lineTo(cx + 11, cy);
      ctx.lineTo(cx, cy + 11);
      ctx.lineTo(cx - 11, cy);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  _batikTexCache.set(key, tex);
  return tex;
}

export function buildCharacterRig(
  costume: RoleCostume,
  textures: ProceduralTextures,
  withPhone: boolean
): CharacterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const isFemale = costume.isFemale ?? Boolean(costume.isDaster || costume.hasHijab || costume.hasToteBag);
  const topStyle = costume.topStyle ?? (costume.isDaster ? 'daster' : 'kaos');
  const bottomStyle =
    costume.bottomStyle ??
    (costume.isDaster ? 'rok' : costume.isSarung ? 'sarung' : 'celana_panjang');
  const hairStyle = costume.hairStyle ?? (isFemale ? 'bob' : 'pendek');
  const hijabStyle = costume.hasHijab ? costume.hijabStyle ?? 'segiempat' : 'none';
  const isSkirtLike = bottomStyle === 'sarung' || bottomStyle === 'rok' || costume.isSarung || costume.isDaster;
  const isShorts = bottomStyle === 'celana_pendek' && !isSkirtLike;

  const skinMat = new THREE.MeshStandardMaterial({ color: costume.skin, roughness: 0.68, metalness: 0.02 });
  const faceMat = new THREE.MeshStandardMaterial({
    map: getFaceTexture(costume.skin, costume.hair, Boolean(costume.hasMustache), isFemale),
    roughness: 0.66,
    metalness: 0.02,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: topStyle === 'daster' ? costume.shirt : topStyle === 'batik' ? 0xffffff : costume.shirt,
    roughness: 0.84,
    map:
      topStyle === 'daster'
        ? textures.daster
        : topStyle === 'batik'
          ? getBatikTexture(costume.shirt)
          : undefined,
  });
  const lowerMat = new THREE.MeshStandardMaterial({
    color: costume.isSarung || costume.isDaster ? costume.lower : 0xffffff,
    roughness: 0.9,
    map:
      bottomStyle === 'sarung' || costume.isSarung
        ? textures.sarung
        : costume.isDaster
          ? textures.daster
          : getPantsTexture(costume.lower),
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: costume.accent, roughness: 0.62 });
  const hijabBaseColor = new THREE.Color(costume.hijabColor ?? costume.accent);
  const hijabMat = new THREE.MeshPhysicalMaterial({
    color: hijabBaseColor,
    roughness: 0.8,
    metalness: 0.0,
    sheen: 0.65,
    sheenRoughness: 0.58,
    sheenColor: hijabBaseColor.clone().lerp(new THREE.Color(0xffffff), 0.35),
    side: THREE.DoubleSide,
  });
  const ciputMat = new THREE.MeshStandardMaterial({
    color: hijabBaseColor.clone().multiplyScalar(0.76),
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: getHairTexture(costume.hair),
    roughness: 0.92,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: costume.footwear, roughness: 0.56, metalness: 0.06 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.72 });

  // Soft radial ground contact shadow (blob shadow) beneath character feet
  const shadowGeo = new THREE.PlaneGeometry(0.96, 0.96);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getSoftBlobShadowTexture(),
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.015;
  contactShadow.renderOrder = 3;
  contactShadow.name = 'contactShadow';
  root.add(contactShadow);

  // Rounded shoe builder (sole rests at y = -0.045 relative to shoe center)
  const makeShoe = (parent: THREE.Group, yOffset: number) => {
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, yOffset, 0.03);
    const upper = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), shoeMat);
    upper.scale.set(0.86, 0.56, 1.48);
    upper.position.set(0, 0.006, 0.01);
    upper.castShadow = true;
    const sole = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.076, 0.026, 12), soleMat);
    sole.scale.set(0.95, 1, 1.55);
    sole.position.set(0, -0.032, 0.01);
    shoeGroup.add(upper, sole);
    parent.add(shoeGroup);
  };

  // --- Articulated Legs (hip at y = 0.88, knee at -0.40, ground at y = 0.00) ---
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.102, 0.88, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.102, 0.88, 0);

  const leftLowerLeg = new THREE.Group();
  leftLowerLeg.position.set(0, -0.4, 0);
  const rightLowerLeg = new THREE.Group();
  rightLowerLeg.position.set(0, -0.4, 0);

  leftLeg.add(leftLowerLeg);
  rightLeg.add(rightLowerLeg);

  if (isSkirtLike) {
    // Ankle & feet visible underneath draped sarung / rok / daster
    const ankleGeo = new THREE.CylinderGeometry(0.056, 0.052, 0.16, 10);
    const lAnkle = new THREE.Mesh(ankleGeo, skinMat);
    lAnkle.position.y = -0.34;
    const rAnkle = new THREE.Mesh(ankleGeo, skinMat);
    rAnkle.position.y = -0.34;
    leftLowerLeg.add(lAnkle);
    rightLowerLeg.add(rAnkle);

    makeShoe(leftLowerLeg, -0.435);
    makeShoe(rightLowerLeg, -0.435);

    const isSarungShape = bottomStyle === 'sarung' || Boolean(costume.isSarung);
    const skirtProfile = isSarungShape
      ? [
          new THREE.Vector2(0.0, 0.14),
          new THREE.Vector2(0.24, 0.14),
          new THREE.Vector2(0.25, 0.34),
          new THREE.Vector2(0.22, 0.62),
          new THREE.Vector2(0.185, 0.88),
          new THREE.Vector2(0.0, 0.88),
        ]
      : [
          new THREE.Vector2(0.0, 0.15),
          new THREE.Vector2(0.32, 0.15),
          new THREE.Vector2(0.26, 0.42),
          new THREE.Vector2(0.2, 0.68),
          new THREE.Vector2(0.165, 0.9),
          new THREE.Vector2(0.0, 0.9),
        ];
    const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtProfile, 16), lowerMat);
    skirt.scale.set(1.02, 1, 0.82);
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    bodyPivot.add(skirt);
  } else {
    // Full contoured trousers or shorts (bare lower legs + knee caps for shorts!)
    const hipGeo = new THREE.SphereGeometry(0.104, 12, 10);
    const thighGeo = new THREE.CylinderGeometry(0.102, 0.088, isShorts ? 0.28 : 0.42, 14);
    const shortSkinThighGeo = new THREE.CylinderGeometry(0.08, 0.072, 0.16, 12);
    const kneeGeo = new THREE.SphereGeometry(isShorts ? 0.068 : 0.082, 12, 10);
    const calfGeo = new THREE.CylinderGeometry(isShorts ? 0.068 : 0.082, isShorts ? 0.056 : 0.068, 0.4, 14);
    const lowerLegMat = isShorts ? skinMat : lowerMat;

    for (const [leg, lower] of [
      [leftLeg, leftLowerLeg],
      [rightLeg, rightLowerLeg],
    ] as const) {
      const hip = new THREE.Mesh(hipGeo, lowerMat);
      hip.scale.set(1.0, 0.95, 1.05);
      leg.add(hip);

      const thigh = new THREE.Mesh(thighGeo, lowerMat);
      thigh.position.y = isShorts ? -0.14 : -0.2;
      thigh.castShadow = true;
      thigh.receiveShadow = true;
      leg.add(thigh);

      if (isShorts) {
        const bareThigh = new THREE.Mesh(shortSkinThighGeo, skinMat);
        bareThigh.position.y = -0.32;
        bareThigh.castShadow = true;
        leg.add(bareThigh);
      }

      const knee = new THREE.Mesh(kneeGeo, lowerLegMat);
      lower.add(knee);

      const calf = new THREE.Mesh(calfGeo, lowerLegMat);
      calf.position.y = -0.2;
      calf.castShadow = true;
      calf.receiveShadow = true;
      lower.add(calf);

      makeShoe(lower, -0.435);
    }

    // Rounded pelvis bridging both hips cleanly
    const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.185, 14, 12), lowerMat);
    pelvis.scale.set(1.12, 0.62, 0.84);
    pelvis.position.y = 0.88;
    pelvis.castShadow = true;
    bodyPivot.add(pelvis);
  }

  bodyPivot.add(leftLeg, rightLeg);

  // --- Contoured Humanoid Torso (LatheGeometry: waist -> chest -> shoulders) ---
  const shoulderW = isFemale ? 0.215 : 0.245;
  const chestW = isFemale ? 0.195 : 0.225;
  const waistW = isFemale ? 0.155 : 0.182;
  const torsoProfile = [
    new THREE.Vector2(0.0, 0.84),
    new THREE.Vector2(waistW * 1.06, 0.86),
    new THREE.Vector2(waistW, 0.96),
    new THREE.Vector2(chestW, 1.18),
    new THREE.Vector2(shoulderW, 1.32),
    new THREE.Vector2(shoulderW * 0.72, 1.39),
    new THREE.Vector2(0.088, 1.41),
    new THREE.Vector2(0.0, 1.41),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 18), shirtMat);
  torso.scale.set(1.06, 1, isFemale ? 0.68 : 0.72);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Subtle shirt collar ring
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.016, 8, 16), shirtMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.405, 0.01);
  bodyPivot.add(collar);

  // Top style details (kemeja, koko, batik, hoodie)
  if (topStyle === 'kemeja' || topStyle === 'batik') {
    const placket = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.44, 0.025),
      new THREE.MeshStandardMaterial({
        color: topStyle === 'batik' ? 0x3b2b1d : costume.shirt,
        roughness: 0.75,
      })
    );
    placket.position.set(0, 1.16, chestW * 0.69);
    bodyPivot.add(placket);
    for (let i = 0; i < 4; i++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), accentMat);
      btn.position.set(0, 1.31 - i * 0.095, chestW * 0.72);
      bodyPivot.add(btn);
    }
    const leftFlap = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.045, 0.025), shirtMat);
    leftFlap.position.set(-0.055, 1.385, 0.095);
    leftFlap.rotation.z = -0.35;
    const rightFlap = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.045, 0.025), shirtMat);
    rightFlap.position.set(0.055, 1.385, 0.095);
    rightFlap.rotation.z = 0.35;
    bodyPivot.add(leftFlap, rightFlap);
  } else if (topStyle === 'koko') {
    const mandarinCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.094, 0.045, 16),
      accentMat
    );
    mandarinCollar.position.set(0, 1.425, 0.006);
    bodyPivot.add(mandarinCollar);
    const chestTrim = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.28, 0.024), accentMat);
    chestTrim.position.set(0, 1.24, chestW * 0.69);
    bodyPivot.add(chestTrim);
  } else if (topStyle === 'hoodie') {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), shirtMat);
    hood.scale.set(1.15, 0.65, 0.92);
    hood.position.set(0, 1.39, -0.11);
    hood.castShadow = true;
    const pocket = new THREE.Mesh(
      new THREE.BoxGeometry(waistW * 1.32, 0.16, 0.045),
      new THREE.MeshStandardMaterial({ color: shadeHex(costume.shirt, 0.85), roughness: 0.88 })
    );
    pocket.position.set(0, 1.0, chestW * 0.65);
    bodyPivot.add(hood, pocket);
  }

  // Belt / waist detail
  if (bottomStyle === 'sarung' || costume.isSarung) {
    const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.198, 0.075, 16), accentMat);
    fold.scale.set(1.04, 1, 0.82);
    fold.position.y = 0.89;
    fold.castShadow = true;
    bodyPivot.add(fold);
  } else if (!costume.isDaster && bottomStyle !== 'rok') {
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(waistW * 1.08, waistW * 1.1, 0.055, 16), darkMat);
    belt.scale.set(1.06, 1, 0.78);
    belt.position.y = 0.91;
    bodyPivot.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.048, 0.025), accentMat);
    buckle.position.set(0, 0.91, waistW * 0.82);
    bodyPivot.add(buckle);
  }

  // Backpack for Anak / courier
  if (costume.hasBackpack) {
    const pack = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), accentMat);
    pack.scale.set(0.92, 1.15, 0.56);
    pack.position.set(0, 1.15, -0.19);
    pack.castShadow = true;
    bodyPivot.add(pack);
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.03), accentMat);
      strap.position.set(side * 0.12, 1.21, 0.11);
      strap.rotation.x = -0.25;
      bodyPivot.add(strap);
    }
  }

  // Tote bag for Mbak-mbak or Shopping bag for Ibu
  if (costume.hasToteBag) {
    const tote = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.28, 0.24), accentMat);
    tote.position.set(-0.27, 0.92, -0.02);
    tote.castShadow = true;
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.012, 6, 12, Math.PI), accentMat);
    strap.rotation.y = Math.PI / 2;
    strap.position.set(-0.25, 1.07, -0.02);
    bodyPivot.add(tote, strap);
  } else if (costume.hasShoppingBag) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.26, 0.22), accentMat);
    bag.position.set(-0.29, 0.84, 0.04);
    bag.castShadow = true;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 6, 12, Math.PI), accentMat);
    handle.rotation.y = Math.PI / 2;
    handle.position.set(-0.29, 0.97, 0.04);
    bodyPivot.add(bag, handle);
  }

  // --- Neck & Rounded Sculpted Head with Painted Face Texture ---
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.078, 0.14, 12), skinMat);
  neck.position.set(0, 1.44, 0.005);
  neck.castShadow = true;
  bodyPivot.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.59, 0.01);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.162, 22, 18), faceMat);
  headMesh.scale.set(0.86, 1.06, 0.96);
  // Rotate so canvas texture center (u = 0.5) faces directly +Z
  headMesh.rotation.y = -Math.PI / 2;
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Subtle 3D nose for strong profile / 3/4 GTA silhouette
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), skinMat);
  nose.scale.set(0.75, 1.05, 1.15);
  nose.position.set(0, -0.012, 0.155);
  headGroup.add(nose);

  // Sculpted ears
  if (!costume.hasHijab) {
    const earGeo = new THREE.SphereGeometry(0.032, 8, 8);
    const lEar = new THREE.Mesh(earGeo, skinMat);
    lEar.scale.set(0.48, 1.1, 0.85);
    lEar.position.set(-0.138, 0.0, -0.01);
    const rEar = new THREE.Mesh(earGeo, skinMat);
    rEar.scale.set(0.48, 1.1, 0.85);
    rEar.position.set(0.138, 0.0, -0.01);
    headGroup.add(lEar, rEar);
  }

  // Subtle 3D mustache
  if (costume.hasMustache) {
    const stache = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.09, 8), hairMat);
    stache.rotation.z = Math.PI / 2;
    stache.scale.set(1, 1, 0.7);
    stache.position.set(0, -0.048, 0.146);
    headGroup.add(stache);
  }

  // Glasses accessory (compatible with hair, peci, cap, and hijab!)
  if (costume.hasGlasses) {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.35, metalness: 0.55 });
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.36,
      roughness: 0.12,
      metalness: 0.4,
    });
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 16), frameMat);
      rim.position.set(side * 0.054, 0.015, 0.152);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.036, 14), lensMat);
      lens.position.set(side * 0.054, 0.015, 0.151);
      headGroup.add(rim, lens);
      if (!costume.hasHijab) {
        const temple = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.01, 0.13), frameMat);
        temple.position.set(side * 0.116, 0.018, 0.09);
        headGroup.add(temple);
      }
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.01, 0.01), frameMat);
    bridge.position.set(0, 0.018, 0.156);
    headGroup.add(bridge);
  }

  // Hair / Peci / Hijab / Cap fitted cleanly to rounded skull
  if (costume.hasHijab && hijabStyle !== 'none') {
    // 1. Sculpted back/crown/side hood hugging the oval head without clipping the face
    const hoodShell = new THREE.Mesh(new THREE.SphereGeometry(0.163, 24, 18), hijabMat);
    hoodShell.scale.set(0.97, 1.12, 1.05);
    hoodShell.position.set(0, 0.012, -0.024);
    hoodShell.castShadow = true;
    hoodShell.receiveShadow = true;
    headGroup.add(hoodShell);

    // Subtle soft cepol / bun contour at lower back for an authentic Indonesian hijab silhouette
    const cepol = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), hijabMat);
    cepol.scale.set(1.04, 0.84, 0.82);
    cepol.position.set(0, -0.018, -0.12);
    cepol.castShadow = true;
    headGroup.add(cepol);

    // Delicate inner ciput (under-cap) band tucked cleanly at forehead hairline
    const ciputBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.016, 10, 24, Math.PI * 1.1),
      ciputMat
    );
    ciputBand.scale.set(0.94, 1.08, 0.82);
    ciputBand.position.set(0, 0.0, 0.094);
    ciputBand.rotation.set(-0.12, 0, -Math.PI * 0.05);
    headGroup.add(ciputBand);

    // Oval sculpted face-framing hijab edge (smoothly hugs temples, cheeks & chin)
    const faceFrame = new THREE.Mesh(
      new THREE.TorusGeometry(0.129, 0.026, 12, 28),
      hijabMat
    );
    faceFrame.scale.set(0.95, 1.12, 0.92);
    faceFrame.position.set(0, -0.004, 0.088);
    faceFrame.rotation.x = -0.12;
    faceFrame.castShadow = true;
    faceFrame.receiveShadow = true;
    headGroup.add(faceFrame);

    // Subtle pinched forehead arch (classic neat pet / lipatan dahi)
    const archPeak = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 14, 10),
      hijabMat
    );
    archPeak.scale.set(1.42, 0.56, 0.8);
    archPeak.position.set(0, 0.15, 0.084);
    archPeak.rotation.x = -0.32;
    archPeak.castShadow = true;
    headGroup.add(archPeak);

    // Snug under-chin & neck wrap following the head cleanly (zero bare neck gap)
    const neckWrapProfile = [
      new THREE.Vector2(0.088, -0.22),
      new THREE.Vector2(0.096, -0.165),
      new THREE.Vector2(0.114, -0.122),
      new THREE.Vector2(0.124, -0.092),
    ];
    const neckWrap = new THREE.Mesh(new THREE.LatheGeometry(neckWrapProfile, 20), hijabMat);
    neckWrap.scale.set(0.98, 1.0, 0.94);
    neckWrap.position.set(0, 0, -0.008);
    neckWrap.castShadow = true;
    neckWrap.receiveShadow = true;
    headGroup.add(neckWrap);

    // Small neat chin pin / bros pearl accent
    const pinMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      roughness: 0.25,
      metalness: 0.7,
    });
    const chinPin = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), pinMat);
    chinPin.position.set(0, -0.155, 0.118);
    headGroup.add(chinPin);

    // 2. Shoulder & chest drapes anchored in bodyPivot so turns keep cloth grounded on torso
    if (hijabStyle === 'syari') {
      // Graceful curved two-layer Khimar Syar'i (bell silhouette, zero traffic-cone edges!)
      const khimarOuterProfile = [
        new THREE.Vector2(0.092, 1.445),
        new THREE.Vector2(0.132, 1.415),
        new THREE.Vector2(0.205, 1.355),
        new THREE.Vector2(0.242, 1.28),
        new THREE.Vector2(0.248, 1.19),
        new THREE.Vector2(0.232, 1.115),
        new THREE.Vector2(0.198, 1.075),
      ];
      const khimarOuter = new THREE.Mesh(
        new THREE.LatheGeometry(khimarOuterProfile, 28),
        hijabMat
      );
      khimarOuter.scale.set(1.02, 1.0, 0.8);
      khimarOuter.position.set(0, 0, 0.004);
      khimarOuter.castShadow = true;
      khimarOuter.receiveShadow = true;
      bodyPivot.add(khimarOuter);

      // Soft upper second layer for authentic double-layer Indonesian khimar depth
      const khimarLayerProfile = [
        new THREE.Vector2(0.098, 1.442),
        new THREE.Vector2(0.145, 1.402),
        new THREE.Vector2(0.214, 1.345),
        new THREE.Vector2(0.238, 1.282),
        new THREE.Vector2(0.216, 1.225),
      ];
      const khimarLayer = new THREE.Mesh(
        new THREE.LatheGeometry(khimarLayerProfile, 26),
        ciputMat
      );
      khimarLayer.scale.set(1.03, 1.0, 0.82);
      khimarLayer.position.set(0, 0.004, 0.004);
      khimarLayer.castShadow = true;
      bodyPivot.add(khimarLayer);

      // Gently rounded front drape lip softening the chest hem
      const frontHem = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 12), hijabMat);
      frontHem.scale.set(1.12, 0.54, 0.36);
      frontHem.position.set(0, 1.12, 0.135);
      frontHem.castShadow = true;
      bodyPivot.add(frontHem);

      // Soft back drape curve rounding the lower back hem
      const backHem = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 12), hijabMat);
      backHem.scale.set(1.14, 0.56, 0.34);
      backHem.position.set(0, 1.13, -0.13);
      backHem.castShadow = true;
      bodyPivot.add(backHem);
    } else if (hijabStyle === 'pashmina') {
      // Softly coiled Pashmina wrap around neck & collarbones
      const neckCoil = new THREE.Mesh(
        new THREE.TorusGeometry(0.105, 0.036, 12, 24),
        hijabMat
      );
      neckCoil.scale.set(1.06, 0.96, 1.12);
      neckCoil.rotation.x = Math.PI / 2 - 0.16;
      neckCoil.position.set(0, 1.41, 0.01);
      neckCoil.castShadow = true;
      neckCoil.receiveShadow = true;
      bodyPivot.add(neckCoil);

      // Second gentle asymmetrical wrap fold
      const wrapFold = new THREE.Mesh(
        new THREE.TorusGeometry(0.116, 0.026, 10, 22),
        ciputMat
      );
      wrapFold.scale.set(1.04, 0.9, 1.06);
      wrapFold.rotation.set(Math.PI / 2 + 0.12, 0.16, -0.18);
      wrapFold.position.set(0.008, 1.385, 0.012);
      bodyPivot.add(wrapFold);

      // Contoured collar drape hugging upper chest & shoulders softly
      const pashBaseProfile = [
        new THREE.Vector2(0.092, 1.43),
        new THREE.Vector2(0.145, 1.39),
        new THREE.Vector2(0.198, 1.345),
        new THREE.Vector2(0.205, 1.29),
      ];
      const pashBase = new THREE.Mesh(new THREE.LatheGeometry(pashBaseProfile, 24), hijabMat);
      pashBase.scale.set(1.04, 1.0, 0.76);
      pashBase.position.set(0, 0, 0.002);
      pashBase.castShadow = true;
      bodyPivot.add(pashBase);

      // Flowing curved front-right pashmina tail (flattened around local z=0, then positioned flush on chest)
      const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.055, 1.4, -0.025),
        new THREE.Vector3(0.105, 1.32, 0.015),
        new THREE.Vector3(0.118, 1.2, 0.022),
        new THREE.Vector3(0.108, 1.07, 0.004),
      ]);
      const tailGeo = new THREE.TubeGeometry(tailCurve, 18, 0.044, 10, false);
      tailGeo.scale(1.0, 1.0, 0.42);
      const tail = new THREE.Mesh(tailGeo, hijabMat);
      tail.position.set(0, 0, 0.132);
      tail.castShadow = true;
      tail.receiveShadow = true;
      bodyPivot.add(tail);

      // Secondary softly tucked back-left flowing end for balanced 360° silhouette
      const backTailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.068, 1.4, 0.02),
        new THREE.Vector3(-0.108, 1.3, -0.012),
        new THREE.Vector3(-0.095, 1.17, -0.018),
      ]);
      const backTailGeo = new THREE.TubeGeometry(backTailCurve, 14, 0.042, 10, false);
      backTailGeo.scale(1.0, 1.0, 0.42);
      const backTail = new THREE.Mesh(backTailGeo, hijabMat);
      backTail.position.set(0, 0, -0.125);
      backTail.castShadow = true;
      bodyPivot.add(backTail);
    } else {
      // Classic neat Hijab Segi Empat: snug collar shawl + signature front & back rounded V-drapes
      const segiProfile = [
        new THREE.Vector2(0.09, 1.435),
        new THREE.Vector2(0.138, 1.395),
        new THREE.Vector2(0.198, 1.345),
        new THREE.Vector2(0.208, 1.292),
        new THREE.Vector2(0.184, 1.258),
      ];
      const segiCollar = new THREE.Mesh(new THREE.LatheGeometry(segiProfile, 24), hijabMat);
      segiCollar.scale.set(1.04, 1.0, 0.76);
      segiCollar.position.set(0, 0, 0.002);
      segiCollar.castShadow = true;
      segiCollar.receiveShadow = true;
      bodyPivot.add(segiCollar);

      // Rounded folded front V-point lying smoothly against the upper chest
      const vFrontShape = new THREE.Shape();
      vFrontShape.moveTo(-0.145, 0.14);
      vFrontShape.quadraticCurveTo(0, 0.165, 0.145, 0.14);
      vFrontShape.quadraticCurveTo(0.095, -0.02, 0.018, -0.115);
      vFrontShape.quadraticCurveTo(0, -0.132, -0.018, -0.115);
      vFrontShape.quadraticCurveTo(-0.095, -0.02, -0.145, 0.14);
      const vFrontGeo = new THREE.ExtrudeGeometry(vFrontShape, {
        depth: 0.024,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 3,
      });
      vFrontGeo.center();
      const vFront = new THREE.Mesh(vFrontGeo, hijabMat);
      vFront.position.set(0, 1.268, 0.125);
      vFront.rotation.x = -0.18;
      vFront.castShadow = true;
      vFront.receiveShadow = true;
      bodyPivot.add(vFront);

      // Tidy rounded back V-point completing the square scarf silhouette
      const vBack = new THREE.Mesh(vFrontGeo.clone(), hijabMat);
      vBack.scale.set(1.02, 0.94, 0.9);
      vBack.position.set(0, 1.278, -0.12);
      vBack.rotation.set(-0.16, Math.PI, 0);
      vBack.castShadow = true;
      bodyPivot.add(vBack);
    }
  } else {
    // Render base hairstyle first so hats/peci sit naturally on top of hair
    if (hairStyle === 'cepak') {
      const buzz = new THREE.Mesh(
        new THREE.SphereGeometry(0.163, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
        hairMat
      );
      buzz.scale.set(0.87, 1.04, 0.97);
      buzz.rotation.x = -0.34;
      buzz.position.set(0, 0.018, -0.012);
      headGroup.add(buzz);
    } else if (hairStyle === 'belah') {
      const hairCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.167, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
        hairMat
      );
      hairCap.scale.set(0.9, 1.05, 1.0);
      hairCap.rotation.x = -0.3;
      hairCap.position.set(0, 0.02, -0.012);
      hairCap.castShadow = true;
      const sideSweepL = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), hairMat);
      sideSweepL.scale.set(1.25, 0.56, 0.85);
      sideSweepL.position.set(-0.06, 0.135, 0.082);
      sideSweepL.rotation.z = 0.28;
      const sideSweepR = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), hairMat);
      sideSweepR.scale.set(1.1, 0.52, 0.8);
      sideSweepR.position.set(0.068, 0.135, 0.08);
      sideSweepR.rotation.z = -0.3;
      headGroup.add(hairCap, sideSweepL, sideSweepR);
    } else if (hairStyle === 'gondrong') {
      const hairCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
        hairMat
      );
      hairCap.scale.set(0.92, 1.07, 1.02);
      hairCap.rotation.x = -0.28;
      hairCap.position.set(0, 0.02, -0.012);
      const longBack = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.175, 0.34, 14), hairMat);
      longBack.scale.set(1.05, 1, 0.58);
      longBack.position.set(0, -0.14, -0.095);
      longBack.castShadow = true;
      headGroup.add(hairCap, longBack);
    } else if (hairStyle === 'bob') {
      const bobCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.176, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
        hairMat
      );
      bobCap.scale.set(0.96, 1.08, 1.02);
      bobCap.rotation.x = -0.28;
      bobCap.position.set(0, 0.01, -0.018);
      const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.052, 0.06), hairMat);
      bangs.position.set(0, 0.12, 0.11);
      bangs.rotation.x = 0.2;
      headGroup.add(bobCap, bangs);
    } else if (hairStyle === 'kuncir') {
      const hairCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.168, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
        hairMat
      );
      hairCap.scale.set(0.91, 1.06, 1.0);
      hairCap.rotation.x = -0.32;
      hairCap.position.set(0, 0.02, -0.012);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.014, 6, 12), accentMat);
      tie.position.set(0, 0.05, -0.175);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.26, 10), hairMat);
      tail.position.set(0, -0.06, -0.21);
      tail.rotation.x = -0.25;
      tail.castShadow = true;
      headGroup.add(hairCap, tie, tail);
    } else if (hairStyle === 'cepol') {
      const hairCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.168, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
        hairMat
      );
      hairCap.scale.set(0.91, 1.06, 1.0);
      hairCap.rotation.x = -0.32;
      hairCap.position.set(0, 0.02, -0.012);
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), hairMat);
      bun.position.set(0, 0.09, -0.175);
      bun.castShadow = true;
      const scrunch = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 14), accentMat);
      scrunch.position.set(0, 0.085, -0.145);
      headGroup.add(hairCap, bun, scrunch);
    } else {
      // Textured short curly/cropped hair cap (default)
      const hairCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.168, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
        hairMat
      );
      hairCap.scale.set(0.9, 1.06, 1.0);
      hairCap.rotation.x = -0.32;
      hairCap.position.set(0, 0.02, -0.012);
      hairCap.castShadow = true;
      headGroup.add(hairCap);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), hairMat);
        puff.position.set(Math.cos(ang) * 0.072, 0.145, Math.sin(ang) * 0.072 - 0.01);
        puff.scale.set(1.15, 0.72, 1.05);
        headGroup.add(puff);
      }
    }

    if (costume.hasPeci) {
      const peci = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.138, 0.11, 18), darkMat);
      peci.scale.set(0.94, 1, 1.15);
      peci.position.set(0, 0.135, -0.005);
      peci.rotation.x = -0.08;
      peci.castShadow = true;
      headGroup.add(peci);
    } else if (costume.hasCapBack) {
      const capDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.172, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
        accentMat
      );
      capDome.scale.set(0.92, 1.04, 1.04);
      capDome.position.set(0, 0.04, -0.005);
      capDome.castShadow = true;
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.135, 0.02, 14, 1, false, Math.PI * 0.5, Math.PI),
        accentMat
      );
      brim.position.set(0, 0.05, -0.145);
      brim.rotation.x = 0.12;
      headGroup.add(capDome, brim);
    } else if (costume.hasCapFront) {
      const capDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.172, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
        accentMat
      );
      capDome.scale.set(0.92, 1.04, 1.04);
      capDome.position.set(0, 0.04, -0.005);
      capDome.castShadow = true;
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.138, 0.02, 14, 1, false, -Math.PI * 0.5, Math.PI),
        accentMat
      );
      brim.position.set(0, 0.068, 0.145);
      brim.rotation.x = -0.08;
      headGroup.add(capDome, brim);
    }
  }

  bodyPivot.add(headGroup);

  // --- Articulated Arms (shoulder cap -> sleeve -> elbow -> bare forearm -> contoured hand) ---
  const shoulderGeo = new THREE.SphereGeometry(0.076, 12, 10);
  const sleeveGeo = new THREE.CylinderGeometry(0.068, 0.056, 0.18, 12);
  const bicepGeo = new THREE.CylinderGeometry(0.054, 0.048, 0.14, 10);
  const elbowGeo = new THREE.SphereGeometry(0.046, 10, 8);
  const forearmGeo = new THREE.CylinderGeometry(0.047, 0.036, 0.25, 10);
  const palmGeo = new THREE.SphereGeometry(0.042, 10, 8);

  const isLongSleeve = topStyle === 'hoodie' || topStyle === 'koko' || topStyle === 'blus';
  const buildArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * (shoulderW + 0.02), 1.32, 0);

    const shoulderCap = new THREE.Mesh(shoulderGeo, shirtMat);
    shoulderCap.scale.set(1.0, 0.96, 0.96);
    shoulderCap.castShadow = true;
    arm.add(shoulderCap);

    const sleeve = new THREE.Mesh(sleeveGeo, shirtMat);
    sleeve.position.y = -0.085;
    sleeve.castShadow = true;
    arm.add(sleeve);

    const bicep = new THREE.Mesh(bicepGeo, isLongSleeve ? shirtMat : skinMat);
    bicep.position.y = -0.21;
    bicep.castShadow = true;
    arm.add(bicep);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.28, 0);

    const elbow = new THREE.Mesh(elbowGeo, skinMat);
    forearm.add(elbow);

    const forearmMesh = new THREE.Mesh(forearmGeo, skinMat);
    forearmMesh.position.y = -0.125;
    forearmMesh.castShadow = true;
    forearm.add(forearmMesh);

    const hand = new THREE.Mesh(palmGeo, skinMat);
    hand.scale.set(0.75, 1.32, 1.02);
    hand.position.set(0, -0.275, 0.008);
    hand.castShadow = true;
    forearm.add(hand);

    arm.add(forearm);
    // Natural slightly relaxed arm hang away from torso
    arm.rotation.z = side * 0.09;
    forearm.rotation.x = -0.22;
    return { arm, forearm };
  };

  const { arm: leftArm, forearm: leftForearm } = buildArm(-1);
  const { arm: rightArm, forearm: rightForearm } = buildArm(1);
  bodyPivot.add(leftArm, rightArm);

  let phoneScreen: THREE.Mesh | undefined;
  let phoneScreenMat: THREE.MeshStandardMaterial | undefined;
  let flashlightCone: THREE.Mesh | undefined;
  let headlampGroup: THREE.Group | undefined;
  let headlampLensMat: THREE.MeshStandardMaterial | undefined;
  let headlampSpot: THREE.SpotLight | undefined;
  let headlampCone: THREE.Mesh | undefined;

  if (withPhone) {
    // 3D Smartphone held in right forearm hand
    const phoneGroup = new THREE.Group();
    phoneGroup.position.set(0.01, -0.29, 0.06);
    phoneGroup.rotation.x = -Math.PI * 0.35;

    const phoneBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.21, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.35, metalness: 0.55 })
    );
    phoneBody.castShadow = true;
    phoneGroup.add(phoneBody);

    phoneScreenMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x25a366,
      emissiveIntensity: 0.15,
      roughness: 0.2,
    });
    phoneScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.175), phoneScreenMat);
    phoneScreen.position.z = 0.012;
    phoneGroup.add(phoneScreen);
    rightForearm.add(phoneGroup);

    // Forehead-mounted LED Headlamp (senter kepala) with real SpotLight + volumetric beam cone
    headlampGroup = new THREE.Group();
    headlampGroup.name = 'PlayerHeadlamp';

    const strapMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.166, 0.014, 8, 22), strapMat);
    strap.rotation.x = Math.PI / 2;
    strap.scale.set(0.96, 1.04, 1.0);
    strap.position.set(0, 0.088, 0.004);
    headlampGroup.add(strap);

    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.096, 0.056, 0.044),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.55 })
    );
    housing.position.set(0, 0.09, 0.172);
    headlampGroup.add(housing);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(0.102, 0.012, 0.048),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.4 })
    );
    trim.position.set(0, 0.118, 0.172);
    headlampGroup.add(trim);

    headlampLensMat = new THREE.MeshStandardMaterial({
      color: 0xfefce8,
      emissive: 0xfff3b0,
      emissiveIntensity: 0.08,
      roughness: 0.15,
    });
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 12), headlampLensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.088, 0.196);
    headlampGroup.add(lens);

    // Keep forehead LED lens + real SpotLight beam without the distracting giant translucent cone
    headlampCone = undefined;
    flashlightCone = undefined;

    // Real dynamic SpotLight casting crisp headlamp beam on ground, walls & threats
    headlampSpot = new THREE.SpotLight(0xfff1c9, 0, 24, Math.PI / 4.8, 0.58, 1.35);
    headlampSpot.position.set(0, 0.09, 0.21);
    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(0, -1.65, 8.4);
    headlampGroup.add(spotTarget);
    headlampSpot.target = spotTarget;
    headlampGroup.add(headlampSpot);

    headGroup.add(headlampGroup);
  }

  // Carried quest item slot (gas LPG melon / paket / kecap)
  const carriedProp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.28, 12),
    new THREE.MeshStandardMaterial({ color: 0x43a047, roughness: 0.45, metalness: 0.15 })
  );
  carriedProp.position.set(-0.3, 0.9, 0.18);
  carriedProp.visible = false;
  carriedProp.castShadow = true;
  bodyPivot.add(carriedProp);

  // Compute foot-sole offset once from rest-pose bounding box so origin sits flush at the soles (y = 0)
  root.updateMatrixWorld(true);
  const restBox = new THREE.Box3().setFromObject(bodyPivot);
  const footOffsetY = Number.isFinite(restBox.min.y) ? -restBox.min.y : 0;
  const rawHeadH = Number.isFinite(restBox.max.y - restBox.min.y)
    ? restBox.max.y - restBox.min.y
    : 1.72;
  const modelOffset = new THREE.Group();
  modelOffset.name = 'modelFootOffset';
  modelOffset.position.y = footOffsetY;
  root.remove(bodyPivot);
  modelOffset.add(bodyPivot);
  root.add(modelOffset);

  // Gently balance procedural custom characters so they match GLB asset heights naturally
  const customBalance = 0.94;
  const effectiveScale = costume.scale * customBalance;
  root.scale.setScalar(effectiveScale);
  return {
    root,
    bodyPivot,
    footOffsetY,
    headHeight: Math.max(1.2, rawHeadH * effectiveScale),
    headGroup,
    leftLeg,
    rightLeg,
    leftLowerLeg,
    rightLowerLeg,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    phoneScreen,
    phoneScreenMat,
    carriedProp,
    flashlightCone,
    headlampGroup,
    headlampLensMat,
    headlampSpot,
    headlampCone,
  };
}

export function buildNpcGroup(npc: NpcProfile, textures: ProceduralTextures): {
  id: AnyNpcId;
  rig: CharacterRig;
  marker: THREE.Mesh;
} {
  const costume: RoleCostume = {
    skin: npc.skin,
    shirt: npc.shirt,
    lower: npc.lower,
    accent: npc.isFemale ? 0xf4d35e : 0x22252a,
    hair: npc.hair,
    footwear: 0x4e3629,
    scale: npc.isFemale ? 0.95 : 1.0,
    isSarung: npc.id === 'pak_jai' || npc.id === 'cak_madura',
    isDaster: npc.id === 'bu_loloh',
    hasPeci: npc.hasPeci,
    hasMustache: npc.hasMustache,
    hasHijab: npc.hasHijab,
    hijabStyle: npc.hijabStyle,
    hijabColor: npc.hijabColor,
    hasShoppingBag: npc.hasApron,
    isFemale: npc.isFemale,
    moveSpeed: 0,
    sprintMultiplier: 1,
  };
  const rig = buildCharacterRig(costume, textures, false);

  // Iconic horizontal red-white striped Sakera shirt for Cak Mat (Warung Madura)
  if (npc.id === 'cak_madura') {
    const stripeCanvas = document.createElement('canvas');
    stripeCanvas.width = 64;
    stripeCanvas.height = 64;
    const sctx = stripeCanvas.getContext('2d');
    if (sctx) {
      sctx.fillStyle = '#ffffff';
      sctx.fillRect(0, 0, 64, 64);
      sctx.fillStyle = '#dc2626';
      for (let y = 0; y < 64; y += 16) {
        sctx.fillRect(0, y, 64, 8);
      }
    }
    const stripeTex = new THREE.CanvasTexture(stripeCanvas);
    stripeTex.colorSpace = THREE.SRGBColorSpace;
    stripeTex.wrapS = THREE.RepeatWrapping;
    stripeTex.wrapT = THREE.RepeatWrapping;
    const targetHex = npc.shirt;
    rig.root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mat = obj.material;
      if (mat instanceof THREE.MeshStandardMaterial && mat.color.getHex() === targetHex) {
        const striped = mat.clone();
        striped.color.setHex(0xffffff);
        striped.map = stripeTex;
        striped.needsUpdate = true;
        obj.material = striped;
      }
    });
  }

  // Bu Loloh's signature sapu lidi broom!
  if (npc.hasBroom) {
    const broomGroup = new THREE.Group();
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 1.35, 6),
      new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.9 })
    );
    stick.position.y = -0.15;
    const head = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.42, 7),
      new THREE.MeshStandardMaterial({ color: 0xd4a359, roughness: 0.95 })
    );
    head.position.y = -0.82;
    broomGroup.add(stick, head);
    broomGroup.position.set(0.06, -0.35, 0.14);
    broomGroup.rotation.z = -0.25;
    rig.rightArm.add(broomGroup);
  }

  // Subtle floating diamond indicator above NPC head
  const markerMat = new THREE.MeshStandardMaterial({
    color: npc.accentColor,
    emissive: npc.accentColor,
    emissiveIntensity: 0.4,
    roughness: 0.35,
  });
  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), markerMat);
  marker.position.set(0, 2.35, 0);
  marker.userData.labelKind = 'character';
  rig.root.add(marker);

  rig.root.position.set(npc.x, 0, npc.z);
  rig.root.rotation.y = npc.rotY;

  return { id: npc.id, rig, marker };
}

export function buildExtrudedHouse(
  b: MapBuilding,
  textures: ProceduralTextures,
  windowMats: THREE.MeshStandardMaterial[]
): THREE.Group {
  const g = new THREE.Group();
  if (b.polygon.length < 3) return g;

  // Center shape around origin for easy roof & bounds math
  const shape = new THREE.Shape();
  shape.moveTo(b.polygon[0].x - b.cx, -(b.polygon[0].z - b.cz));
  for (let i = 1; i < b.polygon.length; i++) {
    shape.lineTo(b.polygon[i].x - b.cx, -(b.polygon[i].z - b.cz));
  }
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: b.height,
    bevelEnabled: false,
  });
  extrudeGeo.rotateX(-Math.PI / 2);

  const wallMat = new THREE.MeshStandardMaterial({
    color: b.wallColor ?? 0xe8dfd1,
    map: textures.plaster,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.plasterRoughness,
    aoMap: textures.plasterAo,
    aoMapIntensity: 0.45,
    roughness: 1.0,
  });
  const wallMesh = new THREE.Mesh(extrudeGeo, wallMat);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  g.add(wallMesh);

  // Measure bounding box for pitched roof
  extrudeGeo.computeBoundingBox();
  const bb = extrudeGeo.boundingBox!;
  const w = Math.max(2.5, bb.max.x - bb.min.x);
  const d = Math.max(2.5, bb.max.z - bb.min.z);

  const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.72, 1.9, 4);
  roofGeo.rotateY(Math.PI / 4);
  roofGeo.scale(w / Math.max(w, d) + 0.14, 1, d / Math.max(w, d) + 0.14);
  const roofMat = new THREE.MeshStandardMaterial({
    color: b.roofColor ?? 0xa14d3a,
    map: textures.roof,
    normalMap: textures.roofNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.roofRoughness,
    aoMap: textures.roofAo,
    aoMapIntensity: 0.6,
    roughness: 1.0,
  });
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.set((bb.min.x + bb.max.x) / 2, b.height + 0.9, (bb.min.z + bb.max.z) / 2);
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Simple door + window on south-facing side
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.8 });
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 0.12), doorMat);
  door.position.set(0, 1.0, bb.max.z + 0.04);
  g.add(door);

  const winMat = new THREE.MeshPhysicalMaterial({
    color: 0x4b6375,
    emissive: 0xffd166,
    emissiveIntensity: 0.05,
    roughness: 0.14,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 0.95,
    envMapIntensity: 1.35,
  });
  windowMats.push(winMat);
  const win = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.0, 0.12), winMat);
  win.position.set(w * 0.22, 1.75, bb.max.z + 0.04);
  g.add(win);

  g.position.set(b.cx, 0, b.cz);
  return g;
}

export function buildLandmarkZone(
  b: MapBuilding,
  accentHex: number,
  fillHex: number
): THREE.Group {
  const g = new THREE.Group();
  if (b.polygon.length < 3) return g;

  const shape = new THREE.Shape();
  shape.moveTo(b.polygon[0].x - b.cx, -(b.polygon[0].z - b.cz));
  for (let i = 1; i < b.polygon.length; i++) {
    shape.lineTo(b.polygon[i].x - b.cx, -(b.polygon[i].z - b.cz));
  }
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const pad = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      color: fillHex,
      roughness: 0.94,
      transparent: true,
      opacity: 0.42,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  pad.position.y = 0.06;
  pad.receiveShadow = true;
  g.add(pad);

  // Subtle low perimeter curb so users clearly recognize the campus/school boundary
  const borderMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.72,
    metalness: 0.1,
  });
  for (let i = 0; i < b.polygon.length; i++) {
    const p0 = b.polygon[i];
    const p1 = b.polygon[(i + 1) % b.polygon.length];
    const ax = p0.x - b.cx;
    const az = p0.z - b.cz;
    const bx = p1.x - b.cx;
    const bz = p1.z - b.cz;
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.8) continue;
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, len + 0.35), borderMat);
    curb.position.set((ax + bx) / 2, 0.22, (az + bz) / 2);
    curb.rotation.y = Math.atan2(dx, dz);
    curb.receiveShadow = true;
    g.add(curb);
  }

  g.position.set(b.cx, 0, b.cz);
  return g;
}

export function buildMallLandmark(
  b: MapBuilding,
  wallHex: number,
  accentHex: number,
  textures: ProceduralTextures,
  windowMats: THREE.MeshStandardMaterial[]
): THREE.Group {
  const g = new THREE.Group();
  if (b.polygon.length < 3) return g;

  const shape = new THREE.Shape();
  shape.moveTo(b.polygon[0].x - b.cx, -(b.polygon[0].z - b.cz));
  for (let i = 1; i < b.polygon.length; i++) {
    shape.lineTo(b.polygon[i].x - b.cx, -(b.polygon[i].z - b.cz));
  }
  shape.closePath();

  const h = Math.max(6.5, b.height);
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
  bodyGeo.rotateX(-Math.PI / 2);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: wallHex,
    map: textures.plaster,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: textures.plasterRoughness,
    aoMap: textures.plasterAo,
    aoMapIntensity: 0.4,
    roughness: 0.9,
    metalness: 0.08,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Colored upper fascia / parapet trim band
  const bandGeo = new THREE.ExtrudeGeometry(shape, { depth: Math.min(2.2, h * 0.2), bevelEnabled: false });
  bandGeo.rotateX(-Math.PI / 2);
  const bandMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.42,
    metalness: 0.2,
  });
  const band = new THREE.Mesh(bandGeo, bandMat);
  band.position.y = h - Math.min(2.0, h * 0.18);
  band.scale.set(1.015, 1, 1.015);
  g.add(band);

  // Subtle lit glass band midway up for commercial/campus depth
  const glassGeo = new THREE.ExtrudeGeometry(shape, { depth: Math.min(2.6, h * 0.28), bevelEnabled: false });
  glassGeo.rotateX(-Math.PI / 2);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b607a,
    emissive: 0xffe4a8,
    emissiveIntensity: 0.08,
    roughness: 0.12,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 1.0,
    envMapIntensity: 1.5,
  });
  windowMats.push(glassMat);
  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.position.y = h * 0.36;
  glass.scale.set(1.01, 1, 1.01);
  g.add(glass);

  // Flat roof slab slightly inset
  const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.55, bevelEnabled: false });
  roofGeo.rotateX(-Math.PI / 2);
  const roof = new THREE.Mesh(
    roofGeo,
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 })
  );
  roof.position.y = h + 0.05;
  roof.receiveShadow = true;
  g.add(roof);

  g.position.set(b.cx, 0, b.cz);
  return g;
}

export function buildDomeLandmark(
  b: MapBuilding,
  textures: ProceduralTextures
): THREE.Group {
  const g = new THREE.Group();
  if (b.polygon.length < 3) return g;

  const shape = new THREE.Shape();
  shape.moveTo(b.polygon[0].x - b.cx, -(b.polygon[0].z - b.cz));
  for (let i = 1; i < b.polygon.length; i++) {
    shape.lineTo(b.polygon[i].x - b.cx, -(b.polygon[i].z - b.cz));
  }
  shape.closePath();

  const baseH = Math.max(7, b.height * 0.52);
  const baseGeo = new THREE.ExtrudeGeometry(shape, { depth: baseH, bevelEnabled: false });
  baseGeo.rotateX(-Math.PI / 2);
  baseGeo.computeBoundingBox();
  const bb = baseGeo.boundingBox!;
  const bw = Math.max(8, bb.max.x - bb.min.x);
  const bd = Math.max(8, bb.max.z - bb.min.z);

  const base = new THREE.Mesh(
    baseGeo,
    new THREE.MeshStandardMaterial({
      color: 0xeef2f6,
      map: textures.plaster,
      normalMap: textures.plasterNormal,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: textures.plasterRoughness,
      aoMap: textures.plasterAo,
      aoMapIntensity: 0.35,
      roughness: 0.9,
    })
  );
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const rx = bw * 0.46;
  const rz = bd * 0.46;
  const domeGeo = new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  domeGeo.scale(rx, Math.max(10, b.height * 0.75), rz);
  const dome = new THREE.Mesh(
    domeGeo,
    new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      roughness: 0.36,
      metalness: 0.25,
    })
  );
  dome.position.set((bb.min.x + bb.max.x) / 2, baseH - 0.5, (bb.min.z + bb.max.z) / 2);
  dome.castShadow = true;
  dome.receiveShadow = true;
  g.add(dome);

  // Accent ring rim under dome
  const ring = new THREE.Mesh(
    new THREE.CylinderGeometry(rx * 1.01, rx * 1.03, 1.35, 24),
    new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.38, metalness: 0.45 })
  );
  ring.scale.set(1, 1, rz / rx);
  ring.position.set((bb.min.x + bb.max.x) / 2, baseH, (bb.min.z + bb.max.z) / 2);
  g.add(ring);

  g.position.set(b.cx, 0, b.cz);
  return g;
}

export function buildPoskamling(
  textures: ProceduralTextures,
  level = 1,
  customLabel?: string
): {
  group: THREE.Group;
  kentonganMesh: THREE.Mesh;
  lampBulb: THREE.MeshStandardMaterial;
} {
  const cleanLabel = customLabel?.trim();
  const signTex = cleanLabel
    ? createDynamicSignTexture(
        '#1f3a2e',
        '#f2b705',
        cleanLabel.toUpperCase(),
        'Ronda Malam · Keamanan Warga',
        '#fef3c7',
        textures.signPoskamling.anisotropy || 4
      )
    : textures.signPoskamling;
  const lv = Math.max(1, Math.min(3, Math.floor(level)));
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6d4c3d, roughness: 0.88 });
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0xb99863, roughness: 0.84 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7b756d, roughness: 0.92 });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xf4eee1,
    map: textures.plaster,
    roughness: 0.85,
  });
  const greenRoofMat = new THREE.MeshStandardMaterial({ color: 0x2f6b4b, roughness: 0.72 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.35, metalness: 0.45 });

  // Hanging light bulb material (shared across terrace lanterns so night glow stays synced)
  const lampBulb = new THREE.MeshStandardMaterial({
    color: 0xfff3b0,
    emissive: 0xffc857,
    emissiveIntensity: lv >= 2 ? 0.55 : 0.2,
    roughness: 0.2,
  });

  if (lv === 3) {
    // Lv 3: Balai RT 2 Lantai with enclosed lower hall, upper open balcony, tiled hip roof & red-white flagpole
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.5, 5.4), stoneMat);
    plinth.position.y = 0.25;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    const step = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 0.9), stoneMat);
    step.position.set(0, 0.125, 3.05);
    step.receiveShadow = true;
    g.add(step);

    // Ground floor enclosed Balai RT hall
    const lowerHall = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.75, 4.4), creamMat);
    lowerHall.position.y = 1.875;
    lowerHall.castShadow = true;
    lowerHall.receiveShadow = true;
    g.add(lowerHall);

    const trimLower = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.24, 4.7), greenRoofMat);
    trimLower.position.y = 3.28;
    g.add(trimLower);

    // Double wood door + warm illuminated front windows
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.0, 0.14), woodMat);
    door.position.set(0, 1.5, 2.22);
    g.add(door);

    const winMat = new THREE.MeshStandardMaterial({
      color: 0xfff5d6,
      emissive: 0xffc857,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    [-1.85, 1.85].forEach((wx) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.95, 0.12), winMat);
      w.position.set(wx, 1.85, 2.22);
      g.add(w);
    });

    // Second floor slab & balcony parapet
    const floor2 = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.26, 5.1), stoneMat);
    floor2.position.y = 3.45;
    floor2.castShadow = true;
    floor2.receiveShadow = true;
    g.add(floor2);

    const railFront = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.72, 0.14), woodMat);
    railFront.position.set(0, 3.94, 2.42);
    const railBack = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.72, 0.14), woodMat);
    railBack.position.set(0, 3.94, -2.42);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 4.9), woodMat);
    railL.position.set(-3.08, 3.94, 0);
    const railR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 4.9), woodMat);
    railR.position.set(3.08, 3.94, 0);
    const railCap = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.1, 0.22), goldMat);
    railCap.position.set(0, 4.32, 2.42);
    g.add(railFront, railBack, railL, railR, railCap);

    // Upper open pavilion pillars
    [
      [-2.85, -2.15],
      [2.85, -2.15],
      [-2.85, 2.15],
      [2.85, 2.15],
      [0, -2.15],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.45, 0.24), creamMat);
      p.position.set(px, 4.8, pz);
      p.castShadow = true;
      g.add(p);
    });

    // Upper back wall panel & bench
    const upperBack = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.4, 0.22), creamMat);
    upperBack.position.set(0, 4.8, -2.15);
    g.add(upperBack);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 1.0), bambooMat);
    bench.position.set(0, 4.0, -1.35);
    g.add(bench);

    // Grand tiered hip roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.9, 1.9, 4), greenRoofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.16, 1, 0.92);
    roof.position.y = 6.95;
    roof.castShadow = true;
    g.add(roof);

    const roofFinial = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldMat);
    roofFinial.position.y = 8.0;
    g.add(roofFinial);

    // Signboard on balcony fascia
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.5, 0.95),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 })
    );
    sign.position.set(0, 3.72, 2.55);
    g.add(sign);

    // Twin front lanterns
    [-2.55, 2.55].forEach((lx) => {
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), lampBulb);
      globe.position.set(lx, 2.75, 2.52);
      g.add(globe);
    });
    const upperBulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), lampBulb);
    upperBulb.position.set(0, 5.75, 0);
    g.add(upperBulb);

    // Red-white Indonesian flagpole beside entrance
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.07, 6.2, 8),
      new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.35, metalness: 0.65 })
    );
    pole.position.set(3.55, 3.1, 2.45);
    pole.castShadow = true;
    g.add(pole);
    const flagRed = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.38, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xc93b3b, roughness: 0.6 })
    );
    flagRed.position.set(4.15, 5.85, 2.45);
    const flagWhite = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.38, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 })
    );
    flagWhite.position.set(4.15, 5.47, 2.45);
    g.add(flagRed, flagWhite);

    // Hanging Kentongan on ground porch
    const kentonganMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 1.0, 10),
      new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.65 })
    );
    kentonganMesh.position.set(-2.5, 2.0, 2.5);
    kentonganMesh.castShadow = true;
    g.add(kentonganMesh);

    return { group: g, kentonganMesh, lampBulb };
  }

  // Raised floor platform (Lv 2 wider stone terrace)
  const baseW = lv === 2 ? 5.6 : 4.4;
  const baseD = lv === 2 ? 4.4 : 3.6;
  const base = new THREE.Mesh(new THREE.BoxGeometry(baseW, 0.45, baseD), stoneMat);
  base.position.y = 0.225;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  if (lv === 2) {
    // Low cream wainscot walls & trim
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(5.1, 1.3, 0.22), creamMat);
    backWall.position.set(0, 1.1, -1.85);
    backWall.castShadow = true;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.95, 3.6), creamMat);
    leftWall.position.set(-2.45, 0.92, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.95, 3.6), creamMat);
    rightWall.position.set(2.45, 0.92, 0);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.95, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x2a6f4e, roughness: 0.6 })
    );
    board.position.set(1.6, 1.75, -1.7);
    g.add(backWall, leftWall, rightWall, board);
  }

  // 4 pillars
  const pxSpan = lv === 2 ? 2.4 : 1.9;
  const pzSpan = lv === 2 ? 1.85 : 1.5;
  const pillarGeo = new THREE.BoxGeometry(lv === 2 ? 0.28 : 0.24, 2.8, lv === 2 ? 0.28 : 0.24);
  [
    [-pxSpan, -pzSpan],
    [pxSpan, -pzSpan],
    [-pxSpan, pzSpan],
    [pxSpan, pzSpan],
  ].forEach(([px, pz]) => {
    const p = new THREE.Mesh(pillarGeo, lv === 2 ? creamMat : woodMat);
    p.position.set(px, 1.8, pz);
    p.castShadow = true;
    g.add(p);
  });

  // Bench inside
  const bench = new THREE.Mesh(
    new THREE.BoxGeometry(lv === 2 ? 4.2 : 3.4, 0.16, 1.1),
    bambooMat
  );
  bench.position.set(0, 0.85, lv === 2 ? -1.2 : -1.0);
  bench.castShadow = true;
  g.add(bench);

  // Roof
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(lv === 2 ? 4.25 : 3.5, lv === 2 ? 1.7 : 1.5, 4),
    greenRoofMat
  );
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.12, 1, 0.9);
  roof.position.y = lv === 2 ? 3.85 : 3.7;
  roof.castShadow = true;
  g.add(roof);

  if (lv === 2) {
    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), goldMat);
    cap.position.y = 4.78;
    g.add(cap);
    [-pxSpan, pxSpan].forEach((lx) => {
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), lampBulb);
      globe.position.set(lx, 2.75, pzSpan + 0.18);
      g.add(globe);
    });
  }

  // Signboard
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(lv === 2 ? 3.2 : 2.8, lv === 2 ? 0.92 : 0.85),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 })
  );
  sign.position.set(0, 3.05, pzSpan + 0.16);
  g.add(sign);

  // Hanging Kentongan!
  const kentonganMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.95, 10),
    new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.7 })
  );
  kentonganMesh.position.set(lv === 2 ? -1.75 : -1.35, 2.15, pzSpan - 0.15);
  kentonganMesh.castShadow = true;
  g.add(kentonganMesh);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), lampBulb);
  bulb.position.set(0, 2.95, 0);
  g.add(bulb);

  return { group: g, kentonganMesh, lampBulb };
}

export function buildWarungMbaSri(
  textures: ProceduralTextures,
  customLabel?: string
): {
  group: THREE.Group;
  lampBulb: THREE.MeshStandardMaterial;
} {
  const cleanLabel = customLabel?.trim();
  const signTex = cleanLabel
    ? createDynamicSignTexture(
        '#9b2c2c',
        '#fef08a',
        cleanLabel.toUpperCase(),
        'Kopi · Gorengan · Gas LPG 3kg',
        '#ffffff',
        textures.signWarung.anisotropy || 4
      )
    : textures.signWarung;
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 3.2, 3.8),
    new THREE.MeshStandardMaterial({
      color: 0xf4e4c1,
      map: textures.plaster,
      normalMap: textures.plasterNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: textures.plasterRoughness,
      aoMap: textures.plasterAo,
      aoMapIntensity: 0.45,
      roughness: 1.0,
    })
  );
  body.position.y = 1.6;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Roof
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(5.8, 0.35, 4.8),
    new THREE.MeshStandardMaterial({ color: 0x9b2c2c, roughness: 0.8 })
  );
  roof.position.set(0, 3.35, 0.35);
  roof.rotation.x = 0.08;
  roof.castShadow = true;
  g.add(roof);

  // Striped awning front
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 0.14, 1.6),
    new THREE.MeshStandardMaterial({ color: 0x2e7d5f, roughness: 0.72 })
  );
  awning.position.set(0, 2.35, 2.55);
  awning.rotation.x = 0.28;
  awning.castShadow = true;
  g.add(awning);

  // Wooden counter
  const counter = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.95, 0.75),
    new THREE.MeshStandardMaterial({ color: 0x8d5b4c, roughness: 0.82 })
  );
  counter.position.set(0, 0.475, 2.1);
  counter.castShadow = true;
  g.add(counter);

  // Stacked LPG 3kg Melon tanks (green!)
  const lpgMat = new THREE.MeshStandardMaterial({ color: 0x43a047, roughness: 0.42, metalness: 0.22 });
  for (let i = 0; i < 3; i++) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.42, 10), lpgMat);
    tank.position.set(-1.95 + (i % 2) * 0.48, i === 2 ? 0.63 : 0.21, 2.25);
    tank.castShadow = true;
    g.add(tank);
  }

  // Blue Galon air
  const galonMat = new THREE.MeshStandardMaterial({
    color: 0x2980b9,
    roughness: 0.25,
    metalness: 0.1,
  });
  const galon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.56, 10), galonMat);
  galon.position.set(1.95, 0.28, 2.25);
  galon.castShadow = true;
  g.add(galon);

  // Signboard
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 0.95),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 })
  );
  sign.position.set(0, 3.05, 2.78);
  g.add(sign);

  const lampBulb = new THREE.MeshStandardMaterial({
    color: 0xfff3b0,
    emissive: 0xffd166,
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), lampBulb);
  bulb.position.set(0, 2.2, 2.55);
  g.add(bulb);

  return { group: g, lampBulb };
}

export function buildWarungMadura(
  textures: ProceduralTextures,
  customLabel?: string,
  customColor?: string
): {
  group: THREE.Group;
  lampBulbs: THREE.MeshStandardMaterial[];
} {
  const g = new THREE.Group();
  const lampBulbs: THREE.MeshStandardMaterial[] = [];
  const validHex =
    customColor && /^#[0-9a-fA-F]{6}$/.test(customColor.trim()) ? customColor.trim() : null;
  const accentHex = validHex ?? '#dc2626';
  const accentNum = new THREE.Color(accentHex).getHex();
  const cleanLabel = customLabel?.trim();
  const aniso = textures.signWarung.anisotropy || 4;

  // Main signboard neon box
  const signTex = createDynamicSignTexture(
    accentHex,
    '#fef08a',
    (cleanLabel || 'WARUNG MADURA 24 JAM').toUpperCase(),
    'Bensin · Sembako · Pulsa · Mie · Kopi',
    '#ffffff',
    aniso
  );
  // Funny 24-hour badge strip
  const bannerTex = createDynamicSignTexture(
    '#1d4ed8',
    '#facc15',
    'BUKA 24 JAM NONSTOP',
    'Tutup Cuma Pas Kiamat Setengah Hari',
    '#ffffff',
    aniso
  );

  // Cream-white plastered shop body
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xfff8eb,
    map: textures.plaster,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: textures.plasterRoughness,
    aoMap: textures.plasterAo,
    aoMapIntensity: 0.4,
    roughness: 1.0,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.4, 4.2), wallMat);
  body.position.y = 1.7;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Iconic lower blue & yellow Madura wall stripes
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.65 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
  const redAccentMat = new THREE.MeshStandardMaterial({ color: accentNum, roughness: 0.58 });

  const baseBlue = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.62, 4.28), blueMat);
  baseBlue.position.y = 0.31;
  g.add(baseBlue);
  const midYellow = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.14, 4.3), yellowMat);
  midYellow.position.y = 0.68;
  g.add(midYellow);

  // Flat-pitched awning roof + iconic top red/blue/yellow fascia
  const roof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.28, 5.1), redAccentMat);
  roof.position.set(0, 3.54, 0.38);
  roof.rotation.x = 0.06;
  roof.castShadow = true;
  g.add(roof);

  // Slanted front canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.12, 1.9), redAccentMat);
  canopy.position.set(0, 2.55, 2.9);
  canopy.rotation.x = 0.2;
  canopy.castShadow = true;
  g.add(canopy);
  const canopyTrimYellow = new THREE.Mesh(new THREE.BoxGeometry(5.96, 0.12, 0.12), yellowMat);
  canopyTrimYellow.position.set(0, 2.34, 3.82);
  g.add(canopyTrimYellow);
  const canopyTrimBlue = new THREE.Mesh(new THREE.BoxGeometry(5.96, 0.12, 0.12), blueMat);
  canopyTrimBlue.position.set(0, 2.22, 3.82);
  g.add(canopyTrimBlue);

  // Two slim steel canopy posts
  const postMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.55, roughness: 0.4 });
  [-2.65, 2.65].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.32, 8), postMat);
    post.position.set(px, 1.16, 3.68);
    post.castShadow = true;
    g.add(post);
  });

  // Glowing 24-hour signboard neon box
  const signFrame = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 1.12, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
  );
  signFrame.position.set(0, 3.28, 3.05);
  signFrame.castShadow = true;
  g.add(signFrame);
  const signGlowMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: new THREE.Color(0xfffbeb),
    emissiveMap: signTex,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });
  lampBulbs.push(signGlowMat);
  const signFront = new THREE.Mesh(new THREE.PlaneGeometry(4.24, 0.98), signGlowMat);
  signFront.position.set(0, 3.28, 3.17);
  g.add(signFront);

  // Lower 24-jam banner strip
  const bannerFront = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.58),
    new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.45 })
  );
  bannerFront.position.set(0, 0.56, 2.74);
  g.add(bannerFront);

  // Etalase kaca (glass display counter) packed with colorful snacks & sachet strips
  const counterBase = new THREE.Mesh(
    new THREE.BoxGeometry(3.3, 0.92, 0.85),
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.55 })
  );
  counterBase.position.set(0, 0.46, 2.3);
  counterBase.castShadow = true;
  g.add(counterBase);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.42,
    roughness: 0.12,
    metalness: 0.2,
  });
  const etalase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.72, 0.74), glassMat);
  etalase.position.set(0, 1.28, 2.3);
  g.add(etalase);
  const etalaseTop = new THREE.Mesh(new THREE.BoxGeometry(3.28, 0.06, 0.82), postMat);
  etalaseTop.position.set(0, 1.66, 2.3);
  g.add(etalaseTop);

  // Colorful snack boxes, kopi sachets & mie instan inside etalase
  const snackColors = [0xef4444, 0xfacc15, 0x22c55e, 0x3b82f6, 0xf97316, 0xec4899];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 6; col++) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.22, 0.28),
        new THREE.MeshStandardMaterial({ color: snackColors[(col + row * 2) % snackColors.length], roughness: 0.5 })
      );
      box.position.set(-1.18 + col * 0.47, 1.06 + row * 0.3, 2.32);
      g.add(box);
    }
  }

  // Hanging colorful sachet strip under canopy
  for (let col = 0; col < 7; col++) {
    const sachet = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.78, 0.04),
      new THREE.MeshStandardMaterial({ color: snackColors[col % snackColors.length], roughness: 0.55 })
    );
    sachet.position.set(-1.8 + col * 0.6, 1.98, 2.75);
    g.add(sachet);
  }

  // PERTAMINI (Bensin Eceran) red box on the left side!
  const pertaminiGroup = new THREE.Group();
  const pmBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 1.48, 0.52),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 })
  );
  pmBody.position.y = 0.74;
  pmBody.castShadow = true;
  pertaminiGroup.add(pmBody);
  const pmHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.42, 0.56),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
  );
  pmHead.position.y = 1.66;
  pertaminiGroup.add(pmHead);
  const pmScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x22c55e, emissiveIntensity: 0.45 })
  );
  pmScreen.position.set(0, 1.18, 0.27);
  pertaminiGroup.add(pmScreen);
  // Amber bensin glass bottles beside Pertamini
  const bensinMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.85,
    roughness: 0.15,
  });
  [-0.48, -0.72].forEach((bx) => {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.38, 8), bensinMat);
    bottle.position.set(bx, 0.2, 0.16);
    pertaminiGroup.add(bottle);
  });
  pertaminiGroup.position.set(-2.55, 0, 2.75);
  g.add(pertaminiGroup);

  // Stacked green LPG 3kg Melon & blue Galon Air on the right side
  const lpgMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.4, metalness: 0.2 });
  for (let i = 0; i < 3; i++) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.42, 10), lpgMat);
    tank.position.set(2.05 + (i % 2) * 0.48, i === 2 ? 0.63 : 0.21, 2.55);
    tank.castShadow = true;
    g.add(tank);
  }
  const galonMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.22, metalness: 0.12 });
  for (let i = 0; i < 2; i++) {
    const galon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.56, 10), galonMat);
    galon.position.set(2.1 + i * 0.48, 0.28, 3.12);
    galon.castShadow = true;
    g.add(galon);
  }

  // Bright fluorescent 24-hour tube lamp under canopy
  const neonTubeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff7ed,
    emissiveIntensity: 0.9,
    roughness: 0.15,
  });
  lampBulbs.push(neonTubeMat);
  const neonTube = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 0.1), neonTubeMat);
  neonTube.position.set(0, 2.42, 2.72);
  g.add(neonTube);

  return { group: g, lampBulbs };
}


export function buildMusala(
  textures: ProceduralTextures,
  level = 1,
  customLabel?: string,
  customColor?: string
): THREE.Group {
  const lv = Math.max(1, Math.min(3, Math.floor(level)));
  const cleanLabel = customLabel?.trim();
  const validAccentHex =
    typeof customColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(customColor.trim())
      ? customColor.trim()
      : null;
  const signTex = cleanLabel
    ? createDynamicSignTexture(
        validAccentHex ?? '#14532d',
        '#dcfce7',
        cleanLabel.toUpperCase(),
        'Tempat Ibadah Warga',
        '#ffffff',
        textures.signMusala.anisotropy || 4
      )
    : textures.signMusala;
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf4f1ea,
    map: textures.plaster,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughnessMap: textures.plasterRoughness,
    aoMap: textures.plasterAo,
    aoMapIntensity: 0.42,
    roughness: 0.96,
  });
  const greenMat = new THREE.MeshStandardMaterial({
    color: validAccentHex ? new THREE.Color(validAccentHex) : 0x1b6e44,
    roughness: 0.42,
    metalness: 0.2,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf2b705,
    roughness: 0.28,
    metalness: 0.72,
  });
  const tileMat = new THREE.MeshStandardMaterial({ color: 0xd8dfd9, roughness: 0.85 });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd166,
    emissiveIntensity: lv >= 2 ? 0.35 : 0.1,
    roughness: 0.3,
  });

  if (lv === 3) {
    // Lv 3: Masjid Agung 2 Lantai + Menara Berkubah Emas
    const courtyard = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.36, 9.2), tileMat);
    courtyard.position.y = 0.18;
    courtyard.receiveShadow = true;
    g.add(courtyard);

    // Ground floor main hall
    const floor1 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.6, 6.8), wallMat);
    floor1.position.y = 2.16;
    floor1.castShadow = true;
    floor1.receiveShadow = true;
    g.add(floor1);

    // Mid green-gold frieze band
    const frieze = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.38, 7.2), greenMat);
    frieze.position.y = 4.02;
    const friezeGold = new THREE.Mesh(new THREE.BoxGeometry(8.72, 0.14, 7.32), goldMat);
    friezeGold.position.y = 4.26;
    g.add(frieze, friezeGold);

    // Second floor hall + roof parapet
    const floor2 = new THREE.Mesh(new THREE.BoxGeometry(7.6, 3.0, 6.2), wallMat);
    floor2.position.y = 5.75;
    floor2.castShadow = true;
    floor2.receiveShadow = true;
    g.add(floor2);

    const parapet = new THREE.Mesh(new THREE.BoxGeometry(8.05, 0.34, 6.65), greenMat);
    parapet.position.y = 7.35;
    const parapetGold = new THREE.Mesh(new THREE.BoxGeometry(8.15, 0.12, 6.75), goldMat);
    parapetGold.position.y = 7.56;
    g.add(parapet, parapetGold);

    // Grand main ribbed golden-green dome
    const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 0.7, 16), wallMat);
    domeBase.position.y = 7.85;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(2.45, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      goldMat
    );
    dome.position.y = 8.1;
    dome.castShadow = true;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.35, 8), goldMat);
    spire.position.y = 11.15;
    g.add(domeBase, dome, spire);

    // Two small flanking green domes
    [-2.8, 2.8].forEach((dx) => {
      const sd = new THREE.Mesh(
        new THREE.SphereGeometry(0.82, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        greenMat
      );
      sd.position.set(dx, 7.6, 1.9);
      const ss = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 8), goldMat);
      ss.position.set(dx, 8.65, 1.9);
      g.add(sd, ss);
    });

    // Tall corner Menara (minaret)
    const mx = 4.55;
    const mz = 2.85;
    const towerBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 9.6, 1.5), wallMat);
    towerBase.position.set(mx, 4.98, mz);
    towerBase.castShadow = true;
    const towerBand = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.4, 1.72), greenMat);
    towerBand.position.set(mx, 9.6, mz);
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.28, 12), goldMat);
    gallery.position.set(mx, 9.95, mz);
    const towerTop = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.65, 1.6, 12), wallMat);
    towerTop.position.set(mx, 10.85, mz);
    const towerDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      goldMat
    );
    towerDome.position.set(mx, 11.6, mz);
    const towerSpire = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.85, 8), goldMat);
    towerSpire.position.set(mx, 12.65, mz);
    g.add(towerBase, towerBand, gallery, towerTop, towerDome, towerSpire);

    // Front portico columns
    [-3.1, -1.55, 1.55, 3.1].forEach((cx) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.4, 10), wallMat);
      col.position.set(cx, 2.0, 4.15);
      col.castShadow = true;
      g.add(col);
    });
    const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.28, 1.45), greenMat);
    porticoRoof.position.set(0, 3.85, 4.05);
    g.add(porticoRoof);

    // Windows on both stories
    [-2.4, 0, 2.4].forEach((wx) => {
      const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 0.14), winMat);
      w2.position.set(wx, 5.8, 3.14);
      g.add(w2);
      if (wx !== 0) {
        const w1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.5, 0.14), winMat);
        w1.position.set(wx, 2.15, 3.44);
        g.add(w1);
      }
    });

    const door = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.6, 0.18), greenMat);
    door.position.set(0, 1.65, 3.44);
    g.add(door);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 0.95),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 })
    );
    sign.position.set(0, 4.65, 3.72);
    g.add(sign);

    return g;
  }

  // Lv 1 & Lv 2
  if (lv === 2) {
    const courtyard = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.26, 7.6), tileMat);
    courtyard.position.y = 0.13;
    courtyard.receiveShadow = true;
    g.add(courtyard);
  }

  const baseW = lv === 2 ? 7.6 : 6.8;
  const baseH = lv === 2 ? 4.0 : 3.6;
  const baseD = lv === 2 ? 6.4 : 5.8;
  const base = new THREE.Mesh(new THREE.BoxGeometry(baseW, baseH, baseD), wallMat);
  base.position.y = baseH / 2 + (lv === 2 ? 0.26 : 0);
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  if (lv === 2) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(baseW + 0.35, 0.26, baseD + 0.35), greenMat);
    band.position.y = baseH + 0.26;
    const goldBand = new THREE.Mesh(new THREE.BoxGeometry(baseW + 0.42, 0.1, baseD + 0.42), goldMat);
    goldBand.position.y = baseH + 0.42;
    g.add(band, goldBand);

    // Front portico columns
    [-2.5, -1.25, 1.25, 2.5].forEach((cx) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.4, 8), wallMat);
      col.position.set(cx, 1.95, baseD / 2 + 0.72);
      col.castShadow = true;
      g.add(col);
    });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.22, 1.3), greenMat);
    canopy.position.set(0, 3.7, baseD / 2 + 0.65);
    g.add(canopy);

    // Arched glowing side windows
    [-2.1, 2.1].forEach((wx) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.3, 0.12), winMat);
      w.position.set(wx, 2.1, baseD / 2 + 0.05);
      g.add(w);
    });
  }

  const domeY = baseH + (lv === 2 ? 0.42 : 0);
  const domeR = lv === 2 ? 2.1 : 1.75;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(domeR, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    greenMat
  );
  dome.position.y = domeY;
  dome.castShadow = true;
  g.add(dome);

  if (lv === 2) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(domeR, 0.12, 8, 24), goldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = domeY + 0.05;
    g.add(collar);
  }

  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.18, lv === 2 ? 1.0 : 0.8, 8), goldMat);
  spire.position.y = domeY + domeR + 0.28;
  g.add(spire);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(lv === 2 ? 3.5 : 3.2, 0.9),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 })
  );
  sign.position.set(0, lv === 2 ? 3.2 : 2.9, baseD / 2 + (lv === 2 ? 0.1 : 0.05));
  g.add(sign);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 2.1, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x2f5233, roughness: 0.7 })
  );
  door.position.set(0, 1.05 + (lv === 2 ? 0.26 : 0), baseD / 2 + 0.02);
  g.add(door);

  return g;
}

export function buildRumahPemain(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const walls = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 3.5, 5.2),
    new THREE.MeshStandardMaterial({
      color: 0xdce6df,
      map: textures.plaster,
      normalMap: textures.plasterNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: textures.plasterRoughness,
      aoMap: textures.plasterAo,
      aoMapIntensity: 0.45,
      roughness: 1.0,
    })
  );
  walls.position.y = 1.75;
  walls.castShadow = true;
  walls.receiveShadow = true;
  g.add(walls);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(5.2, 1.9, 4),
    new THREE.MeshStandardMaterial({
      color: 0x8d4030,
      map: textures.roof,
      normalMap: textures.roofNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: textures.roofRoughness,
      aoMap: textures.roofAo,
      aoMapIntensity: 0.6,
      roughness: 1.0,
    })
  );
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.05, 1, 0.82);
  roof.position.y = 4.4;
  roof.castShadow = true;
  g.add(roof);

  // Porch canopy + door
  const porch = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.16, 1.8),
    new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.8 })
  );
  porch.position.set(0, 2.45, 3.3);
  porch.rotation.x = 0.12;
  porch.castShadow = true;
  g.add(porch);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 2.1, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x734a2d, roughness: 0.78 })
  );
  door.position.set(0, 1.05, 2.62);
  g.add(door);

  // Kitchen corner LPG spot outside terrace side
  const stoveSpot = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.65, 0.6),
    new THREE.MeshStandardMaterial({ color: 0xc2b8a3, roughness: 0.9 })
  );
  stoveSpot.position.set(2.3, 0.325, 2.9);
  stoveSpot.castShadow = true;
  g.add(stoveSpot);

  return g;
}

export function buildPortalGang(
  textures: ProceduralTextures,
  customLabel?: string
): THREE.Group {
  const cleanLabel = customLabel?.trim();
  const signTex = cleanLabel
    ? createDynamicSignTexture(
        '#1d242e',
        '#f2b705',
        cleanLabel.toUpperCase(),
        'Kampung Guyub · Aman',
        '#f4f6f8',
        textures.signPortal.anisotropy || 4
      )
    : textures.signPortal;
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xd94e4e, roughness: 0.55 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.55 });

  [-2.9, 2.9].forEach((px) => {
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.0, 0.32), poleMat);
    p1.position.set(px, 1.0, 0);
    p1.castShadow = true;
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.0, 0.32), whiteMat);
    p2.position.set(px, 3.0, 0);
    p2.castShadow = true;
    g.add(p1, p2);
  });

  const beam = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.32, 0.38), poleMat);
  beam.position.set(0, 4.0, 0);
  beam.castShadow = true;
  g.add(beam);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 1.1),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45, side: THREE.DoubleSide })
  );
  sign.position.set(0, 4.15, 0.22);
  g.add(sign);

  return g;
}

export function buildGapura(label = 'GAPURA', spanWidth = 7.4, level = 1): THREE.Group {
  const lv = Math.max(1, Math.min(3, Math.floor(level)));
  const g = new THREE.Group();
  const span = Math.min(13.5, Math.max(6.2, spanWidth));
  const half = span / 2;

  const redMat = new THREE.MeshStandardMaterial({ color: 0xc93b3b, roughness: 0.52 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.5 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.85 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.3, metalness: 0.45 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xfff3b0,
    emissive: 0xffc857,
    emissiveIntensity: lv >= 2 ? 0.95 : 0.2,
    roughness: 0.2,
  });

  // Stepped Merah-Putih entrance pillars with stone base & gold finial cap
  const pillarOffsets = lv === 3 ? [-half, half, -half - 1.35, half + 1.35] : [-half, half];
  pillarOffsets.forEach((px, idx) => {
    const isOuter = idx >= 2;
    const hScale = isOuter ? 0.78 : lv === 3 ? 1.18 : 1.0;
    const wScale = isOuter ? 0.82 : lv >= 2 ? 1.12 : 1.0;

    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(0.92 * wScale, 0.55, 0.92 * wScale),
      baseMat
    );
    plinth.position.set(px, 0.275, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;

    const lowerH = 1.9 * hScale;
    const lower = new THREE.Mesh(
      new THREE.BoxGeometry(0.66 * wScale, lowerH, 0.66 * wScale),
      redMat
    );
    lower.position.set(px, 0.55 + lowerH / 2, 0);
    lower.castShadow = true;

    const midTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.84 * wScale, lv >= 2 ? 0.2 : 0.16, 0.84 * wScale),
      goldMat
    );
    midTrim.position.set(px, 0.55 + lowerH + 0.08, 0);

    const upperH = 1.7 * hScale;
    const upper = new THREE.Mesh(
      new THREE.BoxGeometry(0.62 * wScale, upperH, 0.62 * wScale),
      whiteMat
    );
    upper.position.set(px, 0.55 + lowerH + 0.16 + upperH / 2, 0);
    upper.castShadow = true;

    const capY = 0.55 + lowerH + 0.16 + upperH + 0.11;
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.92 * wScale, 0.22, 0.92 * wScale),
      redMat
    );
    cap.position.set(px, capY, 0);
    cap.castShadow = true;

    const finial = new THREE.Mesh(
      new THREE.ConeGeometry(0.28 * wScale, 0.72 * hScale, 4),
      goldMat
    );
    finial.position.set(px, capY + 0.45 * hScale, 0);
    finial.rotation.y = Math.PI / 4;

    g.add(plinth, lower, midTrim, upper, cap, finial);

    if (lv >= 2 && !isOuter) {
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), lanternMat);
      lantern.position.set(px, 0.55 + lowerH + 0.42, 0.52);
      g.add(lantern);
      const lanternBack = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), lanternMat);
      lanternBack.position.set(px, 0.55 + lowerH + 0.42, -0.52);
      g.add(lanternBack);
    }
  });

  // Overhead crossbeam & classic stepped crest
  const beamY = lv === 3 ? 5.0 : 4.35;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + (lv === 3 ? 3.8 : 1.1), 0.44, 0.58), redMat);
  beam.position.set(0, beamY, 0);
  beam.castShadow = true;

  const beamTrim = new THREE.Mesh(
    new THREE.BoxGeometry(span + (lv === 3 ? 4.0 : 1.25), lv >= 2 ? 0.18 : 0.14, 0.66),
    goldMat
  );
  beamTrim.position.set(0, beamY + 0.28, 0);

  const crestY = beamY + 0.7;
  const crest = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(5.6, span * (lv === 3 ? 0.74 : 0.68)), 0.76, 0.46),
    whiteMat
  );
  crest.position.set(0, crestY, 0);
  crest.castShadow = true;

  const crestTop = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(6.0, span * (lv === 3 ? 0.78 : 0.72)), 0.18, 0.54),
    redMat
  );
  crestTop.position.set(0, crestY + 0.42, 0);

  const centerFinial = new THREE.Mesh(
    new THREE.OctahedronGeometry(lv === 3 ? 0.36 : 0.28, 0),
    goldMat
  );
  centerFinial.position.set(0, crestY + (lv === 3 ? 1.15 : 0.76), 0);

  g.add(beam, beamTrim, crest, crestTop, centerFinial);

  if (lv === 3) {
    // Elevated grand crown arch & festive glowing string bulbs
    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(3.8, span * 0.48), 0.46, 0.38),
      goldMat
    );
    crown.position.set(0, crestY + 0.74, 0);
    g.add(crown);

    const bulbCount = 7;
    for (let i = 0; i < bulbCount; i++) {
      const t = (i / (bulbCount - 1)) - 0.5;
      const bx = t * span * 0.88;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), lanternMat);
      bulb.position.set(bx, beamY - 0.32, 0.24);
      g.add(bulb);
    }
  }

  // Double-sided custom signboard showing the exact Gapura label
  const cleanText = (label.trim() || 'GAPURA').slice(0, 40);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#c93b3b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#f2b705';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let gapFont = 42;
  ctx.font = `bold ${gapFont}px "Plus Jakarta Sans", sans-serif`;
  while (gapFont > 20 && ctx.measureText(cleanText).width > canvas.width - 48) {
    gapFont -= 2;
    ctx.font = `bold ${gapFont}px "Plus Jakarta Sans", sans-serif`;
  }
  ctx.fillText(cleanText, canvas.width / 2, canvas.height / 2 + 2, canvas.width - 48);

  const signTex = new THREE.CanvasTexture(canvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.needsUpdate = true;

  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  const signW = Math.min(5.2, span * (lv === 3 ? 0.7 : 0.64));
  const signFront = new THREE.Mesh(new THREE.PlaneGeometry(signW, 1.02), signMat);
  signFront.position.set(0, crestY, 0.25);
  const signBack = new THREE.Mesh(new THREE.PlaneGeometry(signW, 1.02), signMat);
  signBack.position.set(0, crestY, -0.25);
  signBack.rotation.y = Math.PI;
  g.add(signFront, signBack);

  return g;
}

export function buildTree(
  scale = 1,
  textures?: ProceduralTextures,
  seed = 0
): THREE.Group {
  const g = new THREE.Group();
  const h = (n: number) => {
    const s = Math.sin((seed + 1) * 12.9898 + n * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  const trunkH = 2.25 + h(1) * 0.45;
  const trunkR = 0.2 + h(2) * 0.05;
  const barkColors = [0x6b4f3a, 0x5c4636, 0x735640, 0x5e4a3a];
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(trunkR, trunkR + 0.1 + h(3) * 0.04, trunkH, 7),
    new THREE.MeshStandardMaterial({
      color: barkColors[Math.floor(h(4) * barkColors.length)],
      roughness: 0.94,
    })
  );
  trunk.position.y = trunkH * 0.5;
  trunk.rotation.z = (h(5) - 0.5) * 0.09;
  trunk.rotation.x = (h(6) - 0.5) * 0.07;
  trunk.castShadow = true;
  g.add(trunk);

  const foliagePalettes = [
    [0x3d6e3a, 0x4f8240, 0x5c8f46],
    [0x346338, 0x467942, 0x62964c],
    [0x487435, 0x5b8a3f, 0x74a149],
    [0x2f5e3e, 0x3f7549, 0x528d56],
  ];
  const foliageColors = foliagePalettes[Math.floor(h(7) * foliagePalettes.length)];
  const topY = trunkH + 0.65;
  [
    [(h(8) - 0.5) * 0.22, topY, (h(9) - 0.5) * 0.22, 1.25 + h(10) * 0.28],
    [-0.68 - h(11) * 0.18, topY - 0.3, 0.28 + (h(12) - 0.5) * 0.22, 0.84 + h(13) * 0.22],
    [0.65 + h(14) * 0.18, topY - 0.35, -0.32 + (h(15) - 0.5) * 0.24, 0.86 + h(16) * 0.24],
  ].forEach(([fx, fy, fz, r], i) => {
    const leaf = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 0),
      new THREE.MeshPhysicalMaterial({
        color: foliageColors[i % foliageColors.length],
        roughness: 0.78 + h(20 + i) * 0.1,
        sheen: 0.55,
        sheenRoughness: 0.62,
        sheenColor: new THREE.Color(0x9be06c),
        envMapIntensity: 0.95,
      })
    );
    leaf.position.set(fx, fy, fz);
    leaf.rotation.set(h(30 + i) * 0.8, h(40 + i) * Math.PI, h(50 + i) * 0.4);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    g.add(leaf);
  });

  // Alpha-cutout foliage cards around the canopy & crisp grass tufts around the trunk base
  if (textures) {
    const cardTints = [0xffffff, 0xdff2c8, 0xeef9d8, 0xc9e8b8];
    const cardSpecs: Array<[number, number, number, number, number, number, number]> = [
      [0, topY + 0.25, 1.05, 1.75 + h(60) * 0.28, -0.2, 0.1 + (h(61) - 0.5) * 0.25, 0.1],
      [0, topY + 0.15, -1.08, 1.8 + h(62) * 0.28, 0.22, Math.PI - 0.15 + (h(63) - 0.5) * 0.25, -0.08],
      [1.08, topY - 0.05, 0.12, 1.65 + h(64) * 0.25, 0.12, Math.PI * 0.5 + 0.18, 0.1],
      [-1.08, topY, -0.08, 1.68 + h(65) * 0.25, -0.1, -Math.PI * 0.5 - 0.12, -0.08],
      [0.65, topY + 0.62, 0.55, 1.55 + h(66) * 0.25, -0.78, 0.65 + h(67) * 0.4, 0.2],
      [-0.62, topY + 0.58, -0.58, 1.58 + h(68) * 0.25, 0.75, -0.55 - h(69) * 0.4, -0.18],
    ];
    for (let i = 0; i < cardSpecs.length; i++) {
      const [cx, cy, cz, size, rx, ry, rz] = cardSpecs[i];
      const card = new THREE.Mesh(
        new THREE.PlaneGeometry(size, size),
        new THREE.MeshStandardMaterial({
          map: textures.leafCutout,
          color: cardTints[(i + Math.floor(h(70) * cardTints.length)) % cardTints.length],
          alphaTest: 0.45,
          transparent: false,
          side: THREE.DoubleSide,
          roughness: 0.82,
          metalness: 0.0,
        })
      );
      card.position.set(cx, cy, cz);
      card.rotation.set(rx, ry, rz);
      card.castShadow = true;
      card.receiveShadow = true;
      g.add(card);
    }

    const tuftPositions: Array<[number, number, number]> = [
      [0.42, 0.36, 0.32 + h(71) * 1.2],
      [-0.45, -0.28, 1.15 + h(72) * 1.2],
    ];
    for (const [tx, tz, rotBase] of tuftPositions) {
      for (let k = 0; k < 2; k++) {
        const tuft = new THREE.Mesh(
          new THREE.PlaneGeometry(0.92, 0.68),
          new THREE.MeshStandardMaterial({
            map: textures.grassTuftCutout,
            alphaTest: 0.42,
            transparent: false,
            side: THREE.DoubleSide,
            roughness: 0.88,
            metalness: 0.0,
          })
        );
        tuft.position.set(tx, 0.31, tz);
        tuft.rotation.y = rotBase + k * (Math.PI * 0.5);
        tuft.receiveShadow = true;
        g.add(tuft);
      }
    }
  }

  g.rotation.y = h(80) * Math.PI * 2;
  g.scale.set(
    scale * (0.94 + h(81) * 0.14),
    scale * (0.9 + h(82) * 0.24),
    scale * (0.94 + h(83) * 0.14)
  );
  return g;
}

export function buildStreetLamp(level = 1): {
  group: THREE.Group;
  bulbMat: THREE.MeshStandardMaterial;
} {
  const lv = Math.max(1, Math.min(3, Math.floor(level)));
  const g = new THREE.Group();
  const poleH = lv === 3 ? 5.8 : lv === 2 ? 5.0 : 4.4;
  const poleMat = new THREE.MeshStandardMaterial({
    color: lv === 3 ? 0x1f2937 : 0x3b424c,
    roughness: 0.4,
    metalness: 0.7,
  });
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(lv === 3 ? 0.09 : 0.08, lv === 3 ? 0.16 : 0.12, poleH, 8),
    poleMat
  );
  pole.position.y = poleH / 2;
  pole.castShadow = true;
  g.add(pole);

  if (lv >= 2) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.55, 8), poleMat);
    collar.position.y = 0.275;
    g.add(collar);
  }

  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: lv >= 2 ? 0xffd166 : 0xf5b700,
    emissiveIntensity: lv === 3 ? 0.35 : 0.15,
    roughness: 0.2,
  });

  if (lv === 3) {
    // Double-arm Boulevard PJU pole
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 0.1), poleMat);
    arm.position.set(0, poleH - 0.1, 0);
    g.add(arm);
    [-1.08, 1.08].forEach((bx) => {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.26), poleMat);
      cap.position.set(bx, poleH - 0.04, 0);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), bulbMat);
      bulb.position.set(bx, poleH - 0.2, 0);
      g.add(cap, bulb);
    });
  } else {
    const armLen = lv === 2 ? 1.2 : 0.95;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.08, 0.08), poleMat);
    arm.position.set(armLen / 2, poleH - 0.05, 0);
    g.add(arm);
    if (lv === 2) {
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.24), poleMat);
      head.position.set(armLen - 0.1, poleH - 0.01, 0);
      g.add(head);
    }
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(lv === 2 ? 0.24 : 0.22, 8, 8), bulbMat);
    bulb.position.set(armLen - 0.12, poleH - 0.22, 0);
    g.add(bulb);
  }

  return { group: g, bulbMat };
}

export function buildMotorMatic(color: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.7 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 1.55), bodyMat);
  body.position.set(0, 0.55, 0);
  body.castShadow = true;
  g.add(body);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.75), darkMat);
  seat.position.set(0, 0.88, -0.2);
  g.add(seat);

  const front = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.65, 0.32), bodyMat);
  front.position.set(0, 0.92, 0.65);
  front.rotation.x = -0.15;
  g.add(front);

  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.07, 0.07), darkMat);
  bar.position.set(0, 1.24, 0.58);
  g.add(bar);

  [0.62, -0.58].forEach((wz) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 12), darkMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0, 0.26, wz);
    wheel.castShadow = true;
    g.add(wheel);
  });

  return g;
}

export function buildGotSpot(): { group: THREE.Group; trashGroup: THREE.Group } {
  const g = new THREE.Group();
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x8e9299, roughness: 0.92 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x3b6e68, roughness: 0.3, metalness: 0.2 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 1.2), curbMat);
  base.position.y = 0.04;
  base.receiveShadow = true;
  g.add(base);

  const water = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.09, 0.75), waterMat);
  water.position.y = 0.06;
  g.add(water);

  const trashGroup = new THREE.Group();
  // Realistic lying litter (botol, gelas, bungkus, kertas, kresek, daun kering)
  // is rendered by InstancedLitterSystem tied to got_1..got_3 cleanup state.
  g.add(trashGroup);

  return { group: g, trashGroup };
}

export function buildJemuran(): { group: THREE.Group; clothesGroup: THREE.Group } {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.4, metalness: 0.7 });
  [-1.2, 1.2].forEach((px) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), poleMat);
    p.position.set(px, 0.8, 0);
    g.add(p);
  });
  const line = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.03, 0.03), poleMat);
  line.position.set(0, 1.5, 0);
  g.add(line);

  const clothesGroup = new THREE.Group();
  [0xc85570, 0xf2b705, 0x3b82f6].forEach((col, i) => {
    const cloth = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.62, 0.06),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })
    );
    cloth.position.set(-0.75 + i * 0.75, 1.18, 0);
    cloth.castShadow = true;
    clothesGroup.add(cloth);
  });
  g.add(clothesGroup);
  return { group: g, clothesGroup };
}

export function buildCat(): THREE.Group {
  const g = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: 0xe68a2e, roughness: 0.88 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.52), fur);
  body.position.y = 0.24;
  body.castShadow = true;
  g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), fur);
  head.position.set(0, 0.36, 0.28);
  g.add(head);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.06), fur);
  tail.position.set(0, 0.42, -0.26);
  tail.rotation.x = -0.35;
  g.add(tail);
  return g;
}

export function buildRuko(
  width: number,
  depth: number,
  height: number,
  textures: ProceduralTextures
): THREE.Group {
  const g = new THREE.Group();
  const w = Math.max(4.5, width);
  const d = Math.max(4.0, depth);
  const h = Math.max(4.8, height + 1.2);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, map: textures.plaster, roughness: 0.78 })
  );
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Parapet fascia roof trim
  const roofTrim = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.35, 0.55, d + 0.35),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 })
  );
  roofTrim.position.y = h + 0.1;
  roofTrim.castShadow = true;
  g.add(roofTrim);

  // Front rolling door + canopy
  const shutter = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(w * 0.65, 3.8), 2.3, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.45 })
  );
  shutter.position.set(0, 1.15, d / 2 + 0.05);
  g.add(shutter);

  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(w * 0.9, 5.2), 0.16, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55 })
  );
  canopy.position.set(0, 2.55, d / 2 + 0.55);
  canopy.rotation.x = 0.12;
  g.add(canopy);

  return g;
}

const SAFE_BILLBOARD_URL_RE = /^\/api\/uploads\/billboard\/([a-f0-9-]{36}\.(?:png|jpg|webp))$/;

function createMinimarketSignTexture(rawLabel: string): THREE.CanvasTexture {
  const label = (rawLabel.trim() || 'INDOMARET').toUpperCase().slice(0, 20);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Iconic three-stripe minimarket fascia: Red, Blue, Yellow
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, canvas.width, 64);
  ctx.fillStyle = '#0b5cab';
  ctx.fillRect(0, 64, canvas.width, 136);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 200, canvas.width, 56);

  // Subtle crisp white divider hairlines between bands
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 62, canvas.width, 5);
  ctx.fillRect(0, 198, canvas.width, 5);

  // Brand name centered cleanly inside the blue fascia band
  ctx.font = '900 92px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#072c54';
  ctx.fillText(label, canvas.width / 2 + 3, 136);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, canvas.width / 2, 132);

  // Subtle yellow accent tagline strip
  ctx.font = '800 26px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#1e293b';
  ctx.fillText('MINIMARKET · BUKA SETIAP HARI', canvas.width / 2, 229);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMinimarket(
  width: number,
  depth: number,
  height: number,
  label: string,
  textures: ProceduralTextures,
  maxAnisotropy = 4
): { group: THREE.Group; lampBulbs: THREE.MeshStandardMaterial[] } {
  const g = new THREE.Group();
  const lampBulbs: THREE.MeshStandardMaterial[] = [];

  const w = Math.max(7.2, width);
  const d = Math.max(6.0, depth);
  const h = Math.max(4.4, Math.min(6.4, height));

  // Front concrete sidewalk apron & mini parking bay
  const apronD = 2.6;
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(w + 1.2, 0.08, d + apronD),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.92 })
  );
  apron.position.set(0, 0.04, apronD / 2 - 0.15);
  apron.receiveShadow = true;
  g.add(apron);

  // Painted parking bay stripes in front of store
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
  for (let i = -1; i <= 1; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.015, 1.5), stripeMat);
    s.position.set(i * (w * 0.34), 0.09, d / 2 + 1.4);
    g.add(s);
  }

  // Yellow-black concrete parking curb wheel stops / bollards
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const bollardCap = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  for (const bx of [-w * 0.38, w * 0.38]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.68, 12), bollardMat);
    b.position.set(bx, 0.38, d / 2 + 0.65);
    b.castShadow = true;
    g.add(b);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 12), bollardCap);
    cap.position.set(bx, 0.72, d / 2 + 0.65);
    g.add(cap);
  }

  // Main ceramic-white building shell
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6f8,
    map: textures.plaster,
    roughness: 0.72,
  });
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  mainBody.position.set(0, h / 2, 0);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  g.add(mainBody);

  // Lower blue plinth ceramic accent wrapped along building base
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x0b5cab, roughness: 0.52 });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.55, d + 0.08), plinthMat);
  plinth.position.set(0, 0.275, 0);
  g.add(plinth);

  // Side accent stripes matching minimarket identity
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x0b5cab, roughness: 0.45 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.3, 0.22, d + 0.3),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 })
  );
  roofCap.position.set(0, h + 0.11, 0);
  roofCap.castShadow = true;
  g.add(roofCap);

  // Front overhang fascia canopy (3-stripe wrap: Red / Blue / Yellow)
  const fasciaW = w + 0.7;
  const fasciaH = 1.25;
  const canopyDepth = 1.45;
  const fasciaY = Math.max(3.1, h - 0.6);
  const fasciaZ = d / 2 + canopyDepth / 2;

  const fasciaBacking = new THREE.Mesh(
    new THREE.BoxGeometry(fasciaW, fasciaH, canopyDepth),
    blueMat
  );
  fasciaBacking.position.set(0, fasciaY, fasciaZ);
  fasciaBacking.castShadow = true;
  g.add(fasciaBacking);

  // Top red band & bottom yellow band along canopy sides
  const topRed = new THREE.Mesh(
    new THREE.BoxGeometry(fasciaW + 0.04, fasciaH * 0.25, canopyDepth + 0.04),
    redMat
  );
  topRed.position.set(0, fasciaY + fasciaH * 0.375, fasciaZ);
  g.add(topRed);

  const botYellow = new THREE.Mesh(
    new THREE.BoxGeometry(fasciaW + 0.04, fasciaH * 0.22, canopyDepth + 0.04),
    yellowMat
  );
  botYellow.position.set(0, fasciaY - fasciaH * 0.39, fasciaZ);
  g.add(botYellow);

  // High-contrast illuminated front signboard face
  const signTex = createMinimarketSignTexture(label);
  signTex.anisotropy = maxAnisotropy;
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: signTex,
    emissiveIntensity: 0.28,
    roughness: 0.32,
  });
  lampBulbs.push(signMat);

  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(fasciaW + 0.02, fasciaH + 0.02),
    signMat
  );
  signFace.position.set(0, fasciaY, fasciaZ + canopyDepth / 2 + 0.03);
  g.add(signFace);

  // Warm soffit downlights under the canopy overhang
  const soffitLightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e1,
    emissive: 0xffe4a0,
    emissiveIntensity: 0.6,
    roughness: 0.2,
  });
  lampBulbs.push(soffitLightMat);
  for (const lx of [-w * 0.32, 0, w * 0.32]) {
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.06, 0.25), soffitLightMat);
    bulb.position.set(lx, fasciaY - fasciaH / 2 - 0.03, d / 2 + 0.65);
    g.add(bulb);
  }

  // Interior warm lit backdrop visible behind front glass storefront
  const glassW = w * 0.82;
  const glassH = Math.min(2.65, fasciaY - fasciaH / 2 - 0.12);
  const interiorBack = new THREE.Mesh(
    new THREE.PlaneGeometry(glassW - 0.15, glassH - 0.15),
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.32,
      roughness: 0.85,
    })
  );
  interiorBack.position.set(0, glassH / 2 + 0.08, d / 2 + 0.02);
  g.add(interiorBack);

  // Miniature interior product shelves silhouette (colorful snacks/drinks blocks)
  const shelfColors = [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b];
  for (let i = 0; i < 4; i++) {
    const shelf = new THREE.Mesh(
      new THREE.BoxGeometry(glassW * 0.16, glassH * 0.52, 0.08),
      new THREE.MeshStandardMaterial({ color: shelfColors[i], roughness: 0.6 })
    );
    shelf.position.set(-glassW * 0.34 + i * (glassW * 0.22), glassH * 0.34, d / 2 + 0.06);
    g.add(shelf);
  }

  // Semi-transparent storefront glass pane
  const glassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(glassW, glassH),
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.38,
      roughness: 0.08,
      metalness: 0.35,
      depthWrite: false,
    })
  );
  glassPane.position.set(0, glassH / 2 + 0.08, d / 2 + 0.11);
  g.add(glassPane);

  // Aluminum storefront frame mullions & central double sliding door handles
  const mullionMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.72,
    roughness: 0.28,
  });
  for (const mx of [-glassW / 2, -0.92, 0, 0.92, glassW / 2]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, glassH + 0.1, 0.12), mullionMat);
    m.position.set(mx, glassH / 2 + 0.08, d / 2 + 0.1);
    g.add(m);
  }
  const topMullion = new THREE.Mesh(new THREE.BoxGeometry(glassW + 0.1, 0.1, 0.12), mullionMat);
  topMullion.position.set(0, glassH + 0.1, d / 2 + 0.1);
  g.add(topMullion);
  for (const hx of [-0.14, 0.14]) {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55, 0.08), mullionMat);
    handle.position.set(hx, 1.15, d / 2 + 0.18);
    g.add(handle);
  }

  // Two side-wall AC condenser units + rooftop exhaust unit
  const acMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.62 });
  const fanMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  for (const az of [-d * 0.22, d * 0.16]) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.62, 0.92), acMat);
    ac.position.set(w / 2 + 0.22, 2.5, az);
    ac.castShadow = true;
    g.add(ac);
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12), fanMat);
    fan.rotation.z = Math.PI / 2;
    fan.position.set(w / 2 + 0.45, 2.5, az + 0.14);
    g.add(fan);
  }

  // Dual outdoor trash bins (green organic / blue non-organic)
  const binGreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.72, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.55 })
  );
  binGreen.position.set(-w * 0.44, 0.4, d / 2 + 0.35);
  binGreen.castShadow = true;
  g.add(binGreen);

  const binBlue = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.72, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55 })
  );
  binBlue.position.set(-w * 0.44 + 0.52, 0.4, d / 2 + 0.35);
  binBlue.castShadow = true;
  g.add(binBlue);

  return { group: g, lampBulbs };
}

function createBillboardPlaceholderTexture(rawLabel: string): THREE.CanvasTexture {
  const title = (rawLabel.trim() || 'PASANG IKLAN').toUpperCase().slice(0, 26);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#1e3a5f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Amber inner border frame
  ctx.strokeStyle = '#f2b705';
  ctx.lineWidth = 14;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

  // Title text
  ctx.font = '900 76px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fcd34d';
  ctx.fillText(title, canvas.width / 2, 220);

  // Hint subtitle
  ctx.font = '600 32px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.fillText('Ketuk billboard di peta untuk upload gambar', canvas.width / 2, 315);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildBillboard(
  width: number,
  height: number,
  label: string,
  imageUrl?: string,
  maxAnisotropy = 4
): { group: THREE.Group; lampBulbs: THREE.MeshStandardMaterial[] } {
  const g = new THREE.Group();
  const lampBulbs: THREE.MeshStandardMaterial[] = [];

  const panelW = Math.max(4.8, Math.min(14, width));
  const panelH = Math.max(2.6, Math.min(6.4, panelW * 0.5));
  const poleH = Math.max(3.6, Math.min(9.5, height));
  const panelCenterY = poleH + panelH / 2;

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.72,
    roughness: 0.36,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.55,
    roughness: 0.42,
  });

  // Grounded concrete footing pedestal
  const footing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 1.4), concreteMat);
  footing.position.set(0, 0.275, 0);
  footing.castShadow = true;
  footing.receiveShadow = true;
  g.add(footing);

  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.58, 0.14, 16), frameMat);
  flange.position.set(0, 0.6, 0);
  g.add(flange);

  // Main galvanized steel monopole column
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.36, poleH + 0.15, 16),
    steelMat
  );
  pole.position.set(0, (poleH + 0.15) / 2 + 0.4, 0);
  pole.castShadow = true;
  g.add(pole);

  // Side ladder rungs along upper monopole for realism
  for (let i = 0; i < 6; i++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.04), steelMat);
    rung.position.set(0, 1.5 + i * 0.45, -0.36);
    g.add(rung);
  }

  // Horizontal steel support crossbeam & V-brace
  const beam = new THREE.Mesh(new THREE.BoxGeometry(panelW * 0.82, 0.24, 0.45), steelMat);
  beam.position.set(0, poleH + 0.05, 0);
  g.add(beam);

  // Main metallic cabinet frame
  const cabDepth = 0.52;
  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(panelW + 0.32, panelH + 0.32, cabDepth),
    frameMat
  );
  cabinet.position.set(0, panelCenterY, 0);
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  g.add(cabinet);

  // Double-sided display face material (swaps cleanly when user image loads!)
  const placeholderTex = createBillboardPlaceholderTexture(label);
  placeholderTex.anisotropy = maxAnisotropy;
  const screenMat = new THREE.MeshStandardMaterial({
    map: placeholderTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: placeholderTex,
    emissiveIntensity: 0.22,
    roughness: 0.35,
  });
  lampBulbs.push(screenMat);

  const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelH), screenMat);
  frontFace.position.set(0, panelCenterY, cabDepth / 2 + 0.02);
  g.add(frontFace);

  const backFace = new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelH), screenMat);
  backFace.position.set(0, panelCenterY, -cabDepth / 2 - 0.02);
  backFace.rotation.y = Math.PI;
  g.add(backFace);

  // Overhead spotlight arms + glowing LED fixtures (front & back)
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff3c4,
    emissiveIntensity: 0.8,
    roughness: 0.2,
  });
  lampBulbs.push(bulbMat);
  const lampCount = panelW >= 7.5 ? 3 : 2;
  for (let i = 0; i < lampCount; i++) {
    const t = (i / (lampCount - 1)) * 2 - 1;
    const lx = t * (panelW * 0.35);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.85), steelMat);
      arm.position.set(lx, panelCenterY + panelH / 2 + 0.22, side * (cabDepth / 2 + 0.4));
      g.add(arm);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.22), frameMat);
      hood.position.set(lx, panelCenterY + panelH / 2 + 0.18, side * (cabDepth / 2 + 0.78));
      g.add(hood);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.14), bulbMat);
      bulb.position.set(lx, panelCenterY + panelH / 2 + 0.13, side * (cabDepth / 2 + 0.78));
      g.add(bulb);
    }
  }

  // Safely load user-uploaded billboard image onto an aspect-preserving cover-fit canvas texture
  if (imageUrl && SAFE_BILLBOARD_URL_RE.test(imageUrl)) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 512;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      // Dark slate base behind image
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, c.width, c.height);

      // Cover-fit crop so any aspect ratio looks crisp & never distorted
      const targetRatio = c.width / c.height;
      const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;
      if (imgRatio > targetRatio) {
        sw = img.naturalHeight * targetRatio;
        sx = (img.naturalWidth - sw) / 2;
      } else {
        sh = img.naturalWidth / targetRatio;
        sy = (img.naturalHeight - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);

      const loadedTex = new THREE.CanvasTexture(c);
      loadedTex.colorSpace = THREE.SRGBColorSpace;
      loadedTex.anisotropy = maxAnisotropy;
      const prevMap = screenMat.map;
      screenMat.map = loadedTex;
      screenMat.emissiveMap = loadedTex;
      screenMat.needsUpdate = true;
      prevMap?.dispose();
    };
    img.src = imageUrl;
  }

  return { group: g, lampBulbs };
}

export function buildBuildingLabelSprite(text: string, accentHex = '#f2b705'): THREE.Sprite {
  const clean = text.trim().slice(0, 28) || 'Bangunan';
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;

  // Rounded dark pill background
  const r = 24;
  ctx.fillStyle = 'rgba(18, 22, 28, 0.92)';
  ctx.beginPath();
  ctx.moveTo(r + 12, 16);
  ctx.lineTo(canvas.width - r - 12, 16);
  ctx.quadraticCurveTo(canvas.width - 12, 16, canvas.width - 12, r + 16);
  ctx.lineTo(canvas.width - 12, canvas.height - r - 16);
  ctx.quadraticCurveTo(canvas.width - 12, canvas.height - 16, canvas.width - r - 12, canvas.height - 16);
  ctx.lineTo(r + 12, canvas.height - 16);
  ctx.quadraticCurveTo(12, canvas.height - 16, 12, canvas.height - r - 16);
  ctx.lineTo(12, r + 16);
  ctx.quadraticCurveTo(12, 16, r + 12, 16);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, canvas.width / 2, canvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(5.4, 1.18, 1);
  sprite.renderOrder = 10;
  sprite.userData.labelKind = 'building';
  return sprite;
}

export function buildRoadLabelSprite(text: string, isCustom = false): THREE.Sprite {
  const clean = text.trim().slice(0, 26);
  const canvas = document.createElement('canvas');
  canvas.width = 448;
  canvas.height = 88;
  const ctx = canvas.getContext('2d')!;

  const r = 18;
  ctx.fillStyle = isCustom ? 'rgba(12, 42, 62, 0.9)' : 'rgba(28, 34, 42, 0.82)';
  ctx.beginPath();
  ctx.moveTo(r + 8, 12);
  ctx.lineTo(canvas.width - r - 8, 12);
  ctx.quadraticCurveTo(canvas.width - 8, 12, canvas.width - 8, r + 12);
  ctx.lineTo(canvas.width - 8, canvas.height - r - 12);
  ctx.quadraticCurveTo(canvas.width - 8, canvas.height - 12, canvas.width - r - 8, canvas.height - 12);
  ctx.lineTo(r + 8, canvas.height - 12);
  ctx.quadraticCurveTo(8, canvas.height - 12, 8, canvas.height - r - 12);
  ctx.lineTo(8, r + 12);
  ctx.quadraticCurveTo(8, 12, r + 8, 12);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = isCustom ? '#38bdf8' : 'rgba(226, 232, 240, 0.65)';
  ctx.lineWidth = isCustom ? 5 : 3;
  ctx.stroke();

  ctx.fillStyle = isCustom ? '#e0f2fe' : '#f1f5f9';
  ctx.font = 'bold 32px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, canvas.width / 2, canvas.height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.6, 0.9, 1);
  sprite.renderOrder = 6;
  sprite.userData.labelKind = 'building';
  return sprite;
}

export function buildBalaiRt(
  label: string,
  textures: ProceduralTextures
): { group: THREE.Group; lampBulb: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();

  // Elevated tiled floor plinth
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xded8cc, roughness: 0.85 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.36, 7.2), baseMat);
  base.position.y = 0.18;
  base.receiveShadow = true;
  base.castShadow = true;
  g.add(base);

  // Front entrance step
  const step = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 0.7), baseMat);
  step.position.set(0, 0.09, 3.85);
  step.receiveShadow = true;
  g.add(step);

  // Back & side walls (open inviting front porch)
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf4ead5,
    map: textures.plaster,
    roughness: 0.86,
  });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.1, 0.32), wallMat);
  backWall.position.set(0, 1.9, -3.25);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  g.add(backWall);

  const sideGeo = new THREE.BoxGeometry(0.32, 3.1, 3.6);
  [-3.95, 3.95].forEach((sx) => {
    const sw = new THREE.Mesh(sideGeo, wallMat);
    sw.position.set(sx, 1.9, -1.6);
    sw.castShadow = true;
    sw.receiveShadow = true;
    g.add(sw);
  });

  // Wooden accent dado wainscot on back wall
  const woodDark = new THREE.MeshStandardMaterial({ color: 0x5d3a1a, roughness: 0.72 });
  const wainscot = new THREE.Mesh(new THREE.BoxGeometry(8.24, 0.9, 0.36), woodDark);
  wainscot.position.set(0, 0.8, -3.24);
  g.add(wainscot);

  // 4 carved Javanese porch pillars
  const pillarGeo = new THREE.CylinderGeometry(0.14, 0.17, 3.15, 10);
  [
    [-3.7, 3.1],
    [-1.4, 3.1],
    [1.4, 3.1],
    [3.7, 3.1],
    [-3.7, 0.4],
    [3.7, 0.4],
  ].forEach(([px, pz]) => {
    const pillar = new THREE.Mesh(pillarGeo, woodDark);
    pillar.position.set(px, 1.92, pz);
    pillar.castShadow = true;
    g.add(pillar);
  });

  // Two-tier Limasan / Joglo terracotta roof
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x9e3f2d,
    map: textures.roof,
    roughness: 0.78,
  });
  const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(6.8, 1.7, 4), roofMat);
  lowerRoof.rotation.y = Math.PI / 4;
  lowerRoof.scale.set(1.12, 1, 0.94);
  lowerRoof.position.y = 4.25;
  lowerRoof.castShadow = true;
  lowerRoof.receiveShadow = true;
  g.add(lowerRoof);

  const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.45, 4), roofMat);
  upperRoof.rotation.y = Math.PI / 4;
  upperRoof.scale.set(1.18, 1, 0.9);
  upperRoof.position.y = 5.35;
  upperRoof.castShadow = true;
  g.add(upperRoof);

  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(8.9, 0.18, 7.3),
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.25 })
  );
  trim.position.y = 3.48;
  g.add(trim);

  // Karambol Table (left side of porch)
  const kLegGeo = new THREE.BoxGeometry(0.1, 0.65, 0.1);
  const kCenter = { x: -2.0, z: 0.85 };
  [
    [-0.55, -0.55],
    [0.55, -0.55],
    [-0.55, 0.55],
    [0.55, 0.55],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(kLegGeo, woodDark);
    leg.position.set(kCenter.x + lx, 0.68, kCenter.z + lz);
    g.add(leg);
  });
  const kFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 1.42), woodDark);
  kFrame.position.set(kCenter.x, 1.03, kCenter.z);
  kFrame.castShadow = true;
  g.add(kFrame);
  const kFelt = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.04, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x0f5132, roughness: 0.85 })
  );
  kFelt.position.set(kCenter.x, 1.1, kCenter.z);
  g.add(kFelt);

  // Chess Table (right side of porch)
  const cCenter = { x: 2.0, z: 0.85 };
  [
    [-0.45, -0.45],
    [0.45, -0.45],
    [-0.45, 0.45],
    [0.45, 0.45],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(kLegGeo, woodDark);
    leg.position.set(cCenter.x + lx, 0.68, cCenter.z + lz);
    g.add(leg);
  });
  const cTable = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.1, 1.15),
    new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.65 })
  );
  cTable.position.set(cCenter.x, 1.02, cCenter.z);
  cTable.castShadow = true;
  g.add(cTable);
  const cBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.04, 0.76),
    new THREE.MeshStandardMaterial({ color: 0xf1e6d2, roughness: 0.75 })
  );
  cBoard.position.set(cCenter.x, 1.09, cCenter.z);
  g.add(cBoard);

  // Wooden signboard above front porch
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 128;
  const ctx = signCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#3b2410';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#fef3c7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const balaiText = (label.trim() || 'BALAI RT').toUpperCase().slice(0, 36);
    let balaiFont = 46;
    ctx.font = `bold ${balaiFont}px "Plus Jakarta Sans", sans-serif`;
    while (balaiFont > 22 && ctx.measureText(balaiText).width > 464) {
      balaiFont -= 2;
      ctx.font = `bold ${balaiFont}px "Plus Jakarta Sans", sans-serif`;
    }
    ctx.fillText(balaiText, 256, 52, 464);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('KARAMBOL · CATUR', 256, 94);
  }
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signMesh = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.85, 0.14),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 })
  );
  signMesh.position.set(0, 3.2, 3.35);
  g.add(signMesh);

  // Hanging lantern bulb
  const lampBulb = new THREE.MeshStandardMaterial({
    color: 0xfff7d6,
    emissive: 0xffc857,
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), lampBulb);
  lantern.position.set(0, 3.0, 0.85);
  g.add(lantern);

  return { group: g, lampBulb };
}

let _premanBandanaTex: THREE.CanvasTexture | null = null;
let _premanTattooTex: THREE.CanvasTexture | null = null;
let _premanSingletTex: THREE.CanvasTexture | null = null;
let _premanJeansTex: THREE.CanvasTexture | null = null;
let _malingStripeTex: THREE.CanvasTexture | null = null;

function getMalingStripeTexture(): THREE.CanvasTexture {
  if (_malingStripeTex) return _malingStripeTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < 256; y += 24) {
    ctx.fillStyle = Math.floor(y / 24) % 2 === 1 ? '#dfdacc' : '#282a34';
    ctx.fillRect(0, y, 256, 24);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  _malingStripeTex = tex;
  return tex;
}

function getPremanBandanaTexture(): THREE.CanvasTexture {
  if (_premanBandanaTex) return _premanBandanaTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#a0201e';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#e8dcc8';
  for (let y = 16; y < 256; y += 40) {
    const offset = Math.floor(y / 40) % 2 === 1 ? 20 : 0;
    for (let x = offset; x < 256; x += 40) {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  _premanBandanaTex = tex;
  return tex;
}

function getPremanTattooTexture(): THREE.CanvasTexture {
  if (_premanTattooTex) return _premanTattooTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#a06a4a';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#1e423e';
  ctx.fillStyle = '#1e423e';
  ctx.lineWidth = 8;
  for (let y = 20; y < 240; y += 62) {
    for (let x = 0; x <= 256; x += 64) {
      ctx.beginPath();
      ctx.arc(x, y + 4, 24, 0.2, Math.PI * 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 32, y - 18);
      ctx.lineTo(x + 46, y + 14);
      ctx.lineTo(x + 18, y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x - 30, y + 36);
      ctx.lineTo(x + 36, y + 26);
      ctx.stroke();
      ctx.lineWidth = 8;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  _premanTattooTex = tex;
  return tex;
}

function getPremanSingletTexture(): THREE.CanvasTexture {
  if (_premanSingletTex) return _premanSingletTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c4beb0';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#b0aa9c';
  for (let x = 0; x < 128; x += 6) {
    ctx.fillRect(x, 0, 2, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  _premanSingletTex = tex;
  return tex;
}

function getPremanJeansTexture(): THREE.CanvasTexture {
  if (_premanJeansTex) return _premanJeansTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#384c68';
  ctx.fillRect(0, 0, 256, 256);
  const rips: Array<[number, number]> = [
    [40, 60],
    [150, 120],
    [210, 40],
    [90, 190],
    [180, 220],
  ];
  for (const [x, y] of rips) {
    ctx.strokeStyle = '#bac4d0';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 20, y);
    ctx.lineTo(x + 22, y + 3);
    ctx.stroke();
    ctx.strokeStyle = '#8c9cb2';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 14, y + 9);
    ctx.lineTo(x + 16, y + 11);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  _premanJeansTex = tex;
  return tex;
}

export function buildTroublemakerRig(
  kind: 'maling' | 'preman',
  textures: ProceduralTextures
): { rig: CharacterRig; marker: THREE.Sprite } {
  const isMaling = kind === 'maling';
  const rig = buildCharacterRig(
    {
      skin: isMaling ? 0xcd9670 : 0xa06a4a,
      shirt: isMaling ? 0x282a34 : 0xc4beb0,
      lower: isMaling ? 0x313746 : 0x384c68,
      accent: isMaling ? 0xc4aa60 : 0xd8a836,
      hair: isMaling ? 0x1a1a1f : 0x161210,
      footwear: isMaling ? 0x242122 : 0x30221a,
      scale: isMaling ? 0.96 : 1.08,
      hasBackpack: false,
      hasMustache: !isMaling,
      moveSpeed: isMaling ? 4.4 : 3.2,
      sprintMultiplier: 1.2,
    },
    textures,
    false
  );

  if (isMaling) {
    // Maling (matching buat_maling_51938141.py):
    // kaus & lengan garis-garis hitam-krem, topeng mata hitam + lirikan mata & alis miring,
    // kupluk abu gelap berpinggiran hitam, berewok tipis & senyum miring, sabuk cokelat + gesper emas,
    // sarung tangan gelap, tambalan lutut, sepatu bersol krem, dan karung hasil curian bertali di bahu kanan.
    const stripeMat = new THREE.MeshStandardMaterial({
      map: getMalingStripeTexture(),
      roughness: 0.86,
    });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1f, roughness: 0.78 });
    const beanieMat = new THREE.MeshStandardMaterial({ color: 0x2a2832, roughness: 0.9 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x26252c, roughness: 0.8 });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x5c3a22, roughness: 0.65 });
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0xc4aa60,
      roughness: 0.35,
      metalness: 0.75,
    });
    const soleMat = new THREE.MeshStandardMaterial({ color: 0xded8cc, roughness: 0.82 });
    const patchMat = new THREE.MeshStandardMaterial({ color: 0x7a5c3c, roughness: 0.92 });
    const sackMat = new THREE.MeshStandardMaterial({ color: 0xa88454, roughness: 0.92 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0x654a2d, roughness: 0.92 });
    const stubbleMat = new THREE.MeshStandardMaterial({ color: 0x96705c, roughness: 0.92 });
    const lipMat = new THREE.MeshStandardMaterial({ color: 0x7e463e, roughness: 0.7 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf5f4ee, roughness: 0.35 });

    // Striped torso shirt & collar
    rig.bodyPivot.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (
        (obj.geometry instanceof THREE.LatheGeometry ||
          obj.geometry instanceof THREE.TorusGeometry) &&
        obj.parent === rig.bodyPivot
      ) {
        obj.material = stripeMat;
      }
    });

    // Long striped sleeves + dark gloves on both arms
    for (const [arm, forearm] of [
      [rig.leftArm, rig.leftForearm],
      [rig.rightArm, rig.rightForearm],
    ] as const) {
      for (const child of arm.children) {
        if (child instanceof THREE.Mesh) {
          child.material = stripeMat;
        }
      }
      if (forearm) {
        let fIdx = 0;
        for (const child of forearm.children) {
          if (child instanceof THREE.Mesh) {
            // 0 = elbow, 1 = forearmMesh, 2 = hand
            if (fIdx === 0 || fIdx === 1) child.material = stripeMat;
            if (fIdx === 2) child.material = gloveMat;
            fIdx++;
          }
        }
        const cuff = new THREE.Mesh(
          new THREE.CylinderGeometry(0.043, 0.041, 0.055, 10),
          gloveMat
        );
        cuff.position.set(0, -0.22, 0.002);
        cuff.castShadow = true;
        forearm.add(cuff);
      }
    }

    // Brown leather belt + brass buckle
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.193, 0.196, 0.046, 18), beltMat);
    belt.scale.set(1.06, 1, 0.78);
    belt.position.set(0, 0.91, 0.004);
    rig.bodyPivot.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.044, 0.022), metalMat);
    buckle.position.set(0, 0.91, 0.155);
    rig.bodyPivot.add(buckle);

    // Knee patches + black socks + cream sneaker soles
    for (const lower of [rig.leftLowerLeg, rig.rightLowerLeg]) {
      if (!lower) continue;
      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), patchMat);
      patch.scale.set(0.95, 1.1, 0.35);
      patch.position.set(0, 0.0, 0.072);
      lower.add(patch);

      const sock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.056, 0.07, 10),
        blackMat
      );
      sock.position.set(0, -0.37, 0.002);
      lower.add(sock);

      // Recolor sneaker sole to cream off-white
      for (const child of lower.children) {
        if (child instanceof THREE.Group && child.position.y === -0.435) {
          for (const part of child.children) {
            if (part instanceof THREE.Mesh && part.geometry instanceof THREE.CylinderGeometry) {
              part.material = soleMat;
            }
          }
        }
      }
    }

    // Head: domino eye mask, side-glancing eyes, angled brows, stubble, smirk, knit beanie & brim
    if (rig.headGroup) {
      const toRemove: THREE.Object3D[] = [];
      for (const child of rig.headGroup.children) {
        if (
          child instanceof THREE.Mesh &&
          (child.position.y > 0.05 || child.position.z < -0.05) &&
          child.geometry instanceof THREE.SphereGeometry
        ) {
          toRemove.push(child);
        }
      }
      for (const r of toRemove) rig.headGroup.remove(r);

      // Domino eye mask band wrapping across eyes
      const maskBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.148, 0.146, 0.068, 22),
        blackMat
      );
      maskBand.scale.set(0.95, 1, 1.07);
      maskBand.position.set(0, 0.02, 0.01);
      rig.headGroup.add(maskBand);

      // Mask side knot ties
      for (const side of [-1, 1]) {
        const tie = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), blackMat);
        tie.scale.set(0.75, 1.25, 0.65);
        tie.position.set(side * 0.142, 0.025, -0.016);
        rig.headGroup.add(tie);

        // Cartoon sclera + side-glancing pupil
        const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), whiteMat);
        sclera.scale.set(1.05, 0.78, 0.45);
        sclera.position.set(side * 0.048, 0.022, 0.152);
        rig.headGroup.add(sclera);

        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), blackMat);
        pupil.scale.set(1, 1.1, 0.5);
        pupil.position.set(side * 0.048 + 0.008, 0.021, 0.163);
        rig.headGroup.add(pupil);

        // Mischievous angled eyebrow
        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.011, 0.014), blackMat);
        brow.position.set(side * 0.052, 0.055, 0.149);
        brow.rotation.z = side * -0.26;
        rig.headGroup.add(brow);
      }

      // Chin stubble
      const stubble = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 12, 8, 0, Math.PI, Math.PI * 0.52, Math.PI * 0.36),
        stubbleMat
      );
      stubble.scale.set(0.95, 0.88, 0.84);
      stubble.position.set(0, -0.068, 0.085);
      rig.headGroup.add(stubble);

      // Smirking crooked lip
      const smirk = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.011, 0.014), lipMat);
      smirk.position.set(0.016, -0.068, 0.152);
      smirk.rotation.z = 0.2;
      rig.headGroup.add(smirk);

      // Dark charcoal knit beanie (kupluk) + black rolled brim cuff
      const beanie = new THREE.Mesh(
        new THREE.SphereGeometry(0.166, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.48),
        beanieMat
      );
      beanie.scale.set(0.94, 1.08, 1.02);
      beanie.position.set(0, 0.045, -0.006);
      beanie.castShadow = true;
      rig.headGroup.add(beanie);

      const brim = new THREE.Mesh(
        new THREE.TorusGeometry(0.152, 0.025, 10, 22),
        blackMat
      );
      brim.rotation.x = Math.PI / 2;
      brim.scale.set(0.97, 1.08, 1);
      brim.position.set(0, 0.072, -0.006);
      brim.castShadow = true;
      rig.headGroup.add(brim);
    }

    // Loot sack slung over right shoulder (+X in buildCharacterRig) with patch, twisted neck, rope tie & tuft
    const sackGroup = new THREE.Group();
    const sackBody = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), sackMat);
    sackBody.scale.set(0.9, 1.15, 0.78);
    sackBody.position.set(0.10, 1.16, -0.27);
    sackBody.rotation.z = -0.28;
    sackBody.castShadow = true;
    sackGroup.add(sackBody);

    const sackPatch = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), patchMat);
    sackPatch.scale.set(1, 1.08, 0.28);
    sackPatch.position.set(0.11, 1.16, -0.432);
    sackGroup.add(sackPatch);

    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.13, 1.32, -0.23),
      new THREE.Vector3(0.19, 1.41, -0.13),
      new THREE.Vector3(0.22, 1.43, -0.01),
      new THREE.Vector3(0.22, 1.36, 0.11),
    ]);
    const sackNeck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 12, 0.042, 8, false), sackMat);
    sackNeck.castShadow = true;
    sackGroup.add(sackNeck);

    const rope = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.012, 6, 12), ropeMat);
    rope.position.set(0.22, 1.355, 0.112);
    rope.rotation.x = Math.PI * 0.4;
    sackGroup.add(rope);

    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.085, 8), sackMat);
    tuft.position.set(0.215, 1.295, 0.145);
    tuft.rotation.x = Math.PI * 0.85;
    sackGroup.add(tuft);

    rig.bodyPivot.add(sackGroup);
  } else {
    // Preman mabuk (matching buat_preman_788ad300.py):
    // bandana polkadot merah + ekor, rambut gondrong, bekas luka, berewok tipis,
    // singlet bergaris, rompi kulit terbuka, kalung emas, tato lengan, jeans sobek, bot kulit, & botol hijau.
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xa06a4a, roughness: 0.68 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.92 });
    const bandanaMat = new THREE.MeshStandardMaterial({
      map: getPremanBandanaTexture(),
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const tattooMat = new THREE.MeshStandardMaterial({
      map: getPremanTattooTexture(),
      roughness: 0.66,
    });
    const singletMat = new THREE.MeshStandardMaterial({
      map: getPremanSingletTexture(),
      roughness: 0.86,
    });
    const jeansMat = new THREE.MeshStandardMaterial({
      map: getPremanJeansTexture(),
      roughness: 0.9,
    });
    const vestMat = new THREE.MeshStandardMaterial({
      color: 0x201c1c,
      roughness: 0.56,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x30221a,
      roughness: 0.52,
      metalness: 0.08,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd8a836,
      roughness: 0.28,
      metalness: 0.85,
    });
    const scarMat = new THREE.MeshStandardMaterial({ color: 0x703832, roughness: 0.72 });
    const stubbleMat = new THREE.MeshStandardMaterial({ color: 0x523a2e, roughness: 0.94 });
    const bottleGlassMat = new THREE.MeshStandardMaterial({
      color: 0x306e42,
      roughness: 0.16,
      metalness: 0.15,
      transparent: true,
      opacity: 0.92,
    });

    // Apply ribbed singlet & ripped jeans textures to body & leg meshes
    rig.bodyPivot.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.geometry instanceof THREE.LatheGeometry && obj.parent === rig.bodyPivot) {
        obj.material = singletMat;
      }
    });
    for (const leg of [rig.leftLeg, rig.rightLeg]) {
      leg.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        if (obj.geometry instanceof THREE.CylinderGeometry || obj.geometry instanceof THREE.SphereGeometry) {
          const isShoe = obj.parent?.position.y === -0.435 || obj.parent?.parent?.position.y === -0.435;
          if (!isShoe) obj.material = jeansMat;
        }
      });
    }

    // Open black leather vest wrapping sides & back of torso (singlet visible at front)
    const vestProfile = [
      new THREE.Vector2(0.194, 0.95),
      new THREE.Vector2(0.205, 1.08),
      new THREE.Vector2(0.236, 1.24),
      new THREE.Vector2(0.252, 1.35),
      new THREE.Vector2(0.185, 1.405),
    ];
    const vestGeo = new THREE.LatheGeometry(vestProfile, 22, Math.PI * 0.22, Math.PI * 1.56);
    const vest = new THREE.Mesh(vestGeo, vestMat);
    vest.scale.set(1.06, 1.0, 0.76);
    vest.rotation.y = Math.PI * 0.0;
    vest.castShadow = true;
    vest.receiveShadow = true;
    rig.bodyPivot.add(vest);

    // Gold chain + pendant resting over singlet on upper chest
    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.072, 1.39, 0.088),
      new THREE.Vector3(-0.052, 1.30, 0.148),
      new THREE.Vector3(0, 1.22, 0.168),
      new THREE.Vector3(0.052, 1.30, 0.148),
      new THREE.Vector3(0.072, 1.39, 0.088),
    ]);
    const chain = new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 14, 0.008, 6, false), goldMat);
    rig.bodyPivot.add(chain);
    const pendant = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), goldMat);
    pendant.scale.set(0.95, 1.15, 0.38);
    pendant.position.set(0, 1.205, 0.172);
    rig.bodyPivot.add(pendant);

    // Leather belt + gold buckle
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.194, 0.198, 0.05, 18), leatherMat);
    belt.scale.set(1.06, 1, 0.79);
    belt.position.set(0, 0.915, 0.005);
    rig.bodyPivot.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.048, 0.024), goldMat);
    buckle.position.set(0, 0.915, 0.158);
    rig.bodyPivot.add(buckle);

    // Tattooed upper arms (sleeveless singlet) + leather wristbands
    for (const [arm, forearm] of [
      [rig.leftArm, rig.leftForearm],
      [rig.rightArm, rig.rightForearm],
    ] as const) {
      let idx = 0;
      for (const child of arm.children) {
        if (child instanceof THREE.Mesh) {
          // 0 = shoulderCap, 1 = sleeve, 2 = bicep
          if (idx === 0) child.material = tattooMat;
          if (idx === 1) child.material = tattooMat;
          if (idx === 2) child.material = tattooMat;
          idx++;
        }
      }
      if (forearm) {
        const wristband = new THREE.Mesh(
          new THREE.CylinderGeometry(0.044, 0.041, 0.05, 12),
          leatherMat
        );
        wristband.position.set(0, -0.225, 0.002);
        wristband.castShadow = true;
        forearm.add(wristband);
      }
    }

    // Torn knee skin patches + taller leather boots
    for (const lower of [rig.leftLowerLeg, rig.rightLowerLeg]) {
      if (!lower) continue;
      const kneeRip = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), skinMat);
      kneeRip.scale.set(1.08, 0.56, 0.45);
      kneeRip.position.set(0, -0.005, 0.068);
      lower.add(kneeRip);

      const bootCuff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.068, 0.16, 12),
        leatherMat
      );
      bootCuff.position.set(0, -0.34, 0);
      bootCuff.castShadow = true;
      lower.add(bootCuff);
    }

    // Green bottle with gold cap gripped in right hand
    if (rig.rightForearm) {
      const bottle = new THREE.Group();
      bottle.position.set(0, -0.30, 0.052);
      bottle.rotation.x = Math.PI * 0.42;
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.042, 0.16, 12),
        bottleGlassMat
      );
      body.position.y = 0;
      const shoulder = new THREE.Mesh(
        new THREE.CylinderGeometry(0.017, 0.04, 0.06, 12),
        bottleGlassMat
      );
      shoulder.position.y = 0.11;
      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.017, 0.07, 10),
        bottleGlassMat
      );
      neck.position.y = 0.17;
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.022, 10),
        goldMat
      );
      cap.position.y = 0.21;
      bottle.add(body, shoulder, neck, cap);
      bottle.traverse((o) => {
        if (o instanceof THREE.Mesh) o.castShadow = true;
      });
      rig.rightForearm.add(bottle);
    }

    // Head details: red polka-dot bandana + knot & tails, long gondrong hair, scar, stubble
    if (rig.headGroup) {
      // Remove default hair meshes so gondrong + bandana fit cleanly
      const toRemove: THREE.Object3D[] = [];
      for (const child of rig.headGroup.children) {
        if (
          child instanceof THREE.Mesh &&
          (child.position.y > 0.05 || child.position.z < -0.05) &&
          child.geometry instanceof THREE.SphereGeometry
        ) {
          toRemove.push(child);
        }
      }
      for (const r of toRemove) rig.headGroup.remove(r);

      // Polka-dot bandana dome covering crown & forehead
      const bandanaCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.164, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.44),
        bandanaMat
      );
      bandanaCap.scale.set(0.92, 1.04, 1.01);
      bandanaCap.position.set(0, 0.018, -0.002);
      bandanaCap.castShadow = true;
      rig.headGroup.add(bandanaCap);

      // Bandana headband ring + rear knot + two hanging tails
      const bandRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.156, 0.022, 8, 22),
        bandanaMat
      );
      bandRing.rotation.x = Math.PI / 2;
      bandRing.scale.set(0.94, 1.06, 1);
      bandRing.position.set(0, 0.072, -0.004);
      rig.headGroup.add(bandRing);

      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), bandanaMat);
      knot.position.set(0, 0.068, -0.172);
      rig.headGroup.add(knot);

      for (const side of [-1, 1]) {
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.13, 6), bandanaMat);
        tail.position.set(side * 0.028, 0.012, -0.188);
        tail.rotation.set(0.28, 0, side * 0.25);
        rig.headGroup.add(tail);
      }

      // Long gondrong hair hanging down the back & sides
      const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.085), hairMat);
      backHair.position.set(0, -0.07, -0.12);
      backHair.rotation.x = 0.14;
      backHair.castShadow = true;
      rig.headGroup.add(backHair);
      for (const side of [-1, 1]) {
        const sideHair = new THREE.Mesh(
          new THREE.CylinderGeometry(0.038, 0.026, 0.24, 8),
          hairMat
        );
        sideHair.position.set(side * 0.126, -0.045, -0.07);
        sideHair.rotation.z = side * 0.08;
        rig.headGroup.add(sideHair);
      }

      // Chin stubble patch
      const stubble = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 12, 8, 0, Math.PI, Math.PI * 0.52, Math.PI * 0.36),
        stubbleMat
      );
      stubble.scale.set(0.92, 0.85, 0.82);
      stubble.position.set(0, -0.065, 0.086);
      rig.headGroup.add(stubble);

      // Diagonal scar on right cheek
      const scarCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.042, 0.056, 0.132),
        new THREE.Vector3(0.062, 0.012, 0.138),
        new THREE.Vector3(0.070, -0.045, 0.124),
      ]);
      const scar = new THREE.Mesh(new THREE.TubeGeometry(scarCurve, 8, 0.0045, 6, false), scarMat);
      rig.headGroup.add(scar);
    }
  }

  const marker = buildBuildingLabelSprite(
    isMaling ? 'MALING' : 'PREMAN',
    isMaling ? '#ef4444' : '#f97316'
  );
  marker.scale.set(3.1, 0.68, 1);
  marker.position.set(0, 2.52, 0);
  marker.userData.labelKind = 'character';
  rig.root.add(marker);

  return { rig, marker };
}

export function buildVehicleMesh(
  kind: 'mobil' | 'motor',
  colorHex: number
): { group: THREE.Group; headlightMat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffe49e,
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.4, roughness: 0.4 });
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.38, metalness: 0.2 });

  if (kind === 'mobil') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.66, 3.65), bodyMat);
    body.position.set(0, 0.62, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.62, 1.95), bodyMat);
    cabin.position.set(0, 1.22, -0.18);
    cabin.castShadow = true;
    g.add(cabin);

    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 0.42, 1.72),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.15,
        metalness: 0.55,
      })
    );
    glass.position.set(0, 1.22, -0.16);
    g.add(glass);

    const bumperMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.7 });
    const fb = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.18, 0.18), bumperMat);
    fb.position.set(0, 0.36, 1.82);
    g.add(fb);
    const rb = fb.clone();
    rb.position.z = -1.82;
    g.add(rb);

    const hlGeo = new THREE.BoxGeometry(0.32, 0.16, 0.08);
    for (const sx of [-0.56, 0.56]) {
      const hl = new THREE.Mesh(hlGeo, headlightMat);
      hl.position.set(sx, 0.68, 1.84);
      g.add(hl);
      const tl = new THREE.Mesh(hlGeo, taillightMat);
      tl.position.set(sx, 0.7, -1.84);
      g.add(tl);
    }

    const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
    wGeo.rotateZ(Math.PI / 2);
    const rGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.24, 10);
    rGeo.rotateZ(Math.PI / 2);
    const wheelOffsets: Array<[number, number]> = [
      [-0.84, 1.12],
      [0.84, 1.12],
      [-0.84, -1.12],
      [0.84, -1.12],
    ];
    for (const [wx, wz] of wheelOffsets) {
      const w = new THREE.Mesh(wGeo, wheelMat);
      w.position.set(wx, 0.32, wz);
      w.castShadow = true;
      g.add(w);
      const r = new THREE.Mesh(rGeo, rimMat);
      r.position.set(wx, 0.32, wz);
      g.add(r);
    }
  } else {
    const wGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.14, 12);
    wGeo.rotateZ(Math.PI / 2);
    for (const wz of [0.68, -0.68]) {
      const w = new THREE.Mesh(wGeo, wheelMat);
      w.position.set(0, 0.28, wz);
      w.castShadow = true;
      g.add(w);
    }

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 1.38), bodyMat);
    frame.position.set(0, 0.56, 0);
    frame.castShadow = true;
    g.add(frame);

    const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.36), bodyMat);
    fairing.position.set(0, 0.84, 0.48);
    fairing.rotation.x = -0.18;
    g.add(fairing);

    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.08), rimMat);
    bar.position.set(0, 1.12, 0.44);
    g.add(bar);

    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.06), headlightMat);
    hl.position.set(0, 0.94, 0.68);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.06), taillightMat);
    tl.position.set(0, 0.68, -0.71);
    g.add(tl);

    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.56, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 })
    );
    torso.position.set(0, 1.06, -0.08);
    torso.rotation.x = 0.16;
    torso.castShadow = true;
    g.add(torso);

    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 12, 10),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35 })
    );
    helmet.position.set(0, 1.52, -0.02);
    helmet.castShadow = true;
    g.add(helmet);
  }

  return { group: g, headlightMat };
}

export function buildDamageMarkerSprite(label: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 72;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 56, 16);
    ctx.fill();
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase().slice(0, 14), 128, 37);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.2, 0.9, 1);
  sprite.renderOrder = 20;
  sprite.userData.labelKind = 'building';
  return sprite;
}

export function createRiverTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, '#0c5c75');
    grad.addColorStop(0.25, '#0d7fa1');
    grad.addColorStop(0.5, '#1498bd');
    grad.addColorStop(0.75, '#0d7fa1');
    grad.addColorStop(1, '#0c5c75');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle flowing ripples & white foam streaks along Y
    for (let i = 0; i < 48; i++) {
      const x = (i * 53) % 256;
      const y = (i * 71) % 256;
      const w = 6 + (i % 5) * 4;
      const h = 24 + (i % 4) * 14;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(224,247,250,0.38)' : 'rgba(125,211,252,0.22)';
      ctx.beginPath();
      ctx.roundRect(x, y, w * 0.45, h, 4);
      ctx.fill();
      if (y + h > 256) {
        ctx.beginPath();
        ctx.roundRect(x, y - 256, w * 0.45, h, 4);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  return tex;
}

function addBridgeFlowerPlanter(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  len: number,
  verticalAlongZ: boolean,
  potColor = 0xfef3c7
): void {
  const boxGeo = verticalAlongZ
    ? new THREE.BoxGeometry(0.32, 0.24, len)
    : new THREE.BoxGeometry(len, 0.24, 0.32);
  const potMat = new THREE.MeshStandardMaterial({ color: potColor, roughness: 0.72 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b3321, roughness: 0.96 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.78 });
  const bloomColors = [0xf43f5e, 0xfbbf24, 0xec4899, 0xa855f7, 0xf97316];

  const box = new THREE.Mesh(boxGeo, potMat);
  box.position.set(x, y, z);
  box.castShadow = true;
  parent.add(box);

  const soilGeo = verticalAlongZ
    ? new THREE.BoxGeometry(0.24, 0.08, Math.max(0.2, len - 0.1))
    : new THREE.BoxGeometry(Math.max(0.2, len - 0.1), 0.08, 0.24);
  const soil = new THREE.Mesh(soilGeo, soilMat);
  soil.position.set(x, y + 0.11, z);
  parent.add(soil);

  const count = Math.max(2, Math.floor(len / 0.42));
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1) - 0.5;
    const offset = t * Math.max(0.1, len - 0.32);
    const fx = verticalAlongZ ? x : x + offset;
    const fz = verticalAlongZ ? z + offset : z;
    const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), leafMat);
    leaf.position.set(fx, y + 0.22, fz);
    parent.add(leaf);
    const bloomMat = new THREE.MeshStandardMaterial({
      color: bloomColors[(i + Math.round(Math.abs(x + z) * 3)) % bloomColors.length],
      roughness: 0.55,
    });
    const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), bloomMat);
    bloom.position.set(fx + (i % 2 === 0 ? 0.04 : -0.04), y + 0.33, fz);
    parent.add(bloom);
  }
}

export function buildJembatan(
  width: number,
  depth: number,
  label?: string,
  style?: string
): { group: THREE.Group; lampBulbs: THREE.MeshStandardMaterial[] } {
  const g = new THREE.Group();
  const lampBulbs: THREE.MeshStandardMaterial[] = [];
  const w = Math.max(3.6, width);
  const d = Math.max(3.0, depth);
  const deckH = 0.42;
  const st =
    style === 'lengkung_cantik' || style === 'bambu_taman' || style === 'modern_led'
      ? style
      : 'klasik';

  const concreteMat = new THREE.MeshStandardMaterial({
    color: st === 'modern_led' ? 0xe2e8f0 : st === 'lengkung_cantik' ? 0xf8fafc : 0xcfd6de,
    roughness: st === 'modern_led' ? 0.58 : 0.85,
  });
  const deckColor =
    st === 'modern_led'
      ? 0x334155
      : st === 'lengkung_cantik'
        ? 0xd6d3d1
        : st === 'bambu_taman'
          ? 0xa16207
          : 0x9c6c42;
  const plankMat = new THREE.MeshStandardMaterial({ color: deckColor, roughness: 0.86 });
  const railColor =
    st === 'lengkung_cantik'
      ? 0xd4af37
      : st === 'bambu_taman'
        ? 0x78350f
        : st === 'modern_led'
          ? 0x0f172a
          : 0x1e293b;
  const railMat = new THREE.MeshStandardMaterial({
    color: railColor,
    metalness: st === 'bambu_taman' ? 0.08 : 0.55,
    roughness: st === 'bambu_taman' ? 0.78 : 0.38,
  });
  const accentColor =
    st === 'lengkung_cantik'
      ? 0xf59e0b
      : st === 'bambu_taman'
        ? 0x15803d
        : st === 'modern_led'
          ? 0x0284c7
          : 0xef4444;
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.52 });

  // Main deck slab raised gently above river
  const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), plankMat);
  deck.position.y = deckH;
  deck.castShadow = true;
  deck.receiveShadow = true;
  deck.userData.walkable = true;
  g.add(deck);

  // Subtle decorative center trim stripes for modern/lengkung
  if (st === 'modern_led' || st === 'lengkung_cantik') {
    const stripeMat = new THREE.MeshStandardMaterial({
      color: st === 'modern_led' ? 0x38bdf8 : 0xfef08a,
      emissive: st === 'modern_led' ? 0x0284c7 : 0xca8a04,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    lampBulbs.push(stripeMat);
    [-1, 1].forEach((side) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, d - 0.16), stripeMat);
      strip.position.set(side * (w / 2 - 0.32), deckH + 0.14, 0);
      g.add(strip);
    });
  }

  // Ramp slopes on front (+Z) and back (-Z) ends so player walks smoothly onto bridge
  const rampLen = 1.15;
  [-1, 1].forEach((side) => {
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, rampLen), concreteMat);
    ramp.position.set(0, deckH * 0.48, side * (d / 2 + rampLen * 0.42));
    ramp.rotation.x = side * 0.28;
    ramp.receiveShadow = true;
    ramp.userData.walkable = true;
    g.add(ramp);
  });

  // Side concrete curbs
  const curbGeo = new THREE.BoxGeometry(0.28, 0.24, d + 0.1);
  [-1, 1].forEach((side) => {
    const curb = new THREE.Mesh(curbGeo, concreteMat);
    curb.position.set(side * (w / 2 - 0.14), deckH + 0.18, 0);
    curb.castShadow = true;
    g.add(curb);
  });

  // Bridge side railings & posts along left/right edges (open on front +Z & back -Z)
  const postCount = Math.max(2, Math.round(d / 2.2) + 1);
  [-1, 1].forEach((side) => {
    const px = side * (w / 2 - 0.14);
    for (let i = 0; i < postCount; i++) {
      const pz = -d / 2 + 0.18 + (i / (postCount - 1)) * (d - 0.36);
      const isEnd = i === 0 || i === postCount - 1;
      const postH = isEnd ? (st === 'lengkung_cantik' ? 1.85 : 1.18) : 1.0;
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(isEnd ? 0.24 : 0.14, postH, isEnd ? 0.24 : 0.14),
        isEnd ? accentMat : concreteMat
      );
      post.position.set(px, deckH + postH / 2 + 0.08, pz);
      post.castShadow = true;
      g.add(post);

      // Decorative lantern globes on beautified styles
      if (isEnd && (st === 'lengkung_cantik' || st === 'bambu_taman' || st === 'modern_led')) {
        const bulbColor =
          st === 'modern_led' ? 0x7dd3fc : st === 'bambu_taman' ? 0xfde68a : 0xffedd5;
        const bulbEmissive =
          st === 'modern_led' ? 0x38bdf8 : st === 'bambu_taman' ? 0xf59e0b : 0xfbbf24;
        const bulbMat = new THREE.MeshStandardMaterial({
          color: bulbColor,
          emissive: bulbEmissive,
          emissiveIntensity: 0.45,
          roughness: 0.2,
        });
        lampBulbs.push(bulbMat);
        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(0.2, 0.14, 6),
          railMat
        );
        cap.position.set(px, deckH + postH + 0.36, pz);
        g.add(cap);
        const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), bulbMat);
        lantern.position.set(px, deckH + postH + 0.22, pz);
        g.add(lantern);
      }
    }
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, d - 0.2), railMat);
    topRail.position.set(px, deckH + 1.02, 0);
    g.add(topRail);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, d - 0.2), railMat);
    midRail.position.set(px, deckH + 0.64, 0);
    g.add(midRail);
  });

  // Style-specific beautification features
  if (st === 'lengkung_cantik') {
    const archR = Math.max(1.5, d * 0.46);
    const archMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.35,
      roughness: 0.28,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.65,
      roughness: 0.25,
    });
    [-1, 1].forEach((side) => {
      const px = side * (w / 2 - 0.14);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(archR, 0.13, 8, 22, Math.PI), archMat);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(px, deckH + 0.28, 0);
      arch.castShadow = true;
      g.add(arch);

      // Decorative vertical hanger rods from arch to rail
      for (let i = -2; i <= 2; i++) {
        const hz = (i / 3) * (d * 0.42);
        const hLen = Math.max(0.4, Math.sqrt(Math.max(0.1, archR * archR - hz * hz)) - 0.1);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, hLen, 6), goldMat);
        rod.position.set(px, deckH + 0.28 + hLen / 2, hz);
        g.add(rod);
      }

      // Flower planter boxes along both railings
      addBridgeFlowerPlanter(g, px + side * 0.24, deckH + 0.88, 0, Math.max(1.8, d - 1.2), true, 0xfef3c7);
    });
  } else if (st === 'bambu_taman') {
    const pergolaH = Math.max(2.9, Math.min(3.8, d * 0.55 + 1.8));
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.82 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.78 });
    const beamCount = Math.max(3, Math.round(d / 1.8) + 1);
    [-1, 1].forEach((side) => {
      const px = side * (w / 2 - 0.14);
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, d), bambooMat);
      topBeam.position.set(px, deckH + pergolaH, 0);
      topBeam.castShadow = true;
      g.add(topBeam);
      for (let i = 0; i < beamCount; i++) {
        const pz = -d / 2 + 0.2 + (i / (beamCount - 1)) * (d - 0.4);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, pergolaH, 7), bambooMat);
        col.position.set(px, deckH + pergolaH / 2, pz);
        col.castShadow = true;
        g.add(col);
      }
      addBridgeFlowerPlanter(g, px + side * 0.25, deckH + 0.72, 0, Math.max(1.8, d - 0.9), true, 0x92400e);
    });
    for (let i = 0; i < beamCount; i++) {
      const pz = -d / 2 + 0.2 + (i / (beamCount - 1)) * (d - 0.4);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.14, 0.14), bambooMat);
      cross.position.set(0, deckH + pergolaH + 0.12, pz);
      cross.castShadow = true;
      g.add(cross);
      const vine = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.18, 0.42), leafMat);
      vine.position.set(0, deckH + pergolaH + 0.22, pz);
      g.add(vine);
    }
  } else if (st === 'modern_led') {
    const mastH = Math.max(3.6, d * 0.72 + 1.8);
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      metalness: 0.65,
      roughness: 0.25,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.32,
      roughness: 0.12,
      metalness: 0.2,
    });
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 });
    [-1, 1].forEach((side) => {
      const px = side * (w / 2 - 0.14);
      // Glass side parapet
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, d - 0.3), glassMat);
      glass.position.set(px, deckH + 0.64, 0);
      g.add(glass);

      // Center cable-stay pylon mast
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, mastH, 8), steelMat);
      mast.position.set(px, deckH + mastH / 2, 0);
      mast.castShadow = true;
      g.add(mast);

      // Diagonal stay cables to deck ends
      [-1, 1].forEach((dir) => {
        const endZ = dir * (d * 0.45);
        const start = new THREE.Vector3(px, deckH + mastH - 0.25, 0);
        const end = new THREE.Vector3(px, deckH + 0.55, endZ);
        const delta = new THREE.Vector3().subVectors(end, start);
        const len = delta.length();
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 5), cableMat);
        cable.position.copy(start).addScaledVector(delta, 0.5);
        cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
        g.add(cable);
      });
    });
    // Cross brace connecting masts near top
    const brace = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.14), steelMat);
    brace.position.set(0, deckH + mastH - 0.35, 0);
    g.add(brace);
  }

  // Support arches/piers underneath sides
  const pierGeo = new THREE.BoxGeometry(w, 0.4, 0.45);
  [-d * 0.32, d * 0.32].forEach((pz) => {
    const pier = new THREE.Mesh(pierGeo, concreteMat);
    pier.position.set(0, 0.15, pz);
    g.add(pier);
  });

  if (label) {
    const spriteColor =
      st === 'modern_led'
        ? '#38bdf8'
        : st === 'bambu_taman'
          ? '#4ade80'
          : st === 'lengkung_cantik'
            ? '#fbbf24'
            : '#f87171';
    const sprite = buildBuildingLabelSprite(label, spriteColor);
    const labelY =
      st === 'bambu_taman'
        ? deckH + Math.max(2.9, Math.min(3.8, d * 0.55 + 1.8)) + 1.4
        : st === 'modern_led'
          ? deckH + Math.max(3.6, d * 0.72 + 1.8) + 0.9
          : 2.65;
    sprite.position.set(0, labelY, 0);
    sprite.scale.multiplyScalar(0.8);
    g.add(sprite);
  }
  return { group: g, lampBulbs };
}

export function buildJembatanPenyeberangan(
  width: number,
  depth: number,
  height: number,
  label?: string,
  style?: string
): { group: THREE.Group; lampBulbs: THREE.MeshStandardMaterial[] } {
  const g = new THREE.Group();
  const lampBulbs: THREE.MeshStandardMaterial[] = [];
  const spanW = Math.max(7.5, width);
  const deckD = Math.max(2.2, Math.min(6.0, depth));
  const deckY = Math.max(3.6, Math.min(7.0, height || 4.6));
  const clearH = 2.65; // headroom inside covered walkway
  const st =
    style === 'lengkung_cantik' || style === 'bambu_taman' || style === 'modern_led'
      ? style
      : 'klasik';

  const frameColor =
    st === 'lengkung_cantik'
      ? 0xfef9c3
      : st === 'bambu_taman'
        ? 0x92400e
        : st === 'modern_led'
          ? 0x1e293b
          : 0x0f172a;
  const accentColor =
    st === 'lengkung_cantik'
      ? 0xd97706
      : st === 'bambu_taman'
        ? 0x15803d
        : st === 'modern_led'
          ? 0x0ea5e9
          : 0x2563eb;
  const roofColor =
    st === 'lengkung_cantik'
      ? 0xfefce8
      : st === 'bambu_taman'
        ? 0x78350f
        : st === 'modern_led'
          ? 0xbae6fd
          : 0x3b82f6;

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xd6dce3, roughness: 0.84 });
  const deckMat = new THREE.MeshStandardMaterial({
    color: st === 'bambu_taman' ? 0xa16207 : 0x64748b,
    roughness: 0.8,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: frameColor,
    metalness: st === 'bambu_taman' ? 0.1 : 0.52,
    roughness: st === 'bambu_taman' ? 0.78 : 0.4,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.25,
    roughness: 0.45,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: roofColor,
    transparent: st === 'modern_led',
    opacity: st === 'modern_led' ? 0.48 : 1,
    roughness: st === 'modern_led' ? 0.15 : 0.55,
    side: THREE.DoubleSide,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.28,
    roughness: 0.15,
  });

  // Main elevated walkway slab spanning freely over the road/river
  const deck = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.34, deckD), deckMat);
  deck.position.y = deckY;
  deck.castShadow = true;
  deck.receiveShadow = true;
  deck.userData.walkable = true;
  g.add(deck);

  // Structural steel/concrete fascia beams along front/back of deck
  [-1, 1].forEach((sideZ) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.16, 0.42, 0.16), accentMat);
    beam.position.set(0, deckY + 0.04, sideZ * (deckD / 2));
    beam.castShadow = true;
    g.add(beam);
  });

  // Side railings + vertical cage bars along the elevated span
  const railPostCount = Math.max(4, Math.round(spanW / 2.2) + 1);
  [-1, 1].forEach((sideZ) => {
    const pz = sideZ * (deckD / 2 - 0.08);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.08, 0.08), frameMat);
    topRail.position.set(0, deckY + 1.15, pz);
    g.add(topRail);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.06, 0.06), frameMat);
    midRail.position.set(0, deckY + 0.65, pz);
    g.add(midRail);

    if (st === 'modern_led') {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(spanW - 0.2, 0.85, 0.05), glassMat);
      panel.position.set(0, deckY + 0.68, pz);
      g.add(panel);
    }

    for (let i = 0; i < railPostCount; i++) {
      const px = -spanW / 2 + 0.15 + (i / (railPostCount - 1)) * (spanW - 0.3);
      const isCorner = i === 0 || i === railPostCount - 1;
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(isCorner ? 0.18 : 0.1, clearH, isCorner ? 0.18 : 0.1),
        frameMat
      );
      post.position.set(px, deckY + clearH / 2 + 0.12, pz);
      post.castShadow = true;
      g.add(post);
    }

    // Beautification along span edges
    if (st === 'lengkung_cantik' || st === 'bambu_taman') {
      const planterLen = Math.max(2.0, spanW * 0.36);
      [-spanW * 0.24, spanW * 0.24].forEach((px) => {
        addBridgeFlowerPlanter(
          g,
          px,
          deckY + 0.56,
          sideZ * (deckD / 2 + 0.18),
          planterLen,
          false,
          st === 'bambu_taman' ? 0x92400e : 0xfef3c7
        );
      });
    }
  });

  // Overhead canopy / roof
  if (st === 'bambu_taman') {
    const beamN = Math.max(5, Math.round(spanW / 1.4));
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.78 });
    for (let i = 0; i < beamN; i++) {
      const px = -spanW / 2 + 0.15 + (i / (beamN - 1)) * (spanW - 0.3);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, deckD + 0.65), frameMat);
      cross.position.set(px, deckY + clearH + 0.16, 0);
      g.add(cross);
      if (i % 2 === 0) {
        const vine = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, deckD + 0.5), leafMat);
        vine.position.set(px, deckY + clearH + 0.28, 0);
        g.add(vine);
      }
    }
  } else {
    // Arched city/modern/gold JPO canopy running along X
    const archGeo = new THREE.CylinderGeometry(
      deckD * 0.62,
      deckD * 0.62,
      spanW + 0.3,
      14,
      1,
      true,
      0,
      Math.PI
    );
    const roof = new THREE.Mesh(archGeo, roofMat);
    roof.rotation.z = Math.PI / 2;
    roof.rotation.x = -Math.PI / 2;
    roof.position.set(0, deckY + clearH, 0);
    roof.castShadow = true;
    g.add(roof);

    // Decorative roof ribs
    const ribCount = Math.max(3, Math.round(spanW / 2.8) + 1);
    for (let i = 0; i < ribCount; i++) {
      const px = -spanW / 2 + (i / (ribCount - 1)) * spanW;
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(deckD * 0.63, 0.06, 6, 16, Math.PI),
        accentMat
      );
      rib.rotation.y = Math.PI / 2;
      rib.position.set(px, deckY + clearH, 0);
      g.add(rib);
    }
  }

  // Night lighting strips / lanterns under canopy
  const bulbColor =
    st === 'modern_led' ? 0x7dd3fc : st === 'bambu_taman' ? 0xfde68a : 0xffedd5;
  const bulbEmissive =
    st === 'modern_led' ? 0x38bdf8 : st === 'bambu_taman' ? 0xf59e0b : 0xfbbf24;
  const bulbMat = new THREE.MeshStandardMaterial({
    color: bulbColor,
    emissive: bulbEmissive,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });
  lampBulbs.push(bulbMat);
  if (st === 'modern_led') {
    [-1, 1].forEach((sideZ) => {
      const ledStrip = new THREE.Mesh(
        new THREE.BoxGeometry(spanW - 0.3, 0.08, 0.09),
        bulbMat
      );
      ledStrip.position.set(0, deckY - 0.04, sideZ * (deckD / 2 + 0.09));
      g.add(ledStrip);
    });
  }
  const lampCount = Math.max(2, Math.round(spanW / 3.8));
  for (let i = 0; i < lampCount; i++) {
    const px =
      lampCount === 1
        ? 0
        : -spanW * 0.38 + (i / (lampCount - 1)) * (spanW * 0.76);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), bulbMat);
    bulb.position.set(px, deckY + clearH - 0.06, 0);
    g.add(bulb);
  }

  // Support piers & descending stairs at BOTH ends (±X), keeping central span completely clear!
  const stairRun = Math.max(3.6, deckY * 1.05);
  const stairW = Math.min(2.0, deckD * 0.68);
  const stepCount = Math.max(8, Math.round(deckY / 0.38));

  [-1, 1].forEach((dirX) => {
    const pierX = dirX * (spanW / 2 - 0.36);
    // Twin support columns + cross cap on each side of the road
    [-deckD * 0.36, deckD * 0.36].forEach((pz) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, deckY, 0.42), concreteMat);
      col.position.set(pierX, deckY / 2, pz);
      col.castShadow = true;
      col.receiveShadow = true;
      g.add(col);
      // Colored base collar
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.32, 0.54), accentMat);
      collar.position.set(pierX, 0.16, pz);
      g.add(collar);
    });

    // Landing platform extending past main deck
    const landX = dirX * (spanW / 2 + 0.55);
    const landing = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.28, stairW + 0.3), concreteMat);
    landing.position.set(landX, deckY - 0.03, 0);
    landing.castShadow = true;
    landing.receiveShadow = true;
    g.add(landing);

    // Individual stair treads descending from landing down to ground along ±X
    const startX = dirX * (spanW / 2 + 1.15);
    for (let s = 0; s < stepCount; s++) {
      const t = (s + 0.5) / stepCount;
      const sx = startX + dirX * t * stairRun;
      const sy = deckY * (1 - t);
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(stairRun / stepCount + 0.06, 0.16, stairW),
        concreteMat
      );
      step.position.set(sx, sy, 0);
      step.castShadow = true;
      step.receiveShadow = true;
      g.add(step);
    }

    // Sloped stair stringers & handrails
    const endX = startX + dirX * stairRun;
    const slopeLen = Math.hypot(stairRun, deckY);
    const slopeAngle = Math.atan2(deckY, stairRun);
    [-1, 1].forEach((sideZ) => {
      const railZ = sideZ * (stairW / 2);
      const handrail = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.09, 0.08), frameMat);
      handrail.position.set((startX + endX) / 2, deckY / 2 + 0.92, railZ);
      handrail.rotation.z = -dirX * slopeAngle;
      g.add(handrail);

      const stringer = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.18, 0.1), accentMat);
      stringer.position.set((startX + endX) / 2, deckY / 2 - 0.06, railZ);
      stringer.rotation.z = -dirX * slopeAngle;
      g.add(stringer);
    });

    // End stair footing post
    const footX = startX + dirX * (stairRun - 0.12);
    [-1, 1].forEach((sideZ) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.14), frameMat);
      post.position.set(footX, 0.52, sideZ * (stairW / 2));
      g.add(post);
    });
  });

  // Overhead JPO sign board facing both directions
  const signText = (label && label.trim()) || 'JPO PENYEBERANGAN';
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 96;
  const ctx = signCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle =
      st === 'modern_led'
        ? '#0f172a'
        : st === 'bambu_taman'
          ? '#14532d'
          : st === 'lengkung_cantik'
            ? '#78350f'
            : '#1d4ed8';
    ctx.fillRect(0, 0, signCanvas.width, signCanvas.height);
    ctx.strokeStyle = st === 'lengkung_cantik' ? '#fcd34d' : '#f8fafc';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, signCanvas.width - 8, signCanvas.height - 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(signText.slice(0, 26), signCanvas.width / 2, signCanvas.height / 2);
  }
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.4,
    emissive: st === 'modern_led' ? 0x0ea5e9 : 0x000000,
    emissiveMap: st === 'modern_led' ? signTex : null,
    emissiveIntensity: st === 'modern_led' ? 0.3 : 0,
  });
  const signW = Math.min(spanW * 0.72, 6.4);
  [-1, 1].forEach((sideZ) => {
    const board = new THREE.Mesh(new THREE.BoxGeometry(signW, 0.92, 0.14), signMat);
    board.position.set(0, deckY + 0.56, sideZ * (deckD / 2 + 0.14));
    g.add(board);
  });

  if (label) {
    const sprite = buildBuildingLabelSprite(
      label,
      st === 'modern_led'
        ? '#38bdf8'
        : st === 'bambu_taman'
          ? '#4ade80'
          : st === 'lengkung_cantik'
            ? '#fbbf24'
            : '#60a5fa'
    );
    sprite.position.set(0, deckY + clearH + deckD * 0.65 + 1.25, 0);
    sprite.scale.multiplyScalar(0.9);
    g.add(sprite);
  }

  return { group: g, lampBulbs };
}

export function buildFacilityBeautification(
  width: number,
  depth: number,
  style?: string
): { group: THREE.Group; lampBulbs: THREE.MeshStandardMaterial[] } {
  const g = new THREE.Group();
  const lampBulbs: THREE.MeshStandardMaterial[] = [];
  if (style !== 'teras' && style !== 'taman' && style !== 'lengkap') {
    return { group: g, lampBulbs };
  }
  const w = Math.max(4.0, Math.min(36, width));
  const d = Math.max(3.6, Math.min(32, depth));
  const hasTeras = style === 'teras' || style === 'lengkap';
  const hasTaman = style === 'taman' || style === 'lengkap';

  if (hasTeras) {
    const porchD = Math.min(3.0, Math.max(1.8, d * 0.28));
    const porchW = Math.min(w * 0.96, Math.max(3.8, w - 0.3));
    const porchZ = d / 2 + porchD / 2 - 0.08;
    const roofH = 2.65;

    const tileMat = new THREE.MeshStandardMaterial({ color: 0xe7dfd1, roughness: 0.78 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.65 });
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.8 });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(porchW, 0.22, porchD), tileMat);
    floor.position.set(0, 0.11, porchZ);
    floor.receiveShadow = true;
    g.add(floor);

    const step = new THREE.Mesh(new THREE.BoxGeometry(Math.min(2.6, porchW * 0.45), 0.1, 0.42), tileMat);
    step.position.set(0, 0.05, porchZ + porchD / 2 + 0.18);
    step.receiveShadow = true;
    g.add(step);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(porchW + 0.4, 0.14, porchD + 0.45),
      roofMat
    );
    roof.position.set(0, roofH + 0.12, porchZ + 0.06);
    roof.rotation.x = 0.14;
    roof.castShadow = true;
    g.add(roof);

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.42, 0.16, 0.1), trimMat);
    fascia.position.set(0, roofH - 0.05, porchZ + porchD / 2 + 0.24);
    g.add(fascia);

    const pCount = porchW > 10 ? 4 : porchW > 6.2 ? 3 : 2;
    for (let i = 0; i < pCount; i++) {
      const px = -porchW / 2 + 0.28 + (i / (pCount - 1)) * (porchW - 0.56);
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.16, roofH, 0.16), pillarMat);
      col.position.set(px, roofH / 2 + 0.12, porchZ + porchD / 2 - 0.18);
      col.castShadow = true;
      g.add(col);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.28), trimMat);
      plinth.position.set(px, 0.28, porchZ + porchD / 2 - 0.18);
      g.add(plinth);
    }

    const benchX = porchW * 0.28;
    const bench = new THREE.Mesh(new THREE.BoxGeometry(Math.min(1.5, porchW * 0.26), 0.1, 0.45), woodMat);
    bench.position.set(benchX, 0.52, porchZ - porchD * 0.12);
    g.add(bench);
    [-0.45, 0.45].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.4, 0.36), pillarMat);
      leg.position.set(benchX + lx * Math.min(1, porchW * 0.2), 0.3, porchZ - porchD * 0.12);
      g.add(leg);
    });

    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });
    lampBulbs.push(bulbMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), bulbMat);
    bulb.position.set(0, roofH - 0.18, porchZ + 0.1);
    g.add(bulb);
  }

  if (hasTaman) {
    const flankZ = hasTeras ? d / 2 + 1.15 : d / 2 + 0.45;
    const sideLen = Math.max(2.0, Math.min(7.5, d * 0.65));
    [-1, 1].forEach((side) => {
      addBridgeFlowerPlanter(g, side * (w / 2 + 0.42), 0.16, 0, sideLen, true, 0xfef3c7);
      addBridgeFlowerPlanter(
        g,
        side * Math.max(1.5, w * 0.3),
        0.16,
        flankZ + 0.55,
        Math.min(2.2, w * 0.28),
        false,
        0xfde68a
      );
    });
    const potMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 });
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.78 });
    [-1, 1].forEach((side) => {
      const cx = side * (w / 2 + 0.35);
      const cz = flankZ + 0.65;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.36, 7), potMat);
      pot.position.set(cx, 0.18, cz);
      pot.castShadow = true;
      g.add(pot);
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), bushMat);
      bush.position.set(cx, 0.56, cz);
      bush.castShadow = true;
      g.add(bush);
    });
  }

  return { group: g, lampBulbs };
}

export function buildSidewalkFlowerBox(): THREE.Group {
  const g = new THREE.Group();
  addBridgeFlowerPlanter(g, 0, 0.18, 0, 1.35, true, 0xfef3c7);
  return g;
}

export function buildSidewalkBench(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.55, roughness: 0.45 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 1.35), woodMat);
  seat.position.y = 0.44;
  seat.castShadow = true;
  g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 1.35), woodMat);
  back.position.set(-0.2, 0.72, 0);
  back.rotation.z = -0.18;
  g.add(back);
  [-0.5, 0.5].forEach((lz) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.42, 0.08), ironMat);
    leg.position.set(0, 0.21, lz);
    g.add(leg);
  });
  return g;
}

export function buildSidewalkBollard(): {
  group: THREE.Group;
  bulbMat: THREE.MeshStandardMaterial;
} {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.38 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffedd5,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.5,
    roughness: 0.2,
  });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 1.05, 8), postMat);
  post.position.y = 0.525;
  post.castShadow = true;
  g.add(post);
  const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 8), bulbMat);
  bulb.position.y = 1.08;
  g.add(bulb);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.1, 8), postMat);
  cap.position.y = 1.22;
  g.add(cap);
  return { group: g, bulbMat };
}

export function buildRiverStiltsFoundation(
  width: number,
  depth: number,
  elevateY: number
): THREE.Group {
  const g = new THREE.Group();
  const w = Math.max(3.6, width);
  const d = Math.max(3.6, depth);
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
  const darkColMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.92 });

  const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.28, d + 0.35), concreteMat);
  slab.position.y = elevateY - 0.14;
  slab.castShadow = true;
  slab.receiveShadow = true;
  g.add(slab);

  const colH = elevateY + 0.35;
  const xs = w > 11 ? [-w * 0.44, 0, w * 0.44] : [-w * 0.42, w * 0.42];
  const zs = d > 11 ? [-d * 0.44, 0, d * 0.44] : [-d * 0.42, d * 0.42];
  for (const px of xs) {
    for (const pz of zs) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, colH, 0.42), darkColMat);
      col.position.set(px, elevateY - colH / 2 - 0.1, pz);
      col.castShadow = true;
      g.add(col);
    }
  }
  return g;
}

export function buildTanamanSayur(width: number, depth: number): THREE.Group {
  const g = new THREE.Group();
  const w = Math.max(2.0, width);
  const d = Math.max(1.5, depth);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b3321, roughness: 0.96 });
  const leafMats = [
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 }),
    new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.75 }),
  ];
  const stakeMat = new THREE.MeshStandardMaterial({ color: 0xc29b61, roughness: 0.9 });
  const tomatoMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });

  // Raised wooden planter frame + rich dark soil
  const bed = new THREE.Mesh(new THREE.BoxGeometry(w, 0.32, d), woodMat);
  bed.position.y = 0.16;
  bed.castShadow = true;
  bed.receiveShadow = true;
  g.add(bed);

  const soil = new THREE.Mesh(new THREE.BoxGeometry(w - 0.24, 0.12, d - 0.24), soilMat);
  soil.position.y = 0.29;
  soil.receiveShadow = true;
  g.add(soil);

  // Neat rows of leafy vegetables (sawi, kangkung, tomat/cabai)
  const cols = Math.max(2, Math.floor((w - 0.5) / 0.75));
  const rows = Math.max(2, Math.floor((d - 0.4) / 0.65));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = -w / 2 + 0.5 + (cols === 1 ? 0 : (c / (cols - 1)) * (w - 1.0));
      const pz = -d / 2 + 0.45 + (rows === 1 ? 0 : (r / (rows - 1)) * (d - 0.9));
      const isTomato = (r + c) % 3 === 0;
      const mat = leafMats[(r + c) % leafMats.length];

      const clump = new THREE.Mesh(new THREE.DodecahedronGeometry(isTomato ? 0.24 : 0.2, 0), mat);
      clump.scale.set(1.1, isTomato ? 1.35 : 0.75, 1.1);
      clump.position.set(px, isTomato ? 0.6 : 0.46, pz);
      clump.castShadow = true;
      g.add(clump);

      if (isTomato) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.85, 6), stakeMat);
        stake.position.set(px + 0.06, 0.72, pz);
        g.add(stake);

        const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), tomatoMat);
        fruit.position.set(px - 0.12, 0.62, pz + 0.14);
        g.add(fruit);
      }
    }
  }

  // Watering can beside front corner
  const canMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.45 });
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.28, 10), canMat);
  can.position.set(w / 2 - 0.3, 0.48, d / 2 - 0.28);
  g.add(can);

  return g;
}

export function buildTanamanHias(width: number, depth: number): THREE.Group {
  const g = new THREE.Group();
  const w = Math.max(1.8, width);
  const d = Math.max(1.4, depth);

  const curbMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.82 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.95 });
  const potMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.75 });
  const shrubMats = [
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.78 }),
  ];
  const flowerMats = [
    new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.55 }),
  ];

  // Clean bordered flower bed
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), curbMat);
  frame.position.y = 0.11;
  frame.castShadow = true;
  frame.receiveShadow = true;
  g.add(frame);

  const soil = new THREE.Mesh(new THREE.BoxGeometry(w - 0.22, 0.1, d - 0.22), soilMat);
  soil.position.y = 0.2;
  soil.receiveShadow = true;
  g.add(soil);

  const cols = Math.max(2, Math.floor(w / 0.95));
  for (let c = 0; c < cols; c++) {
    const px = -w / 2 + 0.55 + (cols === 1 ? 0 : (c / (cols - 1)) * (w - 1.1));
    const pz = (c % 2 === 0 ? -1 : 1) * Math.min(0.45, d * 0.2);

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.19, 0.34, 10), potMat);
    pot.position.set(px, 0.38, pz);
    pot.castShadow = true;
    g.add(pot);

    const bush = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.38 + (c % 2) * 0.08, 1),
      shrubMats[c % shrubMats.length]
    );
    bush.position.set(px, 0.78 + (c % 2) * 0.14, pz);
    bush.castShadow = true;
    g.add(bush);

    for (let f = 0; f < 3; f++) {
      const ang = (f / 3) * Math.PI * 2 + c;
      const flower = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 6),
        flowerMats[(c + f) % flowerMats.length]
      );
      flower.position.set(
        px + Math.cos(ang) * 0.26,
        0.92 + (c % 2) * 0.12 + (f % 2) * 0.1,
        pz + Math.sin(ang) * 0.24
      );
      g.add(flower);
    }
  }

  return g;
}

export function buildPju(height = 6.2): {
  group: THREE.Group;
  lampBulb: THREE.MeshStandardMaterial;
  spec: PjuPowerSpec;
} {
  const g = new THREE.Group();
  const power = getPjuPowerFromHeight(height);
  const spec = PJU_POWER_PRESETS[power];
  const h = spec.height;
  const isSmall = power === 'kecil';
  const isSuper = power === 'super';
  const isLarge = power === 'besar' || isSuper;

  const baseMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
  const poleMat = new THREE.MeshStandardMaterial({
    color: isSuper ? 0x1e293b : isLarge ? 0x334155 : 0x475569,
    metalness: 0.65,
    roughness: 0.35,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.55,
    roughness: 0.4,
  });
  const lampBulb = new THREE.MeshStandardMaterial({
    color: isSuper ? 0xffffff : 0xfff9db,
    emissive: isSuper ? 0xfff3c4 : isLarge ? 0xffe596 : 0xffd166,
    emissiveIntensity: 0.45,
    roughness: 0.18,
  });

  // Concrete footing base (scaled by PJU wattage tier)
  const footR = isSuper ? 0.48 : isLarge ? 0.42 : isSmall ? 0.22 : 0.3;
  const footing = new THREE.Mesh(
    new THREE.CylinderGeometry(footR * 0.84, footR, isLarge ? 0.62 : 0.46, 10),
    baseMat
  );
  footing.position.y = isLarge ? 0.31 : 0.23;
  footing.castShadow = true;
  footing.receiveShadow = true;
  g.add(footing);

  // Tapered galvanized steel pole
  const poleTopR = isSuper ? 0.125 : isLarge ? 0.11 : isSmall ? 0.065 : 0.085;
  const poleBotR = isSuper ? 0.195 : isLarge ? 0.175 : isSmall ? 0.1 : 0.135;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(poleTopR, poleBotR, h, 10), poleMat);
  pole.position.y = h / 2 + 0.35;
  pole.castShadow = true;
  g.add(pole);

  // Bracket arm reaching out toward local +Z (matches MUKA rotation handle!)
  const armLen = isSuper ? 2.2 : isLarge ? 2.05 : isSmall ? 1.1 : 1.55;
  const arm = new THREE.Mesh(
    new THREE.BoxGeometry(isLarge ? 0.12 : 0.09, isLarge ? 0.12 : 0.1, armLen),
    poleMat
  );
  arm.position.set(0, h + 0.42, armLen * 0.46);
  arm.rotation.x = -0.16;
  arm.castShadow = true;
  g.add(arm);

  // Solar panel mounted on top (wide dual panel for 120W/200W)
  const panelW = isSuper ? 1.5 : isLarge ? 1.25 : isSmall ? 0.52 : 0.72;
  const panelD = isSuper ? 0.88 : isLarge ? 0.74 : isSmall ? 0.38 : 0.5;
  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(panelW, 0.05, panelD),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.2 })
  );
  panel.position.set(0, h + 0.72, 0.02);
  panel.rotation.x = 0.25;
  g.add(panel);

  const headZ = isSuper ? 2.12 : isLarge ? 1.98 : isSmall ? 1.12 : 1.55;
  if (isLarge) {
    // High-output multi LED floodlight luminaire head for 120W / 200W
    const barW = isSuper ? 1.48 : 1.12;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(barW, 0.09, 0.18), poleMat);
    bar.position.set(0, h + 0.56, headZ - 0.18);
    g.add(bar);
    const offsets = isSuper ? [-0.52, 0, 0.52] : [-0.42, 0.42];
    offsets.forEach((ox) => {
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.84), headMat);
      head.position.set(ox, h + 0.52, headZ);
      head.castShadow = true;
      g.add(head);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.68), lampBulb);
      lens.position.set(ox, h + 0.42, headZ);
      g.add(lens);
    });
  } else {
    const headW = isSmall ? 0.3 : 0.44;
    const headD = isSmall ? 0.48 : 0.74;
    const head = new THREE.Mesh(new THREE.BoxGeometry(headW, isSmall ? 0.11 : 0.14, headD), headMat);
    head.position.set(0, h + 0.52, headZ);
    head.castShadow = true;
    g.add(head);

    const lens = new THREE.Mesh(new THREE.BoxGeometry(headW * 0.8, 0.06, headD * 0.78), lampBulb);
    lens.position.set(0, h + 0.43, headZ);
    g.add(lens);
  }

  return { group: g, lampBulb, spec };
}

export function buildKerambaIkan(
  width: number,
  depth: number,
  label?: string
): {
  group: THREE.Group;
  fishList: Array<{ mesh: THREE.Object3D; rx: number; rz: number; speed: number; phase: number }>;
} {
  const g = new THREE.Group();
  const w = Math.max(3.0, width);
  const d = Math.max(2.4, depth);

  const bambooMat = new THREE.MeshStandardMaterial({ color: 0xc29b61, roughness: 0.85 });
  const drumMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 });
  const netMat = new THREE.MeshStandardMaterial({
    color: 0x059669,
    roughness: 0.85,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0891b2,
    roughness: 0.22,
    metalness: 0.15,
    transparent: true,
    opacity: 0.82,
  });

  // Floating pond/cage water inside
  const water = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.22, d - 0.3), waterMat);
  water.position.y = 0.14;
  water.receiveShadow = true;
  g.add(water);

  // Floating blue plastic drums at 4 corners
  const drumGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.62, 10);
  drumGeo.rotateZ(Math.PI / 2);
  [
    [-w / 2, -d / 2 + 0.2],
    [w / 2, -d / 2 + 0.2],
    [-w / 2, d / 2 - 0.2],
    [w / 2, d / 2 - 0.2],
  ].forEach(([dx, dz]) => {
    const drum = new THREE.Mesh(drumGeo, drumMat);
    drum.position.set(dx, 0.22, dz);
    drum.castShadow = true;
    g.add(drum);
  });

  // Bamboo perimeter frame & net walls
  const railH = 0.46;
  const frontBackGeo = new THREE.BoxGeometry(w + 0.3, 0.14, 0.16);
  const sideGeo = new THREE.BoxGeometry(0.16, 0.14, d + 0.3);
  [-1, 1].forEach((side) => {
    const fb = new THREE.Mesh(frontBackGeo, bambooMat);
    fb.position.set(0, railH, side * (d / 2));
    fb.castShadow = true;
    g.add(fb);

    const sd = new THREE.Mesh(sideGeo, bambooMat);
    sd.position.set(side * (w / 2), railH, 0);
    sd.castShadow = true;
    g.add(sd);

    const netFB = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, 0.52), netMat);
    netFB.position.set(0, 0.36, side * (d / 2 - 0.08));
    g.add(netFB);

    const netS = new THREE.Mesh(new THREE.PlaneGeometry(d - 0.1, 0.52), netMat);
    netS.rotation.y = Math.PI / 2;
    netS.position.set(side * (w / 2 - 0.08), 0.36, 0);
    g.add(netS);
  });

  // Corner bamboo stakes + feed bucket
  [-1, 1].forEach((sx) => {
    [-1, 1].forEach((sz) => {
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.05, 6), bambooMat);
      stake.position.set(sx * (w / 2), 0.52, sz * (d / 2));
      g.add(stake);
    });
  });

  const bucket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.14, 0.3, 10),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
  );
  bucket.position.set(w / 2 - 0.32, 0.55, d / 2 - 0.32);
  g.add(bucket);

  // Swimming fish (nila merah / koi / mas) inside the cage
  const fishColors = [0xf97316, 0xfacc15, 0xe2e8f0, 0xef4444, 0xfb923c];
  const fishList: Array<{ mesh: THREE.Object3D; rx: number; rz: number; speed: number; phase: number }> = [];
  const count = 6;
  for (let i = 0; i < count; i++) {
    const fg = new THREE.Group();
    const fMat = new THREE.MeshStandardMaterial({ color: fishColors[i % fishColors.length], roughness: 0.35 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), fMat);
    body.scale.set(0.6, 0.55, 1.75);
    fg.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 4), fMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.z = -0.22;
    fg.add(tail);
    fg.position.y = 0.27;
    g.add(fg);

    fishList.push({
      mesh: fg,
      rx: Math.max(0.55, (w - 1.2) * (0.28 + (i % 3) * 0.1)),
      rz: Math.max(0.45, (d - 1.1) * (0.26 + ((i + 1) % 3) * 0.1)),
      speed: (i % 2 === 0 ? 1 : -1) * (0.7 + (i % 3) * 0.28),
      phase: (i / count) * Math.PI * 2,
    });
  }

  const sprite = buildBuildingLabelSprite(label || 'TERNAK IKAN', '#06b6d4');
  sprite.position.set(0, 1.85, 0);
  sprite.scale.multiplyScalar(0.75);
  g.add(sprite);

  return { group: g, fishList };
}



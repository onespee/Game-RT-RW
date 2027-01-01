/**
 * Shared Canvas 2D renderer for the official "Pasang Iklan di Sini — Klik Menu → Pasang Iklan"
 * promo campaign used on ad-eligible vehicles (Bus, Pickup Box, Truk) and on admin-placed
 * empty promo slots (Billboard, Videotron, Spanduk, Umbul-umbul, Tembok/Mural, Pohon/Tiang).
 */

export function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawMegaphoneIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.24);
  ctx.scale(scale, scale);

  // Sound wave arcs
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(28, 0, 14, -0.58, 0.58);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(28, 0, 25, -0.62, 0.62);
  ctx.stroke();

  // Cone body
  ctx.beginPath();
  ctx.moveTo(-24, -10);
  ctx.lineTo(18, -26);
  ctx.lineTo(18, 26);
  ctx.lineTo(-24, 10);
  ctx.closePath();
  const coneGrad = ctx.createLinearGradient(0, -26, 0, 26);
  coneGrad.addColorStop(0, '#fef08a');
  coneGrad.addColorStop(0.55, '#fbbf24');
  coneGrad.addColorStop(1, '#d97706');
  ctx.fillStyle = coneGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#0f172a';
  ctx.stroke();

  // Back cap
  drawRoundedRectPath(ctx, -32, -11, 12, 22, 5);
  ctx.fillStyle = '#e2e8f0';
  ctx.fill();
  ctx.stroke();

  // Front rim
  drawRoundedRectPath(ctx, 15, -28, 8, 56, 4);
  ctx.fillStyle = '#ef4444';
  ctx.fill();
  ctx.stroke();

  // Handle
  ctx.save();
  ctx.translate(-8, 10);
  ctx.rotate(0.28);
  drawRoundedRectPath(ctx, -6, 0, 12, 22, 5);
  ctx.fillStyle = '#1e293b';
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawMenuIconBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
) {
  ctx.save();
  ctx.translate(cx, cy);

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // Clean 3-bar hamburger menu glyph
  ctx.strokeStyle = '#15803d';
  ctx.lineWidth = Math.max(2.6, r * 0.19);
  ctx.lineCap = 'round';
  const barW = r * 0.52;
  [-0.36, 0, 0.36].forEach((oy) => {
    ctx.beginPath();
    ctx.moveTo(-barW, r * oy);
    ctx.lineTo(barW, r * oy);
    ctx.stroke();
  });

  ctx.restore();
}

export function drawPromoBannerCanvas(
  ctx: CanvasRenderingContext2D,
  cw: number,
  ch: number
) {
  ctx.clearRect(0, 0, cw, ch);

  const minSide = Math.min(cw, ch);
  const outerPad = Math.max(4, Math.round(minSide * 0.025));
  const radius = Math.max(8, Math.round(minSide * 0.075));
  const ratio = cw / Math.max(1, ch);
  const isWide = ratio >= 1.65;
  const isTall = ratio <= 0.72;

  ctx.save();
  drawRoundedRectPath(ctx, outerPad, outerPad, cw - outerPad * 2, ch - outerPad * 2, radius);
  ctx.clip();

  // Deep navy-to-indigo commercial media background
  const bg = ctx.createLinearGradient(0, 0, cw, ch);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(0.55, '#172554');
  bg.addColorStop(1, '#0c4a6e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cw, ch);

  // Subtle print dot-matrix texture
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  const step = Math.max(18, Math.round(minSide / 13));
  for (let y = step; y < ch; y += step) {
    for (let x = step; x < cw; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.5, step * 0.085), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Diagonal dynamic amber/gold accent slash
  const slashGrad = ctx.createLinearGradient(cw * 0.6, 0, cw, ch);
  slashGrad.addColorStop(0, 'rgba(251,191,36,0.20)');
  slashGrad.addColorStop(1, 'rgba(245,158,11,0.46)');
  ctx.fillStyle = slashGrad;
  ctx.beginPath();
  ctx.moveTo(cw * (isWide ? 0.72 : isTall ? 0.35 : 0.62), 0);
  ctx.lineTo(cw, 0);
  ctx.lineTo(cw, ch);
  ctx.lineTo(cw * (isWide ? 0.58 : isTall ? 0.05 : 0.44), ch);
  ctx.closePath();
  ctx.fill();

  // Thin crisp gold speed stripe
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(cw * (isWide ? 0.705 : isTall ? 0.32 : 0.59), 0);
  ctx.lineTo(cw * (isWide ? 0.72 : isTall ? 0.35 : 0.61), 0);
  ctx.lineTo(cw * (isWide ? 0.58 : isTall ? 0.05 : 0.43), ch);
  ctx.lineTo(cw * (isWide ? 0.565 : isTall ? 0.02 : 0.41), ch);
  ctx.closePath();
  ctx.fill();

  // Warm ambient glow behind megaphone
  const glowX = isTall ? cw * 0.5 : isWide ? cw * 0.86 : cw * 0.8;
  const glowY = isTall ? ch * 0.25 : isWide ? ch * 0.44 : ch * 0.24;
  const glowR = isTall ? cw * 0.65 : ch * 0.5;
  const glow = ctx.createRadialGradient(glowX, glowY, 6, glowX, glowY, glowR);
  glow.addColorStop(0, 'rgba(251,191,36,0.34)');
  glow.addColorStop(1, 'rgba(251,191,36,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, cw, ch);

  if (isTall) {
    // --- VERTICAL LAYOUT (Umbul-umbul / Pohon / Tiang) ---
    const badgeW = cw * 0.82;
    const badgeH = Math.min(ch * 0.08, cw * 0.2);
    const badgeX = (cw - badgeW) * 0.5;
    const badgeY = ch * 0.07;
    drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, badgeH * 0.5);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${Math.round(badgeH * 0.5)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SPACE IKLAN', cw * 0.5, badgeY + badgeH * 0.52, badgeW - 16);

    drawMegaphoneIcon(ctx, cw * 0.5, ch * 0.25, cw * 0.0085);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.68)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    const fSize = Math.round(cw * 0.22);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${fSize}px system-ui, -apple-system, sans-serif`;
    ctx.fillText('PASANG', cw * 0.5, ch * 0.44, cw - 28);
    ctx.fillText('IKLAN', cw * 0.5, ch * 0.54, cw - 28);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('DI SINI!', cw * 0.5, ch * 0.65, cw - 28);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Compact emerald CTA pill
    const pillW = cw * 0.84;
    const pillH = ch * 0.16;
    const pillX = (cw - pillW) * 0.5;
    const pillY = ch * 0.77;
    const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
    pillGrad.addColorStop(0, '#16a34a');
    pillGrad.addColorStop(1, '#22c55e');
    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, Math.min(28, pillW * 0.16));
    ctx.fillStyle = pillGrad;
    ctx.fill();
    ctx.lineWidth = Math.max(3, Math.round(minSide * 0.014));
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.fillStyle = '#dcfce7';
    ctx.font = `800 ${Math.round(cw * 0.095)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText('KLIK MENU', cw * 0.5, pillY + pillH * 0.34, pillW - 20);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(cw * 0.125)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText('PASANG IKLAN', cw * 0.5, pillY + pillH * 0.68, pillW - 20);
  } else if (isWide) {
    // --- WIDE HORIZONTAL LAYOUT (Vehicle sides, Spanduk, Wide Billboard) ---
    const badgeW = cw * 0.285;
    const badgeH = ch * 0.155;
    const badgeX = cw * 0.048;
    const badgeY = ch * 0.1;
    drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, badgeH * 0.5);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${Math.round(ch * 0.078)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★ SPACE IKLAN ★', badgeX + badgeW * 0.5, badgeY + badgeH * 0.52, badgeW - 18);

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(226,232,240,0.92)';
    ctx.font = `700 ${Math.round(ch * 0.072)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(
      'Promosikan usahamu di dunia 3D ini!',
      badgeX + badgeW + 18,
      badgeY + badgeH * 0.52,
      cw * 0.42
    );

    // Main bold headline (auto-fitted cleanly so both parts never squish)
    ctx.shadowColor = 'rgba(0,0,0,0.68)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    const partA = 'PASANG IKLAN ';
    const partB = 'DI SINI!';
    const maxHeadW = cw * 0.69;
    let headSize = Math.round(ch * 0.235);
    ctx.font = `900 ${headSize}px system-ui, -apple-system, sans-serif`;
    while (headSize > 20 && ctx.measureText(partA + partB).width > maxHeadW) {
      headSize -= 2;
      ctx.font = `900 ${headSize}px system-ui, -apple-system, sans-serif`;
    }
    const partAW = ctx.measureText(partA).width;
    const startX = cw * 0.048;
    const headY = ch * 0.455;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(partA, startX, headY);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(partB, startX + partAW, headY);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Prominent emerald CTA pill directing player to Menu -> Pasang Iklan
    const pillW = cw * 0.64;
    const pillH = ch * 0.245;
    const pillX = cw * 0.048;
    const pillY = ch * 0.655;
    const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
    pillGrad.addColorStop(0, '#16a34a');
    pillGrad.addColorStop(1, '#22c55e');
    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, pillH * 0.5);
    ctx.fillStyle = pillGrad;
    ctx.fill();
    ctx.lineWidth = Math.max(3, Math.round(ch * 0.015));
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    drawMenuIconBadge(ctx, pillX + pillH * 0.55, pillY + pillH * 0.5, pillH * 0.31);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#dcfce7';
    ctx.font = `800 ${Math.round(ch * 0.068)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText('MINAT PROMOSI? KLIK:', pillX + pillH * 1.04, pillY + pillH * 0.29);

    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(ch * 0.12)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(
      'MENU → PASANG IKLAN',
      pillX + pillH * 1.04,
      pillY + pillH * 0.68,
      pillW - pillH * 1.24
    );

    drawMegaphoneIcon(ctx, cw * 0.855, ch * 0.51, ch * 0.0085);
  } else {
    // --- COMPACT / SQUARE LAYOUT (Vehicle rear, Billboard, Videotron, Tembok/Mural) ---
    const badgeW = cw * 0.52;
    const badgeH = ch * 0.135;
    const badgeX = cw * 0.08;
    const badgeY = ch * 0.095;
    drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, badgeH * 0.5);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${Math.round(ch * 0.068)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★ SPACE IKLAN ★', badgeX + badgeW * 0.5, badgeY + badgeH * 0.52, badgeW - 20);

    drawMegaphoneIcon(ctx, cw * 0.8, ch * 0.23, ch * 0.0042);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(ch * 0.155)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText('PASANG IKLAN', cw * 0.5, ch * 0.39, cw - 52);

    ctx.fillStyle = '#fbbf24';
    ctx.font = `900 ${Math.round(ch * 0.185)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText('DI SINI!', cw * 0.5, ch * 0.56, cw - 52);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.fillStyle = 'rgba(226,232,240,0.92)';
    ctx.font = `700 ${Math.round(ch * 0.06)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText('Jangkau warga & pengendara setiap hari', cw * 0.5, ch * 0.685, cw - 48);

    const pillW = cw * 0.88;
    const pillH = ch * 0.18;
    const pillX = (cw - pillW) * 0.5;
    const pillY = ch * 0.755;
    const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
    pillGrad.addColorStop(0, '#16a34a');
    pillGrad.addColorStop(1, '#22c55e');
    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, pillH * 0.5);
    ctx.fillStyle = pillGrad;
    ctx.fill();
    ctx.lineWidth = Math.max(3, Math.round(ch * 0.012));
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    drawMenuIconBadge(ctx, pillX + pillH * 0.54, pillY + pillH * 0.5, pillH * 0.3);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(ch * 0.092)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(
      'MENU → PASANG IKLAN',
      pillX + pillH * 0.74 + (pillW - pillH * 0.82) * 0.5,
      pillY + pillH * 0.52,
      pillW - pillH * 1.15
    );
  }

  ctx.restore();

  // Crisp metallic gold outer frame
  const borderPad = outerPad + 2;
  drawRoundedRectPath(ctx, borderPad, borderPad, cw - borderPad * 2, ch - borderPad * 2, radius);
  const frameGrad = ctx.createLinearGradient(0, 0, cw, ch);
  frameGrad.addColorStop(0, '#fde047');
  frameGrad.addColorStop(0.5, '#f59e0b');
  frameGrad.addColorStop(1, '#fef08a');
  ctx.lineWidth = Math.max(4, Math.round(minSide * 0.022));
  ctx.strokeStyle = frameGrad;
  ctx.stroke();
}

export function createPromoBannerTexture(targetW: number, targetH: number): {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
} {
  const ratio = Math.max(0.3, Math.min(4, targetW / Math.max(0.3, targetH)));
  let cw = 768;
  let ch = Math.round(cw / ratio);
  if (ch > 768) {
    ch = 768;
    cw = Math.round(ch * ratio);
  } else if (ch < 220) {
    ch = 220;
    cw = Math.min(1024, Math.round(ch * ratio));
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(220, cw);
  canvas.height = Math.max(220, ch);
  const ctx = canvas.getContext('2d')!;
  drawPromoBannerCanvas(ctx, canvas.width, canvas.height);
  return { canvas, width: canvas.width, height: canvas.height };
}

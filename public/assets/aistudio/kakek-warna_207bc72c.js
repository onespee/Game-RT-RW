// Ganti warna kakek tanpa menambah material (tetap 1 draw call).
// pasangWarna(THREE, gltf.scene) -> set({blangkon:'#1d3557', surjan:'#2d6a4f'}) ; null = warna asli
function pasangWarna(THREE, model, gambar, petakLain) {
  const PETAK = petakLain || { surjan:[1,0], sarung:[2,0], blangkon:[3,0], janggut:[0,1], tongkat:[1,1],
    kebaya:[1,0], jarik:[2,0], selendang:[3,0], rambut:[0,1] };   // baris kedua: nama untuk nenek
  const meshes = []; model.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
  const mat = meshes[0].material.clone(); meshes.forEach(m => m.material = mat);   // tiap kakek bisa beda warna
  const lama = mat.map, img = gambar || lama.image;
  const kanvas = document.createElement('canvas'); kanvas.width = kanvas.height = 1024;
  const ctx = kanvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, 1024, 1024);
  const asli = {};
  for (const k in PETAK) asli[k] = ctx.getImageData(PETAK[k][0]*256, PETAK[k][1]*256, 256, 256);
  const tex = new THREE.CanvasTexture(kanvas);
  tex.flipY = false;
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace; else tex.encoding = THREE.sRGBEncoding;
  mat.map = tex; mat.needsUpdate = true;
  const terang = (d, i) => .299*d[i] + .587*d[i+1] + .114*d[i+2];
  return function set(warna) {
    for (const k in warna) {
      if (!PETAK[k]) continue;
      const src = asli[k], x = PETAK[k][0]*256, y = PETAK[k][1]*256;
      if (!warna[k]) { ctx.putImageData(src, x, y); continue; }
      const n = parseInt(warna[k].slice(1), 16), c = [n>>16, (n>>8)&255, n&255];
      const out = ctx.createImageData(256, 256), s = src.data;
      let rata = 0; for (let i = 0; i < s.length; i += 4) rata += terang(s, i);
      rata /= 65536;
      for (let i = 0; i < s.length; i += 4) {
        const beda = (terang(s, i) - rata) * .9;      // motif tetap kelihatan
        for (let j = 0; j < 3; j++) out.data[i+j] = c[j] + beda;
        out.data[i+3] = 255;
      }
      ctx.putImageData(out, x, y);
    }
    tex.needsUpdate = true;
  };
}

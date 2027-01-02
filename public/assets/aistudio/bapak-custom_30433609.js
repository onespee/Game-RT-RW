// Butuh kakek-warna.js. const bapak = pasangBapak(THREE, gltf.scene); bapak.set({...})
function pasangBapak(THREE, model, gambar) {
  const PETAK = { baju:[1,0], batik:[0,3], celana:[1,3], sarung:[2,0], topi:[3,0], peci:[1,1], rambut:[0,1] };
  const warnai = pasangWarna(THREE, model, gambar, PETAK);
  const pilih = { kepala:'tanpa', rambut:'pendek', baju:'kemeja', celana:'panjang', kumis:true };
  function set(p = {}) {
    Object.assign(pilih, p);
    model.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const n = o.name;
      o.frustumCulled = false;
      o.visible = n === 'badan' || (n === 'kumis' && pilih.kumis) || n === pilih.kepala ||
        n === 'rambut_' + pilih.rambut || (n === 'rambut_' + pilih.rambut + '_atas' && pilih.kepala === 'tanpa') ||
        n === 'baju_' + pilih.baju || n === 'celana_' + pilih.celana;
    });
    if (p.warna) {
      const w = { ...p.warna };
      if ('baju' in w) w.batik = w.baju;
      if ('celana' in w) w.sarung = w.celana;
      warnai(w);
    }
  }
  set();
  return { set, pilih };
}

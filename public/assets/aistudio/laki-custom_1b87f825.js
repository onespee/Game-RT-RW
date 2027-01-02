// Butuh kakek-warna.js. const anak = pasangLaki(THREE, gltf.scene); anak.set({...})
function pasangLaki(THREE, model, gambar) {
  const PETAK = { polos:[1,0], motif:[0,3], bawah:[1,3], sarung:[2,0], topi:[1,1], peci:[3,0], sepatu:[2,1], rambut:[0,1] };
  const warnai = pasangWarna(THREE, model, gambar, PETAK);
  const pilih = { kepala:'tanpa', rambut:'cepak', baju:'kaos', bawah:'pendek', sepatu:'kets' };
  function set(p = {}) {
    Object.assign(pilih, p);
    model.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const [jenis, nama] = o.name.split('_');
      o.frustumCulled = false;
      const n = o.name, atas = n.endsWith('_atas');
      o.visible = n === 'badan' || n === pilih.kepala || (pilih[jenis] === nama && (!atas || pilih.kepala === 'tanpa'));
    });
    if (p.warna) {
      const w = { ...p.warna };
      if ('baju' in w) { w.polos = w.baju; w.motif = w.baju; }
      if ('bawah' in w) w.sarung = w.bawah;
      warnai(w);
    }
  }
  set();
  return { set, pilih };
}

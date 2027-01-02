// Butuh kakek-warna.js. const anak = pasangAnak(THREE, gltf.scene); anak.set({...})
function pasangAnak(THREE, model, gambar) {
  const PETAK = { polos:[1,0], motif:[0,3], bawah:[1,3], sepatu:[2,1], rambut:[0,1] };
  const warnai = pasangWarna(THREE, model, gambar, PETAK);
  const pilih = { rambut:'kuncirdua', baju:'kaos', bawah:'rok', sepatu:'kets' };
  function set(p = {}) {
    Object.assign(pilih, p);
    model.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const [jenis, nama] = o.name.split('_');
      o.frustumCulled = false;
      o.visible = jenis === 'badan' || (pilih[jenis] === nama && !(jenis === 'bawah' && pilih.baju === 'terusan'));
    });
    if (p.warna) {
      const w = { ...p.warna };
      if ('baju' in w) { w.polos = w.baju; w.motif = w.baju; }
      warnai(w);
    }
  }
  set();
  return { set, pilih };
}

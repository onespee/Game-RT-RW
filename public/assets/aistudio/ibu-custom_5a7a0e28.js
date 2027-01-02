// Butuh kakek-warna.js. const ibu = pasangIbu(THREE, gltf.scene); ibu.set({...})
function pasangIbu(THREE, model, gambar) {
  const PETAK = { lurik:[1,0], batik:[0,3], celana:[1,3], rok:[2,0], hijab:[3,0], rambut:[0,1], sepatu:[2,1] };
  const warnai = pasangWarna(THREE, model, gambar, PETAK);
  const pilih = { hijab:'bergo', rambut:'sanggul', baju:'daster', celana:'panjang', sepatu:'jepit', aksesori:[] };
  function set(p = {}) {
    Object.assign(pilih, p);
    const tertutup = pilih.hijab !== 'tanpa';
    model.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const n = o.name, [jenis, nama] = n.split('_');
      o.frustumCulled = false;
      o.visible = n === 'badan' ||
        (jenis === 'hijab' && nama === pilih.hijab) ||
        (jenis === 'rambut' && !tertutup && nama === pilih.rambut) ||
        (jenis === 'baju' && nama === pilih.baju) ||
        (jenis === 'celana' && pilih.baju !== 'daster' && nama === pilih.celana) ||
        (jenis === 'sepatu' && nama === pilih.sepatu) ||
        (jenis === 'aks' && pilih.aksesori.includes(nama) && !(tertutup && (nama === 'rol' || nama === 'kalung')));
    });
    if (p.warna) {
      const w = { ...p.warna };
      if ('baju' in w) { w.lurik = w.baju; w.batik = w.baju; }
      if ('celana' in w) w.rok = w.celana;
      warnai(w);
    }
  }
  set();
  return { set, pilih };
}

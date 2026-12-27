// Browser boleh mencabut kartu grafis kapan saja: iPhone melakukannya saat memori sempit atau aplikasi pindah ke latar.
// Mesin gambar cukup dibuat ulang. Hasil edit tidak hilang, karena semuanya tersimpan sebagai data.
export const strain = { level: 0 };   // naik tiap kali terputus; pratinjau berikutnya memakai memori lebih sedikit

/** make(): buat mesin, punya `canvases` dan dispose(). use(mesin | null): dipanggil setiap mesinnya berganti. fail(): sudah dicoba berkali-kali. */
export function keepAlive(make, use, fail) {
  let thing = null, tries = 0, timer = 0, born = 0, over = false;
  const later = ms => { clearTimeout(timer); timer = setTimeout(start, ms); };
  function start() {
    if (over) return;
    if (document.hidden) { document.addEventListener('visibilitychange', start, { once: true }); return; }
    try { thing = make(); } catch (err) { if (++tries > 6) fail?.(err); else later(400 * tries); return; }
    const mine = thing;
    born = performance.now();
    for (const canvas of mine.canvases) canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      if (over || thing !== mine) return;
      thing = null; use(null); mine.dispose();
      if (performance.now() - born > 20_000) tries = 0;
      strain.level = Math.min(3, strain.level + 1);
      if (++tries > 6) fail?.(new Error('terputus')); else later(250 * tries);
    }, { once: true });
    use(mine);
  }
  start();
  return { retry() { tries = 0; later(0); }, stop() { over = true; clearTimeout(timer); thing?.dispose(); thing = null; } };
}

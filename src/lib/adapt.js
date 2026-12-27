const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** Sesuaikan preset dengan isi foto. Selalu mengembalikan objek baru. */
export function adapt(look, scene) {
  const { mean, warmth, share } = scene, out = { ...look };
  // Foto yang sudah gelap jangan digelapkan lagi; foto terang boleh lebih pekat.
  const dark = clamp((.4 - mean) * 2), bright = clamp((mean - .6) * 2);
  if (out.exposure < 0) out.exposure *= 1 - dark * .85;
  out.shadows += dark * .18;
  out.highlights -= bright * .15;
  out.contrast *= 1 - dark * .3;
  // Cahaya yang sudah hangat (senja) atau dingin tidak ditambah dua kali.
  if (Math.sign(out.temp) === Math.sign(warmth)) out.temp *= 1 - clamp(Math.abs(warmth) * 1.2, 0, .6);
  // Kabut butuh ruang: penuh di alam terbuka, tipis di dalam ruangan.
  out.haze *= scene.indoor ? .35 : clamp(.6 + share.sky + share.leaf * .4, .6, 1);
  // Semakin banyak daun, semakin lembut perubahan warnanya supaya tidak mendominasi.
  const [hue, sat, lum] = out.leaf, soften = clamp(share.leaf - .45) * .5;
  out.leaf = [hue, sat + (1 - sat) * soften, lum + (1 - lum) * soften];
  // Efek gelap: foto siang yang sangat terang butuh digelapkan sedikit lebih jauh supaya suasananya sampai.
  if (look.exposure < -.4) out.exposure -= clamp(mean - .5) * .7;
  if (scene.indoor || scene.night) { out.sun = 0; out.dusk *= scene.night ? .4 : 1; }
  return out;
}

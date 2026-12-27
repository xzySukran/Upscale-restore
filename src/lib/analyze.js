// Membaca keadaan foto dari peta AI + warnanya. Murni hitungan, jadi bisa diuji di Node.
export const REGIONS = ['sky', 'leaf', 'person', 'water', 'indoor', 'building', 'object'];
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** Kelompok piksel objek yang saling menempel. Orang selalu dipisah dari benda di sebelahnya. */
export function findObjects(prob, size, person) {
  const isPerson = i => person[i] > .4;
  const seen = new Uint8Array(prob.length), found = [], stack = new Int32Array(prob.length);
  for (let start = 0; start < prob.length; start++) {
    if (seen[start] || prob[start] < .5) continue;
    let top = 0, minX = size, maxX = 0, minY = size, maxY = 0;
    const pixels = [], kind = isPerson(start);
    stack[top++] = start; seen[start] = 1;
    while (top) {
      const i = stack[--top], x = i % size, y = (i / size) | 0;
      pixels.push(i);
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      for (const [ok, n] of [[x > 0, i - 1], [x < size - 1, i + 1], [y > 0, i - size], [y < size - 1, i + size]])
        if (ok && !seen[n] && prob[n] >= .5 && isPerson(n) === kind) { seen[n] = 1; stack[top++] = n; }
    }
    if (pixels.length < prob.length * .003) continue;
    found.push({
      pixels, area: pixels.length / prob.length,
      box: [minX / size, minY / size, (maxX + 1) / size, (maxY + 1) / size],
      ground: (maxY + .4) / size,
      standing: maxY < size * .985,   // terpotong tepi bawah = tidak punya tanah, bayangannya jatuh ke dinding
    });
  }
  const weight = o => o.area * (1.2 - Math.abs((o.box[0] + o.box[2]) / 2 - .5));
  return found.sort((a, b) => weight(b) - weight(a)).slice(0, 8);
}

/** rgba: piksel size x size; prob: Float32Array 7 x size x size, atau null bila model tidak tersedia. */
export function analyze(rgba, prob, size) {
  const n = size * size, share = {}, lum = new Float32Array(n);
  let mean = 0, r = 0, b = 0;
  for (let i = 0; i < n; i++) {
    const R = rgba[i * 4] / 255, G = rgba[i * 4 + 1] / 255, B = rgba[i * 4 + 2] / 255;
    lum[i] = .2126 * R + .7152 * G + .0722 * B;
    mean += lum[i] / n; r += R / n; b += B / n;
  }
  const at = (k, i) => prob ? prob[REGIONS.indexOf(k) * n + i] : 0;
  for (const k of REGIONS) { let s = 0; if (prob) for (let i = 0; i < n; i++) s += at(k, i); share[k] = s / n; }

  // Matahari: titik paling terang. Langit dan warna hangat diberi bobot lebih.
  let sx = 0, sy = 0, sw = 0, skyLum = 0, skyWarm = 0, skyN = 0, left = 0, right = 0;
  const peak = lum.toSorted()[Math.floor(n * .985)];
  for (let i = 0; i < n; i++) {
    const x = (i % size + .5) / size, y = (((i / size) | 0) + .5) / size, sky = at('sky', i);
    const warm = clamp((rgba[i * 4] - rgba[i * 4 + 2]) / 160, 0, 1);
    if (lum[i] >= peak) { const w = (.15 + sky + warm * .8) * (1.1 - y); sx += x * w; sy += y * w; sw += w; }
    if (sky > .5) { skyLum += lum[i]; skyWarm += rgba[i * 4] - rgba[i * 4 + 2]; skyN++; }
    if (x < .5) left += lum[i]; else right += lum[i];
  }
  skyLum = skyN ? skyLum / skyN : 0; skyWarm = skyN ? skyWarm / skyN / 255 : 0;
  const warmth = clamp((r - b) * 2.5, -1, 1);
  const light = { x: clamp(sx / sw, .04, .96), y: clamp(Math.min(sy / sw, .45), .04, .5), side: right > left ? 'kanan' : 'kiri' };

  // Dinding dan jendela juga ada di luar. Matahari langsung (banyak bagian sangat terang) atau daun berarti di luar ruangan.
  const strong = lum.reduce((k, v) => k + (v > .82), 0) / n;
  const indoor = share.indoor > .3 && share.sky < .08 && share.leaf < .04 && !(strong > .14 && mean > .45);
  const night = mean < .2 && skyLum < .3;
  const sunset = !indoor && !night && (skyN > n * .02 ? skyWarm > .1 : warmth > .4);
  const nature = share.leaf + share.sky + share.water > .5;
  const overcast = skyN > n * .05 && !sunset && !night && Math.abs(skyWarm) < .1 && skyLum < .82;
  const condition = night ? 'malam' : indoor ? 'dalam ruangan' : sunset ? 'senja' : overcast ? 'mendung' : 'siang';
  return { mean, warmth, share, light, indoor, night, sunset, nature, overcast, condition };
}

/** Tiga sampai enam efek yang cocok, beserta alasannya. */
export function suggest(s) {
  const out = new Map(), add = (reason, ...ids) => ids.forEach(id => out.has(id) || out.set(id, reason));
  if (s.share.person > .1) add('Ada orang', 'olivegrad', 'crispday', 'tanwarm', 'editorial');
  if (s.share.sky > .06 && !s.indoor) add('Langit terlihat', 'greensunset', 'bluemistdark');
  if (s.night) add('Foto malam', 'tungsten', 'neonight', 'kujinight');
  if (s.indoor) add('Di dalam ruangan', 'kujiindoor', 'softcinema', 'coffee');
  if (s.sunset) add('Cahaya senja terbaca', 'emerald', 'goldenhour', 'desertepic');
  if (s.overcast) add('Langit mendung', 'bluemist', 'nordic', 'moody');
  if (s.share.leaf > .25) add('Banyak daun', 'emerald', 'forestfairy', 'matcha');
  if (s.share.water > .15) add('Ada air', 'tropical', 'bluemist', 'kujibeach');
  if (s.condition === 'siang' && !s.share.sky) add('Siang cerah', 'crispday');
  if (s.share.person > .06) add('Ada orang', 'olivegrad', 'crispday', 'tanwarm', 'editorial');
  if (s.share.building > .25) add('Suasana kota', 'urban', 'blockbuster', 'analog');
  if (s.share.sky > .3) add('Langit luas', 'pastel', 'summer95');
  add('Cocok untuk semua foto', 'retrofilm', 'analog', 'printfilm', 'kuji98');
  return [...out].slice(0, 12).map(([id, reason]) => ({ id, reason }));
}

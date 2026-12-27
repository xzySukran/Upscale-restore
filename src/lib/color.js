// Pencocokan warna. Rumus `match` sama dengan fungsi pickMatch di shader.frag.
export const PALETTE = [
  ['Merah', '#d92626'], ['Oranye', '#e8741a'], ['Kuning', '#f0c419'], ['Hijau muda', '#8bc926'], ['Hijau', '#2f9e44'], ['Toska', '#12a594'],
  ['Biru langit', '#2ba3e0'], ['Biru', '#2456d6'], ['Ungu', '#7a35d1'], ['Magenta', '#c92aa8'], ['Merah muda', '#ee5f93'], ['Cokelat', '#8a5a2b'],
  ['Putih', '#ffffff'], ['Abu-abu', '#808080'], ['Hitam', '#101010'],
];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const toRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
export const toHex = rgb => '#' + rgb.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
export function describe([r, g, b]) {
  const hi = Math.max(r, g, b), d = hi - Math.min(r, g, b);
  const h = d < 1e-4 ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { hue: h / 6, chroma: d, sat: hi < 1e-4 ? 0 : d / hi, lum: .2126 * r + .7152 * g + .0722 * b };
}

/** Roda warna: rona + kekuatan menjadi pergeseran warna yang tidak mengubah terang-gelap. */
export function gradeColor({ hue, sat }) {
  const c = [0, 8, 4].map(n => { const k = (n + hue / 30) % 12; return .5 - .5 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); });
  const l = .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  return c.map(v => (v - l) * sat / 100 * .35);
}

// Rona menurut mata (derajat): hijau daun sering bernilai kuning-hijau, jadi jarak antarwarna diregangkan.
const EYE = [[0, 0], [20, 35], [48, 85], [57, 116], [130, 150], [160, 165], [185, 205], [215, 240], [250, 275], [285, 310], [330, 340], [360, 360]];
export function eyeHue(h) {
  const d = h * 360, i = EYE.findIndex(([raw], n) => n && d <= raw), [a, x] = EYE[i - 1], [b, y] = EYE[i];
  return (x + (y - x) * (d - a) / (b - a)) / 360;
}

export function match(c, target, range) {
  if (target.chroma < .1) {
    const reach = range * 2;
    return (1 - smooth(.1, .22, c.chroma)) * (1 - smooth(reach * .6, reach, Math.abs(c.lum - target.lum)));
  }
  const dh = Math.abs(((eyeHue(c.hue) - eyeHue(target.hue) + 1.5) % 1) - .5);
  return (1 - smooth(range * .7, range, dh)) * smooth(.12, .3, c.sat) * smooth(.04, .12, c.chroma);
}

const probe = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
/** Bagian gambar (0 sampai 1) yang warnanya cocok. */
export function colorShare(source, hex, range) {
  const size = 96;
  probe.canvas.width = probe.canvas.height = size;
  probe.drawImage(source, 0, 0, size, size);
  const { data } = probe.getImageData(0, 0, size, size), target = describe(toRgb(hex));
  let hits = 0;
  for (let i = 0; i < data.length; i += 4) if (match(describe([data[i] / 255, data[i + 1] / 255, data[i + 2] / 255]), target, range) > .5) hits++;
  return hits / (size * size);
}
/** Warna rata-rata di sekitar titik yang diklik. */
export function sampleColor(source, width, height, x, y) {
  const r = Math.max(2, Math.min(width, height) * .008);
  probe.canvas.width = probe.canvas.height = 1;
  probe.imageSmoothingQuality = 'high';
  probe.drawImage(source, Math.max(0, x * width - r), Math.max(0, y * height - r), r * 2, r * 2, 0, 0, 1, 1);
  return toHex([...probe.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255));
}

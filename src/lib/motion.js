import { round } from './movie.js';

const W = 64, STEP = 1 / 12, MAX_FRAMES = 900;

/** Baca video sekali lewat dan pilih bagian yang paling pantas diperlambat. */
export async function findSlow(item, a, b, onProgress, signal) {
  const { Input, BlobSource, CanvasSink, ALL_FORMATS } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(item.blob), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack(), H = Math.max(24, Math.min(114, Math.round(W * item.height / item.width))), step = Math.max(STEP, (b - a) / MAX_FRAMES);
    const sink = new CanvasSink(track, { width: W, height: H, fit: 'fill', poolSize: 1 }), first = await track.getFirstTimestamp(), times = Array.from({ length: Math.max(1, Math.floor((b - a) / step)) }, (_, i) => first + a + i * step);
    const read = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true }), rows = [];
    let before = null, i = 0;
    for await (const got of sink.canvasesAtTimestamps(times)) {
      signal?.throwIfAborted();
      if (got) {
        read.drawImage(got.canvas, 0, 0);
        const { data } = read.getImageData(0, 0, W, H), gray = new Float32Array(W * H);
        for (let k = 0; k < gray.length; k++) gray[k] = .3 * data[k * 4] + .59 * data[k * 4 + 1] + .11 * data[k * 4 + 2];
        rows.push({ t: a + i * step, ...before ? compare(before, gray, W, H) : { subject: 0, camera: 0, cut: false } });
        before = gray;
      }
      onProgress?.(++i / times.length);
    }
    return choose(rows, step, a, b);
  } finally { input.dispose(); }
}

/** Pisahkan gerak kamera (seluruh gambar bergeser) dari gerak benda (sisanya). */
function compare(p, q, w, h) {
  const diff = (dx, dy, map) => {
    let s = 0, n = 0;
    for (let y = 6; y < h - 6; y += map ? 1 : 2) for (let x = 6; x < w - 6; x += map ? 1 : 2) { const d = Math.abs(q[y * w + x] - p[(y + dy) * w + x + dx]); if (map) map.push(d); s += d; n++; }
    return s / n;
  };
  let best = diff(0, 0) - .4, at = [0, 0];
  for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) { const s = diff(dx, dy); if (s < best) { best = s; at = [dx, dy]; } }
  const left = [], rest = diff(...at, left);
  left.sort((x, y) => y - x);
  const top = left.slice(0, Math.ceil(left.length * .15)).reduce((s, v) => s + v, 0) / Math.ceil(left.length * .15);   // benda bergerak biasanya hanya mengisi sebagian gambar
  return { subject: top, camera: Math.hypot(...at), cut: rest > 34 };
}

function choose(rows, step, a, b) {
  const span = b - a, length = Math.min(2, Math.max(.6, span * .28)), n = Math.max(3, Math.round(length / step)), wanted = Math.min(4, Math.max(1, Math.round(span / 7)));
  if (rows.length < n + 1) return [];
  const options = [];
  for (let i = 1; i + n <= rows.length; i++) {
    const part = rows.slice(i, i + n);
    if (part.some(r => r.cut)) continue;   // jangan melewati pergantian adegan
    const mean = k => part.reduce((s, r) => s + r[k], 0) / n, subject = mean('subject'), camera = mean('camera'), wobble = Math.sqrt(part.reduce((s, r) => s + (r.camera - camera) ** 2, 0) / n);
    options.push({ i, subject, camera, score: Math.min(subject, 70) - camera * 2.5 - wobble * 6 });
  }
  options.sort((x, y) => y.score - x.score);
  const picked = [], floor = Math.max(7, (options[0]?.score ?? 0) * .45);
  for (const o of options) {
    if (picked.length >= wanted || o.score < floor) break;
    if (picked.every(p => Math.abs(p.i - o.i) > n * 1.6)) picked.push(o);
  }
  // Gerak yang sangat cepat diperlambat lebih sedikit, supaya frame antaranya tetap rapi.
  return picked.sort((x, y) => x.i - y.i).map(o => ({
    a: round(rows[o.i].t), b: round(Math.min(b, rows[o.i].t + n * step)), rate: o.subject > 55 ? .5 : o.subject > 28 ? .4 : .3,
    why: o.camera > 1.5 ? 'gerak bersama kamera' : o.subject > 45 ? 'gerak cepat dan jelas' : 'gerak halus dan stabil',
  }));
}

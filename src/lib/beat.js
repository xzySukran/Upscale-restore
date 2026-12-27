const RATE = 22050, SIZE = 1024, HOP = 256;

/** Baca ketukan lagu: kekuatan pukulan tiap saat, tempo, lalu urutan beat yang paling cocok. */
export async function findBeats(buffer) {
  const mono = new OfflineAudioContext(1, Math.max(1, Math.ceil(buffer.duration * RATE)), RATE), node = mono.createBufferSource();
  node.buffer = buffer; node.connect(mono.destination); node.start();
  const x = (await mono.startRendering()).getChannelData(0), n = Math.floor((x.length - SIZE) / HOP);
  if (n < 200) return { bpm: 0, beats: [] };
  const onset = await strengths(x, n), fps = RATE / HOP, period = tempo(onset, fps);
  if (!period) return { bpm: 0, beats: [] };
  return { bpm: Math.round(60 * fps / period), beats: track(onset, period).map(i => Math.round((i * HOP + SIZE / 2) / RATE * 1000) / 1000) };
}

async function strengths(x, n) {
  const cos = new Float32Array(SIZE / 2), sin = new Float32Array(SIZE / 2), window = Float32Array.from({ length: SIZE }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / SIZE));
  for (let i = 0; i < SIZE / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / SIZE); sin[i] = Math.sin(2 * Math.PI * i / SIZE); }
  const order = Uint16Array.from({ length: SIZE }, (_, i) => { let r = 0; for (let b = 0; b < 10; b++) r |= ((i >> b) & 1) << (9 - b); return r; });
  const edges = Array.from({ length: 25 }, (_, i) => Math.round(2 * (SIZE / 4) ** (i / 24))), re = new Float32Array(SIZE), im = new Float32Array(SIZE), out = new Float32Array(n);
  let last = new Float32Array(24);
  for (let f = 0; f < n; f++) {
    for (let i = 0; i < SIZE; i++) { re[order[i]] = x[f * HOP + i] * window[i]; im[i] = 0; }
    for (let half = 1, step = SIZE / 2; half < SIZE; half *= 2, step /= 2) for (let i = 0; i < SIZE; i += half * 2) for (let j = 0; j < half; j++) {
      const c = cos[j * step], s = -sin[j * step], a = i + j, b = a + half, tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c;
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
    }
    const now = new Float32Array(24);
    let rise = 0;
    for (let b = 0; b < 24; b++) {
      let e = 0;
      for (let i = edges[b]; i < Math.max(edges[b] + 1, edges[b + 1]); i++) e += re[i] * re[i] + im[i] * im[i];
      now[b] = Math.log1p(e * 20);
      if (f) rise += Math.max(0, now[b] - last[b]) * (b < 7 ? 1.6 : 1);   // bas dan kick paling menentukan beat
    }
    out[f] = rise; last = now;
    if (f % 4000 === 3999) await new Promise(r => setTimeout(r));
  }
  // Bandingkan dengan sekelilingnya, supaya bagian lagu yang pelan tetap terbaca.
  const reach = 40, sums = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) sums[i + 1] = sums[i] + out[i];
  const flat = out.map((v, i) => { const a = Math.max(0, i - reach), b = Math.min(n, i + reach); return Math.max(0, v - (sums[b] - sums[a]) / (b - a)); });
  const spread = Math.sqrt(flat.reduce((s, v) => s + v * v, 0) / n) || 1;
  return flat.map(v => v / spread);
}

function tempo(o, fps) {
  const lo = Math.floor(fps * 60 / 200), hi = Math.ceil(fps * 60 / 55), score = new Float64Array(hi * 2 + 3);
  for (let lag = lo; lag < score.length; lag++) { let s = 0; for (let i = lag; i < o.length; i++) s += o[i] * o[i - lag]; score[lag] = s / (o.length - lag); }
  let best = 0, at = 0;
  for (let lag = lo; lag <= hi; lag++) {
    const near = Math.max(score[lag * 2 - 1], score[lag * 2], score[lag * 2 + 1]), prefer = Math.exp(-.5 * (Math.log2(lag / (fps * .5)) / .9) ** 2);   // paling wajar sekitar 120 BPM
    const v = (score[lag] + near * .5) * prefer;
    if (v > best) { best = v; at = lag; }
  }
  if (!at || best < .02) return 0;
  // Ketelitian di bawah satu langkah.
  const [a, b, c] = [score[at - 1], score[at], score[at + 1]], bend = a - 2 * b + c;
  return at + (bend ? Math.max(-.5, Math.min(.5, .5 * (a - c) / bend)) : 0);
}

/** Rangkaian beat dengan jumlah pukulan terkuat dan jarak paling teratur. */
function track(o, period) {
  const n = o.length, score = new Float32Array(n), from = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    let best = -Infinity, at = -1;
    for (let j = Math.max(0, Math.round(i - period * 2)); j <= i - period / 2; j++) { const d = Math.log((i - j) / period), v = score[j] - 110 * d * d; if (v > best) { best = v; at = j; } }
    score[i] = o[i] + (at >= 0 && best > 0 ? best : 0);
    if (at >= 0 && best > 0) from[i] = at;
  }
  let i = n - 1;
  for (let j = Math.max(0, Math.round(n - period * 1.5)); j < n; j++) if (score[j] > score[i]) i = j;
  const beats = [];
  for (; i >= 0; i = from[i]) beats.push(i);
  return beats.reverse();
}

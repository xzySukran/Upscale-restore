import { animationById, transitionById } from '../data/transitions.js';
import { still } from '../engine/mix.js';
import { outSize } from '../engine/polaroid.js';

/** Semua hitungan waktu dan gerak video. Dipakai pratinjau dan ekspor, jadi keduanya selalu sama. */
export const newMovie = () => ({ clips: [], ratio: 'asli', fit: 'blur', back: '#000000', music: null, pulse: 0 });
export const newClip = (item, id) => ({ id, itemId: item.id, a: 0, b: item.kind === 'video' ? round(item.duration) : 3, speed: 1, slow: [], volume: 100, in: { id: null, d: .6 }, out: { id: null, d: .6 }, loop: null, trans: { id: null, d: .6 } });
export const RATIOS = { asli: ['Ikut klip pertama'], '9:16': ['9:16, Story, Reels, TikTok', 9 / 16], '4:5': ['4:5, Feed', 4 / 5], '1:1': ['1:1, Kotak', 1], '16:9': ['16:9, Mendatar', 16 / 9] };
export const round = v => Math.round(v * 1000) / 1000;
const MIN_CLIP = .1, RAMP = .3;
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v)), smooth = v => { const t = clamp(v); return t * t * (3 - 2 * t); };

/** Kecepatan di detik s. Masuk dan keluar slow motion dibuat melandai supaya tidak tersentak. */
export function speedAt(clip, s) {
  let k = 1;
  for (const { a, b, rate } of clip.slow) {
    const ramp = Math.min(RAMP, (b - a) / 3);
    k = Math.min(k, 1 + (rate - 1) * smooth((s - a) / ramp) * smooth((b - s) / ramp));
  }
  return clip.speed * k;
}
const maps = new Map();
/** Peta waktu klip: detik di hasil jadi <-> detik di video aslinya. */
export function timeMap(clip) {
  const key = JSON.stringify([clip.a, clip.b, clip.speed, clip.slow]);
  let m = maps.get(key);
  if (!m) {
    const span = Math.max(MIN_CLIP, clip.b - clip.a), n = clip.slow.length ? Math.ceil(span * 120) : 1, step = span / n, out = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) out[i + 1] = out[i] + step / speedAt(clip, clip.a + (i + .5) * step);
    const find = (list, v) => { let lo = 0, hi = n; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (list[mid] <= v) lo = mid; else hi = mid; } return lo; };
    m = {
      length: out[n],
      source(t) { const v = clamp(t, 0, out[n]), i = find(out, v); return clip.a + (i + (v - out[i]) / (out[i + 1] - out[i])) * step; },
      result(s) { const x = clamp((s - clip.a) / step, 0, n), i = Math.min(n - 1, Math.floor(x)); return out[i] + (out[i + 1] - out[i]) * (x - i); },
    };
    if (maps.size > 200) maps.clear();
    maps.set(key, m);
  }
  return m;
}

/** Susun klip di garis waktu. Transisi membuat dua klip saling menumpuk selama durasinya. */
export function layout(movie) {
  const segs = movie.clips.map(clip => ({ clip, map: timeMap(clip), length: timeMap(clip).length, start: 0, over: 0 }));
  segs.forEach((s, i) => {
    const next = segs[i + 1];
    if (next && transitionById.has(s.clip.trans.id)) s.over = Math.min(s.clip.trans.d, s.length / 2, next.length / 2);
    if (next) next.start = s.start + s.length - s.over;
  });
  const last = segs.at(-1);
  return { segs, total: last ? last.start + last.length : 0 };
}
export function movieSize(movie, items, edits, longSide) {
  const first = items.find(i => i.id === movie.clips[0]?.itemId), own = first ? outSize(first, edits[first.id]) : { width: 16, height: 9 };
  const r = RATIOS[movie.ratio]?.[1] ?? own.width / own.height, long = longSide ?? Math.min(1920, Math.max(1280, own.width, own.height)), even = v => Math.max(2, Math.round(v / 2) * 2);
  return r >= 1 ? { width: even(long), height: even(long / r) } : { width: even(long * r), height: even(long) };
}

// ---------- Gerak ----------
const back = x => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2, elastic = x => x <= 0 ? 0 : x >= 1 ? 1 : 2 ** (-9 * x) * Math.sin((x * 8 - .75) * 2.094) + 1;
const bounce = x => { for (const [end, mid, low] of [[.3636, 0, 0], [.7273, .5455, .75], [.9091, .8182, .9375], [2, .9545, .9844]]) if (x < end) return 7.5625 * (x - mid) ** 2 + low; return 1; };
export const EASE = {
  lin: x => x, io: x => x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2, in: x => x ** 3, out: x => 1 - (1 - x) ** 3,
  expo: x => x <= 0 ? 0 : x >= 1 ? 1 : x < .5 ? 2 ** (16 * x - 9) : 1 - 2 ** (7 - 16 * x),
  back, bounce, elastic, backin: x => 1 - back(1 - x), bouncein: x => 1 - bounce(1 - x), elasticin: x => 1 - elastic(1 - x),
};
const TIMES = new Set(['s', 'sx', 'sy', 'alpha', 'light']);
const put = (l, key, v) => { if (TIMES.has(key)) l[key] *= v; else l[key] = (l[key] ?? 0) + v; };
const move = (l, props, k) => { for (const [key, [from, to]] of Object.entries(props ?? {})) put(l, key, from + (to - from) * k); };
const hash = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
const WAVES = {
  sine: x => Math.sin(x * 2 * Math.PI), hit: x => Math.exp(-6 * (x - Math.floor(x))), dip: x => .5 - .5 * Math.cos(x * 2 * Math.PI), hop: x => Math.abs(Math.sin(x * Math.PI)),
  noise: x => { const i = Math.floor(x), f = smooth(x - i); return (hash(i) * (1 - f) + hash(i + 1) * f) * 2 - 1; }, burst: x => x - Math.floor(x) < .2 ? .5 + hash(Math.floor(x * 24)) * .5 : 0,
};

/** Posisi klip pada detik t, termasuk animasi masuk, keluar, dan berulang. */
function pose(clip, t, length) {
  const l = still(), enter = animationById.get(clip.in.id), exit = animationById.get(clip.out.id), loop = animationById.get(clip.loop);
  if (enter) { const d = Math.min(clip.in.d, length), k = t / d; if (k < 1) { move(l, enter.move, EASE[enter.ease](clamp(k))); l.warp = enter.warp; } }
  if (exit) { const d = Math.min(clip.out.d, length), k = 1 - (length - t) / d; if (k > 0) { move(l, exit.move, EASE[exit.ease](clamp(k))); l.warp = exit.warp ?? l.warp; } }
  if (loop) {
    if (loop.base) l.s *= loop.base;
    move(l, loop.span, clamp(t / length));
    for (const [key, v] of Object.entries(loop.hold ?? {})) put(l, key, v);
    for (const [key, amp, hz, phase = 0, shape = 'sine'] of loop.wave ?? []) { const v = amp * WAVES[shape](t * hz + phase); put(l, key, TIMES.has(key) ? 1 + v : v); }
    if (loop.spin) l.r += loop.spin * t;
    l.warp = l.warp || loop.warp;
    l.steady = true;
  }
  return l;
}
/** Kabur gerak dihitung dari kecepatan sebenarnya, seperti rana kamera 180 derajat. */
function streak(l, before, after, k) {
  l.bx = (after.x - before.x) * k; l.by = (after.y - before.y) * k; l.br = (after.r - before.r) * 2 * Math.PI * k;
  l.bz = -clamp((after.s - before.s) / Math.max(l.s, .05) * k, -1.4, 1.4);
}
const radians = l => { l.r *= 2 * Math.PI; return l; };
const SHAPES = { line: 1, circle: 2, clock: 3, blinds: 4, tiles: 5, diamond: 6, noise: 7, luma: 8, doors: 9, poly: 10, star: 11, heart: 12, wavy: 13, spiral: 14, box: 15, cascade: 16, torn: 17, dots: 18 };

/** Gerak klip lama (`side` = a) atau baru (b) di dalam transisi. */
function carry(l, tr, side, p) {
  const e = EASE[tr.ease](p);
  move(l, tr[side], tr.half ? clamp(side === 'a' ? e * 2 : e * 2 - 1) : e);
  return l;
}
/** Semua yang perlu digambar pada detik t. */
export function frameState(movie, plan, t) {
  const { segs, total } = plan, time = clamp(t, 0, Math.max(0, total - 1e-4)), i = Math.max(0, segs.findLastIndex(s => s.start <= time + 1e-6)), now = segs[i], prev = segs[i - 1];
  if (!now) return null;
  const crossing = prev && time < now.start + prev.over, A = crossing ? prev : now, B = crossing ? now : null, tr = crossing ? transitionById.get(prev.clip.trans.id) : null;
  const p = crossing ? clamp((time - now.start) / prev.over) : 0, shutter = 1 / 120;
  const build = (seg, side, dt) => { const l = pose(seg.clip, time + dt - seg.start, seg.length); return tr ? carry(l, tr, side, clamp(p + dt / prev.over)) : l; };
  const full = (seg, side) => {
    const l = build(seg, side, 0);
    if (tr ? tr.blur : seg.clip.in.id || seg.clip.out.id) streak(l, build(seg, side, -shutter), build(seg, side, shutter), tr ? tr.blur : 1);
    return radians(l);
  };
  const a = full(A, 'a'), b = B && full(B, 'b'), color = hexRgb(movie.back);
  const st = { a, b, segA: A, segB: B, timeA: time - A.start, timeB: B ? time - B.start : 0, back: color, seed: Math.floor(time * 24) % 240, mirror: false, warp: a.warp || b?.warp || 0, warpAmt: Math.max(a.warpAmt ?? 0, b?.warpAmt ?? 0) };
  const beat = movie.pulse && movie.music?.beats ? sinceBeat(movie.music, time) : Infinity;
  if (beat < 1) for (const l of [a, b]) if (l) l.s *= 1 + movie.pulse / 100 * .14 * Math.exp(-7 * beat);
  if (tr) {
    const [mask, angle = 0, count = 1, x = 0, y = 0] = tr.mask ?? ['fade'], e = EASE[tr.ease === 'back' || tr.ease === 'bounce' || tr.ease === 'elastic' ? 'io' : tr.ease](p), bell = Math.sin(Math.PI * p);
    st.p = { all: 1, none: 0, mid: smooth((e - .4) / .2), cut: +(e >= .5), quick: clamp(p * 3) }[mask] ?? e;
    st.shape = SHAPES[mask] ?? 0; st.shapeP = [angle, count, x, y]; st.soft = tr.soft ?? 0; st.invert = tr.invert; st.top = tr.top ?? 0; st.mirror = tr.mirror;
    if (tr.warp) { st.warp = tr.warp[0]; st.warpAmt = tr.warp[1] * bell; }
    if (tr.tint) st.tint = [...tr.tint[0], tr.tint[1] * smooth(1 - Math.abs(2 * e - 1))];
    if (tr.sweep) { const [c, a2, wide, power] = tr.sweep; st.sweepColor = c; st.sweep = [a2, -1.3 + 2.6 * p, wide, power * Math.min(1, bell * 1.6)]; }
  }
  return st;
}
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

// ---------- Musik ----------
/** Beat dalam detik hasil jadi. */
export const beatsOf = music => (music?.beats ?? []).map(b => b - music.start).filter(b => b >= 0);
function sinceBeat(music, t) { const at = t + music.start, i = music.beats.findLastIndex(b => b <= at); return i < 0 ? Infinity : at - music.beats[i]; }

/** Geser akhir tiap klip supaya sambungannya jatuh tepat di beat terdekat. Kembalikan jumlah sambungan yang pas. */
export function snapToBeats(movie, items) {
  const beats = beatsOf(movie.music);
  let done = 0;
  for (let i = 0; i < movie.clips.length - 1; i++) {
    const { segs } = layout(movie), s = segs[i], { clip } = s, item = items.find(x => x.id === clip.itemId);
    const joint = s.start + s.length - s.over / 2, longest = item.kind === 'video' ? timeMap({ ...clip, b: item.duration }).length : Infinity;
    const options = beats.map(b => b - joint + s.length).filter(len => len >= Math.max(.3, s.over * 2) && len <= longest + .001);
    if (!options.length) continue;
    const want = options.reduce((best, len) => Math.abs(len - s.length) < Math.abs(best - s.length) ? len : best);
    // Panjang yang diinginkan dicari di peta waktu, jadi slow motion di dalamnya tetap dihitung.
    clip.b = item.kind === 'video' ? Math.min(item.duration, timeMap({ ...clip, b: item.duration }).source(want)) : clip.a + want * clip.speed;
    done++;
  }
  return done;
}
/** Belah satu klip di setiap `every` beat. */
export function cutOnBeats(movie, clip, every, nextId) {
  const seg = layout(movie).segs.find(s => s.clip.id === clip.id), marks = beatsOf(movie.music).filter((_, i) => i % every === 0).map(b => b - seg.start).filter(t => t > .25 && t < seg.length - .25);
  if (!marks.length) return null;
  const cuts = [clip.a, ...marks.map(t => seg.map.source(t)), clip.b], plain = JSON.parse(JSON.stringify(clip));
  return cuts.slice(0, -1).map((a, i) => part(plain, a, cuts[i + 1], nextId(), i === 0, i === cuts.length - 2));
}
/** Potongan klip dari a sampai b. Animasi masuk dan keluar hanya ikut di ujungnya. */
export const part = (clip, a, b, id, first, last) => ({
  ...clip, id, a, b, slow: clip.slow.map(s => ({ ...s, a: Math.max(a, s.a), b: Math.min(b, s.b) })).filter(s => s.b - s.a > .15),
  in: first ? clip.in : { id: null, d: .6 }, out: last ? clip.out : { id: null, d: .6 }, trans: last ? clip.trans : { id: null, d: .6 },
});

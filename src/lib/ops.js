// Potong, putar, balik, dan hapus noda. Disimpan sebagai daftar langkah dan selalu dihitung ulang dari foto asli.
const canvasOf = (w, h) => new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));

export function sizeAfter([w, h], op) {
  if (op.type === 'turn') return [h, w];
  if (op.type === 'crop') return [Math.max(1, Math.round(w * op.w)), Math.max(1, Math.round(h * op.h))];
  return [w, h];
}

/** Ke mana sebuah titik (0..1) berpindah setelah langkah itu. */
export function movePoint([x, y], op, [w, h]) {
  if (op.type === 'flip') return [1 - x, y];
  if (op.type === 'turn') return op.dir > 0 ? [1 - y, x] : [y, 1 - x];
  if (op.type !== 'crop') return [x, y];
  const a = op.angle * Math.PI / 180, dx = (x - .5) * w, dy = (y - .5) * h;
  const rx = (dx * Math.cos(a) - dy * Math.sin(a)) / w + .5, ry = (dx * Math.sin(a) + dy * Math.cos(a)) / h + .5;
  return [(rx - op.x) / op.w, (ry - op.y) / op.h];
}

const steps = {
  flip(src, w, h) { const c = canvasOf(w, h), x = c.getContext('2d'); x.scale(-1, 1); x.drawImage(src, -w, 0); return c; },
  turn(src, w, h, { dir }) { const c = canvasOf(h, w), x = c.getContext('2d'); x.translate(h / 2, w / 2); x.rotate(dir * Math.PI / 2); x.drawImage(src, -w / 2, -h / 2); return c; },
  crop(src, w, h, op) {
    const c = canvasOf(w * op.w, h * op.h), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.translate(w / 2 - op.x * w, h / 2 - op.y * h);
    x.rotate(op.angle * Math.PI / 180);
    x.drawImage(src, -w / 2, -h / 2);
    return c;
  },
  heal(src, w, h, { spots }) {
    const c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(src, 0, 0);
    for (const s of spots) healSpot(x, w, h, s);
    return c;
  },
};

/** Tempel tekstur dari (dx, dy), dengan warna disamakan ke sekeliling noda dan tepi halus. */
function healSpot(ctx, w, h, { x, y, r, dx, dy, clone }) {
  const R = Math.max(2, r * Math.min(w, h)), n = Math.ceil(R * 2.6), half = n / 2;
  const at = (cx, cy) => [Math.round(cx - half), Math.round(cy - half)];
  const [tx, ty] = at(x * w, y * h), [sx, sy] = at((x + dx) * w, (y + dy) * h);
  const to = ctx.getImageData(tx, ty, n, n), from = ctx.getImageData(sx, sy, n, n), a = to.data, b = from.data;
  const shift = [0, 0, 0];
  if (!clone) {
    let count = 0;
    for (let i = 0; i < n * n; i++) {
      const d = Math.hypot(i % n - half, (i / n | 0) - half) / R;
      if (d < 1.02 || d > 1.28 || !a[i * 4 + 3] || !b[i * 4 + 3]) continue;
      for (let k = 0; k < 3; k++) shift[k] += a[i * 4 + k] - b[i * 4 + k];
      count++;
    }
    for (let k = 0; k < 3; k++) shift[k] /= count || 1;
  }
  for (let i = 0; i < n * n; i++) {
    const d = Math.hypot(i % n - half, (i / n | 0) - half) / R;
    if (d >= 1 || !b[i * 4 + 3]) continue;
    const m = d < .7 ? 1 : (1 - d) / .3, s = m * m * (3 - 2 * m);
    for (let k = 0; k < 3; k++) a[i * 4 + k] += (b[i * 4 + k] + shift[k] - a[i * 4 + k]) * s;
  }
  ctx.putImageData(to, tx, ty);
}

/** Cari tempat di sekitar noda yang tepinya paling mirip. bitmap: versi kecil fotonya. */
export function findPatch(ctx, x, y, r) {
  const { width: w, height: h } = ctx.canvas, R = Math.max(3, r * Math.min(w, h)), all = ctx.getImageData(0, 0, w, h).data;
  const ring = Array.from({ length: 28 }, (_, i) => [Math.cos(i * Math.PI / 14) * R * 1.12, Math.sin(i * Math.PI / 14) * R * 1.12]);
  const px = (cx, cy, k) => all[(Math.round(cy) * w + Math.round(cx)) * 4 + k];
  let best = null;
  for (const far of [2.2, 2.8, 3.6, 4.8, 6.5]) for (let i = 0; i < 16; i++) {
    const ox = Math.cos(i * Math.PI / 8) * R * far, oy = Math.sin(i * Math.PI / 8) * R * far, cx = x * w + ox, cy = y * h + oy;
    if (cx < R * 1.3 || cy < R * 1.3 || cx > w - R * 1.3 || cy > h - R * 1.3) continue;
    let error = far * 60;
    for (const [ex, ey] of ring) {
      const ax = x * w + ex, ay = y * h + ey;
      if (ax < 0 || ay < 0 || ax > w - 1 || ay > h - 1) continue;
      for (let k = 0; k < 3; k++) { const d = px(ax, ay, k) - px(cx + ex, cy + ey, k); error += d * d; }
    }
    if (!best || error < best.error) best = { error, dx: ox / w, dy: oy / h };
  }
  return best ?? { dx: r * 2.5, dy: 0 };
}

/** Jalankan langkah-langkah. `start`: { source, width, height }. */
export async function applyOps(start, ops) {
  let { source, width: w, height: h } = start;
  for (const op of ops) { source = steps[op.type](source, w, h, op); [w, h] = [source.width, source.height]; }
  const full = await createImageBitmap(source), k = Math.min(1, 2048 / Math.max(w, h));
  return { source: full, width: w, height: h, preview: k < 1 ? await createImageBitmap(full, { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: 'high' }) : full };
}

/** Persegi terbesar berpusat sama yang masih di dalam foto setelah diputar `angle` derajat. */
export function insideRotated(rect, angle, w, h) {
  const a = -angle * Math.PI / 180, fits = r => [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].every(([x, y]) => {
    const dx = (x - .5) * w, dy = (y - .5) * h, sx = (dx * Math.cos(a) - dy * Math.sin(a)) / w, sy = (dx * Math.sin(a) + dy * Math.cos(a)) / h;
    return Math.abs(sx) <= .5001 && Math.abs(sy) <= .5001;
  });
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
  // Kecilkan sambil ditarik ke tengah foto sampai muat.
  for (let k = 1; k > .05; k -= .01) {
    const pull = (1 - k) * 1.5, mx = cx + (.5 - cx) * Math.min(1, pull), my = cy + (.5 - cy) * Math.min(1, pull), r = { x: mx - rect.w * k / 2, y: my - rect.h * k / 2, w: rect.w * k, h: rect.h * k };
    if (fits(r)) return r;
  }
  return { x: .4, y: .4, w: .2, h: .2 };
}

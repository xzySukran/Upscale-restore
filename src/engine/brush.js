// Tiga kuas berbagi satu kanvas: merah, hijau, biru = kekuatan kuas 1, 2, 3.
const SIZE = 1024, INK = [[255, 0, 0], [0, 255, 0], [0, 0, 255]];

function stamp(ctx, channel, { erase, size, soft }, x, y, short) {
  const r = Math.max(1, size * short / 2), hard = Math.min(.98, 1 - soft / 100), ink = INK[channel];
  const g = ctx.createRadialGradient(x, y, r * hard, x, y, r);
  const rgb = v => `rgb(${v.join(' ')})`;
  g.addColorStop(0, rgb(erase ? ink.map(v => 255 - v) : ink));
  g.addColorStop(1, erase ? '#fff' : '#000');
  ctx.globalCompositeOperation = erase ? 'darken' : 'lighten';
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
}

/** Gambar bagian goresan mulai titik ke-`from`. Titik disimpan 0..1 relatif terhadap foto. */
export function drawStroke(ctx, channel, stroke, from = 0) {
  const { width: w, height: h } = ctx.canvas, short = Math.min(w, h), gap = Math.max(1, stroke.size * short / 8);
  for (let i = from; i < stroke.points.length; i++) {
    const [x, y] = stroke.points[i], [px, py] = stroke.points[Math.max(0, i - 1)];
    const dx = (x - px) * w, dy = (y - py) * h, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / gap));
    for (let k = 1; k <= n; k++) stamp(ctx, channel, stroke, px * w + dx * k / n, py * h + dy * k / n, short);
  }
}

export function paintMasks(masks, width, height) {
  if (!masks.some(m => m.on && (m.invert || m.strokes.length))) return null;
  const k = SIZE / Math.max(width, height), canvas = new OffscreenCanvas(Math.round(width * k), Math.round(height * k));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  masks.slice(0, 3).forEach((m, c) => m.strokes.forEach(s => drawStroke(ctx, c, s)));
  masks.slice(0, 3).forEach((m, c) => {
    if (!m.invert) return;
    ctx.globalCompositeOperation = 'difference';
    ctx.fillStyle = `rgb(${INK[c].join(' ')})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  });
  return canvas;
}

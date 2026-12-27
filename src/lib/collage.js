import { layoutById, seamlessById } from '../data/layouts.js';

export const newCollage = () => ({ mode: 'single', layout: 'g4-1', ratio: '4:5', seam: 'across', seamRatio: '4:5', pages: 3, gap: 12, round: 0, back: '#ffffff', slots: {} });
export const RATIOS = { '4:5': [1080, 1350], '3:4': [1080, 1440], '1:1': [1080, 1080], '9:16': [1080, 1920], '3:2': [1620, 1080], '16:9': [1920, 1080] };
export const SEAM_RATIOS = { '4:5': 'Instagram 4:5', '3:4': 'Instagram 3:4', '1:1': 'Instagram kotak', '9:16': 'TikTok 9:16' };
/** slots: x, y, lebar, tinggi dalam pecahan seluruh kanvas. */
export function planCollage(c) {
  if (c.mode === 'single') { const [width, height] = RATIOS[c.ratio], l = layoutById.get(c.layout); return { width, height, pages: 1, slots: l.slots }; }
  const [w, height] = RATIOS[c.seamRatio], l = seamlessById.get(c.seam);
  return { width: w * c.pages, height, pages: c.pages, film: l.film, slots: l.slots(c.pages).map(s => ({ ...s, x: s.x / c.pages, w: s.w / c.pages })) };
}
/** Kotak slot dalam piksel, sesudah dikurangi celah. Tepi luar kanvas mendapat celah penuh, antarfoto setengah-setengah. */
export function slotBox(s, plan, c, k) {
  const W = plan.width * k, H = plan.height * k, g = s.full || s.turn || s.shape === 'circle' && s.edge ? 0 : c.gap * k, L = s.x * W, T = s.y * H, R = L + s.w * W, B = T + s.h * H, e = 1;
  const l = L < e ? g : g / 2, t = T < e ? g : g / 2, r = R > W - e ? g : g / 2, b = B > H - e ? g : g / 2;
  return { x: L + l, y: T + t, w: Math.max(1, R - L - l - r), h: Math.max(1, B - T - t - b) };
}
function outline(s, b, c, k) {
  const p = new Path2D(), { x, y, w, h } = b;
  if (s.shape === 'circle') { const r = Math.min(w, h) / 2; p.arc(x + w / 2, y + h / 2, r, 0, 7); }
  else if (s.shape) { s.shape.forEach(([px, py], i) => p[i ? 'lineTo' : 'moveTo'](x + px * w, y + py * h)); p.closePath(); }
  else p.roundRect(x, y, w, h, Math.min(w, h) / 2 * c.round / 100);
  return p;
}
/** Bagian foto yang terlihat. put: { x, y, zoom } posisi pilihan pengguna. */
export function cropOf(pic, b, put) {
  const w = Math.min(pic.width, pic.height * b.w / b.h) / ((put?.zoom ?? 100) / 100), h = w * b.h / b.w, mid = (v, half) => Math.min(1 - half, Math.max(half, v));
  return { w, h, x: mid(put?.x ?? .5, w / pic.width / 2) * pic.width - w / 2, y: mid(put?.y ?? .5, h / pic.height / 2) * pic.height - h / 2 };
}
/** filled: [{ picture, put }] per slot; kosong = null. k = skala terhadap ukuran posting (1 = 1080 px). */
export function drawCollage(canvas, plan, c, filled, k, empty = true) {
  const W = Math.round(plan.width * k), H = Math.round(plan.height * k), ctx = canvas.getContext('2d', { alpha: false });
  if (canvas.width !== W || canvas.height !== H) Object.assign(canvas, { width: W, height: H });
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = plan.film ? '#0d0d0c' : c.back;
  ctx.fillRect(0, 0, W, H);
  if (plan.film) { ctx.fillStyle = c.back; const s = H * .055; for (let x = s * .5; x < W; x += s * 1.7) for (const y of [H * .13, H * .87 - s * .8]) { ctx.beginPath(); ctx.roundRect(x, y, s, s * .8, s * .16); ctx.fill(); } }
  plan.slots.forEach((s, i) => {
    const b = slotBox(s, plan, c, k), pic = filled[i]?.picture, unit = Math.min(plan.width / plan.pages, plan.height) * k;
    if (!pic && !empty) return;
    ctx.save();
    if (s.turn) { ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.rotate(s.turn * Math.PI / 180); ctx.translate(-b.x - b.w / 2, -b.y - b.h / 2); }
    const path = outline(s, b, c, k);
    if (s.edge) {   // tepi putih supaya foto yang menumpuk tetap terpisah
      ctx.save(); Object.assign(ctx, { shadowColor: '#0005', shadowBlur: unit * .02, shadowOffsetY: unit * .006, strokeStyle: c.back, fillStyle: c.back, lineWidth: unit * .034, lineJoin: 'round' }); ctx.stroke(path); ctx.restore();
      ctx.strokeStyle = c.back; ctx.lineWidth = unit * .034; ctx.stroke(path);
    }
    ctx.clip(path);
    if (pic) { const q = cropOf(pic, b, filled[i].put); ctx.drawImage(pic, q.x, q.y, q.w, q.h, b.x, b.y, b.w, b.h); }
    else { ctx.fillStyle = '#8b8a8466'; ctx.fillRect(b.x, b.y, b.w, b.h); }
    ctx.restore();
  });
}
/** Potong kanvas panjang menjadi halaman-halaman yang tepat bersambung. */
export const cutPages = (canvas, pages) => Array.from({ length: pages }, (_, i) => {
  const w = canvas.width / pages, out = Object.assign(document.createElement('canvas'), { width: w, height: canvas.height });
  out.getContext('2d', { alpha: false }).drawImage(canvas, -i * w, 0);
  return out;
});

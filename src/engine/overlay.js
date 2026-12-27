import { effectById } from '../data/effects.js';
import { drawLayers } from './layers.js';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const pad = n => String(n).padStart(2, '0');

export const STAMP_FORMATS = {
  'yy-mm-dd': ["'YY MM DD", d => `'${d.yy} ${d.mm} ${d.dd}`],
  'dd-mm-yy': ["DD.MM.'YY", d => `${d.dd}.${d.mm}.'${d.yy}`],
  'mm-dd-yy': ["MM/DD 'YY", d => `${d.mm}/${d.dd} '${d.yy}`],
  'dd-mon-yy': ['DD MON YY', d => `${d.dd} ${MONTHS[d.date.getMonth()]} ${d.yy}`],
  'full-id': ['Tanggal lengkap', d => d.date.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })],
};

export function stampText({ date, format, time }) {
  const now = new Date(), d = date ? new Date(`${date}T00:00`) : now;
  const text = STAMP_FORMATS[format][1]({ date: d, yy: pad(d.getFullYear() % 100), mm: pad(d.getMonth() + 1), dd: pad(d.getDate()) });
  return time ? `${text}  ${pad(now.getHours())}:${pad(now.getMinutes())}` : text;
}

function drawStamp(ctx, w, h, { color, position, glow }, text, scale = .038) {
  const size = Math.round(Math.min(w, h) * scale * 1.25), gap = Math.min(w, h) * .045;
  ctx.save();
  ctx.font = `700 ${size}px "Courier New", monospace`;
  ctx.fillStyle = color;
  ctx.textAlign = position.endsWith('r') ? 'right' : 'left';
  const x = position.endsWith('r') ? w - gap : gap, y = position.startsWith('t') ? gap + size * .7 : h - gap;
  if (glow) { ctx.shadowColor = color; ctx.shadowBlur = size * .6; ctx.fillText(text, x, y); }
  Object.assign(ctx, { shadowColor: 'rgba(0,0,0,.55)', shadowBlur: size * .15 });
  ctx.fillText(text, x, y);
  ctx.restore();
}

const FRAMES = {
  polaroid(ctx, w, h) {
    const p = Math.round(Math.min(w, h) * .06), bottom = p * 2.6;
    ctx.fillStyle = '#faf8f0';
    for (const r of [[0, 0, w, p], [0, h - bottom, w, bottom], [0, 0, p, h], [w - p, 0, p, h]]) ctx.fillRect(...r);
  },
  /** Tepi negatif 35 mm: pita hitam, nomor frame, dan sudut jendela yang membulat. */
  film(ctx, w, h) {
    const s = Math.min(w, h), side = s * .075, thin = s * .014, r = s * .012;
    ctx.fillStyle = '#0b0b0a';
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.roundRect(side, thin, w - side - thin, h - thin * 2, r);
    ctx.fill('evenodd');
    ctx.save();
    ctx.translate(side * .62, h);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#e8892b';
    ctx.font = `600 ${s * .024}px "Archivo Variable", sans-serif`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${s * .003}px`;
    for (const [text, at] of [['\u25B7', .2], ['PHOTO AI 400', .32], ['\u25B7 42A', .7], ['43', .86]]) ctx.fillText(text, h * at, 0);
    ctx.restore();
  },
};

/** Gambar hasil mesin ke kanvas 2D, lalu bingkai dan cap tanggal. Dipakai preview dan ekspor. */
export function compose(ctx, picture, edit, split = 0) {
  const { width: w, height: h } = ctx.canvas, fx = effectById.get(edit.effect);
  ctx.drawImage(picture, 0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(w * split, 0, w, h);
  ctx.clip();
  if (fx.frame) FRAMES[fx.frame](ctx, w, h);
  if (fx.stamp && edit.stamp.on) drawStamp(ctx, w, h, edit.stamp, stampText(edit.stamp));
  drawLayers(ctx, edit.layers);
  if (fx.digicam && edit.digicam.date) drawStamp(ctx, w, h, { color: '#ff3a3a', position: 'br', glow: false }, stampText({ format: 'mm-dd-yy' }), .028);
  ctx.restore();
}

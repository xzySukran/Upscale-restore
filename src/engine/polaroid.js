import { CAPTION_FONTS, polaroidById } from '../data/polaroids.js';

/** Bingkai polaroid. Kertasnya digambar setelah efek selesai, jadi efek dan kuas tidak pernah menyentuhnya. */
export const newPolaroid = () => ({ style: null, x: .5, y: .5, zoom: 100, caption: '', font: 'hand', ink: '', paper: '', date: '', room: 0, back: '#cfcac0', tilt: 0, shadow: true });

const styleOf = p => polaroidById.get(p?.style);
/** Semua ukuran dalam satuan lebar foto. */
function sheet(p) {
  const s = styleOf(p), [w, h, l, t, r, b] = s.size.map(v => v / s.size[0]);
  const cw = w + l + r, ch = h + t + b, a = Math.abs(p.tilt) * Math.PI / 180, room = (Math.max(p.room / 100, p.tilt || s.room ? s.room ?? .04 : 0)) * Math.max(cw, ch);
  return { s, w, h, l, t, r, b, cw, ch, W: cw * Math.cos(a) + ch * Math.sin(a) + room * 2, H: ch * Math.cos(a) + cw * Math.sin(a) + room * 2 };
}
/** Bagian foto (dalam piksel foto) yang terlihat di jendela polaroid. */
function crop(item, p, g) {
  const w = Math.min(item.width, item.height * g.w / g.h) / (p.zoom / 100), h = w * g.h / g.w;
  const mid = (v, half) => Math.min(1 - half, Math.max(half, v));
  return { w, h, x: mid(p.x, w / item.width / 2) * item.width - w / 2, y: mid(p.y, h / item.height / 2) * item.height - h / 2 };
}
/** Ukuran hasil akhir: ukuran foto, atau ukuran lembar polaroidnya dengan ketajaman foto yang sama. */
export function outSize(item, edit) {
  if (!styleOf(edit.polaroid)) return { width: item.width, height: item.height };
  const g = sheet(edit.polaroid), unit = Math.min(item.width, item.height * g.w / g.h);
  return { width: Math.round(g.W * unit), height: Math.round(g.H * unit) };
}
/** Sebesar apa foto harus digambar supaya pas satu banding satu di jendela. */
export function photoSize(item, edit, width, height, limit = 8192) {
  if (!styleOf(edit.polaroid)) return { width, height };
  const g = sheet(edit.polaroid), c = crop(item, edit.polaroid, g), k = Math.min(width / g.W / c.w, limit / Math.max(item.width, item.height));
  return { width: Math.max(1, Math.round(item.width * k)), height: Math.max(1, Math.round(item.height * k)) };
}

const layers = new Map();
/** Huruf tulisan tangan harus selesai dimuat sebelum digambar di kanvas. */
export const loadHand = () => document.fonts.load('400 40px "Caveat Variable"').then(() => layers.clear(), () => {});
/** Kertas dan hiasan digambar sekali, lalu dipakai lagi untuk frame berikutnya. */
function paper(p, g, W, H) {
  const { x, y, zoom, ...look } = p, key = JSON.stringify([look, W, H]);
  let c = layers.get(key);
  if (!c) {
    c = new OffscreenCanvas(W, H);
    drawPaper(c.getContext('2d'), p, g, W / g.W);
    if (layers.size > 5) layers.delete(layers.keys().next().value);
    layers.set(key, c);
  }
  return c;
}

let room;
/** picture(w, h): kembalikan foto yang sudah diberi efek pada ukuran itu. */
export function present(ctx, item, edit, picture) {
  const { width: W, height: H } = ctx.canvas, p = edit.polaroid;
  if (!styleOf(p)) return picture(ctx, W, H);
  const g = sheet(p), c = crop(item, p, g), size = photoSize(item, edit, W, H), k = size.width / item.width, u = W / g.W;
  room ??= new OffscreenCanvas(1, 1);
  if (room.width !== size.width || room.height !== size.height) Object.assign(room, size);
  picture(room.getContext('2d'), size.width, size.height, x => (((x * W - W / 2) / u + g.cw / 2 - g.l) / g.w * c.w + c.x) / item.width);
  ctx.save();
  ctx.fillStyle = p.back;
  ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2, H / 2);
  ctx.rotate(p.tilt * Math.PI / 180);
  ctx.imageSmoothingQuality = 'high';
  const pad = u * .004;   // sedikit melewati tepi jendela supaya tidak ada garis sambungan
  ctx.drawImage(room, c.x * k, c.y * k, c.w * k, c.h * k, (g.l - g.cw / 2) * u - pad, (g.t - g.ch / 2) * u - pad, g.w * u + pad * 2, g.h * u + pad * 2);
  ctx.restore();
  ctx.drawImage(paper(p, g, W, H), 0, 0);
}
/** Geser foto di dalam jendela sejauh (dx, dy) piksel kanvas. */
export function slide(item, p, start, dx, dy, W) {
  const g = sheet(p), c = crop(item, { ...p, ...start }, g), u = W / g.W, a = -p.tilt * Math.PI / 180, k = c.w / (g.w * u);
  const lim = (v, half) => Math.min(1 - half, Math.max(half, v));
  const mx = (dx * Math.cos(a) - dy * Math.sin(a)) * k / item.width, my = (dx * Math.sin(a) + dy * Math.cos(a)) * k / item.height, hw = c.w / item.width / 2, hh = c.h / item.height / 2;
  return { x: lim(lim(start.x, hw) - mx, hw), y: lim(lim(start.y, hh) - my, hh) };
}

// ---------- Kertas ----------
const seeded = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
let fibre;
function grain() {
  if (fibre) return fibre;
  fibre = new OffscreenCanvas(256, 256);
  const x = fibre.getContext('2d'), d = x.createImageData(256, 256), r = seeded(7);
  for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 13; }
  x.putImageData(d, 0, 0);
  return fibre;
}

function drawPaper(ctx, p, g, u) {
  const { s } = g, r = seeded(41), cw = g.cw * u, ch = g.ch * u, X = -cw / 2, Y = -ch / 2, win = [X + g.l * u, Y + g.t * u, g.w * u, g.h * u];
  const color = p.paper || s.paper, dark = lum(color) < .35;
  ctx.translate(ctx.canvas.width / 2, ctx.canvas.height / 2);
  ctx.rotate(p.tilt * Math.PI / 180);
  const body = new Path2D(), hole = new Path2D();
  if (s.deco.includes('scallop')) scallop(body, X, Y, cw, ch, u * .03); else body.roundRect(X, Y, cw, ch, (s.card ?? .012) * u);
  hole.roundRect(...win, (s.round ?? .004) * u);
  body.addPath(hole);
  if (s.deco.includes('sprockets')) for (const y of [.055, 1 - .055]) for (let i = 0; i < 8; i++) body.roundRect(X + cw * (i + .5) / 8 - u * .024, Y + ch * y - u * .034 + (y < .5 ? u * .012 : -u * .012), u * .048, u * .058, u * .01);
  if (s.deco.includes('sprocketsv')) for (const x of [.09, .91]) for (let i = 0; i < 8; i++) body.roundRect(X + cw * x - u * .06, Y + ch * (i + .5) / 8 - u * .04, u * .12, u * .08, u * .018);
  // Bayangan jatuh ke meja, lalu kertasnya dengan lubang jendela.
  if (p.shadow && (p.room || p.tilt || s.room)) { ctx.save(); Object.assign(ctx, { shadowColor: '#0006', shadowBlur: u * .05, shadowOffsetY: u * .018 }); ctx.fillStyle = color; ctx.fill(body, 'evenodd'); ctx.restore(); cut(ctx, hole); }
  ctx.fillStyle = color;
  ctx.fill(body, 'evenodd');
  ctx.save();
  ctx.clip(body, 'evenodd');
  const tex = ctx.createPattern(grain(), 'repeat');
  tex.setTransform(new DOMMatrix().scale(Math.max(1, u / 700)));
  ctx.globalCompositeOperation = dark ? 'screen' : 'multiply';
  ctx.fillStyle = tex; ctx.fillRect(X, Y, cw, ch);
  if (s.aged) {
    const a = ctx.createRadialGradient(0, 0, cw * .3, 0, 0, Math.hypot(cw, ch) / 1.9);
    a.addColorStop(0, '#b0803000'); a.addColorStop(1, `rgba(150,98,34,${.34 * s.aged})`);
    ctx.fillStyle = a; ctx.fillRect(X, Y, cw, ch);
    for (let i = 0; i < 26 * s.aged; i++) { ctx.fillStyle = `rgba(120,78,30,${.06 + r() * .14})`; ctx.beginPath(); ctx.arc(X + r() * cw, Y + r() * ch, u * (.001 + r() * .004), 0, 7); ctx.fill(); }
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const d of s.deco) UNDER[d]?.(ctx, { p, s, g, u, X, Y, cw, ch, win, r });
  ctx.restore();
  // Tepi jendela sedikit tenggelam, seperti lembar instan aslinya.
  ctx.save();
  ctx.clip(hole);
  Object.assign(ctx, { shadowColor: dark ? '#000c' : '#0008', shadowBlur: u * .012, shadowOffsetY: u * .003, lineWidth: u * .01, strokeStyle: color });
  ctx.stroke(outline(win, u * .006));
  ctx.restore();
  for (const d of s.deco) OVER[d]?.(ctx, { p, s, g, u, X, Y, cw, ch, win, r });
  if (p.caption) {
    const bottom = g.b * u, wideSide = g.b < .06, size = Math.min(u * .085, Math.max(u * .035, bottom * .42)) * (p.font === 'hand' ? 1.3 : 1);
    ctx.fillStyle = p.ink || s.ink;
    ctx.font = `${p.font === 'sans' ? 600 : 400} ${size}px ${CAPTION_FONTS[p.font]?.[1] ?? CAPTION_FONTS.hand[1]}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const y = wideSide ? win[1] + win[3] - size : win[1] + win[3] + bottom * (s.deco.includes('player') ? .24 : .5);
    if (wideSide) Object.assign(ctx, { shadowColor: '#000a', shadowBlur: size * .3, fillStyle: p.ink || '#fff' });
    ctx.fillText(p.caption, win[0] + win[2] / 2, y, win[2] * .96);
  }
}
const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255); return .3 * r + .59 * g + .11 * b; };
const outline = ([x, y, w, h], out) => { const q = new Path2D(); q.rect(x - out, y - out, w + out * 2, h + out * 2); return q; };
const cut = (ctx, path) => { ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; ctx.fill(path); ctx.restore(); };
function scallop(q, x, y, w, h, r) {
  const nx = Math.round(w / r / 2), ny = Math.round(h / r / 2), rx = w / nx / 2, ry = h / ny / 2;
  q.moveTo(x, y);
  for (let i = 0; i < nx; i++) q.arc(x + (2 * i + 1) * rx, y, rx * .82, Math.PI, 0, true);
  for (let i = 0; i < ny; i++) q.arc(x + w, y + (2 * i + 1) * ry, ry * .82, -Math.PI / 2, Math.PI / 2, true);
  for (let i = nx - 1; i >= 0; i--) q.arc(x + (2 * i + 1) * rx, y + h, rx * .82, 0, Math.PI, true);
  for (let i = ny - 1; i >= 0; i--) q.arc(x, y + (2 * i + 1) * ry, ry * .82, Math.PI / 2, -Math.PI / 2, true);
  q.closePath();
}
const bar = (ctx, color, ...r) => { ctx.fillStyle = color; ctx.fillRect(...r); };
const BRIGHT = ['#ef5b6b', '#f6a63c', '#f3d13f', '#5fbf7a', '#4aa3dd', '#8c6bd1'];
/** Tanggal pilihan pengguna, atau hari ini. */
const dateText = p => { const d = p.date ? new Date(`${p.date}T00:00`) : new Date(), n = v => String(v).padStart(2, '0'); return `'${n(d.getFullYear() % 100)} ${n(d.getMonth() + 1)} ${n(d.getDate())}`; };

// Di atas kertas, tidak pernah menutupi foto.
const UNDER = {
  stripes(ctx, { u, X, Y, cw, ch, g }) { ['#7a3b1e', '#c65a24', '#e89a35', '#f0c66a'].forEach((c, i) => bar(ctx, c, X, Y + ch - g.b * u * .3 + i * u * .013, cw, u * .013)); },
  rainbow(ctx, { X, Y, cw, ch }) { const a = ctx.createLinearGradient(X, Y, X + cw, Y + ch); BRIGHT.forEach((c, i) => a.addColorStop(i / 5, c)); ctx.globalAlpha = .55; bar(ctx, a, X, Y, cw, ch); ctx.globalAlpha = 1; },
  confetti(ctx, { u, X, Y, cw, ch, r }) { for (let i = 0; i < 130; i++) { ctx.save(); ctx.translate(X + r() * cw, Y + r() * ch); ctx.rotate(r() * 6); bar(ctx, BRIGHT[i % 6], 0, 0, u * .02, u * .009); ctx.restore(); } },
  grid(ctx, { u, X, Y, cw, ch }) { ctx.strokeStyle = '#7f9ec466'; ctx.lineWidth = Math.max(1, u * .0016); ctx.beginPath(); for (let x = X; x < X + cw; x += u * .05) { ctx.moveTo(x, Y); ctx.lineTo(x, Y + ch); } for (let y = Y; y < Y + ch; y += u * .05) { ctx.moveTo(X, y); ctx.lineTo(X + cw, y); } ctx.stroke(); },
  ring(ctx, { u, X, Y, cw, ch }) { ctx.strokeStyle = '#7a4a1c40'; for (const [w, r] of [[.012, .2], [.004, .188]]) { ctx.lineWidth = u * w; ctx.beginPath(); ctx.arc(X + cw * .9, Y + ch * .93, u * r, 0, 7); ctx.stroke(); } },
  scuff(ctx, { u, X, Y, cw, ch, r }) { ctx.strokeStyle = '#ffffff80'; for (let i = 0; i < 16; i++) { ctx.lineWidth = u * .0016; const x = X + r() * cw, y = Y + r() * ch; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - .5) * u * .09, y + (r() - .5) * u * .05); ctx.stroke(); } },
  label(ctx, { p, s, u, win, g }) { ctx.fillStyle = p.ink || s.ink; ctx.font = `800 ${u * .038}px "Archivo Variable", sans-serif`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText('KUJI', win[0] + win[2], win[1] - g.t * u * .45); },
  player(ctx, { p, s, u, win, g }) {
    const y = win[1] + win[3] + g.b * u * .48, ink = p.ink || s.ink, x = win[0], w = win[2], c = x + w / 2, by = y + g.b * u * .27, k = u * .034;
    ctx.globalAlpha = .3; bar(ctx, ink, x, y, w, u * .009); ctx.globalAlpha = 1; bar(ctx, ink, x, y, w * .38, u * .009);
    ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(x + w * .38, y + u * .0045, u * .015, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(c - k * .7, by - k); ctx.lineTo(c + k, by); ctx.lineTo(c - k * .7, by + k);
    for (const d of [-1, 1]) for (const n of [0, 1]) { const q = c + d * u * (.17 + n * .034); ctx.moveTo(q, by - k * .7); ctx.lineTo(q + d * k, by); ctx.lineTo(q, by + k * .7); }
    ctx.fill();
  },
  buttons(ctx, { u, X, Y, cw, ch, g }) {
    const c = X + cw - g.r * u / 2, y = Y + ch * .5, d = g.r * u;
    const dot = (x, y2, r, f) => { ctx.fillStyle = f; ctx.beginPath(); ctx.arc(x, y2, r, 0, 7); ctx.fill(); };
    dot(c, y, d * .36, '#4a4b4e'); dot(c, y, d * .33, '#35363a'); dot(c, y, d * .13, '#55575b');
    for (const [x, q] of [[-.2, -.3], [.2, -.3], [-.2, .3], [.2, .3]]) dot(c + d * x, y + ch * q, d * .085, '#505257');
    dot(X + cw - d * .2, Y + ch * .08, d * .04, '#d8382c');
  },
  edgetext(ctx, { p, s, u, X, Y, cw, ch, g }) {
    ctx.fillStyle = p.ink || s.ink; ctx.font = `600 ${u * .02}px "Archivo Variable", sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const film = s.deco.includes('sprockets'), y = film ? Y + g.t * u * .91 : Y + g.t * u * .5;
    for (const [t, at] of [['PHOTO AI 400', .06], ['▷ 12', .42], ['12A', .8]]) ctx.fillText(t, X + cw * at, y);
  },
  notch(ctx, { u, X, Y, ch, cw }) { ctx.fillStyle = '#d9d6cc'; for (const x of [.3, .34, .38]) { ctx.beginPath(); ctx.arc(X + cw * x, Y + ch - u * .05, u * .01, 0, 7); ctx.fill(); } },
  crease(ctx, { u, X, Y, cw, ch }) { ctx.strokeStyle = '#6b471f55'; ctx.lineWidth = u * .003; ctx.beginPath(); ctx.moveTo(X, Y + ch * .93); ctx.lineTo(X + cw * .12, Y + ch); ctx.moveTo(X + cw * .9, Y); ctx.lineTo(X + cw, Y + ch * .07); ctx.stroke(); },
};
const strip = (ctx, x, y, w, h, a, color, r) => {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  Object.assign(ctx, { fillStyle: color, shadowColor: '#0003', shadowBlur: h * .12, shadowOffsetY: h * .04 });
  ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, -h / 2);
  for (let i = 1; i <= 8; i++) ctx.lineTo(w / 2 - (i % 2) * h * .07, -h / 2 + h * i / 8);
  ctx.lineTo(-w / 2, h / 2);
  for (let i = 7; i >= 0; i--) ctx.lineTo(-w / 2 + (i % 2) * h * .07, -h / 2 + h * i / 8);
  ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#ffffff30'; for (let i = 0; i < 9; i++) ctx.fillRect(-w / 2 + r() * w, -h / 2, w * .012, h);
  ctx.restore();
};
// Benda yang menempel di atas lembar: selotip, paku, cap tanggal.
const OVER = {
  date(ctx, { p, u, win }) {
    const size = u * .046;
    Object.assign(ctx, { font: `700 ${size}px "Courier New", monospace`, textAlign: 'right', textBaseline: 'alphabetic' });
    ctx.save(); Object.assign(ctx, { fillStyle: '#ff8a2a', shadowColor: '#ff5a00', shadowBlur: size * .5 }); ctx.fillText(dateText(p), win[0] + win[2] - u * .04, win[1] + win[3] - u * .045); ctx.restore();
  },
  tape(ctx, { u, Y, r }) { strip(ctx, 0, Y, u * .34, u * .1, -.04, '#e8d9a6d0', r); },
  tape2(ctx, { u, X, Y, cw, r }) { strip(ctx, X + u * .05, Y + u * .05, u * .28, u * .085, -.78, '#a9c9bcd8', r); strip(ctx, X + cw - u * .05, Y + u * .05, u * .28, u * .085, .78, '#e7a99ed8', r); },
  corners(ctx, { u, win: [x, y, w, h] }) { const k = u * .13, o = u * .02; ctx.fillStyle = '#2a2723'; for (const [cx, cy, sx, sy] of [[x - o, y - o, 1, 1], [x + w + o, y - o, -1, 1], [x - o, y + h + o, 1, -1], [x + w + o, y + h + o, -1, -1]]) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + sx * k, cy); ctx.lineTo(cx, cy + sy * k); ctx.fill(); } },
  clip(ctx, { u, Y }) {
    ctx.save(); Object.assign(ctx, { shadowColor: '#0006', shadowBlur: u * .02, shadowOffsetY: u * .008 });
    ctx.fillStyle = '#c79a5e'; ctx.beginPath(); ctx.roundRect(-u * .035, Y - u * .13, u * .07, u * .27, u * .014); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#8f6632'; ctx.lineWidth = u * .004; ctx.beginPath(); ctx.moveTo(0, Y - u * .13); ctx.lineTo(0, Y + u * .14); ctx.stroke();
    ctx.strokeStyle = '#b9bbbd'; ctx.lineWidth = u * .012; ctx.beginPath(); ctx.moveTo(-u * .037, Y); ctx.lineTo(u * .037, Y); ctx.stroke();
  },
  pin(ctx, { u, Y, g }) {
    const y = Y + g.t * u * .5, a = ctx.createRadialGradient(-u * .009, y - u * .01, 0, 0, y, u * .032);
    a.addColorStop(0, '#ff9b8d'); a.addColorStop(.5, '#d8382c'); a.addColorStop(1, '#8d1a12');
    ctx.save(); Object.assign(ctx, { fillStyle: a, shadowColor: '#0008', shadowBlur: u * .02, shadowOffsetX: u * .012, shadowOffsetY: u * .016 }); ctx.beginPath(); ctx.arc(0, y, u * .03, 0, 7); ctx.fill(); ctx.restore();
  },
  pencil(ctx, { u, win: [x, y, w, h] }) { ctx.strokeStyle = '#e0402f'; ctx.lineWidth = u * .013; ctx.lineCap = 'round'; ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w * .54, h * .53, -.05, -.4, 6.1); ctx.stroke(); },
};

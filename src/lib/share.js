import { place } from '../engine/stage.js';
import { socialSize } from '../data/social.js';
import { encodeCanvas } from './exportImage.js';

/** Pas-kan gambar ke ukuran aplikasi. Dikecilkan bertahap dan dipertajam sedikit, supaya tidak ada yang perlu dikecilkan lagi saat diupload. */
export function fitPicture(picture, target, fit, back) {
  const own = { width: picture.width, height: picture.height }, { width, height } = socialSize(target, own), k = fit === 'cover' ? Math.max(width / own.width, height / own.height) : Math.min(width / own.width, height / own.height);
  let from = picture, w = own.width, h = own.height;
  while (w * .5 > own.width * k && Math.min(w, h) > 64) {
    const half = new OffscreenCanvas(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2))), c = half.getContext('2d');
    c.imageSmoothingQuality = 'high'; c.drawImage(from, 0, 0, half.width, half.height);
    from = half; w = half.width; h = half.height;
  }
  const canvas = Object.assign(document.createElement('canvas'), { width, height }), ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  place(ctx, from, w, h, fit, back);
  if (k < .95) sharpen(ctx, .22);
  return canvas;
}
/** Unsharp mask 3x3. Mengembalikan ketajaman yang hilang karena dikecilkan. */
function sharpen(ctx, power) {
  const { width: w, height: h } = ctx.canvas, image = ctx.getImageData(0, 0, w, h), d = image.data, s = new Uint8ClampedArray(d), row = w * 4;
  for (let y = 1; y < h - 1; y++) for (let x = 4; x < row - 4; x += 4) {
    const i = y * row + x;
    for (let k = i; k < i + 3; k++) d[k] = s[k] + (s[k] * 4 - s[k - 4] - s[k + 4] - s[k - row] - s[k + row]) * power / 2;
  }
  ctx.putImageData(image, 0, 0);
}
/** Kualitas tinggi tetap dipakai karena aplikasi akan mengompres sekali lagi. */
export const socialImage = (picture, target, fit, back) => encodeCanvas(fitPicture(picture, target, fit, back), 'jpg', .95);

// ---------- ZIP tanpa kompresi, untuk beberapa foto sekaligus ----------
const table = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export async function zip(files) {
  const parts = [], index = [], text = new TextEncoder();
  let at = 0;
  for (const file of files) {
    const data = new Uint8Array(await file.arrayBuffer()), name = text.encode(file.name);
    let crc = -1;
    for (const b of data) crc = table[(crc ^ b) & 255] ^ (crc >>> 8);
    crc = (crc ^ -1) >>> 0;
    const shared = [20, 0x800, 0, 0, 0x21], head = new DataView(new ArrayBuffer(30)), entry = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x04034b50, true); entry.setUint32(0, 0x02014b50, true); entry.setUint16(4, 20, true);
    for (const [v, o] of [[head, 4], [entry, 6]]) {
      shared.forEach((n, i) => v.setUint16(o + i * 2, n, true));
      v.setUint32(o + 10, crc, true); v.setUint32(o + 14, data.length, true); v.setUint32(o + 18, data.length, true); v.setUint16(o + 22, name.length, true);
    }
    entry.setUint32(42, at, true);
    parts.push(head, name, data); index.push(entry, name);
    at += 30 + name.length + data.length;
  }
  const size = index.reduce((s, p) => s + p.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  return new Blob([...parts, ...index, end], { type: 'application/zip' });
}

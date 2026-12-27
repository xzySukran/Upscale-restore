import { Engine, uniformsFor } from '../engine/engine.js';
import { compose } from '../engine/overlay.js';
import { outSize, photoSize, present } from '../engine/polaroid.js';
import { prepare } from '../engine/prepare.js';
import { isIPhone } from './proxy.js';

// JPG paling depan karena bisa dibuka semua HP, komputer, dan aplikasi.
export const IMAGE_FORMATS = {
  jpg: { label: 'JPG, untuk semua perangkat', type: 'image/jpeg' },
  webp: { label: 'WebP, lebih kecil (perangkat baru)', type: 'image/webp' },
  png: { label: 'PNG, tanpa kompresi hilang', type: 'image/png' },
};
const SAME_TO_THE_EYE = 41;   // dB PSNR terhadap gambar tanpa kompresi
const UNCOMPRESSED = .98;

/** iPhone hanya sanggup kanvas 16,7 megapiksel. Lebih dari itu hasilnya kosong. */
export const MAX_AREA = isIPhone ? 4096 * 4096 : Infinity;
/** Satu mesin dipakai bergantian. Membuat mesin baru tiap kali membuat iPhone kehabisan kartu grafis. */
let shared = null, idle = 0;
function borrow() {
  clearTimeout(idle);
  if (!shared || shared.lost) shared = new Engine();
  return shared;
}
function giveBack() {
  if (shared.lost) { shared = null; return; }
  shared.rest();
  idle = setTimeout(() => { shared?.dispose(); shared = null; }, 20_000);
}

/** Render dengan mesin yang sama seperti preview. longSide boleh lebih besar dari fotonya; kosong = ukuran asli. */
export function renderImage(item, edit, longSide, again = true) {
  const engine = borrow();
  try {
    const full = outSize(item, edit), k = Math.min(longSide ?? Infinity, engine.maxSize, longSide ? Infinity : Math.max(full.width, full.height), Math.max(full.width, full.height) * Math.sqrt(MAX_AREA / (full.width * full.height))) / Math.max(full.width, full.height);
    const width = Math.round(full.width * k), height = Math.round(full.height * k), photo = photoSize(item, edit, width, height, engine.maxSize);
    const enough = Math.max(item.preview.width, item.preview.height) >= Math.max(photo.width, photo.height);
    engine.setSource(enough ? item.preview : item.source, item.width, item.height);
    prepare(engine, item, edit);
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    present(canvas.getContext('2d'), item, edit, (ctx, w, h) => compose(ctx, engine.render(uniformsFor(edit, item.scene), { width: w, height: h }), edit));
    if (!engine.lost) return canvas;
  } finally { giveBack(); }
  if (!again) throw new Error('Memori kartu grafis habis. Tutup beberapa file atau aplikasi lain, lalu coba lagi.');
  return renderImage(item, edit, longSide, false);
}

const encode = (canvas, type, quality) => new Promise((resolve, reject) =>
  canvas.toBlob(blob => blob?.type === type ? resolve(blob) : reject(new Error('Browser ini tidak bisa menyimpan pilihan itu. Coba format JPG atau ukuran HD.')), type, quality));

/** Contoh: potongan-potongan kecil dari seluruh foto, supaya pengujian kualitas cepat. */
function samplePatches(canvas, tile = 160, grid = 4) {
  const out = new OffscreenCanvas(tile * grid, tile * grid), ctx = out.getContext('2d', { willReadFrequently: true });
  for (let y = 0; y < grid; y++) for (let x = 0; x < grid; x++)
    ctx.drawImage(canvas, (canvas.width - tile) * x / (grid - 1), (canvas.height - tile) * y / (grid - 1), tile, tile, x * tile, y * tile, tile, tile);
  return ctx;
}

/** Cari kompresi terkuat yang hasilnya masih tampak sama dengan aslinya. */
async function leanQuality(canvas, type) {
  if (Math.min(canvas.width, canvas.height) < 160) return .95;
  const ctx = samplePatches(canvas), { width, height } = ctx.canvas, original = ctx.getImageData(0, 0, width, height).data;
  for (const quality of [.78, .82, .86, .9, .93, .95]) {
    const bitmap = await createImageBitmap(await ctx.canvas.convertToBlob({ type, quality }));
    const check = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
    check.drawImage(bitmap, 0, 0);
    bitmap.close();
    const got = check.getImageData(0, 0, width, height).data;
    let error = 0;
    for (let i = 0; i < got.length; i += 4) {   // kecerahan, bagian yang paling peka bagi mata
      const d = .299 * (got[i] - original[i]) + .587 * (got[i + 1] - original[i + 1]) + .114 * (got[i + 2] - original[i + 2]);
      error += d * d;
    }
    if (10 * Math.log10(65025 / (error / (width * height) + 1e-9)) >= SAME_TO_THE_EYE) return quality;
  }
  return .95;
}

/** compress: true = sekecil mungkin tanpa beda yang terlihat, false = hampir tanpa kompresi, angka = kualitas tertentu. */
export async function encodeCanvas(canvas, format, compress = true) {
  const { type } = IMAGE_FORMATS[format];
  if (format === 'webp' && Math.max(canvas.width, canvas.height) > 16383) throw new Error('Foto ini terlalu besar untuk WebP. Pilih JPG.');
  return encode(canvas, type, format === 'png' ? undefined : typeof compress === 'number' ? compress : compress ? await leanQuality(canvas, type) : UNCOMPRESSED);
}

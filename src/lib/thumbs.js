export const THUMBS = 16, THUMB_H = 56;
const strips = new Map();
/** Deretan gambar kecil dari seluruh video, dibuat sekali per file. */
export function stripOf(item) {
  if (!strips.has(item.id)) strips.set(item.id, make(item).catch(() => null));
  return strips.get(item.id);
}
async function make(item) {
  const w = Math.max(16, Math.round(THUMB_H * item.width / item.height)), video = item.kind === 'video', out = new OffscreenCanvas(w * (video ? THUMBS : 1), THUMB_H), ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  if (!video) { ctx.drawImage(item.preview, 0, 0, w, THUMB_H); return out; }
  const { Input, BlobSource, CanvasSink, ALL_FORMATS } = await import('mediabunny'), input = new Input({ source: new BlobSource(item.blob), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack(), zero = await track.getFirstTimestamp(), times = Array.from({ length: THUMBS }, (_, i) => zero + item.duration * (i + .5) / THUMBS);
    let i = 0;
    for await (const got of new CanvasSink(track, { width: w, height: THUMB_H, fit: 'fill', poolSize: 1 }).canvasesAtTimestamps(times)) { if (got) ctx.drawImage(got.canvas, i * w, 0); i++; }
    return out;
  } finally { input.dispose(); }
}
/** Gambar bagian a..b dari deretan itu memenuhi kanvas. */
export async function drawStrip(canvas, item, a = 0, b = item.duration) {
  const strip = await stripOf(item), ctx = canvas.getContext('2d'), { width: W, height: H } = canvas;
  if (!strip) return;
  const video = item.kind === 'video', w = strip.width / (video ? THUMBS : 1), tw = Math.min(W, H * w / THUMB_H);
  for (let x = 0; x < W; x += tw) {
    const s = video ? a + (b - a) * Math.min(1, (x + tw / 2) / W) : 0, i = video ? Math.min(THUMBS - 1, Math.max(0, Math.floor(s / item.duration * THUMBS))) : 0;
    ctx.drawImage(strip, i * w, 0, w, THUMB_H, x, 0, tw, H);
  }
}

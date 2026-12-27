import { Engine, uniformsFor } from './engine.js';
import { compose } from './overlay.js';
import { outSize, photoSize, present } from './polaroid.js';
import { shrinker } from '../lib/pace.js';
import { prepare } from './prepare.js';

const tiny = new OffscreenCanvas(1, 1), mid = new OffscreenCanvas(1, 1);
/** Taruh gambar di bidang lain. fit: blur (latar kabur dari gambar yang sama), cover (penuh, dipotong), contain (latar warna). */
export function place(ctx, picture, w, h, fit, back) {
  const { width: W, height: H } = ctx.canvas, cover = Math.max(W / w, H / h), contain = Math.min(W / w, H / h), k = fit === 'cover' || cover / contain < 1.012 ? cover : contain, dw = w * k, dh = h * k;
  ctx.imageSmoothingQuality = 'high';
  if (fit !== 'cover' && (W - dw > 1 || H - dh > 1)) {
    ctx.fillStyle = back; ctx.fillRect(0, 0, W, H);
    if (fit === 'blur') {   // mengecilkan lalu membesarkan bertahap = kabur yang halus dan murah
      const tw = 24, th = Math.max(2, Math.round(24 * H / W)), c = Math.max(tw / w, th / h) * 1.15;
      Object.assign(tiny, { width: tw, height: th }); Object.assign(mid, { width: tw * 6, height: th * 6 });
      const t = tiny.getContext('2d'), m = mid.getContext('2d');
      t.imageSmoothingQuality = m.imageSmoothingQuality = 'high';
      t.drawImage(picture, (tw - w * c) / 2, (th - h * c) / 2, w * c, h * c); m.drawImage(tiny, 0, 0, tw * 6, th * 6);
      ctx.drawImage(mid, 0, 0, W, H); ctx.fillStyle = '#0005'; ctx.fillRect(0, 0, W, H);
    }
  }
  ctx.drawImage(picture, (W - dw) / 2, (H - dh) / 2, dw, dh);
}

/** Menggambar klip lengkap dengan efek, layer, dan polaroidnya ke kanvas berukuran video. */
export class Stage {
  #engine = new Engine(); #slots = [0, 1].map(() => ({ out: new OffscreenCanvas(1, 1), box: new OffscreenCanvas(1, 1) })); #ready = null; #shrink = shrinker();
  /** slot 0 = klip lama, 1 = klip baru. frame: gambar sumber saat itu. */
  draw(slot, item, edit, frame, { width: W, height: H, fit, back, seed = 0 }) {
    const s = this.#slots[slot], video = item.kind === 'video', key = `${W}x${H}${fit}${back}`;
    if (!video && s.edit === edit && s.item === item && s.key === key) return s.out;
    Object.assign(s, { edit, item, key });
    if (s.out.width !== W || s.out.height !== H) Object.assign(s.out, { width: W, height: H });
    const full = outSize(item, edit), big = Math.max(W / full.width, H / full.height), small = Math.min(W / full.width, H / full.height), k = Math.min(fit === 'cover' || big / small < 1.012 ? big : small, this.#engine.maxSize / Math.max(full.width, full.height));
    const w = Math.max(1, Math.round(full.width * k)), h = Math.max(1, Math.round(full.height * k));
    if (s.box.width !== w || s.box.height !== h) Object.assign(s.box, { width: w, height: h });
    const need = photoSize(item, edit, w, h);
    this.#engine.setSource(video ? frame instanceof HTMLVideoElement ? this.#shrink(frame, Math.max(need.width, need.height)) : frame : Math.max(item.preview.width, item.preview.height) >= Math.max(need.width, need.height) ? item.preview : item.source, item.width, item.height);
    if (this.#ready !== edit) { prepare(this.#engine, item, edit); this.#ready = edit; }
    const uniforms = uniformsFor(video ? { ...edit, object: -1, masks: [] } : edit, item.scene);
    present(s.box.getContext('2d'), item, edit, (ctx, pw, ph) => compose(ctx, this.#engine.render(uniforms, { width: pw, height: ph, seed }), edit));
    place(s.out.getContext('2d', { alpha: false }), s.box, w, h, fit, back);
    return s.out;
  }
  get canvases() { return this.#engine.canvases; }
  get lost() { return this.#engine.lost; }
  dispose() { this.#engine.dispose(); }
}

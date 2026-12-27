// Pratinjau yang tersendat lebih mengganggu daripada pratinjau yang sedikit kurang tajam.
// Selama diputar, ketajamannya turun bertahap sampai perangkat sanggup. Saat dijeda, gambar kembali penuh.
const STEPS = [1, .75, .55, .4, .3];
export const isPhone = matchMedia('(pointer: coarse)').matches;

export class Pace {
  #at = isPhone ? 2 : 0; #seen = 0; #late = 0;
  get scale() { return STEPS[this.#at]; }
  /** Laporkan satu frame. Mengembalikan true bila ketajamannya baru saja diturunkan. */
  frame(late) {
    this.#seen++; this.#late += +late;
    if (this.#seen < 12) return false;
    const share = this.#late / this.#seen;
    this.#seen = this.#late = 0;
    if (share < .34 || this.#at === STEPS.length - 1) return false;
    this.#at = Math.min(STEPS.length - 1, this.#at + (share > .8 ? 2 : 1));
    return true;
  }
  rest() { this.#seen = this.#late = 0; }
}

/** Kecilkan frame video sebelum masuk mesin efek. Video 4K dari HP tidak perlu diolah penuh untuk layar kecil. */
export function shrinker() {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { alpha: false });
  return (video, longSide) => {
    const w = video.videoWidth, h = video.videoHeight, k = longSide / Math.max(w, h);
    if (!w || k > .85) return video;
    const width = Math.max(2, Math.round(w * k)), height = Math.max(2, Math.round(h * k));
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    ctx.drawImage(video, 0, 0, width, height);
    return canvas;
  };
}

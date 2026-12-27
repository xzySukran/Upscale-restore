/** Layar penuh untuk satu bagian halaman. iPhone tidak mengizinkannya untuk selain video, jadi di sana bagian itu menutupi seluruh halaman. */
export class Full {
  on = $state(false);
  #changed = () => { if (!document.fullscreenElement) this.on = false; };
  #key = e => { if (e.key === 'Escape' && !document.fullscreenElement) this.close(); };
  open(element) {
    this.on = true;
    document.addEventListener('fullscreenchange', this.#changed);
    document.addEventListener('keydown', this.#key);
    element.tabIndex = -1;
    element.focus({ preventScroll: true });   // supaya Spasi memutar video, bukan menekan lagi tombol layar penuh
    element.requestFullscreen?.({ navigationUI: 'hide' }).then(() => { if (!this.on) document.exitFullscreen(); }).catch(() => {});   // ditolak: tetap menutupi halaman
  }
  close() {
    this.on = false;
    document.removeEventListener('fullscreenchange', this.#changed);
    document.removeEventListener('keydown', this.#key);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  toggle(element) { if (this.on) this.close(); else this.open(element); }
}
/** F = layar penuh, kecuali saat sedang mengetik. */
export const isFullKey = e => e.key.toLowerCase() === 'f' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest('input:not([type=range]):not([type=checkbox]), textarea, select');

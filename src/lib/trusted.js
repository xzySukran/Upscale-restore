// Trusted Types: hanya skrip dari alamat web ini sendiri yang boleh dijalankan sebagai worker.
const policy = globalThis.trustedTypes?.createPolicy('photo-ai', {
  createScriptURL(url) {
    const full = new URL(url, location.href);
    if (full.origin !== location.origin) throw new TypeError('Skrip dari luar ditolak');
    return full.href;
  },
});
export const ownScript = url => policy ? policy.createScriptURL(url) : url;

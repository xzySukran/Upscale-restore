import { isIPhone } from './proxy.js';

const MB = 1024 * 1024;
export const LIMITS = { image: 50 * MB, video: 500 * MB, pixels: 80e6 };

const text = (b, from, to) => String.fromCharCode(...b.subarray(from, to));
/** Kenali jenis dari isi file. Nama dan tipe yang dikirim browser bisa dipalsukan. */
export function sniff(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (text(b, 0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (text(b, 0, 4) === 'RIFF' && text(b, 8, 12) === 'WEBP') return 'image/webp';
  if (/^(moov|mdat|wide|free|skip|pnot)$/.test(text(b, 4, 8))) return 'video/mp4';   // MOV lama tanpa penanda jenis
  if (text(b, 4, 8) === 'ftyp') {
    const brand = text(b, 8, 12);
    if (/^avi[fs]/.test(brand)) return 'image/avif';
    if (/^(hei|hev|mif1|msf1)/.test(brand)) return 'image/heic';
    return 'video/mp4';
  }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'video/webm';
  return null;
}

/** Elemen video yang boleh diputar di dalam halaman, juga di iPhone. */
export function newVideo(url, more) {
  const video = document.createElement('video');
  for (const name of ['muted', 'playsinline', 'webkit-playsinline']) video.setAttribute(name, '');
  return Object.assign(video, { muted: true, playsInline: true, preload: 'auto', ...more, src: url });
}
const within = (ms, start) => new Promise((resolve, reject) => { const timer = setTimeout(() => resolve(false), ms); start(v => { clearTimeout(timer); resolve(v ?? true); }, err => { clearTimeout(timer); reject(err); }); });

/**
 * iPhone hanya membaca ukuran video, lalu berhenti sampai video itu diputar atau digeser: `loadeddata` tidak pernah datang sendiri.
 * Jadi cukup tunggu ukurannya, lalu pancing gambar pertamanya.
 */
async function loadVideo(url) {
  const video = newVideo(url, { loop: true });
  const known = await within(30_000, (done, fail) => {
    video.onloadedmetadata = () => done();
    video.onerror = () => fail(new Error('Video ini tidak bisa diputar oleh browser Anda. Di iPhone, pilih Pengaturan > Kamera > Format > Paling Kompatibel, lalu rekam ulang.'));
    video.load();
  });
  if (!known) throw new Error('Video ini terlalu lama dibuka. Coba lagi, atau pakai video yang lebih pendek.');
  if (video.readyState < 2) await within(5_000, done => {
    for (const name of ['loadeddata', 'canplay', 'seeked', 'timeupdate']) video.addEventListener(name, () => { if (video.readyState >= 2) done(); });
    video.play().then(() => video.pause(), () => { video.currentTime = .001; });   // mode hemat daya menolak play(), menggeser tetap boleh
  });
  video.pause();
  video.onloadedmetadata = null;
  return video;
}

/** Rekaman layar dan WebM sering tidak mencatat durasinya. Geser ke ujung supaya browser menghitungnya. */
async function lengthOf(video) {
  if (Number.isFinite(video.duration)) return video.duration;
  await within(5_000, done => { video.ondurationchange = () => { if (Number.isFinite(video.duration)) done(); }; video.currentTime = 1e7; });
  video.ondurationchange = null; video.currentTime = 0;
  if (!Number.isFinite(video.duration)) throw new Error('Durasi video ini tidak bisa dibaca.');
  return video.duration;
}

/** Rekaman HP sering punya suara sedikit lebih panjang dari gambarnya. Yang dipakai panjang gambarnya, supaya video tidak berakhir dengan gambar diam. */
async function pictureLength(blob, whole) {
  const { Input, BlobSource, ALL_FORMATS } = await import('mediabunny'), input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack(), seconds = await track.computeDuration() - Math.max(0, await track.getFirstTimestamp());
    return seconds > .2 && seconds < whole ? seconds : whole;
  } catch { return whole; } finally { input.dispose(); }
}

/** iPhone: foto di atas 16 megapiksel dikecilkan saat dibuka. Kanvasnya tidak sanggup lebih besar, dan memori penuh memutus kartu grafis. */
async function phoneSize(blob) {
  const url = URL.createObjectURL(blob), img = new Image();
  try { img.src = url; await img.decode(); const w = img.naturalWidth, h = img.naturalHeight, k = Math.sqrt(4096 * 4096 / (w * h)); return k < 1 ? { resizeWidth: Math.floor(w * k), resizeHeight: Math.floor(h * k), resizeQuality: 'high' } : {}; }
  catch { return {}; } finally { URL.revokeObjectURL(url); }
}

export async function openMedia(file) {
  const type = sniff(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (!type) throw new Error('Jenis file tidak didukung. Gunakan JPG, PNG, WebP, AVIF, MP4, MOV, atau WebM.');
  if (type === 'image/heic') throw new Error('Foto HEIC belum didukung Chrome. Simpan sebagai JPG dulu.');
  const kind = type.split('/')[0];
  if (file.size > LIMITS[kind]) throw new Error(`Ukuran ${kind === 'image' ? 'foto' : 'video'} maksimal ${LIMITS[kind] / MB} MB.`);
  const blob = new Blob([file], { type });   // tipe hasil pemeriksaan, bukan dari pengirim

  if (kind === 'video') {
    const url = URL.createObjectURL(blob);
    try {
      const source = await loadVideo(url);
      if (!source.videoWidth) throw new Error('File ini tidak berisi gambar video.');
      return { kind, blob, url, source, preview: source, width: source.videoWidth, height: source.videoHeight, duration: await pictureLength(blob, await lengthOf(source)) };
    } catch (err) { URL.revokeObjectURL(url); throw err; }
  }
  const source = await createImageBitmap(blob, isIPhone ? await phoneSize(blob) : {}).catch(() => { throw new Error('Foto ini rusak atau tidak bisa dibaca.'); });
  const { width, height } = source;
  if (width * height > LIMITS.pixels) { source.close(); throw new Error('Resolusi foto maksimal 80 megapiksel.'); }
  const k = Math.min(1, 2048 / Math.max(width, height));
  const preview = k < 1 ? await createImageBitmap(source, { resizeWidth: Math.round(width * k), resizeHeight: Math.round(height * k), resizeQuality: 'high' }) : source;
  return { kind, blob, url: null, source, preview, width, height };
}

/** Ganti sumber pratinjau dengan salinan yang lebih ringan. `blob` tetap file asli, dan itulah yang dipakai export, slow motion, dan suara. */
export async function useCopy(media, copy) {
  const url = URL.createObjectURL(copy);
  try {
    const source = await loadVideo(url);
    if (!source.videoWidth || Math.abs(source.duration - media.source.duration) > 1.5) throw new Error('Salinan tidak cocok');
    closeMedia(media);
    return { ...media, url, source, preview: source, copy };
  } catch (err) { console.warn(err); URL.revokeObjectURL(url); return media; }
}

export function closeMedia({ kind, url, source, preview }) {
  if (kind === 'video') { source.pause(); source.removeAttribute('src'); source.load(); URL.revokeObjectURL(url); }
  else { source.close(); preview.close(); }
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Menu bagikan bawaan perangkat: Instagram, TikTok, WhatsApp, atau simpan ke galeri. */
export const canShare = (...files) => !!navigator.canShare?.({ files });
export const share = (...files) => navigator.share({ files }).catch(err => { if (err.name !== 'AbortError') throw err; });

export const readableSize = n => n < MB ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / MB).toFixed(1)} MB`;

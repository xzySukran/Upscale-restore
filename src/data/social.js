const MB = 1024 * 1024;
/**
 * Ukuran yang dipakai aplikasinya sendiri. File yang sudah pas tidak dikecilkan lagi oleh aplikasi, jadi yang tersisa hanya kompresi ringan.
 * mbps = data per detik untuk 1080p; max = batas ukuran file; seconds = batas durasi.
 */
export const SOCIAL = [
  { id: 'ig-feed', app: 'Instagram', name: 'Feed 4:5', width: 1080, height: 1350, mbps: 12 },
  { id: 'ig-feed34', app: 'Instagram', name: 'Feed 3:4', width: 1080, height: 1440, mbps: 12 },
  { id: 'ig-square', app: 'Instagram', name: 'Feed kotak', width: 1080, height: 1080, mbps: 10 },
  { id: 'ig-story', app: 'Instagram', name: 'Story dan Reels', width: 1080, height: 1920, mbps: 12, safe: true },
  { id: 'tiktok', app: 'TikTok', name: 'Feed dan Story', width: 1080, height: 1920, mbps: 12, safe: true },
  { id: 'wa-status', app: 'WhatsApp', name: 'Status', width: 1080, height: 1920, video: [720, 1280], mbps: 5, max: 15.5 * MB, seconds: 90, safe: true },
  { id: 'wa-chat', app: 'WhatsApp', name: 'Chat HD', long: 2560, videoLong: 1280, mbps: 5, max: 60 * MB },
];
export const socialById = new Map(SOCIAL.map(s => [s.id, s]));
export const TIPS = {
  Instagram: 'Di Instagram, buka Pengaturan > Kualitas media, lalu nyalakan "Unggah dengan kualitas tertinggi".',
  TikTok: 'Di TikTok, sebelum memposting buka Opsi lainnya dan nyalakan "Unggah HD".',
  WhatsApp: 'Di WhatsApp, ketuk tombol HD sebelum mengirim. Untuk kualitas utuh tanpa kompresi, kirim sebagai Dokumen.',
};
const even = v => Math.max(2, Math.round(v / 2) * 2);
/** Ukuran akhir. WhatsApp Chat mengikuti bentuk gambarnya. */
export function socialSize(target, own, video = false) {
  if (target.width) { const [width, height] = video && target.video || [target.width, target.height]; return { width, height }; }
  const k = Math.min(1, (video ? target.videoLong : target.long) / Math.max(own.width, own.height));
  return { width: even(own.width * k), height: even(own.height * k) };
}
/** Bitrate yang cukup tajam tetapi tidak melewati batas file aplikasinya. */
export function socialBitrate(target, { width, height }, seconds) {
  const want = target.mbps * 1e6 * Math.max(.6, width * height / (target.videoLong || target.video ? 720 * 1280 : 1080 * 1920));
  return Math.round(Math.max(8e5, target.max ? Math.min(want, target.max * 8 / seconds * .92 - 160_000) : want));
}

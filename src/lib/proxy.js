// Salinan pratinjau, seperti "proxy" di aplikasi editor: ringan diputar, dan tidak pernah dipakai untuk export.
// Di iPhone, video H.264 tersendat dan bisa membeku saat diputar di halaman ini, sedangkan HEVC lancar. Jadi yang H.264 disalin dulu ke HEVC.
const LONG = 1280, LONGEST = 120;   // piksel, detik
export const isIPhone = /iP(hone|ad|od)/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;

/** Kembalikan salinan ringan, atau null bila file aslinya sudah cocok atau salinannya tidak bisa dibuat. */
export async function previewCopy(blob, onProgress, signal) {
  if (!isIPhone) return null;
  const { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, ALL_FORMATS, canEncodeVideo } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || await track.getCodec() !== 'avc' || !await track.canDecode() || await track.computeDuration() > LONGEST) return null;
    const w = await track.getDisplayWidth(), h = await track.getDisplayHeight(), k = Math.min(1, LONG / Math.max(w, h)), even = v => Math.max(2, Math.round(v * k / 2) * 2), size = { width: even(w), height: even(h) }, bitrate = 6e6;
    let codec = null;
    for (const c of ['hevc', 'avc']) if (!codec && await canEncodeVideo(c, { ...size, bitrate })) codec = c;
    if (!codec) return null;
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    // Jarak antar-keyframe pendek supaya menggeser posisi putar langsung sampai.
    const work = await Conversion.init({ input, output, video: { ...size, fit: 'fill', codec, bitrate, frameRate: 30, keyFrameInterval: .5, forceTranscode: true, allowRotationMetadata: false } });
    if (!work.isValid || work.discardedTracks.some(t => t.track.type === 'audio')) return null;
    work.onProgress = onProgress;
    const stop = () => work.cancel();
    signal?.addEventListener('abort', stop, { once: true });
    await work.execute();
    return signal?.aborted ? null : new Blob([output.target.buffer], { type: 'video/mp4' });
  } catch (err) { if (!signal?.aborted) console.warn('Salinan pratinjau tidak bisa dibuat', err); return null; }
  finally { input.dispose(); }
}

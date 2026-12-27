import { Engine, uniformsFor } from '../engine/engine.js';
import { compose } from '../engine/overlay.js';
import { outSize, present } from '../engine/polaroid.js';
import { prepare } from '../engine/prepare.js';

const COMPRESSED = .12, FULL = .26;   // bit per piksel per frame
const AUDIO_RATE = 160_000;
const even = n => Math.max(2, Math.round(n / 2) * 2);

/** Ukuran gambar dan data yang akan dipakai. Dipakai untuk menampilkan perkiraan dan untuk ekspornya. */
export function planVideo(item, edit, longSide, compress) {
  const out = outSize(item, edit), k = longSide / Math.max(out.width, out.height), width = even(out.width * k), height = even(out.height * k);
  // Memperbesar video tidak menambah informasi sebanyak pikselnya. Jadi patokannya video yang diupload,
  // dan piksel tambahan hasil perbesaran hanya diberi sebagian data.
  const { base } = item, pixels = width * height, before = base.width * base.height;
  const growth = pixels > before ? Math.sqrt(pixels / before) : pixels / before;
  const need = (compress ? COMPRESSED : FULL) * before * growth * 30;
  const source = base.blob.size * 8 / base.duration * growth * (compress ? 2 : 4);
  const bitrate = Math.round(Math.max(compress ? 4e5 : 8e5, Math.min(need, source || Infinity)));
  return { width, height, bitrate, bytes: (bitrate + AUDIO_RATE) / 8 * item.duration };
}

/** Warnai tiap frame lalu simpan sebagai H.264 + AAC, pasangan yang bisa diputar iPhone, Android, dan PC. */
export async function exportVideo(item, edit, { longSide, compress, signal, onProgress }) {
  const { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, ALL_FORMATS, canEncodeVideo } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(item.blob), formats: ALL_FORMATS });
  const engine = new Engine();
  try {
    const { width, height, bitrate } = planVideo(item, edit, longSide, compress);
    if (!await input.getPrimaryVideoTrack()) throw new Error('File ini tidak berisi video.');
    if (!await canEncodeVideo('avc', { width, height, bitrate })) throw new Error('Perangkat ini tidak sanggup membuat video sebesar itu. Pilih resolusi lebih kecil.');

    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    const canvas = new OffscreenCanvas(width, height), ctx = canvas.getContext('2d', { alpha: false });
    prepare(engine, item, edit);
    const uniforms = uniformsFor({ ...edit, object: -1, masks: [] }, item.scene);
    const conversion = await Conversion.init({
      input, output,
      // Suara AAC disalin utuh. Yang lain (misalnya Opus dari WebM) diubah, karena tidak semua HP bisa memutarnya di MP4.
      audio: async track => await track.getCodec() === 'aac' ? {} : { codec: 'aac', bitrate: AUDIO_RATE },
      video: {
        width, height, fit: 'fill', codec: 'avc', bitrate, forceTranscode: true, allowRotationMetadata: false,
        processedWidth: width, processedHeight: height,
        process(sample) {
          const frame = sample.toCanvasImageSource();
          engine.setSource(frame, item.width, item.height);
          present(ctx, item, edit, (to, w, h) => compose(to, engine.render(uniforms, { width: w, height: h, seed: Math.floor(sample.timestamp * 24) % 240 }), edit));
          if (engine.lost) throw new Error('Memori kartu grafis habis saat membuat video. Tutup aplikasi lain, lalu coba lagi atau pilih ukuran lebih kecil.');
          return canvas;
        },
      },
    });
    if (!conversion.isValid) throw new Error('Isi video ini tidak bisa diproses oleh browser Anda.');
    const lostAudio = conversion.discardedTracks.some(t => t.track.type === 'audio');
    conversion.onProgress = onProgress;
    const stop = () => conversion.cancel();
    signal?.addEventListener('abort', stop, { once: true });
    await conversion.execute();
    signal?.removeEventListener('abort', stop);
    return { blob: new Blob([output.target.buffer], { type: 'video/mp4' }), width, height, lostAudio };
  } finally { engine.dispose(); input.dispose(); }
}

import { Flow } from '../engine/flow.js';
import { Mixer } from '../engine/mix.js';
import { Stage } from '../engine/stage.js';
import { frameState, layout, speedAt } from './movie.js';
import { mixSound } from './sound.js';

const FPS = 30;

/** Baca frame satu klip berurutan. Selalu memegang frame sekarang dan sesudahnya, bahan untuk frame antara. */
class Reader {
  static async open(lib, item, clip, limit) {
    const r = new Reader(), input = r.input = new lib.Input({ source: new lib.BlobSource(item.blob), formats: lib.ALL_FORMATS }), track = await input.getPrimaryVideoTrack();
    if (!track || !await track.canDecode()) { input.dispose(); throw new Error(`Browser ini tidak bisa membaca ${item.name}.`); }
    const k = Math.min(1, limit / Math.max(item.width, item.height));
    r.zero = await track.getFirstTimestamp();
    r.frames = new lib.CanvasSink(track, { width: Math.round(item.width * k), height: Math.round(item.height * k), fit: 'fill', poolSize: 4 }).canvases(r.zero + clip.a, r.zero + clip.b + .2);
    r.now = (await r.frames.next()).value; r.next = (await r.frames.next()).value;
    if (!r.now) throw new Error(`Bagian video ${item.name} yang dipilih kosong.`);
    return r;
  }
  async at(s) {
    const t = this.zero + s;
    while (this.next && this.next.timestamp <= t + 1e-4) { this.now = this.next; this.next = (await this.frames.next()).value; }
    return { now: this.now.canvas, next: this.next?.canvas, id: this.now.timestamp, k: this.next ? Math.max(0, (t - this.now.timestamp) / (this.next.timestamp - this.now.timestamp)) : 0 };
  }
  async close() { await this.frames.return?.(); this.input.dispose(); }
}

/** Ekspor video jadi: efek, slow motion, transisi, animasi, dan suara. H.264 + AAC, 30 fps tetap. */
export async function exportMovie(movie, items, edits, { width, height, fit = movie.fit, back = movie.back, bitrate, signal, onProgress, onStatus }) {
  const lib = await import('mediabunny'), plan = layout(movie), { Output, BufferTarget, Mp4OutputFormat, CanvasSource, AudioBufferSource, canEncodeVideo, canEncodeAudio } = lib;
  if (!plan.total) throw new Error('Belum ada klip untuk diekspor.');
  if (!await canEncodeVideo('avc', { width, height, bitrate })) throw new Error('Perangkat ini tidak sanggup membuat video sebesar itu. Pilih ukuran lebih kecil.');
  onStatus?.('Menyusun suara');
  const sound = await mixSound(movie, plan, items), voiced = sound && await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 192_000 });
  signal?.throwIfAborted();
  const stage = new Stage(), mixer = new Mixer(), readers = new Map();
  let output, flow;
  try {
    output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    const video = new CanvasSource(mixer.canvas, { codec: 'avc', bitrate, keyFrameInterval: 2, latencyMode: 'quality' }), audio = voiced && new AudioBufferSource({ codec: 'aac', bitrate: 192_000 });
    output.addVideoTrack(video, { frameRate: FPS });
    if (audio) output.addAudioTrack(audio);
    await output.start();
    if (audio) { await audio.add(sound); audio.close(); }
    onStatus?.('Membuat video');
    const count = Math.max(1, Math.round(plan.total * FPS));
    const picture = async (seg, t, slot, seed) => {
      const item = items.find(i => i.id === seg.clip.itemId), edit = edits[item.id], view = { width, height, fit, back, seed };
      if (item.kind === 'image') return stage.draw(slot, item, edit, null, view);
      let reader = readers.get(seg.clip.id);
      if (!reader) readers.set(seg.clip.id, reader = await Reader.open(lib, item, seg.clip, Math.max(1280, Math.max(width, height))));
      const s = seg.map.source(t), f = await reader.at(s);
      let frame = f.now;
      if (f.next && f.k > .02 && speedAt(seg.clip, s) < .97) { flow ??= new Flow(); frame = f.k > .98 ? f.next : flow.between(f.now, f.next, `${seg.clip.id}|${f.id}`, f.k); }
      return stage.draw(slot, item, edit, frame, view);
    };
    for (let i = 0; i < count; i++) {
      signal?.throwIfAborted();
      const st = frameState(movie, plan, i / FPS), a = await picture(st.segA, st.timeA, 0, st.seed), b = st.segB && await picture(st.segB, st.timeB, 1, st.seed);
      for (const [id, r] of readers) if (id !== st.segA.clip.id && id !== st.segB?.clip.id) { await r.close(); readers.delete(id); }
      mixer.render(a, b, st, width, height);
      if (stage.lost || mixer.lost) throw new Error('Memori kartu grafis habis saat membuat video. Tutup aplikasi lain, lalu coba lagi atau pilih ukuran lebih kecil.');
      await video.add(i / FPS, 1 / FPS);
      onProgress?.((i + 1) / count);
    }
    await output.finalize();
    return { blob: new Blob([output.target.buffer], { type: 'video/mp4' }), width, height, lostAudio: !!sound && !voiced };
  } catch (err) { if (output && !['finalized', 'canceled'].includes(output.state)) await output.cancel().catch(() => {}); throw err; }
  finally { for (const r of readers.values()) await r.close().catch(() => {}); stage.dispose(); mixer.dispose(); flow?.dispose(); }
}

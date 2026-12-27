/** Lagu yang diupload: id -> { buffer, url }. Di luar data video karena tidak bisa dijadikan JSON. */
export const songs = new Map();
const MB = 1024 * 1024, RATE = 48000;

export async function openSong(file) {
  if (file.size > 60 * MB) throw new Error('Ukuran lagu maksimal 60 MB.');
  const buffer = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await file.arrayBuffer()).catch(() => { throw new Error('File ini bukan audio yang bisa dibaca. Coba MP3, M4A, WAV, atau OGG.'); });
  if (buffer.duration > 900) throw new Error('Lagu maksimal 15 menit.');
  const id = `s${Date.now()}`;
  songs.set(id, { buffer, file, url: URL.createObjectURL(new Blob([file], { type: file.type.startsWith('audio/') ? file.type : 'audio/mpeg' })) });
  return { id, name: file.name.slice(0, 80), length: buffer.duration };
}
/** Ambil suara dari video tanpa mengubahnya, jadi cepat dan mutunya sama persis. Hasilnya M4A. */
export async function extractSound(blob, name, onProgress, signal) {
  const { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, ALL_FORMATS } = await import('mediabunny'), input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    if (!await input.getPrimaryAudioTrack()) throw new Error('Video ini tidak punya suara.');
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    const work = await Conversion.init({ input, output, video: { discard: true } });
    if (!work.isValid) throw new Error('Suara di video ini tidak bisa diambil oleh browser Anda.');
    work.onProgress = onProgress;
    const stop = () => work.cancel();
    signal?.addEventListener('abort', stop, { once: true });
    await work.execute();
    signal?.throwIfAborted();
    return new File([output.target.buffer], `${name.replace(/\.[^.]*$/, '')}.m4a`, { type: 'audio/mp4' });
  } finally { input.dispose(); }
}
/** Tinggi gelombang untuk digambar. */
export function peaks(buffer, n = 600) {
  const x = buffer.getChannelData(0), step = x.length / n;
  return Array.from({ length: n }, (_, i) => { let hi = 0; for (let j = Math.floor(i * step), end = (i + 1) * step; j < end; j += 8) hi = Math.max(hi, Math.abs(x[j])); return hi; });
}

/** Suara asli video dari detik a sampai b, atau null bila tidak bersuara. */
async function clipSound(blob, a, b) {
  const { Input, BlobSource, AudioBufferSink, ALL_FORMATS } = await import('mediabunny'), input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !await track.canDecode()) return null;
    const video = await input.getPrimaryVideoTrack(), zero = Math.min(await track.getFirstTimestamp(), video ? await video.getFirstTimestamp() : Infinity), rate = await track.getSampleRate(), out = new AudioBuffer({ length: Math.ceil((b - a) * rate) + 1, numberOfChannels: 2, sampleRate: rate });
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(zero + a, zero + b)) {
      const at = Math.round((timestamp - zero - a) * rate), skip = Math.max(0, -at);
      for (const c of [0, 1]) { const data = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1)); if (skip < data.length && at + skip < out.length) out.copyToChannel(data.subarray(skip, skip + out.length - at - skip), c, at + skip); }
    }
    return out;
  } finally { input.dispose(); }
}

/** Ulur suara mengikuti peta waktu tanpa mengubah tinggi nadanya: potongan kecil disambung di tempat gelombangnya paling cocok. */
export function stretch(input, source, length) {
  const rate = input.sampleRate, hop = Math.round(rate * .02), size = hop * 2, reach = Math.round(rate * .009), total = Math.ceil(length * rate), x = input.getChannelData(0);
  const out = new AudioBuffer({ length: total + size, numberOfChannels: 2, sampleRate: rate }), window = Float32Array.from({ length: size }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / size));
  let before = null;
  for (let at = 0; at < total; at += hop) {
    let start = Math.round(source(at / rate) * rate);
    if (before != null) {
      const natural = before + hop;
      if (Math.abs(natural - start) < 2) start = natural;
      else {
        let best = -Infinity, pick = start;
        for (let d = -reach; d <= reach; d += 4) { let s = 0; for (let i = 0; i < hop; i += 6) s += (x[start + d + i] ?? 0) * (x[natural + i] ?? 0); if (s > best) { best = s; pick = start + d; } }
        start = pick;
      }
    }
    for (const c of [0, 1]) { const from = input.getChannelData(c), to = out.getChannelData(c); for (let i = 0; i < size && at + i < to.length; i++) to[at + i] += (from[start + i] ?? 0) * window[i]; }
    before = start;
  }
  return out;
}

/** Campur suara semua klip dengan lagu. null = video tanpa suara. */
export async function mixSound(movie, plan, items) {
  const mix = new OfflineAudioContext(2, Math.max(1, Math.ceil(plan.total * RATE)), RATE), limit = new DynamicsCompressorNode(mix, { threshold: -2, knee: 0, ratio: 20, attack: .002, release: .1 });
  limit.connect(mix.destination);
  let any = false;
  const play = (buffer, at, offset, length, gains) => {
    const node = new AudioBufferSourceNode(mix, { buffer }), gain = new GainNode(mix, { gain: 0 });
    for (const [t, v] of gains) gain.gain.linearRampToValueAtTime(v, Math.max(0, t));
    node.connect(gain).connect(limit); node.start(at, offset, length); any = true;
  };
  for (const [i, s] of plan.segs.entries()) {
    const item = items.find(x => x.id === s.clip.itemId), level = s.clip.volume / 100;
    if (item.kind !== 'video' || !level) continue;
    let sound = await clipSound(item.blob, s.clip.a, s.clip.b);
    if (!sound) continue;
    if (s.clip.speed !== 1 || s.clip.slow.length) sound = stretch(sound, t => s.map.source(t) - s.clip.a, s.length);
    const enter = Math.max(.01, plan.segs[i - 1]?.over ?? 0), leave = Math.max(.01, s.over), end = s.start + s.length;
    play(sound, s.start, 0, s.length, [[s.start, 0], [s.start + enter, level], [end - leave, level], [end, 0]]);
  }
  const song = songs.get(movie.music?.id);
  if (song && movie.music.volume) {
    const v = movie.music.volume / 100, end = Math.min(plan.total, song.buffer.duration - movie.music.start), fade = Math.min(1.2, end / 4);
    if (end > 0) play(song.buffer, 0, movie.music.start, end, [[0, v], [end - fade, v], [end, 0]]);
  }
  return any ? mix.startRendering() : null;
}

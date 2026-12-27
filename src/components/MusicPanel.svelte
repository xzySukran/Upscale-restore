<script>
  import { findBeats } from '../lib/beat.js';
  import { download } from '../lib/media.js';
  import { beatsOf, cutOnBeats, snapToBeats } from '../lib/movie.js';
  import { extractSound, openSong, peaks, songs } from '../lib/sound.js';
  import { store } from '../lib/store.svelte.js';
  import Slider from './Slider.svelte';

  let { clip, plan } = $props();
  let picker, every = $state(4), wave = $state();
  const { movie } = $derived(store), music = $derived(movie.music);

  let clipPicker;
  const videos = $derived(store.items.filter(i => i.kind === 'video'));
  async function use(file, job) {
    Object.assign(job, { label: 'Membaca lagu', progress: null, cancel: null });
    const song = await openSong(file);
    job.label = 'AI mencari beat';
    const found = await findBeats(songs.get(song.id).buffer);
    store.keepSong(song.id);
    movie.music = { ...song, start: 0, volume: 80, ...found };
    store.say(found.beats.length ? `Lagu terpasang, ${found.bpm} BPM` : 'Lagu terpasang, tetapi beat-nya tidak terbaca');
  }
  const load = file => store.run('Membaca lagu', job => use(file, job));
  /** Suara dari video lain di perangkat, atau dari video yang sudah terbuka. Videonya sendiri tidak ikut masuk ke timeline. */
  const extract = (blob, name) => store.run('Mengambil suara dari video', async (job, abort) => {
    job.cancel = () => abort.abort();
    await use(await extractSound(blob, name, p => { job.progress = p; }, abort.signal), job);
  });
  function saveSound() { const { file } = songs.get(music.id); download(file, file.name); }
  function snap() {
    if (movie.clips.length < 2) return store.say('Butuh dua klip atau lebih. Pakai "Belah klip" di bawah untuk satu video.', 'error');
    const n = snapToBeats(movie, store.items);
    store.say(n ? `${n} sambungan dipaskan ke beat` : 'Klipnya terlalu pendek untuk dipaskan ke beat', n ? 'ok' : 'error');
  }
  function cut() {
    const parts = cutOnBeats($state.snapshot(movie), $state.snapshot(clip), every, () => store.newId());
    if (!parts) return store.say('Klip ini lebih pendek dari jarak beat itu. Pilih jumlah beat yang lebih kecil.', 'error');
    movie.clips.splice(movie.clips.findIndex(c => c.id === clip.id), 1, ...parts);
    store.clipId = parts[0].id;
    store.say(`Klip dibelah jadi ${parts.length} bagian tepat di beat`);
  }
  $effect(() => {
    const song = songs.get(music?.id);
    if (!wave || !song) return;
    const ctx = wave.getContext('2d'), { width: W, height: H } = wave, top = peaks(song.buffer, W / 2), from = music.start / music.length, to = Math.min(1, from + plan.total / music.length);
    ctx.clearRect(0, 0, W, H);
    top.forEach((p, i) => { const x = i / top.length; ctx.fillStyle = x >= from && x <= to ? '#d3281f' : '#8b8a84'; ctx.fillRect(i * 2, H / 2 - p * H / 2, 1.4, Math.max(1, p * H)); });
  });
</script>

<h2>Musik</h2>
<input class="hidden" type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac" bind:this={picker} tabindex="-1" aria-label="Pilih lagu" onchange={() => { if (picker.files[0]) load(picker.files[0]); }}>
<input class="hidden" type="file" accept="video/mp4,video/quicktime,video/webm" bind:this={clipPicker} tabindex="-1" aria-label="Pilih video untuk diambil suaranya" onchange={() => { const [f] = clipPicker.files; if (f) extract(f, f.name); }}>
{#snippet sources()}
  <div class="pair">
    <button type="button" class={music ? 'quiet' : 'primary'} disabled={!!store.job} onclick={() => { picker.value = ''; picker.click(); }}>{music ? 'Ganti file lagu' : 'Pilih file lagu'}</button>
    <button type="button" class={music ? 'quiet' : 'primary'} disabled={!!store.job} onclick={() => { clipPicker.value = ''; clipPicker.click(); }}>Ambil dari video</button>
  </div>
  {#if videos.length}
    <label class="field">Atau dari <select value="" disabled={!!store.job} onchange={e => { const v = videos.find(x => x.id === +e.currentTarget.value); e.currentTarget.value = ''; if (v) extract(v.blob, v.name); }}><option value="" disabled>Video yang terbuka</option>{#each videos as v (v.id)}<option value={v.id}>{v.name}</option>{/each}</select></label>
  {/if}
{/snippet}
{#if music}
  <p class="clipname"><b>{music.name}</b></p>
  <canvas class="wave" bind:this={wave} width="608" height="110" aria-label="Gelombang lagu, bagian merah yang dipakai"></canvas>
  <Slider label="Mulai lagu dari" bind:value={music.start} min={0} max={Math.max(1, Math.floor(music.length - 1))} step={.1} unit=" dtk" />
  <Slider label="Volume lagu" bind:value={music.volume} min={0} max={100} neutral={80} unit="%" />
  <div class="pair"><button type="button" class="quiet" onclick={saveSound}>Download audio</button><button type="button" class="quiet" onclick={() => movie.music = null}>Hapus lagu</button></div>
  {@render sources()}
  {#if music.beats.length}
    <h3>Beat, {music.bpm} BPM</h3>
    <p class="note">{beatsOf(music).filter(b => b < plan.total).length} beat di video ini, terlihat sebagai garis di atas klip.</p>
    <button type="button" class="primary" onclick={snap}>Paskan sambungan ke beat</button>
    {#if clip}
      <label class="field">Belah tiap <select bind:value={every}>{#each [1, 2, 4, 8, 16] as n (n)}<option value={n}>{n} beat</option>{/each}</select></label>
      <button type="button" class="quiet" onclick={cut}>Belah klip mengikuti beat</button>
    {/if}
    <Slider label="Gambar berdenyut di tiap beat" bind:value={movie.pulse} min={0} neutral={0} unit="%" />
  {/if}
{:else}
  <p class="note">Pakai file lagu, atau ambil suara dari video. Beat-nya dibaca otomatis supaya potongan video bisa jatuh tepat di ketukan.</p>
  {@render sources()}
  <p class="note">MP3, M4A, WAV, OGG, atau FLAC sampai 60 MB, atau video MP4, MOV, WebM. File tidak diunggah ke mana pun.</p>
{/if}

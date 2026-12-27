<script>
  import { findBeats } from '../lib/beat.js';
  import { beatsOf, cutOnBeats, snapToBeats } from '../lib/movie.js';
  import { openSong, peaks, songs } from '../lib/sound.js';
  import { store } from '../lib/store.svelte.js';
  import Slider from './Slider.svelte';

  let { clip, plan } = $props();
  let picker, every = $state(4), wave = $state();
  const { movie } = $derived(store), music = $derived(movie.music);

  const load = file => store.run('Membaca lagu', async job => {
    const song = await openSong(file);
    job.label = 'AI mencari beat';
    const found = await findBeats(songs.get(song.id).buffer);
    movie.music = { ...song, start: 0, volume: 80, ...found };
    store.say(found.beats.length ? `Lagu terpasang, ${found.bpm} BPM` : 'Lagu terpasang, tetapi beat-nya tidak terbaca');
  });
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
<input class="hidden" type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac" bind:this={picker} tabindex="-1" aria-label="Pilih lagu" onchange={() => { if (picker.files[0]) load(picker.files[0]); picker.value = ''; }}>
{#if music}
  <p class="clipname"><b>{music.name}</b></p>
  <canvas class="wave" bind:this={wave} width="608" height="110" aria-label="Gelombang lagu, bagian merah yang dipakai"></canvas>
  <Slider label="Mulai lagu dari" bind:value={music.start} min={0} max={Math.max(1, Math.floor(music.length - 1))} step={.1} unit=" dtk" />
  <Slider label="Volume lagu" bind:value={music.volume} min={0} max={100} neutral={80} unit="%" />
  <div class="pair"><button type="button" class="quiet" onclick={() => picker.click()}>Ganti lagu</button><button type="button" class="quiet" onclick={() => movie.music = null}>Hapus lagu</button></div>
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
  <p class="note">Pilih lagu dari perangkat Anda. Beat-nya dibaca otomatis supaya potongan video bisa jatuh tepat di ketukan.</p>
  <button type="button" class="primary" disabled={!!store.job} onclick={() => picker.click()}>Pilih lagu</button>
  <p class="note">MP3, M4A, WAV, OGG, atau FLAC sampai 60 MB. Lagu tidak diunggah ke mana pun.</p>
{/if}

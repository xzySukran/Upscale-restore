<script>
  import { socialBitrate, socialSize } from '../data/social.js';
  import { canShare, download, readableSize, share } from '../lib/media.js';
  import { movieSize, RATIOS } from '../lib/movie.js';
  import { exportMovie } from '../lib/movieExport.js';
  import { store } from '../lib/store.svelte.js';
  import Social from './Social.svelte';

  let { plan, edits, stop } = $props();
  let long = $state(1920), done = $state.raw(null);
  const { movie, items } = $derived(store), size = $derived(movieSize(movie, items, edits, long)), stamp = $derived(JSON.stringify([movie, edits]));
  const bitrate = $derived(Math.round(size.width * size.height * 30 * .19)), key = $derived(`${stamp}|${long}`);

  const render = async options => {
    let out = null;
    stop();
    await store.run('Menyiapkan video', async (job, abort) => {
      job.cancel = () => abort.abort();
      const result = await exportMovie($state.snapshot(movie), items, edits, { ...options, signal: abort.signal, onStatus: s => { job.label = s; }, onProgress: p => { job.progress = p; } });
      out = new File([result.blob], options.name, { type: 'video/mp4' });
      if (result.lostAudio) store.say('Video jadi, tetapi browser ini tidak bisa membuat suara AAC. Coba lewat Chrome di Windows, Mac, atau Android.', 'error');
    });
    return out;
  };
  async function save() {
    const now = key, file = await render({ ...size, bitrate, name: `photo-ai-video-${size.height > size.width ? 'tegak' : 'mendatar'}.mp4` });
    if (!file) return;
    done = { key: now, file };
    download(file, file.name);
    if (store.notice?.kind !== 'error') store.say(`Video tersimpan, ${readableSize(file.size)}`);
  }
  async function make(target) {
    const to = socialSize(target, size, true), file = await render({ ...to, bitrate: socialBitrate(target, to, plan.total), name: `photo-ai-${target.id}.mp4` });
    return file && [file];
  }
</script>

<h2>Export</h2>
<label class="field">Bentuk <select bind:value={movie.ratio}>{#each Object.entries(RATIOS) as [id, [name]] (id)}<option value={id}>{name}</option>{/each}</select></label>
<label class="field">Isi bidang <select bind:value={movie.fit}><option value="blur">Utuh, latar kabur</option><option value="contain">Utuh, latar warna</option><option value="cover">Penuh, dipotong</option></select></label>
<label class="field">Latar <input type="color" bind:value={movie.back}></label>
<h3>Bagikan tanpa jadi buram</h3>
<Social own={size} video plain seconds={plan.total} {make} {stamp} />
<details>
  <summary>Simpan sebagai file biasa</summary>
  <label class="field">Resolusi <select bind:value={long}><option value={1280}>720p</option><option value={1920}>HD 1080p</option><option value={3840}>4K</option></select></label>
  <p class="note">{size.width} × {size.height} px, sekitar {readableSize((bitrate + 192000) / 8 * plan.total)}. MP4 (H.264 + AAC), bisa diputar di iPhone, Android, dan PC.</p>
  <button type="button" class="quiet strong" disabled={!!store.job || !plan.total} onclick={save}>Export video</button>
  {#if done?.key === key && canShare(done.file)}<button type="button" class="quiet" onclick={() => share(done.file).catch(() => {})}>Bagikan atau simpan ke galeri</button>{/if}
</details>
<p class="note">Biarkan tab ini terbuka selama video dibuat.</p>

<script>
  import { effectById } from '../data/effects.js';
  import { encodeCanvas, IMAGE_FORMATS, MAX_AREA, renderImage } from '../lib/exportImage.js';
  import { canShare, download, readableSize, share } from '../lib/media.js';
  import { outSize } from '../engine/polaroid.js';
  import { layout, newClip, newMovie } from '../lib/movie.js';
  import { exportMovie } from '../lib/movieExport.js';
  import { socialBitrate, socialSize } from '../data/social.js';
  import { socialImage } from '../lib/share.js';
  import { store } from '../lib/store.svelte.js';
  import { exportVideo, planVideo } from '../lib/video.js';
  import Social from './Social.svelte';

  let format = $state('jpg'), size = $state('hd'), compress = $state(true);
  let photo = $state.raw(null);      // { key, blob, plain }: file foto yang sudah jadi
  let done = $state.raw(null);       // file terakhir, untuk tombol bagikan
  let failure = $state('');

  const { item } = $derived(store), video = $derived(item.kind === 'video');
  const edit = $derived($state.snapshot(store.edit)), shape = $derived(outSize(item, edit));   // sudah termasuk bingkai polaroid
  const long = $derived(Math.max(shape.width, shape.height));
  const sizes = $derived([
    ...video ? [['720', '720p', 1280], ['hd', 'HD 1080p', 1920]] : [['hd', 'HD', 1920]],
    ['4k', '4K', 3840], ['asli', 'Ukuran asli', long],
  ].map(([id, name, target]) => [id, name, Math.min(target, Math.floor(long * Math.sqrt(MAX_AREA / (shape.width * shape.height))))]).map(([id, name, target]) => ({ id, name, target, width: Math.round(shape.width * target / long), height: Math.round(shape.height * target / long) })));
  const picked = $derived(sizes.find(s => s.id === size) ?? sizes.find(s => s.id === 'hd'));
  const enlarging = $derived(picked.target > long);
  const lossless = $derived(!video && format === 'png');
  const plan = $derived(video ? { small: planVideo(item, edit, picked.target, true), full: planVideo(item, edit, picked.target, false) } : null);
  const key = $derived(JSON.stringify([item.id, item.width, item.height, item.reading, picked.target, format, edit]));

  // Foto langsung dibuat di belakang layar, jadi ukuran yang tertera adalah ukuran file sebenarnya.
  $effect(() => {
    if (video) return;
    const wanted = key, args = [item, edit, picked.target], kind = format;
    let stale = false;
    failure = '';
    const timer = setTimeout(async () => {
      try {
        const canvas = renderImage(...args), plain = await encodeCanvas(canvas, kind, false);
        if (stale) return;
        const lean = kind === 'png' ? plain : await encodeCanvas(canvas, kind, true);
        if (!stale) photo = { key: wanted, plain, lean: lean.size < plain.size ? lean : plain };
      } catch (err) { if (!stale) failure = err.message; }
    }, 250);
    return () => { stale = true; clearTimeout(timer); };
  });
  $effect(() => { void key; done = null; });

  const ready = $derived(photo?.key === key ? photo : null);
  const label = $derived.by(() => {
    if (failure) return failure;
    const [full, small] = video ? [plan.full.bytes, plan.small.bytes] : [ready?.plain.size, ready?.lean.size];
    if (!full) return 'Menghitung ukuran file…';
    const about = video ? 'sekitar ' : '';
    return compress && !lossless ? `${about}${readableSize(small)}, tanpa kompres ${readableSize(full)}` : `${about}${readableSize(full)}`;
  });
  const fileName = ext => `${item.name.replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60) || 'photo-ai'}-${edit.effect}-${picked.id}.${ext}`;

  function finish(blob, name) {
    done = new File([blob], name, { type: blob.type });
    download(blob, name);
    store.say(`File tersimpan, ${readableSize(blob.size)}`);
  }
  const save = () => video ? store.run('Membuat video', async (job, abort) => {
    job.progress = 0; job.cancel = () => abort.abort(); item.source.pause();
    const name = fileName('mp4');
    const out = await exportVideo(item, edit, { longSide: picked.target, compress, signal: abort.signal, onProgress: p => { job.progress = p; } });
    finish(out.blob, name);
    if (out.lostAudio) store.say('Video tersimpan, tetapi browser ini tidak bisa membuat suara AAC. Coba lewat Chrome di Windows, Mac, atau Android.', 'error');
  }) : finish(compress ? ready.lean : ready.plain, fileName(format));

  async function make(target, fit, back) {
    const name = `${fileName('').slice(0, -1).replace(/-[^-]+$/, '')}-${target.id}`;
    if (!video) return store.run(`Menyiapkan untuk ${target.app}`, async () => [new File([await socialImage(renderImage(item, edit), target, fit, back)], `${name}.jpg`, { type: 'image/jpeg' })]);
    let files = null;
    await store.run('Menyiapkan video', async (job, abort) => {
      job.cancel = () => abort.abort(); item.source.pause();
      const movie = { ...newMovie(), clips: [newClip(item, 1)] }, to = socialSize(target, shape, true);
      const out = await exportMovie(movie, [item], { [item.id]: edit }, { ...to, fit, back, bitrate: socialBitrate(target, to, layout(movie).total), signal: abort.signal, onStatus: s => { job.label = s; }, onProgress: p => { job.progress = p; } });
      files = [new File([out.blob], `${name}.mp4`, { type: 'video/mp4' })];
      if (out.lostAudio) store.say('Video jadi, tetapi browser ini tidak bisa membuat suara AAC. Coba lewat Chrome di Windows, Mac, atau Android.', 'error');
    });
    return files;
  }
  function collect() {
    const picture = renderImage(item, edit, Math.min(2160, long));
    store.collection = [...store.collection, { src: store.keepPicture(picture), picture, name: `${effectById.get(edit.effect).name}, ${item.name}` }];
    store.say(`Masuk koleksi kolase, sekarang ${store.collection.length} foto`);
  }
</script>

<h2>Export</h2>
<h3>Bagikan tanpa jadi buram</h3>
<Social own={shape} {video} seconds={item.duration} {make} stamp={key} />
<h3>Simpan sebagai file</h3>
<div class="sizes" role="radiogroup" aria-label="Resolusi">
  {#each sizes as s (s.id)}
    <label>
      <input type="radio" name="size" value={s.id} checked={picked.id === s.id} onchange={() => size = s.id}>
      <b>{s.name}</b><span class="px">{s.width} × {s.height}</span>
      {#if picked.id === s.id}<span class="file" role="status">{label}</span>{/if}
    </label>
  {/each}
</div>
{#if enlarging}
  <p class="note">Lebih besar dari {video ? 'videonya' : 'fotonya'} ({shape.width} × {shape.height}). Supaya tajam, pakai halaman Upscale dulu.</p>
{/if}
{#if lossless}
  <p class="note">PNG selalu tersimpan utuh, jadi tidak bisa dikompres. Pilih JPG untuk file kecil.</p>
{:else}
  <label class="toggle"><input type="checkbox" bind:checked={compress}><span>Kompres tanpa mengurangi kualitas gambar</span></label>
{/if}
{#if video}
  <p class="note">MP4 (H.264 + AAC), bisa diputar di iPhone, Android, dan PC. Biarkan tab ini terbuka selama video dibuat.</p>
{:else}
  <label class="field">Format <select bind:value={format}>{#each Object.entries(IMAGE_FORMATS) as [id, f] (id)}<option value={id}>{f.label}</option>{/each}</select></label>
{/if}
<button type="button" class="quiet strong" disabled={!!store.job || (!video && !ready)} onclick={save}>Export {video ? 'video' : 'foto'}</button>
{#if done && canShare(done)}
  <button type="button" class="quiet" onclick={() => share(done).catch(() => {})}>Bagikan atau simpan ke galeri</button>
{/if}
<p class="note">File yang diupload: {readableSize(item.base.blob.size)}.</p>
{#if !video}<button type="button" class="quiet" disabled={!!store.job} onclick={collect}>Tambah ke koleksi kolase</button>{/if}

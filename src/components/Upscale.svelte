<script>
  import { canShare, download, readableSize } from '../lib/media.js';
  import { store } from '../lib/store.svelte.js';
  import Slider from './Slider.svelte';

  let { pick } = $props();
  let scale = $state('2'), format = $state('jpg'), mode = $state('face'), strength = $state(100), split = $state(50);
  const u = $derived(store.upscale), video = $derived(u?.media.kind === 'video'), next = $derived(video ? 'Video' : 'Editor'), shown = $derived(u?.result ?? u?.media);
  const urls = $derived.by(() => u ? { before: URL.createObjectURL(u.media.blob), after: u.result && URL.createObjectURL(u.result.blob) } : null);
  $effect(() => { const old = urls; return () => { if (old) { URL.revokeObjectURL(old.before); if (old.after) URL.revokeObjectURL(old.after); } }; });
  const ext = $derived(u?.result ? u.result.blob.type.split('/')[1].replace('jpeg', 'jpg') : '');
  const file = $derived(u?.result && new File([u.result.blob], `${u.name.replace(/\.[^.]*$/, '')}-upscale.${ext}`, { type: u.result.blob.type }));
</script>

{#if u}
  <main class="upscale">
    <section class="viewer" aria-label="Pratinjau upscale">
      <div class="surface">
        {#if video}
          <!-- svelte-ignore a11y_media_has_caption -->
          <video class="still" src="{urls.after ?? urls.before}#t=0.001" controls playsinline preload="metadata"></video>
        {:else}
          <div class="ab" style:aspect-ratio="{u.media.width} / {u.media.height}" style:--ratio={u.media.width / u.media.height}>
            <img src={urls.after ?? urls.before} alt={urls.after ? 'Hasil upscale' : u.name}>
            {#if urls.after}
              <img class="top" src={urls.before} alt="Foto sebelum upscale" style:--split="{split}%">
              <span class="line" style:left="{split}%"></span>
              <input class="split" type="range" min="0" max="100" bind:value={split} aria-label="Geser batas sebelum dan sesudah">
              <span class="tag before">Sebelum</span><span class="tag after">Sesudah</span>
            {/if}
          </div>
        {/if}
      </div>
      <div class="viewbar below">
        <span>{u.media.width} × {u.media.height} px{#if u.result}, menjadi <b>{u.result.width} × {u.result.height} px</b>{/if}</span>
        <span class="meta">{readableSize(shown.blob.size)}</span>
      </div>
    </section>
    <aside class="tools" aria-label="Pengaturan upscale">
      <div class="panel">
        <h1 class="title">Upscale {video ? 'video' : 'foto'}</h1>
        {#if store.upscales.length > 1}
          <ul class="rows">
            {#each store.upscales as x (x.id)}
              <li class={{ on: x.id === u.id }}><button type="button" onclick={() => store.upscaleId = x.id}>{x.name}<small>{x.result ? 'selesai' : 'belum'}</small></button><button type="button" class="x" aria-label="Tutup {x.name}" disabled={!!store.job} onclick={() => store.removeUpscale(x.id)}>×</button></li>
            {/each}
          </ul>
        {/if}
        {#if video}
          <p class="note">Video dipertajam dan diperbesar 2×, paling besar 1080p. Server memproses 10 detik pertama.</p>
        {:else}
          <fieldset class="choice">
            <legend>Yang diproses</legend>
            {#each [['image', 'Gambar saja', 'Wajah tidak disentuh'], ['face', 'Gambar + haluskan wajah', 'Wajah diperjelas dan dihaluskan']] as [id, name, hint] (id)}
              <label><input type="radio" name="mode" value={id} bind:group={mode}><b>{name}</b><span>{hint}</span></label>
            {/each}
          </fieldset>
          {#if mode === 'face'}
            <Slider label="Kekuatan haluskan wajah" bind:value={strength} min={10} step={5} neutral={100} unit="%" />
            <p class="note">100% paling halus. Turunkan kalau wajahnya terasa berbeda dari aslinya.</p>
          {/if}
          <fieldset class="choice two">
            <legend>Ukuran hasil</legend>
            {#each [['2', 'HD', 'Perbesar 2×'], ['4', '4K', 'Perbesar 4×']] as [id, name, hint] (id)}
              <label><input type="radio" name="scale" value={id} bind:group={scale}><b>{name}</b><span>{hint}</span></label>
            {/each}
          </fieldset>
          <label class="field">Format <select bind:value={format}><option value="jpg">JPG, file kecil</option><option value="png">PNG, tanpa kompresi hilang</option></select></label>
        {/if}
        <button type="button" class="primary" disabled={!!store.job} onclick={() => store.runUpscale(scale, format, mode === 'face' ? strength / 100 : 0)}>{u.result ? 'Upscale lagi' : 'Mulai upscale'}</button>
        {#if u.result}
          <div class="pair">
            <button type="button" class="quiet" onclick={() => download(u.result.blob, file.name)}>Download</button>
            <button type="button" class="quiet strong" onclick={() => store.goOn(u)}>Lanjut ke {next}</button>
          </div>
          {#if canShare(file)}<button type="button" class="quiet" onclick={() => navigator.share({ files: [file] }).catch(() => {})}>Bagikan atau simpan ke galeri</button>{/if}
        {:else}
          <button type="button" class="quiet" onclick={() => store.goOn(u)}>Lewati, langsung ke {next}</button>
        {/if}
        <button type="button" class="quiet" onclick={pick}>Tambah file lain</button>
        <button type="button" class="quiet" disabled={!!store.job} onclick={() => store.startOver()}>Mulai baru, hapus semua file</button>
        <p class="note">File dikirim ke server AI dan dihapus otomatis sekitar 1 jam kemudian.</p>
      </div>
    </aside>
  </main>
{:else}
  <main class="empty">
    <h1>Perbesar foto atau video</h1>
    <p>Taruh file di sini. AI memperjelas detailnya sampai 4×, lalu foto dilanjutkan ke Editor dan video ke halaman Video.</p>
    <button type="button" class="primary" onclick={pick}>Pilih foto atau video</button>
    <p class="note">JPG, PNG, WebP, AVIF, MP4, MOV, WebM sampai 100 MB. Hanya ingin memberi efek? Buka Editor.</p>
  </main>
{/if}

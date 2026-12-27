<script>
  import Collage from './components/Collage.svelte';
  import Movie from './components/Movie.svelte';
  import Tools, { TOOLS } from './components/Tools.svelte';
  import Upscale from './components/Upscale.svelte';
  import Viewer from './components/Viewer.svelte';
  import { store } from './lib/store.svelte.js';

  const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,video/mp4,video/quicktime,video/webm';
  let picker, dragging = $state(false);
  const open = async files => {
    if (store.view === 'upscale') return store.addUpscale(files);
    if (store.view === 'video') return store.addClips(await store.add(files, true));
    if (store.view === 'collage') return store.fillCollage(await store.add(files, true));
    return store.add(files);
  };
  const drop = e => { e.preventDefault(); dragging = false; if (e.dataTransfer.files.length) open([...e.dataTransfer.files]); };
  const pick = () => { picker.value = ''; picker.click(); };   // dikosongkan sebelum memilih, supaya file yang sedang dibuka tidak ikut terlepas

  function key(e) {
    if (store.view === 'video' && (e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase()) && !e.target.closest('input[type=text], input[type=number]')) {
      e.preventDefault(); store.jumpMovie(e.shiftKey || e.key.toLowerCase() === 'y' ? 1 : -1); return;
    }
    if (store.view !== 'editor' || !store.item || e.target.closest('input:not([type=range]):not([type=checkbox]), textarea, select')) return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k === 'z') { e.preventDefault(); e.shiftKey ? store.redo() : store.undo(); }
      else if (k === 'y') { e.preventDefault(); store.redo(); }
    } else if (!e.altKey) {
      const tool = TOOLS.find(t => t[2].toLowerCase() === k);
      if (tool && !(tool[4] && store.item.kind === 'video')) store.tool = tool[0];
    }
  }
  $effect(() => {
    if (!store.notice) return;
    const timer = setTimeout(() => store.notice = null, store.notice.kind === 'ok' ? 5000 : 15000);
    return () => clearTimeout(timer);
  });
</script>

<svelte:window onkeydown={key} ondragover={e => { e.preventDefault(); dragging = e.dataTransfer.types.includes('Files'); }} ondragleave={e => { if (!e.relatedTarget) dragging = false; }} ondrop={drop} onbeforeunload={e => { if (store.job) e.preventDefault(); }} />

<header>
  <input class="hidden" type="file" multiple accept={ACCEPT} bind:this={picker} aria-label="Pilih foto atau video" tabindex="-1" onchange={() => open([...picker.files])}>
  <span class="brand">Photo.AI</span>
  <nav aria-label="Halaman">
    {#each [['upscale', 'Upscale'], ['editor', 'Editor'], ['video', 'Video'], ['collage', 'Kolase']] as [id, name] (id)}
      <button type="button" aria-current={store.view === id ? 'page' : undefined} onclick={() => store.view = id}>{name}</button>
    {/each}
  </nav>
  {#if store.view === 'editor' && store.items.length}
    <ul class="tray" aria-label="File terbuka">
      {#each store.items as item (item.id)}
        <li>
          <button type="button" aria-pressed={item.id === store.currentId} onclick={() => store.currentId = item.id}>{item.name}</button>
          <button type="button" class="close" aria-label="Tutup {item.name}" disabled={!!store.job} onclick={() => store.remove(item.id)}>×</button>
        </li>
      {/each}
    </ul>
    <button type="button" class="add" onclick={pick}>Tambah file</button>
  {/if}
</header>

{#if store.view === 'collage'}
  <Collage {pick} />
{:else if store.view === 'video'}
  <Movie {pick} />
{:else if store.view === 'upscale'}
  <Upscale {pick} />
{:else if store.item}
  <main class="editor">
    <h1 class="hidden">Editor</h1>
    <Viewer />
    <Tools />
  </main>
{:else}
  <main class="empty">
    <h1>{store.upscales.length ? 'Pakai yang dari Upscale?' : 'Taruh foto atau video di meja ini'}</h1>
    {#if store.upscales.length}
      <ul class="found">
        {#each store.upscales as u (u.id)}
          <li><span>{u.name}<small>{(u.result ?? u.media).width} × {(u.result ?? u.media).height} px, {u.result ? 'sudah di-upscale' : 'belum di-upscale'}</small></span><button type="button" class="primary" onclick={() => store.goOn(u)}>{u.media.kind === 'video' ? 'Buka di Video' : 'Buka di Editor'}</button></li>
        {/each}
      </ul>
      <button type="button" class="quiet" onclick={pick}>Pilih file lain</button>
    {:else}
      <p>Seret file ke sini atau pilih dari perangkat. AI membaca langit, daun, dan arah cahayanya, lalu menyarankan efek yang cocok.</p>
      <button type="button" class="primary" onclick={pick}>Pilih foto atau video</button>
    {/if}
    <p class="note">JPG, PNG, WebP, AVIF sampai 50 MB. MP4, MOV, WebM sampai 500 MB. File diedit di perangkat Anda dan tidak diunggah.</p>
  </main>
{/if}

{#if dragging}<div class="dropping" aria-hidden="true">Lepaskan untuk membuka</div>{/if}
{#if store.job}
  <div class="job" role="status">
    <span>{store.job.label}{store.job.progress == null ? '…' : ` ${Math.round(store.job.progress * 100)}%`}</span>
    <progress value={store.job.progress ?? undefined}></progress>
    {#if store.job.cancel}<button type="button" onclick={store.job.cancel}>Batalkan</button>{/if}
  </div>
{:else if store.opening}
  <div class="job" role="status">{#if store.copying}<span>Menyiapkan pratinjau yang lancar {Math.round(store.copying.progress * 100)}%</span><progress value={store.copying.progress}></progress><button type="button" onclick={store.copying.skip}>Lewati</button>{:else}<span>Membuka file…</span><progress></progress>{/if}</div>
{:else if store.notice}
  <div class="job {store.notice.kind}" role={store.notice.kind === 'error' ? 'alert' : 'status'}>
    <span>{store.notice.text}</span><button type="button" onclick={() => store.notice = null}>Tutup</button>
  </div>
{/if}

<script>
  import { SOCIAL, socialById, socialSize, TIPS } from '../data/social.js';
  import { canShare, download, readableSize, share } from '../lib/media.js';
  import { store } from '../lib/store.svelte.js';
  import { zip } from '../lib/share.js';

  /** own: ukuran gambar jadi. make(target, fit, back) mengembalikan daftar File. fixed: ukurannya sudah pas (kolase). plain: cara mengisi bidang sudah diatur di tempat lain. stamp: berubah bila hasil edit berubah. */
  let { own, video = false, seconds = 0, make, fixed = null, plain = false, stamp = '' } = $props();
  let app = $state('Instagram'), picked = $state('ig-feed'), fit = $state('blur'), back = $state('#ffffff'), done = $state.raw(null);

  const target = $derived(socialById.get(picked)), size = $derived(fixed ?? socialSize(target, own, video));
  const same = $derived(Math.abs(own.width / own.height - size.width / size.height) < .01), key = $derived(JSON.stringify([picked, fit, back, stamp, fixed]));
  const files = $derived(done?.key === key ? done.files : null), bytes = $derived(files?.reduce((s, f) => s + f.size, 0));
  const tooLong = $derived(video && target.seconds && seconds > target.seconds);
  function choose(name) { app = name; if (target.app !== name) picked = SOCIAL.find(s => s.app === name).id; }
  async function build() {
    store.notice = null;
    const now = key, list = await make(target, fit, back);
    if (list) { done = { key: now, files: list }; if (store.notice?.kind !== 'error') store.say(`Siap dibagikan ke ${app}, ${readableSize(list.reduce((s, f) => s + f.size, 0))}`); }
  }
  async function save() {
    if (files.length === 1) return download(files[0], files[0].name);
    download(await zip(files), `${files[0].name.replace(/-\d+\.\w+$/, '')}.zip`);
  }
</script>

<div class="segments" role="group" aria-label="Aplikasi">
  {#each ['Instagram', 'TikTok', 'WhatsApp'] as name (name)}<button type="button" aria-pressed={app === name} onclick={() => choose(name)}>{name}</button>{/each}
</div>
{#if !fixed}
  <div class="chips" role="group" aria-label="Ukuran {app}">
    {#each SOCIAL.filter(s => s.app === app) as s (s.id)}<button type="button" aria-pressed={picked === s.id} onclick={() => picked = s.id}>{s.name}</button>{/each}
  </div>
  {#if !same && !plain}
    <label class="field">Pas-kan <select bind:value={fit}><option value="blur">Utuh, latar kabur</option><option value="contain">Utuh, latar warna</option><option value="cover">Penuh, dipotong</option></select></label>
    {#if fit === 'contain'}<label class="field">Latar <input type="color" bind:value={back}></label>{/if}
  {/if}
{/if}
<p class="note">Hasil {size.width} × {size.height} px{video ? ', 30 fps' : ', JPG'}{files ? `, ${readableSize(bytes)}` : ''}. {target.safe && !fixed ? 'Jauhkan teks dari tepi atas dan bawah, karena tertutup tombol aplikasi.' : ''}</p>
{#if tooLong}<p class="finding">Status WhatsApp paling lama {target.seconds} detik, video ini {Math.round(seconds)} detik. Pangkas dulu di halaman Video.</p>{/if}
{#if files}
  {#if canShare(...files)}<button type="button" class="primary" onclick={() => share(...files).catch(() => store.say('Perangkat ini menolak membagikan file. Pakai Download.', 'error'))}>Bagikan ke {app}</button>{/if}
  <button type="button" class={canShare(...files) ? 'quiet' : 'primary'} onclick={save}>Download{files.length > 1 ? ` ${files.length} foto (ZIP)` : ''}</button>
  <p class="note">{TIPS[app]}</p>
{:else}
  <button type="button" class="primary" disabled={!!store.job || tooLong} onclick={build}>Siapkan untuk {app}</button>
{/if}

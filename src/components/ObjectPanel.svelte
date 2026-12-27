<script>
  import { store } from '../lib/store.svelte.js';
  import Slider from './Slider.svelte';
  const { item, edit } = $derived(store), scene = $derived(item.scene);
</script>

<h2>Bayangan dan latar</h2>
{#if item.reading}<p class="note">AI sedang mencari objek di foto…</p>
{:else if !scene?.objects.length}<p class="note">AI tidak menemukan orang atau objek di foto ini. Pakai Kuas untuk mengubah bagian tertentu.</p>
{:else}
  <p class="note">Klik objek di foto untuk memilihnya ({scene.objects.length} ditemukan). Bentuk bayangan mengikuti bentuk objek{scene.objects[edit.object]?.standing ? ' dan jatuh ke tanah' : '. Kaki objek ini tidak terlihat, jadi bayangannya jatuh ke belakang'}.</p>
  <label class="toggle"><input type="checkbox" bind:checked={edit.shadow.on}><span>Tambahkan bayangan</span></label>
  {#if scene.objects.length > 1}
    <label class="toggle"><input type="checkbox" bind:checked={edit.shadow.all}><span>Beri bayangan ke semua objek</span></label>
    <label class="field">Objek <select bind:value={edit.object} onchange={() => store.matchShadow()}>{#each scene.objects as o, i (i)}<option value={i}>Objek {i + 1}, {Math.round(o.area * 100)}% foto</option>{/each}</select></label>
  {/if}
  <Slider label="Arah" bind:value={edit.shadow.angle} min={0} max={359} neutral={60} unit="°" />
  <Slider label="Panjang" bind:value={edit.shadow.length} min={5} neutral={60} />
  <Slider label="Kelembutan" bind:value={edit.shadow.soft} min={0} neutral={45} />
  <Slider label="Kepekatan" bind:value={edit.shadow.power} min={0} neutral={55} />
  <button type="button" class="quiet" onclick={() => store.matchShadow()}>Sesuaikan dengan arah matahari</button>
  <h3>Latar</h3>
  <Slider label="Kaburkan latar di belakang objek" bind:value={edit.blur} min={0} />
{/if}

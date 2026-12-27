<script>
  import { store } from '../lib/store.svelte.js';
  import Slider from './Slider.svelte';
  const { item, edit } = $derived(store);
</script>

<h2>Cahaya matahari</h2>
<p class="note">Klik atau geser di foto untuk menaruh matahari. Benda gelap akan menahan sinarnya.</p>
<label class="toggle"><input type="checkbox" bind:checked={edit.sun.on}><span>Tambahkan cahaya matahari</span></label>
<Slider label="Kekuatan" bind:value={edit.sun.power} min={0} neutral={60} />
<Slider label="Garis sinar" bind:value={edit.sun.rays} min={0} neutral={55} />
<Slider label="Kehangatan" bind:value={edit.sun.warm} min={0} neutral={70} />
<Slider label="Posisi mendatar" bind:value={() => Math.round(edit.sun.x * 100), v => edit.sun.x = v / 100} min={0} neutral={50} />
<Slider label="Posisi tegak" bind:value={() => Math.round(edit.sun.y * 100), v => edit.sun.y = v / 100} min={0} neutral={12} />
{#if item.scene?.objects.length && item.kind === 'image'}
  <button type="button" class="quiet" onclick={() => { edit.shadow.on = true; store.matchShadow(); }}>Tambah bayangan yang searah</button>
{/if}

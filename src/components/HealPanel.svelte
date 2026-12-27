<script>
  import { store } from '../lib/store.svelte.js';
  import Slider from './Slider.svelte';
  const { heal, edit } = $derived(store), count = $derived(edit.ops.filter(o => o.type === 'heal').length);
</script>

<h2>Hapus noda</h2>
<div class="segments" role="group" aria-label="Cara">
  <button type="button" aria-pressed={!heal.clone} onclick={() => heal.clone = false}>Otomatis</button>
  <button type="button" aria-pressed={heal.clone} onclick={() => heal.clone = true}>Stempel klon</button>
</div>
{#if heal.clone}
  <p class="note">{heal.from ? 'Sumber sudah dipilih. Lukis di tempat tujuan.' : 'Alt + klik di foto untuk memilih sumbernya dulu.'}</p>
  <button type="button" class="quiet" onclick={() => { heal.from = null; heal.pick = true; }}>{heal.pick ? 'Klik sumbernya di foto…' : 'Pilih sumber'}</button>
{:else}
  <p class="note">Klik atau usap jerawat, kabel, atau noda. Tekstur di sekitarnya dipakai untuk menutupinya. Paling bagus untuk noda kecil.</p>
{/if}
<Slider label="Ukuran" bind:value={heal.size} min={1} max={30} neutral={6} unit="%" />
{#if count}
  <p class="note">{count} perbaikan.</p>
  <button type="button" class="quiet" onclick={() => { const at = edit.ops.findLastIndex(o => o.type === 'heal'); edit.ops.splice(at, 1); }}>Hapus perbaikan terakhir</button>
{/if}

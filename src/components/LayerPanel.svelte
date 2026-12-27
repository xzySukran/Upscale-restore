<script>
  import { BLENDS, FONTS } from '../engine/layers.js';
  import { store } from '../lib/store.svelte.js';
  import Slider from './Slider.svelte';

  let picker;
  const { edit } = $derived(store), layer = $derived(edit.layers.find(l => l.id === store.layerId));
  const nameOf = l => l.type === 'text' ? l.text.split('\n')[0].slice(0, 24) || 'Teks kosong' : l.name;
  function shift(by) {
    const i = edit.layers.indexOf(layer), j = i + by;
    if (j < 0 || j >= edit.layers.length) return;
    const [l] = edit.layers.splice(i, 1);
    edit.layers.splice(j, 0, l);
  }
</script>

<h2>Layer</h2>
<div class="pair">
  <button type="button" class="quiet" onclick={() => store.addLayer({ type: 'text', text: 'Tulis di sini', font: 'Archivo Variable', size: .1, color: '#ffffff', bold: true, italic: false, shadow: true })}>Tambah teks</button>
  <button type="button" class="quiet" onclick={() => picker.click()}>Tambah gambar</button>
</div>
<input class="hidden" type="file" accept="image/png,image/jpeg,image/webp" bind:this={picker} tabindex="-1" aria-label="Gambar untuk layer" onchange={() => { if (picker.files[0]) store.addImageLayer(picker.files[0]); picker.value = ''; }}>
{#if edit.layers.length}
  <ul class="rows">
    {#each edit.layers.toReversed() as l (l.id)}
      <li class={{ on: l.id === store.layerId }}>
        <label class="see"><input type="checkbox" bind:checked={l.on} aria-label="Tampilkan {nameOf(l)}"></label>
        <button type="button" onclick={() => store.layerId = l.id}>{nameOf(l)}<small>{l.type === 'text' ? 'teks' : 'gambar'}</small></button>
        <button type="button" class="x" aria-label="Hapus {nameOf(l)}" onclick={() => edit.layers.splice(edit.layers.indexOf(l), 1)}>×</button>
      </li>
    {/each}
    <li class="base"><span>Foto</span></li>
  </ul>
{:else}<p class="note">Tambahkan tulisan, logo, atau foto lain di atas foto ini. Geser langsung di gambar.</p>{/if}
{#if layer}
  {#if layer.type === 'text'}
    <label class="stack">Isi teks<textarea rows="2" maxlength="300" bind:value={layer.text}></textarea></label>
    <label class="field">Huruf <select bind:value={layer.font}>{#each Object.entries(FONTS) as [id, name] (id)}<option value={id}>{name}</option>{/each}</select></label>
    <label class="field">Warna <input type="color" bind:value={layer.color}></label>
    <label class="toggle"><input type="checkbox" bind:checked={layer.bold}><span>Tebal</span></label>
    <label class="toggle"><input type="checkbox" bind:checked={layer.italic}><span>Miring</span></label>
  {/if}
  <Slider label="Ukuran" bind:value={() => Math.round(layer.size * 100), v => layer.size = v / 100} min={1} max={layer.type === 'text' ? 60 : 200} neutral={layer.type === 'text' ? 10 : 40} unit="%" />
  <Slider label="Putar" bind:value={layer.angle} min={-180} max={180} unit="°" />
  <Slider label="Opasitas" bind:value={layer.opacity} min={0} neutral={100} unit="%" />
  <label class="field">Campuran <select bind:value={layer.blend}>{#each Object.entries(BLENDS) as [id, name] (id)}<option value={id}>{name}</option>{/each}</select></label>
  <label class="toggle"><input type="checkbox" bind:checked={layer.shadow}><span>Bayangan layer</span></label>
  <div class="pair"><button type="button" class="quiet" onclick={() => shift(1)}>Naikkan</button><button type="button" class="quiet" onclick={() => shift(-1)}>Turunkan</button></div>
{/if}

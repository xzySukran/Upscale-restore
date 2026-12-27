<script>
  import { newMask } from '../lib/edit.js';
  import { store } from '../lib/store.svelte.js';
  import Slider from './Slider.svelte';

  const LOOKS = [['Cerahkan', { brightness: 35 }], ['Gelapkan', { brightness: -40 }], ['Warna kuat', { brightness: 0, saturation: 45, contrast: 10 }], ['Hangatkan', { brightness: 5, temperature: 45 }], ['Dinginkan', { brightness: 0, temperature: -45 }], ['Kaburkan', { brightness: 0, blur: 100 }], ['Pertegas', { brightness: 0, clarity: 70 }], ['Hitam putih', { brightness: 0, saturation: -100 }]];
  const TONES = [['brightness', 'Kecerahan'], ['contrast', 'Kontras'], ['saturation', 'Saturasi'], ['temperature', 'Suhu warna'], ['clarity', 'Ketegasan']];
  const { edit, brush } = $derived(store), mask = $derived(edit.masks[brush.mask]);
  function look(values) {
    if (!mask) store.addMask();
    const { name, strokes, invert, on, ...blank } = newMask(1);
    Object.assign(edit.masks[brush.mask], blank, { brightness: 0 }, values);
  }
</script>

<h2>Kuas</h2>
<p class="note">Lukis di foto untuk mengubah bagian itu saja. Tombol [ dan ] mengubah ukuran.</p>
<div class="chips" role="group" aria-label="Jenis kuas">{#each LOOKS as [name, v] (name)}<button type="button" onclick={() => look(v)}>{name}</button>{/each}</div>
<div class="segments" role="group" aria-label="Mode">
  <button type="button" aria-pressed={!brush.erase} onclick={() => brush.erase = false}>Lukis</button>
  <button type="button" aria-pressed={brush.erase} onclick={() => brush.erase = true}>Hapus lukisan</button>
</div>
<Slider label="Ukuran kuas" bind:value={brush.size} min={1} max={80} neutral={18} unit="%" />
<Slider label="Kelembutan tepi" bind:value={brush.soft} min={0} neutral={60} />
{#if edit.masks.length}
  <h3>Area kuas</h3>
  <ul class="rows">
    {#each edit.masks as m, i (i)}
      <li class={{ on: i === brush.mask }}>
        <label class="see"><input type="checkbox" bind:checked={m.on} aria-label="Tampilkan {m.name}"></label>
        <button type="button" onclick={() => brush.mask = i}>{m.name}<small>{m.strokes.length} goresan</small></button>
        <button type="button" class="x" aria-label="Hapus {m.name}" onclick={() => { edit.masks.splice(i, 1); brush.mask = Math.max(0, edit.masks.length - 1); }}>×</button>
      </li>
    {/each}
  </ul>
{/if}
{#if edit.masks.length && edit.masks.length < 3}<button type="button" class="quiet" onclick={() => store.addMask()}>Tambah area baru</button>{/if}
{#if mask}
  <h3>Perubahan di {mask.name}</h3>
  {#each TONES as [key, label] (key)}<Slider {label} bind:value={mask[key]} />{/each}
  <Slider label="Kabur" bind:value={mask.blur} min={0} />
  <label class="toggle"><input type="checkbox" bind:checked={mask.invert}><span>Balik area (ubah yang tidak dilukis)</span></label>
{/if}

<script>
  import { CAPTION_FONTS, POLAROID_GROUPS, POLAROIDS, polaroidById } from '../data/polaroids.js';
  import { newPolaroid, outSize, present } from '../engine/polaroid.js';
  import { store } from '../lib/store.svelte.js';
  import Slider from './Slider.svelte';

  const { item, edit } = $derived(store), p = $derived(edit.polaroid), style = $derived(polaroidById.get(p.style));
  let group = $state(polaroidById.get(store.edit.polaroid.style)?.group ?? 'retro'), sheet = $state();
  const W = 132, H = 150, shown = $derived(POLAROIDS.filter(s => s.group === group));

  // Contoh memakai foto yang sedang dibuka.
  $effect(() => {
    if (!sheet) return;
    const { preview } = item;
    if (item.kind === 'video' && preview.readyState < 2) return;
    for (const s of shown) {
      const canvas = sheet.querySelector(`canvas[data-id="${s.id}"]`), sample = { polaroid: { ...newPolaroid(), style: s.id, back: '#5f6062', shadow: false } };
      if (!canvas) continue;
      const size = outSize(item, sample), k = Math.min(W * 2 / size.width, H * 2 / size.height), small = new OffscreenCanvas(Math.round(size.width * k), Math.round(size.height * k));
      present(small.getContext('2d'), item, sample, (ctx, w, h) => ctx.drawImage(preview, 0, 0, w, h));
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, W * 2, H * 2);
      ctx.drawImage(small, W - small.width / 2, H - small.height / 2);
    }
  });
</script>

<h2>Polaroid</h2>
{#if style}
  <p class="note">Geser foto langsung di gambar untuk mengatur posisinya. Efek hanya mengenai foto, tidak mengenai bingkainya.</p>
  <Slider label="Perbesar foto" bind:value={p.zoom} min={100} max={400} neutral={100} unit="%" />
  <label class="stack">Tulisan<input type="text" class="text" maxlength="60" placeholder="Misalnya: Bandung, Desember" bind:value={p.caption}></label>
  {#if p.caption}<label class="field">Huruf <select bind:value={p.font}>{#each Object.entries(CAPTION_FONTS) as [id, [name]] (id)}<option value={id}>{name}</option>{/each}</select></label>{/if}
  {#if style.deco.includes('date')}<label class="field">Tanggal <input type="date" bind:value={p.date}></label>{/if}
  <details>
    <summary>Kertas dan latar</summary>
    <label class="field">Kertas <input type="color" bind:value={() => p.paper || style.paper, v => p.paper = v}></label>
    <label class="field">Tinta <input type="color" bind:value={() => p.ink || style.ink, v => p.ink = v}></label>
    <Slider label="Miring" bind:value={p.tilt} min={-20} max={20} unit="°" />
    <Slider label="Ruang di luar bingkai" bind:value={p.room} min={0} max={40} unit="%" />
    <label class="field">Latar <input type="color" bind:value={p.back}></label>
    <label class="toggle"><input type="checkbox" bind:checked={p.shadow}><span>Bayangan bingkai</span></label>
  </details>
  <button type="button" class="quiet" onclick={() => p.style = null}>Lepas bingkai</button>
{:else}
  <p class="note">Pilih bingkai. Bisa dipasang bersama efek apa pun, dan efeknya tidak mengubah warna bingkai.</p>
{/if}
<div class="sheet" bind:this={sheet}>
  <div class="cats" role="group" aria-label="Kelompok polaroid">
    {#each POLAROID_GROUPS as [id, name] (id)}<button type="button" aria-pressed={group === id} onclick={() => group = id}>{name}</button>{/each}
  </div>
  <div class="film">
    {#each shown as s (s.id)}
      <button type="button" class="frame pick" aria-pressed={p.style === s.id} onclick={() => Object.assign(p, { style: s.id, paper: '', ink: '' })}>
        <canvas width={W * 2} height={H * 2} data-id={s.id} aria-hidden="true"></canvas><span class="name">{s.name}</span>
      </button>
    {/each}
  </div>
</div>

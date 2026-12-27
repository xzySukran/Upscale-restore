<script>
  import { onMount } from 'svelte';
  import { CATEGORIES, EFFECTS, effectById } from '../data/effects.js';
  import { keepAlive } from '../engine/alive.js';
  import { Engine, uniformsFor } from '../engine/engine.js';
  import { compose, STAMP_FORMATS } from '../engine/overlay.js';
  import { prepare } from '../engine/prepare.js';
  import { colorShare } from '../lib/color.js';
  import { newEdit } from '../lib/edit.js';
  import { store } from '../lib/store.svelte.js';
  import EffectColor from './EffectColor.svelte';
  import Slider from './Slider.svelte';

  const COLORS = [['#ff7b00', 'Oranye'], ['#ff3a3a', 'Merah'], ['#f5e642', 'Kuning'], ['#ffffff', 'Putih'], ['#a0ff64', 'Hijau']];
  const POSITIONS = [['bl', 'Kiri bawah'], ['br', 'Kanan bawah'], ['tr', 'Kanan atas']];
  let engine = $state.raw(null), sheet = $state();
  const { item, edit } = $derived(store), scene = $derived(item.scene), fx = $derived(effectById.get(edit.effect));
  const W = 270, H = $derived(item.height > item.width * 1.1 ? 338 : 180);
  const shown = $derived(store.cat === 'suggest'
    ? [{ ...effectById.get('normal'), reason: 'Foto asli' }, ...(scene?.suggestions ?? []).map(s => ({ ...effectById.get(s.id), reason: s.reason }))]
    : store.cat === 'mine' ? store.mine : EFFECTS.filter(f => f.cat === store.cat));
  const seen = $derived(scene && [['sky', 'langit'], ['leaf', 'daun'], ['water', 'air'], ['person', 'orang'], ['building', 'bangunan']]
    .filter(([k]) => scene.share[k] > .02).map(([k, name]) => `${name} ${Math.round(scene.share[k] * 100)}%`).join(', '));

  onMount(() => { const life = keepAlive(() => new Engine(), e => { engine = e; }); return () => life.stop(); });

  // Gambar contoh satu per satu di sela waktu luang supaya halaman tetap lancar.
  $effect(() => {
    if (!engine || !item || !sheet) return;
    const { preview, width, height } = item, list = shown, h = H;
    if (item.kind === 'video' && preview.readyState < 2) return;
    engine.setSource(preview, width, height);
    let i = 0, timer;
    const k = Math.max(W / width, h / height), size = { width: Math.round(width * k), height: Math.round(height * k) };
    const full = new OffscreenCanvas(size.width, size.height), ctx = full.getContext('2d');
    const step = () => {
      const end = performance.now() + 12;
      while (engine && i < list.length && performance.now() < end) {
        const { id, amount, saved } = list[i++], sample = { ...newEdit(), ...saved ? structuredClone(saved) : { effect: id, amount } };
        for (const c of sample.color.list) c.found = colorShare(preview, c.hex, c.range / 360) > .004;
        prepare(engine, item, sample);
        compose(ctx, engine.render(uniformsFor(sample, item.scene), size), sample);
        sheet.querySelector(`canvas[data-fx="${id}"]`)?.getContext('2d').drawImage(full, (W - size.width) / 2, (h - size.height) / 2);
      }
      if (i < list.length) timer = requestAnimationFrame(step);
    };
    timer = requestAnimationFrame(step);
    return () => cancelAnimationFrame(timer);
  });
</script>

<h2>{fx.name}</h2>
{#if fx.id !== 'normal'}
  <Slider label="Intensitas efek" bind:value={edit.amount} min={0} neutral={fx.amount} unit="%" />
  {#if fx.cat !== 'classic'}<label class="toggle"><input type="checkbox" bind:checked={edit.adapt}><span>Sesuaikan efek dengan isi foto</span></label>{/if}
  <EffectColor />
{/if}
{#if fx.stamp}
  <details>
    <summary>Cap tanggal</summary>
    <label class="toggle"><input type="checkbox" bind:checked={edit.stamp.on}><span>Tampilkan</span></label>
    <label class="field">Tanggal <input type="date" bind:value={edit.stamp.date}></label>
    <label class="field">Format <select bind:value={edit.stamp.format}>{#each Object.entries(STAMP_FORMATS) as [id, [name]] (id)}<option value={id}>{name}</option>{/each}</select></label>
    <label class="field">Posisi <select bind:value={edit.stamp.position}>{#each POSITIONS as [id, name] (id)}<option value={id}>{name}</option>{/each}</select></label>
    <label class="field">Warna <select bind:value={edit.stamp.color}>{#each COLORS as [id, name] (id)}<option value={id}>{name}</option>{/each}</select></label>
    <label class="toggle"><input type="checkbox" bind:checked={edit.stamp.time}><span>Tambah jam</span></label>
    <label class="toggle"><input type="checkbox" bind:checked={edit.stamp.glow}><span>Efek menyala</span></label>
  </details>
{/if}
{#if fx.digicam}
  <details>
    <summary>Pengaturan digicam</summary>
    <Slider label="Kekuatan flash" bind:value={edit.digicam.flash} min={0} neutral={40} />
    <Slider label="Lengkung lensa" bind:value={edit.digicam.lens} min={0} neutral={30} />
    {#each [['flare', 'Kilau lensa'], ['noise', 'Noise digital'], ['vignette', 'Tepi gelap'], ['date', 'Cap tanggal merah']] as [key, name] (key)}
      <label class="toggle"><input type="checkbox" bind:checked={edit.digicam[key]}><span>{name}</span></label>
    {/each}
  </details>
{/if}

<div class="sheet" bind:this={sheet}>
  <div class="cats" role="group" aria-label="Kelompok efek">
    {#each CATEGORIES as [id, name] (id)}<button type="button" aria-pressed={store.cat === id} onclick={() => store.cat = id}>{name}</button>{/each}
  </div>
  {#if store.cat === 'suggest'}
    <p class="reading">{item.reading ? 'AI sedang membaca foto…' : scene ? `AI membaca: ${scene.condition}${seen ? `, ${seen}` : ''}.` : 'AI tidak bisa membaca file ini.'}</p>
  {/if}
  <div class="film">
    {#each shown as f (f.id)}
      <div class="cell">
        <button type="button" class="frame" aria-pressed={!f.saved && edit.effect === f.id} onclick={() => store.pick(f)}>
          <canvas width={W} height={H} data-fx={f.id} aria-hidden="true"></canvas>
          <span class="name">{f.name}</span>
          {#if f.reason}<span class="reason">{f.reason}</span>{/if}
          <svg class="pencil" viewBox="0 0 168 112" preserveAspectRatio="none" aria-hidden="true"><path d="M14 58C10 22 58 5 96 7s66 20 61 53-52 47-91 44S11 84 17 50"/></svg>
        </button>
        {#if f.saved}<button type="button" class="forget" aria-label="Hapus efek {f.name}" onclick={() => store.deleteEffect(f.id)}>×</button>{/if}
      </div>
    {/each}
  </div>
  {#if store.cat === 'mine' && !store.mine.length}<p class="reading">Belum ada. Atur foto sesuka Anda, lalu simpan di bawah ini.</p>{/if}
</div>

<details>
  <summary>Simpan edit ini sebagai efek saya</summary>
  <p class="note">Yang disimpan: efek, pengaturan, kurva, color grading, dan warna.</p>
  <form class="savefx" onsubmit={e => { e.preventDefault(); if (store.saveEffect(new FormData(e.currentTarget).get('name'))) { e.currentTarget.reset(); store.cat = 'mine'; } }}>
    <input type="text" name="name" maxlength="40" required placeholder="Nama efek" aria-label="Nama efek">
    <button type="submit" class="quiet">Simpan</button>
  </form>
</details>

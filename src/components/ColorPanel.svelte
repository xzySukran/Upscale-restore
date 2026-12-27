<script>
  import { PALETTE } from '../lib/color.js';
  import { store } from '../lib/store.svelte.js';
  import Slider from './Slider.svelte';
  import TonePad from './TonePad.svelte';

  const { item, edit } = $derived(store), color = $derived(edit.color.list.find(c => c.hex === edit.color.active));
  const nameOf = hex => PALETTE.find(p => p[1] === hex)?.[0] ?? hex;
  const toneOf = c => { const t = Math.round((c.x - c.y) * 50); return t ? `${t > 0 ? 'terang' : 'gelap'} ${Math.abs(t)}%` : 'tidak berubah'; };
</script>

<h2>Warna</h2>
<p class="note">Pilih warna di bawah, atau klik langsung di {item.kind === 'video' ? 'video' : 'foto'}. Tiap warna menyimpan titiknya sendiri.</p>
<div class="palette" role="group" aria-label="Pilihan warna">
  {#each PALETTE as [title, hex] (hex)}
    <button type="button" {title} aria-label={title} aria-pressed={edit.color.active === hex} style:background={hex} onclick={() => store.chooseColor(hex)}></button>
  {/each}
  <label class="any" title="Semua warna">Semua warna<input type="color" value={edit.color.active ?? '#2f9e44'} aria-label="Pilih dari semua warna" onchange={e => store.chooseColor(e.currentTarget.value)}></label>
</div>

{#if color}
  <p class="finding" role="status" style:border-color={color.hex}>
    {#if color.found}<b>{nameOf(color.hex)} ditemukan</b>, sekitar {Math.max(1, Math.round((store.shares[color.hex] ?? 0) * 100))}% gambar. Hanya bagian itu yang diedit.
    {:else}<b>{nameOf(color.hex)} tidak ada di gambar ini.</b> Warnanya dipakai sebagai efek baru untuk seluruh gambar.{/if}
  </p>
  <TonePad bind:x={color.x} bind:y={color.y} color={color.hex} />
  {#if color.found}
    <Slider label="Kekuatan warna ini" bind:value={color.strength} />
    <Slider label="Rentang warna" bind:value={color.range} min={5} max={90} neutral={46} unit="°" />
  {:else}
    <Slider label="Kekuatan efek" bind:value={color.tint} min={0} neutral={45} />
  {/if}
{/if}
{#if edit.color.list.length}
  <h3>Warna yang diedit</h3>
  <ul class="rows">
    {#each edit.color.list as c (c.hex)}
      <li class={{ on: c.hex === edit.color.active }}>
        <button type="button" onclick={() => edit.color.active = c.hex}><span class="chip" style:background={c.hex}></span>{nameOf(c.hex)}<small>{toneOf(c)}</small></button>
        <button type="button" class="x" aria-label="Hapus edit {nameOf(c.hex)}" onclick={() => store.dropColor(c.hex)}>×</button>
      </li>
    {/each}
  </ul>
  {#if edit.color.list.some(c => c.found)}<Slider label="Pudarkan warna lain" bind:value={edit.color.others} min={0} />{/if}
{/if}

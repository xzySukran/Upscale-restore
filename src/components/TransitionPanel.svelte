<script>
  import { TRANSITION_GROUPS, transitionById, TRANSITIONS } from '../data/transitions.js';
  import { newMovie } from '../lib/movie.js';
  import { store } from '../lib/store.svelte.js';
  import FxGrid from './FxGrid.svelte';
  import Slider from './Slider.svelte';

  let { index, play, pictures } = $props();
  const { movie } = $derived(store), clip = $derived(movie.clips[index]), next = $derived(movie.clips[index + 1]);
  let group = $state(transitionById.get(store.movie.clips[index]?.trans.id)?.group ?? 'fade');
  const now = $derived(transitionById.get(clip?.trans.id));
  function pick(t) { clip.trans = { id: t.id, d: t.d }; play(index); }
  const clear = () => { if (clip && next) clip.trans = { id: null, d: .6 }; };
  function everywhere() { for (const c of movie.clips.slice(0, -1)) c.trans = { ...clip.trans }; store.say('Transisi dipasang di semua sambungan'); }
  function shuffle() { for (const c of movie.clips.slice(0, -1)) { const all = TRANSITIONS.filter(t => t.group === group), t = all[Math.floor(Math.random() * all.length)]; c.trans = { id: t.id, d: t.d }; } }

  const blank = id => ({ id, a: 0, b: 1.1, speed: 1, slow: [], in: {}, out: {}, loop: null, trans: { id: null } });
  const movieOf = id => ({ ...newMovie(), clips: [{ ...blank(1), trans: { id, d: transitionById.get(id).d } }, blank(2)] });
  const moment = id => { const d = Math.min(.55, transitionById.get(id).d); return 1.1 - d * .55; };
</script>

<h2>Transisi</h2>
{#if next}
  <p class="note">Sambungan {index + 1} dari {movie.clips.length - 1}. Pilih sambungan lain lewat tombol di antara klip.</p>
  {#if now}
    <Slider label="{now.name}, lama" bind:value={clip.trans.d} min={.1} max={3} step={.1} neutral={now.d} unit=" dtk" />
    <div class="pair"><button type="button" class="quiet" onclick={() => play(index)}>Putar ulang</button><button type="button" class="quiet" onclick={clear}>Hapus</button>{#if movie.clips.length > 2}<button type="button" class="quiet" onclick={everywhere}>Pakai di semua sambungan</button>{/if}</div>
  {/if}
  <button type="button" class="quiet" onclick={shuffle}>Acak dari kelompok ini</button>
{:else}
  <p class="note">Transisi butuh dua klip. Tambah klip lain, atau belah klip ini di alat Klip.</p>
{/if}
<div class="sheet">
  <div class="cats" role="group" aria-label="Kelompok transisi">{#each TRANSITION_GROUPS as [id, name] (id)}<button type="button" aria-pressed={group === id} onclick={() => group = id}>{name}</button>{/each}</div>
  <FxGrid list={TRANSITIONS.filter(t => t.group === group)} selected={clip?.trans.id} pick={t => next ? pick(t) : store.say('Tambah klip kedua dulu.', 'error')} {pictures} {movieOf} {moment} {clear} />
</div>

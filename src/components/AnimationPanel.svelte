<script>
  import { ANIMATION_GROUPS, animationById, ANIMATIONS } from '../data/transitions.js';
  import { newMovie } from '../lib/movie.js';
  import FxGrid from './FxGrid.svelte';
  import Slider from './Slider.svelte';

  let { clip, seg, playRange, pictures } = $props();
  let group = $state('in');
  const chosen = $derived(group === 'loop' ? clip.loop : clip[group].id), now = $derived(animationById.get(chosen));
  function show() { const { start, length } = seg; if (group === 'out') playRange(start + Math.max(0, length - clip.out.d - .5), start + length); else playRange(start, start + Math.min(length, group === 'in' ? clip.in.d + .5 : 2.5)); }
  function pick(a) { if (group === 'loop') clip.loop = clip.loop === a.id ? null : a.id; else clip[group] = { id: a.id, d: a.d }; show(); }
  const clear = () => { if (group === 'loop') clip.loop = null; else clip[group] = { id: null, d: .6 }; };
  const movieOf = id => { const a = animationById.get(id), set = g => ({ id: a.group === g ? id : null, d: a.d }); return { ...newMovie(), clips: [{ id: 1, a: 0, b: 1.6, speed: 1, slow: [], in: set('in'), out: set('out'), loop: a.group === 'loop' ? id : null, trans: { id: null } }] }; };
  const moment = id => ({ in: .16, out: 1.42, loop: .55 })[animationById.get(id).group];
</script>

<h2>Animasi</h2>
{#if now}
  {#if group !== 'loop'}<Slider label="{now.name}, lama" bind:value={clip[group].d} min={.1} max={3} step={.1} neutral={now.d} unit=" dtk" />{/if}
  <div class="pair"><button type="button" class="quiet" onclick={show}>Putar ulang</button><button type="button" class="quiet" onclick={clear}>Hapus {now.name}</button></div>
{:else}<p class="note">Tiap klip bisa punya satu animasi masuk, satu keluar, dan satu yang berulang.</p>{/if}
<div class="sheet">
  <div class="cats" role="group" aria-label="Kelompok animasi">{#each ANIMATION_GROUPS as [id, name] (id)}<button type="button" aria-pressed={group === id} onclick={() => group = id}>{name}{(id === 'loop' ? clip.loop : clip[id].id) ? ', terpasang' : ''}</button>{/each}</div>
  <FxGrid list={ANIMATIONS.filter(a => a.group === group)} selected={chosen} {pick} {pictures} {movieOf} {moment} {clear} />
</div>

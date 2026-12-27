<script>
  import { onMount } from 'svelte';
  import { keepAlive } from '../engine/alive.js';
  import { Mixer } from '../engine/mix.js';
  import { frameState, layout } from '../lib/movie.js';

  /** clear: kembali ke keadaan sebelum efek dipasang. Contoh kecil memakai gambar klip sendiri. Diam di tengah gerak, dan bergerak saat disorot. movieOf(id): film mini untuk contoh itu. */
  let { list, selected, pick, pictures, movieOf, moment, clear } = $props();
  const W = 184, H = 116;
  let grid = $state(), mixer = $state.raw(null), hot = $state(null);
  onMount(() => { const life = keepAlive(() => new Mixer(), m => { mixer = m; }); return () => life.stop(); });

  function draw(id, t) {
    const target = grid?.querySelector(`canvas[data-id="${id}"]`), [a, b] = pictures;
    if (!target || !a || !mixer) return;
    const movie = movieOf(id), st = frameState(movie, layout(movie), t);
    target.getContext('2d').drawImage(mixer.render(st.segA.clip.id === 1 ? a : b, st.segB ? b : null, st, W, H), 0, 0);
  }
  $effect(() => {
    if (!mixer || !grid || !pictures[0]) return;
    const rows = list.map(f => f.id);
    let i = 0, timer;
    const step = () => { const end = performance.now() + 10; while (i < rows.length && performance.now() < end) draw(rows[i], moment(rows[i++])); if (i < rows.length) timer = requestAnimationFrame(step); };
    timer = requestAnimationFrame(step);
    return () => cancelAnimationFrame(timer);
  });
  $effect(() => {
    if (!hot || !mixer || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = hot, movie = movieOf(id), total = layout(movie).total, from = performance.now();
    let timer = requestAnimationFrame(function run(now) { draw(id, ((now - from) / 1000) % total); timer = requestAnimationFrame(run); });
    return () => { cancelAnimationFrame(timer); draw(id, moment(id)); };
  });
</script>

<div class="film" bind:this={grid}>
  <button type="button" class="frame pick none" aria-pressed={!selected} onclick={clear}>
    <svg viewBox="0 0 184 116" aria-hidden="true"><circle cx="92" cy="58" r="27" /><path d="M73 77 111 39" /></svg><span class="name">Tanpa efek</span>
  </button>
  {#each list as f (f.id)}
    <button type="button" class="frame pick" aria-pressed={selected === f.id} onclick={() => pick(f)} onpointerenter={() => hot = f.id} onpointerleave={() => hot = null} onfocus={() => hot = f.id} onblur={() => hot = null}>
      <canvas width={W} height={H} data-id={f.id} aria-hidden="true"></canvas><span class="name">{f.name}</span>
    </button>
  {/each}
</div>

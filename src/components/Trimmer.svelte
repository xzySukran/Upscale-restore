<script>
  import { round } from '../lib/movie.js';
  import { drawStrip } from '../lib/thumbs.js';

  /** Tarik ujungnya untuk memangkas. Kotak jingga = slow motion, bisa digeser dan ditarik juga. */
  let { item, clip, at, onseek } = $props();
  let canvas = $state(), rail = $state();
  const D = $derived(item.duration), pct = s => `${s / D * 100}%`;
  $effect(() => { if (canvas) drawStrip(canvas, item); });

  function drag(e, apply) {
    e.preventDefault(); e.stopPropagation();
    const el = e.currentTarget, r = rail.getBoundingClientRect(), from = e.clientX, start = JSON.parse(JSON.stringify(clip));
    const onmove = m => apply((m.clientX - from) / r.width * D, start), stop = () => { el.removeEventListener('pointermove', onmove); for (const n of ['pointerup', 'pointercancel']) el.removeEventListener(n, stop); };
    el.setPointerCapture(e.pointerId); el.addEventListener('pointermove', onmove);
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, stop);
  }
  export const setA = v => { clip.a = round(Math.max(0, Math.min(clip.b - .2, v))); };
  export const setB = v => { clip.b = round(Math.min(D, Math.max(clip.a + .2, v))); };
  const dragA = e => drag(e, (d, s) => { setA(s.a + d); onseek(clip.a); }), dragB = e => drag(e, (d, s) => { setB(s.b + d); onseek(clip.b - .03); });
  const nudge = (e, set, v) => { const d = { ArrowLeft: -.1, ArrowRight: .1 }[e.key]; if (d) { e.preventDefault(); set(v + d); } };
  const slowDrag = (e, seg, edge) => drag(e, (d, s) => {
    const o = s.slow.find(x => x.id === seg.id), len = o.b - o.a;
    if (edge === 0) { const a = Math.min(D - len, Math.max(0, o.a + d)); seg.a = round(a); seg.b = round(a + len); }
    else if (edge < 0) seg.a = round(Math.max(0, Math.min(seg.b - .3, o.a + d))); else seg.b = round(Math.min(D, Math.max(seg.a + .3, o.b + d)));
  });
  const seek = e => { const r = rail.getBoundingClientRect(); onseek(Math.min(clip.b, Math.max(clip.a, (e.clientX - r.left) / r.width * D))); };
</script>

<div class="trimmer">
  <div class="rail" bind:this={rail} onpointerdown={seek} role="presentation">
    <canvas bind:this={canvas} width="608" height="96" aria-hidden="true"></canvas>
    <span class="cut" style:left="0" style:width={pct(clip.a)}></span><span class="cut" style:left={pct(clip.b)} style:right="0"></span>
    <span class="kept" style:left={pct(clip.a)} style:width={pct(clip.b - clip.a)}></span>
    {#each clip.slow as s (s.id)}
      <span class="slowbox" style:left={pct(s.a)} style:width={pct(s.b - s.a)}>
        <button type="button" class="body" tabindex="-1" aria-label="Geser slow motion" onpointerdown={e => slowDrag(e, s, 0)}>{s.rate}×</button>
        <button type="button" class="edge" tabindex="-1" aria-label="Tarik awal slow motion" onpointerdown={e => slowDrag(e, s, -1)}></button>
        <button type="button" class="edge end" tabindex="-1" aria-label="Tarik akhir slow motion" onpointerdown={e => slowDrag(e, s, 1)}></button>
      </span>
    {/each}
    {#if at != null}<span class="head" style:left={pct(at)}></span>{/if}
    <button type="button" class="hand" style:left={pct(clip.a)} aria-label="Awal video, {clip.a.toFixed(1)} detik. Panah kiri dan kanan untuk menggeser" onpointerdown={dragA} onkeydown={e => nudge(e, setA, clip.a)}></button>
    <button type="button" class="hand end" style:left={pct(clip.b)} aria-label="Akhir video, {clip.b.toFixed(1)} detik. Panah kiri dan kanan untuk menggeser" onpointerdown={dragB} onkeydown={e => nudge(e, setB, clip.b)}></button>
  </div>
</div>

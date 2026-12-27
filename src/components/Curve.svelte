<script>
  import { sample } from '../engine/curve.js';
  import { LINE } from '../lib/edit.js';
  import { store } from '../lib/store.svelte.js';

  const CHANNELS = [['rgb', 'RGB', '#1d1d1b'], ['r', 'Merah', '#c22219'], ['g', 'Hijau', '#26773a'], ['b', 'Biru', '#2456d6']];
  const PRESETS = { 'Kurva S': [[0, 0], [.25, .18], [.75, .83], [1, 1]], Pudar: [[0, .1], [.3, .3], [1, .94]], Terang: [[0, 0], [.5, .62], [1, 1]], Gelap: [[0, 0], [.5, .38], [1, 1]] };
  let channel = $state('rgb'), active = $state(-1), svg;
  const points = $derived(store.edit.curve[channel]), ink = $derived(CHANNELS.find(c => c[0] === channel)[2]);
  const line = $derived('M' + Array.from(sample(points, 65), (v, i) => `${i * 4} ${(256 - Math.min(1, Math.max(0, v)) * 256).toFixed(1)}`).join('L'));
  const clamp = v => Math.min(1, Math.max(0, v));

  const at = e => { const r = svg.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width), clamp(1 - (e.clientY - r.top) / r.height)]; };
  function place(i, [x, y]) {
    const last = points.length - 1, lo = i ? points[i - 1][0] + .02 : 0, hi = i < last ? points[i + 1][0] - .02 : 1;
    points[i] = [i === 0 ? Math.min(x, hi) : i === last ? Math.max(x, lo) : Math.min(hi, Math.max(lo, x)), y];
  }
  function down(e) {
    const p = at(e), r = svg.getBoundingClientRect();
    let i = points.findIndex(q => Math.hypot((q[0] - p[0]) * r.width, (q[1] - p[1]) * r.height) < 16);
    if (i < 0) {
      if (points.length >= 12) return;
      i = points.findIndex(q => q[0] > p[0]);
      if (i < 1) i = i === 0 ? 0 : points.length - 1;
      else if (p[0] - points[i - 1][0] > .03 && points[i][0] - p[0] > .03) points.splice(i, 0, p);
    }
    active = i;
    svg.setPointerCapture(e.pointerId);
  }
  const drop = i => { if (i > 0 && i < points.length - 1) { points.splice(i, 1); active = -1; } };
  function key(e, i) {
    const d = { ArrowUp: [0, .01], ArrowDown: [0, -.01], ArrowLeft: [-.01, 0], ArrowRight: [.01, 0] }[e.key];
    if (d) place(i, [clamp(points[i][0] + d[0]), clamp(points[i][1] + d[1])]);
    else if (e.key === 'Delete' || e.key === 'Backspace') drop(i); else return;
    e.preventDefault();
  }
</script>

<div class="segments" role="group" aria-label="Kanal kurva">
  {#each CHANNELS as [id, name] (id)}<button type="button" aria-pressed={channel === id} onclick={() => { channel = id; active = -1; }}>{name}</button>{/each}
</div>
<svg class="curve" viewBox="-6 -6 268 268" bind:this={svg} role="group" aria-label="Kurva nada, klik untuk menambah titik" onpointerdown={down} onpointermove={e => { if (e.buttons && active >= 0) place(active, at(e)); }}>
  <path class="grid" d="M0 64H256M0 128H256M0 192H256M64 0V256M128 0V256M192 0V256M0 256L256 0M0 0H256V256H0Z" />
  <path d={line} stroke={ink} />
  {#each points as [x, y], i (i)}
    <circle cx={x * 256} cy={256 - y * 256} r="6" fill={ink} role="slider" tabindex="0" aria-label="Titik {i + 1}" aria-valuemin="0" aria-valuemax="255" aria-valuenow={Math.round(y * 255)} onkeydown={e => key(e, i)} ondblclick={() => drop(i)} />
  {/each}
</svg>
<div class="chips">{#each Object.entries(PRESETS) as [name, p] (name)}<button type="button" onclick={() => store.edit.curve[channel] = structuredClone(p)}>{name}</button>{/each}<button type="button" onclick={() => store.edit.curve[channel] = LINE()}>Lurus</button></div>
<p class="note">Klik garis untuk menambah titik, geser untuk mengubah, klik dua kali untuk menghapus.</p>

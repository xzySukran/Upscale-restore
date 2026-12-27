<script>
  import { store } from '../lib/store.svelte.js';
  const path = bins => {
    const top = Math.max(1, ...bins.slice(1, 63)) ;
    return `M0 48${bins.map((v, i) => `L${i * 4 + 2} ${(48 - Math.min(1, v / top) ** .6 * 46).toFixed(1)}`).join('')}L256 48Z`;
  };
</script>
<svg class="histogram" viewBox="0 0 256 48" preserveAspectRatio="none" role="img" aria-label="Histogram gambar">
  {#if store.histogram}{#each ['#e5484d', '#46a758', '#3e8ef7'] as color, k (color)}<path d={path(store.histogram[k])} fill={color} />{/each}{/if}
</svg>

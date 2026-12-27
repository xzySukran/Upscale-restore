<script module>
  import AdjustPanel from './AdjustPanel.svelte';
  import BrushPanel from './BrushPanel.svelte';
  import ColorPanel from './ColorPanel.svelte';
  import CropPanel from './CropPanel.svelte';
  import EffectPanel from './EffectPanel.svelte';
  import ExportPanel from './ExportPanel.svelte';
  import HealPanel from './HealPanel.svelte';
  import LayerPanel from './LayerPanel.svelte';
  import LightPanel from './LightPanel.svelte';
  import ObjectPanel from './ObjectPanel.svelte';
  import PolaroidPanel from './PolaroidPanel.svelte';

  /** id, nama, tombol pintas, panel, khusus foto */
  export const TOOLS = [
    ['effects', 'Efek', 'E', EffectPanel], ['adjust', 'Atur', 'A', AdjustPanel], ['crop', 'Potong', 'C', CropPanel, true], ['brush', 'Kuas', 'B', BrushPanel, true],
    ['heal', 'Noda', 'J', HealPanel, true], ['color', 'Warna', 'W', ColorPanel], ['light', 'Matahari', 'M', LightPanel], ['object', 'Objek', 'O', ObjectPanel, true],
    ['layers', 'Layer', 'T', LayerPanel], ['polaroid', 'Polaroid', 'P', PolaroidPanel], ['export', 'Export', 'X', ExportPanel],
  ];
</script>

<script>
  import { store } from '../lib/store.svelte.js';
  import Histogram from './Histogram.svelte';
  import Icon from './Icon.svelte';

  const { item, past } = $derived(store), video = $derived(item.kind === 'video');
  const list = $derived(TOOLS.filter(t => !(video && t[4])));
  const Panel = $derived((list.find(t => t[0] === store.tool) ?? list[0])[3]);
  $effect(() => { if (!list.some(t => t[0] === store.tool)) store.tool = 'effects'; });
</script>

<div class="toolbar" role="toolbar" aria-label="Alat" aria-orientation="vertical">
  {#each list as [id, name, key] (id)}
    <button type="button" aria-pressed={store.tool === id} title="{name} ({key})" onclick={() => store.tool = id}><Icon name={id} />{name}</button>
  {/each}
</div>
<aside class="tools" aria-label="Pengaturan alat">
  <Histogram />
  {#key store.tool}<div class="panel"><Panel /></div>{/key}
  <details class="history">
    <summary>Riwayat, {past?.at ?? 0} langkah</summary>
    <ol>
      {#each past?.list ?? [] as step, i (i)}<li class={{ off: i > past.at }}><button type="button" aria-current={i === past.at ? 'step' : undefined} onclick={() => store.jump(i)}>{step.label}</button></li>{/each}
    </ol>
  </details>
</aside>

<script>
  import { insideRotated } from '../lib/ops.js';
  import { store } from '../lib/store.svelte.js';
  import Slider from './Slider.svelte';

  const RATIOS = [['Bebas', 0], ['Asli', -1], ['1:1', 1], ['4:5', 4 / 5], ['3:4', 3 / 4], ['9:16', 9 / 16], ['16:9', 16 / 9], ['3:2', 3 / 2]];
  const { item, crop } = $derived(store);
  const ratioOf = r => r === -1 ? item.width / item.height : r;

  function setRatio(value) {
    crop.ratio = ratioOf(value);
    if (!crop.ratio) return;
    const k = crop.ratio * item.height / item.width;     // rasio dalam satuan 0..1
    const [w, h] = k > 1 ? [1, 1 / k] : [k, 1];
    fit({ x: (1 - w) / 2, y: (1 - h) / 2, w, h });
  }
  const fit = rect => Object.assign(crop, insideRotated(rect, crop.angle, item.width, item.height));
  function tilt(angle) { crop.angle = angle; crop.ratio ? setRatio(crop.ratio) : fit({ x: 0, y: 0, w: 1, h: 1 }); }
  async function apply() {
    const { x, y, w, h, angle } = crop;
    if (w > .999 && h > .999 && !angle) return;
    await store.addOp({ type: 'crop', x, y, w, h, angle });
    store.resetCrop();
  }
</script>

<h2>Potong dan putar</h2>
<div class="chips" role="group" aria-label="Rasio">{#each RATIOS as [name, r] (name)}<button type="button" aria-pressed={crop.ratio === ratioOf(r)} onclick={() => setRatio(r)}>{name}</button>{/each}</div>
<Slider label="Luruskan" bind:value={() => crop.angle, tilt} min={-45} max={45} step={.5} unit="°" />
<Slider label="Besar potongan" bind:value={() => Math.round(Math.max(crop.w, crop.h) * 100), v => { const k = v / 100 / Math.max(crop.w, crop.h), cx = crop.x + crop.w / 2, cy = crop.y + crop.h / 2, w = Math.min(1, crop.w * k), h = Math.min(1, crop.h * k); fit({ x: Math.min(1 - w, Math.max(0, cx - w / 2)), y: Math.min(1 - h, Math.max(0, cy - h / 2)), w, h }); }} min={10} neutral={100} unit="%" />
<p class="note">Hasil: {Math.round(item.width * crop.w)} × {Math.round(item.height * crop.h)} px. Geser kotak atau sudutnya di foto.</p>
<button type="button" class="primary" onclick={apply}>Terapkan potongan</button>
<h3>Arah</h3>
<div class="pair">
  <button type="button" class="quiet" onclick={() => store.addOp({ type: 'turn', dir: -1 })}>Putar kiri</button>
  <button type="button" class="quiet" onclick={() => store.addOp({ type: 'turn', dir: 1 })}>Putar kanan</button>
  <button type="button" class="quiet" onclick={() => store.addOp({ type: 'flip' })}>Cerminkan</button>
</div>

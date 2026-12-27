<script>
  import { newEdit } from '../lib/edit.js';
  import { store } from '../lib/store.svelte.js';
  import Curve from './Curve.svelte';
  import Slider from './Slider.svelte';

  const GROUPS = [
    ['Cahaya', [['brightness', 'Kecerahan'], ['contrast', 'Kontras'], ['highlights', 'Highlights'], ['shadows', 'Shadows'], ['whites', 'Putih'], ['blacks', 'Hitam']]],
    ['Warna', [['temperature', 'Suhu warna', 'linear-gradient(90deg,#3d7fd6,#ddd,#e59a2e)'], ['tint', 'Tint', 'linear-gradient(90deg,#3aa352,#ddd,#c743b5)'], ['saturation', 'Saturasi'], ['vibrance', 'Vibrance']]],
    ['Detail', [['clarity', 'Ketegasan'], ['sharpen', 'Pertajam', , 0], ['denoise', 'Kurangi noise', , 0], ['grain', 'Grain', , 0], ['vignette', 'Vignette', , 0]]],
  ];
  const GRADES = [['shadows', 'Bagian gelap'], ['mids', 'Bagian tengah'], ['highlights', 'Bagian terang']];
  const RAINBOW = 'linear-gradient(90deg,red,#ff0,lime,cyan,blue,magenta,red)';
  const { edit } = $derived(store);
  const touched = keys => keys.some(([k]) => edit.adjust[k]);
</script>

<h2>Atur</h2>
{#each GROUPS as [title, keys], i (title)}
  <details open={i < 2}>
    <summary class={{ dot: touched(keys) }}>{title}</summary>
    {#each keys as [key, label, track, min = -100] (key)}<Slider {label} {track} {min} bind:value={edit.adjust[key]} />{/each}
  </details>
{/each}
<details><summary>Kurva nada</summary><Curve /></details>
<details>
  <summary class={{ dot: GRADES.some(([k]) => edit.grade[k].sat) }}>Color grading</summary>
  {#each GRADES as [key, label] (key)}
    <p class="swatchline"><span style:background="hsl({edit.grade[key].hue} {edit.grade[key].sat}% 50%)"></span>{label}</p>
    <Slider label="Warna" bind:value={edit.grade[key].hue} min={0} max={360} neutral={newEdit().grade[key].hue} unit="°" track={RAINBOW} />
    <Slider label="Kekuatan" bind:value={edit.grade[key].sat} min={0} />
  {/each}
</details>
<button type="button" class="quiet" onclick={() => { const { adjust, curve, grade } = newEdit(); Object.assign(edit, { adjust, curve, grade }); }}>Reset pengaturan ini</button>

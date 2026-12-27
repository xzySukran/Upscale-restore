<script>
  import { effectById } from '../data/effects.js';
  import { store } from '../lib/store.svelte.js';
  import { COLORS, NUMBERS, readTweak, TINTS } from '../lib/tweak.js';
  import Slider from './Slider.svelte';

  const RAINBOW = 'linear-gradient(90deg,red,#ff0,lime,cyan,blue,magenta,red)';
  const { edit } = $derived(store), look = $derived(effectById.get(edit.effect).look), tweak = $derived(edit.tweak);
  const read = (key, from = tweak) => readTweak(look, from, key);
  const setTint = (key, part, value) => edit.tweak[key] = { ...read(key), [part]: value };
</script>

<details>
  <summary class={{ dot: Object.keys(tweak).length }}>Edit warna efek ini</summary>
  {#each TINTS as [key, label] (key)}
    <p class="swatchline"><span style:background="hsl({read(key).hue} {Math.min(100, read(key).sat * 2)}% 50%)"></span>{label}</p>
    <Slider label="Warna" bind:value={() => read(key).hue, v => setTint(key, 'hue', v)} min={0} max={360} neutral={read(key, {}).hue} unit="°" track={RAINBOW} />
    <Slider label="Kekuatan" bind:value={() => read(key).sat, v => setTint(key, 'sat', v)} min={0} neutral={read(key, {}).sat} />
  {/each}
  {#each NUMBERS as [key, label, min, max] (key)}
    <Slider {label} {min} {max} bind:value={() => read(key), v => edit.tweak[key] = v} neutral={read(key, {})} />
    {#each COLORS.filter(c => c[2] === key && read(key) > 0) as [color, name] (color)}
      <label class="field wide">Warna {name.toLowerCase()} <input type="color" value={read(color)} oninput={e => edit.tweak[color] = e.currentTarget.value}></label>
    {/each}
  {/each}
  <button type="button" class="quiet" disabled={!Object.keys(tweak).length} onclick={() => edit.tweak = {}}>Kembalikan warna asli efek</button>
</details>

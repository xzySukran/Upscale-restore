<script>
  import { COUNTS, LAYOUTS, SEAMLESS } from '../data/layouts.js';
  import { cropOf, cutPages, drawCollage, planCollage, RATIOS, SEAM_RATIOS, slotBox } from '../lib/collage.js';
  import { encodeCanvas, renderImage } from '../lib/exportImage.js';
  import { download, readableSize } from '../lib/media.js';
  import { fitPicture, zip } from '../lib/share.js';
  import { store } from '../lib/store.svelte.js';
  import Slider from './Slider.svelte';
  import Social from './Social.svelte';

  let { pick } = $props();
  const c = store.collage;
  let canvas = $state(), box = $state({ width: 0, height: 0 }), count = $state('4'), selected = $state(null);

  // Foto dirender sekali dengan hasil edit masing-masing, lalu dipakai ulang selama edit-nya sama.
  const kept = new Map();
  const sources = $derived.by(() => [
    ...store.items.filter(i => i.kind === 'image').map(i => {
      const edit = $state.snapshot(store.edits[i.id]), key = JSON.stringify([edit, i.width, i.height, i.reading]), src = `i${i.id}`;
      if (kept.get(src)?.key !== key) kept.set(src, { key, picture: renderImage(i, edit, Math.min(2160, Math.max(i.width, i.height))) });
      return { src, name: i.name, picture: kept.get(src).picture };
    }),
    ...store.collection,
  ]);
  const plan = $derived(planCollage(c)), shown = $derived(LAYOUTS.filter(l => count === 'Bebas' ? l.id[0] === 'f' : l.id.startsWith(`g${count}-`)));
  /** Slot yang belum diisi mengambil foto editor yang belum terpakai. src null = sengaja dikosongkan. */
  const filled = $derived.by(() => {
    const used = new Set(plan.slots.map((_, i) => c.slots[i]?.src)), spare = sources.filter(s => !used.has(s.src));
    return plan.slots.map((_, i) => {
      const put = c.slots[i], own = put && sources.find(s => s.src === put.src), s = own ?? (put?.src === null ? null : spare.shift());
      return s ? { ...s, put } : null;
    });
  });
  const missing = $derived(filled.filter(f => !f).length);
  const fit = $derived(Math.max(.02, Math.min(c.mode === 'single' ? box.width / plan.width : box.width / (plan.width / plan.pages * Math.min(plan.pages, 2.6)), (box.height - (c.mode === 'single' ? 0 : 18)) / plan.height))), dpr = Math.min(2, devicePixelRatio || 1);
  $effect(() => { if (canvas && box.width) drawCollage(canvas, plan, c, filled, Math.min(1.4, fit * dpr, 9000 / plan.width)); });
  $effect(() => { if (selected != null && selected >= plan.slots.length) selected = null; });

  const own = i => (c.slots[i] = { src: filled[i].src, x: .5, y: .5, zoom: 100, ...c.slots[i] });
  function ask(i) { store.slot = i; pick(); }
  function drag(e, i) {
    selected = i;
    if (!filled[i]) return;
    const el = e.currentTarget, from = [e.clientX, e.clientY], pic = filled[i].picture, b = slotBox(plan.slots[i], plan, c, fit), q = cropOf(pic, b, c.slots[i]), start = [(q.x + q.w / 2) / pic.width, (q.y + q.h / 2) / pic.height];
    const a = -(plan.slots[i].turn ?? 0) * Math.PI / 180, lim = (v, half) => Math.min(1 - half, Math.max(half, v));
    const move = m => {
      const dx = m.clientX - from[0], dy = m.clientY - from[1];
      if (Math.hypot(dx, dy) < 3) return;
      Object.assign(own(i), { x: lim(start[0] - (dx * Math.cos(a) - dy * Math.sin(a)) * q.w / b.w / pic.width, q.w / pic.width / 2), y: lim(start[1] - (dx * Math.sin(a) + dy * Math.cos(a)) * q.h / b.h / pic.height, q.h / pic.height / 2) });
    }, stop = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', stop); el.removeEventListener('pointercancel', stop); };
    el.setPointerCapture(e.pointerId); el.addEventListener('pointermove', move); el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop);
  }
  /** Pilih foto lain untuk slot ini. Foto yang sudah ada di slot lain bertukar tempat. */
  function assign(i, src) {
    const j = filled.findIndex(f => f?.src === src), old = filled[i]?.src ?? null;
    for (const [n, f] of filled.entries()) if (f && !c.slots[n]) own(n);
    c.slots[i] = { src, x: .5, y: .5, zoom: 100 };
    if (j >= 0 && j !== i) c.slots[j] = { src: old, x: .5, y: .5, zoom: 100 };
  }
  const clean = () => { c.slots = {}; selected = null; };

  const render = k => { const out = document.createElement('canvas'); drawCollage(out, plan, c, filled, k, false); return out; };
  const make = (target, how, back) => store.run('Menyiapkan kolase', async () => {
    const list = c.mode === 'single' ? [fitPicture(render(2), target, how, back)] : cutPages(render(1), plan.pages);
    return Promise.all(list.map(async (p, i) => new File([await encodeCanvas(p, 'jpg', .95)], `kolase-${c.mode === 'single' ? target.id : 'sambung'}-${i + 1}.jpg`, { type: 'image/jpeg' })));
  });
  const save = format => store.run('Menyimpan kolase', async () => {
    const list = await Promise.all(cutPages(render(2), plan.pages).map(async (p, i) => new File([await encodeCanvas(p, format)], `kolase-${i + 1}.${format}`)));
    const blob = list.length > 1 ? await zip(list) : list[0];
    download(blob, list.length > 1 ? 'kolase-sambung.zip' : `kolase.${format}`);
    store.say(`Kolase tersimpan, ${readableSize(blob.size)}`);
  });
  const stamp = $derived(JSON.stringify([c, filled.map(f => [f?.src, kept.get(f?.src)?.key.length])]));
  const icon = $derived(new Map(SEAMLESS.map(s => [s.id, s.slots(3)])));
</script>

<main class="collage">
  <h1 class="hidden">Kolase</h1>
  <div class="surface" bind:contentRect={null, r => { if (r) box = { width: r.width, height: r.height }; }}>
    <div class={['board', c.mode]}>
      <div class="sheetarea" style:width="{plan.width * fit}px" style:height="{plan.height * fit}px">
        <canvas bind:this={canvas} aria-label="Pratinjau kolase"></canvas>
        {#each plan.slots as s, i (i)}
          {const b = $derived(slotBox(s, plan, c, fit))}
          <button type="button" class={['slot', !filled[i] && 'vacant']} aria-pressed={selected === i} style:left="{b.x}px" style:top="{b.y}px" style:width="{b.w}px" style:height="{b.h}px" style:rotate="{s.turn ?? 0}deg"
            style:clip-path={Array.isArray(s.shape) ? `polygon(${s.shape.map(([x, y]) => `${x * 100}% ${y * 100}%`).join(',')})` : s.shape === 'circle' ? `circle(${Math.min(b.w, b.h) / 2}px)` : null}
            aria-label={filled[i] ? `Foto ${i + 1}: ${filled[i].name}. Geser untuk mengatur posisinya` : `Tambah foto ke slot ${i + 1}`} onpointerdown={e => drag(e, i)} onclick={() => { selected = i; if (!filled[i]) ask(i); }}>{#if !filled[i]}<span>+</span>{/if}</button>
        {/each}
        {#each { length: plan.pages - 1 } as _, i (i)}<span class="fold" style:left="{(i + 1) / plan.pages * 100}%"></span>{/each}
      </div>
    </div>
  </div>
  <aside class="tools panel" aria-label="Pengaturan kolase">
    <div class="segments" role="group" aria-label="Jenis kolase">
      <button type="button" aria-pressed={c.mode === 'single'} onclick={() => { c.mode = 'single'; clean(); }}>Satu gambar</button><button type="button" aria-pressed={c.mode === 'seam'} onclick={() => { c.mode = 'seam'; clean(); }}>Menyambung</button>
    </div>
    <p class="note">{missing ? `${missing} slot kosong. Tekan + di gambar untuk mengunggah foto.` : 'Geser foto di gambar untuk mengatur posisinya. Tekan foto untuk menggantinya.'}</p>

    {#if selected != null}
      <fieldset>
        <legend>Slot {selected + 1}</legend>
        {#if sources.length}<label class="field">Foto <select value={filled[selected]?.src ?? ''} onchange={e => assign(selected, e.currentTarget.value)}>{#if !filled[selected]}<option value="" disabled>Pilih foto</option>{/if}{#each sources as s (s.src)}<option value={s.src}>{s.name}</option>{/each}</select></label>{/if}
        {#if filled[selected]}<Slider label="Perbesar" bind:value={() => c.slots[selected]?.zoom ?? 100, v => { own(selected).zoom = v; }} min={100} max={400} neutral={100} unit="%" />{/if}
        <div class="pair"><button type="button" class="quiet" onclick={() => ask(selected)}>Unggah foto</button>{#if filled[selected]}<button type="button" class="quiet" onclick={() => c.slots[selected] = { src: null }}>Kosongkan</button>{/if}</div>
      </fieldset>
    {/if}

    {#if c.mode === 'single'}
      <h2>Susunan</h2>
      <div class="chips" role="group" aria-label="Jumlah foto">{#each COUNTS as n (n)}<button type="button" aria-pressed={count === n} onclick={() => count = n}>{n}</button>{/each}</div>
      <div class="layouts" role="group" aria-label="Susunan">
        {#each shown as l (l.id)}
          <button type="button" aria-pressed={c.layout === l.id} aria-label={l.name} title={l.name} onclick={() => { c.layout = l.id; selected = null; }}>
            <svg viewBox="0 0 48 56" aria-hidden="true">{#each l.slots as s, i (i)}<g transform="rotate({s.turn ?? 0} {(s.x + s.w / 2) * 48} {(s.y + s.h / 2) * 56})">{#if s.shape === 'circle'}<circle class:edge={s.edge} cx={(s.x + s.w / 2) * 48} cy={(s.y + s.h / 2) * 56} r={Math.min(s.w * 48, s.h * 56) / 2 - 1} />{:else if s.shape}<polygon points={s.shape.map(([x, y]) => `${(s.x + x * s.w) * 48},${(s.y + y * s.h) * 56}`).join(' ')} class="edge" />{:else}<rect class:edge={s.edge} x={s.x * 48 + 1} y={s.y * 56 + 1} width={Math.max(1, s.w * 48 - 2)} height={Math.max(1, s.h * 56 - 2)} />{/if}</g>{/each}</svg>
          </button>
        {/each}
      </div>
      <label class="field">Bentuk <select bind:value={c.ratio}>{#each Object.keys(RATIOS) as r (r)}<option value={r}>{r}</option>{/each}</select></label>
    {:else}
      <h2>Susunan menyambung</h2>
      <div class="layouts wide" role="group" aria-label="Susunan menyambung">
        {#each SEAMLESS as l (l.id)}
          <button type="button" aria-pressed={c.seam === l.id} onclick={() => { c.seam = l.id; clean(); }}><svg viewBox="0 0 132 55" aria-hidden="true">{#each icon.get(l.id) as s, i (i)}<g transform="rotate({s.turn ?? 0} {(s.x + s.w / 2) * 44} {(s.y + s.h / 2) * 55})">{#if s.shape === 'circle'}<circle class:edge={s.edge} cx={(s.x + s.w / 2) * 44} cy={(s.y + s.h / 2) * 55} r={Math.min(s.w * 44, s.h * 55) / 2} />{:else if s.shape}<polygon class="edge" points={s.shape.map(([x, y]) => `${(s.x + x * s.w) * 44},${(s.y + y * s.h) * 55}`).join(' ')} />{:else}<rect class:faint={s.full} class:edge={s.edge} x={s.x * 44 + 1} y={s.y * 55 + 1} width={s.w * 44 - 2} height={s.h * 55 - 2} />{/if}</g>{/each}<path d="M44 0V55M88 0V55" /></svg>{l.name}</button>
        {/each}
      </div>
      <label class="field">Untuk <select bind:value={c.seamRatio}>{#each Object.entries(SEAM_RATIOS) as [id, name] (id)}<option value={id}>{name}</option>{/each}</select></label>
      <Slider label="Jumlah halaman" bind:value={c.pages} min={2} max={10} neutral={3} />
      <p class="note">Garis putus-putus adalah batas halaman. Unggah hasilnya berurutan dalam satu postingan, dan fotonya tersambung saat digeser.</p>
    {/if}
    <Slider label="Celah" bind:value={c.gap} min={0} max={80} step={2} neutral={12} unit="px" />
    <Slider label="Sudut bulat" bind:value={c.round} min={0} neutral={0} unit="%" />
    <label class="field">Latar <input type="color" bind:value={c.back}></label>

    <h2>Export</h2>
    <Social own={plan} fixed={c.mode === 'single' ? null : { width: plan.width / plan.pages, height: plan.height }} {make} {stamp} />
    <div class="pair"><button type="button" class="quiet" disabled={!!store.job} onclick={() => save('jpg')}>JPG besar</button><button type="button" class="quiet" disabled={!!store.job} onclick={() => save('png')}>PNG besar</button></div>
  </aside>
</main>

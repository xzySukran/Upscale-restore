<script>
  import { onMount, tick, untrack } from 'svelte';
  import { drawStroke, paintMasks } from '../engine/brush.js';
  import { keepAlive, strain } from '../engine/alive.js';
  import { Engine, uniformsFor } from '../engine/engine.js';
  import { layerBox } from '../engine/layers.js';
  import { compose } from '../engine/overlay.js';
  import { loadHand, outSize, photoSize, present, slide } from '../engine/polaroid.js';
  import { prepare } from '../engine/prepare.js';
  import { untouched } from '../lib/edit.js';
  import { Full, isFullKey } from '../lib/full.svelte.js';
  import { colorShare, sampleColor } from '../lib/color.js';
  import { objectAt } from '../lib/objects.js';
  import { findPatch, insideRotated } from '../lib/ops.js';
  import { isPhone, Pace, shrinker } from '../lib/pace.js';
  import { store } from '../lib/store.svelte.js';
  import Icon from './Icon.svelte';

  const MAX_PIXELS = isPhone ? 4e6 : 12e6;
  let calm = $state(strain.level), life, revived = false;
  let viewer = $state(), canvas = $state(), scroller = $state(), box = $state({ width: 0, height: 0 });
  let split = $state(50), compare = $state(false), playing = $state(false), zoom = $state(1);
  let engine = $state.raw(null), failure = $state(''), frame = 0, ready = 0;
  let cursor = $state(null), action = null, live = null, space = $state(false);

  const wide = new Full();
  const { item, edit, brush, heal, crop } = $derived(store), tool = $derived(wide.on ? 'preview' : store.tool);   // layar penuh hanya untuk melihat
  const short = $derived(item ? Math.min(item.width, item.height) : 1);
  // Alat yang menggambar di atas foto (kuas, potong, layer) memakai foto tanpa bingkai, jadi titiknya selalu tepat.
  const framed = $derived(!!edit?.polaroid.style && ['effects', 'adjust', 'polaroid', 'export', 'preview'].includes(tool));
  const shape = $derived(framed ? outSize(item, edit) : { width: item.width, height: item.height });
  const fit = $derived(item ? Math.max(.001, Math.min(box.width / shape.width, box.height / shape.height)) : 1);
  const view = $derived({ width: Math.max(1, Math.round(shape.width * fit * zoom)), height: Math.max(1, Math.round(shape.height * fit * zoom)) });
  // Video tanpa editan diputar langsung oleh browser. Mesin efek baru dipakai setelah ada yang diubah.
  const direct = $derived(item?.kind === 'video' && playing && !compare && untouched(edit));
  const pace = new Pace(), shrink = shrinker();
  let sharp = $state(pace.scale);   // ketajaman pratinjau selama video diputar
  /** Piksel kanvas = piksel layar, jadi pratinjau tidak pernah diregangkan browser. */
  const paper = $derived.by(() => {
    const dpr = Math.min(3, devicePixelRatio || 1), k = Math.min(1, Math.sqrt((item?.kind === 'video' ? 2.2e6 : MAX_PIXELS) / 2 ** calm / (view.width * view.height * dpr * dpr))) * (playing ? sharp : 1);
    return { width: Math.round(view.width * dpr * k), height: Math.round(view.height * dpr * k) };
  });
  const percent = $derived(Math.round(view.width / shape.width * (devicePixelRatio || 1) * 100));
  const object = $derived(tool === 'object' ? item.scene?.objects[edit.object] : null);
  const layer = $derived(tool === 'layers' ? edit.layers.find(l => l.id === store.layerId && l.on) : null);
  const layerSize = $derived(layer ? layerBox($state.snapshot(layer), Math.min(view.width, view.height)) : null);
  const drawing = $derived(tool === 'brush' || tool === 'heal');
  const cursorSize = $derived((tool === 'brush' ? brush.size / 100 : heal.size / 100) * Math.min(view.width, view.height));

  onMount(() => {
    life = keepAlive(() => new Engine(), e => { shownItem = null; if (!e) revived = item?.kind === 'video' && item.source.paused; calm = strain.level; failure = ''; engine = e; }, () => { failure = 'Memori perangkat penuh, jadi pratinjau berhenti. Hasil edit Anda aman. Tutup aplikasi lain, lalu tekan Coba lagi.'; });
    return () => { wide.close(); cancelAnimationFrame(frame); life.stop(); };
  });

  function paint() {
    if (!engine || !item || !edit || !canvas || !ready) return;
    const { width, height } = paper;
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    const at = compare ? split / 100 : 0, seed = item.kind === 'video' ? Math.floor(item.source.currentTime * 24) % 240 : 0;
    const uniforms = uniformsFor(edit, item.scene);
    present(canvas.getContext('2d'), item, framed ? $state.snapshot(edit) : {}, (ctx, w, h, inside = x => x) => {
      const cut = at ? Math.min(1, Math.max(0, inside(at))) : 0;
      compose(ctx, engine.render(uniforms, { width: w, height: h, seed, split: cut }), edit, cut);
    });
    measure();
  }
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); };

  // Histogram dari hasil akhir, paling banyak 5 kali per detik.
  const tiny = new OffscreenCanvas(160, 120).getContext('2d', { willReadFrequently: true });
  const narrow = matchMedia('(max-width: 860px)');
  let measured = 0, later;
  function measure() {
    clearTimeout(later);
    if (narrow.matches) return;   // di layar kecil histogramnya tidak tampil
    if (performance.now() - measured < (playing ? 700 : 200)) { later = setTimeout(measure, 200); return; }
    if (!canvas) return;
    measured = performance.now();
    tiny.drawImage(canvas, 0, 0, 160, 120);
    const { data } = tiny.getImageData(0, 0, 160, 120), bins = [0, 1, 2].map(() => new Array(64).fill(0));
    for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) bins[k][data[i + k] >> 2]++;
    store.histogram = bins;
  }

  // Sumber gambar. Foto dikecilkan dengan kualitas tinggi tepat ke ukuran kanvas, jadi tetap tajam.
  $effect(() => {
    if (!engine || !item) return;
    const { source, preview, kind, width, height } = item;
    if (kind === 'image') {
      const { width: w, height: h } = framed ? photoSize(item, $state.snapshot(edit), paper.width, paper.height, 4096) : paper;
      let stale = false;
      if (untrack(() => shownItem !== preview)) { engine.setSource(preview, width, height); shownItem = preview; ready = 1; schedule(); }
      const timer = setTimeout(async () => {
        const from = w > preview.width ? source : preview;
        if (w >= from.width) { engine?.setSource(from, width, height); schedule(); return; }
        const sharp = await createImageBitmap(from, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }).catch(() => null);
        if (sharp && !stale) { engine?.setSource(sharp, width, height); schedule(); }
        sharp?.close();
      }, 60);
      return () => { stale = true; clearTimeout(timer); };
    }
    let alive = true, handle;
    shownItem = source; ready = 1;
    let shown = 0, painted = 0;
    source.className = 'raw';
    canvas.before(source);
    const load = () => {
      const { width: w, height: h } = untrack(() => framed ? photoSize(item, $state.snapshot(edit), paper.width, paper.height, 4096) : paper);
      engine?.setSource(shrink(source, Math.max(w, h)), width, height);
    };
    const next = (now, meta) => {
      if (!alive) return;
      if (source.readyState >= 2) {
        // Browser menghitung frame yang lewat. Lebih dari satu sejak terakhir berarti pratinjau tidak terkejar.
        if (meta && !source.paused && shown && pace.frame(meta.presentedFrames - shown > 1)) sharp = pace.scale;
        shown = meta?.presentedFrames ?? 0;
        if (!untrack(() => direct)) { load(); schedule(); }
        else if (!narrow.matches && now - painted > 1000) { painted = now; load(); schedule(); }   // untuk histogram
      }
      handle = source.requestVideoFrameCallback(next);
    };
    next();
    refresh = () => { if (alive && source.readyState >= 2) { load(); schedule(); } };
    const sync = () => { playing = !source.paused; pace.rest(); shown = 0; if (source.paused) tick().then(refresh); };
    source.addEventListener('play', sync); source.addEventListener('pause', sync);
    if (!revived) source.play().catch(() => {});
    revived = false;
    return () => { alive = false; playing = false; refresh = null; source.cancelVideoFrameCallback(handle); source.pause(); source.remove(); source.removeEventListener('play', sync); source.removeEventListener('pause', sync); };
  });
  let shownItem = null, refresh = null;
  $effect(() => { void paper; if (item?.kind === 'video' && !playing) untrack(() => refresh?.()); });

  $effect(() => { if (edit?.polaroid.caption) loadHand().then(schedule); });
  const layers3 = $derived(item && edit ? JSON.stringify([edit.object, edit.shadow.all, edit.curve, edit.masks.map(m => [m.on, m.invert, m.strokes])]) : '');
  $effect(() => { if (engine && item && layers3) { prepare(engine, item, untrack(() => $state.snapshot(edit))); schedule(); } });
  $effect(() => { if (edit) store.record(JSON.stringify(edit)); void [item, split, compare, paper, engine, framed]; schedule(); });
  $effect(() => { if (item && edit) store.work(item.id, $state.snapshot(edit.ops)); });
  $effect(() => { void [item?.id, item?.width, item?.height, store.tool]; untrack(() => store.resetCrop()); });
  $effect(() => { void item?.id; zoom = 1; });

  // Cari warna-warna pilihan di gambar. Untuk video, frame yang tampil terus diperiksa dan temuannya diingat.
  const wanted = $derived(edit?.color.list.map(c => `${c.hex}|${c.range}`).join(',') ?? '');
  $effect(() => {
    if (!wanted || !item) return;
    const { kind, preview } = item, { list } = store.edits[item.id].color, best = {};
    const look = () => {
      if (kind === 'video' && preview.readyState < 2) return;
      for (const pair of wanted.split(',')) {
        const [hex, range] = pair.split('|');
        best[hex] = Math.max(best[hex] ?? 0, colorShare(preview, hex, range / 360));
        const color = list.find(c => c.hex === hex), found = best[hex] > .004;
        if (color && color.found !== found) color.found = found;
      }
      store.shares = { ...best };
    };
    untrack(look);
    const timer = kind === 'video' ? setInterval(look, 400) : 0;
    return () => clearInterval(timer);
  });

  // ---------- Zoom ----------
  async function zoomTo(next, at) {
    const r = canvas.getBoundingClientRect(), s = scroller.getBoundingClientRect(), before = zoom;
    const px = at?.clientX ?? s.left + s.width / 2, py = at?.clientY ?? s.top + s.height / 2, fx = (px - r.left) / r.width, fy = (py - r.top) / r.height;
    zoom = Math.min(16, Math.max(1, next));
    if (zoom === before) return;
    await Promise.resolve(); await new Promise(requestAnimationFrame);
    const n = canvas.getBoundingClientRect();
    scroller.scrollBy(n.left + fx * n.width - px, n.top + fy * n.height - py);
  }
  const wheel = e => { if (e.deltaY && !e.shiftKey) { e.preventDefault(); zoomTo(zoom * Math.exp(-e.deltaY * .0018), e); } };
  const actual = () => zoomTo(1 / fit / (devicePixelRatio || 1));

  // ---------- Alat di atas foto ----------
  const point = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const clamp = v => Math.min(1, Math.max(0, v));

  const tools = {
    polaroid: {
      down(p) { if (!framed) return false; action = { from: p, start: { x: edit.polaroid.x, y: edit.polaroid.y } }; },
      move(p) { Object.assign(edit.polaroid, slide(item, $state.snapshot(edit.polaroid), action.start, (p[0] - action.from[0]) * view.width, (p[1] - action.from[1]) * view.height, view.width)); },
    },
    light: { down: p => Object.assign(edit.sun, { on: true, x: clamp(p[0]), y: clamp(p[1]) }), move: p => Object.assign(edit.sun, { x: clamp(p[0]), y: clamp(p[1]) }) },
    color: { down([x, y]) { const s = item.preview; store.chooseColor(sampleColor(s, s.videoWidth ?? s.width, s.videoHeight ?? s.height, clamp(x), clamp(y))); } },
    object: { down([x, y]) { const hit = item.scene?.mask ? objectAt(item.scene, clamp(x), clamp(y)) : -1; if (hit >= 0) { edit.object = hit; store.matchShadow(); } } },
    brush: {
      down(p) {
        if (!edit.masks[brush.mask]) store.addMask();
        const now = $state.snapshot(edit.masks), m = now[brush.mask];
        m.on = edit.masks[brush.mask].on = true;
        // Yang dibalik dihitung ulang tiap gerak; selain itu cukup ditambah ujungnya, jadi tetap ringan.
        action = { stroke: { size: brush.size / 100, soft: brush.soft, erase: brush.erase, points: [p] }, now };
        live = paintMasks(now.map(x => ({ ...x, invert: false, strokes: x.strokes.length ? x.strokes : [{ size: 0, soft: 0, points: [] }] })), item.width, item.height);
        this.draw(0);
      },
      move(p) { action.stroke.points.push(p); this.draw(action.stroke.points.length - 1); },
      draw(from) {
        const { now, stroke } = action;
        if (now.some(m => m.invert)) { const all = now.map((m, i) => i === brush.mask ? { ...m, strokes: [...m.strokes, stroke] } : m); engine?.setBrush(paintMasks(all, item.width, item.height)); }
        else { drawStroke(live.getContext('2d'), brush.mask, stroke, from); engine?.setBrush(live); }
        schedule();
      },
      up() { edit.masks[brush.mask].strokes.push({ ...action.stroke, points: action.stroke.points.map(p => p.map(v => Math.round(v * 1e4) / 1e4)) }); live = null; },
    },
    heal: {
      down(p, e) {
        if (heal.clone && (e.altKey || heal.pick)) { Object.assign(heal, { from: p, pick: false }); return false; }
        if (heal.clone && !heal.from) { store.say('Pilih sumbernya dulu: Alt + klik di foto.', 'error'); return false; }
        action = { points: [p] };
        marks = [p];
      },
      move(p) { const q = action.points.at(-1), gap = heal.size / 200 * .7 * short; if (Math.hypot((p[0] - q[0]) * item.width, (p[1] - q[1]) * item.height) >= gap) { action.points.push(p); marks = [...action.points]; } },
      up() {
        const r = heal.size / 200, first = action.points[0], { preview } = item, k = Math.min(1, 900 / Math.max(preview.width, preview.height));
        const ctx = new OffscreenCanvas(Math.round(preview.width * k), Math.round(preview.height * k)).getContext('2d', { willReadFrequently: true });
        ctx.drawImage(preview, 0, 0, ctx.canvas.width, ctx.canvas.height);
        const spots = action.points.map(([x, y]) => ({ x, y, r, clone: heal.clone, ...heal.clone ? { dx: heal.from[0] - first[0], dy: heal.from[1] - first[1] } : (({ dx, dy }) => ({ dx, dy }))(findPatch(ctx, x, y, r)) }));
        store.addOp({ type: 'heal', spots });
        setTimeout(() => marks = [], 250);
      },
    },
    layers: {
      down([x, y]) {
        const w = view.width, h = view.height;
        const hit = edit.layers.findLast(l => {
          if (!l.on) return false;
          const b = layerBox($state.snapshot(l), Math.min(w, h)), a = -l.angle * Math.PI / 180, dx = (x - l.x) * w, dy = (y - l.y) * h;
          return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= b.width / 2 + 6 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= b.height / 2 + 6;
        });
        store.layerId = hit?.id ?? null;
        if (!hit) return false;
        action = { layer: hit, from: [x - hit.x, y - hit.y] };
      },
      move([x, y]) { let nx = x - action.from[0], ny = y - action.from[1]; if (Math.abs(nx - .5) < .008) nx = .5; if (Math.abs(ny - .5) < .008) ny = .5; Object.assign(action.layer, { x: nx, y: ny }); },
    },
  };
  let marks = $state.raw([]);

  function down(e) {
    if (e.button === 1 || space) { action = { pan: [e.clientX + scroller.scrollLeft, e.clientY + scroller.scrollTop] }; canvas.setPointerCapture(e.pointerId); e.preventDefault(); return; }
    if (e.button || !tools[tool]) return;
    if (tools[tool].down(point(e), e) === false) return;
    action ??= {};
    action.tool = tool;
    canvas.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (drawing) { const p = point(e); cursor = [p[0] * view.width, p[1] * view.height]; }
    if (!action) return;
    if (action.pan) { scroller.scrollTo(action.pan[0] - e.clientX, action.pan[1] - e.clientY); return; }
    for (const s of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) tools[action.tool].move?.(point(s));
  }
  function up() { if (action?.tool) tools[action.tool].up?.(); action = null; }

  // Pegangan pojok layer: tarik untuk memperbesar dan memutar.
  function grip(e) {
    const r = canvas.getBoundingClientRect(), cx = r.left + layer.x * r.width, cy = r.top + layer.y * r.height, l = layer;
    const start = { d: Math.hypot(e.clientX - cx, e.clientY - cy), a: Math.atan2(e.clientY - cy, e.clientX - cx), size: l.size, angle: l.angle };
    drag(e, m => {
      l.size = Math.min(3, Math.max(.01, start.size * Math.hypot(m.clientX - cx, m.clientY - cy) / start.d));
      let a = start.angle + (Math.atan2(m.clientY - cy, m.clientX - cx) - start.a) * 180 / Math.PI;
      a = ((a + 540) % 360) - 180;
      l.angle = Math.round(Math.abs(a / 45 - Math.round(a / 45)) < .06 ? Math.round(a / 45) * 45 : a);
    });
  }
  function drag(e, onmove) {
    e.stopPropagation(); e.preventDefault();
    const el = e.currentTarget, stop = () => { el.removeEventListener('pointermove', onmove); el.removeEventListener('pointerup', stop); el.removeEventListener('pointercancel', stop); };
    el.setPointerCapture(e.pointerId);
    el.addEventListener('pointermove', onmove); el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop);
  }

  // Kotak potong: sx, sy = sisi yang ditarik (-1, 0, 1); keduanya 0 = geser kotak.
  const HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
  function cropDrag(e, sx, sy) {
    const r = scroller.querySelector('.cropper').getBoundingClientRect(), s = { ...$state.snapshot(crop) }, x0 = e.clientX, y0 = e.clientY;
    drag(e, m => {
      const dx = (m.clientX - x0) / r.width, dy = (m.clientY - y0) / r.height;
      let n;
      if (!sx && !sy) n = { x: Math.min(1 - s.w, Math.max(0, s.x + dx)), y: Math.min(1 - s.h, Math.max(0, s.y + dy)), w: s.w, h: s.h };
      else {
        let l = s.x, t = s.y, R = s.x + s.w, b = s.y + s.h;
        if (sx < 0) l = Math.min(R - .04, Math.max(0, l + dx)); if (sx > 0) R = Math.max(l + .04, Math.min(1, R + dx));
        if (sy < 0) t = Math.min(b - .04, Math.max(0, t + dy)); if (sy > 0) b = Math.max(t + .04, Math.min(1, b + dy));
        n = { x: l, y: t, w: R - l, h: b - t };
        if (s.ratio) {
          const k = s.ratio * item.height / item.width;
          if (sx) n.h = n.w / k; else n.w = n.h * k;
          if (n.h > 1) { n.h = 1; n.w = k; } if (n.w > 1) { n.w = 1; n.h = 1 / k; }
          n.x = sx < 0 ? R - n.w : l; n.y = sy < 0 ? b - n.h : t;
          if (n.x < 0 || n.y < 0 || n.x + n.w > 1.0001 || n.y + n.h > 1.0001) return;
        }
      }
      Object.assign(crop, insideRotated(n, s.angle, item.width, item.height));
    });
  }

  function key(e) {
    if (e.target.closest('input:not([type=range]):not([type=checkbox]), textarea, select')) return;
    if (e.type === 'keydown' && isFullKey(e)) { e.preventDefault(); wide.toggle(viewer); return; }
    if (wide.on && item.kind === 'video' && e.code === 'Space' && !e.target.closest('button')) { e.preventDefault(); if (e.type === 'keydown' && !e.repeat) playing ? item.source.pause() : item.source.play(); return; }
    if (e.code === 'Space' && !e.target.closest('button, summary, a')) { space = e.type === 'keydown'; e.preventDefault(); return; }
    if (e.type === 'keyup') { if (e.key === '\\') compare = false; return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '[' || e.key === ']') { const t = tool === 'heal' ? heal : brush; t.size = Math.min(80, Math.max(1, t.size + (e.key === ']' ? 2 : -2))); }
    else if (e.key === '+' || e.key === '=') zoomTo(zoom * 1.25); else if (e.key === '-') zoomTo(zoom / 1.25); else if (e.key === '0') zoom = 1;
    else if (e.key === '\\' && !e.repeat) { compare = true; split = 100; }
  }
</script>

<svelte:window onkeydown={key} onkeyup={key} />

<section class={['viewer', wide.on && 'full']} bind:this={viewer} aria-label="Pratinjau">
  <div class="viewbar">
    <button type="button" class="editing" aria-label="Urungkan" title="Urungkan (Ctrl+Z)" disabled={!store.past?.at} onclick={() => store.undo()}><Icon name="undo" /></button>
    <button type="button" class="editing" aria-label="Ulangi" title="Ulangi (Ctrl+Shift+Z)" disabled={!store.past || store.past.at >= store.past.list.length - 1} onclick={() => store.redo()}><Icon name="redo" /></button>
    <button type="button" aria-pressed={compare} aria-label="Bandingkan sebelum dan sesudah" title="Tahan \ untuk melihat aslinya" onclick={() => { compare = !compare; split = 50; }}>Bandingkan</button>
    {#if item.kind === 'video'}<button type="button" onclick={() => playing ? item.source.pause() : item.source.play()}>{playing ? 'Jeda' : 'Putar'}</button>
      <button type="button" class="editing" title="Pangkas, slow motion, musik, transisi, dan animasi" onclick={() => store.openInMovie(item.id)}>Pangkas dan transisi</button>{/if}
    <span class="meta">{shape.width} × {shape.height} px</span>
    <span class="zoomer">
      <button type="button" aria-label="Perkecil" onclick={() => zoomTo(zoom / 1.4)}>−</button>
      <button type="button" title="Lihat 100%" onclick={actual}>{percent}%</button>
      <button type="button" aria-label="Perbesar" onclick={() => zoomTo(zoom * 1.4)}>+</button>
      <button type="button" onclick={() => zoom = 1}>Pas</button>
    </span>
    <button type="button" aria-pressed={wide.on} title="Layar penuh (F)" aria-label={wide.on ? 'Keluar dari layar penuh' : 'Layar penuh'} onclick={() => wide.toggle(viewer)}><Icon name={wide.on ? 'unfull' : 'full'} /></button>
    <button type="button" class="editing" aria-label="Reset semua edit" onclick={() => store.reset()}>Reset</button>
  </div>
  <div class="surface" bind:contentRect={null, r => { if (r) box = { width: r.width, height: r.height }; }}>
    {#if failure}<p class="failure" role="alert">{failure} <button type="button" class="quiet" onclick={() => life.retry()}>Coba lagi</button></p>{/if}
    <div class="scroller" bind:this={scroller} onwheel={wheel}>
      <div class={['picture', tool, (space || action?.pan) && 'pan', drawing && 'nocursor', direct && 'direct']} style:width="{view.width}px" style:height="{view.height}px">
        <canvas bind:this={canvas} style:transform={tool === 'crop' && crop.angle ? `rotate(${crop.angle}deg)` : null} aria-label="Hasil edit {item.name}"
          onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onpointerleave={() => cursor = null}></canvas>
        {#if tool === 'light' && edit.sun.on}<span class="sun" style:left="{edit.sun.x * 100}%" style:top="{edit.sun.y * 100}%"></span>{/if}
        {#if object}<span class="picked" style:left="{object.box[0] * 100}%" style:top="{object.box[1] * 100}%" style:width="{(object.box[2] - object.box[0]) * 100}%" style:height="{(object.box[3] - object.box[1]) * 100}%"></span>{/if}
        {#if tool === 'heal'}
          {#each marks as [x, y], i (i)}<span class="mark" style:left="{x * 100}%" style:top="{y * 100}%" style:width="{cursorSize}px" style:height="{cursorSize}px"></span>{/each}
          {#if heal.clone && heal.from}<span class="sun" style:left="{heal.from[0] * 100}%" style:top="{heal.from[1] * 100}%"></span>{/if}
        {/if}
        {#if drawing && cursor && !space}<span class="cursor" style:left="{cursor[0]}px" style:top="{cursor[1]}px" style:width="{cursorSize}px" style:height="{cursorSize}px"></span>{/if}
        {#if layer}
          <span class="picked layerbox" style:left="{layer.x * 100}%" style:top="{layer.y * 100}%" style:width="{layerSize.width}px" style:height="{layerSize.height}px" style:rotate="{layer.angle}deg">
            <button type="button" class="grip" aria-label="Tarik untuk mengubah ukuran dan memutar layer" onpointerdown={grip}></button>
          </span>
        {/if}
        {#if tool === 'crop'}
          <div class="cropper">
            <div class="cropbox" style:left="{crop.x * 100}%" style:top="{crop.y * 100}%" style:width="{crop.w * 100}%" style:height="{crop.h * 100}%">
              <button type="button" class="inside" aria-label="Geser kotak potong" onpointerdown={e => cropDrag(e, 0, 0)}></button>
              {#each HANDLES as [sx, sy] (`${sx}${sy}`)}<button type="button" class="handle" aria-label="Tarik sisi kotak potong" tabindex="-1" style:left="{(sx + 1) * 50}%" style:top="{(sy + 1) * 50}%" onpointerdown={e => cropDrag(e, sx, sy)}></button>{/each}
            </div>
          </div>
        {/if}
        {#if compare}
          <span class="line" style:left="{split}%"></span>
          {#if split < 100}<input class="split" type="range" min="0" max="99" bind:value={split} aria-label="Geser batas sebelum dan sesudah">{/if}
          <span class="tag before">Sebelum</span>{#if split < 100}<span class="tag after">Sesudah</span>{/if}
        {/if}
      </div>
    </div>
  </div>
</section>

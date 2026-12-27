<script>
  import { onMount, untrack } from 'svelte';
  import { transitionById } from '../data/transitions.js';
  import { Mixer } from '../engine/mix.js';
  import { Stage } from '../engine/stage.js';
  import { beatsOf, frameState, layout, movieSize, speedAt } from '../lib/movie.js';
  import { songs } from '../lib/sound.js';
  import { newVideo } from '../lib/media.js';
  import { isPhone, Pace } from '../lib/pace.js';
  import { store } from '../lib/store.svelte.js';
  import { drawStrip } from '../lib/thumbs.js';
  import AnimationPanel from './AnimationPanel.svelte';
  import ClipPanel from './ClipPanel.svelte';
  import Icon from './Icon.svelte';
  import MovieExport from './MovieExport.svelte';
  import MusicPanel from './MusicPanel.svelte';
  import TransitionPanel from './TransitionPanel.svelte';

  let { pick } = $props();
  const TABS = [['clip', 'Klip', 'crop'], ['transition', 'Transisi', 'swap'], ['animation', 'Animasi', 'motion'], ['music', 'Musik', 'music'], ['export', 'Export', 'export']];
  let tab = $state('clip'), canvas = $state(), box = $state({ width: 0, height: 0 }), time = $state(0), playing = $state(false), joint = $state(0), failure = $state(''), pictures = $state.raw([]);
  // clock = waktu sebenarnya, maju tiap frame. time = salinannya untuk tampilan, cukup 12 kali per detik supaya panel tidak ikut membebani.
  let stage, mixer, audio, frame = 0, clock = 0, last = 0, before = 0, told = 0, until = Infinity;
  const pace = new Pace();
  const players = new Map();

  const { movie, items } = $derived(store), clips = $derived($state.snapshot(movie)), plan = $derived(layout(clips));
  const edits = $derived(Object.fromEntries([...new Set(movie.clips.map(c => c.itemId))].map(id => [id, $state.snapshot(store.edits[id])])));
  const at = $derived(Math.max(0, movie.clips.findIndex(c => c.id === store.clipId))), clip = $derived(movie.clips[at]), seg = $derived(plan.segs[at]), item = $derived(items.find(i => i.id === clip?.itemId));
  const full = $derived(movieSize(clips, items, edits)), k = $derived(Math.min(box.width / full.width, box.height / full.height) || .1);
  const size = $derived.by(() => { const d = Math.min(2, devicePixelRatio || 1), q = Math.min(1, 1280 / (Math.max(full.width, full.height) * k * d)); return { width: Math.max(2, Math.round(full.width * k * d * q)), height: Math.max(2, Math.round(full.height * k * d * q)) }; });
  const spot = $derived(Math.min(joint, Math.max(0, movie.clips.length - 2)));

  onMount(() => {
    try { stage = new Stage(); mixer = new Mixer(); } catch (err) { failure = err.message; }
    audio = new Audio();
    if (!store.movie.clips.length) store.addClips(store.items.filter(i => i.kind === 'video').map(i => i.id));
    schedule();
    return () => { cancelAnimationFrame(frame); audio.pause(); for (const v of players.values()) drop(v); stage?.dispose(); mixer?.dispose(); };
  });
  const drop = v => { v.pause(); v.removeAttribute('src'); v.load(); };

  function player(s) {
    let v = players.get(s.clip.id);
    if (!v) {
      const it = items.find(i => i.id === s.clip.itemId);
      v = newVideo(it.url, { muted: isPhone });   // di HP suaranya baru dibuka setelah tombol Putar ditekan
      v.onseeked = v.onloadeddata = () => { if (!playing) schedule(); };
      v.onloadedmetadata = () => { v.currentTime = Math.max(.001, s.clip.a); };   // iPhone baru memuat gambarnya setelah digeser
      const count = () => { v.shown = (v.shown ?? 0) + 1; if (players.get(s.clip.id) === v) v.requestVideoFrameCallback(count); };
      players.set(s.clip.id, v);
      v.requestVideoFrameCallback?.(count);
    }
    return v;
  }
  /** iPhone menolak memutar suara di luar sentuhan. Kalau ditolak, gambarnya tetap jalan tanpa suara. */
  const run = v => v.play().catch(err => { if (err.name === 'NotAllowedError' && !v.muted) { v.dataset.silent = 1; v.muted = true; v.play().catch(() => {}); } });
  /** Samakan elemen video dengan garis waktu. */
  function sync(s, local, live, gain) {
    const v = player(s), want = Math.min(s.map.source(Math.max(0, local)), Math.max(0, (v.duration || 1e9) - .02)), loud = Math.min(1, Math.max(0, s.clip.volume / 100 * gain));
    if (!live) {
      if (!v.paused) v.pause();
      if (Math.abs(v.currentTime - want) > .012 && !v.seeking) v.currentTime = want;
      return v;
    }
    if (Math.abs(v.volume - loud) > .01) v.volume = loud;
    const muted = !loud || !!v.dataset.silent;
    if (v.muted !== muted) v.muted = muted;
    // Melompat (seek) membuat gambar tersendat. Selisih kecil dikejar dengan sedikit mengubah kecepatan; lompat hanya bila sudah jauh.
    const off = want - v.currentTime, pull = Math.abs(off) > .04 ? Math.max(-.12, Math.min(.12, off * .8)) : 0, rate = Math.min(4, Math.max(.0625, speedAt(s.clip, want) * (1 + pull)));
    if (Math.abs(v.playbackRate - rate) > .025) v.playbackRate = rate;
    if (Math.abs(off) > .7 && !v.seeking && performance.now() - (v.jumped ?? -1e4) > 1500) { v.jumped = performance.now(); v.currentTime = want; }
    if (v.paused) run(v);
    return v;
  }
  /** Klip yang sedang tampil tanpa transisi, dan videonya siap. */
  function lead() {
    const i = plan.segs.findLastIndex(s => s.start <= clock + 1e-6), s = plan.segs[i], v = players.get(s?.clip.id);
    if (!s || !v || v.paused || v.seeking || v.readyState < 3 || i && clock < s.start + plan.segs[i - 1].over) return null;
    return s.start + s.map.result(v.currentTime);
  }
  let painted = '';
  function paint() {
    if (!stage || !mixer || !canvas || !plan.segs.length) return;
    const st = frameState(clips, plan, clock), q = playing ? pace.scale : 1, view = { width: Math.max(2, Math.round(size.width * q)), height: Math.max(2, Math.round(size.height * q)), fit: clips.fit, back: clips.back, seed: st.seed }, busy = new Set(), near = plan.segs[plan.segs.indexOf(st.segB ?? st.segA) + 1];
    const plain = !st.segB && !(clips.pulse && clips.music) && !['in', 'out'].some(k => st.segA.clip[k].id) && !st.segA.clip.loop;
    const draw = (s, local, slot, gain) => {
      const it = items.find(i => i.id === s.clip.itemId);
      if (!it) return null;
      if (it.kind === 'image') return stage.draw(slot, it, edits[it.id], null, view);
      const v = sync(s, local, playing, gain);
      busy.add(s.clip.id);
      if (v.readyState < 2) return null;
      // Frame yang sama tidak perlu diolah dua kali.
      if (playing && plain) { const key = `${s.clip.id}|${v.shown ?? 0}|${Math.floor(v.currentTime * 5)}|${view.width}`; if (key === painted) return null; painted = key; }
      return stage.draw(slot, it, edits[it.id], v, view);
    };
    const a = draw(st.segA, st.timeA, 0, st.segB ? 1 - st.p : 1), b = st.segB && draw(st.segB, st.timeB, 1, st.segB ? st.p ?? 1 : 1);
    // Klip berikutnya disiapkan lebih dulu supaya sambungannya tidak tersendat.
    if (near && items.find(i => i.id === near.clip.itemId)?.kind === 'video' && near.start - clock < 1.5) { const v = player(near); busy.add(near.clip.id); if (v.paused && Math.abs(v.currentTime - near.clip.a) > .05 && !v.seeking) v.currentTime = near.clip.a; }
    for (const [id, v] of players) if (!busy.has(id)) { if (!v.paused) v.pause(); if (!plan.segs.some(s => s.clip.id === id) || players.size > (isPhone ? 3 : 6)) { drop(v); players.delete(id); } }
    if (!a) return;
    if (canvas.width !== view.width || canvas.height !== view.height) Object.assign(canvas, { width: view.width, height: view.height });
    canvas.getContext('2d', { alpha: false }).drawImage(plain ? a : mixer.render(a, b, b ? st : { ...st, b: null }, view.width, view.height), 0, 0);
  }
  function advance(now) {
    const step = Math.min(.5, (now - last) / 1000);
    last = now;
    // Dengan lagu, lagunya yang menentukan waktu. Tanpa lagu, videonya. Jadi yang terdengar dan terlihat tidak pernah dipaksa melompat.
    const song = clips.music && songs.has(clips.music.id) && !audio.paused && !audio.seeking && audio.readyState > 2 ? audio.currentTime - clips.music.start : null, real = song ?? lead();
    clock += step;
    if (real != null) clock += Math.abs(real - clock) < .5 ? (real - clock) * .15 : 0;
    clock = Math.min(plan.total, clock);
    if (now - told > 80) { told = now; time = clock; }
    if (pace.frame(now - before > 42)) painted = '';
    before = now;
    if (clock >= Math.min(plan.total, until)) { if (until < plan.total) clock = until; stop(); }
  }
  function tick(now) {
    if (playing) advance(now);
    music();
    paint();
    if (playing) frame = requestAnimationFrame(tick);
  }
  const schedule = () => { if (!playing) { cancelAnimationFrame(frame); frame = requestAnimationFrame(tick); } };
  function music() {
    const m = clips.music, song = songs.get(m?.id);
    if (!playing || !song) { if (!audio.paused) audio.pause(); return; }
    if (audio.src !== song.url) audio.src = song.url;
    const want = m.start + clock;
    if (Math.abs(audio.volume - m.volume / 100) > .01) audio.volume = m.volume / 100;
    if (Math.abs(audio.currentTime - want) > .5 && !audio.seeking) audio.currentTime = want;
    if (audio.paused && want < m.length) audio.play().catch(() => {});
  }
  function start(end = Infinity) {
    if (!plan.total) return;
    until = end;
    if (clock >= plan.total - .02) clock = 0;
    playing = true; painted = ''; pace.rest(); time = clock; last = before = performance.now(); told = 0;
    for (const v of players.values()) delete v.dataset.silent;
    music(); paint();   // langsung di dalam sentuhan, supaya iPhone mengizinkan suara
    cancelAnimationFrame(frame); frame = requestAnimationFrame(tick);
  }
  function stop() { playing = false; until = Infinity; time = clock; painted = ''; for (const v of players.values()) v.pause(); audio.pause(); cancelAnimationFrame(frame); schedule(); }
  const seek = t => { stop(); time = clock = Math.min(plan.total, Math.max(0, t)); schedule(); };
  const playRange = async (a, b) => { stop(); await Promise.resolve(); clock = Math.max(0, a); start(b); };
  const playJoint = async i => { await Promise.resolve(); const s = plan.segs[i], n = plan.segs[i + 1]; if (n) playRange(n.start - .6, n.start + s.over + .6); };

  $effect(() => { void [clips, plan, edits, size, canvas, items]; untrack(() => { if (clock > plan.total) time = clock = plan.total; painted = ''; schedule(); }); });
  $effect(() => { store.recordMovie(JSON.stringify(movie)); });

  // Dua gambar kecil untuk contoh transisi dan animasi: klip terpilih dan klip sesudahnya.
  $effect(() => {
    if (tab !== 'transition' && tab !== 'animation') return;
    const i = tab === 'transition' ? spot : at, pair = [movie.clips[i], movie.clips[i + 1] ?? movie.clips[i - 1] ?? movie.clips[i]].map(c => items.find(x => x.id === c?.itemId)), alone = pair[0] === pair[1];
    let stale = false;
    (async () => {
      const made = await Promise.all(pair.map(async (it, n) => {
        if (!it) return null;
        const c = new OffscreenCanvas(184, 116), ctx = c.getContext('2d'), strip = new OffscreenCanvas(Math.round(116 * it.width / it.height), 116);
        const from = it.kind === 'video' ? movie.clips[i + n]?.a ?? 0 : 0;
        await drawStrip(strip, it, from, from + .01);
        const s = Math.max(184 / strip.width, 1); ctx.drawImage(strip, (184 - strip.width * s) / 2, (116 - 116 * s) / 2, strip.width * s, 116 * s);
        if (n && alone) { ctx.globalCompositeOperation = 'color'; ctx.fillStyle = '#c8651f'; ctx.fillRect(0, 0, 184, 116); }   // satu file saja: gambar kedua diberi warna supaya bedanya terlihat
        return c;
      }));
      if (!stale) pictures = made;
    })();
    return () => { stale = true; };
  });

  const clockText = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  const pct = t => `${t / (plan.total || 1) * 100}%`;
  let rail = $state();
  function scrub(e) {
    const r = rail.getBoundingClientRect(), go = m => seek((m.clientX - r.left) / r.width * plan.total), el = e.currentTarget, end = () => { el.removeEventListener('pointermove', go); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); };
    go(e); el.setPointerCapture(e.pointerId); el.addEventListener('pointermove', go); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  function strip(node, data) { const run = ([it, c]) => drawStrip(node, it, c.a, c.b); run(data); return { update: run }; }
  function key(e) { if (e.code === 'Space' && !e.target.closest('input, button, select, summary, textarea')) { e.preventDefault(); playing ? stop() : start(); } }
</script>

<svelte:window onkeydown={key} />

{#if movie.clips.length && clip && item}
  <main class="editor movie">
    <h1 class="hidden">Video</h1>
    <section class="viewer" aria-label="Pratinjau video">
      <div class="viewbar">
        <button type="button" aria-label="Urungkan" title="Urungkan (Ctrl+Z)" disabled={store.movieLog.at < 1} onclick={() => store.jumpMovie(-1)}><Icon name="undo" /></button>
        <button type="button" aria-label="Ulangi" title="Ulangi (Ctrl+Shift+Z)" disabled={store.movieLog.at >= store.movieLog.list.length - 1} onclick={() => store.jumpMovie(1)}><Icon name="redo" /></button>
        <button type="button" class="playbutton" onclick={() => playing ? stop() : start()}>{playing ? 'Jeda' : 'Putar'}</button>
        <span class="clock">{clockText(time)} / {clockText(plan.total)}</span>
        <span class="meta">{full.width} × {full.height} px</span>
      </div>
      <div class="surface" bind:contentRect={null, r => { if (r) box = { width: r.width, height: r.height }; }}>
        {#if failure}<p class="failure" role="alert">{failure}</p>{/if}
        <canvas class="still" bind:this={canvas} style:width="{full.width * k}px" style:height="{full.height * k}px" aria-label="Pratinjau video"></canvas>
      </div>
      <div class="timeline">
        <div class="ruler" bind:this={rail} onpointerdown={scrub} role="presentation">
          {#each beatsOf(movie.music).filter(b => b < plan.total) as b, i (i)}<span class={['beat', i % 4 === 0 && 'strong']} style:left={pct(b)}></span>{/each}
          <span class="playhead" style:left={pct(time)}></span>
        </div>
        <input class="hidden" type="range" min="0" max={plan.total} step="0.1" value={time} aria-label="Posisi putar" oninput={e => seek(+e.currentTarget.value)}>
        <div class="track">
          {#each plan.segs as s, i (s.clip.id)}
            {const it = $derived(items.find(x => x.id === s.clip.itemId))}
            <button type="button" class="clip" aria-pressed={i === at} style:left={pct(s.start)} style:width={pct(s.length)} onclick={() => { store.clipId = s.clip.id; if (time < s.start || time > s.start + s.length) seek(s.start + s.over / 2 + (i ? plan.segs[i - 1].over : 0)); if (tab === 'transition') joint = i; }}>
              {#if it}<canvas width="320" height="56" use:strip={[it, s.clip]} aria-hidden="true"></canvas><span>{it.name}, {s.length.toFixed(1)} dtk</span>{/if}
              {#each s.clip.slow as q (q.id)}{const from = $derived(s.map.result(q.a))}<i class="slowmark" style:left="{from / s.length * 100}%" style:width="{(s.map.result(q.b) - from) / s.length * 100}%"></i>{/each}
            </button>
          {/each}
          {#each plan.segs.slice(1) as s, i (s.clip.id)}
            {const tr = $derived(transitionById.get(movie.clips[i]?.trans.id))}
            <button type="button" class={['joint', tr && 'set']} aria-pressed={tab === 'transition' && spot === i} style:left={pct(s.start + plan.segs[i].over / 2)} aria-label="Transisi {i + 1}: {tr?.name ?? 'belum ada'}" title={tr?.name ?? 'Tambah transisi'} onclick={() => { joint = i; tab = 'transition'; }}>{#if tr}<Icon name="swap" />{:else}+{/if}</button>
          {/each}
          <span class="playhead" style:left={pct(time)}></span>
        </div>
        <button type="button" class="addclip" onclick={pick}>Tambah klip</button>
      </div>
    </section>
    <div class="toolbar" role="toolbar" aria-label="Alat video" aria-orientation="vertical">
      {#each TABS as [id, name, icon] (id)}<button type="button" aria-pressed={tab === id} onclick={() => { tab = id; if (id === 'transition') joint = Math.min(at, Math.max(0, movie.clips.length - 2)); }}><Icon name={icon} />{name}</button>{/each}
    </div>
    <aside class="tools plain" aria-label="Pengaturan video">
      {#key tab}<div class="panel">
        {#if tab === 'clip'}{#key clip.id}<ClipPanel {item} {clip} {seg} {time} {seek} />{/key}
        {:else if tab === 'transition'}{#key spot}<TransitionPanel index={spot} play={playJoint} {pictures} />{/key}
        {:else if tab === 'animation'}<AnimationPanel {clip} {seg} {playRange} {pictures} />
        {:else if tab === 'music'}<MusicPanel {clip} {plan} />
        {:else}<MovieExport {plan} {edits} {stop} />{/if}
      </div>{/key}
    </aside>
  </main>
{:else}
  <main class="empty">
    <h1>Rangkai klip jadi satu video</h1>
    <p>Pangkas, perlambat momen terbaik, pasang lagu, lalu sambung dengan transisi. Video dan foto boleh dicampur.</p>
    <button type="button" class="primary" onclick={pick}>Pilih video atau foto</button>
    {#if items.length}<button type="button" class="quiet" onclick={() => store.addClips(items.map(i => i.id))}>Pakai semua yang terbuka di editor</button>{/if}
    <p class="note">MP4, MOV, WebM sampai 500 MB. Semuanya diolah di perangkat Anda dan tidak diunggah.</p>
  </main>
{/if}

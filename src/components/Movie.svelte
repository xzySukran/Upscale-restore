<script>
  import { onMount, untrack } from 'svelte';
  import { transitionById } from '../data/transitions.js';
  import { keepAlive } from '../engine/alive.js';
  import { Mixer } from '../engine/mix.js';
  import { Stage } from '../engine/stage.js';
  import { beatsOf, frameState, layout, movieSize, speedAt } from '../lib/movie.js';
  import { songs } from '../lib/sound.js';
  import { untouched } from '../lib/edit.js';
  import { Full, isFullKey } from '../lib/full.svelte.js';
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
  let canvas = $state(), box = $state({ width: 0, height: 0 }), time = $state(store.movieTime), playing = $state(false), joint = $state(0), failure = $state(''), pictures = $state.raw([]);
  // clock = waktu sebenarnya, maju tiap frame. time = salinannya untuk tampilan, cukup 12 kali per detik supaya panel tidak ikut membebani.
  let life, stage, mixer, audio, frame = 0, clock = store.movieTime, last = 0, before = 0, told = 0, turn = 0, until = Infinity;
  const pace = new Pace();
  const players = new Map(), wide = new Full();
  let live = $state(), viewer = $state();

  const { movie, items } = $derived(store), clips = $derived($state.snapshot(movie)), plan = $derived(layout(clips));
  const edits = $derived(Object.fromEntries([...new Set(movie.clips.map(c => c.itemId))].map(id => [id, $state.snapshot(store.edits[id])])));
  const at = $derived(Math.max(0, movie.clips.findIndex(c => c.id === store.clipId))), clip = $derived(movie.clips[at]), seg = $derived(plan.segs[at]), item = $derived(items.find(i => i.id === clip?.itemId));
  const full = $derived(movieSize(clips, items, edits)), k = $derived(Math.min(box.width / full.width, box.height / full.height) || .1);
  const size = $derived.by(() => { const d = Math.min(2, devicePixelRatio || 1), q = Math.min(1, (wide.on ? 1920 : 1280) / (Math.max(full.width, full.height) * k * d)); return { width: Math.max(2, Math.round(full.width * k * d * q)), height: Math.max(2, Math.round(full.height * k * d * q)) }; });
  const spot = $derived(Math.min(joint, Math.max(0, movie.clips.length - 2)));

  onMount(() => {
    life = keepAlive(() => { const s = new Stage(); try { const m = new Mixer(); return { s, m, canvases: [...s.canvases, ...m.canvases], dispose() { s.dispose(); m.dispose(); } }; } catch (err) { s.dispose(); throw err; } },
      two => { stage = two?.s; mixer = two?.m; painted = ''; backdrop = 0; failure = ''; if (two) schedule(); }, () => { failure = 'Memori perangkat penuh, jadi pratinjau berhenti. Hasil edit Anda aman. Tutup aplikasi lain, lalu tekan Coba lagi.'; });
    audio = new Audio();
    if (!store.movie.clips.length) store.addClips(store.items.filter(i => i.kind === 'video').map(i => i.id));
    schedule();
    return () => { wide.close(); cancelAnimationFrame(frame); audio.pause(); for (const v of players.values()) drop(v); life.stop(); };
  });
  const drop = v => { v.pause(); v.remove(); v.removeAttribute('src'); v.load(); };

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
    if (live && v.parentNode !== live) live.append(v);
    return v;
  }
  /** iPhone menolak memutar suara di luar sentuhan. Kalau ditolak, gambarnya tetap jalan tanpa suara. */
  const run = v => v.play().catch(err => { if (err.name === 'NotAllowedError' && !v.muted) { v.dataset.silent = 1; v.muted = true; v.play().catch(() => {}); } });
  /** Samakan elemen video dengan garis waktu. */
  function sync(s, local, moving, gain) {
    const v = player(s), want = Math.min(s.map.source(Math.max(0, local)), Math.max(0, (v.duration || 1e9) - .02)), loud = Math.min(1, Math.max(0, s.clip.volume / 100 * gain));
    if (!moving) {
      if (!v.paused) v.pause();
      const near = v.ended && want > v.duration - .25;   // sudah di gambar terakhir
      if (!near && Math.abs(v.currentTime - want) > .012 && !v.seeking) v.currentTime = want;
      return v;
    }
    if (Math.abs(v.volume - loud) > .01) v.volume = loud;
    const muted = !loud || !!v.dataset.silent;
    if (v.muted !== muted) v.muted = muted;
    const off = want - v.currentTime, solo = !clips.music && !!lead();
    // Lompat ke posisi yang benar cukup sekali, saat Putar ditekan. Sesudah itu video berjalan apa adanya dan garis waktu yang mengikutinya.
    // Status "siap" dari browser tidak dipakai: iPhone sering melaporkan belum siap padahal videonya sudah jalan.
    if (v.turn !== turn) { v.turn = turn; v.jumped = performance.now(); if (Math.abs(off) > .05) v.currentTime = want; }
    else if (!solo && Math.abs(off) > 1 && !v.seeking && performance.now() - v.jumped > 3000) { v.jumped = performance.now(); v.currentTime = want; }
    // Dengan lagu atau di tengah transisi, selisih kecil dikejar dengan sedikit mengubah kecepatan.
    const pull = !solo && Math.abs(off) > .08 ? Math.max(-.08, Math.min(.08, off * .5)) : 0, rate = Math.min(4, Math.max(.0625, speedAt(s.clip, want) * (1 + pull)));
    if (Math.abs(v.playbackRate - rate) > .025) v.playbackRate = rate;
    if (v.paused && !v.ended) run(v);
    return v;
  }
  /** iPhone kadang menahan gambar di frame lama walaupun videonya berjalan. Pancing ulang dekodernya, paling banyak tiga kali. */
  function unstick(v) {
    const now = performance.now(), frames = v.shown ?? 0;
    if (v.seen !== frames || v.watched !== turn) { if (v.watched !== turn) v.nudges = 0; Object.assign(v, { seen: frames, seenAt: now, watched: turn }); return; }
    if (now - v.seenAt < 1500 || v.nudges >= 3 || v.ended) return;
    v.nudges++; v.seenAt = now;
    v.currentTime += .01;
    run(v);
  }
  /** Satu video tampil sendirian (bukan foto, bukan di tengah transisi): dialah yang menentukan waktu. */
  function lead() {
    const i = plan.segs.findLastIndex(s => s.start <= clock + 1e-6), s = plan.segs[i];
    if (!s || i && clock < s.start + plan.segs[i - 1].over || items.find(x => x.id === s.clip.itemId)?.kind !== 'video') return null;
    const v = players.get(s.clip.id);
    if (!v || v.turn !== turn) return null;
    if (v.ended && !v.seeking) return { at: s.start + s.length, moving: true };   // gambarnya habis, garis waktu ikut selesai
    return { at: s.start + s.map.result(v.currentTime), moving: !v.paused && !v.seeking };
  }
  const near1 = (a, b) => Math.max(a, b) / Math.min(a, b) < 1.012;
  let painted = '', backdrop = 0;
  /** Tampilkan elemen video ini di atas kanvas, atau kembali ke kanvas (null). */
  function show(video) { for (const v of players.values()) v.classList.toggle('on', v === video); }

  function paint() {
    if (!stage || !mixer || !canvas || !plan.segs.length) return;
    const st = frameState(clips, plan, clock), busy = new Set(), near = plan.segs[plan.segs.indexOf(st.segB ?? st.segA) + 1], of = s => items.find(i => i.id === s.clip.itemId), first = of(st.segA);
    const plain = !st.segB && !(clips.pulse && clips.music) && !['in', 'out'].some(k => st.segA.clip[k].id) && !st.segA.clip.loop;
    // Klip tanpa editan diputar langsung oleh browser, sama lancarnya dengan memutar file aslinya.
    const direct = plain && first?.kind === 'video' && untouched(edits[first.id]), exact = direct && near1(first.width / first.height, full.width / full.height);
    const q = direct ? .3 : playing ? pace.scale : 1, view = { width: Math.max(2, Math.round(size.width * q)), height: Math.max(2, Math.round(size.height * q)), fit: clips.fit, back: clips.back, seed: st.seed };
    const draw = (s, local, slot, gain) => {
      const it = of(s);
      if (!it) return null;
      if (it.kind === 'image') return stage.draw(slot, it, edits[it.id], null, view);
      const v = sync(s, local, playing, gain);
      busy.add(s.clip.id);
      if (direct && v.videoWidth) {
        v.classList.toggle('fill', exact || clips.fit === 'cover');
        show(v);
        if (playing) unstick(v);
        // Kanvas di bawahnya hanya perlu mengisi latar di kiri-kanan atau atas-bawah video.
        if (exact || clips.fit === 'cover' || v.readyState < 2 || playing && performance.now() - backdrop < 900) return null;
        backdrop = performance.now();
      } else if (v.readyState < 2 && (v.paused || !v.shown)) return null;
      else if (playing && plain) {   // frame yang sama tidak perlu diolah dua kali
        const key = `${s.clip.id}|${v.shown ?? 0}|${Math.floor(v.currentTime * 5)}|${view.width}`;
        if (key === painted) return null;
        painted = key;
      }
      return stage.draw(slot, it, edits[it.id], v, view);
    };
    const a = draw(st.segA, st.timeA, 0, st.segB ? 1 - st.p : 1), b = st.segB && draw(st.segB, st.timeB, 1, st.segB ? st.p ?? 1 : 1);
    // Klip berikutnya disiapkan lebih dulu supaya sambungannya tidak tersendat.
    if (near && of(near)?.kind === 'video' && near.start - clock < 1.5) { const v = player(near); busy.add(near.clip.id); if (v.paused && Math.abs(v.currentTime - near.clip.a) > .05 && !v.seeking) v.currentTime = near.clip.a; }
    for (const [id, v] of players) if (!busy.has(id)) { if (!v.paused) v.pause(); if (!plan.segs.some(s => s.clip.id === id) || players.size > (isPhone ? 3 : 6)) { drop(v); players.delete(id); } }
    if (!a) return;
    if (canvas.width !== view.width || canvas.height !== view.height) Object.assign(canvas, { width: view.width, height: view.height });
    canvas.getContext('2d', { alpha: false }).drawImage(plain ? a : mixer.render(a, b, b ? st : { ...st, b: null }, view.width, view.height), 0, 0);
    if (!direct) show(null);
  }
  function advance(now) {
    const step = Math.min(.5, (now - last) / 1000), song = clips.music && songs.has(clips.music.id) && !audio.paused && !audio.seeking && audio.currentTime > clips.music.start ? audio.currentTime - clips.music.start : null, video = lead();
    last = now;
    // Dengan lagu, lagunya yang menentukan waktu. Tanpa lagu, videonya: kalau video belum siap, waktu ikut menunggu.
    if (song != null) clock += step + (Math.abs(song - clock) < .5 ? (song - clock) * .15 : 0);
    else if (!video) clock += step;
    else if (video.moving) clock = Math.max(clock, video.at);
    clock = Math.min(plan.total, clock);
    if (now - told > 80) { told = now; time = clock; }
    if (pace.frame(now - before > 42)) painted = '';
    before = now;
    if (clock >= Math.min(plan.total, until) - .01) { clock = Math.min(plan.total, until); stop(true); }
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
    turn++;
    if (clock >= plan.total - .15) clock = 0;   // sudah di ujung: ulang dari awal
    playing = true; painted = ''; pace.rest(); time = clock; last = before = performance.now(); told = 0;
    for (const v of players.values()) delete v.dataset.silent;
    music(); paint();   // langsung di dalam sentuhan, supaya iPhone mengizinkan suara
    cancelAnimationFrame(frame); frame = requestAnimationFrame(tick);
  }
  function stop(atEnd = false) {
    const video = playing && !atEnd && lead();
    if (video?.moving && Math.abs(video.at - clock) < .1) clock = Math.min(plan.total, video.at);   // berhenti tepat di gambar yang terlihat
    playing = false; store.movieTime = clock; until = Infinity; time = clock; painted = ''; for (const v of players.values()) v.pause(); audio.pause(); cancelAnimationFrame(frame); schedule();
  }
  const seek = t => { stop(); time = clock = store.movieTime = Math.min(plan.total, Math.max(0, t)); schedule(); };
  const playRange = async (a, b) => { stop(); await Promise.resolve(); clock = Math.max(0, a); start(b); };
  const playJoint = async i => { await Promise.resolve(); const s = plan.segs[i], n = plan.segs[i + 1]; if (n) playRange(n.start - .6, n.start + s.over + .6); };

  $effect(() => { void [clips, plan, edits, size, canvas, items]; untrack(() => { if (clock > plan.total) time = clock = plan.total; painted = ''; schedule(); }); });
  $effect(() => { store.recordMovie(JSON.stringify(movie)); });

  // Dua gambar kecil untuk contoh transisi dan animasi: klip terpilih dan klip sesudahnya.
  $effect(() => {
    if (store.movieTab !== 'transition' && store.movieTab !== 'animation') return;
    const i = store.movieTab === 'transition' ? spot : at, pair = [movie.clips[i], movie.clips[i + 1] ?? movie.clips[i - 1] ?? movie.clips[i]].map(c => items.find(x => x.id === c?.itemId)), alone = pair[0] === pair[1];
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
  function key(e) { if (isFullKey(e) && viewer) { e.preventDefault(); wide.toggle(viewer); } else if (e.code === 'Space' && !e.target.closest('input, button, select, summary, textarea')) { e.preventDefault(); playing ? stop() : start(); } }
</script>

<svelte:window onkeydown={key} />

{#if movie.clips.length && clip && item}
  <main class="editor movie">
    <h1 class="hidden">Video</h1>
    <section class={['viewer', wide.on && 'full']} bind:this={viewer} aria-label="Pratinjau video">
      <div class="viewbar">
        <button type="button" aria-label="Urungkan" title="Urungkan (Ctrl+Z)" disabled={store.movieLog.at < 1} onclick={() => store.jumpMovie(-1)}><Icon name="undo" /></button>
        <button type="button" aria-label="Ulangi" title="Ulangi (Ctrl+Shift+Z)" disabled={store.movieLog.at >= store.movieLog.list.length - 1} onclick={() => store.jumpMovie(1)}><Icon name="redo" /></button>
        <button type="button" class="playbutton" onclick={() => playing ? stop() : start()}>{playing ? 'Jeda' : 'Putar'}</button>
        <span class="clock">{clockText(time)} / {clockText(plan.total)}</span>
        <span class="meta">{full.width} × {full.height} px</span>
        <button type="button" aria-pressed={wide.on} title="Layar penuh (F)" aria-label={wide.on ? 'Keluar dari layar penuh' : 'Layar penuh'} onclick={() => wide.toggle(viewer)}><Icon name={wide.on ? 'unfull' : 'full'} /></button>
      </div>
      <div class="surface" bind:contentRect={null, r => { if (r) box = { width: r.width, height: r.height }; }}>
        {#if failure}<p class="failure" role="alert">{failure} <button type="button" class="quiet" onclick={() => life.retry()}>Coba lagi</button></p>{/if}
        <div class="still live" bind:this={live} style:width="{full.width * k}px" style:height="{full.height * k}px" aria-hidden="true"></div>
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
            <button type="button" class="clip" aria-pressed={i === at} style:left={pct(s.start)} style:width={pct(s.length)} onclick={() => { store.clipId = s.clip.id; if (time < s.start || time > s.start + s.length) seek(s.start + s.over / 2 + (i ? plan.segs[i - 1].over : 0)); if (store.movieTab === 'transition') joint = i; }}>
              {#if it}<canvas width="320" height="56" use:strip={[it, s.clip]} aria-hidden="true"></canvas><span>{it.name}, {s.length.toFixed(1)} dtk</span>{/if}
              {#each s.clip.slow as q (q.id)}{const from = $derived(s.map.result(q.a))}<i class="slowmark" style:left="{from / s.length * 100}%" style:width="{(s.map.result(q.b) - from) / s.length * 100}%"></i>{/each}
            </button>
          {/each}
          {#each plan.segs.slice(1) as s, i (s.clip.id)}
            {const tr = $derived(transitionById.get(movie.clips[i]?.trans.id))}
            <button type="button" class={['joint', tr && 'set']} aria-pressed={store.movieTab === 'transition' && spot === i} style:left={pct(s.start + plan.segs[i].over / 2)} aria-label="Transisi {i + 1}: {tr?.name ?? 'belum ada'}" title={tr?.name ?? 'Tambah transisi'} onclick={() => { joint = i; store.movieTab = 'transition'; }}>{#if tr}<Icon name="swap" />{:else}+{/if}</button>
          {/each}
          <span class="playhead" style:left={pct(time)}></span>
        </div>
        <button type="button" class="addclip" onclick={pick}>Tambah klip</button>
      </div>
    </section>
    <div class="toolbar" role="toolbar" aria-label="Alat video" aria-orientation="vertical">
      {#each TABS as [id, name, icon] (id)}<button type="button" aria-pressed={store.movieTab === id} onclick={() => { store.movieTab = id; if (id === 'transition') joint = Math.min(at, Math.max(0, movie.clips.length - 2)); }}><Icon name={icon} />{name}</button>{/each}
    </div>
    <aside class="tools plain" aria-label="Pengaturan video">
      {#key store.movieTab}<div class="panel">
        {#if store.movieTab === 'clip'}{#key clip.id}<ClipPanel {item} {clip} {seg} {time} {seek} />{/key}
        {:else if store.movieTab === 'transition'}{#key spot}<TransitionPanel index={spot} play={playJoint} {pictures} />{/key}
        {:else if store.movieTab === 'animation'}<AnimationPanel {clip} {seg} {playRange} {pictures} />
        {:else if store.movieTab === 'music'}<MusicPanel {clip} {plan} />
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

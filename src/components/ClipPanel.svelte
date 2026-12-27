<script>
  import { findSlow } from '../lib/motion.js';
  import { part, round, timeMap } from '../lib/movie.js';
  import { store } from '../lib/store.svelte.js';
  import Slider from './Slider.svelte';
  import Trimmer from './Trimmer.svelte';

  let { item, clip, seg, time, seek } = $props();
  const { movie } = $derived(store), video = $derived(item.kind === 'video');
  const local = $derived(time - seg.start), inside = $derived(local >= 0 && local <= seg.length), at = $derived(inside ? seg.map.source(local) : null), index = $derived(movie.clips.indexOf(clip));
  const seekSource = s => seek(seg.start + timeMap($state.snapshot(clip)).result(s));

  function split() {
    if (at == null || at - clip.a < .2 || clip.b - at < .2) return store.say('Geser garis putar ke tengah klip dulu, lalu belah.', 'error');
    const plain = $state.snapshot(clip), second = part(plain, round(at), clip.b, store.newId(), false, true);
    movie.clips.splice(index, 1, part(plain, clip.a, round(at), clip.id, true, false), second);
    store.clipId = second.id;
  }
  function shift(by) { const j = index + by; if (j < 0 || j >= movie.clips.length) return; const [c] = movie.clips.splice(index, 1); movie.clips.splice(j, 0, c); }
  function copy() { const c = { ...$state.snapshot(clip), id: store.newId() }; movie.clips.splice(index + 1, 0, c); store.clipId = c.id; }
  function remove() { movie.clips.splice(index, 1); store.clipId = (movie.clips[index] ?? movie.clips.at(-1))?.id ?? null; }

  const search = () => store.run('AI membaca gerakan video', async (job, abort) => {
    job.progress = 0; job.cancel = () => abort.abort();
    const found = await findSlow(item, clip.a, clip.b, p => { job.progress = p; }, abort.signal);
    if (!found.length) return store.say('Tidak ada gerakan yang cukup jelas untuk diperlambat. Tambahkan sendiri di posisi yang Anda mau.', 'error');
    clip.slow = found.map(f => ({ ...f, id: store.newId() }));
    seekSource(found[0].a);
    store.say(`${found.length} momen slow motion ditemukan`);
  });
  function addSlow() {
    const mid = at ?? (clip.a + clip.b) / 2, half = Math.min(.75, (clip.b - clip.a) / 3), a = Math.max(clip.a, Math.min(clip.b - half * 2, mid - half));
    if (clip.slow.some(s => a < s.b && a + half * 2 > s.a)) return store.say('Di posisi ini sudah ada slow motion.', 'error');
    clip.slow.push({ id: store.newId(), a: round(a), b: round(a + half * 2), rate: .4 });
  }
</script>

<h2 class="clipname">{item.name}</h2>
{#if video}
  <h3>Pangkas</h3>
  <Trimmer {item} {clip} {at} onseek={seekSource} />
  <div class="pair times">
    <label>Mulai <input type="number" min="0" max={clip.b - .2} step="0.1" value={clip.a} onchange={e => clip.a = round(Math.max(0, Math.min(clip.b - .2, +e.currentTarget.value || 0)))}></label>
    <label>Akhir <input type="number" min={clip.a + .2} max={item.duration} step="0.1" value={clip.b} onchange={e => clip.b = round(Math.min(item.duration, Math.max(clip.a + .2, +e.currentTarget.value || item.duration)))}></label>
  </div>
  <p class="note">Dipakai {(clip.b - clip.a).toFixed(1)} dari {item.duration.toFixed(1)} detik. Setelah kecepatan dihitung jadi {seg.length.toFixed(1)} detik.</p>
{:else}
  <Slider label="Lama tampil" bind:value={() => round(clip.b - clip.a), v => clip.b = clip.a + v} min={.3} max={15} step={.1} neutral={3} unit=" dtk" />
{/if}
<div class="pair">
  {#if video}<button type="button" class="quiet" onclick={split}>Belah di sini</button>{/if}
  <button type="button" class="quiet" onclick={copy}>Gandakan</button><button type="button" class="quiet" onclick={remove}>Hapus klip</button>
</div>
<div class="pair"><button type="button" class="quiet" disabled={!index} onclick={() => shift(-1)}>Pindah ke kiri</button><button type="button" class="quiet" disabled={index === movie.clips.length - 1} onclick={() => shift(1)}>Pindah ke kanan</button></div>

{#if video}
  <h3>Slow motion</h3>
  <button type="button" class="primary" disabled={!!store.job} onclick={search}>Cari momen slow motion otomatis</button>
  {#if clip.slow.length}
    <ul class="rows">
      {#each clip.slow as s (s.id)}
        <li>
          <button type="button" onclick={() => seekSource(s.a)}>{s.a.toFixed(1)} sampai {s.b.toFixed(1)} dtk{#if s.why}<small>{s.why}</small>{/if}</button>
          <select class="rate" aria-label="Kecepatan" bind:value={s.rate}>{#each [.5, .4, .3, .25, .2, .125] as r (r)}<option value={r}>{r}×</option>{/each}</select>
          <button type="button" class="x" aria-label="Hapus slow motion ini" onclick={() => clip.slow.splice(clip.slow.indexOf(s), 1)}>×</button>
        </li>
      {/each}
    </ul>
    <p class="note">Geser atau tarik kotak jingga di atas untuk mengaturnya. Frame antara dibuat saat export, jadi hasil akhirnya lebih halus daripada pratinjau.</p>
  {/if}
  <button type="button" class="quiet" onclick={addSlow}>Tambah di posisi ini</button>
  <Slider label="Kecepatan seluruh klip" bind:value={() => Math.round(clip.speed * 100), v => clip.speed = v / 100} min={25} max={400} step={5} neutral={100} unit="%" />
  <Slider label="Suara asli" bind:value={clip.volume} min={0} neutral={100} unit="%" />
{/if}
<button type="button" class="quiet" onclick={() => { store.currentId = item.id; store.view = 'editor'; }}>Edit warna dan efek klip ini</button>

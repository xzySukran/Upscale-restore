<script>
  // Titik di tengah = tidak berubah. Ke pojok hitam makin gelap, ke pojok putih makin terang.
  let { x = $bindable(), y = $bindable(), color, onmove } = $props();
  let pad;
  const tone = $derived(Math.round((x - y) * 50));
  const words = $derived(tone === 0 ? 'Tidak berubah' : tone > 0 ? `Lebih terang ${tone}%` : `Lebih gelap ${-tone}%`);
  const clamp = v => Math.min(1, Math.max(-1, v));
  const move = (nx, ny) => { x = clamp(nx); y = clamp(ny); onmove?.(); };

  function drag(e) {
    if (e.type === 'pointerdown') { pad.setPointerCapture(e.pointerId); pad.focus({ preventScroll: true }); }
    else if (!pad.hasPointerCapture(e.pointerId)) return;
    const r = pad.getBoundingClientRect();
    let nx = (e.clientX - r.left) / r.width * 2 - 1, ny = (e.clientY - r.top) / r.height * 2 - 1;
    if (Math.hypot(nx, ny) < .07) nx = ny = 0;   // menempel di tengah
    move(nx, ny);
  }
  function key(e) {
    const step = e.shiftKey ? .1 : .02;
    const go = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (go) { const v = clamp((x - y) / 2 + go * step); move(v, -v); }
    else if (e.key === 'Home') move(-1, 1); else if (e.key === 'End') move(1, -1); else if (e.key === '0') move(0, 0);
    else return;
    e.preventDefault();
  }
</script>

<div class="tone">
  <div class="pad" bind:this={pad} role="slider" tabindex="0" aria-label="Gelap terang warna" aria-valuemin="-100" aria-valuemax="100" aria-valuenow={tone} aria-valuetext={words}
    onpointerdown={drag} onpointermove={drag} onkeydown={key} ondblclick={() => move(0, 0)}>
    <span class="dot" style:left="{(x + 1) * 50}%" style:top="{(y + 1) * 50}%" style:background={color}></span>
  </div>
  <p aria-hidden="true">{words}</p>
  <button type="button" class="quiet" onclick={() => move(0, 0)}>Ke tengah</button>
</div>

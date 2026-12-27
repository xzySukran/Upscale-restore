/** Gambar untuk layer: id -> ImageBitmap. Disimpan di luar data edit karena tidak bisa dijadikan JSON. */
export const assets = new Map();
export const BLENDS = { 'source-over': 'Normal', multiply: 'Multiply', screen: 'Screen', overlay: 'Overlay', 'soft-light': 'Soft light', lighten: 'Lighten', darken: 'Darken', 'color-dodge': 'Color dodge', color: 'Color', luminosity: 'Luminosity' };
export const FONTS = { 'Archivo Variable': 'Archivo', Georgia: 'Georgia', 'Times New Roman': 'Times', 'Courier New': 'Courier', Impact: 'Impact', 'Brush Script MT': 'Tulisan tangan' };

const measure = new OffscreenCanvas(1, 1).getContext('2d');
const fontOf = (l, px) => `${l.italic ? 'italic ' : ''}${l.bold ? 800 : 450} ${px}px "${l.font}", sans-serif`;
const lines = l => l.text.split('\n');

/** Lebar dan tinggi layer dalam piksel, untuk kanvas dengan sisi pendek `short`. */
export function layerBox(l, short) {
  if (l.type === 'image') { const a = assets.get(l.asset), w = l.size * short; return { width: w, height: a ? w * a.height / a.width : w }; }
  const px = l.size * short;
  measure.font = fontOf(l, px);
  return { width: Math.max(px * .5, ...lines(l).map(t => measure.measureText(t).width)), height: px * 1.15 * lines(l).length };
}

export function drawLayers(ctx, layers) {
  const { width: w, height: h } = ctx.canvas, short = Math.min(w, h);
  for (const l of layers) {
    if (!l.on) continue;
    const box = layerBox(l, short);
    ctx.save();
    ctx.globalAlpha = l.opacity / 100;
    ctx.globalCompositeOperation = l.blend;
    ctx.translate(l.x * w, l.y * h);
    ctx.rotate(l.angle * Math.PI / 180);
    if (l.shadow) Object.assign(ctx, { shadowColor: '#000b', shadowBlur: short * .012, shadowOffsetY: short * .004 });
    if (l.type === 'image') { const a = assets.get(l.asset); if (a) ctx.drawImage(a, -box.width / 2, -box.height / 2, box.width, box.height); }
    else {
      const px = l.size * short;
      Object.assign(ctx, { font: fontOf(l, px), fillStyle: l.color, textAlign: 'center', textBaseline: 'middle' });
      lines(l).forEach((t, i) => ctx.fillText(t, 0, (i + .5) * px * 1.15 - box.height / 2));
    }
    ctx.restore();
  }
}

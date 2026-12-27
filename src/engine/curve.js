/** Kurva halus yang tidak pernah berbalik arah (Fritsch-Carlson) melalui titik-titik [x, y] 0..1. */
export function sample(points, size = 256) {
  const p = [...points].sort((a, b) => a[0] - b[0]), n = p.length;
  const d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / Math.max(1e-6, q[0] - p[i][0]));
  const m = p.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  d.forEach((s, i) => {
    if (!s) { m[i] = m[i + 1] = 0; return; }
    const a = m[i] / s, b = m[i + 1] / s, h = Math.hypot(a, b);
    if (h > 3) { m[i] = 3 * a / h * s; m[i + 1] = 3 * b / h * s; }
  });
  return Float32Array.from({ length: size }, (_, k) => {
    const x = k / (size - 1);
    if (x <= p[0][0]) return p[0][1];
    if (x >= p[n - 1][0]) return p[n - 1][1];
    const i = p.findIndex((q, j) => j && x <= q[0]) - 1, h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, u = 1 - t;
    return (1 + 2 * t) * u * u * p[i][1] + t * u * u * h * m[i] + t * t * (3 - 2 * t) * p[i + 1][1] - t * t * u * h * m[i + 1];
  });
}
const straight = pts => pts.length === 2 && pts[0][0] === 0 && pts[0][1] === 0 && pts[1][0] === 1 && pts[1][1] === 1;

export function curveLut(curve) {
  if (Object.values(curve).every(straight)) return null;
  const master = sample(curve.rgb), lut = new Uint8Array(1024);
  ['r', 'g', 'b'].forEach((k, c) => {
    const own = sample(curve[k]);
    for (let i = 0; i < 256; i++) lut[i * 4 + c] = Math.round(Math.min(1, Math.max(0, own[Math.round(Math.min(1, Math.max(0, master[i])) * 255)])) * 255);
  });
  return lut;
}

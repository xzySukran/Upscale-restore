// Filter CSS dari versi lama, digabung menjadi satu matriks warna (rumus W3C Filter Effects).
const mix = (a, b) => t => a + (b - a) * t;
const lumaMatrix = (r, g, b, s) => [
  r + (1 - r) * s, g - g * s, b - b * s,
  r - r * s, g + (1 - g) * s, b - b * s,
  r - r * s, g - g * s, b + (1 - b) * s];
const scale = k => [k, 0, 0, 0, k, 0, 0, 0, k];

const filters = {
  brightness: v => [scale(v), 0],
  contrast: v => [scale(v), .5 - v / 2],
  saturate: v => [lumaMatrix(.213, .715, .072, v), 0],
  grayscale: v => [lumaMatrix(.2126, .7152, .0722, 1 - v), 0],
  sepia: v => {
    const to = [.393, .769, .189, .349, .686, .168, .272, .534, .131];
    return [scale(1).map((x, i) => mix(x, to[i])(v)), 0];
  },
  hue: deg => {
    const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
    return [[
      .213 + c * .787 - s * .213, .715 - c * .715 - s * .715, .072 - c * .072 + s * .928,
      .213 - c * .213 + s * .143, .715 + c * .285 + s * .140, .072 - c * .072 - s * .283,
      .213 - c * .213 - s * .787, .715 - c * .715 + s * .715, .072 + c * .928 + s * .072], 0];
  },
};

/** ops: [['saturate', 1.4], ...] berurutan seperti pada CSS. Kembalikan {matrix, offset} baris-utama. */
export function compose(ops = []) {
  let matrix = scale(1), offset = [0, 0, 0];
  for (const [name, value] of ops) {
    const [m, k] = filters[name](value);
    const row = i => [m[i * 3], m[i * 3 + 1], m[i * 3 + 2]];
    const next = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) next.push(row(i).reduce((sum, v, n) => sum + v * matrix[n * 3 + j], 0));
    offset = [0, 1, 2].map(i => row(i).reduce((sum, v, n) => sum + v * offset[n], k));
    matrix = next;
  }
  return { matrix, offset };
}

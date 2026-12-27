/** Susunan kolase. Tiap huruf = satu foto, "/" = baris baru. Tambah susunan = tambah satu baris. */
const parse = text => {
  const rows = text.split('/'), h = rows.length, w = rows[0].length, found = new Map();
  rows.forEach((row, y) => [...row].forEach((c, x) => { const b = found.get(c) ?? [x, y, x, y]; found.set(c, [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]); }));
  return [...found].sort(([a], [b]) => a < b ? -1 : 1).map(([, [x, y, r, b]]) => ({ x: x / w, y: y / h, w: (r - x + 1) / w, h: (b - y + 1) / h }));
};
const box = (x, y, w, h, more) => ({ x, y, w, h, ...more }), poly = (...p) => ({ shape: p });
const GRIDS = {
  1: ['A'],
  2: ['AB', 'A/B', 'AAB', 'ABB', 'A/A/B', 'A/B/B'],
  3: ['ABC', 'A/B/C', 'AA/BC', 'AB/CC', 'AB/AC', 'AB/CB', 'AAB/AAC', 'BAA/CAA', 'AA/AA/BC', 'BC/AA/AA', 'ABBC'],
  4: ['AB/CD', 'ABCD', 'A/B/C/D', 'AAA/BCD', 'ABC/DDD', 'AB/AC/AD', 'BA/CA/DA', 'AAB/CDD', 'ABB/CCD', 'AAAB/AAAC/AAAD', 'AAB/CDB/CDB', 'AB/AB/CB/CD'],
  5: ['AAABBB/CCDDEE', 'AABBCC/DDDEEE', 'AB/CD/EE', 'AAB/AAC/DEE', 'ABC/ADC/AEC', 'AABB/CDDE', 'AABC/AADE', 'BCAA/DEAA', 'AAB/DCB/DEE'],
  6: ['ABC/DEF', 'AB/CD/EF', 'AAB/AAC/DEF', 'ABC/DDE/DDF', 'AABB/CDEF', 'AB/AC/DE/FE', 'AAA/BCD/EEF'],
  7: ['ABC/DDD/EFG', 'AABB/CDEE/FFGG', 'AAB/AAC/DEF/GGF', 'ABCD/EEFG'],
  8: ['ABCD/EFGH', 'AB/CD/EF/GH', 'AAB/CDE/FGH', 'ABC/DEE/FGH'],
  9: ['ABC/DEF/GHI', 'AABC/AADE/FGHI'],
};
const FREE = [
  ['Miring dua', [box(0, 0, .6, 1, poly([0, 0], [1, 0], [.667, 1], [0, 1])), box(.4, 0, .6, 1, poly([.333, 0], [1, 0], [1, 1], [0, 1]))]],
  ['Miring datar', [box(0, 0, 1, .6, poly([0, 0], [1, 0], [1, .667], [0, 1])), box(0, .4, 1, .6, poly([0, .333], [1, 0], [1, 1], [0, 1]))]],
  ['Segitiga', [box(0, 0, 1, 1, poly([0, 0], [1, 0], [0, 1])), box(0, 0, 1, 1, poly([1, 0], [1, 1], [0, 1]))]],
  ['Miring tiga', [box(0, 0, .43, 1, poly([0, 0], [1, 0], [.55, 1], [0, 1])), box(.236, 0, .528, 1, poly([.367, 0], [1, 0], [.633, 1], [0, 1])), box(.57, 0, .43, 1, poly([.45, 0], [1, 0], [1, 1], [0, 1]))]],
  ['Jam pasir', [box(0, 0, 1, .5, poly([0, 0], [1, 0], [.5, 1])), box(.5, 0, .5, 1, poly([1, 0], [1, 1], [0, .5])), box(0, .5, 1, .5, poly([.5, 0], [1, 1], [0, 1])), box(0, 0, .5, 1, poly([0, 0], [1, .5], [0, 1]))]],
  ['Lingkaran tengah', [...parse('AB/CD'), box(.28, .28, .44, .44, { shape: 'circle', edge: true })]],
  ['Lingkaran di foto', [box(0, 0, 1, 1), box(.56, .6, .38, .34, { shape: 'circle', edge: true })]],
  ['Dua lingkaran', [box(.04, .04, .56, .5, { shape: 'circle' }), box(.4, .46, .56, .5, { shape: 'circle', edge: true })]],
  ['Sisipan', [box(0, 0, 1, 1), box(.58, .62, .37, .33, { edge: true })]],
  ['Dua sisipan', [box(0, 0, 1, 1), box(.06, .66, .4, .28, { edge: true }), box(.54, .66, .4, .28, { edge: true })]],
  ['Meja foto', [box(.05, .05, .52, .44, { turn: -5, edge: true }), box(.44, .16, .5, .4, { turn: 4, edge: true }), box(.08, .5, .5, .42, { turn: 3, edge: true }), box(.45, .54, .5, .4, { turn: -4, edge: true })]],
  ['Tumpuk tiga', [box(.06, .05, .6, .42, { turn: -4, edge: true }), box(.34, .3, .6, .42, { turn: 3, edge: true }), box(.08, .55, .6, .4, { turn: -2, edge: true })]],
  ['Majalah', [box(0, 0, .7, .62), box(.74, .06, .26, .27), box(.74, .37, .26, .25), box(.12, .67, .88, .33)]],
  ['Klise tiga', [box(.18, .03, .64, .3), box(.18, .35, .64, .3), box(.18, .67, .64, .3)]],
  ['Bingkai lebar', [box(.12, .12, .76, .76)]],
];
export const LAYOUTS = Object.freeze([
  ...Object.entries(GRIDS).flatMap(([n, list]) => list.map((text, i) => ({ id: `g${n}-${i + 1}`, name: `${n} foto, susunan ${i + 1}`, slots: parse(text) }))),
  ...FREE.map(([name, slots], i) => ({ id: `f${i + 1}`, name, slots })),
]);
export const layoutById = new Map(LAYOUTS.map(l => [l.id, l]));
export const COUNTS = ['Bebas', ...Object.keys(GRIDS)];

// Postingan menyambung. x dan lebar dihitung dalam halaman, jadi foto yang melewati angka bulat tersambung di dua halaman.
const pages = (n, make) => Array.from({ length: n }, (_, i) => make(i, n)).flat().filter(Boolean);
export const SEAMLESS = [
  { id: 'pano', name: 'Panorama', slots: n => [box(0, 0, n, 1)] },
  { id: 'bridge', name: 'Jembatan', slots: n => pages(n, i => [box(i + (i ? .3 : .08), .08, i && i < n - 1 ? .4 : .62, .84), i < n - 1 && box(i + .78, .24, .44, .52)]) },
  { id: 'across', name: 'Foto di sambungan', slots: n => { const w = (n - .14 - .06 * n) / (n + 1); return Array.from({ length: n + 1 }, (_, i) => box(.07 + i * (w + .06), i % 2 ? .22 : .08, w, .7)); } },
  { id: 'wave', name: 'Naik turun', slots: n => Array.from({ length: Math.round(n * 1.5) }, (_, i) => box(.05 + i * (n - .1) / Math.round(n * 1.5) + .015, i % 2 ? .3 : .08, (n - .1) / Math.round(n * 1.5) - .03, .62)) },
  { id: 'double', name: 'Dua baris', slots: n => { const k = Math.max(2, Math.round(n * 1.25)), w = n / k; return [...Array.from({ length: k }, (_, i) => box(i * w, 0, w, .5)), ...Array.from({ length: k + 1 }, (_, i) => box(Math.max(0, (i - .5) * w), .5, i === 0 || i === k ? w / 2 : w, .5))]; } },
  { id: 'desk', name: 'Meja foto', slots: n => pages(n, (i) => [box(i + .06, .07, .5, .4, { turn: i % 2 ? 3 : -4, edge: true }), box(i + (i < n - 1 ? .62 : .46), .3, i < n - 1 ? .62 : .48, .4, { turn: i % 2 ? -3 : 4, edge: true }), box(i + .1, .56, .46, .36, { turn: i % 2 ? -2 : 3, edge: true })]) },
  { id: 'film', name: 'Klise panjang', film: true, slots: n => { const k = Math.round(n * 1.35), w = n / k; return Array.from({ length: k }, (_, i) => box(i * w + .02, .24, w - .04, .52)); } },
  { id: 'rounds', name: 'Lingkaran menyambung', slots: n => [...pages(n, i => box(i + .1, .22, .8, .56, { shape: 'circle' })), ...pages(n - 1, i => box(i + .84, i % 2 ? .06 : .68, .32, .24, { shape: 'circle', edge: true }))] },
  { id: 'slant', name: 'Miring menyambung', slots: n => { const t = .22; return Array.from({ length: n + 1 }, (_, i) => { const l = Math.max(0, i - .5 - t / 2), r = Math.min(n, i + .5 + t / 2), w = r - l, first = !i, last = i === n; return box(l, 0, w, 1, poly([first ? 0 : t / w, 0], [1, 0], [last ? 1 : 1 - t / w, 1], [0, 1])); }); } },
  { id: 'hero', name: 'Pembuka besar', slots: n => [box(0, 0, 1.5, 1), ...pages(n - 1, i => { const x = i ? i + 1 : 1.5, w = i ? 1 : .5; return i % 2 ? [box(x, 0, w, .5), box(x, .5, w, .5)] : [box(x, 0, w, .62), box(x, .62, w, .38)]; })] },
  { id: 'backdrop', name: 'Latar panorama', slots: n => [box(0, 0, n, 1, { full: true }), ...pages(n, i => box(i + .17, i % 2 ? .3 : .14, .66, .56, { edge: true }))] },
  { id: 'thin', name: 'Kolom ramping', slots: n => { const k = n * 2 + 1, w = n / k; return Array.from({ length: k }, (_, i) => box(i * w, i % 3 === 1 ? .12 : 0, w, i % 3 === 2 ? .88 : i % 3 === 1 ? .88 : 1)); } },
];
export const seamlessById = new Map(SEAMLESS.map(l => [l.id, l]));

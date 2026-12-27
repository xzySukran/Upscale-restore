/**
 * Transisi antarklip. Tiap baris = nama + data:
 *   a, b    : gerak klip lama dan baru, { sifat: [dari, ke] }. Sifat: x, y, s (skala), r (putaran penuh), split, light, blur, sx, sy
 *   ease    : irama gerak          mask : [bentuk, sudut, jumlah, x, y], soft = kelembutan tepi
 *   top     : 1 = klip lama di atas, 2 = klip baru di atas, 0 = lebur
 *   warp    : [jenis, kekuatan]    tint : [warna, kekuatan] di tengah transisi    sweep : [warna, sudut, lebar, kekuatan]
 * Tambah transisi = tambah satu baris.
 */
export const TRANSITION_GROUPS = [['fade', 'Fade'], ['slide', 'Slide'], ['zoom', 'Zoom'], ['spin', 'Putar'], ['wipe', 'Usap'], ['shape', 'Bentuk'], ['glitch', 'Glitch'], ['light', 'Cahaya']];
const PI = Math.PI, hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const list = [];
const group = (id, rows) => rows.forEach(([name, look]) => list.push(Object.freeze({ id: `${id}-${name.toLowerCase().replace(/[^a-z\d]+/g, '-')}`, group: id, name, d: .6, ease: 'io', blur: 1, ...look })));

const FOUR = [['kiri', -1, 0], ['kanan', 1, 0], ['atas', 0, -1], ['bawah', 0, 1]];
const DIAGONAL = [['kiri atas', -1, -1], ['kanan atas', 1, -1], ['kiri bawah', -1, 1], ['kanan bawah', 1, 1]];
const EIGHT = [...FOUR, ...DIAGONAL], angle = (x, y) => Math.atan2(y, x);
const push = (x, y, more) => ({ top: 2, mask: ['all'], a: { x: [0, x], y: [0, y] }, b: { x: [-x, 0], y: [-y, 0] }, ...more });

const through = (name, color, more) => [name, { mask: ['cut'], tint: [hex(color), 1], blur: 0, d: .8, ...more }];
group('fade', [
  ['Lebur', { ease: 'lin' }], ['Lebur berputar', { mask: ['clock', -PI / 2, 1], soft: .7, d: .9 }], ['Lebur bergaris', { mask: ['blinds', PI / 2, 6], soft: .9, d: .9 }], ['Lebur bertitik', { mask: ['dots', 0, 10], soft: .7, d: .9 }],
  through('Lewat hitam', '#000000'), through('Lewat putih', '#ffffff'), through('Lewat abu-abu', '#8a8a88'), through('Lewat krem', '#e9dcc3'), through('Lewat merah', '#b3261c'), through('Lewat jingga', '#e8812c'),
  through('Lewat kuning', '#f0c43c'), through('Lewat hijau', '#1f5d43'), through('Lewat biru malam', '#0e1a38'), through('Lewat biru langit', '#8fc4e8'), through('Lewat ungu', '#4b2a78'), through('Lewat merah muda', '#f3b6c4'),
  through('Lewat toska', '#1f8f86'), through('Lewat cokelat', '#5a3a22'),
  ['Kabur lembut', { a: { blur: [0, .8] }, b: { blur: [.8, 0] } }], ['Kabur dalam', { a: { blur: [0, 1] }, b: { blur: [1, 0] }, d: 1.1 }], ['Fokus ulang', { a: { blur: [0, 1], s: [1, 1.08] }, b: { blur: [1, 0], s: [1.08, 1] }, d: .9, mirror: true }],
  ['Lebur dari terang', { mask: ['luma'], soft: .3, invert: true, d: .9 }], ['Lebur dari gelap', { mask: ['luma'], soft: .3, d: .9 }], ['Lebur kabut', { mask: ['noise', 0, 3], soft: .6, d: 1 }], ['Lebur asap', { mask: ['noise', 4, 6], soft: .4, d: 1 }],
  ['Lebur tinta', { mask: ['noise', 9, 2], soft: .12, d: 1.1 }], ['Lebur dari tengah', { mask: ['circle'], soft: .9 }], ['Lebur ke tengah', { mask: ['circle'], soft: .9, invert: true }], ['Lebur dari kiri', { mask: ['line', 0], soft: .9 }], ['Lebur dari kanan', { mask: ['line', PI], soft: .9 }],
  ['Lebur dari atas', { mask: ['line', PI / 2], soft: .9 }], ['Mimpi', { a: { blur: [0, .7], light: [1, 1.5] }, b: { blur: [.7, 0], light: [1.5, 1] }, d: 1.2 }],
]);
group('slide', [
  ...EIGHT.map(([n, x, y]) => [`Dorong ${n}`, push(x, y)]),
  ...EIGHT.map(([n, x, y]) => [`Tutup dari ${n}`, { top: 2, mask: ['all'], b: { x: [x, 0], y: [y, 0] }, a: { light: [1, .55] } }]),
  ...EIGHT.map(([n, x, y]) => [`Buka ke ${n}`, { top: 1, mask: ['none'], a: { x: [0, x], y: [0, y] }, b: { light: [.55, 1] } }]),
  ...FOUR.map(([n, x, y]) => [`Sabet ${n}`, { a: { x: [0, x * 1.6], y: [0, y * 1.6] }, b: { x: [-x * 1.6, 0], y: [-y * 1.6, 0] }, mask: ['mid'], mirror: true, ease: 'expo', blur: 3, d: .4 }]),
  ...FOUR.map(([n, x, y]) => [`Pantul dari ${n}`, { top: 2, mask: ['all'], b: { x: [x, 0], y: [y, 0] }, ease: 'bounce', blur: 0, d: .9 }]),
  ['Dorong kiri lentur', push(-1, 0, { ease: 'back' })], ['Dorong kanan lentur', push(1, 0, { ease: 'back' })],
]);
const corner = (n, x, y) => [`Masuk ke ${n}`, { mask: ['mid'], a: { s: [1, 4], x: [0, -x * 1.5], y: [0, -y * 1.5] }, b: { s: [.6, 1] }, mirror: true, ease: 'expo', blur: 1.4 }];
group('zoom', [
  ['Zoom masuk', { mask: ['mid'], a: { s: [1, 3] }, b: { s: [.5, 1] }, mirror: true, ease: 'expo', blur: 1.6, d: .5 }], ['Zoom keluar', { mask: ['mid'], a: { s: [1, .4] }, b: { s: [2.6, 1] }, mirror: true, ease: 'expo', blur: 1.6, d: .5 }],
  ['Zoom masuk lembut', { a: { s: [1, 1.5] }, b: { s: [.8, 1] }, mirror: true, d: .9 }], ['Zoom keluar lembut', { a: { s: [1, .8] }, b: { s: [1.5, 1] }, mirror: true, d: .9 }],
  ['Zoom kilat', { mask: ['mid'], a: { s: [1, 6] }, b: { s: [.3, 1] }, mirror: true, ease: 'expo', blur: 2.4, d: .3 }], ['Zoom kilat keluar', { mask: ['mid'], a: { s: [1, .2] }, b: { s: [5, 1] }, mirror: true, ease: 'expo', blur: 2.4, d: .3 }],
  ['Tembus', { top: 1, mask: ['fade'], a: { s: [1, 3.5] }, b: { s: [.85, 1] }, ease: 'in', d: .7 }], ['Mundur dan hilang', { top: 1, mask: ['fade'], a: { s: [1, .2] }, b: { s: [1.1, 1] }, d: .7 }],
  ['Muncul dari titik', { top: 2, mask: ['all'], b: { s: [0, 1] }, ease: 'out', blur: 0 }], ['Muncul lentur', { top: 2, mask: ['all'], b: { s: [0, 1] }, ease: 'back', blur: 0, d: .7 }], ['Muncul memantul', { top: 2, mask: ['all'], b: { s: [0, 1] }, ease: 'bounce', blur: 0, d: .9 }],
  ['Menyusut ke titik', { top: 1, mask: ['none'], a: { s: [1, 0] }, ease: 'in', blur: 0 }], ['Jatuh dari depan', { top: 2, mask: ['quick'], b: { s: [2.4, 1] }, ease: 'out', d: .6 }],
  ...EIGHT.map(([n, x, y]) => corner(n, x * .5, y * .5)),
  ['Zoom pecah warna', { mask: ['mid'], a: { s: [1, 2.4], split: [0, .05] }, b: { s: [.6, 1], split: [.05, 0] }, mirror: true, ease: 'expo', d: .5 }], ['Zoom kabur', { a: { s: [1, 1.8], blur: [0, .8] }, b: { s: [.7, 1], blur: [.8, 0] }, mirror: true, d: .7 }],
  ['Zoom melebar', { mask: ['mid'], a: { sx: [1, 5] }, b: { sx: [.3, 1] }, mirror: true, ease: 'expo', d: .5 }], ['Zoom meninggi', { mask: ['mid'], a: { sy: [1, 5] }, b: { sy: [.3, 1] }, mirror: true, ease: 'expo', d: .5 }],
  ['Zoom cembung', { mask: ['mid'], a: { s: [1, 2] }, b: { s: [.6, 1] }, warp: [7, 1.3], mirror: true, ease: 'expo' }], ['Zoom putih', { mask: ['mid'], a: { s: [1, 2] }, b: { s: [.7, 1] }, tint: [hex('#ffffff'), .8], mirror: true, ease: 'expo' }],
  ['Zoom hitam', { mask: ['cut'], a: { s: [1, 1.6] }, b: { s: [.8, 1] }, tint: [hex('#000000'), 1], mirror: true }], ['Zoom lingkaran', { mask: ['circle'], soft: .05, b: { s: [1.5, 1] }, mirror: true }],
  ['Pintu masuk', { top: 2, mask: ['all'], b: { sx: [0, 1] }, blur: 0 }], ['Tirai masuk', { top: 2, mask: ['all'], b: { sy: [0, 1] }, blur: 0 }],
]);
const turn = (r, more) => ({ mask: ['mid'], a: { r: [0, r] }, b: { r: [-r, 0] }, mirror: true, ease: 'expo', blur: 1.2, ...more });
group('spin', [
  ['Putar kanan', turn(.25)], ['Putar kiri', turn(-.25)], ['Putar setengah kanan', turn(.5)], ['Putar setengah kiri', turn(-.5)], ['Putar penuh kanan', turn(1, { d: .8 })], ['Putar penuh kiri', turn(-1, { d: .8 })],
  ['Putar tipis kanan', turn(.06, { d: .4 })], ['Putar tipis kiri', turn(-.06, { d: .4 })], ['Putar kilat kanan', turn(.5, { d: .28, blur: 2 })], ['Putar kilat kiri', turn(-.5, { d: .28, blur: 2 })],
  ...[['masuk kanan', .25, 1], ['masuk kiri', -.25, 1], ['keluar kanan', .25, 0], ['keluar kiri', -.25, 0]].map(([n, r, inward]) => [`Putar ${n}`, turn(r, { a: { r: [0, r], s: inward ? [1, 2.6] : [1, .5] }, b: { r: [-r, 0], s: inward ? [.5, 1] : [2.6, 1] } })]),
  ...[['kanan', 1], ['kiri', -1]].map(([n, k]) => [`Pusaran ${n}`, { warp: [5, k * 1.6], mirror: true, d: .9 }]), ['Pusaran dalam', { warp: [5, 3], a: { s: [1, 1.4] }, b: { s: [1.4, 1] }, mirror: true, d: 1 }], ['Pusaran zoom', { mask: ['mid'], warp: [5, 2], a: { s: [1, 3] }, b: { s: [.5, 1] }, mirror: true, ease: 'expo' }],
  ...[['kanan', 1], ['kiri', -1]].map(([n, k]) => [`Lempar ${n}`, { top: 1, mask: ['none'], a: { x: [0, k * 1.5], y: [0, .5], r: [0, k * .2] }, b: { s: [.9, 1] }, ease: 'in', d: .7 }]),
  ...[['kanan', 1], ['kiri', -1]].map(([n, k]) => [`Gulung dari ${n}`, { top: 2, mask: ['all'], b: { x: [k * 1.3, 0], r: [k * .5, 0] }, ease: 'out', d: .8 }]),
  ['Jatuh berputar', { top: 1, mask: ['none'], a: { y: [0, 1.6], r: [0, .12] }, ease: 'in', d: .8 }], ['Naik berputar', { top: 2, mask: ['all'], b: { y: [1.5, 0], r: [.12, 0] }, ease: 'back', d: .8 }],
  ['Muncul berputar', { top: 2, mask: ['all'], b: { s: [0, 1], r: [-1, 0] }, ease: 'out', d: .8 }], ['Hilang berputar', { top: 1, mask: ['none'], a: { s: [1, 0], r: [0, 1] }, ease: 'in', d: .8 }], ['Balik kartu datar', { mask: ['cut'], a: { sx: [1, 0] }, b: { sx: [0, 1] }, half: true, blur: 0, d: .6 }],
  ['Balik kartu tegak', { mask: ['cut'], a: { sy: [1, 0] }, b: { sy: [0, 1] }, half: true, blur: 0, d: .6 }], ['Putar pecah warna', turn(.25, { a: { r: [0, .25], split: [0, .05] }, b: { r: [-.25, 0], split: [.05, 0] } })], ['Putar kabur', turn(.12, { mask: ['fade'], a: { r: [0, .12], blur: [0, .8] }, b: { r: [-.12, 0], blur: [.8, 0] }, d: .8 })],
  ['Goyang jungkat', { mask: ['mid'], a: { r: [0, .1], y: [0, .2] }, b: { r: [-.1, 0], y: [-.2, 0] }, mirror: true, ease: 'back', d: .5 }],
]);
group('wipe', [
  ...EIGHT.map(([n, x, y]) => [`Usap ke ${n}`, { mask: ['line', angle(-x, -y) + PI], soft: .01, blur: 0 }]), ...EIGHT.map(([n, x, y]) => [`Usap lembut ke ${n}`, { mask: ['line', angle(-x, -y) + PI], soft: .35, blur: 0, d: .8 }]),
  ['Jarum jam', { mask: ['clock', -PI / 2, 1], blur: 0, d: .9 }], ['Dua jarum', { mask: ['clock', -PI / 2, 2], blur: 0, d: .8 }], ['Kipas empat', { mask: ['clock', 0, 4], blur: 0, d: .7 }], ['Kipas delapan', { mask: ['clock', 0, 8], blur: 0, d: .7 }],
  ['Tirai datar', { mask: ['blinds', PI / 2, 8], blur: 0 }], ['Tirai tegak', { mask: ['blinds', 0, 10], blur: 0 }], ['Tirai miring', { mask: ['blinds', PI / 4, 9], blur: 0 }], ['Tirai rapat', { mask: ['blinds', PI / 2, 24], blur: 0 }],
  ['Pintu buka', { mask: ['doors', 0], blur: 0 }], ['Pintu tutup', { mask: ['doors', 0], invert: true, blur: 0 }], ['Layar buka', { mask: ['doors', PI / 2], blur: 0 }], ['Layar tutup', { mask: ['doors', PI / 2], invert: true, blur: 0 }],
  ['Belah miring', { mask: ['doors', PI / 4], blur: 0 }], ['Ombak kanan', { mask: ['wavy', 0, 3], blur: 0, d: .8 }], ['Ombak bawah', { mask: ['wavy', PI / 2, 3], blur: 0, d: .8 }], ['Sobek kanan', { mask: ['torn', 0, 8], blur: 0, d: .8 }], ['Sobek bawah', { mask: ['torn', PI / 2, 8], blur: 0, d: .8 }],
]);
group('shape', [
  ['Lingkaran buka', { mask: ['circle'] }], ['Lingkaran tutup', { mask: ['circle'], invert: true }], ['Lingkaran lembut', { mask: ['circle'], soft: .3 }], ...DIAGONAL.map(([n, x, y]) => [`Lingkaran dari ${n}`, { mask: ['circle', 0, 1, x * .5, y * .5] }]),
  ['Kotak buka', { mask: ['box'] }], ['Kotak tutup', { mask: ['box'], invert: true }], ['Belah ketupat buka', { mask: ['diamond'] }], ['Belah ketupat tutup', { mask: ['diamond'], invert: true }],
  ['Segitiga', { mask: ['poly', PI, 3] }], ['Segitiga terbalik', { mask: ['poly', 0, 3] }], ['Segi lima', { mask: ['poly', PI, 5] }], ['Segi enam', { mask: ['poly', 0, 6] }], ['Segi enam tutup', { mask: ['poly', 0, 6], invert: true }], ['Segi delapan', { mask: ['poly', .39, 8] }],
  ['Bintang', { mask: ['star', PI, 5] }], ['Bintang tutup', { mask: ['star', PI, 5], invert: true }], ['Bintang delapan', { mask: ['star', 0, 8] }], ['Bunga', { mask: ['star', 0, 12], soft: .1 }], ['Hati', { mask: ['heart'], d: .8 }], ['Hati tutup', { mask: ['heart'], invert: true, d: .8 }],
  ['Spiral', { mask: ['spiral', 0, 3], d: 1 }], ['Spiral rapat', { mask: ['spiral', 0, 8], d: 1 }], ['Ubin acak', { mask: ['tiles', 0, 7], soft: .2 }], ['Ubin kecil acak', { mask: ['tiles', 0, 18], soft: .2 }], ['Ubin ke kanan', { mask: ['cascade', 0, 7], soft: .15, d: .8 }], ['Ubin ke bawah', { mask: ['cascade', PI / 2, 7], soft: .15, d: .8 }],
  ['Ubin miring', { mask: ['cascade', PI / 4, 9], soft: .15, d: .8 }], ['Titik cetak', { mask: ['dots', 0, 16], soft: .1 }], ['Titik besar', { mask: ['dots', PI / 4, 6], soft: .05 }],
].map(([n, l]) => [n, { blur: 0, soft: .008, ...l }]));
const split = v => ({ a: { split: [0, v] }, b: { split: [v, 0] } });
group('glitch', [
  ['Glitch blok', { mask: ['mid'], warp: [2, 1], ...split(.03), d: .4 }], ['Glitch blok kuat', { mask: ['mid'], warp: [2, 2], ...split(.07), d: .5 }], ['Glitch kilat', { mask: ['mid'], warp: [2, 1.4], ...split(.05), d: .2 }], ['Glitch panjang', { mask: ['fade'], warp: [2, 1], ...split(.04), d: 1 }],
  ['Pecah warna', { ...split(.08), d: .5 }], ['Pecah warna kilat', { mask: ['mid'], ...split(.12), d: .25 }], ['Pecah warna dan zoom', { mask: ['mid'], a: { split: [0, .08], s: [1, 1.5] }, b: { split: [.08, 0], s: [1.5, 1] }, mirror: true, d: .45 }],
  ['Pita VHS', { mask: ['mid'], warp: [9, 1], ...split(.02), d: .5 }], ['Pita VHS rusak', { mask: ['mid'], warp: [9, 2.6], ...split(.04), d: .7 }], ['Gulung TV', { mask: ['mid'], a: { y: [0, 1] }, b: { y: [-1, 0] }, warp: [9, .6], mirror: true, d: .5 }], ['TV mati', { mask: ['cut'], a: { sy: [1, .004] }, b: { sy: [.004, 1] }, half: true, tint: [hex('#ffffff'), .35], d: .6 }],
  ['Piksel', { mask: ['mid'], warp: [3, 1], d: .7 }], ['Piksel halus', { warp: [3, .35], d: .7 }], ['Piksel pecah warna', { mask: ['mid'], warp: [3, .7], ...split(.06), d: .5 }], ['Piksel zoom', { mask: ['mid'], warp: [3, .8], a: { s: [1, 1.6] }, b: { s: [.8, 1] }, mirror: true, d: .6 }],
  ['Riak air', { warp: [4, 1], mirror: true, d: .9 }], ['Riak kuat', { warp: [4, 2.6], mirror: true, d: .9 }], ['Ombak', { warp: [1, 1], mirror: true, d: .9 }], ['Ombak kuat', { warp: [1, 3], mirror: true, d: .9 }], ['Cair', { warp: [8, 1], mirror: true, d: 1 }], ['Meleleh', { warp: [8, 2.4], mirror: true, a: { y: [0, .3] }, b: { y: [-.3, 0] }, d: 1.1 }],
  ['Irisan tegak', { mask: ['mid'], warp: [6, 1], mirror: true, ease: 'expo', d: .6 }], ['Irisan pecah', { mask: ['mid'], warp: [6, 2], ...split(.04), mirror: true, ease: 'expo', d: .6 }], ['Cembung', { warp: [7, 1.6], mirror: true, d: .6 }], ['Cekung', { warp: [7, -.9], mirror: true, d: .6 }],
  ['Kedip digital', { mask: ['tiles', 0, 12], warp: [2, .8], ...split(.03), d: .4 }], ['Data rusak', { mask: ['tiles', 0, 30], warp: [3, .3], ...split(.05), d: .5 }], ['Baris rusak', { mask: ['blinds', PI / 2, 40], warp: [9, 1], d: .5 }], ['Sinyal hilang', { mask: ['cut'], warp: [9, 2], tint: [hex('#0b1240'), .9], d: .6 }],
  ['Glitch putih', { mask: ['mid'], warp: [2, 1.3], tint: [hex('#ffffff'), .6], d: .35 }], ['Getar', { mask: ['mid'], warp: [2, .3], a: { x: [0, .08], y: [0, -.06] }, b: { x: [-.08, 0], y: [.06, 0] }, mirror: true, ease: 'elastic', d: .4 }], ['Glitch miring', { mask: ['mid'], a: { r: [0, .05], split: [0, .06] }, b: { r: [-.05, 0], split: [.06, 0] }, warp: [2, 1], mirror: true, d: .4 }],
].map(([n, l]) => [n, { ease: 'lin', blur: .6, mirror: true, ...l }]));
const flash = (n, c, k = 1, d = .4, more) => [n, { mask: ['mid'], tint: [hex(c), k], blur: 0, d, ...more }], leak = (n, c, a, more) => [n, { sweep: [hex(c), a, .42, 1.5], d: .9, blur: 0, ...more }];
group('light', [
  flash('Kilat putih', '#ffffff'), flash('Kilat lembut', '#ffffff', .6, .7), flash('Kilat zoom', '#ffffff', .9, .45, { a: { s: [1, 1.7] }, b: { s: [1.7, 1] }, blur: 1.5, mirror: true }), flash('Kilat hangat', '#ffd9a0'), flash('Kilat emas', '#ffb347'), flash('Kilat jingga', '#ff7a2a'), flash('Kilat merah', '#ff3524'), flash('Kilat merah muda', '#ff8fb0'), flash('Kilat biru', '#6fb4ff'), flash('Kilat toska', '#5fe0cf'), flash('Kilat ungu', '#a67bff'),
  flash('Kilat kabur', '#ffffff', .75, .6, { a: { blur: [0, 1] }, b: { blur: [1, 0] } }), ['Terbakar terang', { a: { light: [1, 5] }, b: { light: [5, 1] }, d: .8 }], ['Terbakar dan kabur', { a: { light: [1, 4], blur: [0, .8] }, b: { light: [4, 1], blur: [.8, 0] }, d: .9 }], ['Redup lalu terang', { mask: ['cut'], a: { light: [1, 0] }, b: { light: [0, 1] }, half: true, d: .8 }],
  leak('Bocor jingga', '#ff7a1e', 0), leak('Bocor merah', '#ff2e1c', .3), leak('Bocor emas', '#ffbf4a', PI), leak('Bocor merah muda', '#ff5c8d', -.3), leak('Bocor ungu', '#9a5cff', PI + .4), leak('Bocor biru', '#3f8cff', 0), leak('Bocor toska', '#2fd6c2', PI), leak('Bocor dari atas', '#ff9d3c', PI / 2), leak('Bocor dari bawah', '#ff6a2e', -PI / 2),
  leak('Film terbakar', '#ff5a14', .2, { sweep: [hex('#ff5a14'), .2, .8, 2.4], mask: ['torn', .2, 4], soft: .3, d: 1.1 }), leak('Film terbakar kiri', '#ff7a24', PI - .2, { sweep: [hex('#ff7a24'), PI - .2, .8, 2.4], mask: ['torn', PI - .2, 4], soft: .3, d: 1.1 }), leak('Sinar melintas', '#ffffff', .5, { sweep: [hex('#ffffff'), .5, .12, 1.6], mask: ['line', .5], soft: .05, d: .7 }), leak('Sinar emas melintas', '#ffd27a', .5, { sweep: [hex('#ffd27a'), .5, .16, 1.8], mask: ['line', .5], soft: .08, d: .7 }),
  leak('Sinar biru melintas', '#9fd0ff', PI - .5, { sweep: [hex('#9fd0ff'), PI - .5, .14, 1.8], mask: ['line', PI - .5], soft: .08, d: .7 }), leak('Lampu mobil', '#fff3d6', 0, { sweep: [hex('#fff3d6'), 0, .3, 2], mask: ['line', 0], soft: .2, d: .6 }), flash('Lampu disko', '#ff4fd8', .7, .5, { warp: [5, .3] }), leak('Fajar', '#ffb070', PI / 2, { sweep: [hex('#ffb070'), -PI / 2, .9, 1.6], d: 1.4 }),
]);
export const TRANSITIONS = Object.freeze(list);
export const transitionById = new Map(list.map(t => [t.id, t]));

/** Animasi satu klip: Masuk (di awal), Keluar (di akhir), dan Berulang (selama klip tampil). */
export const ANIMATION_GROUPS = [['in', 'Masuk'], ['out', 'Keluar'], ['loop', 'Berulang']];
const enter = [
  ['Pudar', { alpha: [0, 1] }, 'lin'], ...FOUR.map(([n, x, y]) => [`Geser dari ${n}`, { x: [x, 0], y: [y, 0] }, 'out']), ...FOUR.map(([n, x, y]) => [`Melayang dari ${n}`, { x: [x * .18, 0], y: [y * .18, 0], alpha: [0, 1] }, 'out']),
  ['Zoom mendekat', { s: [.4, 1], alpha: [0, 1] }, 'out'], ['Zoom menjauh', { s: [1.8, 1], alpha: [0, 1] }, 'out'], ['Zoom perlahan', { s: [1.25, 1] }, 'out', { d: 1.2 }], ['Muncul lentur', { s: [0, 1] }, 'back'], ['Muncul memantul', { s: [0, 1] }, 'bounce', { d: .9 }], ['Muncul karet', { s: [.5, 1], alpha: [0, 1] }, 'elastic', { d: 1 }],
  ['Putar kanan', { r: [-.5, 0], s: [.3, 1], alpha: [0, 1] }, 'out'], ['Putar kiri', { r: [.5, 0], s: [.3, 1], alpha: [0, 1] }, 'out'], ['Ayun kanan', { r: [-.12, 0], alpha: [0, 1] }, 'elastic', { d: 1.1 }], ['Ayun kiri', { r: [.12, 0], alpha: [0, 1] }, 'elastic', { d: 1.1 }],
  ['Kabur ke tajam', { blur: [1, 0], alpha: [.3, 1] }, 'out'], ['Dari terang', { light: [5, 1] }, 'out'], ['Dari gelap', { light: [0, 1] }, 'lin'], ['Pecah warna', { split: [.09, 0], alpha: [0, 1] }, 'out'], ['Buka datar', { sx: [0, 1] }, 'out'], ['Buka tegak', { sy: [0, 1] }, 'out'],
  ['Jatuh', { y: [-1.1, 0] }, 'bounce', { d: 1 }], ['Naik lentur', { y: [1.1, 0] }, 'back', { d: .8 }], ['Banting', { s: [2.6, 1], blur: [.4, 0] }, 'expo', { d: .4 }], ['Glitch', { split: [.06, 0], warpAmt: [1.2, 0] }, 'lin', { warp: 2, d: .5 }], ['Piksel', { warpAmt: [1, 0] }, 'out', { warp: 3 }], ['Pusaran', { warpAmt: [2.4, 0], alpha: [0, 1] }, 'out', { warp: 5, d: .9 }], ['TV menyala', { sy: [.004, 1], light: [3, 1] }, 'out'],
];
const slug = n => n.toLowerCase().replace(/[^a-z\d]+/g, '-');
const mirrorEase = { out: 'in', in: 'out', lin: 'lin', back: 'backin', bounce: 'bouncein', elastic: 'elasticin', expo: 'expo' };
const leaving = n => n.replace('Geser dari', 'Geser ke').replace('Melayang dari', 'Melayang ke').replace('Muncul', 'Hilang').replace('Kabur ke tajam', 'Tajam ke kabur').replace('Dari terang', 'Ke terang').replace('Dari gelap', 'Ke gelap').replace('Buka', 'Tutup').replace('Jatuh', 'Terlempar naik').replace('Naik', 'Turun').replace('TV menyala', 'TV mati').replace('mendekat', 'mengecil').replace('menjauh', 'membesar');
// [sifat, kekuatan, putaran per detik, fase, bentuk gelombang]
const loops = [
  ['Zoom masuk perlahan', { span: { s: [1, 1.22] } }], ['Zoom keluar perlahan', { span: { s: [1.22, 1] } }], ...FOUR.map(([n, x, y]) => [`Kamera ke ${n}`, { span: { s: [1.18, 1.18], x: [x * .075, -x * .075], y: [y * .075, -y * .075] } }]), ['Kamera melayang', { span: { s: [1.12, 1.24], x: [-.04, .04], y: [.03, -.03], r: [-.004, .004] } }],
  ['Bernapas', { wave: [['s', .03, .35]], base: 1.03 }], ['Denyut', { wave: [['s', .07, 1.2, 0, 'hit']] }], ['Denyut ganda', { wave: [['s', .07, 1, 0, 'hit'], ['s', .05, 1, .22, 'hit']] }], ['Denyut cepat', { wave: [['s', .06, 2.4, 0, 'hit']] }], ['Kedip lembut', { wave: [['alpha', -.25, .8, 0, 'dip']] }], ['Kedip cepat', { wave: [['light', .5, 3, 0, 'hit']] }], ['Lampu rusak', { wave: [['light', -.5, 5, 0, 'noise']] }],
  ['Getar halus', { wave: [['x', .004, 9, 0, 'noise'], ['y', .004, 8, .4, 'noise']], base: 1.02 }], ['Getar kuat', { wave: [['x', .018, 12, 0, 'noise'], ['y', .018, 11, .4, 'noise'], ['r', .004, 9, .7, 'noise']], base: 1.06 }], ['Kamera genggam', { wave: [['x', .008, .7, 0, 'noise'], ['y', .009, .6, .3, 'noise'], ['r', .0022, .5, .6, 'noise']], base: 1.04 }], ['Gempa', { wave: [['y', .035, 14, 0, 'noise'], ['x', .02, 13, .5, 'noise']], base: 1.1 }],
  ['Ayun', { wave: [['r', .012, .5]], base: 1.07 }], ['Ayun lebar', { wave: [['r', .03, .4]], base: 1.18 }], ['Bandul', { wave: [['r', .02, .6], ['x', .03, .6, .25]], base: 1.14 }], ['Kapal', { wave: [['r', .008, .3], ['y', .015, .45, .2]], base: 1.08 }], ['Melompat', { wave: [['y', -.05, 1.4, 0, 'hop']], base: 1.1 }], ['Goyang kiri kanan', { wave: [['x', .03, .8]], base: 1.08 }], ['Goyang atas bawah', { wave: [['y', .03, .8]], base: 1.08 }],
  ['Pecah warna berdenyut', { wave: [['split', .03, 1.2, 0, 'hit']] }], ['Glitch sesekali', { wave: [['warpAmt', .8, .7, 0, 'burst'], ['split', .04, .7, 0, 'burst']], warp: 2 }], ['Pita VHS', { wave: [['warpAmt', .12, .4, 0, 'noise'], ['split', .006, 1, 0, 'noise']], hold: { warpAmt: .12, split: .004 }, warp: 9 }], ['Riak', { hold: { warpAmt: .22 }, warp: 4 }], ['Bawah air', { hold: { warpAmt: .2 }, warp: 1, base: 1.04 }], ['Fokus masuk keluar', { wave: [['blur', .5, .5, 0, 'dip']] }], ['Berputar pelan', { spin: .04, base: 1.6 }],
];
export const ANIMATIONS = Object.freeze([
  ...enter.map(([name, move, ease, more]) => ({ id: `in-${slug(name)}`, group: 'in', name, move, ease, d: .6, ...more })),
  ...enter.map(([name, move, ease, more]) => ({ id: `out-${slug(leaving(name))}`, group: 'out', name: leaving(name), move: Object.fromEntries(Object.entries(move).map(([k, [f, t]]) => [k, [t, f]])), ease: mirrorEase[ease], d: .6, ...more })),
  ...loops.map(([name, look]) => ({ id: `loop-${slug(name)}`, group: 'loop', name, ...look })),
].map(Object.freeze));
export const animationById = new Map(ANIMATIONS.map(a => [a.id, a]));

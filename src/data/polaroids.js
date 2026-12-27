/**
 * Jenis polaroid. `size` = lembar aslinya dalam mm: [lebar foto, tinggi foto, kiri, atas, kanan, bawah].
 * Tambah jenis = tambah satu baris. Hiasan (`deco`) digambar di engine/polaroid.js.
 */
const S = {
  classic: [79, 79, 4.5, 6, 4.5, 22], mini: [46, 62, 4, 7, 4, 17], wide: [99, 62, 4.5, 7, 4.5, 17], square: [62, 62, 5, 7, 5, 17], small: [46, 47, 4, 4.5, 4, 15],
  thin: [80, 100, 3, 3, 3, 3], tall: [60, 80, 5, 5, 5, 20], film: [36, 24, 2, 6.5, 2, 6.5], filmtall: [24, 36, 6.5, 2, 6.5, 2], screen: [90, 60, 6, 6, 26, 6], story: [54, 78, 5, 5, 5, 26], even: [80, 80, 8, 8, 8, 8],
};
export const POLAROID_GROUPS = [['retro', 'Retro'], ['modern', 'Modern'], ['kuji', 'Kuji cam'], ['instant', 'Instan'], ['film', 'Film'], ['scrap', 'Buku tempel']];

const list = [];
const group = (id, rows) => rows.forEach(([key, name, size, paper, look = {}]) => list.push(Object.freeze({ id: `${id}-${key}`, group: id, name, size: S[size], paper, ink: '#2b2a27', deco: [], ...look })));
group('retro', [
  ['70', 'Retro 1970', 'classic', '#efe6cf', { aged: .8, deco: ['scuff'] }],
  ['600', 'Retro 600', 'classic', '#f6f2e6', { aged: .35 }],
  ['kusam', 'Kertas kusam', 'classic', '#e2d3b0', { aged: 1, deco: ['scuff', 'crease'] }],
  ['garis', 'Garis senja', 'classic', '#f3ead6', { aged: .3, deco: ['stripes'] }],
  ['album', 'Album keluarga', 'thin', '#f4eddc', { aged: .6, deco: ['scallop'] }],
  ['teh', 'Noda teh', 'square', '#e9dcbf', { aged: .9, deco: ['ring'] }],
  ['cokelat', 'Kertas cokelat', 'tall', '#b79468', { aged: .5, ink: '#3a2614', deco: ['scuff'] }],
]);
group('modern', [
  ['putih', 'Putih bersih', 'classic', '#ffffff'],
  ['hitam', 'Hitam', 'classic', '#141414', { ink: '#f4f2ec' }],
  ['tipis', 'Tepi tipis', 'thin', '#ffffff'],
  ['rata', 'Tepi rata', 'even', '#ffffff'],
  ['abu', 'Abu beton', 'tall', '#c9cac7'],
  ['krem', 'Krem', 'tall', '#ece4d6'],
  ['bulat', 'Sudut bulat', 'square', '#ffffff', { round: .05, card: .05 }],
  ['musik', 'Pemutar musik', 'story', '#f5f4f0', { round: .02, card: .04, deco: ['player'] }],
]);
group('kuji', [
  ['98', 'Kuji 98', 'mini', '#fdfcf7', { deco: ['date'] }],
  ['hitam', 'Kuji hitam', 'mini', '#171615', { ink: '#ff9a3c', deco: ['date'] }],
  ['kuning', 'Kuji kuning', 'mini', '#f6c833', { deco: ['label', 'date'] }],
  ['merah', 'Kuji merah', 'square', '#c8372d', { ink: '#fff4e2', deco: ['label', 'date'] }],
  ['toska', 'Kuji toska', 'square', '#8fc9bd', { deco: ['label', 'date'] }],
  ['kamera', 'Layar kamera', 'screen', '#2a2b2d', { ink: '#e8e8e4', round: .012, card: .04, deco: ['buttons', 'date'] }],
]);
group('instant', [
  ['mini', 'Instan mini', 'mini', '#fefefc'],
  ['kotak', 'Instan kotak', 'square', '#fefefc'],
  ['lebar', 'Instan lebar', 'wide', '#fefefc'],
  ['kecil', 'Instan kecil', 'small', '#fbfaf5'],
  ['pink', 'Instan merah muda', 'mini', '#f5c3cd'],
  ['biru', 'Instan biru', 'mini', '#b4d3ea'],
  ['pelangi', 'Instan pelangi', 'mini', '#ffffff', { deco: ['rainbow'] }],
  ['konfeti', 'Instan konfeti', 'square', '#ffffff', { deco: ['confetti'] }],
]);
group('film', [
  ['35', 'Klise 35 mm', 'film', '#0c0c0b', { ink: '#e8892b', deco: ['sprockets', 'edgetext'] }],
  ['tegak', 'Klise tegak', 'filmtall', '#0c0c0b', { ink: '#e8892b', deco: ['sprocketsv'] }],
  ['negatif', 'Klise jingga', 'film', '#6b2f12', { ink: '#ffcf8a', deco: ['sprockets', 'edgetext'] }],
  ['120', 'Medium format', 'even', '#0e0e0d', { ink: '#d9d6cc', deco: ['notch', 'edgetext'] }],
  ['kontak', 'Lembar kontak', 'even', '#111110', { ink: '#d8382c', deco: ['pencil'] }],
]);
group('scrap', [
  ['selotip', 'Selotip', 'classic', '#fdfbf4', { deco: ['tape'], room: .07 }],
  ['dua', 'Dua selotip', 'square', '#fdfbf4', { deco: ['tape2'], room: .07 }],
  ['sudut', 'Sudut album', 'even', '#f7f2e6', { deco: ['corners'] }],
  ['kotakbuku', 'Kertas kotak', 'tall', '#fbfaf3', { deco: ['grid'] }],
  ['penjepit', 'Penjepit', 'mini', '#fefefc', { deco: ['clip'], room: .09 }],
  ['paku', 'Paku payung', 'classic', '#fffdf6', { deco: ['pin'], room: .03 }],
]);
export const POLAROIDS = Object.freeze(list);
export const polaroidById = new Map(list.map(p => [p.id, p]));
export const CAPTION_FONTS = { hand: ['Tulisan tangan', '"Caveat Variable",cursive'], sans: ['Archivo', '"Archivo Variable",sans-serif'], serif: ['Georgia', 'Georgia,serif'], mono: ['Mesin tik', '"Courier New",monospace'] };

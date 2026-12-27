import { describe, gradeColor, toHex, toRgb } from './color.js';

/** Bagian warna sebuah efek yang bisa diubah pengguna. Nilai di layar = nilai asli x skala. */
export const TINTS = [['shadowTint', 'Bagian gelap'], ['midTint', 'Bagian tengah'], ['highTint', 'Bagian terang']];
export const COLORS = [['skyTop', 'Langit atas', 'dusk'], ['skyLow', 'Langit bawah', 'dusk'], ['hazeColor', 'Kabut', 'haze'], ['leakColor', 'Cahaya bocor', 'leak']];
export const NUMBERS = [
  ['exposure', 'Terang efek', -200, 100], ['contrast', 'Kontras efek', -50, 100], ['saturation', 'Saturasi efek', 0, 200], ['temp', 'Suhu efek', -100, 100], ['tint', 'Tint efek', -100, 100],
  ['fade', 'Pudar', 0, 100], ['dusk', 'Ganti warna langit', 0, 100], ['haze', 'Kabut', 0, 100], ['bloom', 'Cahaya lembut', 0, 100], ['halation', 'Pendar lampu', 0, 100],
  ['leak', 'Cahaya bocor', 0, 100], ['grain', 'Butiran film', 0, 60], ['scratch', 'Goresan dan debu', 0, 100], ['vignette', 'Tepi gelap efek', 0, 100],
];

/** Rona dan kekuatan dari sebuah tint bawaan efek. */
export function tintOf(v) {
  const hi = Math.max(...v), lo = Math.min(...v), { hue } = describe(v.map(x => x - lo));
  return { hue: Math.round(hue * 360), sat: Math.min(100, Math.round((hi - lo) / .35 * 100)) };
}

/** Nilai yang sedang berlaku untuk ditampilkan di panel. */
export function readTweak(look, tweak, key) {
  if (key in tweak) return tweak[key];
  if (TINTS.some(t => t[0] === key)) return tintOf(look[key]);
  if (COLORS.some(c => c[0] === key)) return toHex(look[key].map(v => Math.min(1, Math.max(0, v))));
  return Math.round(look[key] * 100);
}

/** Terapkan perubahan pengguna di atas preset. Presetnya sendiri tidak pernah berubah. */
export function tweaked(look, tweak) {
  const out = { ...look };
  for (const [key, value] of Object.entries(tweak)) out[key] = typeof value === 'number' ? value / 100 : typeof value === 'string' ? toRgb(value) : gradeColor(value);
  return out;
}

const within = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;
/** Untuk efek tersimpan: buang isi yang tidak dikenal. */
export function cleanTweak(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, , lo, hi] of NUMBERS) if (within(raw[key], lo, hi)) out[key] = raw[key];
  for (const [key] of COLORS) if (typeof raw[key] === 'string' && /^#[\da-f]{6}$/i.test(raw[key])) out[key] = raw[key];
  for (const [key] of TINTS) if (within(raw[key]?.hue, 0, 360) && within(raw[key]?.sat, 0, 100)) out[key] = { hue: raw[key].hue, sat: raw[key].sat };
  return out;
}

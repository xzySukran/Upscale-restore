import { effectById } from '../data/effects.js';
import { newPolaroid } from '../engine/polaroid.js';
import { cleanTweak } from './tweak.js';

const today = () => new Date().toLocaleDateString('sv');   // YYYY-MM-DD menurut jam pengunjung
export const LINE = () => [[0, 0], [1, 1]];

/** Semua hasil edit satu file. Foto aslinya tidak pernah diubah. */
export const newEdit = () => ({
  effect: 'normal', amount: 100, adapt: true, tweak: {},   // tweak: warna efek yang diubah pengguna
  object: 0, blur: 0,
  adjust: {
    brightness: 0, contrast: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0, temperature: 0, tint: 0, saturation: 0, vibrance: 0,
    clarity: 0, sharpen: 0, denoise: 0, grain: 0, vignette: 0,
  },
  curve: { rgb: LINE(), r: LINE(), g: LINE(), b: LINE() },
  grade: { shadows: { hue: 210, sat: 0 }, mids: { hue: 30, sat: 0 }, highlights: { hue: 40, sat: 0 } },
  color: { active: null, others: 0, list: [] },   // list: satu nilai tersendiri untuk tiap warna
  sun: { on: false, x: .7, y: .12, power: 60, warm: 70, rays: 55 },
  shadow: { on: false, all: true, angle: 60, length: 60, soft: 45, power: 55 },
  masks: [], layers: [], ops: [], polaroid: newPolaroid(),
  stamp: { on: true, date: today(), format: 'yy-mm-dd', position: 'br', color: '#ff7b00', time: false, glow: true },
  digicam: { flash: 40, lens: 30, flare: true, noise: true, vignette: true, date: false },
});
/** x, y: titik di kotak hitam-putih, (0, 0) = tengah. found: warnanya ada di gambar. */
export const newColor = hex => ({ hex, range: 46, x: 0, y: 0, strength: 0, tint: 45, found: true });
export const newMask = n => ({ name: `Kuas ${n}`, on: true, invert: false, strokes: [], brightness: 30, contrast: 0, saturation: 0, temperature: 0, clarity: 0, blur: 0 });

/** Belum ada yang mengubah gambarnya, jadi videonya boleh diputar langsung oleh browser tanpa mesin efek. */
export function untouched(e) {
  const flat = o => Object.values(o).every(v => !v), line = JSON.stringify(LINE());
  return e.effect === 'normal' && !e.blur && !e.sun.on && !e.shadow.on && !e.polaroid.style && !e.ops.length && !e.color.others && flat(e.adjust)
    && !e.layers.some(l => l.on) && !e.masks.some(m => m.on && m.strokes.length) && !e.color.list.some(c => c.x || c.y || c.strength)
    && Object.values(e.grade).every(g => !g.sat) && Object.values(e.curve).every(c => JSON.stringify(c) === line) && !Object.values(e.tweak ?? {}).some(v => v && typeof v === 'object' ? !flat(v) : v);
}

export const LABELS = {
  effect: 'Efek', amount: 'Intensitas efek', tweak: 'Warna efek', adapt: 'Sesuaikan efek', object: 'Pilih objek', blur: 'Kabur latar', adjust: 'Atur', curve: 'Kurva', grade: 'Color grading',
  color: 'Warna', sun: 'Matahari', shadow: 'Bayangan', masks: 'Kuas', layers: 'Layer', polaroid: 'Polaroid', ops: 'Potong atau hapus noda', stamp: 'Cap tanggal', digicam: 'Digicam',
};

const number = (v, lo, hi, otherwise) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : otherwise;
const hexColor = v => typeof v === 'string' && /^#[\da-f]{6}$/i.test(v);

/** Bagian edit yang bisa dijadikan efek. Diperiksa ulang karena penyimpanan browser bisa diubah siapa saja. */
export function lookOf(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const blank = newEdit(), list = Array.isArray(raw.color?.list) ? raw.color.list : [];
  return {
    effect: effectById.has(raw.effect) ? raw.effect : 'normal', amount: number(raw.amount, 0, 100, 100), tweak: cleanTweak(raw.tweak),
    adjust: Object.fromEntries(Object.keys(blank.adjust).map(k => [k, number(raw.adjust?.[k], -100, 100, 0)])),
    curve: Object.fromEntries(Object.keys(blank.curve).map(k => {
      const p = Array.isArray(raw.curve?.[k]) ? raw.curve[k].filter(q => Array.isArray(q) && q.every(Number.isFinite)).slice(0, 12).map(q => [number(q[0], 0, 1, 0), number(q[1], 0, 1, 0)]) : [];
      return [k, p.length > 1 ? p : LINE()];
    })),
    grade: Object.fromEntries(Object.keys(blank.grade).map(k => [k, { hue: number(raw.grade?.[k]?.hue, 0, 360, 0), sat: number(raw.grade?.[k]?.sat, 0, 100, 0) }])),
    color: {
      active: null, others: number(raw.color?.others, 0, 100, 0),
      list: list.filter(c => hexColor(c?.hex)).slice(0, 8).map(c => ({
        hex: c.hex, range: number(c.range, 5, 90, 46), x: number(c.x, -1, 1, 0), y: number(c.y, -1, 1, 0), strength: number(c.strength, -100, 100, 0), tint: number(c.tint, 0, 100, 45), found: true,
      })),
    },
  };
}

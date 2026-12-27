import { lookOf } from './edit.js';

// Efek buatan pengunjung, disimpan di browser mereka.
const KEY = 'photo-ai-efek-2';
export const LIMIT = 40;

export function loadSaved() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return (Array.isArray(list) ? list : []).slice(0, LIMIT).map((item, i) => ({ id: `saya-${i}-${Date.now()}`, name: String(item?.name ?? 'Efek saya').slice(0, 40), saved: lookOf(item?.saved) })).filter(i => i.saved);
  } catch { return []; }
}
export function storeSaved(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list.map(({ name, saved }) => ({ name, saved })))); return true; } catch { return false; }
}

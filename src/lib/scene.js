import workerUrl from './scene.worker.js?worker&url';
import { suggest } from './analyze.js';
import { ownScript } from './trusted.js';

let worker, nextId = 0;
const waiting = new Map();

function start() {
  worker = new Worker(ownScript(workerUrl), { type: 'module' });
  worker.onmessage = ({ data }) => { waiting.get(data.id)?.resolve(data); waiting.delete(data.id); };
  worker.onerror = err => {
    for (const { reject } of waiting.values()) reject(new Error(err.message || 'AI pembaca foto gagal dimuat'));
    waiting.clear(); worker = null;
  };
}

/** Jalankan AI di perangkat pengunjung. Foto tidak dikirim ke mana pun. */
export async function readScene(source, width, height) {
  if (!worker) start();
  const k = Math.min(1, 1024 / Math.max(width, height));
  const bitmap = await createImageBitmap(source, { resizeWidth: Math.max(1, Math.round(width * k)), resizeHeight: Math.max(1, Math.round(height * k)), resizeQuality: 'high' });
  const { scene, error } = await new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, bitmap, modelUrl: new URL('models/scene.onnx', document.baseURI).href }, [bitmap]);
  });
  if (error) console.warn('Model pemandangan:', error);
  return { ...scene, suggestions: suggest(scene) };
}

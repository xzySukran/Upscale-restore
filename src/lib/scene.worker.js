import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { analyze, findObjects, REGIONS } from './analyze.js';

const SIZE = 512, OUT = 256;
Object.assign(ort.env.wasm, { numThreads: 1, wasmPaths: { wasm: new URL(wasmUrl, self.location.href).href } });
let session;

/** Guided filter: tepi peta AI ditarik mengikuti tepi foto. */
function refine(p, guide, size, radius = 6, eps = .0012) {
  const box = src => {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    for (const [from, to, step, line] of [[src, tmp, 1, size], [tmp, out, size, 1]])
      for (let j = 0; j < size; j++) {
        let sum = 0, count = 0;
        const at = i => from[j * line + i * step];
        for (let i = 0; i < radius; i++) { sum += at(i); count++; }
        for (let i = 0; i < size; i++) {
          if (i + radius < size) { sum += at(i + radius); count++; }
          if (i - radius - 1 >= 0) { sum -= at(i - radius - 1); count--; }
          to[j * line + i * step] = sum / count;
        }
      }
    return out;
  };
  const mul = (a, b) => a.map((v, i) => v * b[i]);
  const mI = box(guide), mP = box(p), cII = box(mul(guide, guide)), cIP = box(mul(guide, p));
  const a = cIP.map((v, i) => (v - mI[i] * mP[i]) / (cII[i] - mI[i] * mI[i] + eps));
  const b = box(mP.map((v, i) => v - a[i] * mI[i])), mA = box(a);
  return guide.map((v, i) => Math.min(1, Math.max(0, mA[i] * v + b[i])));
}

function pixels(bitmap, size) {
  const ctx = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, size, size);
  return ctx.getImageData(0, 0, size, size).data;
}

onmessage = async ({ data: { id, bitmap, modelUrl } }) => {
  const small = pixels(bitmap, OUT);
  let prob = null, error = null;
  try {
    session ??= await ort.InferenceSession.create(modelUrl, { executionProviders: ['wasm'] });
    const big = pixels(bitmap, SIZE), n = SIZE * SIZE, input = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) input[c * n + i] = big[i * 4 + c] / 255;
    prob = (await session.run({ rgb: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) })).regions.data;
  } catch (err) { error = String(err?.message ?? err); }
  bitmap.close();

  const scene = analyze(small, prob, OUT), n = OUT * OUT;
  scene.objects = []; scene.mask = null;
  if (prob) {
    const guide = Float32Array.from({ length: n }, (_, i) => (small[i * 4] * .3 + small[i * 4 + 1] * .59 + small[i * 4 + 2] * .11) / 255);
    const layer = k => refine(prob.slice(REGIONS.indexOf(k) * n, (REGIONS.indexOf(k) + 1) * n), guide, OUT);
    const [sky, leaf, object, person] = ['sky', 'leaf', 'object', 'person'].map(layer);
    const labels = new Uint8Array(n);
    scene.objects = findObjects(object, OUT, person).map(({ pixels: own, ...rest }, k) => {
      for (const i of own) labels[i] = k + 1;
      return rest;
    });
    // Tepi lembut objek ikut label tetangganya.
    for (let pass = 0; pass < 3; pass++) {
      const prev = labels.slice();
      for (let i = OUT; i < n - OUT; i++) if (!prev[i]) labels[i] = prev[i - 1] || prev[i + 1] || prev[i - OUT] || prev[i + OUT];
    }
    scene.mask = { size: OUT, sky, leaf, object, person, labels };
  }
  postMessage({ id, scene, error });
};

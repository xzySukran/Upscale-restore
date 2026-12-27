import { maskFor } from '../lib/objects.js';
import { paintMasks } from './brush.js';
import { curveLut } from './curve.js';

/** Isi semua bahan selain gambar sumber. Dipakai preview, contoh efek, dan ekspor supaya hasilnya sama. */
export function prepare(engine, item, edit) {
  engine.setMask(maskFor(item.scene, edit));
  engine.setCurve(curveLut(edit.curve));
  engine.setBrush(item.kind === 'image' ? paintMasks(edit.masks, item.width, item.height) : null);
}

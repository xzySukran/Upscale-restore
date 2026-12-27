/** Objek yang diberi bayangan: yang dipilih dulu, lalu yang lain bila diminta. Paling banyak empat (satu per kanal). */
export function shadowObjects(edit, scene) {
  const objects = scene?.objects ?? [], selected = objects[edit.object];
  if (!selected) return [];
  return [selected, ...edit.shadow.all ? objects.filter(o => o !== selected) : []].slice(0, 4);
}

/** Peta untuk mesin gambar. regions.B hanya berisi objek yang dipilih. */
export function maskFor(scene, edit) {
  if (!scene?.mask) return null;
  const { size, sky, leaf, object, person, labels } = scene.mask, n = size * size;
  const regions = new Uint8Array(n * 4), objects = new Uint8Array(n * 4);
  const channel = new Map(shadowObjects(edit, scene).map((o, k) => [scene.objects.indexOf(o) + 1, k]));
  for (let i = 0; i < n; i++) {
    const strength = Math.round(object[i] * 255), k = channel.get(labels[i]);
    regions.set([sky[i] * 255, leaf[i] * 255, labels[i] === edit.object + 1 ? strength : 0, person[i] * 255], i * 4);
    if (k !== undefined) objects[i * 4 + k] = strength;
  }
  return { size, regions, objects };
}

/** Nomor objek di titik foto itu, atau -1. */
export function objectAt(scene, x, y) {
  const { size, labels } = scene.mask;
  return labels[Math.min(size - 1, y * size | 0) * size + Math.min(size - 1, x * size | 0)] - 1;
}

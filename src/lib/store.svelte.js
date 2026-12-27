import { assets } from '../engine/layers.js';
import { LABELS, lookOf, newColor, newEdit, newMask } from './edit.js';
import { closeMedia, openMedia, useCopy } from './media.js';
import { newClip, newMovie } from './movie.js';
import { newCollage } from './collage.js';
import { previewCopy } from './proxy.js';
import { applyOps, movePoint, sizeAfter } from './ops.js';
import { LIMIT, loadSaved, storeSaved } from './saved.js';
import { readScene } from './scene.js';
import { friendly, runOnServer } from './server.js';

const MAX_HISTORY = 60, UPLOAD_LIMIT = 100 * 1024 * 1024;

class Store {
  items = $state.raw([]);          // media: objek browser, jangan diproksi
  currentId = $state(null);
  edits = $state({});              // id -> edit
  upscales = $state.raw([]);       // halaman Upscale: { id, name, media, result, scale, format }
  upscaleId = $state(null);
  collection = $state.raw([]);     // foto hasil edit yang disimpan untuk kolase: { src, name, picture }
  collage = $state(newCollage());
  slot = null;                     // slot kolase yang sedang menunggu foto
  movie = $state(newMovie());      // halaman Video
  clipId = $state(null);
  movieLog = $state.raw({ list: [], at: -1 });
  mine = $state.raw(loadSaved());  // efek buatan sendiri
  view = $state('upscale');
  tool = $state('effects');
  brush = $state({ mask: 0, size: 18, soft: 60, erase: false });
  heal = $state({ size: 6, clone: false, from: null, pick: false });
  crop = $state({ x: 0, y: 0, w: 1, h: 1, angle: 0, ratio: 0 });
  layerId = $state(null);
  shares = $state({});             // warna -> bagian gambar yang berwarna itu
  histogram = $state.raw(null);
  job = $state(null);              // { label, progress, cancel }
  opening = $state(0);             // file yang sedang dibuka
  copying = $state(null);          // { progress, skip }: salinan pratinjau untuk iPhone
  notice = $state(null);
  history = $state.raw({});        // id -> { list: [{ label, json }], at }
  #nextId = 1;
  #sent = new WeakMap();           // hasil upscale -> id file yang sudah dibuka
  #worked = new Map();             // id -> { key, turn }

  item = $derived(this.items.find(i => i.id === this.currentId));
  edit = $derived(this.edits[this.currentId]);
  upscale = $derived(this.upscales.find(u => u.id === this.upscaleId));
  past = $derived(this.history[this.currentId]);

  say(text, kind = 'ok') { this.notice = { text, kind }; }
  update(id, patch) { this.items = this.items.map(i => i.id === id ? { ...i, ...patch } : i); }

  // ---------- Editor ----------
  /** stay: buka file tanpa pindah ke editor. Mengembalikan id file yang berhasil dibuka. */
  async add(files, stay = false) {
    const opened = [];
    for (const file of files) {
      this.opening++;
      try {
        const base = await this.#light(await openMedia(file)), id = this.#nextId++;
        this.edits[id] = newEdit();
        this.history = { ...this.history, [id]: { list: [{ label: 'Buka file', json: JSON.stringify(newEdit()) }], at: 0 } };
        this.items = [...this.items, { id, name: file.name, ...base, base, scene: null, reading: true }];
        if (!stay || this.currentId == null) this.currentId = id;
        if (!stay) this.view = 'editor';
        opened.push(id);
        this.#read(id);
      } catch (err) { this.say(`${file.name}: ${err.message}`, 'error'); } finally { this.opening--; }
    }
    return opened;
  }

  /** Video yang berat diputar di perangkat ini diberi salinan pratinjau. */
  async #light(media) {
    if (media.kind !== 'video') return media;
    const abort = new AbortController();
    try {
      const copy = await previewCopy(media.blob, p => { this.copying = { progress: p, skip: () => abort.abort() }; }, abort.signal);
      return copy ? await useCopy(media, copy) : media;
    } finally { this.copying = null; }
  }

  async #read(id, aim = true) {
    const item = this.items.find(i => i.id === id);
    try {
      const scene = await readScene(item.preview, item.width, item.height);
      if (item.kind === 'video') scene.mask = null;   // peta satu frame tidak cocok untuk frame lain
      if (this.items.find(i => i.id === id)?.preview !== item.preview) return;
      this.update(id, { scene, reading: false });
      const edit = this.edits[id];
      if (!edit) return;
      if (edit.object >= scene.objects.length) edit.object = 0;
      if (aim && !edit.sun.on) Object.assign(edit.sun, { x: scene.light.x, y: scene.light.y });
      if (aim && !edit.shadow.on) this.matchShadow(id, scene);
      this.#settle(id);
    } catch (err) {
      console.warn(err);
      this.update(id, { reading: false });
    }
  }

  /** Arahkan bayangan menjauhi matahari. */
  matchShadow(id = this.currentId, scene = this.item?.scene) {
    const { sun, shadow, object } = this.edits[id], box = scene?.objects[object]?.box;
    if (!box) return;
    const dx = (box[0] + box[2]) / 2 - sun.x;
    shadow.angle = Math.round(90 - Math.max(-1, Math.min(1, dx * 2)) * 65);
    shadow.length = Math.round(30 + 70 * (1 - Math.min(1, Math.max(0, box[1] - sun.y + .4))));
  }

  remove(id) {
    const at = this.items.findIndex(i => i.id === id), item = this.items[at];
    this.items = this.items.filter(i => i.id !== id);
    if (this.currentId === id) this.currentId = (this.items[at] ?? this.items.at(-1))?.id ?? null;
    this.movie.clips = this.movie.clips.filter(c => c.itemId !== id);
    for (const [i, s] of Object.entries(this.collage.slots)) if (s?.src === `i${id}`) delete this.collage.slots[i];
    delete this.edits[id];
    this.#worked.delete(id);
    if (item.source !== item.base.source) { item.source.close(); item.preview.close(); }
    closeMedia(item.base);
  }

  // ---------- Potong, putar, hapus noda ----------
  async addOp(op) {
    const { item, edit } = this, size = [item.width, item.height];
    // Titik-titik yang sudah ada ikut bergeser bersama fotonya.
    const move = p => movePoint(p, op, size), next = sizeAfter(size, op), grow = Math.min(...size) / Math.min(...next);
    [edit.sun.x, edit.sun.y] = move([edit.sun.x, edit.sun.y]);
    for (const l of edit.layers) {
      [l.x, l.y] = move([l.x, l.y]);
      l.size *= grow;
      if (op.type === 'turn') l.angle += op.dir * 90;
      if (op.type === 'crop') l.angle += op.angle;
    }
    for (const m of edit.masks) for (const s of m.strokes) { s.points = s.points.map(move); s.size *= grow; }
    edit.ops.push(op);
  }
  /** Hitung ulang foto bila daftar langkahnya berubah (juga setelah Undo). */
  async work(id, ops) {
    const item = this.items.find(i => i.id === id), key = JSON.stringify(ops), done = this.#worked.get(id) ?? { key: '[]', ops: [] };
    if (!item || item.kind !== 'image' || done.key === key || done.wanted === key) return;
    this.#worked.set(id, { ...done, wanted: key });
    const continues = ops.length > done.ops.length && JSON.stringify(ops.slice(0, done.ops.length)) === done.key;
    const fresh = continues ? ops.slice(done.ops.length) : ops;
    try {
      const media = fresh.length ? await applyOps(continues ? item : item.base, fresh) : { source: item.base.source, preview: item.base.preview, width: item.base.width, height: item.base.height };
      if (this.#worked.get(id)?.wanted !== key) return;   // sudah ada perubahan yang lebih baru
      const old = this.items.find(i => i.id === id), shape = op => op.type !== 'heal';
      const moved = JSON.stringify(ops.filter(shape)) !== JSON.stringify(done.ops.filter(shape));
      this.#worked.set(id, { key, ops });
      this.update(id, { ...media, ...moved ? { scene: null, reading: true } : {} });
      if (old.source !== old.base.source) setTimeout(() => { old.source.close(); if (old.preview !== old.source) old.preview.close(); }, 3000);
      if (moved) this.#read(id, false);
    } catch (err) {
      this.#worked.set(id, done);
      this.say(`Gagal mengolah foto: ${err.message}`, 'error');
    }
  }

  resetCrop() { this.crop = { x: 0, y: 0, w: 1, h: 1, angle: 0, ratio: 0 }; }

  // ---------- Riwayat ----------
  #timer;
  /** Catat perubahan setelah pengguna berhenti menggeser sebentar. */
  record(json) {
    clearTimeout(this.#timer);
    const id = this.currentId;
    this.#timer = setTimeout(() => {
      const past = this.history[id];
      if (!past || past.list[past.at].json === json) return;
      const before = JSON.parse(past.list[past.at].json), now = JSON.parse(json);
      const changed = Object.keys(now).filter(k => JSON.stringify(now[k]) !== JSON.stringify(before[k]));
      const main = changed.includes('ops') ? 'ops' : changed.includes('effect') ? 'effect' : changed[0];
      const list = [...past.list.slice(0, past.at + 1), { label: LABELS[main] ?? 'Edit', json }].slice(-MAX_HISTORY);
      this.history = { ...this.history, [id]: { list, at: list.length - 1 } };
    }, 350);
  }
  /** Perubahan otomatis dari AI (arah matahari) bukan langkah pengguna. */
  #settle(id) {
    const past = this.history[id];
    if (past?.list.length === 1) this.history = { ...this.history, [id]: { list: [{ ...past.list[0], json: JSON.stringify($state.snapshot(this.edits[id])) }], at: 0 } };
  }
  jump(at) {
    const { past } = this;
    if (!past?.list[at] || at === past.at) return;
    clearTimeout(this.#timer);
    this.history = { ...this.history, [this.currentId]: { ...past, at } };
    this.edits[this.currentId] = JSON.parse(past.list[at].json);
  }
  undo() { this.jump(this.past.at - 1); }
  redo() { this.jump(this.past.at + 1); }
  reset() {
    this.edits[this.currentId] = newEdit();
    const { item, edit } = this;
    if (item.scene) Object.assign(edit.sun, { x: item.scene.light.x, y: item.scene.light.y });
  }

  // ---------- Efek dan warna ----------
  pick(fx) { Object.assign(this.edit, fx.saved ? structuredClone(fx.saved) : { effect: fx.id, amount: fx.amount, tweak: {} }); }
  /** Pilih warna. Nilai tiap warna disimpan sendiri-sendiri, jadi kembali ke warna lama memulihkan titiknya. */
  chooseColor(hex) {
    const { color } = this.edit;
    // Warna yang belum pernah digeser tidak perlu disimpan.
    color.list = color.list.filter(c => c.hex === hex || c.x || c.y || c.strength || c.tint !== 45 || c.range !== 46);
    if (!color.list.some(c => c.hex === hex)) {
      if (color.list.length >= 8) return this.say('Maksimal 8 warna. Hapus salah satu dulu.', 'error');
      color.list.push(newColor(hex));
    }
    color.active = hex;
  }
  dropColor(hex) {
    const { color } = this.edit;
    color.list = color.list.filter(c => c.hex !== hex);
    color.active = color.list.at(-1)?.hex ?? null;
  }
  saveEffect(name) {
    if (this.mine.length >= LIMIT) return this.say(`Maksimal ${LIMIT} efek. Hapus salah satu dulu.`, 'error');
    this.mine = [...this.mine, { id: `saya-${Date.now()}`, name: name.trim().slice(0, 40) || 'Efek saya', saved: lookOf($state.snapshot(this.edit)) }];
    const ok = storeSaved(this.mine);
    this.say(ok ? 'Tersimpan di kelompok Efek saya' : 'Browser menolak menyimpan. Efek ini hanya ada sampai halaman ditutup.', ok ? 'ok' : 'error');
    return true;
  }
  deleteEffect(id) { this.mine = this.mine.filter(m => m.id !== id); storeSaved(this.mine); }

  // ---------- Kuas dan layer ----------
  addMask() {
    if (this.edit.masks.length >= 3) return;
    this.edit.masks.push(newMask(this.edit.masks.length + 1));
    this.brush.mask = this.edit.masks.length - 1;
  }
  addLayer(patch) {
    const id = `l${Date.now()}`;
    this.edit.layers.push({ id, on: true, x: .5, y: .5, angle: 0, opacity: 100, blend: 'source-over', shadow: false, ...patch });
    this.layerId = id;
  }
  async addImageLayer(file) {
    try {
      const media = await openMedia(file);
      if (media.kind !== 'image') { closeMedia(media); throw new Error('Layer hanya menerima gambar.'); }
      const asset = `a${Date.now()}`;
      assets.set(asset, media.preview);
      this.addLayer({ type: 'image', asset, name: file.name.slice(0, 40), size: .4 });
    } catch (err) { this.say(err.message, 'error'); }
  }

  /** Foto baru masuk ke slot yang ditekan. Sisanya mengisi slot kosong berikutnya dengan sendirinya. */
  fillCollage(ids) {
    const first = ids.find(id => this.items.find(i => i.id === id).kind === 'image');
    if (first != null && this.slot != null) this.collage.slots[this.slot] = { src: `i${first}`, x: .5, y: .5, zoom: 100 };
    else if (first == null && ids.length) this.say('Kolase hanya memakai foto. Videonya terbuka di editor.', 'error');
    this.slot = null;
  }

  // ---------- Halaman Video ----------
  newId() { return this.#nextId++; }
  addClips(ids) {
    for (const id of ids) {
      const clip = newClip(this.items.find(i => i.id === id), this.newId());
      this.movie.clips.push(clip);
      this.clipId = clip.id;
    }
  }
  openInMovie(id) {
    const clip = this.movie.clips.find(c => c.itemId === id);
    if (clip) this.clipId = clip.id; else this.addClips([id]);
    this.view = 'video';
  }
  #movieTimer;
  recordMovie(json) {
    clearTimeout(this.#movieTimer);
    this.#movieTimer = setTimeout(() => {
      const { list, at } = this.movieLog;
      if (list[at] === json) return;
      const next = [...list.slice(0, at + 1), json].slice(-MAX_HISTORY);
      this.movieLog = { list: next, at: next.length - 1 };
    }, 350);
  }
  jumpMovie(by) {
    const { list, at } = this.movieLog, json = list[at + by];
    if (!json) return;
    clearTimeout(this.#movieTimer);
    this.movieLog = { list, at: at + by };
    const movie = JSON.parse(json);
    movie.clips = movie.clips.filter(c => this.items.some(i => i.id === c.itemId));   // filenya mungkin sudah ditutup
    this.movie = movie;
    if (!movie.clips.some(c => c.id === this.clipId)) this.clipId = movie.clips.at(-1)?.id ?? null;
  }

  // ---------- Pekerjaan panjang ----------
  /** Pekerjaan kedua ditolak sampai yang pertama selesai. */
  async run(label, work) {
    if (this.job) return;
    const abort = new AbortController();
    this.job = { label, progress: null, cancel: null };
    try { return await work(this.job, abort); }
    catch (err) {
      if (abort.signal.aborted) this.say('Dibatalkan');
      else { console.error(err); this.say(friendly(err), 'error'); }
    } finally { this.job = null; }
  }

  // ---------- Halaman Upscale ----------
  async addUpscale(files) {
    for (const file of files) {
      this.opening++;
      try {
        const media = await openMedia(file), id = this.#nextId++;
        this.upscales = [...this.upscales, { id, name: file.name, media, result: null }];
        this.upscaleId = id;
      } catch (err) { this.say(`${file.name}: ${err.message}`, 'error'); } finally { this.opening--; }
    }
  }
  removeUpscale(id) {
    const u = this.upscales.find(x => x.id === id);
    this.upscales = this.upscales.filter(x => x.id !== id);
    if (this.upscaleId === id) this.upscaleId = this.upscales.at(-1)?.id ?? null;
    closeMedia(u.media);
    if (u.result) closeMedia(u.result);
  }
  runUpscale(scale, format, face) {
    const u = this.upscale, video = u.media.kind === 'video';
    if (u.media.blob.size > UPLOAD_LIMIT) return this.say('Untuk di-upscale, ukuran file maksimal 100 MB.', 'error');
    return this.run('Menyiapkan', async job => {
      const blob = await runOnServer(video ? '/enhance_video' : '/upscale', u.media.blob, video ? [] : [scale, format, face], text => { job.label = text; });
      const result = await openMedia(new File([blob], u.name));
      if (!this.upscales.some(x => x.id === u.id)) return closeMedia(result);
      if (u.result) closeMedia(u.result);
      this.upscales = this.upscales.map(x => x.id === u.id ? { ...x, result, face, scale } : x);
      this.say(`Selesai: ${result.width} × ${result.height} px`);
    });
  }
  /** Lanjut dari Upscale: foto ke Editor, video ke halaman Video. Yang dibuka salinannya, jadi menutup salah satu tidak merusak yang lain. */
  async goOn(u) {
    if (this.opening) return;   // masih menyiapkan yang tadi
    const { blob, kind } = u.result ?? u.media, before = this.#sent.get(blob);
    const id = this.items.some(i => i.id === before) ? before : (await this.add([new File([blob], u.name)], true))[0];
    if (id == null) return;
    this.#sent.set(blob, id);
    this.currentId = id;
    if (kind === 'video') this.openInMovie(id); else this.view = 'editor';
  }
}

export const store = new Store();

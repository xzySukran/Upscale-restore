// Pekerjaan disimpan di browser ini (IndexedDB), jadi reload tidak menghilangkan apa pun. Tidak ada yang dikirim ke server.
const KEEP_DAYS = 7, NAME = 'photo-ai';
const ask = req => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
const ended = tx => new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = tx.onerror = () => reject(tx.error); });
const tabId = { get() { try { return sessionStorage.getItem('sesi'); } catch { return null; } }, set(v) { try { sessionStorage.setItem('sesi', v); } catch { /* mode privat */ } } };

export class Session {
  #db; #id; #last = ''; #writing = Promise.resolve();
  onfull = null;
  get ready() { return !!this.#db; }

  /** Buka penyimpanan. Mengembalikan pekerjaan terakhir, atau null. Tiap tab punya pekerjaannya sendiri. */
  async open() {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore('files'); req.result.createObjectStore('sessions'); };
    const db = await ask(req), store = db.transaction('sessions').objectStore('sessions');
    const [keys, all] = await Promise.all([ask(store.getAllKeys()), ask(store.getAll())]), list = keys.map((id, i) => ({ id, ...all[i] })).sort((a, b) => b.at - a.at);
    this.#db = db;
    const fresh = list.filter(s => Date.now() - s.at < KEEP_DAYS * 864e5), own = tabId.get();
    let found = null;
    // Tab yang direload memakai pekerjaannya sendiri. Kuncinya kadang baru dilepas sesaat setelah reload.
    if (own) for (let i = 0; i < 12 && !found; i++) { if (await this.#lock(own)) found = fresh.find(s => s.id === own) ?? { id: own }; else await new Promise(r => setTimeout(r, 150)); }
    else for (const s of fresh) if (await this.#lock(s.id)) { found = s; break; }   // yang terkunci sedang dibuka di tab lain
    this.#id = found?.id ?? crypto.randomUUID();
    if (!found) await this.#lock(this.#id);
    tabId.set(this.#id);
    for (const s of list) if (!fresh.includes(s)) this.#erase(s.id).catch(() => {});
    return found?.state ?? null;
  }
  #lock(id) {
    if (!navigator.locks) return Promise.resolve(true);
    return new Promise(resolve => navigator.locks.request(`photo-ai-${id}`, { ifAvailable: true }, lock => { resolve(!!lock); return lock ? new Promise(() => {}) : undefined; }).catch(() => resolve(true)));
  }
  #key(name) { return `${this.#id}/${name}`; }

  async file(name) { return this.#db ? ask(this.#db.transaction('files').objectStore('files').get(this.#key(name))) : null; }
  /** Simpan file. Penyimpanan penuh tidak mengganggu pekerjaan, hanya diberi tahu sekali. */
  async keep(name, blob) {
    if (!this.#db || !blob) return;
    try { const tx = this.#db.transaction('files', 'readwrite'); tx.objectStore('files').put(blob, this.#key(name)); await ended(tx); }
    catch (err) { console.warn(err); this.onfull?.(); this.onfull = null; }
  }
  drop(...names) {
    if (!this.#db) return;
    const files = this.#db.transaction('files', 'readwrite').objectStore('files');
    for (const n of names) files.delete(this.#key(n));
  }
  /** Buang file yang tidak dipakai lagi. */
  async tidy(used) {
    if (!this.#db) return;
    const tx = this.#db.transaction('files', 'readwrite'), files = tx.objectStore('files');
    for (const key of await ask(files.getAllKeys(IDBKeyRange.bound(this.#key(''), this.#key('\uffff'))))) if (!used(key.slice(this.#id.length + 1))) files.delete(key);
  }
  save(state) {
    if (!this.#db || !this.#last && !state.items.length && !state.upscales.length) return;   // halaman kosong bukan pekerjaan
    const json = JSON.stringify(state);
    if (json === this.#last) return;
    this.#last = json;
    this.#writing = this.#writing.then(async () => { const tx = this.#db.transaction('sessions', 'readwrite'); tx.objectStore('sessions').put({ state: JSON.parse(json), at: Date.now() }, this.#id); await ended(tx); }).catch(err => { console.warn(err); this.#last = ''; });
  }
  async #erase(id) {
    const tx = this.#db.transaction(['files', 'sessions'], 'readwrite');
    tx.objectStore('files').delete(IDBKeyRange.bound(`${id}/`, `${id}/\uffff`)); tx.objectStore('sessions').delete(id);
    await ended(tx);
  }
  async clear() { await this.#writing; if (this.#db) await this.#erase(this.#id); this.#db = null; }
}
/** Kalau halaman mati dua kali saat memulihkan (misalnya memori HP habis), jangan dicoba terus sendiri. */
export const attempts = {
  get() { try { return +localStorage.getItem('photo-ai-pulih') || 0; } catch { return 0; } },
  set(n) { try { if (n) localStorage.setItem('photo-ai-pulih', n); else localStorage.removeItem('photo-ai-pulih'); } catch { /* mode privat */ } },
};

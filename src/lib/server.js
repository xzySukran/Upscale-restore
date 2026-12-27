// Berbicara langsung dengan server Gradio di Hugging Face.
const pause = ms => new Promise(r => setTimeout(r, ms));
let ready;   // { base, ids }

/** Alamat Space dibaca dari config.js, jadi bisa diganti tanpa build ulang. */
function address() {
  const space = globalThis.PHOTO_AI?.space ?? '';
  if (/^http:\/\/localhost:\d+$/.test(space)) return space;
  if (!/^[\w.-]+\/[\w.-]+$/.test(space) || space.startsWith('USERNAME/')) throw new Error('Alamat server belum diatur di config.js.');
  return `https://${space.toLowerCase().replace(/[^a-z\d]+/g, '-')}.hf.space`;
}

/** Tunggu server bangun, lalu ambil nomor tiap fungsi. */
async function connect(onStatus) {
  if (ready) return ready;
  const base = address(), until = Date.now() + 6 * 60_000;
  onStatus('Menghubungi server');
  for (;;) {
    const config = await fetch(`${base}/config`).then(r => r.ok ? r.json() : null).catch(() => null);
    if (config?.dependencies) return ready = { base: base + (config.api_prefix ?? ''), ids: new Map(config.dependencies.map(d => [`/${d.api_name}`, d.id])) };
    if (Date.now() > until) throw new Error('Server AI belum menyala. Coba lagi beberapa menit lagi.');
    onStatus('Server sedang dibangunkan, bisa beberapa menit');
    await pause(4000);
  }
}

const LIMIT = /quota|runs limit/i;
const MESSAGES = [
  [/no owner/, 'Jatah AI gratis untuk jaringan Anda hari ini sudah habis, dan jalur cadangan belum aktif (HF_TOKEN di Cloudflare). Coba lagi besok. Editor, video, dan kolase tetap bisa dipakai.'],
  [/visitor limit/, 'Anda sudah memakai semua jatah upscale cadangan hari ini. Coba lagi besok. Editor, video, dan kolase tetap bisa dipakai.'],
  [LIMIT, 'Jatah AI gratis untuk hari ini sudah habis. Coba lagi besok. Editor dan efek tetap bisa dipakai.'],
  [/an error occurred/i, 'Server gagal memproses file ini. Coba lagi, atau pakai file lain.'],
  [/queue.*full|too many/i, 'Server sedang penuh. Coba lagi beberapa menit lagi.'],
  [/fetch|network|load failed/i, 'Tidak bisa terhubung ke server AI. Periksa internet Anda lalu coba lagi.'],
];
export const friendly = err => {
  const text = String(err?.message ?? err);
  return MESSAGES.find(([pattern]) => pattern.test(text))?.[1] ?? text;
};

/** Masukkan pekerjaan ke antrean. owner = memakai jatah pemilik web lewat Cloudflare (functions/api/start.js). */
async function join(base, body, owner) {
  const resp = await fetch(owner ? '/api/start' : `${base}/queue/join`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (resp.ok) return;
  if (owner) throw new Error(resp.status === 429 ? 'visitor limit' : [404, 405, 501].includes(resp.status) ? 'no owner' : `Server menolak (kode ${resp.status}).`);
  throw new Error((await resp.json().catch(() => null))?.detail ?? `Server menolak (kode ${resp.status}).`);
}

function follow(base, session, onStatus) {
  return new Promise((resolve, reject) => {
    const stream = new EventSource(`${base}/queue/data?session_hash=${session}`);
    const end = (done, value) => { stream.close(); done(value); };
    let drops = 0;
    stream.onerror = () => { if (++drops > 5) end(reject, new Error('network')); };
    stream.onmessage = ({ data }) => {
      const msg = JSON.parse(data);
      drops = 0;
      if (msg.msg === 'estimation') onStatus(msg.rank > 0 ? `Antrean ke-${msg.rank}` : 'AI segera memproses');
      if (msg.msg === 'process_starts') onStatus('AI sedang memproses');
      if (msg.msg === 'process_completed') msg.success ? end(resolve, msg.output.data[0]) : end(reject, new Error(msg.output?.error || 'An error occurred'));
      if (msg.msg === 'unexpected_error') end(reject, new Error(msg.message || 'An error occurred'));
    };
  });
}

/** endpoint: '/upscale' [ukuran, format, wajah] atau '/enhance_video' []. */
export async function runOnServer(endpoint, blob, args, onStatus) {
  const { base, ids } = await connect(onStatus);
  onStatus('Mengirim file');
  const name = `media.${blob.type.split('/')[1].replace('jpeg', 'jpg')}`, form = new FormData();
  form.append('files', blob, name);
  const sent = await fetch(`${base}/upload`, { method: 'POST', body: form });
  if (!sent.ok) { ready = null; throw new Error(`File gagal dikirim (kode ${sent.status}).`); }
  const [path] = await sent.json();

  const attempt = async owner => {
    const session_hash = crypto.randomUUID().replaceAll('-', '').slice(0, 12);
    await join(base, { fn_index: ids.get(endpoint), session_hash, data: [{ path, orig_name: name, size: blob.size, mime_type: blob.type, meta: { _type: 'gradio.FileData' } }, ...args] }, owner);
    return follow(base, session_hash, onStatus);
  };
  // Jatah tamu (per alamat internet) dipakai dulu; kalau habis, baru jatah pemilik web.
  const output = await attempt(false).catch(err => { if (!LIMIT.test(err.message)) throw err; onStatus('Mencoba jalur cadangan'); return attempt(true); });
  if (!output?.url) throw new Error('Server tidak mengirim hasil.');
  onStatus('Mengunduh hasil');
  const resp = await fetch(output.url);
  if (!resp.ok) throw new Error(`Hasil gagal diunduh (kode ${resp.status}).`);
  return resp.blob();
}

/**
 * Cloudflare Pages Function: POST /api/start
 * Meneruskan satu pekerjaan ke Space dengan token pemilik web, supaya memakai jatah akunnya.
 * Token disimpan sebagai Secret bernama HF_TOKEN di Cloudflare dan tidak pernah dikirim ke browser.
 */
const DAY = 86_400;
const reply = (status, detail) => Response.json({ detail }, { status, headers: { 'Cache-Control': 'no-store' } });

const isFile = f => f && typeof f.path === 'string' && f.path.length < 500 && !/^https?:/i.test(f.path);
/** Hanya dua bentuk permintaan yang diterima: foto (4 nilai) dan video (1 nilai). */
function validData(d) {
  if (!Array.isArray(d) || !isFile(d[0])) return false;
  if (d.length === 1) return true;
  return d.length === 4 && ['2', '4'].includes(d[1]) && ['jpg', 'png', 'webp'].includes(d[2]) && typeof d[3] === 'number' && d[3] >= 0 && d[3] <= 1;
}

export async function onRequestPost({ request, env }) {
  const { origin } = new URL(request.url);
  if (request.headers.get('Origin') !== origin) return reply(403, 'Asal permintaan ditolak');
  if (!env.HF_TOKEN) return reply(501, 'Jalur cadangan belum diatur');
  if (Number(request.headers.get('Content-Length')) > 4000) return reply(413, 'Permintaan terlalu besar');

  const body = await request.json().catch(() => null);
  if (!body || !Number.isInteger(body.fn_index) || body.fn_index < 0 || !/^[a-z\d]{8,16}$/i.test(body.session_hash) || !validData(body.data)) return reply(400, 'Permintaan tidak dikenal');

  // Batas per pengunjung, supaya satu orang tidak menghabiskan jatah semua orang.
  const max = Number(env.RUNS_PER_VISITOR) || 5, ip = request.headers.get('CF-Connecting-IP') ?? 'lokal';
  const key = new Request(`${origin}/_batas/${encodeURIComponent(ip)}/${Math.floor(Date.now() / 1000 / DAY)}`);
  const used = Number(await caches.default.match(key).then(r => r?.text()) ?? 0);
  if (used >= max) return reply(429, 'Jatah harian habis');

  const config = await env.ASSETS.fetch(new URL('/config.js', origin)).then(r => r.text());
  const space = config.match(/space:\s*['"]([^'"]+)['"]/)?.[1] ?? '';
  const base = /^http:\/\/localhost:\d+$/.test(space) ? space : /^[\w.-]+\/[\w.-]+$/.test(space) ? `https://${space.toLowerCase().replace(/[^a-z\d]+/g, '-')}.hf.space` : null;
  if (!base) return reply(500, 'Alamat server tidak benar');

  const { fn_index, session_hash, data } = body, bearer = `Bearer ${env.HF_TOKEN}`;
  const resp = await fetch(`${base}/gradio_api/queue/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: bearer, 'X-HF-Authorization': bearer },
    body: JSON.stringify({ fn_index, session_hash, data }),
  }).catch(() => null);
  if (!resp?.ok) return reply(resp?.status === 401 ? 501 : 502, 'Server AI menolak permintaan');
  await caches.default.put(key, new Response(String(used + 1), { headers: { 'Cache-Control': `max-age=${DAY}` } }));
  return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}

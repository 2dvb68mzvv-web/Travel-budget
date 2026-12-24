// Synchronisation du groupe Dubaiii.
// Chaque téléphone n'écrit que dans son propre fichier : deux personnes qui modifient en même temps
// ne peuvent donc pas s'écraser. L'appli fusionne ensuite les fichiers (la modification la plus récente gagne).
import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual } from 'node:crypto';

const ORIGIN = 'https://2dvb68mzvv-web.github.io';
const MAX_BODY = 400_000, MAX_DEVICES = 60, MAX_RECORDS = 3000;
const DEVICE = /^[a-z0-9]{8,32}$/;

const env = k => (globalThis.Netlify?.env?.get(k)) ?? process.env[k] ?? '';
const sha = x => createHash('sha256').update(x).digest();

export default async req => {
  const origin = req.headers.get('origin') || '';
  const headers = { 'cache-control': 'no-store', vary: 'Origin' };
  // L'appli est hébergée sur GitHub Pages : seul ce site peut appeler ce service depuis un navigateur.
  if (origin === ORIGIN || (env('TEST_ORIGIN') && origin === env('TEST_ORIGIN'))) headers['access-control-allow-origin'] = origin;
  const out = (status, body) => Response.json(body, { status, headers });

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
  if (req.method !== 'POST') return out(405, { error: 'method' });

  const text = await req.text();
  if (text.length > MAX_BODY) return out(413, { error: 'size' });
  let b;
  try { b = JSON.parse(text); } catch { return out(400, { error: 'json' }); }
  if (!b || typeof b !== 'object') return out(400, { error: 'json' });

  const want = env('GROUP_CODE_HASH');
  if (!/^[0-9a-f]{64}$/.test(want)) return out(503, { error: 'config' });
  const code = String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!timingSafeEqual(sha(code), Buffer.from(want, 'hex'))) return out(401, { error: 'code' });

  const store = getStore({ name: 'groupe', consistency: 'strong' });

  if (b.push !== undefined) {
    if (!DEVICE.test(b.device || '')) return out(400, { error: 'device' });
    const p = b.push;
    if (!p || typeof p !== 'object' || Array.isArray(p) || Object.keys(p).length > MAX_RECORDS) return out(400, { error: 'push' });
    const { blobs } = await store.list({ prefix: 'd/' });
    if (blobs.length >= MAX_DEVICES && !blobs.some(x => x.key === 'd/' + b.device)) return out(409, { error: 'full' });
    // Fusion avec ce que ce téléphone avait déjà envoyé : rien ne se perd s'il renvoie une liste incomplète.
    const old = await store.get('d/' + b.device, { type: 'json', consistency: 'strong' });
    const all = { ...(old && typeof old === 'object' ? old : {}) };
    for (const [id, r] of Object.entries(p)) if (r && typeof r === 'object' && Number.isFinite(r.ts) && !(all[id]?.ts > r.ts)) all[id] = r;
    if (Object.keys(all).length > MAX_RECORDS) return out(413, { error: 'size' });
    await store.setJSON('d/' + b.device, all);
  }

  // Ne renvoie que les fichiers qui ont changé depuis la dernière fois.
  const known = b.known && typeof b.known === 'object' ? b.known : {};
  const { blobs } = await store.list({ prefix: 'd/' });
  const changed = {};
  await Promise.all(blobs.map(async ({ key }) => {
    const id = key.slice(2);
    if (id === b.device) return;
    const etag = Object.hasOwn(known, id) && typeof known[id] === 'string' ? known[id] : undefined;
    const r = await store.getWithMetadata(key, { type: 'json', consistency: 'strong', ...(etag ? { etag } : {}) });
    if (r && r.data && r.etag !== etag) changed[id] = { etag: r.etag, records: r.data };
  }));
  return out(200, { changed, now: Date.now() });
};

export const config = {
  path: '/api/groupe',
  // Large : à l'hôtel, tous les téléphones partagent la même adresse.
  rateLimit: { windowLimit: 300, windowSize: 60, aggregateBy: ['ip', 'domain'] }
};

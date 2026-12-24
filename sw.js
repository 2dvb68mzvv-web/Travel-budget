'use strict';
// Hors connexion : garde la dernière version de l'appli sur le téléphone.
// La liste des fichiers est lue dans index.html, donc rien à tenir à jour ici.
const SHELL = 'dubaiii-shell', MAPS = 'dubaiii-cartes', MAPS_MAX = 700;
const HOME = new URL('./', self.registration.scope).href;

async function updateShell(res) {
  const r = res || await fetch(HOME, { cache: 'no-cache' });
  if (!r.ok) throw new Error('index');
  const html = await r.clone().text(), c = await caches.open(SHELL);
  const files = [...html.matchAll(/(?:src|href)="([^":#]+)"/g)].map(m => new URL(m[1], HOME).href);
  await Promise.all(files.map(async f => { if (!(await c.match(f))) { const x = await fetch(f); if (!x.ok) throw new Error(f); await c.put(f, x); } }));
  await c.put(HOME, r); // en dernier : la page gardée a toujours ses fichiers
  const keep = new Set([HOME, ...files]);
  for (const k of await c.keys()) if (!keep.has(k.url)) await c.delete(k);
}

self.addEventListener('install', e => e.waitUntil(updateShell().then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function page(e) {
  const saved = await caches.match(HOME);
  const net = fetch(HOME, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); e.waitUntil(updateShell(r.clone()).catch(() => {})); return r; });
  if (!saved) return net;
  // Réseau lent : on ouvre la version gardée sans attendre.
  const slow = new Promise(ok => setTimeout(() => ok(saved.clone()), 3500));
  return Promise.race([net.catch(() => saved.clone()), slow]);
}
async function asset(req) {
  const hit = await caches.match(req.url);
  if (hit) return hit;
  return fetch(req);
}
async function mapFile(e) {
  const c = await caches.open(MAPS), hit = await c.match(e.request.url);
  if (hit) return hit;
  const r = await fetch(e.request);
  if (r.ok) { const copy = r.clone(); e.waitUntil(c.put(e.request.url, copy).then(async () => { const ks = await c.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - MAPS_MAX))) await c.delete(k); }).catch(() => {})); }
  return r;
}
async function mapStyle(e) {
  const c = await caches.open(MAPS);
  try { const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(e.request.url, r.clone())); return r; }
  catch (err) { const hit = await c.match(e.request.url); if (hit) return hit; throw err; }
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.origin === self.location.origin) {
    if (!u.href.startsWith(HOME)) return;
    if (e.request.mode === 'navigate') { const p = u.pathname.slice(new URL(HOME).pathname.length); if (p === '' || p === 'index.html') e.respondWith(page(e)); }
    else if (u.href !== HOME) e.respondWith(asset(e.request));
  } else if (u.hostname === 'cdn.jsdelivr.net' && u.pathname.includes('maplibre')) e.respondWith(mapFile(e));
  else if (u.hostname === 'tiles.openfreemap.org') e.respondWith(/\.(pbf|png)$|sprite/.test(u.pathname) ? mapFile(e) : mapStyle(e));
});

'use strict';
// Carte 3D de Dubaï : lieux, hôtel et itinéraire.
// Fond de carte : OpenFreeMap (gratuit, sans clé). Itinéraires : OSRM (FOSSGIS). Recherche : Nominatim (OpenStreetMap).

const MAPLIBRE = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.2/dist/maplibre-gl';
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const DUBAI_VIEW = { center: [55.2744, 25.1972], zoom: 13.6, pitch: 60, bearing: -20 };

// [nom (identique à l'onglet Activités quand c'est possible), emoji, lat, lng]
const PLACES = [
  ['Burj Khalifa – At The Top', '🏙️', 25.1972, 55.2744],
  ['Dubai Mall', '🛍️', 25.1988, 55.2796],
  ['Dubai Fountain', '⛲', 25.1953, 55.2753],
  ['Sky Views Observatory', '🔭', 25.2011, 55.2702],
  ['Museum of the Future', '🔮', 25.2192, 55.2821],
  ['Dubai Frame', '🖼️', 25.2355, 55.3004],
  ['Dubai Dolphinarium – spectacle', '🐬', 25.2345, 55.3285],
  ['Gold Souk', '💰', 25.2702, 55.2972],
  ['Al Fahidi Historical District', '🏛️', 25.2636, 55.2997],
  ['Deira – promenade', '⛵', 25.2668, 55.3010],
  ['Kite Beach', '🏖️', 25.1590, 55.1985],
  ['Souk Madinat Jumeirah', '🕌', 25.1334, 55.1852],
  ['Mall of the Emirates', '🛍️', 25.1181, 55.2003],
  ['Ski Dubai – Snow Premium', '⛷️', 25.1176, 55.1972],
  ['The View at The Palm', '🌴', 25.1124, 55.1389],
  ['Aquaventure Waterpark', '🌊', 25.1342, 55.1210],
  ['Ain Dubai', '🎡', 25.0805, 55.1231],
  ['JBR The Walk', '🚶', 25.0782, 55.1338],
  ['Dubai Marina Walk', '🛥️', 25.0805, 55.1405],
  ['Marina Beach', '🏝️', 25.0770, 55.1320],
  ['Dubai Miracle Garden', '🌸', 25.0598, 55.2441],
  ['Global Village – semaine', '🎪', 25.0716, 55.3083],
  ['IMG Worlds of Adventure', '🎢', 25.0818, 55.3179],
  ['Dubai Safari Park', '🦒', 25.1757, 55.4565],
  ['Motiongate Dubai', '🎬', 24.9236, 55.0076],
  ['Grande Mosquée Sheikh Zayed – Abu Dhabi', '🕌', 24.4128, 54.4750],
  ['The Lost World Aquarium', '🐠', 25.1318, 55.1185],
  ['Topgolf Dubai', '⛳', 25.0822, 55.1610],
  ['Karting Dubai', '🏎️', 25.0442, 55.2379, 'Dubai Kartdrome'],
  ['Nikki Beach Dubai', '🍹', 25.2475, 55.2556],
  ['Dubai Outlet Mall', '👟', 25.0714, 55.4009],
  ['Palm Jumeirah Boardwalk', '🌅', 25.1340, 55.1160, 'The Palm Jumeirah Boardwalk, Dubai'],
  ['Jet-ski SeaRide – 30 min', '🌊', 25.2111, 55.2439, '25.2111,55.2439'],
  ['Quad Yamaha Raptor 700R – 30 min', '🏜️', 24.9597, 55.7133, '24.9597,55.7133'],
  ['Hélicoptère – 12 min', '🚁', 25.1304, 55.1171, 'Atlantis The Palm, Dubai'],
  ['Yacht partagé', '⛴️', 25.0725, 55.1362, 'Dubai Marina Yacht Club'],
  ['Aéroport DXB', '✈️', 25.2532, 55.3657]
];
// Activités qui se passent au même endroit qu'un lieu déjà sur la carte.
const PLACE_ALIAS = {
  'Sky Views Edge Walk': ['Sky Views Observatory', '🧗'],
  'Global Village – week-end': ['Global Village – semaine', '🎪'],
  'Dubai Dolphinarium – oiseaux': ['Dubai Dolphinarium – spectacle', '🦜'],
  'Balade autour du Burj Khalifa': ['Dubai Fountain', '🚶'],
  'Croisière touristique Dubai Marina': ['Dubai Marina Walk', '🛳️']
};
// Le départ dépend du prestataire réservé : position par défaut, à préciser dans le planning.
const PLACE_CHECK = {
  'Jet-ski SeaRide – 30 min': 'Départ prévu au port de pêche de Jumeirah 1.',
  'Quad Yamaha Raptor 700R – 30 min': 'Départ habituel : désert d’Al Badayer. Certains prestataires viennent te chercher.',
  'Hélicoptère – 12 min': 'Deux héliports possibles : Atlantis The Palm ou Dubai Police Academy. Arrive 45 à 60 min avant le vol.',
  'Yacht partagé': 'Départ habituel : Dubai Marina.',
  'Croisière touristique Dubai Marina': 'Départ habituel : Dubai Marina.'
};
const placeIndex = name => { const n = PLACE_ALIAS[name]?.[0] || name; return PLACES.findIndex(p => p[0] === n); };
const placeQuery = p => p[4] || placeLabel(p[0]) + ', Dubai';
const placePicked = n => [n, ...Object.keys(PLACE_ALIAS).filter(k => PLACE_ALIAS[k][0] === n)].some(k => (Number(s.activities?.[k]) || 0) > 0 || (typeof allPlanned === 'function' && allPlanned().some(x => x.name === k)));
// Hôtel du séjour : Sheikh Zayed Rd, Al Sufouh 2, Dubai Internet City (position approximative, près du métro Dubai Internet City).
const DEFAULT_HOTEL = { lat: 25.1030, lng: 55.1725, name: 'Hôtel · Sheikh Zayed Rd, Dubai Internet City' };
const hotel = () => s.hotelLoc || DEFAULT_HOTEL;
const mapOrigin = () => (mapFrom === 'me' && myPos) ? { ...myPos, name: 'Ma position' } : hotel();
const placeLabel = n => n.replace(/ – (At The Top|Snow Premium|semaine|spectacle|Abu Dhabi|\d+ min)$/, '');

// Position du téléphone : gardée en mémoire seulement, jamais enregistrée ni envoyée.
let myPos = null, mapFrom = 'hotel', mapMeMarker = null;
let map = null, mapMarkers = [], mapHotelMarker = null, mapDest = null, mapMode = 'car', mapPickHotel = false, mapRouteReq = 0;

function loadMapLib() {
  if (window.maplibregl) return Promise.resolve();
  if (loadMapLib.p) return loadMapLib.p;
  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = MAPLIBRE + '.css';
  document.head.appendChild(css);
  loadMapLib.p = new Promise((ok, ko) => {
    const sc = document.createElement('script');
    sc.src = MAPLIBRE + '.js'; sc.onload = ok;
    sc.onerror = () => { loadMapLib.p = null; ko(new Error('maplibre')); };
    document.head.appendChild(sc);
  });
  return loadMapLib.p;
}

function mapTab() {
  const h = hotel();
  return `<h2 class="title">🗺️ Carte</h2>
    <div class="map-wrap"><div id="map" class="map"><div class="map-msg">Chargement de la carte…</div></div>
      <button class="map-reset" id="map-reset" aria-label="Revenir à la vue de Dubaï">⟲</button></div>
    <div class="card map-panel" id="map-panel"></div>
    <div class="card">
      <div class="row"><div><div class="eyebrow2">🏨 Mon hôtel</div><div id="hotel-name" class="map-hotel">${h ? safe(h.name) : 'Pas encore placé'}</div></div>
        <button class="btn secondary" id="hotel-edit">${h ? 'Changer' : 'Placer'}</button></div>
      <div id="hotel-search" class="map-search" hidden>
        <input id="hotel-q" type="search" placeholder="Nom ou adresse de l’hôtel…" autocomplete="off">
        <div id="hotel-results"></div>
        <p class="note">Ou touche la carte à l’endroit de ton hôtel.</p>
      </div>
    </div>
    <div class="card">
      <label for="place-q">Aller ailleurs</label>
      <input id="place-q" type="search" placeholder="Restaurant, plage, adresse…" autocomplete="off">
      <div id="place-results"></div>
    </div>
    <div class="card"><h3>Lieux</h3><div class="map-places">${PLACES.map(([n, e], i) =>
      `<button class="map-chip${placePicked(n) ? ' picked' : ''}" data-place="${i}">${e} ${safe(placeLabel(n))}</button>`).join('')}</div>
      <p class="note">En surbrillance : ce que tu as choisi ou mis au planning. Positions approximatives.</p></div>`;
}

function markerEl(emoji, cls) {
  const el = document.createElement('div');
  el.className = 'map-marker ' + (cls || '');
  el.textContent = emoji;
  return el;
}

async function initMap() {
  const box = document.getElementById('map');
  if (!box) return;
  bindMapUi();
  paintPanel();
  try { await loadMapLib(); }
  catch { box.innerHTML = '<div class="map-msg">Impossible de charger la carte. Vérifie ta connexion.</div>'; return; }
  if (tab !== 'map' || !document.getElementById('map')) return;
  box.innerHTML = '';
  try { map = new maplibregl.Map({ container: box, style: MAP_STYLE, ...DUBAI_VIEW, maxPitch: 75, attributionControl: { compact: true } }); }
  catch { // affichage 3D coupé (mode économie d'énergie, vieux téléphone) : la liste et Google Maps marchent toujours
    map = null; box.innerHTML = '<div class="map-msg">Ce téléphone n’affiche pas la carte 3D pour l’instant. Choisis un lieu dans la liste, puis « Y aller avec Google Maps ».</div>'; return;
  }
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  map.on('load', () => {
    add3dBuildings();
    map.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#063b35', 'line-width': 10 } });
    map.addLayer({ id: 'route-line', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#2ee6b6', 'line-width': 6 } });
    if (mapDest) drawRoute();
  });
  map.on('error', e => console.warn('carte', e?.error?.message));
  map.on('click', e => {
    if (mapPickHotel) { setHotel(e.lngLat.lat, e.lngLat.lng, 'Position choisie sur la carte'); }
  });
  PLACES.forEach(([n, e, lat, lng], i) => {
    const el = markerEl(e, placePicked(n) ? 'picked' : '');
    el.title = placeLabel(n);
    el.addEventListener('click', ev => { ev.stopPropagation(); if (!mapPickHotel) selectPlace(i); });
    mapMarkers.push(new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map));
  });
  placeHotelMarker();
  placeMeMarker();
}

function placeMeMarker() {
  if (!map) return;
  mapMeMarker?.remove(); mapMeMarker = null;
  if (myPos) mapMeMarker = new maplibregl.Marker({ element: markerEl('', 'me') }).setLngLat([myPos.lng, myPos.lat]).addTo(map);
}

function add3dBuildings() {
  const layers = map.getStyle().layers || [];
  if (layers.some(l => l.type === 'fill-extrusion')) return;
  const src = Object.keys(map.getStyle().sources).find(k => map.getStyle().sources[k].type === 'vector');
  if (!src) return;
  try {
    map.addLayer({ id: 'buildings-3d', type: 'fill-extrusion', source: src, 'source-layer': 'building', minzoom: 13,
      paint: { 'fill-extrusion-color': '#d9d3c9', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 10], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.85 } });
  } catch {}
}

function destroyMap() {
  if (!map) return;
  try { map.remove(); } catch {}
  map = null; mapMarkers = []; mapHotelMarker = null; mapMeMarker = null; mapPickHotel = false;
}

function placeHotelMarker() {
  if (!map) return;
  if (mapHotelMarker) { mapHotelMarker.remove(); mapHotelMarker = null; }
  const h = hotel();
  if (!h) return;
  mapHotelMarker = new maplibregl.Marker({ element: markerEl('🏨', 'hotel') }).setLngLat([h.lng, h.lat]).addTo(map);
}

function saveHotel(h) {
  s.hotelLoc = { lat: Number(h.lat), lng: Number(h.lng), name: String(h.name || 'Mon hôtel').slice(0, 120), address: String(h.address || '').slice(0, 240), ar: String(h.ar || '').slice(0, 240), phone: String(h.phone || '').slice(0, 30) };
  save();
}

function setHotel(lat, lng, name) {
  saveHotel({ lat, lng, name });
  onHotelSaved();
  mapPickHotel = false;
  document.getElementById('hotel-name').textContent = s.hotelLoc.name;
  document.getElementById('hotel-edit').textContent = 'Changer';
  document.getElementById('hotel-search').hidden = true;
  document.getElementById('map')?.classList.remove('picking');
  placeHotelMarker();
  if (mapDest) drawRoute();
  else { map?.flyTo({ center: [lng, lat], zoom: 15, pitch: 60 }); paintPanel(); }
}

function selectPlace(i) {
  const [n, e, lat, lng] = PLACES[i];
  mapDest = { name: placeLabel(n), emoji: e, lat, lng, query: placeQuery(PLACES[i]), check: PLACE_CHECK[n] };
  drawRoute();
}

async function drawRoute() {
  paintPanel();
  if (!mapDest) return;
  const h = mapOrigin(), d = mapDest;
  if (!h) { map?.flyTo({ center: [d.lng, d.lat], zoom: 15.5, pitch: 60 }); setRoute(null); return; }
  const req = ++mapRouteReq;
  mapDest.loading = true; mapDest.route = null; mapDest.est = null; mapDest.error = false; paintPanel();
  const server = mapMode === 'foot' ? 'routed-foot' : 'routed-car';
  const url = `https://routing.openstreetmap.de/${server}/route/v1/driving/${h.lng},${h.lat};${d.lng},${d.lat}?overview=full&geometries=geojson`;
  let route = null;
  try {
    const r = await fetchJson(url);
    route = r?.routes?.[0] || null;
  } catch {}
  if (req !== mapRouteReq || !mapDest) return;
  mapDest.loading = false;
  if (!route) mapDest.est = estimateLeg(h, d, mapMode);
  if (!route) { mapDest.error = true; setRoute({ type: 'LineString', coordinates: [[h.lng, h.lat], [d.lng, d.lat]] }, true); }
  else { mapDest.route = { km: route.distance / 1000, min: route.duration / 60 }; setRoute(route.geometry); }
  paintPanel();
}

function setRoute(geom, dashed) {
  if (!map || !map.getSource('route')) return;
  map.getSource('route').setData(geom ? { type: 'Feature', geometry: geom } : { type: 'FeatureCollection', features: [] });
  map.setPaintProperty('route-line', 'line-dasharray', dashed ? [1, 2] : [1, 0]);
  if (!geom) return;
  const b = new maplibregl.LngLatBounds();
  geom.coordinates.forEach(c => b.extend(c));
  map.fitBounds(b, { padding: { top: 60, bottom: 60, left: 50, right: 50 }, pitch: 50, maxZoom: 16, duration: 1200 });
}

function fmtDuration(min) {
  if (min < 60) return `${Math.max(1, Math.round(min))} min`;
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return `${h} h ${String(m).padStart(2, '0')}`;
}

function paintPanel() {
  const p = document.getElementById('map-panel');
  if (!p) return;
  const d = mapDest, h = mapOrigin(), me = mapFrom === 'me' && myPos;
  if (mapPickHotel) { p.innerHTML = '<p class="map-hint">👆 Touche la carte à l’endroit de ton hôtel.</p>'; return; }
  if (!d) { p.innerHTML = `<p class="map-hint">${h ? 'Touche un lieu sur la carte ou dans la liste pour voir le trajet depuis ton hôtel ou depuis ta position.' : 'Place d’abord ton hôtel, puis touche un lieu pour voir le trajet.'}</p>`; return; }
  const gm = h ? `https://www.google.com/maps/dir/?api=1${me ? '' : `&origin=${h.lat},${h.lng}`}&destination=${encodeURIComponent(d.query || `${d.lat},${d.lng}`)}&travelmode=${mapMode === 'foot' ? 'walking' : 'driving'}` : '';
  let info;
  if (!h) info = '<p class="note">Place ton hôtel pour voir le trajet.</p>';
  else if (d.loading) info = '<p class="note">Calcul du trajet…</p>';
  else if (d.route) info = `<div class="map-stats"><div><b>${fmtDuration(d.route.min)}</b><small>${mapMode === 'foot' ? 'à pied' : 'en voiture, sans bouchons'}</small></div><div><b>${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(d.route.km)} km</b><small>distance</small></div></div>`;
  else if (d.est) info = `<div class="map-stats"><div><b>≈ ${fmtDuration(d.est.min)}</b><small>${mapMode === 'foot' ? 'à pied' : 'en voiture'}, estimation</small></div><div><b>≈ ${fmtKm(d.est.km)}</b><small>distance</small></div></div>`;
  else info = '<p class="note">Trajet indisponible.</p>';
  if (d.check) info += `<p class="note warning">${safe(d.check)} Vérifie le point de départ sur ta réservation.</p>`;
  p.innerHTML = `<div class="row"><div class="map-dest">${d.emoji || '📍'} <b>${safe(d.name)}</b></div><button class="xbtn" data-map-close aria-label="Fermer">×</button></div>
    <div class="pillbar map-modes"><button class="pill ${me ? '' : 'active'}" data-map-from="hotel">🏨 Depuis l’hôtel</button><button class="pill ${me ? 'active' : ''}" data-map-from="me">📍 Depuis ma position</button></div>
    ${h ? `<div class="pillbar map-modes"><button class="pill ${mapMode === 'car' ? 'active' : ''}" data-map-mode="car">🚗 Voiture</button><button class="pill ${mapMode === 'foot' ? 'active' : ''}" data-map-mode="foot">🚶 À pied</button></div>` : ''}
    ${info}
    ${h ? `<a class="btn map-go" href="${gm}" target="_blank" rel="noopener">Y aller avec Google Maps</a>` : '<button class="btn" data-hotel-place>Placer mon hôtel</button>'}`;
}

let mapSearchTimer = {};
function nominatim(q, kind) {
  clearTimeout(mapSearchTimer[kind]);
  const out = document.getElementById(kind + '-results');
  if (!out) return;
  if (q.trim().length < 3) { out.innerHTML = ''; return; }
  mapSearchTimer[kind] = setTimeout(async () => {
    out.innerHTML = '<p class="note">Recherche…</p>';
    try {
      const r = await fetchJson(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=fr,en&viewbox=54.85,25.45,55.65,24.75&bounded=1&q=${encodeURIComponent(q)}`);
      if (!document.getElementById(kind + '-results')) return;
      out.innerHTML = Array.isArray(r) && r.length ? r.map(x => {
        const name = x.name || x.display_name.split(',')[0];
        const sub = x.display_name.split(',').slice(1, 3).join(',').trim();
        return `<button class="map-result" data-res-kind="${kind}" data-lat="${Number(x.lat)}" data-lng="${Number(x.lon)}" data-name="${safe(name)}"><b>${safe(name)}</b><small>${safe(sub)}</small></button>`;
      }).join('') : '<p class="note">Aucun résultat à Dubaï.</p>';
    } catch { out.innerHTML = '<p class="note">Recherche indisponible (pas de connexion ?).</p>'; }
  }, 600);
}

function bindMapUi() {
  document.getElementById('map-reset').addEventListener('click', () => map?.flyTo({ ...DUBAI_VIEW, zoom: 12.5 }));
  document.getElementById('hotel-edit').addEventListener('click', () => {
    const box = document.getElementById('hotel-search');
    box.hidden = !box.hidden; mapPickHotel = !box.hidden;
    document.getElementById('map').classList.toggle('picking', mapPickHotel);
    if (!box.hidden) document.getElementById('hotel-q').focus();
    paintPanel();
  });
  document.getElementById('hotel-q').addEventListener('input', e => nominatim(e.target.value, 'hotel'));
  document.getElementById('place-q').addEventListener('input', e => nominatim(e.target.value, 'place'));
}

// Écouteurs délégués, posés une seule fois.
(() => {
  const box = document.getElementById('content');
  box.addEventListener('click', e => {
    if (tab !== 'map') return;
    const chip = e.target.closest('[data-place]');
    if (chip) { selectPlace(Number(chip.dataset.place)); document.getElementById('map').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const res = e.target.closest('[data-res-kind]');
    if (res) {
      const lat = Number(res.dataset.lat), lng = Number(res.dataset.lng), name = res.dataset.name;
      if (res.dataset.resKind === 'hotel') setHotel(lat, lng, name);
      else {
        mapDest = { name, emoji: '📍', lat, lng, query: `${lat},${lng}` };
        document.getElementById('place-results').innerHTML = '';
        document.getElementById('place-q').value = '';
        drawRoute();
        document.getElementById('map').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    const from = e.target.closest('[data-map-from]');
    if (from) {
      if (from.dataset.mapFrom === 'hotel') { mapFrom = 'hotel'; drawRoute(); }
      else locateMe().then(ok => { if (!ok || tab !== 'map') return; mapFrom = 'me'; placeMeMarker(); drawRoute(); });
      return;
    }
    const mode = e.target.closest('[data-map-mode]');
    if (mode) { mapMode = mode.dataset.mapMode; drawRoute(); return; }
    if (e.target.closest('[data-map-close]')) { mapDest = null; mapRouteReq++; setRoute(null); paintPanel(); return; }
    if (e.target.closest('[data-hotel-place]')) { document.getElementById('hotel-edit').click(); document.getElementById('hotel-edit').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  });
})();

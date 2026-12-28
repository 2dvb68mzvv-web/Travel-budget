'use strict';
// Sur place : accueil « Aujourd'hui », autour de moi, retour à l'hôtel, urgences, 31 décembre.
// Chargé avant app.js ; utilise `s`, `tab`, `save`, `render`, `safe` (app.js), `hotel`, `PLACES` (map.js) et le planning.

const tripPhase = () => {
  const t = dxbDay();
  if (s.arrival && t < s.arrival) return 'before';
  if (s.departure && t > s.departure) return 'after';
  return 'during';
};
const telHref = n => 'tel:' + String(n || '').replace(/[^\d+]/g, '');
const goTab = t => { planFormOpen = false; planEdit = null; spendForm = null; realForm = null; tab = t; render(); window.scrollTo({ top: 0, behavior: 'instant' }); };
const minutesOf = hm => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const hmOf = min => { const m = ((min % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const frHM = hm => `${Number(hm.slice(0, 2))} h ${hm.slice(3, 5) === '00' ? '' : hm.slice(3, 5)}`.trim().replace(/ /g, '\u00a0');
const mapsDir = (dest, mode = 'driving') => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}&travelmode=${mode}`;

/* ---------- Petit message en bas de l'écran ---------- */
function toast(text, action, onAction, ms = 0) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast'; el.setAttribute('role', 'status');
  el.innerHTML = `<span>${safe(text)}</span>${action ? `<button type="button">${safe(action)}</button>` : ''}`;
  if (action) el.querySelector('button').addEventListener('click', () => { el.remove(); onAction(); });
  document.body.appendChild(el);
  if (!action || ms) setTimeout(() => el.remove(), ms || 4200);
}

/* ---------- Position du téléphone ---------- */
let locating = null, locError = '';
function locateMe(maxAge = 60000) {
  if (myPos && Date.now() - myPos.at < maxAge) return Promise.resolve(true);
  if (locating) return locating;
  if (!navigator.geolocation) { locError = 'Ton téléphone ne donne pas sa position à l’appli.'; toast(locError); return Promise.resolve(false); }
  locError = '';
  locating = new Promise(ok => navigator.geolocation.getCurrentPosition(
    p => { myPos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy || 0), at: Date.now() }; ok(true); },
    e => {
      locError = e.code === 1 ? 'Position refusée. Autorise-la dans les réglages du téléphone, puis réessaie.' : 'Position introuvable pour l’instant. Réessaie dehors ou près d’une fenêtre.';
      toast(locError); ok(false);
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
  )).finally(() => { locating = null; });
  return locating;
}
function distKm(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}
const distText = km => km < 1 ? `${Math.max(10, Math.round(km * 100) * 10)} m` : fmtKm(km);

/* ---------- Accueil « Aujourd'hui » ---------- */
const timedItems = t => [...fixedItems(t).map(f => ({ ...f, fixed: true })), ...dayItems(t)]
  .sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
const rowEmoji = it => it.fixed ? it.emoji : itemEmoji(it);

function nextStep() {
  const now = dxbHM();
  return timedItems(dxbDay()).find(it => it.time && it.time >= now && it.emoji !== '🛬') || null;
}
function inText(min) {
  if (min < 1) return 'maintenant';
  return min < 60 ? `dans ${min} min` : `dans ${Math.floor(min / 60)} h${min % 60 ? ' ' + String(min % 60).padStart(2, '0') : ''}`;
}
let nextLeg = null; // { k, leg }
function heroInner() {
  const t = dxbDay(), days = tripDays(), n = days.indexOf(t) + 1, now = dxbHM();
  const head = `<div class="eyebrow2">${n ? `Jour ${n} / ${days.length} · ` : ''}${safe(dayLabel(t, { weekday: 'long', day: 'numeric', month: 'long' }))}</div>`;
  if (tripPhase() === 'after') return `${head}<h2 class="today-title">Retour à la maison.</h2><p class="note">Ton bilan et tes dépenses restent dans l’onglet Budget.</p>`;
  const it = nextStep();
  if (it) {
    const left = minutesOf(it.time) - minutesOf(now), p = itemPoint(it);
    let go = '';
    if (p) {
      const l = nextLeg?.k === legKey(hotel(), p) ? nextLeg.leg : null;
      if (l && l !== 'x') {
        const dur = Math.round(l.min), margin = Math.max(15, Math.round(dur / 2)), leave = Math.floor((minutesOf(it.time) - dur - margin) / 5) * 5;
        go = `<p class="today-go">🚗 ${l.est ? 'Environ ' : ''}${fmtDuration(dur)} depuis l’hôtel. ${leave <= minutesOf(now) ? '<b>Pars dès que possible.</b>' : `<b>Pars vers ${frHM(hmOf(leave))}</b>, pour garder ${margin} min de marge en cas de bouchons.`}</p>`;
      }
      if (p.custom) go = `<p class="today-place">📍 ${safe(p.name)}</p>` + go;
      if (p.check) go += `<p class="note warning">${safe(p.check)} Vérifie sur ta réservation, puis précise le lieu avec ✎ dans le planning.</p>`;
    }
    return `${head}<p class="today-kicker">Prochaine étape · ${inText(left)}</p>
      <h2 class="today-title"><span>${rowEmoji(it)}</span> ${safe(it.name)}</h2>
      <p class="today-time">${frHM(it.time)}</p>${go}
      <div class="today-actions">${p ? `<a class="btn" href="${mapsDir(p.query)}" target="_blank" rel="noopener">Y aller</a>` : ''}<button class="btn secondary" data-go="plan">Voir le planning</button></div>`;
  }
  const loose = dayItems(t).filter(x => !x.time);
  if (loose.length) return `${head}<h2 class="today-title">Au programme, sans heure fixée</h2>
      <p class="today-loose">${loose.map(x => `${itemEmoji(x)} ${safe(x.name)}`).join('<br>')}</p>
      <div class="today-actions"><button class="btn secondary" data-go="plan">Voir le planning</button></div>`;
  const tomorrow = iso(new Date(Date.parse(t + 'T00:00:00Z') + 864e5)), first = timedItems(tomorrow)[0];
  return `${head}<h2 class="today-title">${dayItems(t).length ? 'C’est tout pour aujourd’hui.' : 'Journée libre.'}</h2>
      ${first ? `<p class="today-go">Demain${first.time ? ` à ${frHM(first.time)}` : ''} : ${rowEmoji(first)} ${safe(first.name)}</p>` : ''}
      <div class="today-actions"><button class="btn" data-go="plan">Ajouter une activité</button><button class="btn secondary" data-go="picks">Trouver une idée</button></div>`;
}

const tile = (go, emoji, title, sub, cls = '') => `<button class="tile ${cls}" data-go="${go}"><span>${emoji}</span><b>${title}</b><small>${sub}</small></button>`;
function todayHome() {
  const t = dxbDay(), items = timedItems(t), now = dxbHM();
  const nye = t <= '2027-01-01' && t >= '2026-12-20';
  return `<div class="card hero" id="today-hero">${heroInner()}</div>
    <div class="tiles">
      ${tile('hotel', '🏨', 'Rentrer à l’hôtel', 'Itinéraire et adresse pour le taxi')}
      ${tile('around', '📍', 'Autour de moi', 'Lieux, pharmacie, distributeur')}
      ${tile('infos', '🆘', 'Urgences', 'Police, ambulance, consulat', 'sos')}
      ${nye ? tile('nye', '🎆', '31 décembre', 'Routes, métro et feux') : ''}
      ${homeTiles()}
      ${tile('real', '🧾', 'Mes dépenses réelles', realTotal() ? `${euro(realTotal())} dépensés pour l’instant` : 'Note chaque dépense avec sa date', nye ? 'span2' : '')}
    </div>
    ${items.length ? `<h2 class="title">Programme du jour</h2><div class="card plan-list today-list">${items.map(it =>
      `<div class="plan-row${it.time && it.time < now ? ' past' : ''}${it.fixed ? ' fixed' : ''}"><span class="plan-time">${safe(it.time || '')}</span><span class="plan-emoji">${rowEmoji(it)}</span><span class="plan-name">${safe(it.name)}</span>${it.shared ? `<span class="avs">${goers(it.id).map(avatar).join('')}</span>` : ''}</div>`).join('')}</div>` : ''}
    <div class="gap"></div>
    ${converterCard()}${dubaiCard()}
    <div class="grid2">${metric('Budget prévu', full())}${metric('Déjà payé', paid())}</div>
    <details class="more"><summary>Prénom, dates et prix du voyage</summary>${tripForm()}</details>`;
}
async function paintToday() {
  const it = tripPhase() === 'during' ? nextStep() : null, p = it && itemPoint(it);
  if (!p) return;
  const k = legKey(hotel(), p);
  if (nextLeg?.k !== k) { nextLeg = { k, leg: await getLeg(k) }; refreshHero(); }
}
const refreshHero = () => { const el = document.getElementById('today-hero'); if (el) el.innerHTML = heroInner(); };
let tickMin = dxbHM(), tickDay = dxbDay();
function todayTick() {
  if (dxbHM() === tickMin) return;
  tickMin = dxbHM();
  if (dxbDay() !== tickDay) { tickDay = dxbDay(); planDay = null; if (!root.contains(document.activeElement)) render(); return; }
  refreshHero(); paintToday();
}

/* ---------- Autour de moi ---------- */
const NEEDS = [['💊', 'Pharmacie', 'pharmacy'], ['🏧', 'Distributeur', 'ATM'], ['🛒', 'Supermarché', 'supermarket'], ['🚇', 'Métro', 'metro station'], ['🍽️', 'Restaurant', 'restaurant'], ['☕', 'Café', 'cafe'], ['🚻', 'Toilettes', 'public toilet'], ['🏥', 'Hôpital', 'hospital emergency']];
const nearHref = q => myPos ? `https://www.google.com/maps/search/${encodeURIComponent(q)}/@${myPos.lat.toFixed(5)},${myPos.lng.toFixed(5)},15z` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q + ' near me')}`;
const needChips = list => `<div class="map-places">${list.map(([e, l, q]) => `<a class="map-chip" href="${nearHref(q)}" target="_blank" rel="noopener">${e} ${l}</a>`).join('')}</div>`;
function aroundTab() {
  let body;
  if (!myPos) body = `<div class="card"><p class="map-hint">Donne ta position pour voir les lieux les plus proches et la distance jusqu’à l’hôtel. Elle reste sur ton téléphone.</p>
      ${locError ? `<p class="note warning">${safe(locError)}</p>` : ''}
      <button class="btn wide" data-locate>📍 Me localiser</button></div>`;
  else {
    const list = PLACES.map(([n, e, lat, lng], i) => ({ n, e, i, km: distKm(myPos, { lat, lng }) })).sort((a, b) => a.km - b.km).slice(0, 8);
    const here = `https://maps.google.com/?q=${myPos.lat.toFixed(5)},${myPos.lng.toFixed(5)}`;
    body = `<div class="card"><div class="row"><div><div class="eyebrow2">🏨 Hôtel</div><b class="near-km">${distText(distKm(myPos, hotel()))}</b></div><button class="btn secondary" data-go="hotel">Rentrer</button></div>
        <div class="row"><a class="linkbtn" href="https://wa.me/?text=${encodeURIComponent('Je suis ici : ' + here)}" target="_blank" rel="noopener">Envoyer ma position sur WhatsApp</a><button class="linkbtn" data-locate="force">Actualiser</button></div></div>
      <h2 class="title">Les plus proches</h2><div class="card near">${list.map(x => `<button class="near-row" data-near="${x.i}"><span>${x.e}</span><b>${safe(placeLabel(x.n))}</b><small>${distText(x.km)}</small></button>`).join('')}
      <p class="note">Distances à vol d’oiseau. Touche un lieu pour voir le trajet.</p></div>`;
  }
  return `<h2 class="title">📍 Autour de moi</h2>${body}<h2 class="title">J’ai besoin de…</h2><div class="card">${needChips(NEEDS)}<p class="note">Ouvre Google Maps près de toi.</p></div>`;
}

/* ---------- Retour à l'hôtel ---------- */
const HOTEL_AREA = { en: 'Sheikh Zayed Road, Al Sufouh 2, Dubai Internet City, Dubai', ar: 'شارع الشيخ زايد، الصفوح 2، مدينة دبي للإنترنت، دبي' };
const hotelSet = () => !!s.hotelLoc;
const hotelDest = () => hotelSet() && s.hotelLoc.address ? `${s.hotelLoc.name}, ${s.hotelLoc.address}` : `${hotel().lat},${hotel().lng}`;
function hotelTab() {
  const h = hotel(), set = hotelSet();
  return `<h2 class="title">🏨 Rentrer à l’hôtel</h2>
    ${set ? '' : '<div class="card alert"><b>Indique le nom de ton hôtel</b><p>L’appli ne connaît que son quartier. Cherche-le ci-dessous avant de montrer cet écran à un chauffeur.</p></div>'}
    <div class="card driver"><div class="eyebrow2">À montrer au chauffeur</div>
      <p lang="en">Please take me to this hotel:</p><b lang="en">${safe(set ? h.name : 'Dubai Internet City')}</b><p lang="en">${safe(set ? (h.address || 'Dubai') : HOTEL_AREA.en)}</p>
      <div class="ar" lang="ar" dir="rtl"><p>من فضلك أوصلني إلى هذا الفندق:</p><b>${safe(set ? (h.ar || h.name) : HOTEL_AREA.ar)}</b></div></div>
    <div class="today-actions hotel-actions"><a class="btn" href="${mapsDir(hotelDest())}" target="_blank" rel="noopener">🚗 Itinéraire</a><a class="btn secondary" href="${mapsDir(hotelDest(), 'transit')}" target="_blank" rel="noopener">🚇 En métro</a><button class="btn secondary" data-copy-hotel>Copier l’adresse</button>${set && h.phone ? `<a class="btn secondary" href="${telHref(h.phone)}">📞 Réception</a>` : ''}</div>
    <h2 class="title">${set ? 'Changer d’hôtel' : 'Trouver mon hôtel'}</h2>
    <div class="card"><form id="hs-form"><div class="field"><label for="hs-q">Nom de l’hôtel</label><input id="hs-q" type="search" enterkeyhint="search" placeholder="Ex. Novotel Al Barsha" autocomplete="off" required minlength="3"></div><button class="btn wide" type="submit">Chercher</button></form><div id="hs-results"></div>
      ${set ? `<div class="field hs-phone"><label for="hs-phone">Téléphone de la réception</label><input id="hs-phone" type="tel" maxlength="30" placeholder="+971 …" value="${safe(h.phone || '')}"></div>` : ''}</div>`;
}
let hsFound = [];
async function searchHotel(q) {
  const out = document.getElementById('hs-results');
  out.innerHTML = '<p class="note">Recherche…</p>';
  try {
    const r = await fetchJson(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=en&extratags=1&viewbox=54.85,25.45,55.65,24.75&bounded=1&q=${encodeURIComponent(q)}`);
    hsFound = Array.isArray(r) ? r : [];
    if (!document.getElementById('hs-results')) return;
    out.innerHTML = hsFound.length ? hsFound.map((x, i) => { const name = x.name || x.display_name.split(',')[0]; return `<button type="button" class="map-result" data-hs="${i}"><b>${safe(name)}</b><small>${safe(x.display_name.split(',').slice(1, 4).join(',').trim())}</small></button>`; }).join('')
      : '<p class="note">Aucun hôtel trouvé à Dubaï avec ce nom. Essaie avec moins de mots.</p>';
  } catch { if (document.getElementById('hs-results')) out.innerHTML = '<p class="note warning">Recherche impossible sans connexion.</p>'; }
}
async function chooseHotel(x) {
  const name = x.name || x.display_name.split(',')[0];
  const address = x.display_name.split(',').slice(1).map(p => p.trim()).filter(p => p && !/^\d{5,}$/.test(p) && p !== 'United Arab Emirates').slice(0, 4).join(', ');
  const h = { lat: x.lat, lng: x.lon, name, address, ar: '', phone: x.extratags?.phone || x.extratags?.['contact:phone'] || '' };
  const id = { node: 'N', way: 'W', relation: 'R' }[x.osm_type];
  if (id) try {
    const r = await fetchJson(`https://nominatim.openstreetmap.org/lookup?format=jsonv2&accept-language=ar&osm_ids=${id}${Number(x.osm_id)}`);
    if (r?.[0]?.display_name) h.ar = r[0].display_name.split(',').map(p => p.trim()).filter(p => p && !/^[\d٠-٩]{5,}$/.test(p)).slice(0, 4).join('، ');
  } catch {}
  saveHotel(h);
  onHotelSaved();
  toast('Hôtel enregistré.'); goTab('hotel');
}

/* ---------- Urgences ---------- */
const SOS = [['🚓', 'Police', '999'], ['🚑', 'Ambulance', '998'], ['🚒', 'Pompiers', '997'], ['🛟', 'Garde-côtes', '996']];
const callRow = (label, sub, num) => `<a class="call-row" href="${telHref(num)}"><span><b>${label}</b><small>${sub}</small></span><em>${safe(num)}</em></a>`;
function infosTab() {
  const o = s.sos || {}, h = hotel(), here = myPos ? `${myPos.lat.toFixed(5)}, ${myPos.lng.toFixed(5)}` : '';
  const f = (id, label, type, ph) => `<div class="field"><label for="sos-${id}">${label}</label><input id="sos-${id}" data-sos="${id}" type="${type}" maxlength="80" placeholder="${ph}" value="${safe(o[id] || '')}"></div>`;
  return `<h2 class="title">🆘 Urgences</h2>
    <div class="sos-grid">${SOS.map(([e, l, n]) => `<a href="${telHref(n)}"><span>${e}</span><b>${n}</b><small>${l}</small></a>`).join('')}</div>
    <div class="card"><div class="eyebrow2">Dire où tu es</div>
      ${here ? `<p class="where">${here}</p><p class="note">Position lue à ${frHM(dxbHM(new Date(myPos.at)))}${myPos.acc ? `, à ${myPos.acc} m près` : ''}.</p>` : `<p class="where">${hotelSet() ? safe(h.name) : 'Dubai Internet City'}</p><p class="note">C’est le repère de ton hôtel. Si tu es ailleurs, affiche ta position.</p>`}
      <button class="btn secondary wide" data-locate="force">📍 ${here ? 'Actualiser ma position' : 'Afficher ma position'}</button>
      <p class="say" lang="en">“I need help. I am at…”</p></div>
    <h2 class="title">Se soigner</h2><div class="card">${needChips([NEEDS[0], NEEDS[7]])}<p class="note">Ouvre Google Maps près de toi. Appelle ton assurance avant une consultation si tu peux attendre.</p></div>
    <h2 class="title">Autres numéros</h2><div class="card calls">
      ${o.insPhone ? callRow('Assurance', o.insRef ? `Contrat ${safe(o.insRef)}` : 'Assistance voyage', o.insPhone) : ''}
      ${o.icePhone ? callRow(safe(o.iceName || 'Proche à prévenir'), 'Contact d’urgence', o.icePhone) : ''}
      ${hotelSet() && h.phone ? callRow('Réception de l’hôtel', safe(h.name), h.phone) : ''}
      ${callRow('Police, sans urgence', 'Perte, vol, renseignement', '901')}
      ${callRow('Consulat de France', 'Urgence grave : accident, arrestation, décès', '+971 50 644 6860')}
      ${callRow('France Consulaire', 'Passeport perdu, démarches', '+971 600 521 668')}
      ${callRow('Carte bancaire perdue', 'Serveur d’opposition français. Certaines banques ont leur propre numéro.', '+33 4 42 60 53 03')}
    </div>
    <h2 class="title">Mes numéros</h2><div class="card"><p class="note">Ils restent sur ce téléphone et s’affichent même sans connexion.</p>
      ${f('insPhone', 'Assistance de ton assurance', 'tel', '+33 …')}${f('insRef', 'Numéro de contrat', 'text', 'Ex. 123456')}${f('iceName', 'Proche à prévenir', 'text', 'Prénom')}${f('icePhone', 'Son numéro', 'tel', '+33 …')}</div>
    <p class="note">Numéros vérifiés le 24 décembre 2026 : portail officiel des Émirats (u.ae) et annuaire du service public français.</p>`;
}

/* ---------- 31 décembre ---------- */
const NYE_AT = Date.parse('2027-01-01T00:00:00+04:00');
const NYE_STEPS = [
  ['5 h', 'Métro sans interruption', 'Lignes rouge et verte jusqu’au 2 janvier, 1 h. Tram de 6 h au 2 janvier, 1 h.'],
  ['16 h', 'Le quartier du Burj Khalifa commence à fermer', 'Routes, ascenseurs publics et passerelles piétonnes, petit à petit.', 1],
  ['17 h', 'La station Burj Khalifa/Dubai Mall ferme', 'Ou plus tôt si elle est pleine. Les stations voisines sont Business Bay et Financial Centre.', 1],
  ['18 h', 'La foule arrive', 'Sois déjà sur place si tu veux voir le Burj Khalifa de près.'],
  ['23 h', 'Sheikh Zayed Road se ferme', 'Petit à petit, entre Meydan Street et Trade Centre. Prévois de rentrer en métro.', 1],
  ['0 h', 'Feux d’artifice', '42 spectacles sur 33 sites dans tout Dubaï.'],
  ['Après', 'Retour en métro', 'Des navettes gratuites relient le Burj Khalifa aux stations, aux taxis et aux parkings.']
];
const nyeLeft = () => { const x = Math.max(0, Math.floor((NYE_AT - Date.now()) / 1000)); return x ? [Math.floor(x / 86400), Math.floor(x % 86400 / 3600), Math.floor(x % 3600 / 60), x % 60].map((n, i) => `<div class="digit">${String(n).padStart(2, '0')}<small>${['JOURS', 'HEURES', 'MIN', 'SEC'][i]}</small></div>`).join('') : ''; };
function nyeTick() { const el = document.getElementById('nye-clock'); if (el) el.innerHTML = nyeLeft(); }
function nyeTab() {
  const over = Date.now() >= NYE_AT;
  return `<div class="card hero"><div class="eyebrow2">🎆 Réveillon du 31 décembre</div><h2 class="today-title">${over ? 'Bonne année 2027 !' : 'Avant minuit'}</h2><div id="nye-clock" class="count">${nyeLeft()}</div></div>
    <div class="card"><label for="nye-meet">Où se retrouver si on se perd</label><input id="nye-meet" maxlength="120" placeholder="Ex. entrée du métro Business Bay" value="${safe(nyeMeet())}"><p class="note">${joined() ? 'Tout le groupe voit ce lieu. ' : ''}Fixez-le avant de partir : avec la foule, le réseau peut saturer.</p></div>
    <h2 class="title">Heure par heure</h2><div class="card steps">${NYE_STEPS.map(([h, t, d, warn]) => `<div class="step${warn ? ' warn' : ''}"><b>${h}</b><div><strong>${t}</strong><small>${d}</small></div></div>`).join('')}</div>
    <h2 class="title">Où voir les feux</h2><div class="card spots">
      <p><b>Burj Khalifa</b><br>Le plus grand spectacle, et le plus de monde. Vas-y en métro et arrive avant 17 h.</p>
      <p><b>The Beach JBR et Bluewaters</b><br>Feux à minuit, accès gratuit. C’est à environ 5 km de Dubai Internet City.</p>
      <p><b>Global Village</b><br>Sept comptes à rebours, de 20 h à 1 h. Entrée payante.</p></div>
    <h2 class="title">À prendre</h2><div class="card spots"><p>Batterie externe, carte nol rechargée, eau, veste légère, et l’adresse de l’hôtel ouverte dans l’appli.</p></div>
    <p class="note">Sources : Gulf News, Khaleej Times et Time Out Dubai, 22 au 24 décembre 2026. Les horaires peuvent changer selon l’affluence : suis les consignes de la RTA et de la police sur place.</p>`;
}
function nyeMeet() { return s.nyeMeet || ''; }

/* ---------- Écouteurs, posés une seule fois ---------- */
function bindToday() {}
(() => {
  const box = document.getElementById('content');
  box.addEventListener('click', e => {
    const go = e.target.closest('[data-go]');
    if (go) { const g = go.dataset.go; if (g === 'plan') planDay = null; goTab(NAV_GROUPS[g] ? openNav(g) : g); return; }
    const loc = e.target.closest('[data-locate]');
    if (loc) { const t = tab; loc.disabled = true; loc.textContent = 'Recherche de ta position…'; locateMe(loc.dataset.locate ? 0 : 60000).then(() => { if (tab === t) render(); }); return; }
    const near = e.target.closest('[data-near]');
    if (near) { const pl = PLACES[Number(near.dataset.near)]; mapFrom = 'me'; mapDest = { name: placeLabel(pl[0]), emoji: pl[1], lat: pl[2], lng: pl[3], query: placeQuery(pl), check: PLACE_CHECK[pl[0]] }; goTab('map'); return; }
    const hs = e.target.closest('[data-hs]');
    if (hs) { hs.disabled = true; chooseHotel(hsFound[Number(hs.dataset.hs)]); return; }
    if (e.target.closest('[data-copy-hotel]')) {
      const text = hotelSet() ? [s.hotelLoc.name, s.hotelLoc.address].filter(Boolean).join(', ') : HOTEL_AREA.en;
      (navigator.clipboard?.writeText(text) || Promise.reject()).then(() => toast('Adresse copiée.'), () => toast(text));
    }
  });
  box.addEventListener('submit', e => { if (e.target.id === 'hs-form') { e.preventDefault(); searchHotel(document.getElementById('hs-q').value.trim()); } });
  box.addEventListener('change', e => {
    const k = e.target.dataset?.sos;
    if (k) { s.sos = { ...(s.sos || {}), [k]: e.target.value.trim().slice(0, 80) }; save(); render(); }
    if (e.target.id === 'hs-phone' && s.hotelLoc) { s.hotelLoc.phone = e.target.value.trim().slice(0, 30); save(); onHotelSaved(); render(); }
    if (e.target.id === 'nye-meet') { s.nyeMeet = e.target.value.trim().slice(0, 120); save(); onNyeMeet(s.nyeMeet); toast('Point de rendez-vous enregistré.'); }
  });
})();

/* ---------- Hors connexion et mises à jour ---------- */
(() => {
  const paintNet = () => document.body.classList.toggle('offline', navigator.onLine === false);
  window.addEventListener('online', paintNet); window.addEventListener('offline', paintNet); paintNet();
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  navigator.storage?.persist?.().catch(() => {});
  const versionOf = html => (html.match(/app\.js\?v=(\d+)/) || [])[1];
  const mine = versionOf(document.documentElement.outerHTML);
  let last = Date.now();
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || Date.now() - last < 5 * 60000) return;
    last = Date.now();
    try {
      const v = versionOf(await (await fetch('./', { cache: 'no-cache' })).text());
      if (v && mine && v !== mine) toast('Une nouvelle version est prête.', 'Actualiser', () => location.reload());
    } catch {}
  });
})();

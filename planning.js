'use strict';
// Barre du bas regroupée (onglets avec sous-onglets) et planning jour par jour.
// Utilise `s`, `tab`, `save`, `render`, `safe`, `euro`, `ACT`, `FOOD`, `foodPrice`, `clampPeople` (app.js) et `PLACES` (map.js).

/* ---------- Onglets regroupés ---------- */
const NAV_GROUPS = {
  home: [['home', ''], ['around', ''], ['hotel', ''], ['infos', ''], ['nye', ''], ['checklist', '']],
  plan: [['plan', '']],
  picks: [['activities', '🏎️ Activités'], ['food', '🍔 Bouffe']],
  map: [['map', '']],
  budget: [['summary', '📊 Prévu'], ['real', '🧾 Réel'], ['payments', '💳 Paiements'], ['savings', '💰 Épargne']],
  group: [['spend', '💸 Comptes'], ['ideas', '🗳️ Votes'], ['group', '👥 Membres']]
};
const navLast = {};
const navOf = t => Object.keys(NAV_GROUPS).find(g => NAV_GROUPS[g].some(([id]) => id === t)) || 'home';
const openNav = g => navLast[g] || NAV_GROUPS[g][0][0];

function subBar() {
  const g = navOf(tab), subs = NAV_GROUPS[g];
  if (g === 'home') return tab === 'home' ? '' : '<button class="backbtn" data-sub="home">‹ Accueil</button>';
  navLast[g] = tab;
  if (subs.length < 2) return '';
  const four = subs.length > 3; // 4 onglets : l'emoji passe au-dessus du mot
  return `<div class="segbar${four ? ' four' : ''}" role="tablist">${subs.map(([id, label]) =>
    `<button role="tab" class="${id === tab ? 'active' : ''}" data-sub="${id}" aria-selected="${id === tab}">${four ? label.replace(' ', '<br>') : label}</button>`).join('')}</div>`;
}

/* ---------- Planning ---------- */
let planDay = null, planFormOpen = false, planEdit = null;

const iso = d => d.toISOString().slice(0, 10);
function tripDays() {
  const a = new Date((s.arrival || '') + 'T00:00:00Z'), b = new Date((s.departure || '') + 'T00:00:00Z');
  if (isNaN(a) || isNaN(b) || b < a) return [];
  const out = [];
  for (let d = new Date(a); d <= b && out.length < 60; d.setUTCDate(d.getUTCDate() + 1)) out.push(iso(d));
  return out;
}
const dayLabel = (t, opts) => new Date(t + 'T12:00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC', ...opts });

function normPlan(p) {
  const out = {};
  if (p && typeof p === 'object') for (const [k, v] of Object.entries(p))
    if (/^\d{4}-\d\d-\d\d$/.test(k) && Array.isArray(v)) out[k] = v.filter(x => x && x.id && x.name);
  return out;
}

function itemCost(it) {
  if (it.type === 'act') { const a = ACT.find(([n]) => n === it.name); return a ? a[1] * clampPeople(s.activityPeople?.[it.name]) : 0; }
  if (it.type === 'food') { const f = FOOD.find(([n]) => n === it.name); return f ? foodPrice(f[0], f[1]) * clampPeople(s.foodPeople) : 0; }
  return 0;
}
const itemEmoji = it => it.type === 'food' ? '🍽️' : it.type === 'act' ? (PLACE_ALIAS[it.name]?.[1] || PLACES[placeIndex(it.name)]?.[1] || '🎟️') : '📝';
// Lieu d'une étape : celui précisé à la main, sinon celui de l'activité.
const cleanLoc = l => l && Number.isFinite(Number(l.lat)) && Number.isFinite(Number(l.lng)) && Math.abs(l.lat) <= 90 && Math.abs(l.lng) <= 180 ? { lat: Number(l.lat), lng: Number(l.lng), name: String(l.name || 'Lieu choisi').slice(0, 120) } : null;
function itemPoint(it) {
  if (it.fixed) return null;
  const l = cleanLoc(it.loc);
  if (l) return { ...l, query: `${l.lat},${l.lng}`, custom: true };
  const p = it.type === 'act' ? PLACES[placeIndex(it.name)] : null;
  return p ? { name: placeLabel(p[0]), lat: p[2], lng: p[3], query: placeQuery(p), check: PLACE_CHECK[it.name] || '' } : null;
}
// Estimation quand le service de trajets ne répond pas (hors connexion, par exemple).
function estimateLeg(a, b, mode = 'car') {
  const km = distKm(a, b) * 1.22, speed = mode === 'foot' ? 4.8 : km < 12 ? 40 : km < 45 ? 55 : 85;
  return { km, min: km / speed * 60, est: true };
}
const allPlanned = () => [...Object.values(s.plan).flat(), ...sharedPlan()];
const plannedCount = (type, name) => allPlanned().filter(x => x.type === type && x.name === name).length;

// Étapes d'un jour (celles du groupe s'y ajoutent dans groupe.js).
function dayItems(t) { return [...(s.plan[t] || []), ...sharedPlan(t)]; }

function fixedItems(t) {
  const list = [];
  if (t === s.arrival) list.push({ time: s.arrivalTime || '', name: 'Arrivée à Dubaï', emoji: '🛬' });
  if (t === s.departure) list.push({ time: '', name: 'Départ de Dubaï', emoji: '🛫' });
  if (t.slice(5) === '12-31') list.push({ time: '23:59', name: 'Réveillon : feux d’artifice du Burj Khalifa à minuit', emoji: '🎆' });
  if (t.slice(5) === '12-25') list.push({ time: '', name: 'Noël', emoji: '🎄' });
  return list;
}

function dayWeather(t) {
  if (typeof wx === 'undefined' || !wx?.daily) return '';
  const i = wx.daily.time.indexOf(t);
  if (i < 0 || wx.daily.temperature_2m_max[i] == null) return '';
  return `${wmo(wx.daily.weather_code[i])[0]} ${Math.round(wx.daily.temperature_2m_max[i])}° / ${Math.round(wx.daily.temperature_2m_min[i])}°`;
}

function planOptions() {
  const chosenAct = ACT.filter(([n]) => (Number(s.activities?.[n]) || 0) > 0);
  const chosenFood = FOOD.filter(([n]) => (Number(s.food?.[n]) || 0) > 0);
  const otherAct = ACT.filter(([n]) => !((Number(s.activities?.[n]) || 0) > 0));
  const otherFood = FOOD.filter(([n]) => !((Number(s.food?.[n]) || 0) > 0));
  const opts = (list, type) => list.map(([n]) => `<option value="${type}|${safe(n)}">${safe(n)}</option>`).join('');
  return `<option value="">Choisir…</option>
    ${chosenAct.length ? `<optgroup label="Tes activités">${opts(chosenAct, 'act')}</optgroup>` : ''}
    ${chosenFood.length ? `<optgroup label="Tes restos">${opts(chosenFood, 'food')}</optgroup>` : ''}
    <optgroup label="Autre"><option value="note|">✏️ Autre chose (texte libre)</option></optgroup>
    <optgroup label="Toutes les activités">${opts(otherAct, 'act')}</optgroup>
    <optgroup label="Tous les restos">${opts(otherFood, 'food')}</optgroup>`;
}

/* Trajets entre les étapes (voiture, OSRM), mis en cache sur l'appareil */
const LEG_KEY = 'travel-budget-dubai-legs';
let legs = {};
try { legs = JSON.parse(localStorage.getItem(LEG_KEY) || '{}') || {}; } catch { legs = {}; }
const legKey = (a, b) => [a.lat, a.lng, b.lat, b.lng].map(x => Number(x).toFixed(4)).join(',');
const fmtKm = km => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: km < 10 ? 1 : 0 }).format(km) + ' km';
const legText = l => l && l !== 'x' ? `🚗 ${l.est ? '≈ ' : ''}${fmtDuration(l.min)} · ${fmtKm(l.km)}` : l === 'x' ? '🚗 trajet indisponible' : '🚗 calcul du trajet…';
let legsBusy = false;

async function getLeg(k) {
  if (legs[k] && !(legs[k].est && Date.now() - legs[k].at > 60000)) return legs[k];
  const [la, lo, lb, lob] = k.split(',');
  for (const base of ['https://routing.openstreetmap.de/routed-car', 'https://router.project-osrm.org']) try {
    const d = await fetchJson(`${base}/route/v1/driving/${lo},${la};${lob},${lb}?overview=false`);
    const r = d?.routes?.[0];
    if (!r) continue;
    legs[k] = { km: r.distance / 1000, min: r.duration / 60 };
    try { localStorage.setItem(LEG_KEY, JSON.stringify(Object.fromEntries(Object.entries(legs).filter(([, l]) => !l.est)))); } catch {}
    return legs[k];
  } catch {}
  return legs[k] = { ...estimateLeg({ lat: Number(la), lng: Number(lo) }, { lat: Number(lb), lng: Number(lob) }), at: Date.now() };
}

async function fillLegs() {
  if (legsBusy) return;
  legsBusy = true;
  try {
    for (;;) {
      const el = [...document.querySelectorAll('[data-leg]')].find(x => !legs[x.dataset.leg]);
      if (!el) break;
      const k = el.dataset.leg, res = await getLeg(k);
      if (res === 'x') { document.querySelectorAll(`[data-leg="${k}"]`).forEach(x => { x.textContent = legText('x'); x.removeAttribute('data-leg'); }); continue; }
      document.querySelectorAll(`[data-leg="${k}"]`).forEach(x => { x.textContent = legText(res); });
      paintTravelTotal();
    }
  } finally { legsBusy = false; paintTravelTotal(); }
}

function paintTravelTotal() {
  const el = document.getElementById('plan-travel');
  if (!el) return;
  const keys = (el.dataset.legs || '').split(';').filter(Boolean);
  if (!keys.length) { el.textContent = ''; return; }
  const got = keys.map(k => legs[k]).filter(l => l && l !== 'x');
  if (got.length < keys.length) { el.textContent = '🚗 Trajets : calcul…'; return; }
  const min = got.reduce((a, l) => a + l.min, 0), km = got.reduce((a, l) => a + l.km, 0);
  el.textContent = `🚗 Trajets du jour : ${fmtDuration(min)} · ${fmtKm(km)} (sans bouchons)`;
}

function planTab() {
  s.plan = normPlan(s.plan);
  const days = tripDays();
  if (!days.length) return `<h2 class="title">🗓️ Planning</h2><div class="card"><p class="empty">Renseigne tes dates d’arrivée et de départ dans l’Accueil.</p></div>`;
  const today = dxbDay();
  if (!days.includes(planDay)) planDay = days.includes(today) ? today : days[0];
  const total = days.reduce((v, t) => v + dayItems(t).reduce((a, it) => a + itemCost(it), 0), 0);

  // Activités choisies dans le budget mais pas encore placées
  const todo = ACT.map(([n]) => [n, Math.max(0, (Number(s.activities?.[n]) || 0) - plannedCount('act', n))]).filter(([, k]) => k > 0);

  const strip = days.map(t => {
    const n = dayItems(t).length;
    return `<button class="day-chip${t === planDay ? ' active' : ''}${t === today ? ' today' : ''}" data-day="${t}">
      <small>${safe(dayLabel(t, { weekday: 'short' }))}</small><b>${Number(t.slice(8))}</b><small>${n ? '•'.repeat(Math.min(n, 4)) : '&nbsp;'}</small></button>`;
  }).join('');

  const t = planDay, items = dayItems(t);
  const rows = [
    ...fixedItems(t).map(f => ({ ...f, fixed: true })),
    ...items
  ].sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
  const dayCost = items.reduce((a, it) => a + itemCost(it), 0);
  const w = dayWeather(t);
  const idx = days.indexOf(t) + 1;

  // Étapes localisées : départ de l'hôtel, chaque activité placée sur la carte, retour à l'hôtel.
  const h = typeof hotel === 'function' ? hotel() : null;
  let prev = h, dayLegs = [];
  const legHtml = (a, b, label) => {
    const k = legKey(a, b);
    if (Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(a.lng - b.lng) < 1e-4) return '';
    dayLegs.push(k);
    const l = legs[k];
    return `<div class="plan-leg"${l ? '' : ` data-leg="${k}"`}>${label ? label + ' ' : ''}${legText(l)}</div>`;
  };
  const list = rows.length ? rows.map(it => {
    let leg = '';
    const pt = itemPoint(it);
    if (pt && prev) { leg = legHtml(prev, pt, prev === h ? '🏨 Depuis l’hôtel :' : ''); prev = pt; }
    return leg + (() => {
    if (it.fixed) return `<div class="plan-row fixed"><span class="plan-time">${safe(it.time || '')}</span><span class="plan-emoji">${it.emoji}</span><span class="plan-name">${safe(it.name)}</span></div>`;
    const cost = itemCost(it);
    if (planEdit === it.id) return editRow(it, days);
    const going = it.shared ? goers(it.id) : [], mine = it.shared ? myRsvp(it.id) : null;
    return `<div class="plan-row"><span class="plan-time">${safe(it.time || '')}</span><span class="plan-emoji">${itemEmoji(it)}</span>
      <span class="plan-name">${safe(it.name)}${cost ? `<small>${euro(cost)}</small>` : ''}${pt?.custom ? `<small>📍 ${safe(pt.name)}</small>` : pt?.check ? '<small class="warning">📍 Départ à vérifier</small>' : ''}${joined() && !it.shared ? '<small>🔒 Sur ton téléphone seulement</small>' : ''}</span>
      ${pt ? `<button class="xbtn" data-plan-map="${safe(it.id)}" aria-label="Voir le trajet">🗺️</button>` : ''}
      <button class="xbtn" data-plan-edit="${safe(it.id)}" aria-label="Modifier ${safe(it.name)}">✎</button></div>
      ${it.shared ? `<div class="rsvp"><div class="votes"><button class="pill ${mine === 1 ? 'active' : ''}" data-rsvp="${safe(it.id)}" data-v="1" aria-pressed="${mine === 1}">Je viens</button><button class="pill ${mine === 0 ? 'active' : ''}" data-rsvp="${safe(it.id)}" data-v="0" aria-pressed="${mine === 0}">Sans moi</button></div><span class="avs">${going.map(avatar).join('')}</span></div>` : joined() ? `<div class="rsvp"><button class="linkbtn" data-share-one="${safe(it.id)}">Partager avec le groupe</button></div>` : ''}`;
    })();
  }).join('') + (prev && prev !== h ? legHtml(prev, h, '🏨 Retour à l’hôtel :') : '') : '<p class="empty">Rien de prévu pour l’instant.</p>';
  setTimeout(fillLegs, 0);

  return `<h2 class="title">🗓️ Planning</h2>
    <p class="sectionlead">${joined() ? 'Le planning du groupe, à jour sur tous les téléphones.' : 'Répartis tes activités et tes restos sur chaque jour du séjour.'}</p>
    ${joined() && lonelyPlan().length > 1 ? `<div class="card alert"><b>${lonelyPlan().length} étapes ne sont que sur ton téléphone</b><div class="today-actions"><button class="btn" data-share-all>Tout partager avec le groupe</button></div></div>` : ''}
    <div class="day-strip">${strip}</div>
    <div class="card">
      <div class="row plan-head"><div><div class="eyebrow2">Jour ${idx} / ${days.length}</div>
        <h3 class="plan-date">${safe(dayLabel(t, { weekday: 'long', day: 'numeric', month: 'long' }))}</h3>
        ${w ? `<div class="note">${w}</div>` : ''}<div class="note" id="plan-travel" data-legs="${dayLegs.join(';')}"></div></div>
        <div class="plan-cost"><small>Ce jour</small><b>${euro(dayCost)}</b></div></div>
      <div class="plan-list">${list}</div>
      ${planFormOpen ? `<form id="plan-form" class="plan-form">
          <div class="field"><label for="plan-what">Quoi ?</label><select id="plan-what" required>${planOptions()}</select></div>
          <div class="field" id="plan-note-field" hidden><label for="plan-note">Description</label><input id="plan-note" maxlength="80" placeholder="Ex. Plage, shopping, repos…"></div>
          <div class="field"><label for="plan-time">Heure (facultatif)</label><input id="plan-time" type="time"></div>
          ${joined() ? `<label class="share-toggle"><input type="checkbox" id="plan-shared" ${s.planPrivate ? '' : 'checked'}> Pour tout le groupe</label>` : ''}
          <div class="row"><button type="button" class="btn secondary" data-plan-cancel>Annuler</button><button class="btn" type="submit">Ajouter</button></div>
        </form>` : `<button class="btn plan-add" data-plan-open>+ Ajouter à ce jour</button>`}
    </div>
    ${todo.length ? `<div class="card"><h3>À placer</h3><p class="note" style="margin-top:-4px">Activités choisies dans ton budget, pas encore dans le planning.</p>
      <div class="map-places">${todo.map(([n, k]) => `<button class="map-chip" data-plan-quick="${safe(n)}">${safe(n)}${k > 1 ? ` ×${k}` : ''} <b>+</b></button>`).join('')}</div>
      <p class="note">Touche une activité pour l’ajouter au ${safe(dayLabel(t, { weekday: 'long', day: 'numeric' }))}.</p></div>` : ''}
    <div class="card row"><span>Total planifié sur le séjour</span><b>${euro(total)}</b></div>`;
}

// Lieu en cours de choix dans le formulaire : undefined = inchangé, null = retiré.
let peLoc, peFound = [];
function locNow(it) {
  const l = peLoc === undefined ? cleanLoc(it.loc) : peLoc, base = itemPoint({ ...it, loc: null });
  if (l) return `📍 ${safe(l.name)} <button type="button" class="linkbtn" data-pe-clear>Retirer</button>`;
  return base ? `📍 ${safe(base.name)}${base.check ? `. ${safe(base.check)} Vérifie sur ta réservation.` : ''}` : 'Aucun lieu : ajoute-le pour voir le trajet.';
}
async function searchStep() {
  const q = document.getElementById('pe-loc').value.trim(), out = document.getElementById('pe-results');
  if (q.length < 3) return;
  out.innerHTML = '<p class="note">Recherche…</p>';
  try {
    const r = await fetchJson(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=fr,en&viewbox=54.3,25.6,56.2,24.2&bounded=1&q=${encodeURIComponent(q)}`);
    peFound = Array.isArray(r) ? r : [];
    if (!document.getElementById('pe-results')) return;
    out.innerHTML = peFound.length ? peFound.map((x, i) => `<button type="button" class="map-result" data-pe="${i}"><b>${safe(x.name || x.display_name.split(',')[0])}</b><small>${safe(x.display_name.split(',').slice(1, 4).join(',').trim())}</small></button>`).join('') : '<p class="note">Aucun lieu trouvé. Essaie avec moins de mots, ou le nom du quartier.</p>';
  } catch { if (document.getElementById('pe-results')) out.innerHTML = '<p class="note warning">Recherche impossible sans connexion.</p>'; }
}

function editRow(it, days) {
  return `<form class="plan-form plan-edit" id="plan-edit-form" data-id="${safe(it.id)}"><b>${itemEmoji(it)} ${safe(it.name)}</b>
    <div class="fieldgrid"><div class="field"><label for="pe-day">Jour</label><select id="pe-day">${days.map(d => `<option value="${d}" ${d === planDay ? 'selected' : ''}>${safe(dayLabel(d, { weekday: 'short', day: 'numeric', month: 'short' }))}</option>`).join('')}</select></div>
      <div class="field"><label for="pe-time">Heure</label><input id="pe-time" type="time" value="${safe(it.time || '')}"></div></div>
    <div class="field"><label for="pe-loc">Lieu exact</label><p class="pe-loc-now" id="pe-loc-now">${locNow(it)}</p>
      <div class="pe-loc-row"><input id="pe-loc" type="search" enterkeyhint="search" autocomplete="off" placeholder="Nom ou adresse du rendez-vous"><button type="button" class="btn secondary small" data-pe-search>Chercher</button></div><div id="pe-results"></div></div>
    <div class="row"><button type="button" class="btn secondary" data-plan-cancel>Annuler</button><button class="btn" type="submit">Enregistrer</button></div>
    <button type="button" class="linkbtn del" data-plan-del="${safe(it.id)}">${it.shared ? 'Retirer pour tout le groupe' : 'Retirer du planning'}</button></form>`;
}
const findPlan = id => [...lonelyPlan(), ...sharedPlan()].find(x => x.id === id);
function removePlan(it) {
  if (it.shared) { drop(it.id, 'plan'); return; }
  s.plan[it.day] = (s.plan[it.day] || []).filter(x => x.id !== it.id);
  if (!s.plan[it.day].length) delete s.plan[it.day];
  save();
}

function addPlanItem(type, name, time, shared = joined() && !s.planPrivate) {
  const t = planDay;
  if (!t || !name) return;
  const it = { type, name: String(name).slice(0, 80), time: /^\d\d:\d\d$/.test(time || '') ? time : '' };
  if (shared) { const id = 'p:' + rid(10); put(id, 'plan', { day: t, ...it }); put(rsvpId(id), 'rsvp', { v: 1 }); return; }
  (s.plan[t] = s.plan[t] || []).push({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ...it });
  save();
}
// Lit le choix du menu « Quoi ? » (planning et votes).
function readWhat() {
  const v = document.getElementById('plan-what').value;
  if (!v) return null;
  const [type, ...rest] = v.split('|');
  const name = (type === 'note' ? document.getElementById('plan-note').value.trim() : rest.join('|')).slice(0, 80);
  if (!name) { document.getElementById('plan-note').focus(); return null; }
  return { type, name };
}

// Écouteurs délégués, posés une seule fois.
(() => {
  const box = document.getElementById('content');
  box.addEventListener('click', e => {
    const sub = e.target.closest('[data-sub]');
    if (sub) { planEdit = null; planFormOpen = false; spendForm = null; tab = sub.dataset.sub; render(); window.scrollTo({ top: 0, behavior: 'instant' }); return; }
    if (tab !== 'plan') return;
    const day = e.target.closest('[data-day]');
    if (day) { planDay = day.dataset.day; planFormOpen = false; planEdit = null; render(); return; }
    if (e.target.closest('[data-plan-open]')) { planFormOpen = true; planEdit = null; render(); document.getElementById('plan-what')?.focus(); return; }
    if (e.target.closest('[data-plan-cancel]')) { planFormOpen = false; planEdit = null; render(); return; }
    const ed = e.target.closest('[data-plan-edit]');
    if (ed) { planEdit = ed.dataset.planEdit; peLoc = undefined; planFormOpen = false; render(); return; }
    if (e.target.closest('[data-pe-search]')) { searchStep(); return; }
    const pick = e.target.closest('[data-pe]'), clear = e.target.closest('[data-pe-clear]');
    if (pick || clear) {
      const x = pick && peFound[Number(pick.dataset.pe)];
      peLoc = x ? cleanLoc({ lat: x.lat, lng: x.lon, name: x.name || x.display_name.split(',')[0] }) : null;
      document.getElementById('pe-loc-now').innerHTML = locNow(findPlan(planEdit)); document.getElementById('pe-results').innerHTML = ''; document.getElementById('pe-loc').value = '';
      return;
    }
    const del = e.target.closest('[data-plan-del]');
    if (del) { const it = findPlan(del.dataset.planDel); if (it && (!it.shared || confirm('Retirer cette étape pour tout le groupe ?'))) { removePlan(it); planEdit = null; render(); } return; }
    const quick = e.target.closest('[data-plan-quick]');
    if (quick) { addPlanItem('act', quick.dataset.planQuick, ''); render(); return; }
    const m = e.target.closest('[data-plan-map]');
    if (m) {
      const it = findPlan(m.dataset.planMap), pt = it && itemPoint(it);
      if (!pt) return;
      mapDest = { name: pt.custom ? pt.name : placeLabel(it.name), emoji: itemEmoji(it), lat: pt.lat, lng: pt.lng, query: pt.query, check: pt.check };
      tab = 'map'; render(); window.scrollTo({ top: 0, behavior: 'instant' });
    }
  });
  box.addEventListener('change', e => {
    if (tab === 'plan' && e.target.id === 'plan-what') document.getElementById('plan-note-field').hidden = !e.target.value.startsWith('note|');
  });
  box.addEventListener('keydown', e => { if (e.target.id === 'pe-loc' && e.key === 'Enter') { e.preventDefault(); searchStep(); } });
  box.addEventListener('submit', e => {
    if (tab !== 'plan') return;
    if (e.target.id === 'plan-edit-form') {
      e.preventDefault();
      const it = findPlan(e.target.dataset.id), day = document.getElementById('pe-day').value, time = document.getElementById('pe-time').value;
      const loc = peLoc === undefined ? cleanLoc(it?.loc) : peLoc, more = loc ? { loc } : {};
      planEdit = null; peLoc = undefined;
      if (it) {
        if (it.shared) put(it.id, 'plan', { day, time, type: it.type, name: it.name, ...more });
        else { removePlan(it); (s.plan[day] = s.plan[day] || []).push({ id: it.id, type: it.type, name: it.name, time, ...more }); save(); }
        planDay = day;
      }
      render(); return;
    }
    if (e.target.id !== 'plan-form') return;
    e.preventDefault();
    const it = readWhat();
    if (!it) return;
    const box2 = document.getElementById('plan-shared');
    if (box2) { s.planPrivate = !box2.checked; save(); }
    addPlanItem(it.type, it.name, document.getElementById('plan-time').value);
    planFormOpen = false; render();
  });
})();

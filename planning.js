'use strict';
// Barre du bas regroupée (onglets avec sous-onglets) et planning jour par jour.
// Utilise `s`, `tab`, `save`, `render`, `safe`, `euro`, `ACT`, `FOOD`, `foodPrice`, `clampPeople` (app.js) et `PLACES` (map.js).

/* ---------- Onglets regroupés ---------- */
const NAV_GROUPS = {
  home: [['home', ''], ['around', ''], ['hotel', ''], ['infos', ''], ['nye', '']],
  plan: [['plan', '']],
  picks: [['activities', '🏎️ Activités'], ['food', '🍔 Bouffe']],
  map: [['map', '']],
  budget: [['summary', '📊 Bilan'], ['payments', '💳 Paiements'], ['savings', '💰 Épargne']],
  checklist: [['checklist', '']]
};
const navLast = {};
const navOf = t => Object.keys(NAV_GROUPS).find(g => NAV_GROUPS[g].some(([id]) => id === t)) || 'home';
const openNav = g => navLast[g] || NAV_GROUPS[g][0][0];

function subBar() {
  const g = navOf(tab), subs = NAV_GROUPS[g];
  if (g === 'home') return tab === 'home' ? '' : '<button class="backbtn" data-sub="home">‹ Accueil</button>';
  navLast[g] = tab;
  if (subs.length < 2) return '';
  return `<div class="segbar" role="tablist">${subs.map(([id, label]) =>
    `<button role="tab" class="${id === tab ? 'active' : ''}" data-sub="${id}" aria-selected="${id === tab}">${label}</button>`).join('')}</div>`;
}

/* ---------- Planning ---------- */
let planDay = null, planFormOpen = false;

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
const itemEmoji = it => it.type === 'food' ? '🍽️' : it.type === 'act' ? (PLACES.find(p => p[0] === it.name)?.[1] || '🎟️') : '📝';
const placeIndex = name => PLACES.findIndex(p => p[0] === name);
const allPlanned = () => Object.values(s.plan).flat();
const plannedCount = (type, name) => allPlanned().filter(x => x.type === type && x.name === name).length;

// Étapes d'un jour (celles du groupe s'y ajoutent dans groupe.js).
function dayItems(t) { return s.plan[t] || []; }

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
const legText = l => l && l !== 'x' ? `🚗 ${fmtDuration(l.min)} · ${fmtKm(l.km)}` : l === 'x' ? '🚗 trajet indisponible' : '🚗 calcul du trajet…';
let legsBusy = false;

async function getLeg(k) {
  if (legs[k]) return legs[k];
  const [la, lo, lb, lob] = k.split(',');
  try {
    const d = await fetchJson(`https://routing.openstreetmap.de/routed-car/route/v1/driving/${lo},${la};${lob},${lb}?overview=false`);
    const r = d?.routes?.[0];
    if (!r) return 'x';
    legs[k] = { km: r.distance / 1000, min: r.duration / 60 };
    try { localStorage.setItem(LEG_KEY, JSON.stringify(legs)); } catch {}
    return legs[k];
  } catch { return 'x'; }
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
  const total = days.reduce((v, t) => v + (s.plan[t] || []).reduce((a, it) => a + itemCost(it), 0), 0);

  // Activités choisies dans le budget mais pas encore placées
  const todo = ACT.map(([n]) => [n, Math.max(0, (Number(s.activities?.[n]) || 0) - plannedCount('act', n))]).filter(([, k]) => k > 0);

  const strip = days.map(t => {
    const n = (s.plan[t] || []).length;
    return `<button class="day-chip${t === planDay ? ' active' : ''}${t === today ? ' today' : ''}" data-day="${t}">
      <small>${safe(dayLabel(t, { weekday: 'short' }))}</small><b>${Number(t.slice(8))}</b><small>${n ? '•'.repeat(Math.min(n, 4)) : '&nbsp;'}</small></button>`;
  }).join('');

  const t = planDay, items = (s.plan[t] || []).slice();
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
    const pi0 = !it.fixed && it.type === 'act' ? placeIndex(it.name) : -1;
    if (pi0 >= 0 && prev) { const pt = { lat: PLACES[pi0][2], lng: PLACES[pi0][3] }; leg = legHtml(prev, pt, prev === h ? '🏨 Depuis l’hôtel :' : ''); prev = pt; }
    return leg + (() => {
    if (it.fixed) return `<div class="plan-row fixed"><span class="plan-time">${safe(it.time || '')}</span><span class="plan-emoji">${it.emoji}</span><span class="plan-name">${safe(it.name)}</span></div>`;
    const cost = itemCost(it), pi = it.type === 'act' ? placeIndex(it.name) : -1;
    return `<div class="plan-row"><span class="plan-time">${safe(it.time || '')}</span><span class="plan-emoji">${itemEmoji(it)}</span>
      <span class="plan-name">${safe(it.name)}${cost ? `<small>${euro(cost)}</small>` : ''}</span>
      ${pi >= 0 ? `<button class="xbtn" data-plan-map="${pi}" aria-label="Voir le trajet">🗺️</button>` : ''}
      <button class="xbtn" data-plan-del="${safe(it.id)}" aria-label="Retirer">×</button></div>`;
    })();
  }).join('') + (prev && prev !== h ? legHtml(prev, h, '🏨 Retour à l’hôtel :') : '') : '<p class="empty">Rien de prévu pour l’instant.</p>';
  setTimeout(fillLegs, 0);

  return `<h2 class="title">🗓️ Planning</h2>
    <p class="sectionlead">Répartis tes activités et tes restos sur chaque jour du séjour.</p>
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
          <div class="row"><button type="button" class="btn secondary" data-plan-cancel>Annuler</button><button class="btn" type="submit">Ajouter</button></div>
        </form>` : `<button class="btn plan-add" data-plan-open>+ Ajouter à ce jour</button>`}
    </div>
    ${todo.length ? `<div class="card"><h3>À placer</h3><p class="note" style="margin-top:-4px">Activités choisies dans ton budget, pas encore dans le planning.</p>
      <div class="map-places">${todo.map(([n, k]) => `<button class="map-chip" data-plan-quick="${safe(n)}">${safe(n)}${k > 1 ? ` ×${k}` : ''} <b>+</b></button>`).join('')}</div>
      <p class="note">Touche une activité pour l’ajouter au ${safe(dayLabel(t, { weekday: 'long', day: 'numeric' }))}.</p></div>` : ''}
    <div class="card row"><span>Total planifié sur le séjour</span><b>${euro(total)}</b></div>`;
}

function addPlanItem(type, name, time) {
  const t = planDay;
  if (!t || !name) return;
  (s.plan[t] = s.plan[t] || []).push({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), type, name: String(name).slice(0, 80), time: /^\d\d:\d\d$/.test(time || '') ? time : '' });
  save();
}

// Écouteurs délégués, posés une seule fois.
(() => {
  const box = document.getElementById('content');
  box.addEventListener('click', e => {
    const sub = e.target.closest('[data-sub]');
    if (sub) { tab = sub.dataset.sub; render(); window.scrollTo({ top: 0, behavior: 'instant' }); return; }
    if (tab !== 'plan') return;
    const day = e.target.closest('[data-day]');
    if (day) { planDay = day.dataset.day; planFormOpen = false; render(); return; }
    if (e.target.closest('[data-plan-open]')) { planFormOpen = true; render(); document.getElementById('plan-what')?.focus(); return; }
    if (e.target.closest('[data-plan-cancel]')) { planFormOpen = false; render(); return; }
    const del = e.target.closest('[data-plan-del]');
    if (del) { const id = del.dataset.planDel; s.plan[planDay] = (s.plan[planDay] || []).filter(x => x.id !== id); if (!s.plan[planDay].length) delete s.plan[planDay]; save(); render(); return; }
    const quick = e.target.closest('[data-plan-quick]');
    if (quick) { addPlanItem('act', quick.dataset.planQuick, ''); render(); return; }
    const m = e.target.closest('[data-plan-map]');
    if (m) {
      const [n, em, lat, lng] = PLACES[Number(m.dataset.planMap)];
      mapDest = { name: placeLabel(n), emoji: em, lat, lng, query: placeLabel(n) + ', Dubai' };
      tab = 'map'; render(); window.scrollTo({ top: 0, behavior: 'instant' });
    }
  });
  box.addEventListener('change', e => {
    if (tab === 'plan' && e.target.id === 'plan-what') document.getElementById('plan-note-field').hidden = !e.target.value.startsWith('note|');
  });
  box.addEventListener('submit', e => {
    if (tab !== 'plan' || e.target.id !== 'plan-form') return;
    e.preventDefault();
    const v = document.getElementById('plan-what').value;
    if (!v) return;
    const [type, ...rest] = v.split('|');
    const name = type === 'note' ? document.getElementById('plan-note').value.trim() : rest.join('|');
    if (!name) { document.getElementById('plan-note').focus(); return; }
    addPlanItem(type, name, document.getElementById('plan-time').value);
    planFormOpen = false; render();
  });
})();

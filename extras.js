'use strict';
// Météo, heure à Dubaï et check-list de valise.
// Chargé avant app.js : ces fonctions utilisent `s`, `tab`, `save`, `render`, `safe` et `root` définis dans app.js.

/* ---------- Heure à Dubaï ---------- */
const DXB_TZ = 'Asia/Dubai';

function dubaiCard() {
  return `<div class="card dxb">
    <div class="dxb-head">
      <div>
        <div class="eyebrow2">🕰️ Maintenant à Dubaï</div>
        <div class="dxb-time" id="dxb-time">--:--</div>
        <div class="note" id="dxb-date"></div>
      </div>
      <div class="dxb-local">
        <small>Chez toi</small>
        <b id="local-time">--:--</b>
        <small id="dxb-diff"></small>
      </div>
    </div>
    <div class="wx" id="weather"></div>
  </div>`;
}

function dubaiClock() {
  const el = document.getElementById('dxb-time');
  if (!el) return;
  const now = new Date();
  const hm = tz => now.toLocaleTimeString('fr-FR', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
  el.textContent = hm(DXB_TZ);
  document.getElementById('dxb-date').textContent =
    now.toLocaleDateString('fr-FR', { timeZone: DXB_TZ, weekday: 'long', day: 'numeric', month: 'long' });
  document.getElementById('local-time').textContent = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  // Dubaï est à UTC+4 toute l'année (pas d'heure d'été).
  const diff = 4 + now.getTimezoneOffset() / 60;
  const h = Math.trunc(diff), m = Math.round(Math.abs(diff - h) * 60);
  const txt = diff === 0 ? 'Même heure'
    : `Dubaï ${diff > 0 ? '+' : '−'}${Math.abs(h)} h${m ? String(m).padStart(2, '0') : ''}`;
  document.getElementById('dxb-diff').textContent = txt;
}

/* ---------- Météo (Open-Meteo, gratuit, sans clé) ---------- */
const WX_KEY = 'travel-budget-dubai-weather';
const WX_URL = 'https://api.open-meteo.com/v1/forecast?latitude=25.2048&longitude=55.2708'
  + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day'
  + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max'
  + '&timezone=Asia%2FDubai&forecast_days=16';
const WX_MAX_AGE = 30 * 60 * 1000;
const WMO = {
  0: ['☀️', 'Ciel dégagé'], 1: ['🌤️', 'Plutôt dégagé'], 2: ['⛅', 'Partiellement nuageux'], 3: ['☁️', 'Couvert'],
  45: ['🌫️', 'Brouillard'], 48: ['🌫️', 'Brouillard'],
  51: ['🌦️', 'Bruine légère'], 53: ['🌦️', 'Bruine'], 55: ['🌦️', 'Bruine forte'],
  61: ['🌧️', 'Pluie faible'], 63: ['🌧️', 'Pluie'], 65: ['🌧️', 'Forte pluie'],
  80: ['🌦️', 'Averses'], 81: ['🌧️', 'Averses'], 82: ['⛈️', 'Fortes averses'],
  95: ['⛈️', 'Orage'], 96: ['⛈️', 'Orage et grêle'], 99: ['⛈️', 'Orage et grêle']
};
const wmo = (c, day = 1) => (c === 0 && !day) ? ['🌙', 'Nuit dégagée'] : (WMO[c] || ['🌡️', 'Variable']);

let wx = null, wxLoading = false, wxError = false;
try { wx = JSON.parse(localStorage.getItem(WX_KEY) || 'null'); } catch { wx = null; }

async function loadWeather(force = false) {
  if (wxLoading) return paintWeather();
  if (!force && wx && Date.now() - wx.at < WX_MAX_AGE) return paintWeather();
  wxLoading = true; wxError = false; paintWeather();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    const r = await fetch(WX_URL, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    if (!d.current || !d.daily) throw new Error('format');
    wx = { at: Date.now(), current: d.current, daily: d.daily };
    try { localStorage.setItem(WX_KEY, JSON.stringify(wx)); } catch {}
  } catch { wxError = true; }
  wxLoading = false;
  paintWeather();
}

function ago(ms) {
  const min = Math.round(ms / 60000);
  if (min < 1) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  return `le ${new Date(Date.now() - ms).toLocaleDateString('fr-FR')}`;
}

function paintWeather() {
  const el = document.getElementById('weather');
  if (!el) return;
  if (!wx) {
    el.innerHTML = wxLoading
      ? '<p class="note">Chargement de la météo…</p>'
      : `<p class="note">Météo indisponible (pas de connexion ?).</p><button class="btn secondary wx-refresh" data-wx-refresh>Réessayer</button>`;
    return;
  }
  const c = wx.current, d = wx.daily;
  const [icon, label] = wmo(c.weather_code, c.is_day);
  const arr = s.arrival || '', dep = s.departure || '';
  const days = d.time.map((t, i) => {
    const [ic] = wmo(d.weather_code[i]);
    const inTrip = arr && dep && t >= arr && t <= dep;
    const name = i === 0 ? 'Auj.' : new Date(t + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'short', timeZone: 'UTC' });
    const num = Number(t.slice(8, 10));
    const rain = d.precipitation_probability_max?.[i];
    return `<div class="wx-day${inTrip ? ' trip' : ''}" title="${safe(t)}">
      <small>${safe(name)} ${num}</small><span>${ic}</span>
      <b>${Math.round(d.temperature_2m_max[i])}°</b><small>${Math.round(d.temperature_2m_min[i])}°</small>
      ${rain >= 20 ? `<small class="wx-rain">💧${rain}%</small>` : ''}
    </div>`;
  }).join('');
  const tripVisible = arr && d.time.some(t => t >= arr && t <= dep);
  const uv = d.uv_index_max?.[0];
  el.innerHTML = `
    <div class="wx-now">
      <span class="wx-icon">${icon}</span>
      <div><div class="wx-temp">${Math.round(c.temperature_2m)}°C</div><div class="note">${label} · ressenti ${Math.round(c.apparent_temperature)}°</div></div>
    </div>
    <div class="wx-stats">
      <span>💧 ${Math.round(c.relative_humidity_2m)} %</span>
      <span>💨 ${Math.round(c.wind_speed_10m)} km/h</span>
      ${Number.isFinite(uv) ? `<span>🔆 UV ${Math.round(uv)}</span>` : ''}
    </div>
    <div class="wx-days" aria-label="Prévisions sur 16 jours">${days}</div>
    <p class="note">${tripVisible ? '<span class="accent">■</span> Jours de ton séjour. ' : ''}Prévisions au-delà de 7 jours peu fiables. ${wxLoading ? 'Mise à jour…' : `Mis à jour ${ago(Date.now() - wx.at)}${wxError ? ' · hors ligne' : ''}.`}
      <button class="linkbtn" data-wx-refresh>Actualiser</button></p>`;
}

function bindDubai() {}

/* ---------- Check-list de valise ---------- */
const CHECK_CATS = [
  ['docs', '🛂 Documents & argent'],
  ['clothes', '👕 Vêtements'],
  ['tech', '🔌 Électronique'],
  ['health', '🧴 Santé & toilette'],
  ['misc', '🎒 Divers']
];
const CHECK_DEFAULTS = [
  ['d01', 'docs', 'Passeport (valide 6 mois après le retour)'],
  ['d02', 'docs', 'Billets d’avion / carte d’embarquement'],
  ['d03', 'docs', 'Confirmation de l’hôtel'],
  ['d04', 'docs', 'Assurance voyage'],
  ['d05', 'docs', 'Carte bancaire (prévenir la banque)'],
  ['d06', 'docs', 'Un peu d’espèces (dirhams ou euros)'],
  ['d07', 'docs', 'Photos/copies des documents sur le téléphone'],
  ['d08', 'docs', 'Permis de conduire (+ international si location)'],
  ['c01', 'clothes', 'T-shirts'],
  ['c02', 'clothes', 'Pantalons / tenues longues'],
  ['c03', 'clothes', 'Tenue couvrante pour la mosquée (épaules et genoux)'],
  ['c04', 'clothes', 'Pull ou veste légère (soirées et clim)'],
  ['c05', 'clothes', 'Maillot de bain'],
  ['c06', 'clothes', 'Sous-vêtements et chaussettes'],
  ['c07', 'clothes', 'Pyjama'],
  ['c08', 'clothes', 'Chaussures de marche'],
  ['c09', 'clothes', 'Sandales / tongs'],
  ['c10', 'clothes', 'Lunettes de soleil'],
  ['c11', 'clothes', 'Casquette / chapeau'],
  ['t01', 'tech', 'Téléphone + chargeur'],
  ['t02', 'tech', 'Adaptateur prise type G (britannique)'],
  ['t03', 'tech', 'Batterie externe'],
  ['t04', 'tech', 'Écouteurs'],
  ['t05', 'tech', 'eSIM / forfait international activé'],
  ['h01', 'health', 'Crème solaire'],
  ['h02', 'health', 'Brosse à dents et dentifrice'],
  ['h03', 'health', 'Déodorant, gel douche, shampoing'],
  ['h04', 'health', 'Médicaments personnels + ordonnance'],
  ['h05', 'health', 'Paracétamol, pansements'],
  ['h06', 'health', 'Gel hydroalcoolique'],
  ['m01', 'misc', 'Sac à dos pour la journée'],
  ['m02', 'misc', 'Gourde'],
  ['m03', 'misc', 'Cadenas pour la valise'],
  ['m04', 'misc', 'Stylo (formulaires dans l’avion)']
];
let checkFilter = 'all';

/* ---------- Apps utiles à Dubaï ---------- */
// [id, nom, catégorie, description, indispensable, terme de recherche store]
const APPS = [
  ['careem', 'Careem', 'Transport', 'Taxis et VTC, mais aussi livraison de repas et courses. L’app à avoir.', true],
  ['uber', 'Uber', 'Transport', 'Fonctionne comme en France, pratique pour comparer les prix avec Careem.', false],
  ['shail', 'S’hail', 'Transport', 'App officielle de la RTA : itinéraires métro, tram et bus.', false, 'S\'hail RTA'],
  ['nol', 'nol Pay', 'Transport', 'Recharger sa carte nol (métro, bus) depuis le téléphone.', false],
  ['gmaps', 'Google Maps', 'Transport', 'Pour se repérer et trouver le bon métro. Télécharge la carte hors ligne.', true],
  ['talabat', 'Talabat', 'Bouffe', 'Le n°1 de la livraison à Dubaï, le plus grand choix de restos.', true],
  ['deliveroo', 'Deliveroo', 'Bouffe', 'Livraison de repas, plutôt restos haut de gamme.', false],
  ['keeta', 'Keeta', 'Bouffe', 'Arrivé en 2025, souvent des grosses promos et la livraison offerte.', false],
  ['noon', 'noon', 'Bouffe', 'Livraison de repas (noon Food) et de courses rapides.', false],
  ['botim', 'Botim', 'Communication', 'Pour appeler : les appels WhatsApp et FaceTime ne passent pas aux Émirats.', true],
  ['whatsapp', 'WhatsApp', 'Communication', 'Les messages et vocaux marchent, mais pas les appels.', false],
  ['police', 'Dubai Police', 'Sécurité', 'Contact direct avec la police touristique et bouton SOS.', true],
  ['visitdubai', 'Visit Dubai', 'Sorties', 'Guide officiel : sorties, restos et événements.', false],
  ['calendar', 'Dubai Calendar', 'Sorties', 'Tous les événements du moment (feux du Nouvel An, concerts…).', false],
  ['translate', 'Google Traduction', 'Pratique', 'Traduire l’arabe, même avec l’appareil photo.', false],
  ['revolut', 'Revolut ou Wise', 'Pratique', 'Payer en dirhams avec moins de frais de change.', false, 'Revolut']
];
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const storeLink = term => isIOS
  ? `itms-apps://search.itunes.apple.com/WebObjects/MZSearch.woa/wa/search?media=software&term=${encodeURIComponent(term)}`
  : `https://play.google.com/store/search?q=${encodeURIComponent(term)}&c=apps`;

function appsSection() {
  const inst = s.checklist.apps;
  const done = APPS.filter(([id]) => inst[id]).length;
  const list = APPS.filter(([id]) => checkFilter === 'all' || !inst[id]);
  const cats = [...new Set(list.map(a => a[2]))];
  return `<div class="card"><h3 class="ck-title">📱 Apps à installer<small>${done}/${APPS.length}</small></h3>
    <p class="note" style="margin-top:-4px">Coche une app une fois installée. ★ = indispensable.</p>
    ${list.length ? cats.map(cat => `<p class="eyebrow2 app-cat">${cat}</p>${list.filter(a => a[2] === cat).map(([id, name, , desc, must, term]) => `
      <div class="checkrow ck app${inst[id] ? ' done' : ''}">
        <input id="app-${id}" type="checkbox" data-app="${id}" ${inst[id] ? 'checked' : ''}>
        <label for="app-${id}"><span class="app-name">${safe(name)}${must ? ' <span class="must">★</span>' : ''}</span><small>${safe(desc)}</small></label>
        <a class="btn secondary app-get" href="${storeLink(term || name)}"${isIOS ? '' : ' target="_blank" rel="noopener"'}>Obtenir</a>
      </div>`).join('')}`).join('') : '<p class="empty">Toutes les apps sont installées ✨</p>'}
  </div>`;
}

function normChecklist(c) {
  c = c && typeof c === 'object' ? c : {};
  return {
    checked: c.checked && typeof c.checked === 'object' ? c.checked : {},
    custom: Array.isArray(c.custom) ? c.custom.filter(x => x && x.id && x.label) : [],
    hidden: Array.isArray(c.hidden) ? c.hidden : [],
    apps: c.apps && typeof c.apps === 'object' ? c.apps : {}
  };
}

function checkItems() {
  const cl = s.checklist;
  return [
    ...CHECK_DEFAULTS.filter(([id]) => !cl.hidden.includes(id)).map(([id, cat, label]) => ({ id, cat, label })),
    ...cl.custom.map(x => ({ id: x.id, cat: CHECK_CATS.some(([k]) => k === x.cat) ? x.cat : 'misc', label: x.label }))
  ];
}

function checklist() {
  const cl = s.checklist, items = checkItems();
  const done = items.filter(x => cl.checked[x.id]).length, totalN = items.length;
  const pct = totalN ? Math.round(100 * done / totalN) : 0;
  const groups = CHECK_CATS.map(([cat, title]) => {
    const list = items.filter(x => x.cat === cat && (checkFilter === 'all' || !cl.checked[x.id]));
    if (!list.length) return '';
    const n = items.filter(x => x.cat === cat), nd = n.filter(x => cl.checked[x.id]).length;
    return `<div class="card"><h3 class="ck-title">${title}<small>${nd}/${n.length}</small></h3>${list.map(x => `
      <div class="checkrow ck${cl.checked[x.id] ? ' done' : ''}">
        <input id="ck-${safe(x.id)}" type="checkbox" data-ck="${safe(x.id)}" ${cl.checked[x.id] ? 'checked' : ''}>
        <label for="ck-${safe(x.id)}">${safe(x.label)}</label>
        <button class="xbtn" data-ckdel="${safe(x.id)}" aria-label="Retirer ${safe(x.label)}">×</button>
      </div>`).join('')}</div>`;
  }).join('');
  return `<h2 class="title">🧳 Valise & apps</h2>
    <p class="sectionlead">Installe les apps avant de partir et coche ce qui est dans la valise.</p>
    <div class="card hero">
      <div class="eyebrow2">Préparation</div>
      <div class="big">${done} / ${totalN}</div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <p class="note">${totalN && done === totalN ? 'Valise bouclée ! Bon voyage 🇦🇪' : `${totalN - done} élément(s) restant(s)`}</p>
    </div>
    <div class="pillbar">
      <button class="pill ${checkFilter === 'all' ? 'active' : ''}" data-ckfilter="all">Tout</button>
      <button class="pill ${checkFilter === 'todo' ? 'active' : ''}" data-ckfilter="todo">À prendre</button>
    </div>
    ${appsSection()}
    ${groups || '<div class="card"><p class="empty">Tout est prêt ✨</p></div>'}
    <div class="card"><h3>Ajouter un élément</h3>
      <form id="ck-form">
        <div class="field"><label for="ck-label">Élément</label><input id="ck-label" maxlength="80" placeholder="Ex. Chargeur de montre" required></div>
        <div class="field"><label for="ck-cat">Catégorie</label><select id="ck-cat">${CHECK_CATS.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>
        <button class="btn" type="submit" style="width:100%">+ Ajouter à la liste</button>
      </form>
    </div>
    <p class="note">Aux Émirats, certains médicaments (ex. à base de codéine) sont interdits ou soumis à autorisation : garde tes ordonnances avec toi.</p>
    <div class="ck-actions">
      <button class="btn secondary" data-ckreset>Tout décocher</button>
      ${cl.hidden.length ? '<button class="btn secondary" data-ckrestore>Remettre la liste par défaut</button>' : ''}
    </div>`;
}

function bindChecklist() {
  document.getElementById('ck-form').addEventListener('submit', e => {
    e.preventDefault();
    const label = document.getElementById('ck-label').value.trim().slice(0, 80);
    if (!label) return;
    s.checklist.custom.push({ id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), cat: document.getElementById('ck-cat').value, label });
    save(); render();
  });
}

// Écouteurs délégués, posés une seule fois sur le conteneur (qui n'est jamais remplacé).
(() => {
  const box = document.getElementById('content');
  box.addEventListener('change', e => {
    if (tab !== 'checklist') return;
    const app = e.target.dataset?.app;
    if (app) { if (e.target.checked) s.checklist.apps[app] = true; else delete s.checklist.apps[app]; save(); render(); return; }
    const id = e.target.dataset?.ck;
    if (!id) return;
    if (e.target.checked) s.checklist.checked[id] = true; else delete s.checklist.checked[id];
    save(); render();
  });
  box.addEventListener('click', e => {
    if (e.target.closest('[data-wx-refresh]')) { loadWeather(true); return; }
    if (tab !== 'checklist') return;
    const cl = s.checklist;
    const f = e.target.closest('[data-ckfilter]');
    if (f) { checkFilter = f.dataset.ckfilter; render(); return; }
    const del = e.target.closest('[data-ckdel]');
    if (del) {
      const id = del.dataset.ckdel;
      if (CHECK_DEFAULTS.some(([d]) => d === id)) { if (!cl.hidden.includes(id)) cl.hidden.push(id); }
      else cl.custom = cl.custom.filter(x => x.id !== id);
      delete cl.checked[id];
      save(); render(); return;
    }
    if (e.target.closest('[data-ckreset]')) { if (confirm('Décocher tous les éléments ?')) { cl.checked = {}; save(); render(); } return; }
    if (e.target.closest('[data-ckrestore]')) { cl.hidden = []; save(); render(); }
  });
})();

/* ---------- Convertisseur dirham ↔ euro ---------- */
// Le dirham est arrimé au dollar (1 USD = 3,6725 AED) : on récupère EUR→USD (BCE) et on multiplie.
const AED_PER_USD = 3.6725;
const FX_KEY = 'travel-budget-dubai-fx';
const FX_DEFAULT = 4.3; // valeur de secours si aucun taux n'a jamais pu être chargé
const FX_MAX_AGE = 6 * 60 * 60 * 1000;
let fx = null, fxLoading = false;
try { fx = JSON.parse(localStorage.getItem(FX_KEY) || 'null'); } catch { fx = null; }
let fxLast = { from: 'aed', value: 100 };

const fxManual = () => { const v = Number(s.fxManual); return Number.isFinite(v) && v > 0 ? v : null; };
const fxRate = () => fxManual() || fx?.rate || FX_DEFAULT; // AED pour 1 €
const fmt = (n, d = 2) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: d }).format(n);

async function fetchJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try { const r = await fetch(url, { signal: ctrl.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); }
  finally { clearTimeout(timer); }
}

async function loadRate(force = false) {
  if (fxLoading || (!force && fx && Date.now() - fx.at < FX_MAX_AGE)) return paintRate();
  fxLoading = true; paintRate();
  let rate = null;
  try {
    const d = await fetchJson('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD');
    if (d?.rates?.USD > 0) rate = d.rates.USD * AED_PER_USD;
  } catch {}
  if (!rate) {
    try {
      const d = await fetchJson('https://open.er-api.com/v6/latest/EUR');
      if (d?.rates?.AED > 0) rate = d.rates.AED;
    } catch {}
  }
  if (rate && rate > 2 && rate < 8) {
    fx = { rate, at: Date.now() };
    try { localStorage.setItem(FX_KEY, JSON.stringify(fx)); } catch {}
  }
  fxLoading = false;
  paintRate();
}

function converterCard() {
  return `<div class="card fx">
    <div class="eyebrow2">💱 Convertisseur</div>
    <div class="fx-grid">
      <div class="field"><label for="fx-aed">Dirhams (AED)</label><input id="fx-aed" type="number" min="0" step="any" inputmode="decimal" placeholder="0"></div>
      <div class="fx-eq">=</div>
      <div class="field"><label for="fx-eur">Euros (€)</label><input id="fx-eur" type="number" min="0" step="any" inputmode="decimal" placeholder="0"></div>
    </div>
    <div class="fx-quick" id="fx-quick"></div>
    <p class="note" id="fx-info"></p>
    <details class="fx-more"><summary>Utiliser mon propre taux</summary>
      <div class="field" style="margin-top:10px"><label for="fx-manual">Dirhams pour 1 € (ex. taux du bureau de change)</label>
      <input id="fx-manual" type="number" min="0" step="0.0001" inputmode="decimal" placeholder="${fmt(fx?.rate || FX_DEFAULT, 4)}" value="${fxManual() ?? ''}"></div>
      <p class="note">Laisse vide pour utiliser le taux officiel du jour.</p>
    </details>
    <p class="note">💡 Si le terminal de paiement propose de payer en euros, choisis toujours les dirhams : la conversion du commerçant est presque toujours plus chère.</p>
  </div>`;
}

function fxConvert() {
  const a = document.getElementById('fx-aed'), e = document.getElementById('fx-eur');
  if (!a || !e) return;
  const r = fxRate(), v = Number(fxLast.value);
  const ok = fxLast.value !== '' && Number.isFinite(v) && v >= 0;
  if (fxLast.from === 'aed') { if (document.activeElement !== a) a.value = fxLast.value; e.value = ok ? (v / r).toFixed(2) : ''; }
  else { if (document.activeElement !== e) e.value = fxLast.value; a.value = ok ? (v * r).toFixed(2) : ''; }
}

function paintRate() {
  const info = document.getElementById('fx-info');
  if (!info) return;
  const r = fxRate();
  const src = fxManual() ? 'ton taux personnel'
    : fx ? `taux officiel, mis à jour ${ago(Date.now() - fx.at)}` : (fxLoading ? 'chargement du taux…' : 'taux approximatif (hors ligne)');
  info.innerHTML = `1 € = <b>${fmt(r, 4)} AED</b> · 1 AED = <b>${fmt(1 / r, 4)} €</b><br>${src}${fxManual() ? '' : ' · <button class="linkbtn" data-fx-refresh>Actualiser</button>'}`;
  document.getElementById('fx-quick').innerHTML = [5, 10, 20, 50, 100, 200, 500]
    .map(n => `<button class="fx-chip" data-fx-aed="${n}"><b>${n} AED</b><small>${fmt(n / r)} €</small></button>`).join('');
  fxConvert();
}

(() => {
  const box = document.getElementById('content');
  box.addEventListener('input', e => {
    if (e.target.id === 'fx-aed' || e.target.id === 'fx-eur') {
      fxLast = { from: e.target.id === 'fx-aed' ? 'aed' : 'eur', value: e.target.value };
      fxConvert();
    }
  });
  box.addEventListener('change', e => {
    if (e.target.id !== 'fx-manual') return;
    const v = Number(e.target.value);
    s.fxManual = e.target.value !== '' && Number.isFinite(v) && v > 0 && v < 100 ? v : null;
    if (s.fxManual === null) e.target.value = '';
    save(); paintRate();
  });
  box.addEventListener('click', e => {
    if (e.target.closest('[data-fx-refresh]')) { loadRate(true); return; }
    const chip = e.target.closest('[data-fx-aed]');
    if (chip) { fxLast = { from: 'aed', value: chip.dataset.fxAed }; fxConvert(); }
  });
})();

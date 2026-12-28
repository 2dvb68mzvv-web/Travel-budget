'use strict';
// Groupe : planning partagé, présences, votes et comptes, synchronisés entre les téléphones.
// Chaque téléphone garde tout en local et n'envoie que ses propres modifications.
// Pour un même élément, la modification la plus récente l'emporte.

const GROUP_API = 'https://dubaiii-groupe.netlify.app/api/groupe';
const GROUP_KEY = 'travel-budget-dubai-groupe';
const APP_URL = 'https://2dvb68mzvv-web.github.io/Travel-budget/';
const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

let g = { code: '', device: '', me: '', mine: {}, remote: {}, dirty: false, at: 0 };
try { const x = JSON.parse(localStorage.getItem(GROUP_KEY) || 'null'); if (x && typeof x === 'object') g = { ...g, ...x }; } catch {}
if (!/^[a-z0-9]{8,32}$/.test(g.device)) g.device = rid(12);
const saveGroup = () => { try { localStorage.setItem(GROUP_KEY, JSON.stringify(g)); } catch {} };
// Accepte le code seul, le lien, ou tout le message WhatsApp collé d'un coup.
const normCode = c => { const x = String(c || '').toUpperCase(), m = x.match(/GROUPE=([A-Z0-9-]{12,14})/) || x.match(/\b([A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4})\b/); return (m ? m[1] : x).replace(/[^A-Z0-9]/g, ''); };
const showCode = c => c.replace(/(.{4})(?=.)/g, '$1-');
const joined = () => !!(g.code && g.me);

/* ---------- Données ---------- */
const str = (x, n) => typeof x === 'string' ? x.slice(0, n) : '';
const DAY_RE = /^\d{4}-\d\d-\d\d$/, HM_RE = /^\d\d:\d\d$/;
// Vérifie chaque élément reçu : tout ce qui n'a pas la forme attendue est ignoré.
const CLEAN = {
  member: d => str(d.name, 30) ? { name: str(d.name, 30), c: Number.isInteger(d.c) && d.c >= 0 ? d.c % 8 : 0 } : null,
  plan: d => DAY_RE.test(d.day) && ['act', 'food', 'note'].includes(d.type) && str(d.name, 80) ? { day: d.day, time: HM_RE.test(d.time) ? d.time : '', type: d.type, name: str(d.name, 80), ...(cleanLoc(d.loc) ? { loc: cleanLoc(d.loc) } : {}) } : null,
  rsvp: d => ({ v: d.v === 1 ? 1 : 0 }),
  idea: d => ['act', 'food', 'note'].includes(d.type) && str(d.name, 80) ? { type: d.type, name: str(d.name, 80) } : null,
  vote: d => ({ v: d.v === 1 ? 1 : d.v === -1 ? -1 : 0 }),
  expense: d => {
    const amount = Number(d.amount), rate = Number(d.rate), who = Array.isArray(d.for) ? [...new Set(d.for.filter(x => typeof x === 'string' && x.length < 40))].slice(0, 60) : [];
    if (!(amount > 0 && amount <= 1e6) || !(rate > 1 && rate < 10) || !who.length || !str(d.payer, 40) || !DAY_RE.test(d.day)) return null;
    return { label: str(d.label, 80), amount, cur: d.cur === 'EUR' ? 'EUR' : 'AED', rate, payer: str(d.payer, 40), for: who, day: d.day, settle: d.settle === true };
  },
  conf: d => d
};
let mergedCache = null;
function merged() {
  if (mergedCache) return mergedCache;
  const out = new Map(), limit = Date.now() + 864e5;
  for (const src of [...Object.values(g.remote).map(r => r.records), g.mine]) for (const [id, r] of Object.entries(src || {})) {
    if (!/^[a-z]:[\w:-]{1,90}$/.test(id) || !r || !Object.hasOwn(CLEAN, r.k) || !Number.isFinite(r.ts) || r.ts > limit) continue;
    const old = out.get(id);
    if (!old || r.ts > old.ts) out.set(id, r);
  }
  const by = {};
  for (const k of Object.keys(CLEAN)) by[k] = [];
  for (const [id, r] of out) { if (r.del) continue; const d = CLEAN[r.k](r.d && typeof r.d === 'object' ? r.d : {}); if (d) by[r.k].push({ id, ts: r.ts, by: str(r.by, 40), ...d }); }
  return mergedCache = { raw: out, ...by };
}
function put(id, k, d, del = false) {
  const old = merged().raw.get(id);
  g.mine[id] = { k, ts: Math.max(Date.now(), (old?.ts || 0) + 1), by: g.me, ...(del ? { del: true } : { d }) };
  g.dirty = true; mergedCache = null; saveGroup(); syncSoon();
}
const drop = (id, k) => put(id, k, null, true);

const members = () => merged().member.slice().sort((a, b) => a.name.localeCompare(b.name, 'fr'));
const memberName = id => id === g.me ? 'Toi' : merged().member.find(m => m.id === id)?.name || 'Ancien membre';
const initials = name => { const w = name.trim().split(/[\s-]+/); return (w.length > 1 ? [...w[0]][0] + [...w[1]][0] : [...w[0]].slice(0, 2).join('')).toUpperCase(); };
const COLORS = ['#6ce3c2', '#ffca8c', '#8fc7ff', '#e7b3ff', '#ffdd86', '#ff9fae', '#b9e88a', '#a9b4ff'];
const avatar = id => { const m = merged().member.find(x => x.id === id); return m ? `<i class="av" style="background:${COLORS[m.c]}" title="${safe(m.name)}">${safe(initials(m.name))}</i>` : ''; };

/* ---------- Synchronisation ---------- */
let syncing = null, syncTimer = 0, syncState = '', pendingRender = false, lastSync = 0, firstPull = true;
const syncSoon = () => { clearTimeout(syncTimer); syncTimer = setTimeout(sync, 500); };
async function call(body) {
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(GROUP_API, { method: 'POST', body: JSON.stringify(body), signal: ctrl.signal });
    const d = await r.json().catch(() => ({}));
    return { status: r.status, d };
  } finally { clearTimeout(t); }
}
function sync() {
  if (!g.code) return Promise.resolve(false);
  if (syncing) return syncing.then(ok => g.dirty && ok ? sync() : ok);
  return syncing = (async () => {
    const push = g.dirty && g.me ? g.mine : undefined, stamp = push ? JSON.stringify(push) : '';
    lastSync = Date.now();
    try {
      const { status, d } = await call({ code: g.code, device: g.device, known: Object.fromEntries(Object.entries(g.remote).map(([k, v]) => [k, v.etag])), ...(push ? { push } : {}) });
      if (status !== 200) { syncState = status === 401 ? 'code' : 'error'; return false; }
      if (push && JSON.stringify(g.mine) === stamp) g.dirty = false;
      syncState = 'ok'; g.at = Date.now();
      const before = merged(), ids = Object.keys(d.changed || {});
      for (const id of ids) if (d.changed[id]?.records && typeof d.changed[id].records === 'object') g.remote[id] = { etag: String(d.changed[id].etag), records: d.changed[id].records };
      if (ids.length) { mergedCache = null; applyConf(); announce(before); if (g.me && !merged().member.some(m => m.id === g.me)) { g.me = ''; toast('Ton prénom a été retiré du groupe. Tu peux y revenir depuis l’onglet Groupe.'); } }
      firstPull = false; saveGroup();
      if (ids.length) softRender();
      return true;
    } catch { syncState = navigator.onLine === false ? 'offline' : 'error'; return false; }
    finally { syncing = null; paintSync(); }
  })();
}
// Message discret quand quelqu'un ajoute une étape ou une dépense.
function announce(before) {
  if (firstPull || !joined()) return;
  const news = [...merged().plan, ...merged().expense].filter(x => x.by !== g.me && !before.raw.has(x.id)).sort((a, b) => b.ts - a.ts);
  if (!news.length) return;
  const x = news[0], who = memberName(x.by);
  toast(news.length > 1 ? `${news.length} nouveautés dans le groupe.` : x.amount ? `${who} a ajouté une dépense : ${x.label || 'sans nom'}.` : `${who} a ajouté ${x.name} (${dayLabel(x.day, { weekday: 'short', day: 'numeric' })}).`);
}
const busyTyping = () => root.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) || planFormOpen || !!planEdit || !!spendForm || !!realForm;
function softRender() {
  if (!['home', 'plan', 'spend', 'real', 'ideas', 'group', 'hotel', 'nye'].includes(tab)) return;
  if (busyTyping()) { pendingRender = true; return; }
  pendingRender = false; render();
}
const syncText = () => syncState === 'code' ? 'Le code du groupe ne marche plus.' : g.dirty ? (navigator.onLine === false ? 'Hors connexion : tes ajouts partiront au retour du réseau.' : 'Envoi en cours…') : syncState === 'error' ? 'Le service ne répond pas. Nouvel essai automatique.' : g.at ? `À jour à ${dxbHM(new Date(g.at))}.` : '';
function paintSync() { const el = document.getElementById('sync-state'); if (el) el.textContent = syncText(); }
setInterval(() => {
  if (!joined() || document.visibilityState !== 'visible') return;
  if (pendingRender && !busyTyping()) softRender();
  const wait = g.dirty ? 15000 : ['home', 'plan', 'spend', 'ideas', 'group'].includes(tab) ? 30000 : 90000;
  if (Date.now() - lastSync > wait) sync();
}, 3000);
window.addEventListener('online', () => { if (joined()) sync(); });
window.addEventListener('offline', paintSync);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && joined() && Date.now() - lastSync > 5000) sync(); });

/* ---------- Hôtel et point de rendez-vous communs ---------- */
const confOf = id => { const r = merged().raw.get(id); return r && !r.del && r.d && typeof r.d === 'object' ? r : null; };
function applyConf() {
  const h = confOf('c:hotel');
  if (h && h.ts > (s.hotelTs || 0) && Number.isFinite(Number(h.d.lat)) && Number.isFinite(Number(h.d.lng)) && str(h.d.name, 120)) { saveHotel(h.d); s.hotelTs = h.ts; save(); }
  const n = confOf('c:nye');
  if (n && typeof n.d.meet === 'string') { s.nyeMeet = n.d.meet.slice(0, 120); save(); }
}
function onHotelSaved() { if (!joined() || !s.hotelLoc) return; put('c:hotel', 'conf', { ...s.hotelLoc }); s.hotelTs = g.mine['c:hotel'].ts; save(); }
function onNyeMeet(meet) { if (joined()) put('c:nye', 'conf', { meet }); }

/* ---------- Planning partagé ---------- */
const sharedPlan = t => joined() ? merged().plan.filter(p => !t || p.day === t).map(p => ({ ...p, shared: true })) : [];
const goers = id => merged().rsvp.filter(r => r.v === 1 && r.id.startsWith(`r:${id.slice(2)}:`)).map(r => 'm:' + r.id.split(':')[2]).filter(m => merged().member.some(x => x.id === m));
const rsvpId = id => `r:${id.slice(2)}:${g.me.slice(2)}`;
const myRsvp = id => merged().rsvp.find(r => r.id === rsvpId(id))?.v;
const lonelyPlan = () => Object.entries(s.plan).flatMap(([day, l]) => l.map(it => ({ ...it, day })));
function sharePersonal(list) {
  for (const it of list) {
    if (!merged().plan.some(p => p.day === it.day && p.type === it.type && p.name === it.name)) { const id = 'p:' + rid(10); put(id, 'plan', { day: it.day, time: it.time || '', type: it.type, name: it.name, ...(cleanLoc(it.loc) ? { loc: cleanLoc(it.loc) } : {}) }); put(rsvpId(id), 'rsvp', { v: 1 }); }
    s.plan[it.day] = (s.plan[it.day] || []).filter(x => x.id !== it.id);
    if (!s.plan[it.day].length) delete s.plan[it.day];
  }
  save();
}

/* ---------- Comptes (en centimes d'euro) ---------- */
const cents = e => Math.round(e.cur === 'EUR' ? e.amount * 100 : e.amount / e.rate * 100);
function shares(e) { // répartit au centime près, toujours pareil sur tous les téléphones
  const c = cents(e), ids = [...e.for].sort(), base = Math.floor(c / ids.length), rest = c - base * ids.length;
  return ids.map((id, i) => [id, base + (i < rest ? 1 : 0)]);
}
function balances(list) {
  const b = {};
  for (const e of list) { b[e.payer] = (b[e.payer] || 0) + cents(e); for (const [id, c] of shares(e)) b[id] = (b[id] || 0) - c; }
  return b;
}
function transfers(b) { // qui rembourse qui, avec peu de virements
  const plus = [], minus = [], out = [];
  for (const [id, c] of Object.entries(b)) if (c > 0) plus.push({ id, c }); else if (c < 0) minus.push({ id, c: -c });
  const ord = (x, y) => y.c - x.c || (x.id < y.id ? -1 : 1);
  while (plus.length && minus.length) {
    plus.sort(ord); minus.sort(ord);
    const c = Math.min(plus[0].c, minus[0].c);
    out.push({ from: minus[0].id, to: plus[0].id, c });
    plus[0].c -= c; minus[0].c -= c;
    if (!plus[0].c) plus.shift(); if (!minus[0].c) minus.shift();
  }
  return out;
}
const eur = c => euro(c / 100);
const aed = (c, rate = fxRate()) => `${fmt(c / 100 * rate, 0)}\u00a0AED`;
const soloSpend = () => (Array.isArray(s.solo) ? s.solo : []).map(e => ({ ...CLEAN.expense({ ...e, payer: 'x', for: ['x'] }), id: e.id, solo: true, ts: e.ts || 0 })).filter(e => e.amount);
const myShare = () => merged().expense.filter(e => !e.settle).reduce((v, e) => v + (shares(e).find(([id]) => id === g.me)?.[1] || 0), 0) + soloSpend().reduce((v, e) => v + cents(e), 0);

let spendForm = null; // { id?, solo? } quand le formulaire est ouvert
function spendTab() {
  if (!joined()) return joinTab();
  const list = merged().expense, b = balances(list), mine = b[g.me] || 0, tr = transfers(b);
  const all = [...list, ...soloSpend()].sort((x, y) => y.day.localeCompare(x.day) || y.ts - x.ts);
  let day = '';
  return `<div class="card hero"><div class="eyebrow2">Mes comptes</div>
      <h2 class="today-title">${mine > 0 ? `On te doit ${eur(mine)}` : mine < 0 ? `Tu dois ${eur(-mine)}` : 'Tu es à jour'}</h2>
      <p class="note">Tes dépenses sur place : <b>${eur(myShare())}</b>, soit environ ${aed(myShare())}.</p></div>
    ${spendForm ? expenseForm() : `<button class="btn wide" data-exp-new>+ Ajouter une dépense</button>`}
    ${tr.length ? `<h2 class="title">Qui rembourse qui</h2><div class="card calls">${tr.map((t, i) => `<div class="call-row"><span><b>${safe(memberName(t.from))} → ${safe(memberName(t.to))}</b><small>${eur(t.c)} · ${aed(t.c)}</small></span><button class="btn secondary small" data-settle="${i}">Remboursé</button></div>`).join('')}</div>` : ''}
    <h2 class="title">Dépenses</h2><div class="card calls">${all.length ? all.map(e => {
      const head = e.day !== day ? `<p class="eyebrow2 exp-day">${safe(dayLabel(day = e.day, { weekday: 'long', day: 'numeric', month: 'long' }))}</p>` : '';
      const part = e.solo ? null : shares(e).find(([id]) => id === g.me)?.[1];
      return `${head}<button class="call-row" data-exp="${safe(e.id)}"><span><b>${e.settle ? '🤝 Remboursement' : safe(e.label || 'Dépense')}</b><small>${e.solo ? '🔒 Visible par toi seul' : e.settle ? `${safe(memberName(e.payer))} → ${safe(memberName(e.for[0]))}` : `Payé par ${e.payer === g.me ? 'toi' : safe(memberName(e.payer))} pour ${e.for.length === members().length ? 'tout le monde' : `${e.for.length} pers.`}${part ? ` · ta part ${eur(part)}` : ''}`}</small></span><em>${fmt(e.amount)} ${e.cur === 'EUR' ? '€' : 'AED'}<small>${e.cur === 'EUR' ? '' : eur(cents(e))}</small></em></button>`;
    }).join('') : '<p class="empty">Aucune dépense pour l’instant.</p>'}</div>
    <p class="note" id="sync-state">${syncText()}</p>`;
}
function expenseForm() {
  const f = spendForm, ms = members(), e = f.id ? [...merged().expense, ...soloSpend()].find(x => x.id === f.id) : null;
  const forIds = e ? (e.solo ? [g.me] : e.for) : ms.map(m => m.id), cur = e?.cur || f.cur || 'AED';
  if (e?.settle) return `<div class="card"><h3>Remboursement</h3><p>${safe(memberName(e.payer))} → ${safe(memberName(e.for[0]))} : ${eur(cents(e))}</p><div class="row"><button type="button" class="btn secondary" data-exp-cancel>Fermer</button><button type="button" class="btn danger" data-exp-del="${safe(e.id)}">Supprimer</button></div></div>`;
  return `<form class="card" id="exp-form"><h3>${e ? 'Modifier la dépense' : 'Nouvelle dépense'}</h3>
    <div class="exp-amount"><div class="field"><label for="exp-amount">Montant</label><input id="exp-amount" type="text" inputmode="decimal" autocomplete="off" placeholder="0" value="${e ? String(e.amount).replace('.', ',') : ''}"></div>
      <div class="field"><label for="exp-cur">Devise</label><select id="exp-cur"><option value="AED" ${cur === 'AED' ? 'selected' : ''}>AED</option><option value="EUR" ${cur === 'EUR' ? 'selected' : ''}>€</option></select></div></div>
    <div class="field"><label for="exp-label">Quoi ?</label><input id="exp-label" maxlength="80" placeholder="Ex. Taxi pour le Dubai Mall" value="${safe(e?.label || '')}"></div>
    <div class="fieldgrid"><div class="field"><label for="exp-payer">Payé par</label><select id="exp-payer">${ms.map(m => `<option value="${safe(m.id)}" ${m.id === (e && !e.solo ? e.payer : g.me) ? 'selected' : ''}>${m.id === g.me ? 'Toi' : safe(m.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="exp-day">Date</label><input id="exp-day" type="date" value="${safe(e?.day || dxbDay())}"></div></div>
    <fieldset class="who"><legend>Pour qui ?</legend><div class="map-places">${ms.map(m => `<label class="map-chip"><input type="checkbox" name="exp-for" value="${safe(m.id)}" ${forIds.includes(m.id) ? 'checked' : ''}> ${m.id === g.me ? 'Toi' : safe(m.name)}</label>`).join('')}</div></fieldset>
    <p class="note" id="exp-info"></p>
    <div class="row"><button type="button" class="btn secondary" data-exp-cancel>Annuler</button><button class="btn" type="submit">${e ? 'Enregistrer' : 'Ajouter'}</button></div>
    ${e ? `<button type="button" class="linkbtn del" data-exp-del="${safe(e.id)}">Supprimer cette dépense</button>` : ''}</form>`;
}
const parseAmount = v => { const n = Number(String(v).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')); return Number.isFinite(n) && n > 0 && n <= 1e6 ? Math.round(n * 100) / 100 : 0; };
function readExpense() {
  const old = spendForm?.id ? [...merged().expense, ...soloSpend()].find(x => x.id === spendForm.id) : null;
  const cur = document.getElementById('exp-cur').value;
  return { label: document.getElementById('exp-label').value.trim().slice(0, 80), amount: parseAmount(document.getElementById('exp-amount').value), cur, rate: old?.rate || Math.round(fxRate() * 1e4) / 1e4, payer: document.getElementById('exp-payer').value, for: [...document.querySelectorAll('[name="exp-for"]:checked')].map(x => x.value), day: document.getElementById('exp-day').value || dxbDay() };
}
function paintExpense() {
  const el = document.getElementById('exp-info'); if (!el) return;
  const e = readExpense(); if (!e.amount || !e.for.length) { el.textContent = e.for.length ? '' : 'Choisis au moins une personne.'; return; }
  const c = cents(e), solo = e.for.length === 1 && e.for[0] === g.me && e.payer === g.me;
  el.textContent = `${e.cur === 'EUR' ? aed(c, e.rate) : eur(c)}${solo ? '. Dépense perso : elle reste sur ton téléphone.' : e.for.length > 1 ? `, soit ${eur(Math.ceil(c / e.for.length))} par personne.` : '.'}`;
}

/* ---------- Votes ---------- */
function ideasTab() {
  if (!joined()) return joinTab();
  const votes = merged().vote, of = id => votes.filter(v => v.id.startsWith(`v:${id.slice(2)}:`));
  const list = merged().idea.map(i => { const v = of(i.id), up = v.filter(x => x.v === 1), down = v.filter(x => x.v === -1); return { ...i, up, down, mine: v.find(x => x.id.endsWith(':' + g.me.slice(2)))?.v || 0 }; }).sort((a, b) => (b.up.length - b.down.length) - (a.up.length - a.down.length) || a.ts - b.ts);
  const names = l => l.map(v => memberName('m:' + v.id.split(':')[2])).filter(n => n !== 'Ancien membre').map(safe).join(', ');
  return `<h2 class="title">🗳️ On fait quoi ?</h2>
    <form class="card" id="idea-form"><div class="field"><label for="plan-what">Proposer une sortie</label><select id="plan-what" required>${planOptions()}</select></div><div class="field" id="plan-note-field" hidden><label for="plan-note">Description</label><input id="plan-note" maxlength="80" placeholder="Ex. Coucher de soleil à la plage"></div><button class="btn wide" type="submit">Proposer au groupe</button></form>
    ${list.length ? list.map(i => `<div class="card idea"><div class="row"><b>${itemEmoji(i)} ${safe(i.name)}</b><button class="xbtn" data-idea-del="${safe(i.id)}" aria-label="Retirer ${safe(i.name)}">×</button></div>
        <div class="votes"><button class="pill ${i.mine === 1 ? 'active' : ''}" data-vote="1" data-idea="${safe(i.id)}" aria-pressed="${i.mine === 1}">👍 ${i.up.length}</button><button class="pill ${i.mine === -1 ? 'active' : ''}" data-vote="-1" data-idea="${safe(i.id)}" aria-pressed="${i.mine === -1}">👎 ${i.down.length}</button></div>
        ${i.up.length ? `<p class="note">Pour : ${names(i.up)}</p>` : ''}${i.down.length ? `<p class="note">Contre : ${names(i.down)}</p>` : ''}
        <label class="to-plan">Mettre au planning <select data-idea-day="${safe(i.id)}"><option value="">Choisir le jour…</option>${tripDays().filter(t => t >= dxbDay()).map(t => `<option value="${t}">${safe(dayLabel(t, { weekday: 'long', day: 'numeric', month: 'short' }))}</option>`).join('')}</select></label></div>`).join('') : '<div class="card"><p class="empty">Aucune proposition. Lance la première.</p></div>'}
    <p class="note" id="sync-state">${syncText()}</p>`;
}

/* ---------- Rejoindre et membres ---------- */
let joinErr = '', joinBusy = false;
const inviteLink = () => `${APP_URL}#groupe=${showCode(g.code)}`;
const isInstalled = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function joinTab() {
  if (g.code && syncState !== 'code') {
    const ms = members();
    return `<h2 class="title">👋 Tu es qui ?</h2>
      ${isIOS && !isInstalled() ? `<div class="card alert"><b>Dubaiii est sur ton écran d’accueil ?</b><p>Ouvre-la plutôt de là : onglet Groupe, puis colle ce code. Sinon, ton planning restera dans Safari.</p><div class="row"><b class="code">${showCode(g.code)}</b><button class="btn secondary small" data-copy-code>Copier</button></div></div>` : ''}
      ${ms.length ? `<div class="card"><p class="map-hint">Touche ton prénom s’il est déjà là.</p><div class="map-places who-list">${ms.map(m => `<button class="map-chip" data-iam="${safe(m.id)}">${avatar(m.id)} ${safe(m.name)}</button>`).join('')}</div></div>` : ''}
      <form class="card" id="me-form"><div class="field"><label for="me-name">${ms.length ? 'Sinon, ajoute ton prénom' : 'Ton prénom'}</label><input id="me-name" maxlength="30" autocomplete="given-name" required value="${safe(s.name || '')}"></div><button class="btn wide" type="submit">Entrer dans le groupe</button></form>
      <p class="note">Le groupe voit ton prénom, les étapes et les dépenses que tu partages. Ta position, tes numéros et ton budget restent sur ton téléphone.</p>`;
  }
  return `<h2 class="title">👥 Rejoindre le groupe</h2><form class="card" id="join-form"><p class="map-hint">Planning commun, votes et comptes, à jour sur tous les téléphones.</p>
      <div class="field join-field"><label for="join-code">Code ou lien d’invitation</label><input id="join-code" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX" required></div>
      ${joinErr ? `<p class="note warning" role="alert">${safe(joinErr)}</p>` : ''}<button class="btn wide" type="submit" ${joinBusy ? 'disabled' : ''}>${joinBusy ? 'Vérification…' : 'Rejoindre'}</button></form>
      <p class="note">Tu n’as pas le code ? Demande-le à la personne qui a créé le groupe.</p>`;
}
async function tryJoin(raw) {
  const code = normCode(raw);
  if (code.length !== 12) { joinErr = 'Le code contient 12 lettres et chiffres.'; render(); return; }
  joinErr = ''; joinBusy = true; g = { code, device: rid(12), me: '', mine: {}, remote: {}, dirty: false, at: 0 }; mergedCache = null; firstPull = true; syncState = 'code'; render();
  const ok = await sync(); joinBusy = false;
  if (!ok) { joinErr = syncState === 'code' ? 'Ce code n’est pas le bon. Vérifie-le et réessaie.' : 'Pas de réponse. Vérifie ta connexion et réessaie.'; g.code = ''; syncState = ''; }
  saveGroup(); render();
}
function enterAs(id, name) {
  g.me = id; if (name) { const used = members().map(m => m.c), free = COLORS.findIndex((_, i) => !used.includes(i)); put(id, 'member', { name, c: free < 0 ? used.length % 8 : free }); }
  if (!s.name) { s.name = name || merged().member.find(m => m.id === id)?.name || ''; }
  save(); saveGroup(); applyConf();
  if (s.hotelLoc && !confOf('c:hotel')) onHotelSaved();
  if (s.nyeMeet && !confOf('c:nye')) onNyeMeet(s.nyeMeet);
  sync(); planDay = null; goTab(lonelyPlan().length ? 'plan' : 'group'); toast('Te voilà dans le groupe.');
}
async function leaveGroup() {
  const used = merged().expense.some(e => e.payer === g.me || e.for.includes(g.me));
  if (!used && confirm('Retirer aussi ton prénom de la liste du groupe ? Réponds Annuler si tu utilises Dubaiii sur un autre appareil.')) { drop(g.me, 'member'); await sync(); }
  g = { code: '', device: rid(12), me: '', mine: {}, remote: {}, dirty: false, at: 0 }; mergedCache = null; syncState = ''; saveGroup(); render();
}
function groupTab() {
  if (!joined()) return joinTab();
  const ms = members(), used = new Set(merged().expense.flatMap(e => [e.payer, ...e.for]));
  const verbs = { plan: x => `${itemEmoji(x)} ${x.name} · ${dayLabel(x.day, { weekday: 'short', day: 'numeric' })}`, idea: x => `🗳️ ${x.name}`, expense: x => x.settle ? '🤝 Remboursement' : `💸 ${x.label || 'Dépense'} · ${fmt(x.amount)} ${x.cur === 'EUR' ? '€' : 'AED'}` };
  const feed = ['plan', 'idea', 'expense'].flatMap(k => merged()[k].map(x => ({ t: verbs[k](x), by: x.by, ts: x.ts }))).sort((a, b) => b.ts - a.ts).slice(0, 8);
  return `<h2 class="title">👥 Le groupe</h2>
    <div class="card near">${ms.map(m => `<div class="near-row">${avatar(m.id)}<b>${safe(m.name)}${m.id === g.me ? ' (toi)' : ''}</b>${m.id !== g.me && !used.has(m.id) ? `<button class="xbtn" data-member-del="${safe(m.id)}" aria-label="Retirer ${safe(m.name)}">×</button>` : ''}</div>`).join('')}</div>
    <div class="card"><div class="eyebrow2">Inviter</div><p class="code">${showCode(g.code)}</p><div class="today-actions"><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Rejoins notre groupe dans Dubaiii 🇦🇪\n${inviteLink()}\n\nSi l’appli est déjà sur ton écran d’accueil, ouvre-la, va dans Groupe et colle ce code : ${showCode(g.code)}`)}">Envoyer sur WhatsApp</a><button class="btn secondary" data-copy-link>Copier le lien</button></div><p class="note">Toute personne qui a ce code voit le planning et les comptes. Ne le publie pas.</p></div>
    ${feed.length ? `<h2 class="title">Derniers ajouts</h2><div class="card calls">${feed.map(f => `<div class="call-row"><span><b>${safe(f.t)}</b><small>${safe(memberName(f.by))}, ${ago(Math.max(0, Date.now() - f.ts))}</small></span></div>`).join('')}</div>` : ''}
    <p class="note"><span id="sync-state">${syncText()}</span> <button class="linkbtn" data-sync>Actualiser</button></p>
    <button class="linkbtn del" data-leave>Quitter le groupe sur ce téléphone</button>`;
}

/* ---------- Raccourcis de l'accueil ---------- */
const homeTiles = () => tile('spend', '💸', joined() ? 'Comptes' : 'Groupe', joined() ? (() => { const m = balances(merged().expense)[g.me] || 0; return m > 0 ? `On te doit ${eur(m)}` : m < 0 ? `Tu dois ${eur(-m)}` : 'Noter une dépense'; })() : 'Planning commun et comptes') + tile('checklist', '🧳', 'Valise et applis', 'Careem, Talabat, Botim…');

/* ---------- Écouteurs, posés une seule fois ---------- */
(() => {
  const box = document.getElementById('content');
  const copy = (text, done) => (navigator.clipboard?.writeText(text) || Promise.reject()).then(() => toast(done), () => toast(text));
  box.addEventListener('click', e => {
    const q = sel => e.target.closest(sel);
    let x;
    if (x = q('[data-iam]')) return enterAs(x.dataset.iam);
    if (q('[data-copy-code]')) return copy(showCode(g.code), 'Code copié.');
    if (q('[data-copy-link]')) return copy(inviteLink(), 'Lien copié.');
    if (q('[data-sync]')) { sync().then(ok => { if (ok) toast('Tout est à jour.'); }); return; }
    if (q('[data-leave]')) { if (!confirm(g.dirty ? 'Certains ajouts ne sont pas encore envoyés et seront perdus. Quitter quand même ?' : 'Quitter le groupe sur ce téléphone ? Le planning et les comptes restent pour les autres.')) return; leaveGroup(); return; }
    if (x = q('[data-member-del]')) { if (confirm(`Retirer ${memberName(x.dataset.memberDel)} du groupe ?`)) { drop(x.dataset.memberDel, 'member'); render(); } return; }
    if (q('[data-exp-new]')) { spendForm = {}; render(); document.getElementById('exp-amount').focus(); return; }
    if (q('[data-exp-cancel]')) { spendForm = null; render(); return; }
    if (x = q('[data-exp-del]')) { if (!confirm('Supprimer cette ligne ?')) return; const id = x.dataset.expDel; if ((s.solo || []).some(y => y.id === id)) { s.solo = s.solo.filter(y => y.id !== id); save(); } else drop(id, 'expense'); spendForm = null; render(); return; }
    if (x = q('[data-exp]')) { spendForm = { id: x.dataset.exp }; render(); window.scrollTo({ top: 0, behavior: 'instant' }); paintExpense(); return; }
    if (x = q('[data-settle]')) {
      const t = transfers(balances(merged().expense))[Number(x.dataset.settle)];
      if (t && confirm(`${memberName(t.from)} → ${memberName(t.to)} : ${eur(t.c)}. C’est remboursé ?`)) { put('e:' + rid(10), 'expense', { label: 'Remboursement', amount: t.c / 100, cur: 'EUR', rate: Math.round(fxRate() * 1e4) / 1e4, payer: t.from, for: [t.to], day: dxbDay(), settle: true }); render(); }
      return;
    }
    if (x = q('[data-vote]')) { const id = `v:${x.dataset.idea.slice(2)}:${g.me.slice(2)}`, v = Number(x.dataset.vote), cur = merged().vote.find(y => y.id === id)?.v || 0; put(id, 'vote', { v: cur === v ? 0 : v }); render(); return; }
    if (x = q('[data-idea-del]')) { if (confirm('Retirer cette proposition ?')) { drop(x.dataset.ideaDel, 'idea'); render(); } return; }
    // Planning
    if (x = q('[data-rsvp]')) { const id = x.dataset.rsvp, v = Number(x.dataset.v); put(rsvpId(id), 'rsvp', { v }); render(); return; }
    if (x = q('[data-share-one]')) { sharePersonal(lonelyPlan().filter(y => y.id === x.dataset.shareOne)); render(); toast('Partagé avec le groupe.'); return; }
    if (q('[data-share-all]')) { const n = lonelyPlan().length; sharePersonal(lonelyPlan()); render(); toast(n > 1 ? `${n} étapes partagées.` : 'Étape partagée.'); }
  });
  box.addEventListener('submit', e => {
    const id = e.target.id;
    if (id === 'join-form') { e.preventDefault(); tryJoin(document.getElementById('join-code').value); }
    if (id === 'me-form') { e.preventDefault(); const n = document.getElementById('me-name').value.trim().slice(0, 30); if (n) { const same = members().find(m => m.name.toLowerCase() === n.toLowerCase()); if (same) { if (confirm(`${same.name} est déjà dans le groupe. C’est toi ?`)) enterAs(same.id); } else enterAs('m:' + rid(10), n); } }
    if (id === 'idea-form') { e.preventDefault(); const it = readWhat(); if (!it) return; const i = 'i:' + rid(10); put(i, 'idea', it); put(`v:${i.slice(2)}:${g.me.slice(2)}`, 'vote', { v: 1 }); render(); toast('Proposé au groupe.'); }
    if (id === 'exp-form') {
      e.preventDefault(); const x = readExpense();
      if (!x.amount) { toast('Indique un montant.'); document.getElementById('exp-amount').focus(); return; }
      if (!x.for.length) { toast('Choisis au moins une personne.'); return; }
      const old = spendForm.id, wasSolo = old && (s.solo || []).some(y => y.id === old), solo = x.for.length === 1 && x.for[0] === g.me && x.payer === g.me;
      if (wasSolo) s.solo = s.solo.filter(y => y.id !== old);
      if (solo) { if (old && !wasSolo) drop(old, 'expense'); s.solo = [...(s.solo || []), { id: wasSolo ? old : 's:' + rid(10), ts: Date.now(), label: x.label, amount: x.amount, cur: x.cur, rate: x.rate, day: x.day }]; }
      else put(old && !wasSolo ? old : 'e:' + rid(10), 'expense', x);
      save(); spendForm = null; render(); toast(old ? 'Dépense modifiée.' : 'Dépense ajoutée.');
    }
  });
  box.addEventListener('input', e => { if (e.target.closest('#exp-form')) paintExpense(); });
  box.addEventListener('change', e => {
    if (e.target.closest('#exp-form')) paintExpense();
    if (tab === 'ideas' && e.target.id === 'plan-what') document.getElementById('plan-note-field').hidden = !e.target.value.startsWith('note|');
    const d = e.target.dataset?.ideaDay;
    if (d && e.target.value) { const i = merged().idea.find(x => x.id === d); if (i) { const id = 'p:' + rid(10); put(id, 'plan', { day: e.target.value, time: '', type: i.type, name: i.name }); put(rsvpId(id), 'rsvp', { v: 1 }); drop(d, 'idea'); planDay = e.target.value; goTab('plan'); toast('Ajouté au planning du groupe.'); } }
  });
})();
// Lancé par app.js une fois l'appli prête.
function startGroup() {
  const m = location.hash.match(/groupe=([\w-]+)/i);
  if (m) {
    document.documentElement.dataset.invite = '1';
    history.replaceState(null, '', location.pathname + location.search);
    if (!joined() || (normCode(m[1]) !== g.code && confirm('Ce lien mène à un autre groupe. Quitter le groupe actuel et rejoindre celui-ci ?'))) { tab = 'group'; if (normCode(m[1]) === g.code) render(); else tryJoin(m[1]); }
    else goTab('group');
  } else if (g.code) sync();
}
window.addEventListener('hashchange', startGroup);
// Appli ouverte dans deux onglets : chacun récupère les ajouts de l'autre.
window.addEventListener('storage', e => {
  if (e.key !== GROUP_KEY || !e.newValue) return;
  try {
    const x = JSON.parse(e.newValue);
    if (x.device !== g.device) { g = x; } else { for (const [id, r] of Object.entries(x.mine || {})) if (!g.mine[id] || r.ts > g.mine[id].ts) g.mine[id] = r; g.me = x.me; g.code = x.code; }
    mergedCache = null; softRender();
  } catch {}
});

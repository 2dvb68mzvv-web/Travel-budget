'use strict';
// Bilan réel : ce que le voyage a vraiment coûté, dépense par dépense, comparé au budget prévu.
// Chargé avant app.js ; utilise `s`, `save`, `render`, `safe`, `euro` (app.js), le taux de change (extras.js) et les comptes (groupe.js).
// Tout reste sur le téléphone, dans `s.real`.

// [id, emoji, nom, montant prévu en euros (absent si le budget prévu n'a pas ce poste)]
const REAL_CATS = [
  ['flight', '✈️', 'Billet d’avion', () => Number(s.flight) || 0],
  ['hotel', '🏨', 'Hôtel', () => Number(s.hotel) || 0],
  ['car', '🚗', 'Location de voiture', () => s.carRental ? Number(s.carCost) || 0 : 0],
  ['fuel', '⛽', 'Essence', () => Number(s.fuelCost) || 0],
  ['toll', '🛣️', 'Péage'],
  ['taxi', '🚕', 'Taxi et transports'],
  ['food', '🍔', 'Nourriture', () => foodTotal()],
  ['shop', '🛒', 'Courses'],
  ['act', '🏎️', 'Activités', () => actTotal()],
  ['gift', '🛍️', 'Shopping et cadeaux'],
  ['other', '📦', 'Autre']
];
const realCat = id => REAL_CATS.find(c => c[0] === id) || REAL_CATS[REAL_CATS.length - 1];

function normReal(list) {
  return (Array.isArray(list) ? list : []).filter(e => e && typeof e.id === 'string' && Number(e.amount) > 0 && Number(e.rate) > 1 && DAY_RE.test(e.day)).map(e => ({
    id: e.id, ts: Number(e.ts) || 0, cat: realCat(e.cat)[0], label: str(e.label, 80), amount: Number(e.amount), cur: e.cur === 'EUR' ? 'EUR' : 'AED', rate: Number(e.rate), day: e.day
  }));
}

/* ---------- Calculs (en centimes d'euro) ---------- */
// Ma part des dépenses notées dans Groupe > Comptes, pour ne pas avoir à les saisir deux fois.
function realGroupItems() {
  return [
    ...merged().expense.filter(e => !e.settle).map(e => ({ ...e, c: shares(e).find(([id]) => id === g.me)?.[1] || 0 })),
    ...soloSpend().map(e => ({ ...e, c: cents(e) }))
  ].filter(e => e.c > 0).map(e => ({ id: e.id, ts: e.ts, day: e.day, label: e.label, c: e.c, solo: !!e.solo, group: true }));
}
const realItems = () => [...s.real.map(e => ({ ...e, c: cents(e) })), ...(s.realGroup === false ? [] : realGroupItems())];
const realSum = list => list.reduce((v, e) => v + e.c, 0);
const realTotal = () => realSum(realItems()) / 100;

/* ---------- Page ---------- */
let realForm = null; // { id? } ou valeurs proposées, quand le formulaire est ouvert

function realTab() {
  const items = realItems().sort((a, b) => b.day.localeCompare(a.day) || b.ts - a.ts), sum = realSum(items) / 100, plan = full(), left = plan - sum;
  const fromGroup = realGroupItems();
  return `<h2 class="title">🧾 Bilan réel</h2>
    <div class="card hero"><div class="eyebrow2">Total dépensé</div><div class="big">${euro(sum)}</div>
      ${plan ? `<div class="progress"><i style="width:${Math.min(100, 100 * sum / plan)}%${left < 0 ? ';background:var(--warn)' : ''}"></i></div>
      <p class="note">Budget prévu : ${euro(plan)}. ${left < 0 ? `<b class="warning">Dépassé de ${euro(-left)}.</b>` : `<b>Il reste ${euro(left)}.</b>`}</p>` : '<p class="note">Ajoute chaque dépense au fur et à mesure.</p>'}</div>
    ${realForm ? realFormCard() : `<button class="btn wide" data-real-new>+ Ajouter une dépense</button>${realPrefill()}`}
    ${items.length ? `<h2 class="title">Par catégorie</h2><div class="card calls">${realRows(items)}</div>` : ''}
    ${fromGroup.length ? `<label class="share-toggle real-group"><input type="checkbox" id="real-group" ${s.realGroup === false ? '' : 'checked'}><span>Compter aussi ma part des comptes du groupe (${eur(realSum(fromGroup))})</span></label>` : ''}
    <h2 class="title">Toutes les dépenses</h2><div class="card calls">${items.length ? realList(items) : '<p class="empty">Aucune dépense pour l’instant.<br>Billet, hôtel, essence, péage, resto : note tout ici.</p>'}</div>
    <p class="note">Ces dépenses restent sur ton téléphone. Les dirhams sont convertis au taux du jour où tu les notes.</p>`;
}

function realRows(items) {
  const rows = REAL_CATS.map(([id, emoji, name, planned]) => {
    const c = realSum(items.filter(e => !e.group && e.cat === id)) / 100, p = planned ? planned() : 0;
    if (!c && !p) return '';
    const diff = c - p;
    const sub = !p ? 'Pas dans le budget prévu' : `Prévu ${euro(p)}${c && diff > 0.004 ? ` · <span class="warning">${euro(diff)} de plus</span>` : c && diff < -0.004 ? ` · ${euro(-diff)} de moins` : ''}`;
    return `<div class="call-row"><span><b>${emoji} ${name}</b><small>${sub}</small></span>${c ? `<em>${euro(c)}</em>` : '<em class="zero">0 €</em>'}</div>`;
  });
  const grp = realSum(items.filter(e => e.group));
  if (grp) rows.push(`<div class="call-row"><span><b>👥 Comptes du groupe</b><small>Ta part, toutes catégories</small></span><em>${eur(grp)}</em></div>`);
  return rows.join('');
}

function realList(items) {
  let day = '';
  return items.map(e => {
    const head = e.day !== day ? `<p class="eyebrow2 exp-day real-day"><span>${safe(dayLabel(day = e.day, { weekday: 'long', day: 'numeric', month: 'long' }))}</span><span>${eur(realSum(items.filter(x => x.day === e.day)))}</span></p>` : '';
    if (e.group) return `${head}<button class="call-row" data-go="spend"><span><b>👥 ${safe(e.label || 'Dépense')}</b><small>${e.solo ? 'Notée dans les comptes du groupe' : 'Ta part, comptes du groupe'}</small></span><em>${eur(e.c)}</em></button>`;
    const [, emoji, name] = realCat(e.cat);
    return `${head}<button class="call-row" data-real="${safe(e.id)}"><span><b>${emoji} ${safe(e.label || name)}</b><small>${e.label ? name : 'Toucher pour modifier'}</small></span><em>${eur(e.c)}${e.cur === 'AED' ? `<small>${fmt(e.amount)} AED</small>` : ''}</em></button>`;
  }).join('');
}

// Avion, hôtel et location déjà chiffrés dans le budget prévu : un geste suffit pour les reprendre.
function realPrefill() {
  const list = REAL_CATS.filter(([id, , , p]) => ['flight', 'hotel', 'car'].includes(id) && p() > 0 && !s.real.some(e => e.cat === id));
  return list.length ? `<div class="card real-pre"><p class="map-hint">Déjà réglé ? Reprends le montant prévu, puis corrige-le si besoin.</p><div class="map-places">${list.map(([id, emoji, name, p]) => `<button class="map-chip" data-real-pre="${id}">${emoji} ${name} · ${euro(p())}</button>`).join('')}</div></div>` : '';
}

function realFormCard() {
  const old = realForm.id ? s.real.find(e => e.id === realForm.id) : null, f = old || realForm;
  const cur = f.cur || (tripPhase() === 'during' ? 'AED' : 'EUR');
  return `<form class="card" id="real-form" novalidate><h3>${old ? 'Modifier la dépense' : 'Nouvelle dépense'}</h3>
    <div class="exp-amount"><div class="field"><label for="real-amount">Montant</label><input id="real-amount" type="text" inputmode="decimal" autocomplete="off" placeholder="0" value="${f.amount ? String(f.amount).replace('.', ',') : ''}"></div>
      <div class="field"><label for="real-cur">Devise</label><select id="real-cur"><option value="AED" ${cur === 'AED' ? 'selected' : ''}>AED</option><option value="EUR" ${cur === 'EUR' ? 'selected' : ''}>€</option></select></div></div>
    <fieldset class="who real-cats"><legend>Catégorie</legend><div class="map-places">${REAL_CATS.map(([id, emoji, name]) => `<label class="map-chip"><input type="radio" name="real-cat" value="${id}" ${f.cat === id ? 'checked' : ''}>${emoji} ${name}</label>`).join('')}</div></fieldset>
    <div class="field"><label for="real-day">Date</label><input id="real-day" type="date" value="${safe(f.day ?? dxbDay())}"></div>
    <div class="field"><label for="real-label">Détail (facultatif)</label><input id="real-label" maxlength="80" placeholder="Ex. Plein à la station ENOC" value="${safe(f.label || '')}"></div>
    <p class="note" id="real-info"></p>
    <div class="row"><button type="button" class="btn secondary" data-real-cancel>Annuler</button><button class="btn" type="submit">${old ? 'Enregistrer' : 'Ajouter'}</button></div>
    ${old ? `<button type="button" class="linkbtn del" data-real-del="${safe(old.id)}">Supprimer cette dépense</button>` : ''}</form>`;
}

function readReal() {
  const old = realForm?.id ? s.real.find(e => e.id === realForm.id) : null;
  return {
    cat: document.querySelector('[name="real-cat"]:checked')?.value || '', label: document.getElementById('real-label').value.trim().slice(0, 80),
    amount: parseAmount(document.getElementById('real-amount').value), cur: document.getElementById('real-cur').value,
    rate: old?.rate || Math.round(fxRate() * 1e4) / 1e4, day: document.getElementById('real-day').value
  };
}
function paintReal() {
  const el = document.getElementById('real-info'); if (!el) return;
  const e = readReal();
  el.textContent = e.amount ? `Soit environ ${e.cur === 'EUR' ? aed(cents(e), e.rate) : eur(cents(e))}.` : '';
}
function openRealForm(f) {
  realForm = f; render(); paintReal();
  document.getElementById('real-form').scrollIntoView({ block: 'start', behavior: 'instant' });
}

// Partie ajoutée au PDF, seulement s'il y a des dépenses.
function realReport() {
  const items = realItems().sort((a, b) => a.day.localeCompare(b.day) || a.ts - b.ts);
  if (!items.length) return '';
  const row = e => `<tr><td>${e.day.split('-').reverse().join('/')}</td><td>${e.group ? 'Comptes du groupe' : safe(realCat(e.cat)[2])}</td><td>${safe(e.label)}</td><td>${eur(e.c)}</td></tr>`;
  return `<h2>Dépenses réelles</h2><table><thead><tr><th>Date</th><th>Catégorie</th><th>Détail</th><th>Montant</th></tr></thead><tbody>${items.map(row).join('')}<tr><td colspan="3"><b>TOTAL DÉPENSÉ</b></td><td><b>${eur(realSum(items))}</b></td></tr></tbody></table>`;
}

/* ---------- Écouteurs, posés une seule fois ---------- */
(() => {
  const box = document.getElementById('content');
  box.addEventListener('click', e => {
    if (tab !== 'real') return;
    const q = sel => e.target.closest(sel);
    let x;
    if (q('[data-real-new]')) { openRealForm({}); document.getElementById('real-amount').focus({ preventScroll: true }); return; }
    if (x = q('[data-real-pre]')) { const id = x.dataset.realPre; openRealForm({ cat: id, amount: Math.round(realCat(id)[3]() * 100) / 100, cur: 'EUR', day: '' }); return; }
    if (q('[data-real-cancel]')) { realForm = null; render(); return; }
    if (x = q('[data-real-del]')) { if (!confirm('Supprimer cette dépense ?')) return; s.real = s.real.filter(y => y.id !== x.dataset.realDel); save(); realForm = null; render(); toast('Dépense supprimée.'); return; }
    if (x = q('[data-real]')) openRealForm({ id: x.dataset.real });
  });
  box.addEventListener('submit', e => {
    if (e.target.id !== 'real-form') return;
    e.preventDefault();
    const x = readReal(), need = (text, sel) => { toast(text); document.querySelector(sel)?.focus(); };
    if (!x.amount) return need('Indique un montant.', '#real-amount');
    if (!x.cat) return need('Choisis une catégorie.', '[name="real-cat"]');
    if (!DAY_RE.test(x.day)) return need('Indique la date.', '#real-day');
    const old = realForm.id;
    s.real = old ? s.real.map(y => y.id === old ? { ...y, ...x } : y) : [...s.real, { id: 'd:' + rid(10), ts: Date.now(), ...x }];
    save(); realForm = null; render(); window.scrollTo({ top: 0, behavior: 'instant' });
    toast(old ? 'Dépense modifiée.' : `Dépense ajoutée : ${eur(cents(x))}.`);
  });
  box.addEventListener('input', e => { if (e.target.closest('#real-form')) paintReal(); });
  box.addEventListener('change', e => {
    if (e.target.id === 'real-group') { s.realGroup = e.target.checked; save(); render(); }
  });
})();

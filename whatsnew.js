'use strict';
// Fenêtre « Quoi de neuf » affichée une fois au lancement après une mise à jour.
(() => {
  const WHATSNEW_ID = '2026-12-16-planning';
  const KEY = 'travel-budget-whatsnew';
  let seen = null;
  try { seen = localStorage.getItem(KEY); } catch {}
  if (seen === WHATSNEW_ID) return;

  const ic = d => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#06231e" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const items = [
    [ic('<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4M16 2v4M3 10h18"/>'), 'Planning', 'Tes journées du 24 au 3, avec le temps de trajet entre chaque activité.', 'plan'],
    [ic('<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z"/><path d="M9 4v14M15 6v14"/>'), 'Carte 3D', 'Touche un lieu : le trajet depuis l’hôtel s’affiche.', 'map'],
    [ic('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'), 'Météo & heure', 'Prévisions à l’hôtel et l’heure de Dubaï en direct.', 'home'],
    [ic('<path d="M4 8h13l-3-3M20 16H7l3 3"/>'), 'Convertisseur', 'Dirhams ↔ euros, sur l’accueil.', 'home'],
    [ic('<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>'), 'Valise & apps', 'Check-list et apps à installer : Careem, Talabat, Botim…', 'checklist'],
    [ic('<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>'), 'Plus simple', '6 onglets : Envies et Budget regroupent tout.', null]
  ];

  const wrap = document.createElement('div');
  wrap.className = 'wn-backdrop';
  wrap.innerHTML = `<div class="wn" role="dialog" aria-modal="true" aria-labelledby="wn-title">
    <div class="wn-eyebrow">MISE À JOUR</div>
    <h2 id="wn-title">Ton voyage,<br>en mieux.</h2>
    <p class="wn-lead">Six nouveautés pour préparer Dubaï.</p>
    <div class="wn-list">${items.map(([svg, t, d, go]) => `
      <${go ? `button type="button" data-wn-go="${go}"` : 'div'} class="wn-item">
        <span class="wn-ic">${svg}</span><span><b>${t}</b><small>${d}</small></span>
      </${go ? 'button' : 'div'}>`).join('')}</div>
    <div class="wn-btns"><button type="button" class="btn secondary" data-wn-tuto>Voir le tutoriel</button><button type="button" class="btn wn-ok" data-wn-close>C’est parti</button></div>
  </div>`;

  const close = () => {
    try { localStorage.setItem(KEY, WHATSNEW_ID); } catch {}
    wrap.classList.add('wn-out');
    setTimeout(() => wrap.remove(), 200);
    document.removeEventListener('keydown', onKey);
  };
  const onKey = e => { if (e.key === 'Escape') close(); };
  wrap.addEventListener('click', e => {
    const go = e.target.closest('[data-wn-go]');
    if (go) {
      close();
      document.querySelector(`[data-nav="${go.dataset.wnGo}"]`)?.click();
      return;
    }
    if (e.target.closest('[data-wn-tuto]')) { close(); window.startTutorial?.(); return; }
    if (e.target === wrap || e.target.closest('[data-wn-close]')) close();
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(wrap);
  setTimeout(() => wrap.querySelector('[data-wn-close]')?.focus(), 50);
})();

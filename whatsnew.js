'use strict';
// Fenêtre « Quoi de neuf » affichée une fois au lancement après une mise à jour.
(() => {
  const WHATSNEW_ID = '2026-12-24-groupe';
  const KEY = 'travel-budget-whatsnew';
  let seen = null;
  try { seen = localStorage.getItem(KEY); } catch {}
  if (seen === WHATSNEW_ID) { if (!document.documentElement.dataset.invite) window.offerTutorial?.(); return; }
  // Arrivée par un lien d'invitation : on laisse la place à l'inscription.
  if (document.documentElement.dataset.invite) { try { localStorage.setItem(KEY, WHATSNEW_ID); } catch {} return; }

  const ic = d => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#06231e" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const items = [
    [ic('<path d="M4 7h16v12H4zM4 11h16M8 15h3"/>'), 'Comptes du groupe', 'Note qui paie : l’appli calcule qui rembourse qui.', 'spend'],
    [ic('<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4M16 2v4M3 10h18"/>'), 'Planning commun', 'Le même sur tous les téléphones, avec qui vient.', 'plan'],
    [ic('<path d="M7 11v9H4v-9zM7 11l4-8a2 2 0 0 1 2 2v4h5a2 2 0 0 1 2 2.300l-1.200 6A2 2 0 0 1 16.800 20H7"/>'), 'Votes', 'Propose une sortie, le groupe choisit.', 'ideas'],
    [ic('<path d="M3 21V8l9-5 9 5v13M9 21v-7h6v7"/>'), 'Rentrer à l’hôtel', 'L’itinéraire, et l’adresse en arabe pour le taxi.', 'hotel'],
    [ic('<path d="M12 3v18M3 12h18"/>'), 'Urgences et 31 décembre', 'Numéros utiles, routes fermées et feux.', 'infos'],
    [ic('<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>'), 'Valise et applis', 'Elles sont maintenant sur l’accueil.', 'checklist']
  ];

  const wrap = document.createElement('div');
  wrap.className = 'wn-backdrop';
  wrap.innerHTML = `<div class="wn" role="dialog" aria-modal="true" aria-labelledby="wn-title">
    <div class="wn-eyebrow">MISE À JOUR</div>
    <h2 id="wn-title">Le groupe,<br>au même endroit.</h2>
    <p class="wn-lead">Entre le code d’invitation dans l’onglet Groupe pour en profiter.</p>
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
      goTab(go.dataset.wnGo);
      return;
    }
    if (e.target.closest('[data-wn-tuto]')) { close(); window.startTutorial?.(); return; }
    if (e.target === wrap || e.target.closest('[data-wn-close]')) close();
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(wrap);
  setTimeout(() => wrap.querySelector('[data-wn-close]')?.focus({ preventScroll: true }), 50);
})();

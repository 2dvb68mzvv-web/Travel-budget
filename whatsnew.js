'use strict';
// Fenêtre « Quoi de neuf » affichée une fois au lancement après une mise à jour.
(() => {
  const WHATSNEW_ID = '2026-12-24-sur-place';
  const KEY = 'travel-budget-whatsnew';
  let seen = null;
  try { seen = localStorage.getItem(KEY); } catch {}
  if (seen === WHATSNEW_ID) return;

  const ic = d => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#06231e" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const items = [
    [ic('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'), 'Aujourd’hui', 'Ta prochaine étape et l’heure à laquelle partir.', 'home'],
    [ic('<path d="M3 21V8l9-5 9 5v13M9 21v-7h6v7"/>'), 'Rentrer à l’hôtel', 'L’itinéraire, et l’adresse en arabe pour le taxi.', 'hotel'],
    [ic('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>'), 'Autour de moi', 'Les lieux les plus proches et le trajet depuis ta position.', 'around'],
    [ic('<path d="M12 3v18M3 12h18"/>'), 'Urgences', 'Secours, consulat, carte perdue et ton assurance.', 'infos'],
    [ic('<path d="M12 2v6M12 16v6M2 12h6M16 12h6M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4"/>'), '31 décembre', 'Routes fermées, métro et où voir les feux.', 'nye'],
    [ic('<path d="M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0M12 20h.01"/>'), 'Hors connexion', 'L’appli s’ouvre même sans réseau.', null]
  ];

  const wrap = document.createElement('div');
  wrap.className = 'wn-backdrop';
  wrap.innerHTML = `<div class="wn" role="dialog" aria-modal="true" aria-labelledby="wn-title">
    <div class="wn-eyebrow">MISE À JOUR</div>
    <h2 id="wn-title">Vous y êtes.</h2>
    <p class="wn-lead">Six nouveautés pour vos journées sur place.</p>
    <div class="wn-list">${items.map(([svg, t, d, go]) => `
      <${go ? `button type="button" data-wn-go="${go}"` : 'div'} class="wn-item">
        <span class="wn-ic">${svg}</span><span><b>${t}</b><small>${d}</small></span>
      </${go ? 'button' : 'div'}>`).join('')}</div>
    <button type="button" class="btn wn-ok" data-wn-close>C’est parti</button>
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
    if (e.target === wrap || e.target.closest('[data-wn-close]')) close();
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(wrap);
  setTimeout(() => wrap.querySelector('[data-wn-close]')?.focus({ preventScroll: true }), 50);
})();

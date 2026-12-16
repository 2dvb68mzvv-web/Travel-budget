'use strict';
// Tutoriel guidé : une étape par onglet, l'onglet concerné est mis en avant dans la barre du bas.
(() => {
  const KEY = 'travel-budget-tutorial-done';
  const STEPS = [
    { nav: 'home', title: 'Bienvenue dans Dubaiii 👋', text: 'En une minute, voici comment utiliser l’appli. Tu peux passer à tout moment.' },
    { nav: 'home', title: 'Accueil', text: 'Renseigne ton prénom, tes dates, le prix de l’avion et de l’hôtel. Juste en dessous : l’heure à Dubaï, la météo et le convertisseur dirham ↔ euro.' },
    { nav: 'picks', title: 'Envies', text: 'Choisis tes activités et tes restos avec les boutons + et −. Le budget se calcule tout seul. Les deux boutons en haut passent des activités à la bouffe.' },
    { nav: 'plan', title: 'Planning', text: 'Touche un jour, puis « + Ajouter à ce jour ». Les activités que tu as choisies t’attendent dans « À placer », et les trajets entre elles se calculent automatiquement.' },
    { nav: 'map', title: 'Carte', text: 'Ton hôtel est déjà placé. Touche un lieu pour voir le trajet, puis « Y aller avec Google Maps » pour te faire guider.' },
    { nav: 'budget', title: 'Budget', text: 'Le bilan de tout le voyage, ce qui est déjà payé, et ton épargne pour suivre où tu en es.' },
    { nav: 'checklist', title: 'Valise', text: 'Installe les apps utiles (Careem, Talabat, Botim…) et coche ce qui est déjà dans ta valise.' },
    { nav: 'home', title: 'C’est tout !', text: 'Tu peux revoir ce tutoriel quand tu veux avec le bouton ? en haut de l’écran. Bon voyage 🇦🇪' }
  ];
  let i = 0, box = null;

  function paint() {
    const st = STEPS[i];
    document.querySelector(`.bottom [data-nav="${st.nav}"]`)?.click();
    document.querySelectorAll('.bottom [data-nav]').forEach(b => b.classList.toggle('tut-focus', i > 0 && i < STEPS.length - 1 && b.dataset.nav === st.nav));
    box.querySelector('.tut-card').innerHTML = `
      <div class="tut-top"><span class="tut-count">${i + 1} / ${STEPS.length}</span><button type="button" class="linkbtn" data-tut="skip">Passer</button></div>
      <h3 id="tut-title">${st.title}</h3>
      <p>${st.text}</p>
      <div class="tut-dots" aria-hidden="true">${STEPS.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="tut-btns">
        ${i > 0 ? '<button type="button" class="btn secondary" data-tut="prev">Précédent</button>' : ''}
        <button type="button" class="btn" data-tut="next">${i === 0 ? 'Commencer' : i === STEPS.length - 1 ? 'Terminer' : 'Suivant'}</button>
      </div>`;
    box.querySelector('[data-tut="next"]').focus();
  }

  function end() {
    try { localStorage.setItem(KEY, '1'); } catch {}
    document.querySelectorAll('.tut-focus').forEach(b => b.classList.remove('tut-focus'));
    document.body.classList.remove('tut-on');
    document.removeEventListener('keydown', onKey);
    box?.remove(); box = null;
  }
  const onKey = e => {
    if (e.key === 'Escape') end();
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
  };
  function step(d) {
    if (i + d >= STEPS.length) return end();
    i = Math.max(0, i + d); paint();
  }

  window.startTutorial = () => {
    if (box) return;
    i = 0;
    document.querySelector('.wn-backdrop')?.remove();
    box = document.createElement('div');
    box.className = 'tut-layer';
    box.innerHTML = '<div class="tut-card" role="dialog" aria-modal="true" aria-labelledby="tut-title"></div>';
    box.addEventListener('click', e => {
      const a = e.target.closest('[data-tut]')?.dataset.tut;
      if (a === 'next') step(1); else if (a === 'prev') step(-1); else if (a === 'skip') end();
    });
    document.body.appendChild(box);
    document.body.classList.add('tut-on');
    document.addEventListener('keydown', onKey);
    paint();
  };

  document.getElementById('help')?.addEventListener('click', () => window.startTutorial());
})();

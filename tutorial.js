'use strict';
// Tutoriel guidé : une étape par onglet, l'onglet concerné est mis en avant dans la barre du bas.
(() => {
  const KEY = 'travel-budget-tutorial-done';
  const STEPS = [
    { nav: 'home', title: 'Bienvenue dans Dubaiii 👋', text: 'En une minute, voici comment utiliser l’appli sur place. Tu peux passer à tout moment.' },
    { nav: 'home', title: 'Accueil', text: 'Ta prochaine étape et l’heure à laquelle partir. En dessous, les raccourcis : rentrer à l’hôtel, autour de moi, urgences, 31 décembre et valise.' },
    { nav: 'plan', title: 'Planning', text: 'Touche un jour, puis « + Ajouter à ce jour ». Le bouton ✎ change l’heure, le jour ou le lieu exact. Les trajets se calculent tout seuls.' },
    { nav: 'group', title: 'Groupe', text: 'Entre le code d’invitation pour partager le planning, voter et noter les dépenses. L’appli calcule qui rembourse qui.' },
    { nav: 'map', title: 'Carte', text: 'Touche un lieu pour voir le trajet depuis l’hôtel ou depuis ta position, puis « Y aller avec Google Maps » pour te faire guider.' },
    { nav: 'picks', title: 'Envies', text: 'Toutes les activités et tous les restos, avec leur prix. Choisis avec + et − : ton budget se calcule.' },
    { nav: 'budget', title: 'Budget', text: 'Le budget prévu, et dans « Réel » ce que tu dépenses vraiment, au fur et à mesure. Aussi : paiements et épargne. Ces chiffres restent sur ton téléphone.' },
    { nav: 'home', title: 'C’est tout !', text: 'Pour revoir ce tutoriel, touche ? en haut de l’écran. Bon séjour 🇦🇪' }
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

  // Proposé une seule fois, à ceux qui ont déjà vu les nouveautés.
  window.offerTutorial = () => {
    try { if (localStorage.getItem(KEY)) return; localStorage.setItem(KEY, 'vu'); } catch { return; }
    setTimeout(() => { if (!box) toast('Nouveau : l’appli expliquée en une minute.', 'Voir', () => window.startTutorial(), 12000); }, 1200);
  };
})();

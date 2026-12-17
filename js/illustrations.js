/* illustrations.js — Génère un schéma SVG vectoriel du mouvement pour CHAQUE exercice.
   Un template par pattern de mouvement (une dizaine au total). Un exercice custom reçoit
   automatiquement le template de son pattern → aucun exercice, même custom, sans visuel.
   Trait = couleurs du système (ink pour le corps, signal pour la flèche de mouvement,
   volt jamais utilisé ici). currentColor pour s’adapter au thème de la carte. */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const S = 120;

  // primitives -------------------------------------------------------------
  const head = (cx, cy, r = 8) => `<circle cx="${cx}" cy="${cy}" r="${r}" class="ill-body"/>`;
  const line = (x1, y1, x2, y2, cls = 'ill-body') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls}"/>`;
  const floor = () => line(10, 110, 110, 110, 'ill-floor');
  const bar = (x, y, w = 34) => `<line x1="${x - w / 2}" y1="${y}" x2="${x + w / 2}" y2="${y}" class="ill-load"/><circle cx="${x - w / 2}" cy="${y}" r="4.5" class="ill-load-dot"/><circle cx="${x + w / 2}" cy="${y}" r="4.5" class="ill-load-dot"/>`;
  const dumbbell = (x, y) => `<line x1="${x - 7}" y1="${y}" x2="${x + 7}" y2="${y}" class="ill-load"/><rect x="${x - 9}" y="${y - 5}" width="4" height="10" rx="1.5" class="ill-load-dot"/><rect x="${x + 5}" y="${y - 5}" width="4" height="10" rx="1.5" class="ill-load-dot"/>`;
  const arrow = (x1, y1, x2, y2) => {
    const a = Math.atan2(y2 - y1, x2 - x1);
    const h = 6;
    const p1 = [x2 - h * Math.cos(a - 0.5), y2 - h * Math.sin(a - 0.5)];
    const p2 = [x2 - h * Math.cos(a + 0.5), y2 - h * Math.sin(a + 0.5)];
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="ill-move"/><polyline points="${p1[0]},${p1[1]} ${x2},${y2} ${p2[0]},${p2[1]}" class="ill-move" fill="none"/>`;
  };

  // one template per pattern ----------------------------------------------
  const T = {
    'push-h': () => // développé horizontal : allongé, poussée verticale de la charge
      floor() + `<line x1="24" y1="92" x2="92" y2="92" class="ill-body"/>` + head(24, 84) +
      line(40, 92, 40, 70) + line(64, 92, 64, 70) + bar(52, 62) + arrow(52, 84, 52, 60),
    'push-v': () => // développé vertical : debout, poussée au-dessus de la tête
      floor() + line(52, 108, 52, 66) + head(52, 56) +
      line(52, 72, 38, 60) + line(52, 72, 66, 60) + bar(52, 40) + arrow(52, 60, 52, 38),
    'pull-v': () => // tirage vertical : traction des coudes vers le bas
      floor() + bar(52, 22, 40) + line(38, 22, 44, 52) + line(66, 22, 60, 52) +
      head(52, 60) + line(52, 68, 52, 100) + arrow(52, 30, 52, 54),
    'pull-h': () => // tirage horizontal : buste penché, tire la charge vers soi
      floor() + line(30, 100, 78, 78) + head(84, 74) + line(56, 88, 40, 96) +
      dumbbell(38, 100) + arrow(40, 96, 60, 84),
    'hinge': () => // charnière de hanche : buste penché, charge le long des jambes
      floor() + line(52, 108, 52, 74) + line(52, 74, 80, 66) + head(86, 63) +
      line(56, 74, 56, 100) + bar(56, 100, 26) + arrow(70, 96, 60, 76),
    'squat': () => // squat : flexion des genoux, remontée
      floor() + line(40, 108, 46, 82) + line(46, 82, 60, 90) + line(60, 90, 62, 108) +
      line(46, 82, 50, 60) + head(50, 52) + bar(50, 46, 30) + arrow(84, 92, 84, 62),
    'curl': () => // flexion de coude : avant-bras remonte
      floor() + line(52, 108, 52, 62) + head(52, 52) + line(52, 68, 44, 88) +
      dumbbell(44, 88) + arrow(58, 88, 58, 64),
    'extension': () => // extension de coude : avant-bras se déploie vers le bas
      floor() + line(52, 108, 52, 62) + head(52, 52) + line(52, 68, 44, 70) +
      line(44, 70, 44, 92) + dumbbell(44, 92) + arrow(62, 70, 62, 92),
    'isolation': () => // isolation générique : mouvement d’un segment autour d’un pivot
      floor() + line(52, 108, 52, 62) + head(52, 52) + line(52, 70, 34, 70) + line(52, 70, 70, 70) +
      dumbbell(30, 70) + dumbbell(74, 70) + arrow(30, 82, 30, 66) + arrow(74, 82, 74, 66),
    'cardio': () => // finisher marche inclinée
      `<line x1="12" y1="104" x2="96" y2="72" class="ill-floor"/>` + line(60, 90, 60, 58) +
      head(60, 48) + line(60, 64, 74, 74) + line(60, 64, 48, 76) + line(60, 90, 74, 96) +
      line(60, 90, 48, 82) + arrow(84, 80, 96, 74),
  };

  function svgFor(pattern, muscle) {
    const draw = T[muscle === 'Cardio' ? 'cardio' : pattern] || T['isolation'];
    return `<svg class="illustration" viewBox="0 0 ${S} ${S}" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid meet">${draw()}</svg>`;
  }

  // ---- Bibliothèque Everkinetic (voir tools/import_everkinetic.py) ----
  // Deux poses au trait (relaxation / tension) utilisées comme masques CSS : la couleur vient
  // du thème, l'animation est un fondu croisé (opacity seule), jouée uniquement à l'écran.
  const LIB = window.ILLU_LIB || { EK: {}, MAP: {} };
  const escA = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Les choix explicites, y compris les anciens identifiants Everkinetic, priment.
  function repFor(ex) {
    if (!ex) return;
    if (!ex.illu) return REP_MOVES.get(REP_AUTO[ex.id]);
    if (typeof ex.illu === 'string' && ex.illu.startsWith('repdb:')) return REP_MOVES.get(ex.illu.slice(6));
  }
  function repHTML(move, big, lazy) {
    const poses = move.single ? ['main'] : big ? ['start', 'peak'] : ['peak'];
    const img = p => `<img class="illustration rep" ${lazy ? 'loading="lazy"' : ''} src="illu/repdb/${move.id}-${p}.webp" alt="${lazy ? '' : escA(move.name)}">`;
    if (!big) return img(poses[0]);
    return '<div class="rep-poses">' + poses.map(p => `<figure>${img(p)}<figcaption>${p === 'main' ? 'Position' : p === 'start' ? 'Départ' : 'Contraction'}</figcaption></figure>`).join('') + '</div>';
  }
  function ekIdFor(ex) {
    if (!ex) return null;
    if (repFor(ex) || ex.illu === 'none') return null;
    if (ex.illu && LIB.EK[ex.illu]) return ex.illu;
    const m = LIB.MAP[ex.id]; return m && LIB.EK[m[0]] ? m[0] : null;
  }
  function ekHTML(id, label, big) {
    const e = LIB.EK[id]; if (!e) return '';
    const mask = (f) => `-webkit-mask-image:url(illu/ek/${id}-${f}.svg);mask-image:url(illu/ek/${id}-${f}.svg)`;
    return `<span class="illustration ek${e[4] ? ' anim' : ''}${big ? ' big' : ''}" data-ek="${id}" role="img" aria-label="${escA(label || e[0])}">` +
      (e[4] ? `<i class="f a" style="${mask('a')}"></i>` : '') + `<i class="f b" style="${mask('b')}"></i></span>`;
  }
  function forEx(ex, big) {
    const move = repFor(ex);
    if (move) return repHTML(move, big);
    const id = ekIdFor(ex);
    return id ? ekHTML(id, ex.name, big) : svgFor(ex && ex.pattern, ex && ex.musclePrimary);
  }

  // L'animation ne tourne que pour les illustrations visibles (batterie) : un seul
  // IntersectionObserver, alimenté par un MutationObserver (les vues sont rendues en innerHTML).
  let io = null;
  function watch(root) {
    if (!io) return;
    (root.querySelectorAll ? root.querySelectorAll('.illustration.ek.anim:not([data-w])') : []).forEach(el => { el.setAttribute('data-w', ''); io.observe(el); });
  }
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('inview', e.isIntersecting)), { rootMargin: '40px' });
    new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches && n.matches('.illustration.ek.anim')) watch(n.parentNode); else watch(n); } })
      .observe(document.documentElement, { childList: true, subtree: true });
  }

  // Met en cache (hors-ligne) les illustrations des exercices donnés, une fois, en tâche de fond.
  function warm(exs) {
    const ids = new Set(); (exs || []).forEach(ex => { const id = ekIdFor(ex); if (id) ids.add(id); });
    let i = 0; const list = [...ids].flatMap(id => (LIB.EK[id][4] ? ['a', 'b'] : ['b']).map(f => `illu/ek/${id}-${f}.svg`));
    for (const ex of exs || []) {
      const move = ex.illu && repFor(ex);
      if (move) for (const pose of move.single ? ['main'] : ['start','peak']) list.push('illu/repdb/' + move.id + '-' + pose + '.webp');
    }
    const next = () => { if (i >= list.length) return; fetch(list[i++]).catch(() => {}).finally(() => setTimeout(next, 30)); };
    next();
  }

  window.ILLU = { svgFor, forEx, repFor, repHTML, ekHTML, ekIdFor, warm, lib: LIB, patterns: Object.keys(T) };
})();
